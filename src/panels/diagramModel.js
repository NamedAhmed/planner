import { sectionOf } from "../model.js";

export const nodeWidth = 216;
export const nodeHeight = 60;
/** Same spacing as the background dots, so arranged nodes sit on the grid. */
export const grid = 24;

// Keep the first prerequisite in the original field for older projects.
export function prerequisites(task) {
  return [...new Set([task.after, ...(Array.isArray(task.alsoAfter) ? task.alsoAfter : [])].filter(Boolean))];
}

export function wouldCycle(tasks, from, to) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const stack = [from], seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const t = byId.get(id);
    if (t) stack.push(...prerequisites(t));
  }
  return false;
}

/** Longest prerequisite chain determines column globally, even across parts. */
export function layout(tasks, positions = {}, parts = [], assets = [], hidden = []) {
  const off = new Set(hidden);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const incoming = new Map(), outgoing = new Map(), depth = new Map();
  const queue = [], groups = new Map(parts.map((name) => [name, []]));
  for (const task of tasks) {
    const prev = prerequisites(task).filter((id) => byId.has(id));
    incoming.set(task.id, prev);
    if (!prev.length) queue.push(task.id);
    for (const id of prev) {
      if (!outgoing.has(id)) outgoing.set(id, []);
      outgoing.get(id).push(task.id);
    }
    const name = sectionOf(task);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(task);
  }
  const remaining = new Map(tasks.map(({ id }) => [id, incoming.get(id).length]));
  for (const id of queue) {
    for (const next of outgoing.get(id) || []) {
      depth.set(next, Math.max(depth.get(next) || 0, (depth.get(id) || 0) + 1));
      remaining.set(next, remaining.get(next) - 1);
      if (!remaining.get(next)) queue.push(next);
    }
  }

  const points = [], lanes = [];
  let top = 0, width = nodeWidth + 32, height = 0;
  function lane(name, rows, asset = false) {
    const count = new Map();
    let length = 0;
    for (const task of rows) {
      if (off.has(task.id)) continue;
      const col = depth.get(task.id) || 0;
      const index = count.get(col) || 0;
      count.set(col, index + 1);
      length = Math.max(length, index + 1);
      const pos = positions[task.id];
      const x = pos?.x ?? grid + col * (nodeWidth + 2 * grid);
      const y = pos?.y ?? top + grid + index * (nodeHeight + 12);
      const blockers = (incoming.get(task.id) || []).map((id) => byId.get(id)).filter((t) => t.status !== 2);
      points.push({ task, x, y, blockers, asset });
      width = Math.max(width, x + nodeWidth + 20);
      height = Math.max(height, y + nodeHeight + 12);
    }
    lanes.push({ name, top, asset });
    top += 2 * grid + length * (nodeHeight + 12);
  }
  for (const [name, rows] of groups) lane(name, rows);
  if (assets.length) lane("References", assets, true);
  const at = new Map(points.map((a) => [a.task.id, a]));
  const edges = points.flatMap((b) => (incoming.get(b.task.id) || []).filter((id) => at.has(id)).map((id) => [at.get(id), b]));
  return { points, lanes, edges, width, height: Math.max(top, height) };
}

const sidesOf = (r) => [
  { x: r.x + r.w, y: r.y + r.h / 2, nx: 1, ny: 0 },
  { x: r.x, y: r.y + r.h / 2, nx: -1, ny: 0 },
  { x: r.x + r.w / 2, y: r.y + r.h, nx: 0, ny: 1 },
  { x: r.x + r.w / 2, y: r.y, nx: 0, ny: -1 },
];

/** Nearest pair of side midpoints where the exit faces the target and the entry faces back. */
export function ports(a, b) {
  const point = !b.w && !b.h;
  const targets = point ? [{ x: b.x, y: b.y }] : sidesOf(b);
  let best = null;
  for (const from of sidesOf(a)) {
    for (const to of targets) {
      const dx = to.x - from.x, dy = to.y - from.y;
      if (from.nx * dx + from.ny * dy < 0) continue;
      if (!point && to.nx * dx + to.ny * dy > 0) continue;
      const d = Math.hypot(dx, dy);
      if (!best || d < best.d - 0.5) best = { from, to, d };
    }
  }
  if (!best) {
    // Overlapping boxes: fall back to the dominant direction between centres.
    const dx = b.x + b.w / 2 - (a.x + a.w / 2), dy = b.y + b.h / 2 - (a.y + a.h / 2);
    const i = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 1) : (dy >= 0 ? 2 : 3);
    best = { from: sidesOf(a)[i], to: point ? targets[0] : sidesOf(b)[[1, 0, 3, 2][i]] };
  }
  const { from, to } = best;
  return { from, to: point ? { ...to, nx: -from.nx, ny: -from.ny } : to };
}

/** Smooth connector between two rects {x,y,w,h} (a zero-size rect is a loose end), routed from the nearest sides. */
export function edgePath(a, b) {
  const { from, to } = ports(a, b);
  const bend = Math.min(140, Math.max(32, Math.hypot(to.x - from.x, to.y - from.y) / 2.5));
  const c1 = { x: from.x + from.nx * bend, y: from.y + from.ny * bend };
  const c2 = { x: to.x + to.nx * bend, y: to.y + to.ny * bend };
  const mid = { x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8, y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8 };
  const ux = -to.nx, uy = -to.ny;
  const head = `M${to.x - ux * 9 - uy * 5} ${to.y - uy * 9 + ux * 5} L${to.x} ${to.y} L${to.x - ux * 9 + uy * 5} ${to.y - uy * 9 - ux * 5}`;
  return { d: `M${from.x} ${from.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${to.x} ${to.y}`, head, mid };
}

/** Magnetic snap: pull onto the grid only when already close to it. */
export function snapLight(value, reach = 6, gap = grid) {
  const g = Math.round(value / gap) * gap;
  return Math.abs(g - value) <= reach ? g : value;
}

/** Ids of nodes that touch the world-space box {x,y,w,h}. */
export function nodesIn(points, box) {
  return points.filter((a) => a.x < box.x + box.w && a.x + nodeWidth > box.x && a.y < box.y + box.h && a.y + nodeHeight > box.y)
    .map((a) => a.task.id);
}

/** Once a node is dragged every node keeps its current x,y, so nothing re-flows afterwards. */
export function placeNodes(points, positions = {}, updates = {}) {
  const next = { ...positions };
  for (const a of points) if (!next[a.task.id]) next[a.task.id] = { x: a.x, y: a.y };
  for (const [id, pos] of Object.entries(updates)) next[id] = { x: Math.round(pos.x), y: Math.round(pos.y) };
  return next;
}
export const movedPositions = (points, positions, id, pos) => placeNodes(points, positions, { [id]: pos });

/** Camera {x,y,k} that shows every point inside a viewport of the given size. */
export function fitView(points, size, min = 0.1, max = 1, top = 0) {
  if (!points.length) return { x: 0, y: 0, k: 1 };
  const x0 = Math.min(...points.map((a) => a.x)), y0 = Math.min(...points.map((a) => a.y));
  const x1 = Math.max(...points.map((a) => a.x + nodeWidth)), y1 = Math.max(...points.map((a) => a.y + nodeHeight));
  const pad = 32;
  // `top` keeps the first row clear of the floating toolbar.
  const k = Math.min(max, Math.max(min, Math.min((size.w - pad * 2) / (x1 - x0), (size.h - top - pad * 2) / (y1 - y0))));
  return { k, x: (size.w - (x1 - x0) * k) / 2 - x0 * k, y: top + (size.h - top - (y1 - y0) * k) / 2 - y0 * k };
}

/** Auto-arrange: lanes by part, written out as explicit positions. */
export function arrange(tasks, parts, assets, hidden = []) {
  const out = {};
  for (const a of layout(tasks, {}, parts, assets, hidden).points) out[a.task.id] = { x: a.x, y: a.y };
  return out;
}
