export const uid = () => crypto.randomUUID();
export const modes = [
  "outline",
  "map",
  "timeline",
  "board",
  "issues",
  "vault",
  "pages",
  "studio",
];
export const stages = ["To do", "In progress", "Done"];
export const day = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export function shift(date, n) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return day(d);
}
export const distance = (a, b) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const pretty = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
export function schedule(t, start) {
  const span = t.start && t.end ? Math.max(0, distance(t.start, t.end)) : 0;
  return { ...t, start, end: start ? shift(start, span) : "" };
}
export function wouldCycle(tasks, id, parent) {
  const seen = new Set([id]);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  while (parent) {
    if (seen.has(parent)) return true;
    seen.add(parent);
    parent = byId.get(parent)?.after;
  }
  return false;
}
export function arrange(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const depth = new Map();
  function level(t) {
    if (depth.has(t.id)) return depth.get(t.id);
    depth.set(t.id, 0);
    const n = byId.has(t.after) ? 1 + level(byId.get(t.after)) : 0;
    depth.set(t.id, n);
    return n;
  }
  const columns = [];
  const parents = new Set(tasks.map((t) => t.after));
  const loose = [];
  for (const t of tasks) {
    if (!parents.has(t.id) && !byId.has(t.after)) loose.push(t);
    else (columns[level(t)] ??= []).push(t);
  }
  // Keep independent ideas in a compact grid instead of one very long column.
  const size = Math.max(3, Math.ceil(Math.sqrt(loose.length)));
  for (let i = 0; i < loose.length; i += size)
    columns.push(loose.slice(i, i + size));
  const max = Math.max(0, ...columns.map((c) => c.length));
  const result = {};
  columns.forEach((c, x) =>
    c.forEach((t, y) => {
      result[t.id] = { x: x * 314, y: (y + (max - c.length) / 2) * 151 };
    }),
  );
  return result;
}
export function parseLines(text, people) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, ""))
    .filter(Boolean)
    .map((title) => {
      let who = "",
        tag = "",
        status = 0;
      title = title
        .replace(/^\[([ xX])\]\s*/, (_, mark) => {
          if (mark !== " ") status = 2;
          return "";
        })
        .replace(/(^|\s)@([^\s]+)/g, (match, space, name) => {
          const person = people.find(
            (p) => p.toLowerCase() === name.toLowerCase(),
          );
          if (!person) return match;
          who = person;
          return space;
        })
        .replace(/(^|\s)#([\p{L}\p{N}_-]+)/u, (_, space, value) => {
          tag = value;
          return space;
        })
        .trim();
      return { title, who, tag, status };
    })
    .filter((t) => t.title);
}
export function newProject(name) {
  return {
    id: uid(),
    name,
    brief: "",
    tasks: [],
    views: ["Board", "Brief", "Canvas", "Files"],
    lines: [],
    people: ["Me"],
    links: {},
  };
}
export function samples() {
  function seed(name, brief, rows) {
    const p = newProject(name);
    p.brief = brief;
    p.people = ["Ahmed", "Maya", "Leo"];
    p.tasks = rows.map(
      ([title, tag, who, status, offset, span, previous], i) => ({
        id: uid(),
        number: i + 1,
        title,
        tag,
        who,
        status,
        previous,
        start: offset == null ? "" : shift(day(), offset),
        end: offset == null ? "" : shift(day(), offset + span - 1),
      }),
    );
    for (const t of p.tasks) {
      t.after = p.tasks[t.previous - 1]?.id || "";
      delete t.previous;
    }
    return p;
  }
  return [
    seed(
      "Night Shift",
      "A point-and-click mystery on the last train home.\n\nOne station, three passengers, and a train that keeps arriving at the same platform. The player has ten minutes to figure out why.\n\nCan someone solve the ticket puzzle without a hint? Watch where they get stuck.",
      [
        ["Choose a colour palette", "World", "Maya", 2, -1, 1],
        ["Build the platform scene", "World", "Maya", 1, 0, 3, 1],
        ["Record station ambience", "World", "Leo", 0, 3, 2, 2],
        ["Map out the opening scene", "Story", "Ahmed", 2, -1, 1],
        ["Write passenger dialogue", "Story", "Ahmed", 1, 0, 2, 4],
        ["Design the ticket puzzle", "Story", "Maya", 0, 2, 2, 5],
        ["Prototype player movement", "Playtest", "Leo", 2, -1, 1],
        ["Test the first ten minutes", "Playtest", "Ahmed", 0, 5, 1, 6],
        ["Collect player feedback", "Playtest", "Leo", 0, null, 1, 7],
      ],
    ),
    seed("Portfolio v2", "A small home for recent work.", [
      ["Pick three projects", "Content", "Ahmed", 0, 0, 2],
      ["Build the homepage", "Code", "Ahmed", 1, 2, 3, 1],
    ]),
    seed(
      "Physics presentation",
      "How sound travels through different materials.",
      [
        ["Find a demo", "Research", "Ahmed", 0, 0, 1],
        ["Outline the slides", "Slides", "Maya", 1, 1, 2, 1],
      ],
    ),
  ];
}
