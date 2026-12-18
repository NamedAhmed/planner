import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/model.js";
// Doc tests live in tests/doc.test.mjs.

import { addIssueTask, findIssueTask, syncIssueStates } from "../src/panels/issues.js";

test("an issue becomes a task once; the same issue again points at the existing task", () => {
  const p = normalize({ id: "a", name: "X", tasks: [], sections: ["Art", "Code"] });
  const issue = { repo: "o/r", number: 7, url: "https://github.com/o/r/issues/7", state: "open" };
  const r = addIssueTask(p, issue, "Code", { title: "Fix jump" });
  assert.equal(r.task.tag, "Code");
  assert.deepEqual(r.task.issue, issue);
  const p2 = { ...p, ...r.patch };
  assert.equal(addIssueTask(p2, issue, "Art", { title: "Fix jump" }).existing.id, r.task.id);
  // An older import with only `source` also counts as the same issue.
  const old = { ...p, tasks: [{ id: "t", title: "Old", status: 0, steps: [], source: "https://github.com/O/R/issues/7" }] };
  assert.equal(findIssueTask(old, issue).id, "t");
  assert.equal(addIssueTask(p, { ...issue, number: 8, url: issue.url.replace("7", "8"), state: "closed" }, "Art").task.status, 2);
  const sync = syncIssueStates(p2, "o/r", [{ number: 7, state: "closed" }]);
  assert.equal(sync.tasks[0].status, 2);
  assert.equal(sync.tasks[0].issue.state, "closed");
  assert.equal(syncIssueStates(p2, "o/r", [{ number: 7, state: "open" }]), null);
});

import { wheelIntent, wheelFactor, wheelHandler, dotOpacity, zoomAround, zoomScreen, clampZoom } from "../src/panels/viewport.js";
import { edgePath, movedPositions, fitView, layout, arrange, nodeWidth, nodesIn, snapLight, placeNodes } from "../src/panels/diagramModel.js";

test("zoom keeps the point under the pointer fixed", () => {
  const v = { x: 100, y: 50, zoom: 1 }, point = { x: 300, y: 200 };
  const next = zoomAround(v, 2, point);
  assert.equal(next.zoom, 2);
  // Board point stays at the same offset from the centre in screen pixels.
  assert.equal((point.x - next.x) * next.zoom, (point.x - v.x) * v.zoom);
  const s = zoomScreen({ x: 10, y: 20, k: 1 }, 2, 110, 120);
  assert.deepEqual(s, { k: 2, x: -90, y: -80 });
  assert.equal((110 - s.x) / s.k, (110 - 10) / 1);
});

test("zoom clamps to 10%-400% but does not trap an out-of-range camera", () => {
  assert.equal(zoomScreen({ x: 0, y: 0, k: 3 }, 5, 0, 0).k, 4);
  assert.equal(zoomScreen({ x: 0, y: 0, k: 0.2 }, 0.1, 0, 0).k, 0.1);
  assert.equal(clampZoom(0.5, 0.05), 0.5);
  assert.equal(clampZoom(0.01, 0.05), 0.05);
});

test("every plain wheel zooms, even small deltas; only shift+wheel pans", () => {
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 100 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 4 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 3, deltaY: 7.5 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 1, deltaX: 0, deltaY: 3 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 2, ctrlKey: true }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 100, shiftKey: true }), "pan");
  assert.ok(wheelFactor({ deltaMode: 0, deltaY: 4 }) < 1, "a small scroll down still zooms out");
  assert.ok(wheelFactor({ deltaMode: 0, deltaY: -100 }) > 1);
  // Line and page modes are scaled to pixels before the exponential.
  assert.ok(Math.abs(wheelFactor({ deltaMode: 1, deltaY: 3 }) - wheelFactor({ deltaMode: 0, deltaY: 48 })) < 1e-9);
  assert.ok(wheelFactor({ deltaMode: 2, deltaY: 1 }) > 0.5, "page mode is clamped");
});

test("wheel events are summed and applied once per frame without scrolling the page", () => {
  const frames = [], applied = [];
  const on = wheelHandler((a) => applied.push(a), (fn) => frames.push(fn));
  let prevented = 0;
  const ev = (o) => ({ deltaMode: 0, deltaX: 0, deltaY: 0, clientX: 10, clientY: 20, preventDefault: () => prevented++, ...o });
  on(ev({ deltaY: 2 })); on(ev({ deltaY: 3, clientX: 30 })); on(ev({ deltaY: 40, shiftKey: true, clientX: 30 }));
  assert.equal(prevented, 3);
  assert.equal(frames.length, 1);
  frames[0]();
  assert.equal(applied.length, 1);
  assert.ok(Math.abs(applied[0].factor - wheelFactor({ deltaY: 5 })) < 1e-9);
  assert.equal(applied[0].dx, 40);
  assert.equal(applied[0].clientX, 30);
});

test("dots fade out before they turn into noise", () => {
  assert.equal(dotOpacity(24), 1);
  assert.equal(dotOpacity(6), 0);
  assert.ok(dotOpacity(12) > 0 && dotOpacity(12) < 1);
});

test("diagram positions persist for every node once one moves", () => {
  const tasks = [{ id: "a", title: "A", tag: "Work" }, { id: "b", title: "B", tag: "Work", after: "a" }];
  const g = layout(tasks, {}, ["Work"], []);
  const saved = movedPositions(g.points, {}, "a", { x: -40.4, y: 12.6 });
  assert.deepEqual(saved.a, { x: -40, y: 13 });
  assert.ok(saved.b && typeof saved.b.x === "number");
  const again = layout(tasks, saved, ["Work"], []);
  assert.deepEqual(again.points.find((a) => a.task.id === "a").x, -40);
  assert.deepEqual(Object.keys(arrange(tasks, ["Work"], [])).sort(), ["a", "b"]);
  assert.ok(fitView(g.points, { w: 400, h: 300 }).k <= 1);
});

test("edges leave and enter on the facing sides and keep an arrowhead", () => {
  const a = { x: 0, y: 0, w: nodeWidth, h: 44 }, b = { x: 400, y: 20, w: nodeWidth, h: 44 };
  const e = edgePath(a, b);
  assert.match(e.d, new RegExp(`^M${nodeWidth} 22 C`));
  assert.match(e.d, /400 42$/);
  assert.ok(e.head.startsWith("M"));
  const down = edgePath(a, { x: 10, y: 300, w: nodeWidth, h: 44 });
  assert.match(down.d, new RegExp(`^M${nodeWidth / 2} 44 C`));
});
test("diagram box-select, light grid snap and removed nodes", () => {
  const tasks = [{ id: "a", title: "A", tag: "W" }, { id: "b", title: "B", tag: "W", after: "a" }, { id: "c", title: "C", tag: "W" }];
  const g = layout(tasks, { a: { x: 0, y: 0 }, b: { x: 400, y: 0 }, c: { x: 0, y: 300 } }, ["W"], []);
  assert.deepEqual(nodesIn(g.points, { x: -10, y: -10, w: 30, h: 30 }), ["a"]);
  assert.deepEqual(nodesIn(g.points, { x: -10, y: -10, w: 500, h: 40 }).sort(), ["a", "b"]);
  assert.equal(snapLight(50), 48);
  assert.equal(snapLight(60), 60);
  const off = layout(tasks, {}, ["W"], [], ["a"]);
  assert.deepEqual(off.points.map((a) => a.task.id).sort(), ["b", "c"]);
  assert.equal(off.edges.length, 0, "no edge to a removed node");
  assert.equal(off.points.find((a) => a.task.id === "b").blockers.length, 1, "the dependency still counts");
  const placed = placeNodes(g.points, {}, { a: { x: 4.4, y: 8.6 }, c: { x: 1, y: 2 } });
  assert.deepEqual([placed.a, placed.c, placed.b], [{ x: 4, y: 9 }, { x: 1, y: 2 }, { x: 400, y: 0 }]);
});

test("edges route from the nearest facing sides", () => {
  const a = { x: 0, y: 0, w: 200, h: 60 };
  assert.match(edgePath(a, { x: -400, y: 0, w: 200, h: 60 }).d, /^M0 30 C/);
  assert.match(edgePath(a, { x: 0, y: -300, w: 200, h: 60 }).d, /^M100 0 C.* 100 -240$/);
  assert.match(edgePath(a, { x: 500, y: 40, w: 0, h: 0 }).d, /^M200 30 C.* 500 40$/);
});
import { complete, idsOf, movePanel, normalizeLayout, setOn } from "../src/panels/layoutModel.js";

const valid = ["parts", "status", "sketch", "doc", "files", "diagram", "repo"];
const base = {
  top: { tabs: ["parts", "status"], on: "parts" },
  left: { tabs: ["sketch", "diagram"], on: "sketch", w: 1 },
  right: { tabs: ["doc", "files", "repo"], on: "doc", w: 1 },
};
const tabs = (l) => [l.top.tabs, l.left.tabs, l.right.tabs];
const all = (l) => idsOf(l).slice().sort();

test("layout: move across groups and reorder", () => {
  // Move to another group at an index; it becomes the shown tab there.
  const moved = movePanel(base, "files", "left", 0);
  assert.deepEqual(tabs(moved), [["parts", "status"], ["files", "sketch", "diagram"], ["doc", "repo"]]);
  assert.equal(moved.left.on, "files");
  // Reorder inside a group.
  assert.deepEqual(movePanel(moved, "files", "left", 1).left.tabs, ["sketch", "files", "diagram"]);
  assert.equal(movePanel(moved, "files", "left", 0), moved, "same place: no change");
  // Parts and Status are tabs like any other.
  const status = movePanel(base, "status", "left", 1);
  assert.deepEqual(tabs(status), [["parts"], ["sketch", "status", "diagram"], ["doc", "files", "repo"]]);
  assert.deepEqual(movePanel(base, "doc", "top", 1).top.tabs, ["parts", "doc", "status"]);
  assert.equal(setOn(base, "status").top.on, "status");
});

test("layout: every panel stays; the top keeps a tab, one bottom group may empty", () => {
  const one = movePanel(base, "status", "left");
  assert.equal(movePanel(one, "parts", "left"), one, "top keeps its last tab");
  let emptied = movePanel(movePanel(base, "sketch", "right"), "diagram", "right");
  assert.deepEqual(emptied.left.tabs, []);
  assert.equal(movePanel(emptied, "doc", "top") !== emptied, true);
  // Whatever moves, no panel is ever lost.
  for (const id of valid) for (const g of ["top", "left", "right"]) {
    assert.deepEqual(all(movePanel(base, id, g)), valid.slice().sort());
    assert.deepEqual(all(movePanel(emptied, id, g)), valid.slice().sort());
  }
  // Both bottom groups never empty at once.
  emptied = movePanel(emptied, "files", "top");
  for (const id of emptied.right.tabs) emptied = movePanel(emptied, id, "top");
  assert.ok(emptied.right.tabs.length >= 1);
});

test("layout: missing panels are added to a sensible group, nothing is dropped", () => {
  // A round 6 layout where Files, Diagram and GitHub were closed.
  const r6 = normalizeLayout({ top: { tabs: ["parts"], on: "parts" }, left: { tabs: ["sketch"], on: "sketch", w: 2 }, right: { tabs: ["doc"], on: "doc" } }, valid);
  assert.deepEqual(tabs(r6), [["parts", "status"], ["sketch", "diagram"], ["doc", "files", "repo"]]);
  assert.equal(r6.left.on, "sketch", "the shown tab stays");
  assert.equal(r6.left.w, 2);
  // An emptied bottom row stays empty; new tabs go to the other one.
  const one = normalizeLayout({ top: { tabs: ["parts", "status"] }, left: { tabs: [] }, right: { tabs: ["doc"] } }, valid);
  assert.deepEqual(tabs(one), [["parts", "status"], [], ["doc", "sketch", "files", "diagram", "repo"]]);
  assert.equal(complete(base, valid), base, "a full layout is untouched");
});

test("layout: stored groups are cleaned, old column rows migrate", () => {
  const n = normalizeLayout({ top: { tabs: ["parts", "nope", "doc"] }, left: { tabs: ["doc", "links"], on: "x" }, right: {} }, valid);
  assert.deepEqual(tabs(n), [["parts", "doc", "status"], ["files", "sketch", "diagram", "repo"], []]);
  assert.equal(n.left.on, "files");
  // A layout with an empty top gets Parts back there.
  const noTop = normalizeLayout({ top: { tabs: [] }, left: { tabs: ["sketch", "parts"], on: "parts" } }, valid);
  assert.deepEqual(noTop.top.tabs, ["parts", "status"]);
  assert.equal(noTop.left.on, "sketch");
  // Round 5 columns: first is left, the rest join the right; Parts/Status go on top.
  const cols = normalizeLayout({ cols: [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }, { tabs: ["doc"] }, { tabs: ["files"] }] }, valid);
  assert.deepEqual(tabs(cols), [["parts", "status"], ["diagram", "repo", "sketch"], ["doc", "files"]]);
  assert.equal(cols.left.on, "repo");
  assert.equal(cols.left.w, 2);
});

test("normalize migrates old slots and the Links panel", () => {
  const old = normalize({ id: "a", name: "A", tasks: [], panels: ["links", "doc"] });
  assert.deepEqual(tabs(old.layout), [["parts", "status"], ["files", "sketch", "diagram"], ["doc", "repo"]]);
  const kept = normalize({ id: "b", name: "B", tasks: [], layout: { cols: [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }] } });
  assert.deepEqual(tabs(kept.layout), [["parts", "status"], ["diagram", "repo", "sketch", "doc", "files"], []]);
  const fresh = normalize({ id: "c", name: "C", tasks: [] });
  assert.deepEqual(tabs(fresh.layout), [["parts", "status"], ["sketch", "diagram"], ["doc", "files", "repo"]]);
  assert.deepEqual(normalize({ ...fresh }).layout, fresh.layout, "stable");
});

