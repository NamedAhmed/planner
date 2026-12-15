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

  // Blank start: projects saved under the old key are ignored.
  await page.addInitScript(() =>
    localStorage.setItem(
      "planner-v1",
      JSON.stringify([{ id: "x", name: "Old", tasks: [] }]),
    ),
  );
  await page.goto(base);
  await text("What are you making?").waitFor();
  assert.equal(await l(".rail").count(), 0);
  assert.equal(await text("Old").count(), 0);
  assert.equal(await l(".chips").count(), 0);
  assert.equal(await l('[placeholder*="Sam"]').count(), 0);

  // Create a project, then its sections.
  await l("[name=project]").fill("2D game");
  await l("[name=project]").press("Enter");
  await text("What are the parts?").waitFor();
  assert.equal(await l("[data-section]").count(), 0);
  assert.equal(await l(".starter button").count(), 0);
  assert.equal(await l('[type="date"]').count(), 0);
  assert.equal(await overall(), "0%");
  assert.equal(await l(".ring small").count(), 0);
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

  // Drag Find 3 refs (Research) above Title screen (Art): a gap shows where
  // it lands, and it moves across sections. Mouse drags; touch long-presses.
  const grab = await l('[data-task] .tasktitle:text("Find 3 refs")').boundingBox();
  const dest = await l('[data-task] .tasktitle:text("Title screen")').boundingBox();
  const gx = grab.x + 20,
    gy = grab.y + grab.height / 2,
    tx = dest.x + 20,
    ty = dest.y + 2;
  const at = (i, n) => [gx + ((tx - gx) * i) / n, gy + ((ty - gy) * i) / n];
  if (phone) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, y) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: y[0], y: y[1] }],
      });
    await touch("touchStart", at(0, 6));
    await page.waitForTimeout(600);
    for (let i = 1; i <= 6; i++) await touch("touchMove", at(i, 6));
    await l(".dropslot").waitFor();
    assert.equal(await l(".task.ghost").count(), 1);
    await touch("touchEnd", at(6, 6));
  } else {
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.mouse.move(gx, gy + 8, { steps: 2 });
    for (let i = 1; i <= 8; i++)
      await page.mouse.move(...at(i, 8), { steps: 2 });
    await l(".dropslot").waitFor();
    assert.equal(await l(".task.ghost").count(), 1);
    await page.mouse.up();
  }
  await l(".dropslot").waitFor({ state: "detached" });
  assert.equal(await l(".task.ghost").count(), 0);
  assert.deepEqual(await section("Art").locator(".tasktitle").allTextContents(), [
    "Find 3 refs",
    "Title screen",
  ]);
  assert.equal(await section("Research").locator(".task").count(), 0);
  assert.equal(await l("[data-section] .task").count(), 4);
  assert.equal(await overall(), "25%");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ControlOrMeta+z");
  assert.equal(await section("Research").locator(".task").count(), 1);

  // Settings is a tabbed dialog; the header "…" opens Tools.
  await click(title("Tools"));
  await text("Paste tasks").waitFor();
  await click(text("Project settings"));
  await page.getByRole("tab", { name: "Data" }).click();
  await text("Export project file").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await l(".sheet").count(), 0);
  if (!phone) {
    await click(title("Project settings"));
    await page.getByRole("tab", { name: "Display" }).click();
    await text("Accent").waitFor();
    await page.keyboard.press("Escape");
  }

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

  // The rail (the Projects dialog on phones) switches projects.
  if (phone) {
    await click(text("Projects"));
    await l(".sheet").getByText("25%").waitFor();
    await click(l(".sheet").getByText("New project"));
  } else {
    assert.equal(await l(".rail nav button[title]").count(), 2);
    await click(title("New project"));
  }
  await l(".sheet [name=name]").fill("Physics talk");
  await l(".sheet [name=name]").press("Enter");
  await text("What are the parts?").waitFor();
  assert.equal(await overall(), "0%");
  if (!phone) {
    await click(title("2D game"));
    await text("Player movement prototype").waitFor();
  }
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
    if (localStorage.getItem("planner-bare-1")) return;
    localStorage.setItem(
      "planner-bare-1",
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
