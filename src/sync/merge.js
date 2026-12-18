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
];

const keyOf = (x) => (typeof x === "string" ? x : x?.id ?? x?.name);
const stampOf = (x, doc) =>
  typeof x === "string" ? doc.sectionStamps?.[x] ?? 0 : x?.updatedAt ?? 0;
const canon = (x) => JSON.stringify(x);

function pick(a, b, stamp) {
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
  const out = { ...next };
  const deleted = { ...(next.deleted || prev.deleted || {}) };
  let changed = false;
  for (const [field, prefix] of LISTS) {
    if (!prev[field] && !next[field]) continue;
    const before = new Map((prev[field] || []).map((x) => [x.id, x]));
    const seen = new Set();
    out[field] = (next[field] || []).map((x) => {
      seen.add(x.id);
      const old = before.get(x.id);
      if (old && canon({ ...old, updatedAt: 0 }) === canon({ ...x, updatedAt: 0 })) return x;
      changed = true;
      delete deleted[`${prefix}:${x.id}`];
      return { ...x, updatedAt: now };
    });
    for (const id of before.keys())
      if (!seen.has(id)) {
        deleted[`${prefix}:${id}`] = now;
        changed = true;
      }
  }
  const stamps = { ...(next.sectionStamps || prev.sectionStamps || {}) };
  const ps = new Set((prev.sections || []).map(keyOf));
  const ns = new Set((next.sections || []).map(keyOf));
  for (const s of ns) if (!ps.has(s)) { stamps[s] = now; delete deleted[`section:${s}`]; changed = true; }
  for (const s of ps) if (!ns.has(s)) { deleted[`section:${s}`] = now; changed = true; }
  if (Object.keys(stamps).length) out.sectionStamps = stamps;
  if (Object.keys(deleted).length) out.deleted = deleted;
  // anything else (name, note, sketch, panels...) changed?
  const strip = (d) => {
    const { tasks, members, sections, deleted, sectionStamps, updatedAt, ...rest } = d;
    return canon(rest);
  };
  if (strip(prev) !== strip(next)) changed = true;
  if (!changed) return next;
  out.updatedAt = now;
  return out;
}
