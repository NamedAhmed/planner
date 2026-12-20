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

const retention = 30 * 86400000;
// Absence from the current snapshot does not establish absence on offline clients.
// Keep fresh markers until expiry or a newer edit has restored the same id.
export function pruneDeleted(doc, now) {
  if (!doc.deleted || !Number.isFinite(now)) return doc;
  const deleted = Object.fromEntries(Object.entries(doc.deleted).filter(([, t]) => t >= now - retention));
  const restored = (key, t) => { if (t > deleted[key]) delete deleted[key]; };
  for (const [field, prefix] of [["boards", "board"], ["tasks", "task"], ["members", "member"],
    ["bookmarks", "bookmark"], ["pages", "page"], ["diagramAssets", "asset"]]) {
    for (const el of doc[field] || []) restored(prefix + ":" + el.id, el.updatedAt);
  }
  for (const b of doc.boards || []) for (const item of b.items || [])
    restored("item:" + b.id + ":" + item.id, item.updatedAt);
  for (const s of doc.sections || []) {
    const key = typeof s === "string" ? s : s.id ?? s.name;
    restored("section:" + key, s.updatedAt ?? doc.sectionStamps?.[key]);
  }
  const out = { ...doc, deleted };
  if (!Object.keys(deleted).length) delete out.deleted;
  return out;
}
