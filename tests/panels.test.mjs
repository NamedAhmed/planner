import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/model.js";
import { pagesOf, pageLineToTask, setPageText } from "../src/panels/docModel.js";

test("an old project's note becomes the doc's first page", () => {
  const p = normalize({ id: "a", name: "Old", tasks: [], note: "Brief\n- jump" });
  const pages = pagesOf(p);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].text, "Brief\n- jump");
});

test("doc keeps the note once pages exist and converts idea lines", () => {
  const p = normalize({ id: "a", name: "Old", tasks: [], sections: ["Art"], note: "- jump" });
  const r = pageLineToTask(p, "home", 0);
  assert.equal(r.tasks[0].title, "jump");
  assert.equal(r.pages[0].text, "✓ jump");
  const next = { ...p, ...setPageText(p, "home", "kept") };
  assert.equal(pagesOf(next)[0].text, "kept");
});

import { applySlash, continueList, linkSelection, markdownShortcut, pasteLink, setLineKind, slashMatches, slashQuery, toggleCheck, toggleWrap } from "../src/panels/docModel.js";
import { addIssueTask, findIssueTask, syncIssueStates } from "../src/panels/issues.js";

test("toggleWrap wraps, unwraps and keeps bold apart from italic", () => {
  assert.deepEqual(toggleWrap("a word b", 2, 6, "**"), { text: "a **word** b", start: 4, end: 8 });
  assert.equal(toggleWrap("a **word** b", 4, 8, "**").text, "a word b");
  assert.equal(toggleWrap("a **word** b", 2, 10, "**").text, "a word b");
  assert.equal(toggleWrap("**word**", 2, 6, "*").text, "***word***");
  assert.equal(toggleWrap("x", 1, 1, "`").text, "x``");
});

test("setLineKind sets and toggles block prefixes across lines", () => {
  assert.equal(setLineKind("a\nb", 0, 3, "ol").text, "1. a\n2. b");
  assert.equal(setLineKind("1. a\n2. b", 0, 9, "ol").text, "a\nb");
  assert.equal(setLineKind("- a", 0, 3, "h2").text, "## a");
  assert.equal(setLineKind("- [x] a", 0, 7, "todo").text, "a");
});

test("typed shortcuts: [] checklist, enter continues lists, fences open", () => {
  assert.equal(markdownShortcut("[] ", 3).text, "- [ ] ");
  assert.equal(markdownShortcut("hello [] ", 9), null);
  assert.equal(continueList("- a", 3, 3).text, "- a\n- ");
  assert.equal(continueList("- [x] a", 7, 7).text, "- [x] a\n- [ ] ");
  assert.equal(continueList("9. a", 4, 4).text, "9. a\n10. ");
  assert.equal(continueList("- ", 2, 2).text, "");
  const f = continueList("x\n```", 5, 5);
  assert.equal(f.text, "x\n```\n\n```");
  assert.equal(f.start, 6);
  assert.equal(continueList("```\n\n```", 8, 8), null);
  assert.equal(toggleCheck("- [ ] a", 3).text, "- [x] a");
});

test("pasting a URL makes a link, over a selection links it, otherwise paste normally", () => {
  assert.equal(pasteLink("see ", 4, 4, "https://www.example.com/a").text, "see [example.com](https://www.example.com/a)");
  assert.equal(pasteLink("read docs", 5, 9, "https://x.dev/").text, "read [docs](https://x.dev/)");
  assert.equal(pasteLink("a", 1, 1, "javascript:alert(1)"), null);
  assert.equal(pasteLink("a", 1, 1, "two words https://x.dev"), null);
  assert.equal(linkSelection("go", 0, 2).text, "[go](https://)");
});

test("slash menu opens only at line start and filters", () => {
  assert.deepEqual(slashQuery("hi\n/he", 6), { start: 3, end: 6, value: "he" });
  assert.equal(slashQuery("a /he", 5), null);
  assert.equal(slashQuery("```\n/he", 7), null);
  assert.deepEqual(slashMatches("he").map((i) => i.id), ["h1", "h2", "h3"]);
  assert.equal(applySlash("/todo", { start: 0, end: 5 }, "todo").text, "- [ ] ");
  assert.equal(applySlash("/code", { start: 0, end: 5 }, "code").start, 4);
  assert.equal(applySlash("a\n/task", { start: 2, end: 7 }, "task").text, "a\n[[");
});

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

import { wheelIntent, wheelFactor, zoomAround, zoomScreen, clampZoom } from "../src/panels/viewport.js";
import { edgePath, movedPositions, fitView, layout, arrange, nodeWidth } from "../src/panels/diagramModel.js";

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

test("wheel intent separates mouse wheels from trackpad scrolling", () => {
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 100 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 1, deltaX: 0, deltaY: 3 }), "zoom");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 4, deltaY: 100 }), "pan");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 7.5 }), "pan");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 12 }), "pan");
  assert.equal(wheelIntent({ deltaMode: 0, deltaX: 0, deltaY: 2, ctrlKey: true }), "zoom");
  assert.ok(wheelFactor({ deltaMode: 0, deltaY: 100 }) < 1);
  assert.ok(wheelFactor({ deltaMode: 0, deltaY: -100 }) > 1);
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
  assert.match(down.d, /^M92 44 C/);
});
import { addPanel, canRemove, idsOf, movePanel, normalizeLayout, removePanel, setOn } from "../src/panels/layoutModel.js";

const valid = ["parts", "status", "sketch", "doc", "files", "diagram", "repo"];
const base = {
  top: { tabs: ["parts", "status"], on: "parts" },
  left: { tabs: ["sketch"], on: "sketch", w: 1 },
  right: { tabs: ["doc"], on: "doc", w: 1 },
};
const tabs = (l) => [l.top.tabs, l.left.tabs, l.right.tabs];

test("layout: add, remove, move across groups", () => {
  const added = addPanel(base, "files", "left");
  assert.deepEqual(added.left, { tabs: ["sketch", "files"], on: "files", w: 1 });
  assert.equal(removePanel(added, "files").left.on, "sketch");
  // Move to another group at an index; it becomes the shown tab there.
  const moved = movePanel(added, "files", "right", 0);
  assert.deepEqual(tabs(moved), [["parts", "status"], ["sketch"], ["files", "doc"]]);
  assert.equal(moved.right.on, "files");
  // Reorder inside a group.
  assert.deepEqual(movePanel(moved, "files", "right", 1).right.tabs, ["doc", "files"]);
  assert.equal(movePanel(moved, "files", "right", 0), moved, "same place: no change");
  // Parts and Status are tabs like any other.
  const status = movePanel(base, "status", "left", 1);
  assert.deepEqual(tabs(status), [["parts"], ["sketch", "status"], ["doc"]]);
  assert.deepEqual(movePanel(base, "doc", "top", 1).top.tabs, ["parts", "doc", "status"]);
  assert.equal(setOn(base, "status").top.on, "status");
});

test("layout: the top keeps a tab, one bottom group may empty, the plan stays", () => {
  const one = movePanel(base, "status", "left");
  assert.equal(movePanel(one, "parts", "left"), one, "top keeps its last tab");
  assert.equal(removePanel(one, "parts"), one);
  const emptied = movePanel(base, "doc", "left");
  assert.deepEqual(tabs(emptied), [["parts", "status"], ["sketch", "doc"], []]);
  assert.equal(removePanel(removePanel(base, "doc"), "sketch").left.tabs.length, 1, "never both bottom groups");
  assert.equal(canRemove(base, "doc"), true);
  // Status can close; Parts then can't, so the plan never disappears.
  const noStatus = removePanel(base, "status");
  assert.deepEqual(noStatus.top.tabs, ["parts"]);
  const partsBelow = movePanel(addPanel(base, "files", "top"), "parts", "left");
  assert.equal(canRemove(removePanel(partsBelow, "status"), "parts"), false);
  assert.equal(idsOf(base).length, 4);
});

test("layout: stored groups are cleaned, old column rows migrate", () => {
  const n = normalizeLayout({ top: { tabs: ["parts", "nope", "doc"] }, left: { tabs: ["doc", "links"], on: "x" }, right: {} }, valid);
  assert.deepEqual(tabs(n), [["parts", "doc"], ["files"], []]);
  assert.equal(n.left.on, "files");
  // A layout that lost both plan tabs gets Parts back.
  assert.deepEqual(normalizeLayout({ top: { tabs: ["doc"] }, left: { tabs: ["sketch"] } }, valid).top.tabs, ["parts", "doc"]);
  // Round 5 columns: first is left, the rest join the right; Parts/Status go on top.
  const cols = normalizeLayout({ cols: [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }, { tabs: ["doc"] }, { tabs: ["files"] }] }, valid);
  assert.deepEqual(tabs(cols), [["parts", "status"], ["diagram", "repo"], ["doc", "files"]]);
  assert.equal(cols.left.on, "repo");
  assert.equal(cols.left.w, 2);
});

test("normalize migrates old slots and the Links panel", () => {
  const old = normalize({ id: "a", name: "A", tasks: [], panels: ["links", "doc"] });
  assert.deepEqual(tabs(old.layout), [["parts", "status"], ["files"], ["doc"]]);
  const kept = normalize({ id: "b", name: "B", tasks: [], layout: { cols: [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }] } });
  assert.deepEqual(tabs(kept.layout), [["parts", "status"], ["diagram", "repo"], []]);
  const fresh = normalize({ id: "c", name: "C", tasks: [] });
  assert.deepEqual(tabs(fresh.layout), [["parts", "status"], ["sketch"], ["doc"]]);
  assert.deepEqual(normalize({ ...fresh }).layout, fresh.layout, "stable");
});

