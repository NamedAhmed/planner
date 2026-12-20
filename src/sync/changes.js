import { canon } from "./merge.js";

const key = x => typeof x === "string" ? x : x.id;
const index = list => new Map(list.map(x => [key(x), x]));
const equal = (a, b) => a === b || canon(a) === canon(b);

// Apply only the difference between two snapshots. Unrelated peer edits
// stay in place, including fields changed on the same task during undo.
export function applyChange(current, before, after, editing = false) {
  const old = index(before), next = index(after), live = index(current);
  for (const [id, from] of old) {
    if (!live.has(id)) continue;
    const now = live.get(id), to = next.get(id);
    if (!to) {
      if (typeof now === "string" || equal({ ...now, updatedAt: 0 }, { ...from, updatedAt: 0 })) live.delete(id);
      continue;
    }
    if (from === to || typeof from === "string") continue;
    const result = { ...now };
    for (const k of new Set([...Object.keys(from), ...Object.keys(to)])) {
      if (k === "updatedAt" || equal(from[k], to[k])) continue;
      if (k === "items" && Array.isArray(now.items)) {
        result.items = applyChange(now.items, from.items, to.items, editing);
      } else if (editing || equal(now[k], from[k])) {
        if (k in to) result[k] = to[k];
        else delete result[k];
      }
    }
    live.set(id, result);
  }
  for (const [id, item] of next) {
    if (old.has(id)) continue;
    if (!live.has(id)) live.set(id, item);
    else if (editing && id === "home") {
      // Two edits can both materialize the implicit first page.
      const existing = live.get(id);
      live.set(id, item.items
        ? { ...existing, ...item, items: applyChange(existing.items, [], item.items, true) }
        : { ...existing, ...item });
    }
  }
  // Only reorder when this edit actually moved or inserted something.
  if (equal([...old.keys()].filter(id => next.has(id)), [...next.keys()])) return [...live.values()];
  const order = [...next.keys()].filter(id => live.has(id));
  let i = 0;
  return [...live].map(([id, item]) => next.has(id) ? live.get(order[i++]) : item);
}
