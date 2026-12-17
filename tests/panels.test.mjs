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
