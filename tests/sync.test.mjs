import test from "node:test";
import assert from "node:assert/strict";
import { mergeProjects as m, stampChanges } from "../src/sync/merge.js";
import { parseJoinId, isUuid, getGuest, setGuestName } from "../src/sync/join.js";

const T = (id, title, updatedAt) => ({ id, title, updatedAt });
const doc = (o) => ({ id: "p", name: "n", tasks: [], members: [], sections: [], updatedAt: 0, ...o });
const titles = (d) => d.tasks.map((t) => t.title);

test("union of distinct tasks", () => {
  const r = m(doc({ tasks: [T("a", "A", 1)] }), doc({ tasks: [T("b", "B", 1)] }));
  assert.deepEqual(titles(r).sort(), ["A", "B"]);
});
test("newer updatedAt wins per task", () => {
  const r = m(doc({ tasks: [T("a", "old", 1)] }), doc({ tasks: [T("a", "new", 5)] }));
  assert.equal(r.tasks[0].title, "new");
  const r2 = m(doc({ tasks: [T("a", "new", 5)] }), doc({ tasks: [T("a", "old", 1)] }));
  assert.equal(r2.tasks[0].title, "new");
});
test("edits to different tasks both survive", () => {
  const l = doc({ updatedAt: 9, tasks: [T("a", "A2", 9), T("b", "B", 1)] });
  const r = doc({ updatedAt: 8, tasks: [T("a", "A", 1), T("b", "B2", 8)] });
  assert.deepEqual(titles(m(l, r)), ["A2", "B2"]);
});
test("commutative and idempotent", () => {
  const l = doc({ updatedAt: 3, name: "L", tasks: [T("a", "x", 3), T("c", "c", 2)], deleted: { "task:z": 4 } });
  const r = doc({ updatedAt: 3, name: "R", tasks: [T("a", "y", 3), T("b", "b", 1)], members: [{ id: "m", name: "M", updatedAt: 1 }] });
  assert.deepEqual(m(l, r).tasks.map((t) => t.id).sort(), m(r, l).tasks.map((t) => t.id).sort());
  assert.equal(m(l, r).tasks.find((t) => t.id === "a").title, m(r, l).tasks.find((t) => t.id === "a").title);
  assert.deepEqual(m(m(l, r), r), m(l, r));
});
test("tombstone deletes older item, survives merge", () => {
  const l = doc({ tasks: [], deleted: { "task:a": 5 } });
  const r = doc({ tasks: [T("a", "A", 3)] });
  assert.equal(m(l, r).tasks.length, 0);
  assert.equal(m(r, l).tasks.length, 0);
  assert.equal(m(l, r).deleted["task:a"], 5);
});
test("edit after delete resurrects", () => {
  const l = doc({ deleted: { "task:a": 5 } });
  const r = doc({ tasks: [T("a", "A", 9)] });
  assert.equal(m(l, r).tasks.length, 1);
});
test("members merge and delete", () => {
  const l = doc({ members: [{ id: "1", name: "A", updatedAt: 1 }] });
  const r = doc({ members: [{ id: "2", name: "B", updatedAt: 1 }], deleted: { "member:1": 2 } });
  assert.deepEqual(m(l, r).members.map((x) => x.id), ["2"]);
});
test("string sections: union and tombstone", () => {
  const l = doc({ sections: ["A", "B"] });
  const r = doc({ sections: ["B", "C"], deleted: { "section:A": 1 } });
  assert.deepEqual(m(l, r).sections, ["B", "C"]);
  const l2 = doc({ sections: ["A"], sectionStamps: { A: 7 } });
  assert.deepEqual([...m(l2, r).sections].sort(), ["A", "B", "C"]);
});
test("object sections use updatedAt", () => {
  const l = doc({ sections: [{ id: "s", name: "old", updatedAt: 1 }] });
  const r = doc({ sections: [{ id: "s", name: "new", updatedAt: 2 }] });
  assert.equal(m(l, r).sections[0].name, "new");
});
test("project-level fields follow newest doc", () => {
  assert.equal(m(doc({ name: "a", updatedAt: 1 }), doc({ name: "b", updatedAt: 2 })).name, "b");
});
test("null sides", () => {
  const d = doc({});
  assert.equal(m(d, null), d);
  assert.equal(m(null, d), d);
});
test("order follows the newest writer", () => {
  const l = doc({ updatedAt: 5, tasks: [T("b", "B", 1), T("a", "A", 1)] });
  const r = doc({ updatedAt: 2, tasks: [T("a", "A", 1), T("b", "B", 1), T("c", "C", 1)] });
  assert.deepEqual(m(l, r).tasks.map((t) => t.id), ["b", "a", "c"]);
});
test("stampChanges: edit, add, remove", () => {
  const prev = doc({ tasks: [T("a", "A", 1), T("b", "B", 1)], sections: ["S"] });
  const next = { ...prev, tasks: [{ ...prev.tasks[0], title: "A2" }, T("c", "C", 0)], sections: [] };
  const s = stampChanges(prev, next, 100);
  assert.equal(s.tasks[0].updatedAt, 100);
  assert.equal(s.tasks[1].updatedAt, 100);
  assert.equal(s.deleted["task:b"], 100);
  assert.equal(s.deleted["section:S"], 100);
  assert.equal(s.updatedAt, 100);
});
test("stampChanges: no change keeps same ref; untouched tasks keep stamp", () => {
  const prev = doc({ tasks: [T("a", "A", 1), T("b", "B", 1)] });
  assert.equal(stampChanges(prev, prev), prev);
  const next = { ...prev, name: "x" };
  const s = stampChanges(prev, next, 50);
  assert.equal(s.tasks[0].updatedAt, 1);
  assert.equal(s.updatedAt, 50);
  const same = { ...prev, tasks: [...prev.tasks] };
  assert.equal(stampChanges(prev, same, 60), same);
});
test("stamp then merge: delete on one side, edit other task on other side", () => {
  const base = doc({ tasks: [T("a", "A", 1), T("b", "B", 1)] });
  const l = stampChanges(base, { ...base, tasks: [base.tasks[1]] }, 10);
  const r = stampChanges(base, { ...base, tasks: [base.tasks[0], { ...base.tasks[1], title: "B2" }] }, 11);
  assert.deepEqual(titles(m(l, r)), ["B2"]);
});
test("join: parse ?p", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  assert.equal(parseJoinId("?p=" + id), id);
  assert.equal(parseJoinId("?p=nope"), null);
  assert.equal(parseJoinId(""), null);
  assert.ok(isUuid(id));
});
test("join: guest name storage", () => {
  const s = new Map();
  const st = { getItem: (k) => s.get(k) ?? null, setItem: (k, v) => s.set(k, v) };
  const g = getGuest(st);
  assert.equal(g.name, "");
  setGuestName("  Sam ", st);
  assert.equal(getGuest(st).name, "Sam");
  assert.equal(getGuest(st).id, g.id);
});
