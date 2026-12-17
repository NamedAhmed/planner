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

import { addPanel, idsOf, movePanel, normalizeLayout, removePanel, setOn } from "../src/panels/layoutModel.js";

const valid = ["sketch", "doc", "files", "diagram", "repo"];
const two = { cols: [{ tabs: ["sketch"], on: "sketch", w: 1 }, { tabs: ["doc"], on: "doc", w: 1 }] };

test("layout: add, remove, move", () => {
  const three = addPanel(two, "files", 0);
  assert.deepEqual(three.cols.map((c) => c.tabs), [["sketch"], ["files"], ["doc"]]);
  assert.equal(removePanel(addPanel(removePanel(two, "doc"), "diagram"), "sketch").cols.length, 1);
  assert.equal(removePanel(removePanel(two, "doc"), "sketch").cols[0].tabs[0], "sketch", "last panel stays");
  const tabbed = movePanel(two, "doc", { col: 0, side: "tab" });
  assert.deepEqual(tabbed.cols.map((c) => c.tabs), [["sketch", "doc"]]);
  assert.equal(tabbed.cols[0].on, "doc");
  const split = movePanel(tabbed, "sketch", { col: 0, side: "after" });
  assert.deepEqual(split.cols.map((c) => c.tabs), [["doc"], ["sketch"]]);
  assert.equal(movePanel(two, "sketch", { col: 0, side: "tab" }), two);
  assert.equal(movePanel(two, "sketch", { col: 0, side: "after" }), two, "alone in its column: no change");
  assert.deepEqual(movePanel(two, "doc", { col: 0, side: "before" }).cols.map((c) => c.tabs), [["doc"], ["sketch"]]);
  assert.equal(setOn(tabbed, "sketch").cols[0].on, "sketch");
});

test("layout: at most 4 columns, no panel twice", () => {
  let l = two;
  for (const id of ["files", "diagram", "repo"]) l = addPanel(l, id);
  assert.equal(l.cols.length, 4);
  assert.equal(idsOf(l).length, 5);
  assert.equal(movePanel(l, "repo", { col: 0, side: "before" }).cols.length, 4);
  const n = normalizeLayout({ cols: [{ tabs: ["doc", "nope", "doc"] }, { tabs: ["doc", "links"], on: "x" }, { tabs: [] }] }, valid);
  assert.deepEqual(n.cols.map((c) => c.tabs), [["doc"], ["files"]]);
});

test("normalize migrates old slots and the Links panel", () => {
  const old = normalize({ id: "a", name: "A", tasks: [], panels: ["links", "doc"] });
  assert.deepEqual(old.layout.cols.map((c) => c.tabs), [["files"], ["doc"]]);
  const kept = normalize({ id: "b", name: "B", tasks: [], layout: { cols: [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }] } });
  assert.deepEqual(kept.layout.cols, [{ tabs: ["diagram", "repo"], on: "repo", w: 2 }]);
  assert.equal(normalize({ id: "c", name: "C", tasks: [] }).layout.cols.length, 2);
});

