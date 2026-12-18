// Panel layout: three tab groups. `top` sits under the project header (Parts and
// Status by default); `left` and `right` share the row below. Every panel is
// always a tab in exactly one group: panels move, they never close. Pure helpers.
export const GROUPS = ["top", "left", "right"];
export const PLAN_IDS = ["parts", "status"];
/** Where a panel lands when a layout doesn't place it yet. */
export const HOME = { parts: "top", status: "top", sketch: "left", diagram: "left", doc: "right", files: "right", repo: "right" };
const old = { links: "files" };
const mapId = (id) => old[id] || id;
const weight = (w) => (Number.isFinite(w) && w > 0 ? Math.min(6, Math.max(0.2, w)) : 1);

function clean(g, valid, seen) {
  const tabs = (Array.isArray(g?.tabs) ? g.tabs : [])
    .map(mapId)
    .filter((id) => typeof id === "string" && valid.includes(id) && !seen.has(id) && seen.add(id));
  const on = tabs.includes(mapId(g?.on)) ? mapId(g.on) : tabs[0] || "";
  return { tabs, on };
}

/**
 * Give every valid panel a tab. A missing one joins its home group, or the
 * other bottom group when its home row was emptied on purpose. Shown tabs stay.
 */
export function complete(layout, valid) {
  const missing = valid.filter((id) => !GROUPS.some((g) => layout[g].tabs.includes(id)));
  if (!missing.length) return layout;
  const out = { top: { ...layout.top }, left: { ...layout.left }, right: { ...layout.right } };
  for (const id of missing) {
    let g = HOME[id] || "right";
    if (g !== "top" && !out[g].tabs.length) g = g === "left" ? "right" : "left";
    if (g !== "top" && !out[g].tabs.length) g = HOME[id] || "right";
    out[g] = { ...out[g], tabs: [...out[g].tabs, id], on: out[g].on || id };
  }
  return out;
}

/** Clean a stored layout; null when there is nothing usable. Old column rows migrate. */
export function normalizeLayout(raw, valid) {
  if (!raw || typeof raw !== "object") return null;
  const seen = new Set();
  if (raw.top || raw.left || raw.right) {
    const top = clean(raw.top, valid, seen);
    const left = { ...clean(raw.left, valid, seen), w: weight(raw.left?.w) };
    const right = { ...clean(raw.right, valid, seen), w: weight(raw.right?.w) };
    if (!top.tabs.length && !left.tabs.length && !right.tabs.length) return null;
    // The top group always holds a tab: Parts comes home if it was left empty.
    if (!top.tabs.length && valid.includes(PLAN_IDS[0])) {
      for (const g of [left, right]) if (g.tabs.includes(PLAN_IDS[0])) {
        g.tabs = g.tabs.filter((t) => t !== PLAN_IDS[0]);
        if (g.on === PLAN_IDS[0]) g.on = g.tabs[0] || "";
      }
      Object.assign(top, { tabs: [PLAN_IDS[0]], on: PLAN_IDS[0] });
    }
    return complete({ top, left, right }, valid);
  }
  // A row of 1-4 columns: the first is the left group, the rest join the right.
  const cols = (Array.isArray(raw.cols) ? raw.cols : []).filter((c) => Array.isArray(c?.tabs) && c.tabs.length);
  if (!cols.length) return null;
  const top = clean({ tabs: PLAN_IDS }, valid, seen);
  const left = { ...clean(cols[0], valid, seen), w: weight(cols[0].w) };
  const rest = cols.slice(1);
  const right = { ...clean({ tabs: rest.flatMap((c) => c.tabs), on: rest[0]?.on }, valid, seen), w: weight(rest[0]?.w) };
  if (!left.tabs.length && !right.tabs.length) return null;
  return complete({ top, left, right }, valid);
}

/** The layout to use: the stored one, else Parts/Status on top and the old two slots below. */
export function layoutOf(p, valid, slots) {
  const own = normalizeLayout(p.layout, valid);
  if (own) return own;
  const [a, b] = [...new Set(slots.map(mapId))];
  const seen = new Set();
  return complete({
    top: clean({ tabs: PLAN_IDS }, valid, seen),
    left: { ...clean({ tabs: [a] }, valid, seen), w: 1 },
    right: { ...clean({ tabs: [b] }, valid, seen), w: 1 },
  }, valid);
}

export const idsOf = (layout) => GROUPS.flatMap((g) => layout[g].tabs);
export const groupOf = (layout, id) => GROUPS.find((g) => layout[g].tabs.includes(id));
/** The panel each group shows. */
export const shownOf = (layout) => GROUPS.map((g) => layout[g].on).filter(Boolean);
const put = (layout, g, v) => ({ ...layout, [g]: { ...layout[g], ...v } });

/** Show `id` in its group. */
export function setOn(layout, id) {
  const g = groupOf(layout, id);
  return !g || layout[g].on === id ? layout : put(layout, g, { on: id });
}

/**
 * Can group `g` lose one tab? The top group keeps one; one bottom group may
 * empty out (the other then spans the row), never both.
 */
const canShrink = (layout, g) =>
  layout[g].tabs.length > 1 || (g !== "top" && layout[g === "left" ? "right" : "left"].tabs.length > 0);

/**
 * Move `id` into group `g` at tab `index` (counted without `id`). It becomes the
 * shown tab there. The top group's last tab stays. Returns the same object
 * when nothing changes.
 */
export function movePanel(layout, id, g, index = Infinity) {
  const from = groupOf(layout, id);
  if (!from || !layout[g]) return layout;
  // Leaving a group empty is fine only when the row below keeps a panel.
  const other = from === "left" ? "right" : "left";
  if (from !== g && !canShrink(layout, from) && !(from !== "top" && g === other)) return layout;
  const source = layout[from].tabs.filter((t) => t !== id);
  const base = from === g ? source : layout[g].tabs;
  const i = Math.max(0, Math.min(base.length, index));
  const tabs = [...base.slice(0, i), id, ...base.slice(i)];
  if (from === g) {
    if (tabs.join() === layout[g].tabs.join()) return layout;
    return put(layout, g, { tabs, on: id });
  }
  const { on } = layout[from];
  const next = put(layout, from, { tabs: source, on: on === id ? source[0] || "" : on });
  return put(next, g, { tabs, on: id });
}

export const setWeights = (layout, [l, r]) => ({
  ...layout,
  left: { ...layout.left, w: l ?? layout.left.w },
  right: { ...layout.right, w: r ?? layout.right.w },
});
