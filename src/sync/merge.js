// Pure merge of two project docs. No DOM, no network.
// Lists merged by id with per-item `updatedAt` (ms) last-writer-wins.
// Deletions are tombstones in `doc.deleted`: { "task:<id>": ts, "member:<id>": ts, "page:<id>": ts, "section:<name>": ts }.
// Sections may be plain strings (current model) or {id|name, updatedAt}; string sections take
// their timestamp from `doc.sectionStamps[name]`.

const LISTS = [
  ["tasks", "task"],
  ["members", "member"],
  // Doc pages merge by id, so two people editing different pages both keep their work.
  ["pages", "page"],
  ["bookmarks", "bookmark"],
  ["diagramAssets", "asset"],
];

// Device state is persisted locally, but never votes in a shared conflict.
const PRIVATE = ["layout", "enabled", "panels", "activeBoard", "activeDoc", "diagramFocus", "diagramHidden"];
export function sharedDoc(project) {
  const doc = { ...project };
  for (const key of PRIVATE) delete doc[key];
  return doc;
}

export function receiveProject(local, remote) {
  const merged = mergeProjects(sharedDoc(local), sharedDoc(remote));
  // Older servers resolve the entire board using the project timestamp.
  // If their newest snapshot missed local ink, publish the union as a
  // new revision. Leave item timestamps alone so erasures still win.
  if (merged.updatedAt === (remote.updatedAt ?? 0) &&
      canon(merged.boards) !== canon(remote.boards)) {
    merged.updatedAt++;
  }
  for (const key of PRIVATE) if (key in local) merged[key] = local[key];
  return merged;
}

const keyOf = (x) => (typeof x === "string" ? x : x?.id ?? x?.name);
const stampOf = (x, doc) =>
  typeof x === "string" ? doc.sectionStamps?.[x] ?? 0 : x?.updatedAt ?? 0;
// Convex and browsers can return object properties in different orders.
export const canon = (x) => JSON.stringify(x, (_, value) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);

function pick(a, b, stamp) {
  if (a === b) return a;
  const sa = stamp(a), sb = stamp(b);
  if (sa !== sb) return sa > sb ? a : b;
  return canon(a) >= canon(b) ? a : b; // deterministic on ties, order independent
}

function mergeList(a, b, prefix, docA, docB, deleted, stamp = (x) => x?.updatedAt ?? 0) {
  const map = new Map();
  for (const x of [...(a || []), ...(b || [])]) {
    const k = keyOf(x);
    if (k == null) continue;
    map.set(k, map.has(k) ? pick(map.get(k), x, stamp) : x);
  }
  const out = [];
  for (const [k, x] of map) {
    const t = deleted[`${prefix}:${k}`];
    if (t !== undefined && t >= stamp(x)) continue;
    out.push(x);
  }
  return out;
}

/** Keep the order of `first`, then new ids from `second`. */
function ordered(items, first, second) {
  const rank = new Map();
  [...(first || []), ...(second || [])].forEach((x) => {
    const k = keyOf(x);
    if (!rank.has(k)) rank.set(k, rank.size);
  });
  return items.slice().sort((x, y) => rank.get(keyOf(x)) - rank.get(keyOf(y)));
}

export function mergeProjects(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  const deleted = { ...(local.deleted || {}) };
  for (const [k, t] of Object.entries(remote.deleted || {}))
    deleted[k] = Math.max(deleted[k] ?? 0, t);

  // scalar/other fields: the doc edited most recently wins as a whole
  const base = pick(local, remote, (d) => d.updatedAt ?? 0);
  const out = { ...base };

  if (local.boards || remote.boards) {
    const first = base.boards || [], second = (base === local ? remote : local).boards || [];
    const left = new Map(first.map(b => [b.id, b]));
    const right = new Map(second.map(b => [b.id, b]));
    out.boards = mergeList(first, second, "board", local, remote, deleted).map(board => {
      const a = left.get(board.id), b = right.get(board.id);
      // A page rename and an edit to a stroke are independent operations.
      const order = !a ? b : !b ? a : pick(a, b, x => x.orderAt ?? x.updatedAt ?? 0);
      const other = order === a ? b : a;
      const items = mergeList(order.items, other?.items, "item:" + board.id, local, remote, deleted);
      return { ...board, ...(order.orderAt && { orderAt: order.orderAt }), items };
    });
  }

  for (const [field, prefix] of LISTS) {
    if (!local[field] && !remote[field]) continue;
    const merged = mergeList(local[field], remote[field], prefix, local, remote, deleted);
    // order from the winning doc first, so reorders by the latest writer stick
    const winner = base === local ? local : remote;
    const other = base === local ? remote : local;
    out[field] = ordered(merged, winner[field], other[field]);
  }

  const stamps = { ...(local.sectionStamps || {}) };
  for (const [k, t] of Object.entries(remote.sectionStamps || {}))
    stamps[k] = Math.max(stamps[k] ?? 0, t);
  const sectionStamp = (x) => (typeof x === "string" ? stamps[x] ?? 0 : x?.updatedAt ?? 0);
  const secs = mergeList(local.sections, remote.sections, "section", local, remote, deleted, sectionStamp);
  const winner = base === local ? local : remote;
  const other = base === local ? remote : local;
  out.sections = ordered(secs, winner.sections, other.sections);
  if (Object.keys(stamps).length) out.sectionStamps = stamps;
  if (Object.keys(deleted).length) out.deleted = deleted;
  out.updatedAt = Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0);
  return out;
}

/**
 * Call on every local edit: stamps changed/new items with `now`, records tombstones for
 * removed items, bumps doc.updatedAt. Returns `next` unchanged (same ref) if nothing changed.
 */
export function stampChanges(prev, next, now = Date.now()) {
  if (!prev || prev === next) return next;
  now = Math.max(now, (prev.updatedAt || 0) + 1);
  const out = { ...next };
  const deleted = { ...(next.deleted || prev.deleted || {}) };
  let changed = false;
  function stampList(oldList, newList, prefix) {
    const before = new Map((oldList || []).map((x) => [x.id, x]));
    const seen = new Set();
    const result = (newList || []).map((x) => {
      seen.add(x.id);
      const old = before.get(x.id);
      if (old === x) return x;
      if (old && canon({ ...old, updatedAt: 0 }) === canon({ ...x, updatedAt: 0 }))
        return old.updatedAt === x.updatedAt ? x : old;
      changed = true;
      delete deleted[`${prefix}:${x.id}`];
      return { ...x, updatedAt: now };
    });
    for (const id of before.keys())
      if (!seen.has(id)) {
        deleted[`${prefix}:${id}`] = now;
        changed = true;
      }
    if (!changed && oldList?.some((x, i) => x.id !== result[i]?.id)) changed = true;
    return result;
  }
  for (const [field, prefix] of LISTS) {
    if (prev[field] === next[field]) continue;
    out[field] = stampList(prev[field], next[field], prefix);
  }
  if (next.boards && prev.boards !== next.boards) {
    const byId = new Map(prev.boards?.map(b => [b.id, b]));
    const metadata = ({ items, orderAt, ...meta }) => meta;
    const meta = stampList(prev.boards?.map(metadata), next.boards.map(metadata), "board");
    out.boards = next.boards.map((board, i) => {
      const old = byId.get(board.id);
      if (old === board) return old;
      const items = stampList(old?.items, board.items, "item:" + board.id);
      const reordered = old?.items.length !== items.length || items.some((x, j) => old.items[j].id !== x.id);
      const orderAt = reordered ? now : old?.orderAt;
      return { ...meta[i], ...(orderAt && { orderAt }), items };
    });
  }
  const stamps = { ...(next.sectionStamps || prev.sectionStamps || {}) };
  const ps = new Set((prev.sections || []).map(keyOf));
  const ns = new Set((next.sections || []).map(keyOf));
  for (const s of ns) if (!ps.has(s)) { stamps[s] = now; delete deleted[`section:${s}`]; changed = true; }
  for (const s of ps) if (!ns.has(s)) { deleted[`section:${s}`] = now; changed = true; }
  if (Object.keys(stamps).length) out.sectionStamps = stamps;
  if (Object.keys(deleted).length) out.deleted = deleted;
  // Other shared fields such as the name or repository.
  const strip = (d) => {
    const { tasks, members, sections, boards, deleted, sectionStamps, updatedAt, ...rest } = sharedDoc(d);
    return canon(rest);
  };
  if (!changed && strip(prev) !== strip(next)) changed = true;
  if (!changed) return next;
  out.updatedAt = now;
  return out;
}
