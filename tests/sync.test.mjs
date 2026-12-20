import test from "node:test";
import assert from "node:assert/strict";
import { mergeProjects as m, stampChanges, receiveProject, sharedDoc } from "../src/sync/merge.js";
import { bounds, center, moveItem, targetAt } from "../src/panels/boardModel.js";
import { applyChange } from "../src/sync/changes.js";
import { parseJoinId, isUuid, getGuest, setGuestName } from "../src/sync/join.js";

const T = (id, title, updatedAt) => ({ id, title, updatedAt });
const doc = (o) => ({ id: "p", name: "n", tasks: [], members: [], sections: [], updatedAt: 0, ...o });
const titles = (d) => d.tasks.map((t) => t.title);

const board = (items, name = "One") => ({ id: "home", name, items });
const paint = (prev, items, time, name) =>
  stampChanges(prev, { ...prev, boards: [board(items, name)] }, time);

test("group transforms preserve the pivot and rotated item geometry through sync", () => {
  const notes = [0, 80].map(x => ({ id: String(x), kind: "sticky", x, y: 0, width: 40, height: 20 }));
  const start = paint(doc({}), notes, 100);
  const pivot = { x: 60, y: 10 };
  const changed = notes.map(a => moveItem(a, 0, 0, 2, pivot, 90));
  const items = m(start, paint(start, changed, 200)).boards[0].items;
  assert.deepEqual(items.map(a => a.rotation), [90, 90]);
  for (const [i, item] of items.entries()) {
    const c = center(bounds(item));
    assert.ok(Math.hypot(c.x - 60, c.y - (i ? 90 : -70)) < 1e-6);
    assert.equal(targetAt(items, { x: 60, y: c.y + 35 }, 0).id, item.id);
    assert.equal(targetAt(items, { x: 90, y: c.y }, 0).id, undefined);
  }
});

test("navigation stays private even when bundled with content changes", () => {
  const view = { layout: { left: "sketch" }, enabled: ["doc"], panels: ["sketch"],
    activeBoard: "home", activeDoc: "notes", diagramFocus: "a" };
  const a = stampChanges(doc({}), doc(view), 100);
  assert.deepEqual(sharedDoc(a), doc({}));
  const b = doc({ updatedAt: 10, activeBoard: "two", layout: {}, name: "Renamed" });
  assert.deepEqual(receiveProject(a, b), doc({ ...view, updatedAt: 10, name: "Renamed" }));
  assert.equal(receiveProject(doc({}), b).activeBoard, undefined);
});

test("concurrent first strokes and offline edits converge without reviving erasures", () => {
  const start = doc({});
  const a = paint(start, [{ id: "a" }], 10);
  const b = paint(start, [{ id: "b" }], 10);
  const both = m(a, b);
  assert.deepEqual(both, m(b, a));
  assert.deepEqual(both.boards[0].items.map(x => x.id).sort(), ["a", "b"]);
  const erase = paint(both, [{ id: "b" }], 20);
  const draw = paint(both, [{ id: "a" }, { id: "b", x: 2 }, { id: "c" }], 21);
  const merged = m(erase, draw);
  assert.deepEqual(merged, m(draw, erase));
  assert.deepEqual(merged.boards[0].items.map(x => x.id), ["b", "c"]);
  assert.equal(merged.boards[0].items[0].x, 2);
  assert.deepEqual(m(merged, both), merged);
});

test("rename, reorder, edit and page removal merge independently", () => {
  const start = doc({ boards: [board([{ id: "a" }, { id: "b" }]), { id: "extra", items: [] }] });
  const left = paint(start, [{ id: "b" }, { id: "a" }], 5, "Renamed");
  const right = stampChanges(start, { ...start, boards: [board([{ id: "a", x: 4 }, { id: "b" }]), start.boards[1]] }, 6);
  const out = m(left, right);
  assert.equal(out.boards.length, 1);
  assert.equal(out.boards[0].name, "Renamed");
  assert.equal(out.boards[0].items[1].x, 4);
});

test("reconnecting merges ink without creating a new revision", () => {
  const mine = paint(doc({}), [{ id: "mine" }], 1);
  const remote = paint(doc({}), [{ id: "other" }], 2);
  const repaired = receiveProject(mine, remote);
  assert.equal(repaired.updatedAt, remote.updatedAt);
  assert.equal(repaired.boards[0].items.length, 2);
  assert.deepEqual(receiveProject(mine, repaired), repaired);
});

test("local undo keeps later peer edits, additions and removals", () => {
  const before = [{ id: "a", x: 1 }, { id: "b" }];
  const after = [{ id: "a", x: 2 }, { id: "b" }, { id: "mine" }];
  const live = [{ id: "a", x: 2, color: "red" }, { id: "mine", updatedAt: 7 }, { id: "theirs" }];
  const undone = applyChange(live, after, before);
  assert.deepEqual(undone, [{ id: "a", x: 1, color: "red" }, { id: "theirs" }]);
  assert.deepEqual(applyChange(undone, before, after).map(x => x.id), ["a", "theirs", "mine"]);
});

test("batched editor input keeps the latest typed text without replacing another page", () => {
  const a = { id: "home", doc: "[]" }, b = { id: "other" };
  const next = { ...a, doc: "[] first" };
  assert.deepEqual(applyChange([a, b], [], [next], true), [next, b]);
  assert.deepEqual(applyChange([{ ...a, doc: "[] " }, b], [a], [next], true), [next, b]);
});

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

import { clampStamps } from "../src/sync/stamps.js";

test("a clock one hour ahead cannot lock a stroke, deletion or section", () => {
  const now = 1700000000000, fast = now + 3600000;
  const incoming = doc({ updatedAt: fast, deleted: { "task:t": fast }, sectionStamps: { x: fast },
    boards: [{ id: "home", updatedAt: fast, orderAt: fast, items: [{ id: "ink", updatedAt: fast }] }] });
  const saved = clampStamps(incoming, now);
  assert.equal(saved.updatedAt, now);
  assert.equal(saved.sectionStamps.x, now);
  assert.equal(saved.boards[0].orderAt, now);
  assert.equal(saved.boards[0].items[0].updatedAt, now);
  assert.equal(m(saved, doc({ tasks: [{ id: "t", updatedAt: now + 1 }] })).tasks.length, 1);
  assert.equal(incoming.updatedAt, fast);
});

import { pruneDeleted } from "../src/sync/stamps.js";

test("compact expired and superseded markers but protect recent erasures from offline edits", () => {
  const now = 1700000000000;
  const compact = pruneDeleted(doc({ deleted: { "item:home:x": now - 31 * 86400000,
    "task:restored": now - 100, "task:gone": now - 100 },
    tasks: [{ id: "restored", updatedAt: now }] }), now);
  assert.deepEqual(compact.deleted, { "task:gone": now - 100 });
  assert.equal(m(compact, doc({ tasks: [{ id: "gone", updatedAt: now - 200 }] })).tasks.length, 1);
});
