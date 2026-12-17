// Panel layout: a row of 1-4 columns under the plan. A column holds one or more
// panels (tabs). A panel sits in at most one column. Pure helpers, no React.
export const MAX_COLS = 4;
const old = { links: "files" };
const mapId = (id) => old[id] || id;

/** Clean a stored layout; null when there is nothing usable. */
export function normalizeLayout(raw, valid) {
  const seen = new Set();
  let cols = (Array.isArray(raw?.cols) ? raw.cols : [])
    .map((c) => {
      const tabs = (Array.isArray(c?.tabs) ? c.tabs : [])
        .map(mapId)
        .filter((id) => typeof id === "string" && valid.includes(id) && !seen.has(id) && seen.add(id));
      if (!tabs.length) return null;
      const on = tabs.includes(mapId(c.on)) ? mapId(c.on) : tabs[0];
      const w = Number.isFinite(c.w) && c.w > 0 ? Math.min(6, Math.max(0.2, c.w)) : 1;
      return { tabs, on, w };
    })
    .filter(Boolean);
  if (!cols.length) return null;
  if (cols.length > MAX_COLS) {
    const rest = cols.slice(MAX_COLS - 1);
    const tabs = rest.flatMap((c) => c.tabs);
    cols = [...cols.slice(0, MAX_COLS - 1), { tabs, on: tabs[0], w: rest[0].w }];
  }
  return { cols };
}

/** The layout to use: the stored one, else two columns from the old slots. */
export function layoutOf(p, valid, slots) {
  const own = normalizeLayout(p.layout, valid);
  if (own) return own;
  const ids = [...new Set(slots.map(mapId))];
  return { cols: ids.map((id) => ({ tabs: [id], on: id, w: 1 })) };
}

export const idsOf = (layout) => layout.cols.flatMap((c) => c.tabs);
export const hiddenOf = (layout, valid) => valid.filter((id) => !idsOf(layout).includes(id));
const avg = (layout) => layout.cols.reduce((n, c) => n + c.w, 0) / layout.cols.length || 1;
const col = (id, w) => ({ tabs: [id], on: id, w });

/** Show `id` (tab `on` in its column). */
export const setOn = (layout, id) => ({
  cols: layout.cols.map((c) => (c.tabs.includes(id) && c.on !== id ? { ...c, on: id } : c)),
});

/** Add a hidden panel as a new column after column `i` (or as a tab when full). */
export function addPanel(layout, id, i = layout.cols.length - 1) {
  if (idsOf(layout).includes(id)) return setOn(layout, id);
  if (layout.cols.length >= MAX_COLS)
    return { cols: layout.cols.map((c, k) => (k === i ? { ...c, tabs: [...c.tabs, id], on: id } : c)) };
  const cols = [...layout.cols];
  cols.splice(i + 1, 0, col(id, avg(layout)));
  return { cols };
}

/** Hide a panel. Its data stays. The last panel can't be removed. */
export function removePanel(layout, id) {
  if (idsOf(layout).length <= 1) return layout;
  const cols = layout.cols
    .map((c) => {
      if (!c.tabs.includes(id)) return c;
      const tabs = c.tabs.filter((t) => t !== id);
      return tabs.length ? { ...c, tabs, on: c.on === id ? tabs[Math.max(0, c.tabs.indexOf(id) - 1)] : c.on } : null;
    })
    .filter(Boolean);
  return { cols };
}

/**
 * Move `id` to `to = { col, side }`. side: "tab" joins that column, "before" /
 * "after" make a new column beside it. Returns the same object when nothing changes.
 */
export function movePanel(layout, id, to) {
  const target = layout.cols[to.col];
  const from = layout.cols.find((c) => c.tabs.includes(id));
  if (!target || !from) return layout;
  if (to.side === "tab" && target === from) return layout;
  if (to.side !== "tab" && target === from && from.tabs.length === 1) return layout;
  const left = layout.cols
    .map((c) => {
      if (c !== from) return c;
      const tabs = c.tabs.filter((t) => t !== id);
      return tabs.length ? { ...c, tabs, on: c.on === id ? tabs[0] : c.on } : null;
    });
  const cols = left.filter(Boolean);
  if (to.side === "tab") {
    const i = cols.indexOf(target);
    cols[i] = { ...target, tabs: [...target.tabs, id], on: id };
    return { cols };
  }
  if (cols.length >= MAX_COLS) return layout;
  const before = left.slice(0, to.col).filter(Boolean).length;
  cols.splice(before + (to.side === "after" ? 1 : 0), 0, col(id, from.w));
  return { cols };
}

export const setWeights = (layout, ws) => ({ cols: layout.cols.map((c, i) => ({ ...c, w: ws[i] ?? c.w })) });
