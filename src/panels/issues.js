import { sectionsOf, uid } from "../model.js";

const same = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();

/** The task already tracking this issue, if any. Matches the new `issue` field and the older `source` url. */
export function findIssueTask(p, issue) {
  return p.tasks.find((t) =>
    (t.issue && same(t.issue.repo, issue.repo) && t.issue.number === issue.number) ||
    same(t.source, issue.url));
}

/** Add an issue to a part as a task. An issue already in the project is never added twice. */
export function addIssueTask(p, issue, part, { title, body } = {}) {
  const existing = findIssueTask(p, issue);
  if (existing) return { existing };
  const sections = sectionsOf(p);
  const tag = part || sections[0] || "Issues";
  const task = {
    id: uid(),
    title: title || issue.repo + " #" + issue.number,
    tag,
    status: issue.state === "closed" ? 2 : 0,
    description: (body || "").slice(0, 12000),
    steps: [],
    source: issue.url,
    issue: { repo: issue.repo, number: issue.number, url: issue.url, state: issue.state || "open" },
  };
  return {
    task,
    patch: { tasks: [...p.tasks, task], sections: sections.includes(tag) ? sections : [...sections, tag] },
  };
}

/** Bring linked tasks in line with fresh issue states. Closed issues mark their task done. */
export function syncIssueStates(p, repo, issues) {
  const byNumber = new Map(issues.map((i) => [i.number, i.state]));
  let changed = false;
  const tasks = p.tasks.map((t) => {
    if (!t.issue || !same(t.issue.repo, repo) || !byNumber.has(t.issue.number)) return t;
    const state = byNumber.get(t.issue.number);
    if (state === t.issue.state) return t;
    changed = true;
    return { ...t, issue: { ...t.issue, state }, status: state === "closed" ? 2 : t.status };
  });
  return changed ? { tasks } : null;
}

/** Shared by the repo panel's "+" and by dropping an issue row onto the plan. */
export function applyIssue(p, patch, say, payload, part, focus) {
  const r = addIssueTask(p, payload.issue, part, payload);
  if (r.existing) {
    say("Already in " + (r.existing.tag || "General"));
    focus?.(r.existing.id);
    window.dispatchEvent(new CustomEvent("planner:opentask", { detail: { id: r.existing.id } }));
    return r.existing;
  }
  patch(r.patch);
  say("Added #" + payload.issue.number + " to " + r.task.tag);
  return r.task;
}
