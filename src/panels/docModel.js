import { convertLine, sectionsOf, uid } from "../model.js";

/** The doc panel's pages. An old project's single `note` becomes page one. */
export function pagesOf(p) {
  if (Array.isArray(p.pages) && p.pages.length)
    return p.pages.filter((a) => a && typeof a.id === "string");
  return [{ id: "home", name: "Notes", text: typeof p.note === "string" ? p.note : "" }];
}

export function setPageText(p, id, text) {
  return { pages: pagesOf(p).map((a) => (a.id === id ? { ...a, text } : a)) };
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
  const r = page && convertLine(page.text, index, sections, sections[0]);
  if (!r) return null;
  return {
    ...setPageText(p, id, r.text),
    tasks: [
      ...p.tasks,
      { id: uid(), title: r.title, tag: r.section, status: 0, description: "", steps: [] },
    ],
    sections: sections.includes(r.section) ? sections : [...sections, r.section],
    section: r.section,
  };
}
