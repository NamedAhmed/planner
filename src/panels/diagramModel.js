/** Lay tasks out in columns by dependency depth (`task.after` = prerequisite id). */
export function layout(tasks, positions = {}) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const depth = (t) => {
    let d = 0;
    const seen = new Set([t.id]);
    for (let n = byId.get(t.after); n && !seen.has(n.id); n = byId.get(n.after)) {
      seen.add(n.id);
      d++;
    }
    return d;
  };
  const rows = [];
  const points = tasks.map((task) => {
    const col = depth(task);
    const row = (rows[col] = (rows[col] || 0) + 1) - 1;
    const pos = positions[task.id];
    return { task, x: pos?.x ?? col * 218, y: pos?.y ?? row * 56 };
  });
  const at = new Map(points.map((a) => [a.task.id, a]));
  return {
    points,
    edges: points.filter((a) => at.has(a.task.after)).map((a) => [at.get(a.task.after), a]),
    width: Math.max(0, ...points.map((a) => a.x)) + 172,
    height: Math.max(0, ...points.map((a) => a.y)) + 40,
  };
}

export function wouldCycle(tasks, from, to) {
  const previous = new Map(tasks.map((t) => [t.id, t.after]));
  const seen = new Set([to]);
  for (let id = from; id; id = previous.get(id)) {
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}
