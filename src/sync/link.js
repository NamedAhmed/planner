// Pure helpers for projects linked from the To-do app. No DOM, no network.
// convex/link.ts uses them; tests/link.test.mjs checks them.

const str = (v) => typeof v === "string";
const sectionOf = (t) => (str(t.tag) && t.tag.trim()) || "General";
const MAX_TITLE = 500;

export const isUuid = (s) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || "");

/** Owner, or a member invited by this (verified) email. */
export function canAccess(row, user) {
  if (!row || !user) return false;
  if (row.owner && row.owner === user.id) return true;
  const members = Array.isArray(row.doc?.members) ? row.doc.members : [];
  return members.some((m) => str(m?.email) && m.email.trim().toLowerCase() === user.email);
}

/** A new Planner project made from the To-do app. `tasks`: [{ id, title, done }]. */
export function linkedDoc(id, name, tasks = [], now = Date.now()) {
  const title = (str(name) && name.trim().slice(0, 80)) || "Untitled";
  return {
    id,
    name: title,
    tasks: tasks
      .filter((t) => t && str(t.title) && t.title.trim())
      .slice(0, 500)
      .map((t) => ({
        id: isUuid(t.id) ? t.id.toLowerCase() : crypto.randomUUID(),
        title: t.title.trim().slice(0, MAX_TITLE),
        tag: "",
        status: t.done ? 2 : 0,
        updatedAt: now,
      })),
    sections: [],
    members: [],
    lines: [],
    note: "",
    linked: "todo",
    updatedAt: now,
  };
}

/** Sections in Planner order, each with its live tasks, trimmed for another app. */
export function taskView(doc) {
  const tasks = (Array.isArray(doc?.tasks) ? doc.tasks : []).filter((t) => t && str(t.title));
  const names = [
    ...new Set([
      ...(Array.isArray(doc?.sections) ? doc.sections.filter(str) : []),
      ...tasks.map(sectionOf),
    ]),
  ];
  const people = new Map(
    (Array.isArray(doc?.members) ? doc.members : [])
      .filter((m) => m && str(m.id))
      .map((m) => [m.id, (str(m.name) && m.name) || (str(m.email) ? m.email.split("@")[0] : "")]),
  );
  const assignees = (t) =>
    (Array.isArray(t.assignees) ? t.assignees : t.assignee ? [t.assignee] : [])
      .map((id) => people.get(id))
      .filter(Boolean);
  return {
    name: str(doc?.name) ? doc.name : "Untitled",
    sections: names.map((name) => ({
      name,
      tasks: tasks
        .filter((t) => sectionOf(t) === name)
        .map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status === 1 || t.status === 2 ? t.status : 0,
          priority: Number.isInteger(t.priority) && t.priority > 0 && t.priority < 4 ? t.priority : 0,
          ...(str(t.due) && t.due ? { due: t.due } : {}),
          assignees: assignees(t),
        })),
    })),
  };
}

/** The doc with one task changed, stamped so the merge keeps it over older copies. */
export function withTask(doc, taskId, change, now = Date.now()) {
  const tasks = Array.isArray(doc?.tasks) ? doc.tasks : [];
  if (!tasks.some((t) => t?.id === taskId)) return null;
  return {
    ...doc,
    tasks: tasks.map((t) => (t?.id === taskId ? { ...t, ...change, updatedAt: now } : t)),
  };
}

/** The doc with a new task at the end of `section` (or General). */
export function withNewTask(doc, id, title, section, now = Date.now()) {
  const clean = str(title) ? title.trim().slice(0, MAX_TITLE) : "";
  if (!clean) return null;
  const tag = str(section) && section.trim() && section.trim() !== "General" ? section.trim().slice(0, 40) : "";
  const tasks = Array.isArray(doc?.tasks) ? doc.tasks : [];
  return { ...doc, tasks: [...tasks, { id, title: clean, tag, status: 0, updatedAt: now }] };
}
