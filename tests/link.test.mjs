import test from "node:test";
import assert from "node:assert/strict";
import { canAccess, linkedDoc, taskView, withNewTask, withTask } from "../src/sync/link.js";
import { mergeProjects, stampChanges } from "../src/sync/merge.js";
import { normalize } from "../src/model.js";

const id = "11111111-2222-4333-8444-555555555555";
const me = { id: "user-1", email: "me@example.com" };

test("only the owner or an invited email can reach a project", () => {
  const row = { owner: "user-1", doc: { members: [{ id: "m", email: "Friend@Example.com" }] } };
  assert.equal(canAccess(row, me), true);
  assert.equal(canAccess(row, { id: "user-2", email: "friend@example.com" }), true);
  assert.equal(canAccess(row, { id: "user-3", email: "stranger@example.com" }), false);
  assert.equal(canAccess(row, null), false);
  assert.equal(canAccess({ doc: { members: [] } }, me), false); // unowned guest project
});

test("a linked project starts with the copied tasks and loads in Planner", () => {
  const doc = linkedDoc(id, "  Trip  ", [
    { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", title: "Book", done: true },
    { id: "x", title: "Pack", done: false },
    { id: "y", title: "   ", done: false },
  ], 5);
  assert.equal(doc.name, "Trip");
  assert.deepEqual(doc.tasks.map((t) => [t.title, t.status]), [["Book", 2], ["Pack", 0]]);
  assert.equal(doc.tasks[0].id, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  const p = normalize(doc);
  assert.equal(p.tasks.length, 2);
  assert.equal(p.linked, "todo");
});

test("the task view groups by section and names assignees", () => {
  const view = taskView({
    name: "P",
    sections: ["Design", "Build"],
    members: [{ id: "m1", name: "Sam" }],
    tasks: [
      { id: "1", title: "A", tag: "Build", status: 1, priority: 3, assignee: "m1" },
      { id: "2", title: "B", tag: "", status: 2, assignees: ["m1", "gone"] },
      { id: "3", title: "C", tag: "Design", status: 9, priority: 7 },
    ],
  });
  assert.deepEqual(view.sections.map((s) => s.name), ["Design", "Build", "General"]);
  assert.deepEqual(view.sections[1].tasks[0], { id: "1", title: "A", status: 1, priority: 3, assignees: ["Sam"] });
  assert.deepEqual(view.sections[0].tasks[0].status, 0);
  assert.deepEqual(view.sections[0].tasks[0].priority, 0);
  assert.deepEqual(view.sections[2].tasks[0].assignees, ["Sam"]);
});

test("ticking a task from To-do survives a stale Planner save, and other edits survive too", () => {
  const server = normalize({ ...linkedDoc(id, "P", [], 1), tasks: [{ id: "a", title: "A", status: 0, updatedAt: 1 }, { id: "b", title: "B", status: 0, updatedAt: 1 }] });
  // A Planner tab still holds the old copy and renames B.
  const tab = stampChanges(server, { ...server, tasks: server.tasks.map((t) => t.id === "b" ? { ...t, title: "B2" } : t) }, 10);
  // Meanwhile the To-do app ticks A on the server.
  const ticked = mergeProjects(server, withTask(server, "a", { status: 2 }, 20));
  // The tab's save is merged on the server like projects.save does.
  const saved = mergeProjects(ticked, tab);
  assert.equal(saved.tasks.find((t) => t.id === "a").status, 2);
  assert.equal(saved.tasks.find((t) => t.id === "b").title, "B2");
});

test("an added task lands in its section and never replaces others", () => {
  const doc = linkedDoc(id, "P", [{ id: "a", title: "A", done: false }], 1);
  const next = withNewTask(doc, "n", " New ", "Design", 2);
  assert.deepEqual(next.tasks.map((t) => [t.title, t.tag]), [["A", ""], ["New", "Design"]]);
  assert.equal(withNewTask(doc, "n", "  ", "Design"), null);
  assert.equal(withNewTask(doc, "n", "X", "General").tasks[1].tag, "");
  assert.equal(withTask(doc, "missing", { status: 2 }), null);
});
