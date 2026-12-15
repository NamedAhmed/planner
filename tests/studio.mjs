// One end-to-end pass over the core loop, at desktop and phone width.
// Needs the dev server (npm run dev:start) and Chrome. PLANNER_URL overrides.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3017";
const b = await chromium.launch({ channel: "chrome" });

async function run(width) {
  const phone = width < 800;
  const page = await b.newPage({
    viewport: { width, height: 840 },
    hasTouch: phone,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (s) => page.locator(s),
    title = (s) => page.getByTitle(s, { exact: true }),
    text = (s) => page.getByText(s, { exact: true });
  const click = (el) => (phone ? el.tap() : el.click());
  const overall = () => l(".overall").textContent();
  const section = (name) => l(`[data-section="${name}"]`);

  // Blank start: no sample projects, just the question.
  await page.goto(base);
  await text("What are you making?").waitFor();
  assert.equal(await l(".rail").count(), 0);

  // Create a project, then its sections.
  await l("[name=project]").fill("2D game");
  await l("[name=project]").press("Enter");
  await text("What are the parts?").waitFor();
  assert.equal(await l("[data-section]").count(), 0);
  await l('[aria-label="New section"]').fill("Research, Demos, Art");
  await l('[aria-label="New section"]').press("Enter");
  assert.equal(await l("[data-section]").count(), 3);
  assert.equal(await overall(), "0%");

  // Type anywhere: keys outside a field land in quick add; "Art:" routes it.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type("Art: Title screen");
  assert.equal(await l("[name=quick]").inputValue(), "Art: Title screen");
  await text("→ Art").waitFor();
  await page.keyboard.press("Enter");
  await l("[name=quick]").fill("Research: Find 3 refs\nDemos: Player movement");
  await l("[name=quick]").press("Enter");
  assert.equal(await section("Art").locator(".task").count(), 1);
  assert.equal(await section("Research").locator(".task").count(), 1);
  assert.equal(await section("Demos").locator(".task").count(), 1);
  await text("Title screen").waitFor();

  // Tick: section hits 100% and pulses, overall % rises.
  await click(title("Complete Title screen"));
  assert.equal(await overall(), "33%");
  assert.equal(await section("Art").locator(".pct").textContent(), "100%");
  await l('[data-section="Art"].pulse').waitFor();

  // Inline details instead of a modal: note, step, Escape collapses.
  await click(title("Details for Find 3 refs"));
  await page.getByLabel("Note for Find 3 refs").fill("Look at Celeste");
  await page.getByLabel("Add a step").fill("Make a moodboard");
  await page.getByLabel("Add a step").press("Enter");
  await text("Make a moodboard").waitFor();
  await page.getByLabel("Note for Find 3 refs").press("Escape");
  assert.equal(await l(".details").count(), 0);
  assert.equal(await section("Research").locator(".meta").textContent(), "0/1");

  // Rename in place.
  await click(title("Rename Player movement"));
  await page.getByLabel("Player movement").fill("Player movement prototype");
  await page.getByLabel("Player movement").press("Enter");
  await text("Player movement prototype").waitFor();

  // Notes line -> task, marked so it can't be added twice.
  const notes = l('[aria-label="Project notes"]');
  await notes.fill("Ideas\n- Demos: Enemy behaviour");
  await click(title("Make task: Demos: Enemy behaviour"));
  assert.equal(await notes.inputValue(), "Ideas\n✓ Enemy behaviour");
  assert.equal(await section("Demos").locator(".task").count(), 2);
  assert.equal(await title("Make task: Demos: Enemy behaviour").count(), 0);
  assert.equal(await overall(), "25%");

  // Delete from the details row, then Cmd-Z brings it back.
  await click(title("Details for Enemy behaviour"));
  await click(title("Delete Enemy behaviour"));
  assert.equal(await overall(), "33%");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ControlOrMeta+z");
  await text("Enemy behaviour").waitFor();
  assert.equal(await overall(), "25%");

  // Settings are one small popover.
  await click(title("Settings"));
  await text("Export project").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await l(".popover").count(), 0);

  // Whiteboard: on a phone it is a thumbnail that opens full screen.
  if (phone) await click(title("Open whiteboard"));
  const area = l('[aria-label="Sketch area"]');
  const r = await area.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 60, r.y + r.height / 2 + 20, {
    steps: 5,
  });
  await page.mouse.up();
  assert.equal(await area.locator("polyline").count(), 1);
  if (phone) {
    await click(title("Close whiteboard"));
    assert.equal(await l(".thumb polyline").count(), 1);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }

  // Reload persists everything.
  await page.reload();
  await text("Player movement prototype").waitFor();
  assert.equal(await overall(), "25%");
  assert.equal(await notes.inputValue(), "Ideas\n✓ Enemy behaviour");
  assert.equal(await l("[data-section]").count(), 3);
  assert.equal(
    await l(phone ? ".thumb polyline" : '[aria-label="Sketch area"] polyline')
      .count(),
    1,
  );

  // Rail (a sheet on phones) shows each project's % and takes a new project.
  if (phone) await click(text("Projects"));
  await l(".rail").getByText("25%").waitFor();
  await l(".rail [name=project]").fill("Physics talk");
  await l(".rail [name=project]").press("Enter");
  if (phone) await click(title("Close projects"));
  await text("What are the parts?").waitFor();
  assert.equal(await overall(), "0%");
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, "studio flow passed");
}

// Data saved by the old multi-layout app still opens.
async function legacy() {
  const page = await b.newPage({ viewport: { width: 1280, height: 840 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem("planner-v1")) return;
    localStorage.setItem(
      "planner-v1",
      JSON.stringify([
        {
          id: "old",
          name: "Night Shift",
          brief: "A mystery on the last train.",
          views: ["Board", "Brief"],
          people: ["Ahmed"],
          links: {},
          lines: ["10,10 40,40"],
          notes: [{ id: "n", title: "Ideas", text: "- Station ambience" }],
          tasks: [
            { id: "a", title: "Palette", tag: "World", status: 2, who: "Maya" },
            { id: "b", title: "Dialogue", tag: "Story", status: 1, after: "a" },
            { id: "c", title: "Ambience", status: 0, start: "2026-01-01" },
          ],
        },
        { name: "Broken", tasks: "nope" },
      ]),
    );
    localStorage.setItem("studio-old", '{"slots":["calendar"]}');
  });
  await page.goto(base + "/?layout=outline");
  await page.getByText("Night Shift", { exact: true }).first().waitFor();
  assert.equal(await page.locator(".overall").textContent(), "33%");
  assert.match(
    await page.getByLabel("Project notes").inputValue(),
    /last train[\s\S]*## Ideas\n- Station ambience/,
  );
  assert.deepEqual(errors, []);
  await page.close();
  console.log("legacy data passed");
}

try {
  await Promise.all([run(1280), run(390), legacy()]);
} finally {
  await b.close();
}
