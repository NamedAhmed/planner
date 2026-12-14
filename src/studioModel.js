export const sectionOf = (t) => t.tag?.trim() || "General";
export const sectionsOf = (p) => [
  ...new Set([...(p.sections || []), ...p.tasks.map(sectionOf)]),
];
export function progress(tasks) {
  const done = tasks.filter((t) => t.status === 2).length,
    total = tasks.length;
  return { done, total, percent: total ? Math.round((100 * done) / total) : 0 };
}
export function toggleTask(t) {
  return t.status === 2
    ? { ...t, status: t.previous === 1 ? 1 : 0, previous: undefined }
    : { ...t, status: 2, previous: t.status };
}
export function moveSection(p, name, newName) {
  const sections = sectionsOf(p)
    .map((s) => (s === name ? newName : s))
    .filter(Boolean);
  const tasks = p.tasks.map((t) =>
    sectionOf(t) === name ? { ...t, tag: newName || "" } : t,
  );
  return { sections, tasks };
}

export function reorderTask(p, id, section, before) {
  const task = p.tasks.find((t) => t.id === id);
  if (!task || before === id) return null;
  const tasks = p.tasks.filter((t) => t.id !== id);
  const index = tasks.findIndex((t) => t.id === before);
  tasks.splice(index < 0 ? tasks.length : index, 0, { ...task, tag: section });
  return { tasks, sections: sectionsOf(p) };
}
export function bulkChange(p, ids, action, value) {
  const selected = new Set(ids);
  const tasks = p.tasks
    .filter((t) => action !== "delete" || !selected.has(t.id))
    .map((t) => {
      if (action === "delete" && selected.has(t.after))
        return { ...t, after: "" };
      if (!selected.has(t.id)) return t;
      if (action === "complete") return t.status === 2 ? t : toggleTask(t);
      if (action === "reopen") return t.status === 2 ? toggleTask(t) : t;
      if (action === "move") return { ...t, tag: value };
      if (action === "assign") return { ...t, who: value };
      if (action === "date")
        return {
          ...t,
          start: value && t.start && t.start <= value ? t.start : value,
          end: value,
        };
      return t;
    });
  return { tasks, sections: sectionsOf(p) };
}
