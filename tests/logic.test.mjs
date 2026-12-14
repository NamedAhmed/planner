import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLines,
  arrange,
  shift,
  distance,
  schedule,
  wouldCycle,
  samples,
} from "../src/plan.js";
test("pasted bullet lists keep ordinary text, match team names and parse sections", () => {
  assert.deepEqual(
    parseLines(
      "1. [x] Try the demo @maya #QA\n- Open at 3 @unknown\n* Send it to me@example.com\n",
      ["Maya"],
    ),
    [
      { title: "Try the demo", status: 2, who: "Maya", tag: "QA" },
      { title: "Open at 3 @unknown", status: 0, who: "", tag: "" },
      { title: "Send it to me@example.com", status: 0, who: "", tag: "" },
    ],
  );
});
test("schedule preserves length across month, year, leap and daylight-saving boundaries", () => {
  for (const start of [
    "2026-03-06",
    "2026-10-30",
    "2026-12-30",
    "2028-02-27",
  ]) {
    for (let offset = -30; offset <= 30; offset++) {
      const next = schedule(
        { start, end: shift(start, 5) },
        shift(start, offset),
      );
      assert.equal(distance(start, next.start), offset);
      assert.equal(distance(next.start, next.end), 5);
    }
  }
});
test("reject circular prerequisites, allow parallel branches", () => {
  let list = [{ id: "a" }, { id: "b", after: "a" }, { id: "c", after: "b" }];
  assert.equal(wouldCycle(list, "a", "c"), true);
  assert.equal(wouldCycle(list, "c", "c"), true);
  assert.equal(wouldCycle(list, "c", "a"), false);
  assert.equal(wouldCycle(list, "b", ""), false);
});
test("sample plans have unique positions with prerequisites to the left", () => {
  for (const { tasks } of samples()) {
    const pos = arrange(tasks);
    assert.equal(
      new Set(Object.values(pos).map((v) => JSON.stringify(v))).size,
      tasks.length,
    );
    for (const t of tasks) if (t.after) assert.ok(pos[t.after].x < pos[t.id].x);
  }
});

import {
  sectionsOf,
  progress,
  moveSection,
  toggleTask,
  bulkChange,
  reorderTask,
} from "../src/studioModel.js";
test("Studio weights by tasks across uneven sections, including unassigned work", () => {
  const p = {
    sections: ["Design", "Testing", "Launch"],
    tasks: [
      { tag: "Design", status: 2 },
      { tag: "Testing", status: 0 },
      { tag: "Testing", status: 1 },
      { status: 0 },
    ],
  };
  assert.deepEqual(sectionsOf(p), ["Design", "Testing", "Launch", "General"]);
  assert.equal(progress(p.tasks).percent, 25);
  assert.equal(progress([]).percent, 0);
  const next = moveSection(p, "Testing", "QA");
  assert.equal(next.tasks[1].tag, "QA");
  assert.equal(next.tasks[2].tag, "QA");
  assert.equal(progress(next.tasks).percent, 25);
  assert.equal(toggleTask(toggleTask(p.tasks[2])).status, 1);
});
const batch = {
  tasks: [
    { id: "a", tag: "Art", status: 1, who: "Jay", end: "2026-01-01" },
    {
      id: "b",
      tag: "QA",
      status: 0,
      who: "Kai",
      after: "a",
      end: "2026-01-02",
    },
  ],
};
test("Bulk completion remembers prior status and deletion releases dependent tasks", () => {
  const finished = bulkChange(batch, ["a"], "complete");
  assert.equal(bulkChange(finished, ["a"], "reopen").tasks[0].status, 1);
  assert.equal(bulkChange(batch, ["a"], "delete").tasks[0].after, "");
});
test("Moving and rescheduling keep empty sections and valid ranges", () => {
  const moved = reorderTask(batch, "b", "Art", "a");
  assert.deepEqual(
    moved.tasks.map((t) => t.id),
    ["b", "a"],
  );
  assert.deepEqual(sectionsOf(moved), ["Art", "QA"]);
  const reset = bulkChange(moved, ["a", "b"], "date", "2025-12-01");
  assert.ok(
    reset.tasks.every((t) => t.start === t.end && t.end === "2025-12-01"),
  );
  assert.equal(batch.tasks[1].tag, "QA");
});

import {
  monthDays,
  changeMonth,
  setStage,
  moveDue,
  spanOnGrid,
  dependencyMap,
} from "../src/panelModel.js";
import { snapshot, importProject, safeURL, repoPath } from "../src/transfer.js";
test("Calendar covers complete weeks including February and year boundaries", () => {
  assert.equal(monthDays("2024-02-12").length, 35);
  assert.equal(monthDays("2024-02-12")[0], "2024-01-29");
  assert.ok(monthDays("2024-02-12").includes("2024-02-29"));
  assert.equal(monthDays("2024-02-12", false)[0], "2024-01-28");
  assert.equal(changeMonth("2025-12-31", 1), "2026-01-01");
  assert.equal(changeMonth("2025-03-31", -1), "2025-02-01");
  assert.equal(monthDays("2026-03-25").length, 42);
});
test("Moving a due date preserves duration and handles unscheduled work", () => {
  const t = { start: "2026-03-06", end: "2026-03-10" };
  assert.deepEqual(moveDue(t, "2026-11-03"), {
    start: "2026-10-30",
    end: "2026-11-03",
  });
  assert.deepEqual(moveDue({}, "2026-01-15"), {
    start: "2026-01-15",
    end: "2026-01-15",
  });
  assert.deepEqual(spanOnGrid(t, "2026-03-08", 2), {
    left: 0,
    width: 2,
    before: true,
    after: true,
  });
  assert.equal(spanOnGrid(t, "2026-03-11", 2), null);
  assert.equal(spanOnGrid(t, "2026-03-03", 3), null);
  assert.equal(spanOnGrid(t, "2026-03-10", 5).width, 1);
  assert.equal(toggleTask(setStage(batch.tasks[0], 2)).status, 1);
});
test("Trace ancestors and successors without including siblings", () => {
  const tasks = [
    ...batch.tasks,
    { id: "c", after: "b" },
    { id: "d", after: "a" },
  ];
  const map = dependencyMap(tasks, "b");
  assert.deepEqual(
    map.points.map((n) => n.task.id),
    ["a", "b", "c"],
  );
  assert.equal(map.edges.length, 2);
  assert.ok(map.edges.every(([a, b]) => a.x < b.x));
});
test("An imported copy is independent and shared links omit project connections", () => {
  const p = {
    ...samples()[0],
    pinned: true,
    archived: true,
    links: { GitHub: "https://github.com/example/test" },
    bookmarks: [{ id: "123", name: "test", url: "https://example.org" }],
  };
  assert.equal(importProject(p).bookmarks.length, 1);
  const copy = importProject(snapshot(p), true);
  assert.notEqual(copy.id, p.id);
  assert.deepEqual(copy.links, {});
  assert.equal(copy.bookmarks, undefined);
  assert.equal(copy.pinned, undefined);
  assert.equal(copy.archived, undefined);
  assert.throws(() => importProject({ ...p, tasks: [p.tasks[0], p.tasks[0]] }));
  assert.throws(() => importProject({ ...p, people: [null] }));
  assert.throws(() =>
    importProject({ ...p, tasks: [{ id: "1", title: "Bad", status: 12 }] }),
  );
  assert.equal(safeURL("javascript:alert(1)"), "");
  assert.equal(safeURL("https://user@example.org"), "");
  assert.equal(
    repoPath("https://github.com/owner/example.git"),
    "owner/example",
  );
  assert.equal(repoPath("https://fake.example.com/owner/repo"), "");
  assert.equal(repoPath("a/.."), "");
});
