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
export function channelID(url) {
  return /^https:\/\/(?:(?:canary|ptb)\.)?discord\.com\/channels\/(\d{15,22}\/\d{15,22})(?:[/?#].*)?$/.exec(
    url?.trim(),
  )?.[1];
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
