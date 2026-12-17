import { normalizeLayout } from "./panels/layoutModel.js";
export const uid = () => crypto.randomUUID();
export const storageKey = "planner-bare-1";

export const sectionOf = (t) => t.tag?.trim() || "General";
export const sectionsOf = (p) => [
  ...new Set([...(p.sections || []), ...p.tasks.map(sectionOf)]),
];

/** How finished one task is, 0..1. Done is 1; otherwise steps done / steps total. */
export function taskFraction(t) {
  if (t.status === 2) return 1;
  const steps = t.steps || [];
  return steps.length ? steps.filter((s) => s.done).length / steps.length : 0;
}

/** Checked steps fill the completed segment. Only the unfinished share of
 * an active task is blue, so the two segments never count work twice. */
export function progress(tasks) {
  const total = tasks.length;
  let done = 0, sum = 0, remaining = 0;
  for (const task of tasks) {
    const fraction = taskFraction(task);
    sum += fraction;
    if (task.status === 2) done++;
    if (task.status === 1) remaining += 1 - fraction;
  }
  const completed = total ? (100 * sum) / total : 0;
  const doing = total ? (100 * remaining) / total : 0;
  return { done, total, sum, completed, doing, percent: Math.round(completed) };
}
/** Per-section completion, in section order. */
export function sectionProgress(p) {
  return sectionsOf(p).map((name) => ({
    name,
    ...progress(p.tasks.filter((t) => sectionOf(t) === name)),
  }));
}

/** Move step `id` before step `before` (or last). Returns a new array. */
export function reorderSteps(steps, id, before) {
  const step = steps.find((s) => s.id === id);
  if (!step || before === id) return steps;
  const rest = steps.filter((s) => s.id !== id);
  const i = rest.findIndex((s) => s.id === before);
  rest.splice(i < 0 ? rest.length : i, 0, step);
  return rest;
}

export const PRIORITIES = ["none", "low", "med", "high"];

export const STATUSES = ["To do", "In progress", "Done"];
const statusOf = (t) => (t.status === 1 || t.status === 2 ? t.status : 0);

export function tasksByStatus(tasks) {
  const groups = STATUSES.map(() => []);
  for (const t of tasks) groups[statusOf(t)].push(t);
  return groups;
}

export const toggleTask = (t) => ({
  ...t,
  status: (statusOf(t) + 1) % 3,
});

export const PANEL_IDS = ["sketch", "doc", "files", "team", "diagram", "repo"];
export const LAYOUT_PANELS = ["sketch", "doc", "files", "diagram", "repo"];
export const DEFAULT_PANELS = ["sketch", "doc"];
export const MEMBER_COLORS = ["#5eb8ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];
export const DEFAULT_FEATURES = { steps: true, assignees: true, ring: true, typeAnywhere: true };

/** A fresh project. `opts` may carry icon, tint, bg, panels, enabled, features, members. */
export function newProject(name, opts = {}) {
  return normalize({
    id: uid(),
    name,
    tasks: [],
    sections: [],
    lines: [],
    note: "",
    icon: opts.icon,
    tint: opts.tint,
    bg: opts.bg,
    panels: opts.panels,
    enabled: opts.enabled,
    layout: opts.layout,
    features: opts.features,
    members: opts.members,
  });
}

/** One task per line. Strips bullets and numbering; `[x]` marks it done. */
export function parseLines(text) {
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
    .map((line) => {
      let status = 0;
      const title = line
        .replace(/^\[([ xX])\]\s*/, (_, mark) => {
          if (mark !== " ") status = 2;
          return "";
        })
        .trim();
      return { title, status };
    })
    .filter((t) => t.title);
}

/**
 * Resolve "Section: task" against the project's sections. An exact
 * (case-insensitive) name wins, then a unique prefix. Without a match the
 * whole line is the title and it goes to the fallback section.
 */
export function route(line, sections, fallback) {
  const m = /^([^:\n]{1,40}):\s*(\S.*)$/.exec(line.trim());
  if (m) {
    const key = m[1].trim().toLowerCase();
    const exact = sections.find((s) => s.toLowerCase() === key);
    const prefix = sections.filter((s) => s.toLowerCase().startsWith(key));
    const hit = exact || (prefix.length === 1 ? prefix[0] : "");
    if (hit) return { section: hit, title: m[2].trim() };
  }
  return { section: fallback || sections[0] || "General", title: line.trim() };
}

/** Turn free text into tasks, each routed by an optional "Section:" prefix. */
export function capture(p, text, fallback) {
  const sections = sectionsOf(p);
  const items = parseLines(text).map((t) => {
    const r = route(t.title, sections, fallback);
    return { id: uid(), title: r.title, tag: r.section, status: t.status };
  });
  return items;
}

export function moveSection(p, name, newName) {
  const sections = sectionsOf(p)
    .map((s) => (s === name ? newName : s))
    .filter(Boolean);
  const tasks = p.tasks.map((t) =>
    sectionOf(t) === name ? { ...t, tag: newName || "" } : t,
  );
  return { sections: [...new Set(sections)], tasks };
}

/** A numeric destination is a status. Section names are always strings. */
export function reorderTask(p, id, destination, before) {
  const task = p.tasks.find((t) => t.id === id);
  if (!task || before === id) return null;
  const byStatus = typeof destination === "number";
  const group = byStatus ? statusOf : sectionOf;
  const moved = byStatus
    ? { ...task, status: destination }
    : { ...task, tag: destination };
  const tasks = p.tasks.filter((t) => t.id !== id);
  const index = tasks.findIndex((t) => t.id === before);
  tasks.splice(index < 0 ? tasks.length : index, 0, moved);
  // Keep the other view's order when changing only the group is enough.
  const nextInGroup = (list, row) =>
    list.slice(list.indexOf(row) + 1).find((t) => group(t) === destination);
  if (nextInGroup(p.tasks, task) === nextInGroup(tasks, moved)) {
    if (group(task) === destination) return null;
    if (byStatus) return { tasks: p.tasks.map((t) => t === task ? moved : t) };
  }
  if (byStatus) return { tasks };
  return { tasks, sections: sectionsOf(p) };
}

export function reorderSection(p, name, before) {
  const list = sectionsOf(p).filter((s) => s !== name);
  const i = list.indexOf(before);
  list.splice(i < 0 ? list.length : i, 0, name);
  return { sections: list };
}

/* Notes: lines that start with "- " can become tasks. A converted line is
   rewritten to start with "✓ " so it can't be added twice. */
export const ideaLine = /^\s*[-*•]\s+(?!\[[xX]\])(\S.*)$/;
export const doneLine = /^\s*✓\s+(.*)$/;
export function convertLine(text, index, sections, fallback) {
  const lines = text.split("\n");
  const m = ideaLine.exec(lines[index] || "");
  if (!m) return null;
  const { section, title } = route(m[1], sections, fallback);
  lines[index] = "✓ " + title;
  return { text: lines.join("\n"), title, section };
}

const str = (v) => typeof v === "string";

/** Bring any saved or imported project up to the current shape. */
export function normalize(raw) {
  if (!raw || typeof raw !== "object") return null;
  const p = { ...raw };
  delete p.deadline;
  p.id = str(p.id) && p.id ? p.id : uid();
  p.name = str(p.name) && p.name.trim() ? p.name : "Untitled";
  const seen = new Set();
  p.tasks = (Array.isArray(p.tasks) ? p.tasks : [])
    .filter((t) => t && str(t.title))
    .map((t) => {
      let id = str(t.id) && t.id ? t.id : uid();
      if (seen.has(id)) id = uid();
      seen.add(id);
      const { end, ...rest } = t;
      return {
        ...rest,
        id,
        tag: str(t.tag) ? t.tag : "",
        status: statusOf(t),
        description: str(t.description) ? t.description : "",
        assignee: str(t.assignee) ? t.assignee : "",
        priority: Number.isInteger(t.priority) && t.priority > 0 && t.priority < 4 ? t.priority : 0,
        links: Array.isArray(t.links)
          ? t.links
              .filter((l) => l && str(l.url) && l.url.trim())
              .map((l) => ({
                id: str(l.id) && l.id ? l.id : uid(),
                url: l.url.trim(),
                title: str(l.title) ? l.title : "",
              }))
          : [],
        steps: Array.isArray(t.steps)
          ? t.steps
              .filter((s) => s && str(s.title))
              .map((s) => ({
                id: str(s.id) ? s.id : uid(),
                title: s.title,
                done: !!s.done,
              }))
          : [],
      };
    });
  p.sections = Array.isArray(p.sections) ? p.sections.filter(str) : [];
  p.lines = Array.isArray(p.lines) ? p.lines.filter(str) : [];
  if (p.inkColors !== undefined && !Array.isArray(p.inkColors))
    delete p.inkColors;
  if (p.sketchLabels !== undefined)
    p.sketchLabels = Array.isArray(p.sketchLabels)
      ? p.sketchLabels.filter(
          (a) =>
            a && str(a.text) && Number.isFinite(a.x) && Number.isFinite(a.y),
        )
      : [];
  if (!str(p.note)) {
    // Older versions kept a brief plus several named notes; fold them into one.
    const parts = [];
    if (str(p.brief) && p.brief.trim()) parts.push(p.brief.trim());
    for (const n of Array.isArray(p.notes) ? p.notes : [])
      if (n && str(n.text) && n.text.trim())
        parts.push((str(n.title) ? "## " + n.title + "\n" : "") + n.text.trim());
    p.note = parts.join("\n\n");
  }
  const hex = (v) => str(v) && /^#[0-9a-f]{6}$/i.test(v);
  if (!hex(p.tint)) delete p.tint;
  p.icon = str(p.icon) && /^[A-Z][A-Za-z0-9]*$/.test(p.icon) ? p.icon : "Folder";
  p.bg = hex(p.bg) ? p.bg : "#000000";
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => str(x) && x).map((x) => (x === "links" ? "files" : x)) : []);
  const slots = ids(p.panels);
  const left = slots[0] || DEFAULT_PANELS[0];
  const right =
    slots[1] && slots[1] !== left
      ? slots[1]
      : DEFAULT_PANELS.find((d) => d !== left);
  p.panels = [left, right];
  p.enabled = Array.isArray(p.enabled)
    ? [...new Set([...ids(p.enabled), left, right])]
    : [...new Set([...PANEL_IDS, left, right])];
  p.layout = normalizeLayout(p.layout, LAYOUT_PANELS) || {
    cols: [left, right].filter((id) => LAYOUT_PANELS.includes(id)).map((id) => ({ tabs: [id], on: id, w: 1 })),
  };
  if (!p.layout.cols.length) p.layout = { cols: [{ tabs: ["sketch"], on: "sketch", w: 1 }] };
  const f = p.features && typeof p.features === "object" ? p.features : {};
  p.features = Object.fromEntries(
    Object.entries(DEFAULT_FEATURES).map(([k, d]) => [k, typeof f[k] === "boolean" ? f[k] : d]),
  );
  const memberIds = new Set();
  const emails = new Map();
  const aliases = new Map();
  p.members = (Array.isArray(p.members) ? p.members : [])
    .map((m, i) => {
      const o = str(m) ? { name: m } : m;
      if (!o) return null;
      const email = str(o.email) ? o.email.trim().toLowerCase() : "";
      const name = (str(o.name) && o.name.trim()) || email.split("@")[0];
      if (!name) return null;
      let id = str(o.id) && o.id ? o.id : str(m) ? m : uid();
      if (email && emails.has(email)) {
        if (!memberIds.has(id)) aliases.set(id, emails.get(email));
        return null;
      }
      if (memberIds.has(id)) id = uid();
      memberIds.add(id);
      if (email) emails.set(email, id);
      return {
        id,
        email,
        name,
        ...(str(o.image) && /^https:\/\//i.test(o.image.trim()) && { image: o.image.trim() }),
        ...(Number.isFinite(o.updatedAt) && { updatedAt: o.updatedAt }),
        color: hex(o.color) ? o.color : MEMBER_COLORS[i % MEMBER_COLORS.length],
      };
    })
    .filter(Boolean);
  if (aliases.size)
    p.tasks = p.tasks.map(t => aliases.has(t.assignee) ? { ...t, assignee: aliases.get(t.assignee) } : t);
  return p;
}

export function load(json) {
  try {
    const data = JSON.parse(json || "[]");
    return Array.isArray(data) ? data.map(normalize).filter(Boolean) : [];
  } catch {
    return [];
  }
}
