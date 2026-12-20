// Only collaboration metadata is a clock. Leave deadlines and user content intact.
export function clampStamps(doc, now) {
  const bound = t => Number.isFinite(t) ? Math.min(t, now) : 0;
  function entry(value) {
    if (!value || typeof value !== "object") return value;
    const out = { ...value };
    for (const key of ["updatedAt", "orderAt"]) if (key in out) out[key] = bound(out[key]);
    if (Array.isArray(out.items)) out.items = out.items.map(entry);
    return out;
  }
  const out = entry(doc);
  for (const field of ["boards", "sections", "members", "tasks", "pages", "bookmarks", "diagramAssets"]) {
    if (Array.isArray(doc[field])) out[field] = doc[field].map(entry);
  }
  for (const field of ["sectionStamps", "deleted"]) {
    if (doc[field]) out[field] = Object.fromEntries(Object.entries(doc[field]).map(([k, t]) => [k, bound(t)]));
  }
  return out;
}
