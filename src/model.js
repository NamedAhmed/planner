export const uid = () => crypto.randomUUID();
export const storageKey = "planner-v1";

export const day = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export const pretty = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

export const starters = {
  Game: ["Concept", "Art", "Gameplay", "Sound", "Playtesting", "Polish"],
  App: ["Research", "Prototype", "Design", "Development", "Testing", "Release"],
  School: ["Research", "Outline", "First draft", "Review", "Presentation"],
};

export const sectionOf = (t) => t.tag?.trim() || "General";
export const sectionsOf = (p) => [
  ...new Set([...(p.sections || []), ...p.tasks.map(sectionOf)]),
];

export function progress(tasks) {
  const done = tasks.filter((t) => t.status === 2).length,
    total = tasks.length;
  return { done, total, percent: total ? Math.round((100 * done) / total) : 0 };
}
/** Per-section completion, in section order. */
export function sectionProgress(p) {
  return sectionsOf(p).map((name) => ({
    name,
    ...progress(p.tasks.filter((t) => sectionOf(t) === name)),
  }));
}

export const toggleTask = (t) => ({ ...t, status: t.status === 2 ? 0 : 2 });

export function newProject(name) {
  return { id: uid(), name, tasks: [], sections: [], lines: [], note: "" };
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

export function reorderTask(p, id, section, before) {
  const task = p.tasks.find((t) => t.id === id);
  if (!task || before === id) return null;
  const tasks = p.tasks.filter((t) => t.id !== id);
  const index = tasks.findIndex((t) => t.id === before);
  tasks.splice(index < 0 ? tasks.length : index, 0, { ...task, tag: section });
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
  p.id = str(p.id) && p.id ? p.id : uid();
  p.name = str(p.name) && p.name.trim() ? p.name : "Untitled";
  const seen = new Set();
  p.tasks = (Array.isArray(p.tasks) ? p.tasks : [])
    .filter((t) => t && str(t.title))
    .map((t) => {
      let id = str(t.id) && t.id ? t.id : uid();
      if (seen.has(id)) id = uid();
      seen.add(id);
      return {
        ...t,
        id,
        tag: str(t.tag) ? t.tag : "",
        status: t.status === 2 ? 2 : 0,
        description: str(t.description) ? t.description : "",
        end: str(t.end) ? t.end : "",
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
  if (p.tint !== undefined && !/^#[0-9a-f]{6}$/i.test(p.tint)) delete p.tint;
  if (p.deadline !== undefined && !str(p.deadline)) delete p.deadline;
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
