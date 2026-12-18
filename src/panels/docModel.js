import { convertLine, sectionsOf, uid } from "../model.js";

/** The doc panel's pages. An old project's single `note` becomes page one. */
export function pagesOf(p) {
  if (Array.isArray(p.pages) && p.pages.length)
    return p.pages.filter((a) => a && typeof a.id === "string");
  return [{ id: "home", name: "Notes", text: typeof p.note === "string" ? p.note : "" }];
}

// Keep plain text for export and the textarea. Ranges bind a mention to its
// task even when two tasks share a title or a task is renamed elsewhere.
export function livePage(page, tasks) {
  const text = page.text || "";
  const byId = new Map(tasks.map((t) => [t.id, t]));
  let cursor = 0, value = "";
  const refs = [];
  for (const ref of page.refs || []) {
    const task = byId.get(ref.taskId);
    if (!task || ref.start < cursor || ref.end > text.length) continue;
    value += text.slice(cursor, ref.start);
    const start = value.length;
    const name = task.title.replace(/[\r\n]+/g, " ");
    value += ref.converted ? "\u2713 " + name : "[[" + name + "]]";
    refs.push({ ...ref, start, end: value.length });
    cursor = ref.end;
  }
  return { ...page, text: value + text.slice(cursor), refs };
}

export function setPageText(p, id, text, added) {
  return { pages: pagesOf(p).map((a) => {
    if (a.id !== id) return a;
    const page = livePage(a, p.tasks);
    const old = page.text;
    let start = 0, end = old.length;
    const delta = text.length - old.length;
    while (start < Math.min(old.length, text.length) && old[start] === text[start]) start++;
    while (end > start && end + delta > start && old[end - 1] === text[end + delta - 1]) end--;
    // Editing inside a token turns it back into ordinary text.
    const refs = page.refs.flatMap((ref) => ref.end <= start ? [ref] : ref.start >= end
      ? [{ ...ref, start: ref.start + delta, end: ref.end + delta }] : []);
    if (added) refs.push(added);
    refs.sort((a, b) => a.start - b.start);
    return { ...a, text, refs };
  }) };
}

export function addPage(p, name) {
  const page = { id: uid(), name: name.trim() || "Page", text: "" };
  return { page, patch: { pages: [...pagesOf(p), page] } };
}

export function removePage(p, id) {
  const pages = pagesOf(p).filter((a) => a.id !== id);
  return { pages: pages.length ? pages : [{ id: "home", name: "Notes", text: "" }] };
}

/** Turn a "- idea" line on a page into a task and mark the line done. */
export function pageLineToTask(p, id, index) {
  const sections = sectionsOf(p);
  const page = pagesOf(p).find((a) => a.id === id);
  const r = page && convertLine(livePage(page, p.tasks).text, index, sections, sections[0]);
  if (!r) return null;
  const taskId = uid();
  const lines = r.text.split("\n");
  const start = lines.slice(0, index).reduce((n, line) => n + line.length + 1, 0);
  return {
    ...setPageText(p, id, r.text, { taskId, start, end: start + lines[index].length, converted: true }),
    tasks: [
      ...p.tasks,
      { id: taskId, title: r.title, tag: r.section, status: 0, description: "", steps: [] },
    ],
    sections: sections.includes(r.section) ? sections : [...sections, r.section],
    section: r.section,
  };
}

// ---- Editing helpers. Pure: (text, selection) in, { text, start, end } out. ----

const lineStart = (text, i) => text.lastIndexOf("\n", i - 1) + 1;
const lineEnd = (text, i) => { const n = text.indexOf("\n", i); return n < 0 ? text.length : n; };
const PREFIX = /^(#{1,3} |- \[[ xX]\] |[-*] |\d+\. |> )/;
const KINDS = {
  h1: () => "# ", h2: () => "## ", h3: () => "### ",
  ul: () => "- ", ol: (n) => n + ". ", todo: () => "- [ ] ", quote: () => "> ",
};

/** Bold, italic, strike or code: wrap the selection, or unwrap if it is already wrapped. */
export function toggleWrap(text, s, e, mark) {
  const m = mark.length, sel = text.slice(s, e);
  const star = mark === "*"; // a single "*" must not be mistaken for half of bold's "**"
  if (sel.length >= 2 * m && sel.startsWith(mark) && sel.endsWith(mark) && !(star && sel[1] === "*"))
    return { text: text.slice(0, s) + sel.slice(m, -m) + text.slice(e), start: s, end: e - 2 * m };
  if (s >= m && text.slice(s - m, s) === mark && text.slice(e, e + m) === mark
    && !(star && (text[s - 2] === "*" || text[e + 1] === "*")))
    return { text: text.slice(0, s - m) + sel + text.slice(e + m), start: s - m, end: e - m };
  return { text: text.slice(0, s) + mark + sel + mark + text.slice(e), start: s + m, end: e + m };
}

/** Link the selection. The address is left selected so typing replaces it. */
export function linkSelection(text, s, e, url = "https://") {
  const label = text.slice(s, e) || "link";
  const out = text.slice(0, s) + "[" + label + "](" + url + ")" + text.slice(e);
  const at = s + label.length + 3;
  return { text: out, start: at, end: at + url.length };
}

const kindOf = (l) => /^### /.test(l) ? "h3" : /^## /.test(l) ? "h2" : /^# /.test(l) ? "h1"
  : /^- \[[ xX]\] /.test(l) ? "todo" : /^[-*] /.test(l) ? "ul" : /^\d+\. /.test(l) ? "ol" : /^> /.test(l) ? "quote" : "";

/** Set (or toggle off) a block kind on every line the selection touches. */
export function setLineKind(text, s, e, kind) {
  const a = lineStart(text, s), b = lineEnd(text, e > s && text[e - 1] === "\n" ? e - 1 : e);
  const lines = text.slice(a, b).split("\n");
  const filled = lines.filter((l) => l.trim());
  const all = filled.length > 0 && filled.every((l) => kindOf(l) === kind);
  let n = 0;
  const out = lines.map((l) => {
    const bare = l.replace(PREFIX, "");
    if (all) return bare;
    if (!bare.trim() && lines.length > 1) return l;
    return KINDS[kind](++n) + bare;
  }).join("\n");
  return { text: text.slice(0, a) + out + text.slice(b), start: a, end: a + out.length };
}

/** Typed shortcuts that rewrite the line: "[] " becomes a checklist item. */
export function markdownShortcut(text, caret) {
  const a = lineStart(text, caret);
  const before = text.slice(a, caret);
  if (/^\s*\[\] $/.test(before)) {
    const indent = before.match(/^\s*/)[0];
    const rep = indent + "- [ ] ";
    return { text: text.slice(0, a) + rep + text.slice(caret), start: a + rep.length, end: a + rep.length };
  }
  return null;
}

/** Enter: continue a list or quote, end it on an empty item, open a code fence. */
export function continueList(text, s, e) {
  if (s !== e) return null;
  const a = lineStart(text, s), line = text.slice(a, s);
  const fence = /^(\s*)```(\w*)$/.exec(line);
  if (fence && text.slice(s, lineEnd(text, s)) === "") {
    const open = text.slice(0, a).split("\n").filter((l) => /^\s*```/.test(l)).length % 2 === 0;
    if (open) {
      const at = s + 1;
      return { text: text.slice(0, s) + "\n\n" + fence[1] + "```" + text.slice(s), start: at, end: at };
    }
    return null;
  }
  const m = /^(\s*)(- \[[ xX]\] |[-*] |(\d+)\. |> )(.*)$/.exec(line);
  if (!m) return null;
  if (m[4] === "") {
    return { text: text.slice(0, a) + text.slice(s), start: a, end: a };
  }
  const marker = m[3] ? Number(m[3]) + 1 + ". " : m[2].startsWith("- [") ? "- [ ] " : m[2];
  const add = "\n" + m[1] + marker;
  return { text: text.slice(0, s) + add + text.slice(s), start: s + add.length, end: s + add.length };
}

/** Ctrl+Enter on a checklist line ticks or unticks it. */
export function toggleCheck(text, caret) {
  const a = lineStart(text, caret), b = lineEnd(text, caret);
  const line = text.slice(a, b);
  const m = /^(\s*- \[)([ xX])(\] )/.exec(line);
  if (!m) return null;
  const mark = m[2] === " " ? "x" : " ";
  return { text: text.slice(0, a) + m[1] + mark + m[3] + line.slice(m[0].length) + text.slice(b), start: caret, end: caret };
}

const httpsOnly = (v) => { try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; } catch { return ""; } };

/** Pasting a URL makes a link; over selected text it links that text. Null means paste normally. */
export function pasteLink(text, s, e, clip) {
  const raw = (clip || "").trim();
  if (!raw || /\s/.test(raw)) return null;
  const url = httpsOnly(raw);
  if (!url) return null;
  // Already inside a link's parentheses: paste the bare address.
  if (text.slice(Math.max(0, s - 2), s) === "](") return null;
  const label = s !== e ? text.slice(s, e) : new URL(url).hostname.replace(/^www\./, "");
  const link = "[" + label + "](" + url + ")";
  const at = s + link.length;
  return { text: text.slice(0, s) + link + text.slice(e), start: at, end: at };
}

export const SLASH_ITEMS = [
  { id: "h1", label: "Heading 1", words: "title h1 heading" },
  { id: "h2", label: "Heading 2", words: "h2 heading subtitle" },
  { id: "h3", label: "Heading 3", words: "h3 heading" },
  { id: "ul", label: "Bulleted list", words: "bullet list ul idea" },
  { id: "ol", label: "Numbered list", words: "number ordered list ol" },
  { id: "todo", label: "Checklist", words: "todo check task list" },
  { id: "quote", label: "Quote", words: "quote callout" },
  { id: "rule", label: "Divider", words: "divider line rule hr" },
  { id: "code", label: "Code block", words: "code fence snippet" },
  { id: "task", label: "Task reference", words: "task link mention ref" },
  { id: "image", label: "Image", words: "image picture photo upload" },
];

/** "/he" at the start of a line (indent allowed) opens the block menu. */
export function slashQuery(text, caret) {
  const a = lineStart(text, caret);
  const m = /^(\s*)\/([a-z0-9]*)$/i.exec(text.slice(a, caret));
  if (!m) return null;
  if (text.slice(0, a).split("\n").filter((l) => /^\s*```/.test(l)).length % 2) return null;
  return { start: a + m[1].length, end: caret, value: m[2].toLowerCase() };
}

export function slashMatches(value) {
  const v = (value || "").toLowerCase();
  return SLASH_ITEMS.filter((i) => !v || (i.label + " " + i.words).toLowerCase().split(/\s+/).some((w) => w.startsWith(v)));
}

/** Replace the "/query" with the chosen block. "task" and "image" are finished by the panel. */
export function applySlash(text, q, id) {
  const { start, end } = q;
  const put = (s, caret = s.length) => ({ text: text.slice(0, start) + s + text.slice(end), start: start + caret, end: start + caret });
  if (KINDS[id]) return put(KINDS[id](1));
  if (id === "rule") { const r = put("---\n"); return r; }
  if (id === "code") return put("```\n\n```", 4);
  if (id === "task") return put("[[");
  return put("");
}

/**
 * Backspace or Delete next to (or inside) a task chip removes the whole chip,
 * so a reference never breaks into stray "[[Name]" text. Null means the key
 * edits normally. `refs` are live ranges from `livePage`.
 */
export function deleteRef(text, refs, s, e, key) {
  if (s !== e || (key !== "Backspace" && key !== "Delete")) return null;
  const ref = (refs || []).find((r) => key === "Backspace" ? s > r.start && s <= r.end : s >= r.start && s < r.end);
  if (!ref) return null;
  return { text: text.slice(0, ref.start) + text.slice(ref.end), start: ref.start, end: ref.start };
}

/** The task chip under a caret position, if any. */
export const refAt = (refs, i) => (refs || []).find((r) => i > r.start && i < r.end) || null;
