import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLines,
  route,
  capture,
  sectionsOf,
  sectionProgress,
  progress,
  taskFraction,
  reorderSteps,
  moveSection,
  toggleTask,
  tasksByStatus,
  reorderTask,
  reorderSection,
  convertLine,
  normalize,
  load,
  newProject,
} from "../src/model.js";
import { importProject } from "../src/transfer.js";

test("pasted lists drop bullets and numbering and honour [x]", () => {
  assert.deepEqual(parseLines("1. [x] Try the demo\n- Open at 3\n\n* Ship"), [
    { title: "Try the demo", status: 2 },
    { title: "Open at 3", status: 0 },
    { title: "Ship", status: 0 },
  ]);
});

test("a Section: prefix routes a quick add, otherwise the fallback wins", () => {
  const s = ["Research", "Demos", "Art", "Testing/Polish"];
  assert.deepEqual(route("Research: find 3 refs", s, "Art"), {
    section: "Research",
    title: "find 3 refs",
  });
  assert.equal(route("art: title screen", s, "Demos").section, "Art");
  assert.equal(route("Test: polish menus", s).section, "Testing/Polish");
  // Unknown prefixes and times stay part of the title.
  assert.deepEqual(route("Note: ask Sam", s, "Demos"), {
    section: "Demos",
    title: "Note: ask Sam",
  });
  assert.equal(route("Meet at 10:30", s, "Art").title, "Meet at 10:30");
  assert.equal(route("Anything", [], undefined).section, "General");
  const p = { sections: s, tasks: [] };
  const items = capture(p, "Demos: jump\nwalk cycle", "Art");
  assert.deepEqual(
    items.map((t) => [t.tag, t.title]),
    [
      ["Demos", "jump"],
      ["Art", "walk cycle"],
    ],
  );
  assert.ok(items.every((t) => t.id && t.status === 0));
});

test("progress counts each task once across uneven sections", () => {
  const p = {
    sections: ["Design", "Testing", "Launch"],
    tasks: [
      { tag: "Design", status: 2 },
      { tag: "Testing", status: 0 },
      { tag: "Testing", status: 2 },
      { status: 0 },
    ],
  };
  assert.deepEqual(sectionsOf(p), ["Design", "Testing", "Launch", "General"]);
  assert.equal(progress(p.tasks).percent, 50);
  assert.equal(progress([]).percent, 0);
  assert.deepEqual(
    sectionProgress(p).map((s) => s.percent),
    [100, 50, 0, 0],
  );
  const next = moveSection(p, "Testing", "QA");
  assert.deepEqual(next.sections, ["Design", "QA", "Launch", "General"]);
  assert.equal(next.tasks[1].tag, "QA");
  assert.equal(toggleTask(p.tasks[1]).status, 1);
  assert.equal(toggleTask(toggleTask(p.tasks[1])).status, 2);
  // Removing a section moves its tasks to General.
  assert.equal(moveSection(p, "Design", "").tasks[0].tag, "");
});

test("dates are dropped when loading", () => {
  const p = normalize({
    name: "A",
    deadline: "2026-01-01",
    tasks: [{ title: "x", end: "2026-01-02" }],
  });
  assert.equal("deadline" in p, false);
  assert.equal("end" in p.tasks[0], false);
});

test("drag reorder moves tasks between sections and sections among themselves", () => {
  const p = {
    sections: ["Art", "QA"],
    tasks: [
      { id: "a", tag: "Art", status: 0 },
      { id: "b", tag: "QA", status: 0 },
    ],
  };
  const moved = reorderTask(p, "b", "Art", "a");
  assert.deepEqual(
    moved.tasks.map((t) => [t.id, t.tag]),
    [
      ["b", "Art"],
      ["a", "Art"],
    ],
  );
  assert.deepEqual(moved.sections, ["Art", "QA"]);
  assert.equal(reorderTask(p, "a", "Art", "a"), null);
  assert.equal(reorderTask(p, "a", "Art", "b"), null, "dropping in place is a no-op");
  assert.equal(reorderTask(p, "a", "Art", undefined), null);
  assert.equal(reorderTask(p, "a", "QA", undefined).tasks[1].tag, "QA");
  assert.equal(p.tasks[1].tag, "QA");
  assert.deepEqual(reorderSection(p, "QA", "Art").sections, ["QA", "Art"]);
  assert.deepEqual(reorderSection(p, "Art").sections, ["QA", "Art"]);
});

test("a note idea becomes a task once and its line is marked", () => {
  const text = "Ideas\n- Demos: enemy AI\n- [x] done already\n✓ old";
  const r = convertLine(text, 1, ["Art", "Demos"], "Art");
  assert.deepEqual(
    { title: r.title, section: r.section },
    { title: "enemy AI", section: "Demos" },
  );
  assert.equal(r.text, "Ideas\n✓ enemy AI\n- [x] done already\n✓ old");
  assert.equal(convertLine(r.text, 1, ["Art"], "Art"), null);
  assert.equal(convertLine(text, 0, [], ""), null);
  assert.equal(convertLine(text, 2, [], ""), null);
});

test("new projects start blank", () => {
  const p = newProject("Game");
  assert.deepEqual(
    { tasks: p.tasks, sections: p.sections, lines: p.lines, note: p.note },
    { tasks: [], sections: [], lines: [], note: "" },
  );
  assert.deepEqual(load(null), []);
  assert.deepEqual(load("not json"), []);
  assert.deepEqual(load('{"a":1}'), []);
});

test("three clicks cycle through in progress, done, and to do without changing steps", () => {
  const todo = { status: 0, steps: [{ done: true }, { done: false }] };
  const active = toggleTask(todo);
  assert.equal(active.status, 1);
  assert.equal(taskFraction(active), 0.5);
  assert.equal(taskFraction({ status: 1 }), 0);
  const done = toggleTask(active);
  assert.equal(done.status, 2);
  assert.deepEqual(toggleTask(done), todo);
  assert.equal(toggleTask({}).status, 1);
});

test("progress splits active work into completed steps and remaining work", () => {
  const half = { status: 1, steps: [{ done: true }, { done: false }] };
  const mixed = progress([{ status: 2 }, half, { status: 1 }, { status: 0 }]);
  assert.equal(mixed.completed, 37.5);
  assert.equal(mixed.percent, 38);
  assert.equal(mixed.doing, 37.5);
  assert.equal(progress([half, { status: 1 }]).doing, 75);
  assert.equal(progress([{ ...half, status: 0 }]).doing, 0);
  assert.equal(progress([toggleTask(half)]).completed, 100);
  assert.equal(progress([]).doing, 0);
  assert.equal(progress([]).completed, 0);
});

test("status groups preserve row order, empty columns and part membership on drop", () => {
  const a = { id: "a", tag: "Art", status: 0 };
  const b = { id: "b", tag: "QA", status: 1 };
  const c = { id: "c", tag: "QA", status: 0 };
  const p = { tasks: [a, b, c] };
  assert.deepEqual(tasksByStatus(p.tasks), [[a, c], [b], []]);
  const moved = reorderTask(p, "a", 1, "b");
  assert.deepEqual(tasksByStatus(moved.tasks), [[c], [{ ...a, status: 1 }, b], []]);
  assert.equal(reorderTask(moved, "a", 1, "b"), null);
  const done = reorderTask(moved, "a", 2, null);
  assert.deepEqual(tasksByStatus(done.tasks), [[c], [b], [{ ...a, status: 2 }]]);
  assert.deepEqual(done.tasks.map((t) => t.id), ["a", "b", "c"]);
  assert.equal(a.status, 0);
  const invalid = normalize({ tasks: [{ title: "Broken", status: 9 }] });
  assert.equal(invalid.tasks[0].status, 0);
});

test("data from the old multi-layout app loads without losing work", () => {
  const [p, broken] = load(
    JSON.stringify([
      {
        id: "x",
        name: "Night Shift",
        brief: "Brief text",
        notes: [{ id: "n", title: "Ideas", text: "- jump" }],
        views: ["Board"],
        people: ["Ahmed"],
        pages: [{ id: "p", name: "Doc", doc: { type: "doc" } }],
        tasks: [
          { id: "a", title: "One", status: 1, who: "Ahmed", tag: "Art" },
          { id: "a", title: "Dupe id", status: 2, steps: [{ title: "s" }] },
          { title: 7 },
          null,
        ],
        lines: ["1,1 2,2", 5],
        sketchLabels: [{ text: "Hi", x: 1, y: 2, color: "#fff" }, { x: 1 }],
        tint: "red",
      },
      { tasks: "nope" },
    ]),
  );
  assert.equal(p.note, "Brief text\n\n## Ideas\n- jump");
  assert.equal(p.tasks.length, 2);
  assert.equal(p.tasks[0].status, 1);
  assert.notEqual(p.tasks[1].id, "a");
  assert.equal(p.tasks[1].steps[0].done, false);
  assert.ok(p.tasks[1].steps[0].id);
  assert.deepEqual(p.lines, ["1,1 2,2"]);
  assert.equal(p.sketchLabels.length, 1);
  assert.equal(p.tint, undefined);
  assert.ok(p.pages, "unknown old fields are kept, not destroyed");
  assert.equal(broken.name, "Untitled");
  assert.deepEqual(broken.tasks, []);
  // Normalizing twice doesn't duplicate the merged note.
  assert.equal(normalize(p).note, p.note);
});

test("import makes an independent copy and rejects junk", () => {
  const p = {
    ...newProject("Game"),
    archived: true,
    tasks: [{ id: "1", title: "A", status: 2 }],
  };
  const copy = importProject(p);
  assert.notEqual(copy.id, p.id);
  assert.equal(copy.archived, undefined);
  assert.equal(copy.tasks[0].status, 2);
  assert.throws(() => importProject({ name: "", tasks: [] }));
  assert.throws(() => importProject({ name: "X" }));
  assert.throws(() => importProject({ name: "X", tasks: [{ title: 1 }] }));
  assert.throws(() => importProject(null));
});

test("steps roll up as fractions into section and overall progress", () => {
  const steps = (...d) => d.map((done, i) => ({ id: "s" + i, title: "s", done }));
  const a = { tag: "A", status: 0, steps: steps(true, false, false, false) };
  const b = { tag: "A", status: 2, steps: steps(false, false) };
  const c = { tag: "B", status: 0, steps: [] };
  assert.equal(taskFraction(a), 0.25);
  assert.equal(taskFraction(b), 1, "a ticked task counts as whole");
  assert.equal(taskFraction(c), 0);
  const p = { sections: ["A", "B"], tasks: [a, b, c] };
  assert.equal(progress([a]).percent, 25);
  assert.equal(progress([a, b]).percent, 63);
  assert.equal(progress([a, b]).done, 1);
  assert.equal(progress(p.tasks).percent, 42);
  assert.deepEqual(sectionProgress(p).map((s) => s.percent), [63, 0]);
});

test("steps reorder and new task fields normalize", () => {
  const s = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(reorderSteps(s, "c", "a").map((x) => x.id), ["c", "a", "b"]);
  assert.deepEqual(reorderSteps(s, "a", null).map((x) => x.id), ["b", "c", "a"]);
  const p = normalize({
    name: "x",
    tasks: [{ title: "t", priority: 9, links: [{ url: " https://a.b " }, { url: "" }] }],
  });
  assert.equal(p.tasks[0].priority, 0);
  assert.equal(p.tasks[0].assignee, "");
  assert.equal(p.tasks[0].links.length, 1);
  assert.equal(p.tasks[0].links[0].url, "https://a.b");
});

test("member normalization keeps a profile image", () => {
  const p = normalize({
    name: "x",
    tasks: [],
    members: [{ id: "a", name: "Ana", image: "https://example.com/a.jpg" }, { id: "b", name: "Bo", image: "javascript:1" }],
  });
  assert.equal(p.members[0].image, "https://example.com/a.jpg");
  assert.equal("image" in p.members[1], false);
});
