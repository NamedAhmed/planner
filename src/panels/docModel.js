import { route, sectionsOf, uid } from "../model.js";

/*
 * Doc pages. A page stores its content as ProseMirror JSON in `page.doc`.
 * Pages written before Round 8 only have `text` (markdown-ish lines) and
 * `refs` (task chips as character ranges). Those fields are never rewritten
 * or removed: `pageDoc` converts them on read, and the first edit adds `doc`
 * beside them.
 */

/** The doc panel's pages. An old project's single `note` becomes page one. */
export function pagesOf(p) {
  if (Array.isArray(p.pages) && p.pages.length)
    return p.pages.filter((a) => a && typeof a.id === "string");
  return [{ id: "home", name: "Notes", text: typeof p.note === "string" ? p.note : "" }];
}

export const activePage = (p) => {
  const pages = pagesOf(p);
  return pages.find((a) => a.id === p.activeDoc) || pages[0];
};

export const isDoc = (d) => !!d && typeof d === "object" && d.type === "doc" && Array.isArray(d.content);

/** The page as an editor document, converting the old text format when needed. */
export function pageDoc(page) {
  if (isDoc(page?.doc)) return page.doc;
  return textToDoc(page?.text || "", page?.refs || []);
}

/** Replace one page's document. Old `text`/`refs` stay as they were. */
export function setPageDoc(p, id, doc) {
  return { pages: pagesOf(p).map((a) => (a.id === id ? { ...a, doc } : a)) };
}

export function addPage(p, name) {
  const page = { id: uid(), name: name.trim() || "Page", doc: emptyDoc() };
  return { page, patch: { pages: [...pagesOf(p), page] } };
}

export function removePage(p, id) {
  const pages = pagesOf(p).filter((a) => a.id !== id);
  return { pages: pages.length ? pages : [{ id: "home", name: "Notes", doc: emptyDoc() }] };
}

export const emptyDoc = () => ({ type: "doc", content: [{ type: "paragraph" }] });

// ---- Migration: old text + refs to ProseMirror JSON ----

const INLINE = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^)\s]+\)|(?<![*\w])\*[^*\s][^*\n]*?\*(?![*\w])|(?<![\w_])_[^_\s][^_\n]*?_(?![\w_]))/g;

/** Inline markdown (bold, italic, strike, code, https links) to text nodes. */
export function inlineNodes(text) {
  const out = [];
  const put = (t, marks) => { if (t) out.push(marks ? { type: "text", text: t, marks } : { type: "text", text: t }); };
  let at = 0, m;
  INLINE.lastIndex = 0;
  while ((m = INLINE.exec(text))) {
    const t = m[0];
    put(text.slice(at, m.index));
    if (t.startsWith("[")) {
      const close = t.indexOf("](");
      put(t.slice(1, close), [{ type: "link", attrs: { href: t.slice(close + 2, -1) } }]);
    } else {
      const n = t.startsWith("**") || t.startsWith("~~") ? 2 : 1;
      const type = t[0] === "`" ? "code" : t.startsWith("**") ? "bold" : t.startsWith("~~") ? "strike" : "italic";
      put(t.slice(n, -n), [{ type }]);
    }
    at = m.index + t.length;
  }
  put(text.slice(at));
  return out;
}

const chipLabel = (raw) => raw.replace(/^\u2713 /, "").replace(/^\[\[/, "").replace(/\]\]$/, "");

/** Valid, ordered, non-overlapping refs, as the old editor read them. */
function cleanRefs(text, refs) {
  let cursor = 0;
  const out = [];
  for (const r of [...(refs || [])].sort((a, b) => a.start - b.start)) {
    if (!r || typeof r.taskId !== "string" || !(r.start >= cursor) || !(r.end > r.start) || r.end > text.length) continue;
    out.push(r);
    cursor = r.end;
  }
  return out;
}

const LINE = /^([ \t]*)(?:(#{1,3}) |- \[([ xX])\] |([-*]) |(\d+)\. |> )/;

function lineInline(text, from, to, refs, bodyStart) {
  const out = [];
  let at = bodyStart;
  for (const r of refs) {
    if (r.start < bodyStart || r.start >= to) continue;
    out.push(...inlineNodes(text.slice(at, r.start)));
    out.push({ type: "taskRef", attrs: { id: r.taskId, label: chipLabel(text.slice(r.start, r.end)), converted: !!r.converted } });
    at = Math.min(r.end, to);
  }
  out.push(...inlineNodes(text.slice(at, to)));
  return out;
}

const para = (content) => (content.length ? { type: "paragraph", content } : { type: "paragraph" });

/**
 * Convert the pre-Round-8 page format. Every line survives: headings, lists
 * (nested by indent), checklists, quotes, code fences, dividers, inline marks,
 * links, blank lines and task chips (by task id, with their saved label).
 */
export function textToDoc(text, refs = []) {
  text = typeof text === "string" ? text.replace(/\r\n?/g, "\n") : "";
  refs = cleanRefs(text, refs);
  const lines = text.split("\n");
  const blocks = [];
  let offset = 0, list = null, quote = null;
  const flush = () => { list = null; quote = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], start = offset;
    offset += line.length + 1;
    const fence = /^\s*```(\S*)\s*$/.exec(line);
    if (fence) {
      flush();
      const body = [];
      let j = i + 1;
      while (j < lines.length && !/^\s*```/.test(lines[j])) body.push(lines[j++]);
      for (let k = i + 1; k <= Math.min(j, lines.length - 1); k++) offset += lines[k].length + 1;
      const code = body.join("\n");
      blocks.push({ type: "codeBlock", attrs: { language: fence[1] || null }, ...(code ? { content: [{ type: "text", text: code }] } : {}) });
      i = j;
      continue;
    }
    const lineRefs = refs.filter((r) => r.start >= start && r.start < start + Math.max(line.length, 1));
    if (/^\s*---+\s*$/.test(line) && !lineRefs.length) { flush(); blocks.push({ type: "horizontalRule" }); continue; }
    let m = LINE.exec(line);
    // A chip that starts inside the marker (a converted "✓ task" line) means there is no marker.
    if (m && lineRefs.some((r) => r.start < start + m[0].length)) m = null;
    const bodyStart = start + (m ? m[0].length : 0);
    const content = lineInline(text, start, start + line.length, lineRefs, bodyStart);
    if (!m) { flush(); blocks.push(para(content)); continue; }
    if (m[2]) { flush(); blocks.push(content.length ? { type: "heading", attrs: { level: m[2].length }, content } : { type: "heading", attrs: { level: m[2].length } }); continue; }
    if (m[0].trimStart().startsWith(">")) {
      list = null;
      if (!quote) blocks.push(quote = { type: "blockquote", content: [] });
      quote.content.push(para(content));
      continue;
    }
    quote = null;
    const indent = m[1].replace(/\t/g, "  ").length;
    const kind = m[3] !== undefined ? "taskList" : m[5] !== undefined ? "orderedList" : "bulletList";
    const item = kind === "taskList"
      ? { type: "taskItem", attrs: { checked: m[3] !== " " }, content: [para(content)] }
      : { type: "listItem", content: [para(content)] };
    if (!list) list = { root: blocks, stack: [] };
    const stack = list.stack;
    while (stack.length && indent < stack.at(-1).indent) stack.pop();
    let top = stack.at(-1);
    if (top && top.indent === indent && top.node.type !== kind) { stack.pop(); top = stack.at(-1); }
    if (!top || indent > top.indent) {
      const node = { type: kind, ...(kind === "orderedList" ? { attrs: { start: Number(m[5]) || 1 } } : {}), content: [] };
      if (top) top.node.content.at(-1).content.push(node);
      else blocks.push(node);
      stack.push(top = { indent, node });
    }
    top.node.content.push(item);
  }
  return blocks.length ? { type: "doc", content: blocks } : emptyDoc();
}

// ---- Reading a document ----

/** Every node of a type, depth first. */
export function nodesOf(doc, type) {
  const out = [];
  const walk = (n) => { if (!n) return; if (n.type === type) out.push(n); (n.content || []).forEach(walk); };
  walk(doc);
  return out;
}

/**
 * Back to the old text format: `{ text, refs }`, chips as "[[label]]" ranges.
 * Used to prove the migration is lossless and as a plain-text export.
 */
export function docToText(doc, tasks = []) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const lines = [], refs = [];
  let length = 0;
  const push = (line) => { lines.push(line); length += line.length + 1; };
  const inline = (n, base) => {
    let out = "";
    for (const c of n.content || []) {
      if (c.type === "taskRef") {
        const label = byId.get(c.attrs?.id)?.title ?? c.attrs?.label ?? "";
        const t = c.attrs?.converted ? "\u2713 " + label : "[[" + label + "]]";
        refs.push({ taskId: c.attrs?.id, start: base + out.length, end: base + out.length + t.length, ...(c.attrs?.converted ? { converted: true } : {}) });
        out += t;
      } else if (c.type === "hardBreak") out += " ";
      else if (c.type === "text") {
        let t = c.text;
        for (const m of c.marks || []) {
          if (m.type === "code") t = "`" + t + "`";
          else if (m.type === "bold") t = "**" + t + "**";
          else if (m.type === "italic") t = "*" + t + "*";
          else if (m.type === "strike") t = "~~" + t + "~~";
        }
        const link = (c.marks || []).find((m) => m.type === "link");
        if (link) t = "[" + t + "](" + link.attrs.href + ")";
        out += t;
      }
    }
    return out;
  };
  const line = (prefix, n) => push(prefix + inline(n, length + prefix.length));
  const block = (n, indent = "") => {
    if (n.type === "paragraph") line(indent, n);
    else if (n.type === "heading") line("#".repeat(n.attrs?.level || 1) + " ", n);
    else if (n.type === "horizontalRule") push("---");
    else if (n.type === "image") push("![" + (n.attrs?.name || "Image") + "]");
    else if (n.type === "codeBlock") {
      push("```" + (n.attrs?.language || ""));
      (n.content || []).map((c) => c.text).join("").split("\n").forEach(push);
      push("```");
    } else if (n.type === "blockquote") (n.content || []).forEach((c) => c.type === "paragraph" ? line("> ", c) : block(c, indent));
    else if (["bulletList", "orderedList", "taskList"].includes(n.type)) {
      (n.content || []).forEach((item, i) => {
        const marker = n.type === "orderedList" ? (n.attrs?.start ?? 1) + i + ". "
          : n.type === "taskList" ? (item.attrs?.checked ? "- [x] " : "- [ ] ") : "- ";
        const [first, ...rest] = item.content || [];
        if (first?.type === "paragraph") line(indent + marker, first);
        else { push(indent + marker); if (first) block(first, indent + "  "); }
        rest.forEach((c) => block(c, indent + "  "));
      });
    } else (n.content || []).forEach((c) => block(c, indent));
  };
  (doc?.content || []).forEach((n) => block(n));
  return { text: lines.join("\n"), refs };
}

// ---- Tasks from ideas ----

/** A bullet's text becomes a task, routed by an optional "Section:" prefix. */
export function ideaToTask(p, text) {
  const sections = sectionsOf(p);
  const { section, title } = route(text, sections, sections[0]);
  if (!title) return null;
  const task = { id: uid(), title, tag: section, status: 0, description: "", steps: [] };
  return {
    task,
    patch: {
      tasks: [...p.tasks, task],
      sections: sections.includes(section) ? sections : [...sections, section],
      section,
    },
  };
}

// ---- Drops onto a doc that isn't open in an editor ----

/** Live editors register here so a drop lands at the pointer instead of the end. */
export const liveDocs = new Map();

export function assetNodes(assets) {
  const out = [];
  for (const a of assets) {
    if (a.kind === "task") out.push(para([{ type: "taskRef", attrs: { id: a.taskId, label: a.title || "", converted: false } }]));
    else if (a.kind === "image") out.push({ type: "image", attrs: { ref: a.ref, name: a.name || "Image", ratio: a.ratio || null } });
    else if (a.kind === "link") out.push(para([{ type: "text", text: a.name || a.url, marks: [{ type: "link", attrs: { href: a.url } }] }]));
    else if (a.kind === "text" && a.text) out.push(para(inlineNodes(a.text)));
  }
  return out;
}

/** Add dropped items to the active page: files as attachments, the rest at the end of the page. */
export function receiveDoc(p, assets, point) {
  const page = activePage(p);
  const files = assets.filter((a) => a.kind === "file").map((a) => ({ ...a, id: uid() }));
  const rest = assets.filter((a) => a.kind !== "file");
  const live = liveDocs.get(p.id);
  let doc = pageDoc(page);
  if (rest.length && live?.pageId === page.id) live.insert(rest, point);
  else if (rest.length) {
    const content = doc.content.length === 1 && doc.content[0].type === "paragraph" && !doc.content[0].content
      ? [] : doc.content;
    doc = { ...doc, content: [...content, ...assetNodes(rest)] };
  }
  if (!files.length && live?.pageId === page.id) return {};
  return { pages: pagesOf(p).map((a) => a.id !== page.id ? a : {
    ...a,
    ...(live?.pageId === page.id ? {} : { doc }),
    ...(files.length ? { attachments: [...(a.attachments || []), ...files] } : {}),
  }) };
}

// ---- Slash menu ----

export const SLASH_ITEMS = [
  { id: "p", label: "Text", words: "text paragraph plain body" },
  { id: "h1", label: "Heading 1", words: "title h1 heading" },
  { id: "h2", label: "Heading 2", words: "h2 heading subtitle" },
  { id: "h3", label: "Heading 3", words: "h3 heading" },
  { id: "ul", label: "Bulleted list", words: "bullet list ul idea" },
  { id: "ol", label: "Numbered list", words: "number ordered list ol" },
  { id: "todo", label: "Checklist", words: "todo check task list checkbox" },
  { id: "quote", label: "Quote", words: "quote callout blockquote" },
  { id: "code", label: "Code block", words: "code fence snippet" },
  { id: "rule", label: "Divider", words: "divider line rule hr separator" },
  { id: "task", label: "Task reference", words: "task link mention ref" },
  { id: "image", label: "Image", words: "image picture photo upload" },
];

export function slashMatches(value) {
  const v = (value || "").toLowerCase();
  return SLASH_ITEMS.filter((i) => !v || (i.label + " " + i.words).toLowerCase().split(/\s+/).some((w) => w.startsWith(v)));
}

/** Text before the caret opens a menu: "/query" alone in a block, or "[[query" / "@query" after a space. */
export function menuTrigger(before) {
  const task = /(?:^|\s)(\[\[|@)([^\]\n\ufffc@]{0,48})$/.exec(before);
  if (task) return { type: "task", length: task[1].length + task[2].length, query: task[2] };
  const slash = /^\/([a-z0-9]{0,20})$/i.exec(before);
  if (slash) return { type: "slash", length: slash[0].length, query: slash[1].toLowerCase() };
  return null;
}

export function openTask(id) {
  window.dispatchEvent(new CustomEvent("planner:opentask", { detail: { id } }));
}
