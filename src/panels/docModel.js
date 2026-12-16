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
