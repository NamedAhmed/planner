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
  channelID,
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
test("Studio only extracts Discord server channels from supported URLs", () => {
  assert.equal(
    channelID(
      "https://discord.com/channels/123456789012345678/213456789012345678",
    ),
    "123456789012345678/213456789012345678",
  );
  for (const s of [
    "https://discord.com/channels/@me/123456789012345678",
    "https://evil.example/channels/123456789012345678/213456789012345678",
    "https://discord.com.evil.example/channels/123456789012345678/213456789012345678",
  ])
    assert.equal(channelID(s), undefined);
});
