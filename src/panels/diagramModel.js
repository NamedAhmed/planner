import { sectionOf } from "../model.js";

export const nodeWidth = 184;
export const nodeHeight = 44;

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
export function layout(tasks, positions = {}, parts = [], assets = []) {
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
      const col = depth.get(task.id) || 0;
      const index = count.get(col) || 0;
      count.set(col, index + 1);
      length = Math.max(length, index + 1);
      const pos = positions[task.id];
      const x = pos?.x ?? 12 + col * (nodeWidth + 54);
      const y = pos?.y ?? top + 32 + index * (nodeHeight + 12);
      const blockers = (incoming.get(task.id) || []).map((id) => byId.get(id)).filter((t) => t.status !== 2);
      points.push({ task, x, y, blockers, asset });
      width = Math.max(width, x + nodeWidth + 20);
      height = Math.max(height, y + nodeHeight + 12);
    }
    lanes.push({ name, top, asset });
    top += 36 + length * (nodeHeight + 12);
  }
  for (const [name, rows] of groups) lane(name, rows);
  if (assets.length) lane("References", assets, true);
  const at = new Map(points.map((a) => [a.task.id, a]));
  const edges = points.flatMap((b) => (incoming.get(b.task.id) || []).map((id) => [at.get(id), b]));
  return { points, lanes, edges, width, height: Math.max(top, height) };
}
