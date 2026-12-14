import { day, distance, shift, schedule, arrange } from "./plan.js";

export function monthDays(visible, monday = true) {
  const first = visible.slice(0, 8) + "01";
  const weekday = new Date(first + "T12:00:00").getDay();
  const start = shift(first, -((weekday + (monday ? 6 : 0)) % 7));
  const next = changeMonth(first, 1);
  const count = Math.ceil(distance(start, next) / 7) * 7;
  return Array.from({ length: count }, (_, i) => shift(start, i));
}
export function changeMonth(visible, amount) {
  const first = new Date(visible.slice(0, 8) + "01T12:00:00");
  first.setMonth(first.getMonth() + amount);
  return day(first);
}
export function moveDue(task, end) {
  const span =
    task.start && task.end ? Math.max(0, distance(task.start, task.end)) : 0;
  return schedule(task, shift(end, -span));
}
export function setStage(t, status) {
  if (t.status === status) return t;
  return { ...t, status, previous: status === 2 ? t.status : undefined };
}
export function spanOnGrid(t, start, count) {
  if (!t.start) return null;
  const a = distance(start, t.start),
    b = distance(start, t.end || t.start) + 1;
  if (b <= 0 || a >= count) return null;
  return {
    left: Math.max(0, a),
    width: Math.min(count, b) - Math.max(0, a),
    before: a < 0,
    after: b > count,
  };
}
export function dependencyMap(tasks, focus) {
  let rows = tasks;
  if (focus) {
    const set = new Set([focus]);
    const byId = new Map(tasks.map((t) => [t.id, t]));
    let item = byId.get(focus);
    while (item?.after && !set.has(item.after)) {
      set.add(item.after);
      item = byId.get(item.after);
    }
    const follow = new Set([focus]);
    for (let size = -1; size !== follow.size;) {
      size = follow.size;
      for (const t of tasks) if (follow.has(t.after)) follow.add(t.id);
    }
    rows = tasks.filter((t) => set.has(t.id) || follow.has(t.id));
  }
  const coords = arrange(rows);
  const points = rows.map((task) => ({
    task,
    x: Math.round((coords[task.id].x / 314) * 213),
    y: Math.round((coords[task.id].y / 151) * 83),
  }));
  const byId = new Map(points.map((a) => [a.task.id, a]));
  return {
    points,
    edges: points
      .filter((a) => byId.has(a.task.after))
      .map((a) => [byId.get(a.task.after), a]),
    width: Math.max(0, ...points.map((n) => n.x)) + 177,
    height: Math.max(0, ...points.map((n) => n.y)) + 66,
  };
}
