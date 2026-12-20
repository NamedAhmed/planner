// One end-to-end pass over the core loop, at desktop and phone width.
// Needs a dev server (npx vite --port 3027) and Chrome. PLANNER_URL overrides the address.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3027";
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
  const pct = async (v) => {
    await page
      .waitForFunction((v) => document.querySelector(".overall")?.textContent === v, v, { timeout: 2000 })
      .catch(() => {});
    assert.equal(await overall(), v);
  };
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
  assert.equal(await l(".quick").count(), 0);
  // Opening and dismissing options preserves the welcome draft.
  await l("[name=project]").fill("2D game");
  await click(text("Icon, colour and parts"));
  assert.equal(await l(".sheet [name=name]").inputValue(), "2D game");
  await page.keyboard.press("Escape");
  assert.equal(await l(".sheet").count(), 0);

  assert.equal(await l("[name=project]").inputValue(), "2D game");
  await click(text("Icon, colour and parts"));
  await click(l(".sheet").getByRole("button", { name: "Create project" }));
  await text("What are the parts?").waitFor();
  assert.equal(await title("Rename project").textContent(), "2D game");
  assert.equal(await l("[data-section]").count(), 0);
  assert.equal(await l(".starter button").count(), 0);
  assert.equal(await l('[type="date"]').count(), 0);
  await pct("0%");
  assert.equal(await l(".ring small").count(), 0);
  await l('[aria-label="New part"]').fill("Research, Demos, Art");
  await l('[aria-label="New part"]').press("Enter");
  assert.equal(await l("[data-section]").count(), 3);
  await pct("0%");

  // Type anywhere: keys outside a field land in quick add; "Art:" routes it.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type("Art: Title screen");
  assert.equal(await l(".addtask").inputValue(), "Art: Title screen");
  await page.keyboard.press("Enter");
  await l(".addtask").fill("Research: Find 3 refs\nDemos: Player movement");
  await l(".addtask").press("Enter");
  assert.equal(await section("Art").locator("[data-task]").count(), 1);
  assert.equal(await section("Research").locator("[data-task]").count(), 1);
  assert.equal(await section("Demos").locator("[data-task]").count(), 1);
  await text("Title screen").waitFor();

  // Close the add box, then click the circle: empty -> half -> full -> empty.
  await l(".addtask").press("Escape");
  await click(title("Start Title screen"));
  await section("Art").getByText("Title screen").waitFor();
  assert.equal(await l('.tick.active[aria-pressed="mixed"]').count(), 1);
  await pct("0%");
  await click(title("Complete Title screen"));
  await pct("33%");
  assert.equal(await section("Art").locator(".pct").textContent(), "100%");
  assert.equal(await l(".pulse").count(), 0);
  await click(text("Status"));
  await section("Done").getByText("Title screen").waitFor();
  await click(title("Reopen Title screen"));
  await section("To do").getByText("Title screen").waitFor();
  await pct("0%");
  await click(title("Start Title screen"));
  await section("In progress").getByText("Title screen").waitFor();
  await pct("0%");
  await click(title("Complete Title screen"));
  await click(text("Parts"));
  await section("Art").getByText("Title screen").waitFor();
  await pct("33%");

  // Click one circle three times in place: status 1, 2, 0, in both views.
  const saved = (title) =>
    page.evaluate((title) => {
      const all = JSON.parse(localStorage.getItem("planner-bare-1") || "[]");
      return all.flatMap((p) => p.tasks || []).find((t) => t.title === title)?.status;
    }, title);
  for (const view of ["Status", "Parts"]) {
    await click(text(view));
    const tick = l("[data-task]").filter({ hasText: "Find 3 refs" }).locator(".tick");
    for (const [want, pressed] of [[1, "mixed"], [2, "true"], [0, "false"]]) {
      await tick.scrollIntoViewIfNeeded();
      const r = await tick.boundingBox();
      // Off-centre, as a thumb or a quick mouse would land.
      const x = r.x + r.width / 2 + 7, y = r.y + r.height / 2 + 6;
      if (phone) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await page.waitForFunction(([t, v]) => {
        const all = JSON.parse(localStorage.getItem("planner-bare-1") || "[]");
        return all.flatMap((p) => p.tasks || []).find((x) => x.title === t)?.status === v;
      }, ["Find 3 refs", want], { timeout: 2000 }).catch(() => {});
      assert.equal(await saved("Find 3 refs"), want, view + " click to " + want);
      assert.equal(await tick.getAttribute("aria-pressed"), pressed);
      // Just finished: still in place, so the next click can undo it.
      if (want === 2 && view === "Parts")
        assert.equal(await section("Research").locator(".donerow").count(), 0);
    }
  }

  // Clicking a card opens its details in place; clicking elsewhere closes them.
  const card = (name) => l("[data-task]").filter({ hasText: name });
  await click(card("Find 3 refs").locator(".tasktitle"));
  await page.getByLabel("Add a step").fill("Make a moodboard");
  await page.getByLabel("Add a step").press("Enter");
  await text("Make a moodboard").waitFor();
  await click(title("Finish step Make a moodboard"));
  await title("1 of 1 steps done").waitFor();
  await click(title("Reopen step Make a moodboard"));
  await title("0 of 1 steps done").waitFor();
  await click(card("Find 3 refs").getByTitle("No priority (click to change)"));
  await card("Find 3 refs").getByTitle("Low priority (click to change)").waitFor();
  await click(l(".ring"));
  await l(".details").waitFor({ state: "detached" });
  // Closed card: the set flag stays on the right of the title row.
  assert.equal(await card("Find 3 refs").locator(".taskside .prio:not(.rev)").count(), 1);

  // A closed card is one line; setting a flag never changes its height.
  if (!phone) {
    const one = card("Player movement");
    const before = (await one.boundingBox()).height;
    assert.ok(before < 44, "closed card is one line: " + before);
    await one.hover();
    await click(one.getByTitle("No priority (click to change)"));
    await one.getByTitle("Low priority (click to change)").waitFor();
    await page.mouse.move(2, 2);
    assert.equal((await one.boundingBox()).height, before, "flag keeps the height");
    assert.ok(await one.locator(".taskside .prio:not(.rev)").isVisible());
    await one.hover();
    for (const level of ["Low", "Medium", "High"])
      await click(one.getByTitle(level + " priority (click to change)"));
    await one.getByTitle("No priority (click to change)").waitFor();
    await page.mouse.move(2, 2);
  }

  // Rename in place: open the card, then click its title.
  await click(card("Player movement").locator(".tasktitle"));
  await click(title("Rename Player movement"));
  await page.getByLabel("Player movement").fill("Player movement prototype");
  await page.getByLabel("Player movement").press("Enter");
  await text("Player movement prototype").waitFor();
  // Let the open card finish growing before aiming at a tab below it, as a person would.
  await page.waitForTimeout(400);

  // A doc bullet -> task; the bullet becomes a live chip so it can't be added twice.
  await click(l('button[data-drop="doc"]'));
  const notes = l('.docedit[aria-label="Project notes"]');
  await click(notes);
  await page.keyboard.type("Ideas\n- Demos: Enemy behaviour");
  await click(title("Make task: Demos: Enemy behaviour"));
  await notes.locator("li .taskref", { hasText: "Enemy behaviour" }).waitFor();
  assert.equal((await notes.innerText()).replace(/\n+/g, "\n").trim(), "Ideas\nEnemy behaviour");
  await page.evaluate(() => document.activeElement?.blur());
  assert.equal(await section("Demos").locator("[data-task]").count(), 2);
  assert.equal(await title("Make task: Demos: Enemy behaviour").count(), 0);
  await pct("25%");

  // Delete from the details row, then Cmd-Z brings it back.
  await click(card("Enemy behaviour").locator(".tasktitle"));
  await click(title("Delete Enemy behaviour"));
  await pct("33%");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ControlOrMeta+z");
  await card("Enemy behaviour").waitFor();
  await pct("25%");

  // Drag Find 3 refs (Research) above Title screen (Art): a gap shows where
  // it lands, and it moves across sections. Mouse drags; touch long-presses.
  async function dragTask(target, panel = false) {
    const indicator = panel ? target.and(l(".receiving")) : l(".dropslot");
    const grab = await l('[data-task] .tasktitle:text("Find 3 refs")').boundingBox();
    const dest = await target.boundingBox();
    const gx = grab.x + 20,
      gy = grab.y + grab.height / 2,
      tx = dest.x + 20,
      ty = dest.y + (panel ? dest.height / 2 : 2);
    const at = (i, n) => [gx + ((tx - gx) * i) / n, gy + ((ty - gy) * i) / n];
    // Lifting a card closes its gap, so aim again once the layout settles, as a person would.
    const reaim = async () => {
      if (panel) return at(1, 1);
      await page.waitForTimeout(400);
      const d = await target.first().boundingBox();
      return [d.x + 20, d.y + 2];
    };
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
      await indicator.waitFor();
      assert.equal(await l(".task.ghost").count(), 1);
      const end = await reaim();
      await touch("touchMove", end);
      await touch("touchEnd", end);
      await cdp.detach();
    } else {
      await page.mouse.move(gx, gy);
      await page.mouse.down();
      await page.mouse.move(gx, gy + 8, { steps: 2 });
      for (let i = 1; i <= 8; i++)
        await page.mouse.move(...at(i, 8), { steps: 2 });
      await indicator.waitFor();
      assert.equal(await l(".task.ghost").count(), 1);
      await page.mouse.move(...(await reaim()), { steps: 2 });
      await page.mouse.up();
    }
    await indicator.waitFor({ state: "detached" });
    await l(".task.ghost").waitFor({ state: "detached" });
  }
  // Completed: a finished card stays a moment, then tucks into its part's
  // "Completed" row, which opens to show it and closes again.
  const done = section("Art").locator(".donerow");
  await done.waitFor({ timeout: 6000 });
  assert.equal(await done.textContent(), "Completed1");
  assert.equal(await section("Art").getByText("Title screen").count(), 0);
  await click(done);
  await section("Art").locator(".donelist").getByText("Title screen").waitFor();
  assert.equal(await done.getAttribute("aria-expanded"), "true");
  await click(done);
  await section("Art").locator(".donelist").waitFor({ state: "detached" });

  await dragTask(section("Art").locator(".addbutton"));
  assert.deepEqual(await section("Art").locator(".tasktitle").allTextContents(), [
    "Find 3 refs",
  ]);
  assert.equal(await section("Research").locator("[data-task]").count(), 0);
  assert.equal(await l("[data-section] [data-task]").count(), 3);
  await pct("25%");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ControlOrMeta+z");
  assert.equal(await section("Research").locator("[data-task]").count(), 1);

  // A panel in the background receives the task through its tab and becomes active.
  const diagram = l('button[data-drop="diagram"]');
  const left = l(".slot").filter({ has: diagram });
  const taskId = await section("Research").locator("[data-task]").getAttribute("data-task");
  await diagram.scrollIntoViewIfNeeded();
  // The undone card's lane glides back open; grab it once it has.
  await page.waitForTimeout(400);
  await dragTask(diagram, true);
  await left.locator(`[data-node="${taskId}"]`).getByText("Find 3 refs").waitFor();
  assert.equal(await diagram.getAttribute("aria-pressed"), "true");
  assert.equal(await section("Research").locator("[data-task]").count(), 1);
  await click(l('button[data-drop="sketch"]'));

  // The gear by the title opens the project settings sheet, with its tabs.
  await click(title("Project settings"));
  const settings = page.getByRole("dialog", { name: "Project settings" });
  await settings.getByRole("group", { name: "Accent" }).waitFor();
  await settings.getByRole("tab", { name: "Data" }).click();
  await settings.getByRole("button", { name: "Export" }).waitFor();
  await page.keyboard.press("Escape");
  await l(".bigsheet").waitFor({ state: "detached" });

  // Whiteboard: on a phone it is a thumbnail that opens full screen.
  if (phone) await click(title("Open whiteboard"));
  await click(title("New whiteboard page"));
  await l('.panelbody[data-drop="sketch"] button.on[title="Page 2"]').waitFor();
  await click(title("Draw"));
  const area = l('[aria-label="Sketch area"]');
  const r = await area.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 60, r.y + r.height / 2 + 20, {
    steps: 5,
  });
  await page.mouse.up();
  assert.equal(await area.locator("polyline").count(), 1);
  await click(l('.panelbody[data-drop="sketch"]').getByTitle("Page 1", { exact: true }));
  assert.equal(await area.locator("polyline").count(), 0);
  await click(title("Page 2"));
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
  await text("Player movement prototype").first().waitFor();
  await pct("25%");
  await click(l('button[data-drop="doc"]'));
  await notes.locator("li .taskref", { hasText: "Enemy behaviour" }).waitFor();
  assert.equal((await notes.innerText()).replace(/\n+/g, "\n").trim(), "Ideas\nEnemy behaviour");
  await click(l('button[data-drop="sketch"]'));
  assert.equal(await l("[data-section]").count(), 3);
  assert.equal(
    await l(phone ? ".thumb polyline" : '[aria-label="Sketch area"] polyline')
      .count(),
    1,
  );

  // The rail (the Projects dialog on phones) switches projects.
  if (phone) {
    await click(text("Projects"));
    await l(".projecthome").getByText("25%").waitFor();
    await click(title("New project"));
  } else {
    assert.equal(await l(".rail nav button[title]").count(), 2);
    await click(title("New project"));
  }
  // Configure a second project with an icon, background, panels and people.
  const sheet = l(".sheet");
  assert.equal(await sheet.locator("[name=name]").inputValue(), "");
  await sheet.locator("[name=name]").fill("Physics talk");
  await click(title("Choose icon"));
  await click(title("Rocket"));
  await sheet.getByPlaceholder("Research, Build, Present").fill("");
  // Panels are always there: settings has no panel switches.
  assert.equal(await sheet.getByRole("switch", { name: "Doc" }).count(), 0);
  // Email invites need an account when sync is on; signed out, the link is the way in.
  assert.equal(await sheet.getByLabel("Invite by email").count(), 0);
  await click(sheet.getByRole("button", { name: "Create project" }));
  await text("What are the parts?").waitFor();
  assert.equal(await l(".ring").count(), 1);
  const activePanels = () => l(".dock .slot .switcher span").allTextContents();
  assert.deepEqual(await activePanels(), phone ? ["Whiteboard"] : ["Whiteboard", "Doc"]);

  await click(title("Project settings"));
  const big = l(".bigsheet");
  await big.getByRole("tab", { name: "Look" }).click();
  await click(title("Plum"));
  assert.equal(await page.evaluate(() => document.body.style.background), "rgb(11, 8, 16)");
  assert.doesNotMatch(await big.innerText(), /\bslots?\b/i);
  await big.getByRole("tab", { name: "People" }).click();
  await big.getByText("Sign in to invite people by email.").waitFor();
  await page.keyboard.press("Escape");
  await big.waitFor({ state: "detached" });
  await click(l('.dock button[data-tab="doc"]'));
  assert.ok((await activePanels()).includes("Doc"));
  await click(title("Share"));
  const share = page.getByRole("dialog", { name: "Share project" });
  await share.getByText("Sign in to invite people by email.").waitFor();
  await share.getByRole("button", { name: "Copy" }).waitFor();
  await page.keyboard.press("Escape");
  await share.waitFor({ state: "hidden" });
  await pct("0%");
  if (!phone) {
    await click(title("2D game"));
    await text("Player movement prototype").first().waitFor();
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
  // The old note opens in the new editor with its heading and bullet intact.
  const doc = page.locator(".docedit");
  assert.match(await doc.locator("p").first().innerText(), /last train/);
  assert.equal(await doc.locator("h2").innerText(), "Ideas");
  assert.match(await doc.locator("li").innerText(), /Station ambience/);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("legacy data passed");
}

// Whiteboard, diagram, doc references, themes and backdrop on one fresh project.
async function features() {
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (s) => page.locator(s),
    title = (s) => page.getByTitle(s, { exact: true }),
    text = (s) => page.getByText(s, { exact: true });
  const left = l('.slot[data-group="left"]');
  await page.goto(base);
  await text("What are you making?").waitFor();
  await l("[name=project]").fill("Feature check");
  await l("[name=project]").press("Enter");
  await text("What are the parts?").waitFor();
  await l('[aria-label="New part"]').fill("Work");
  await l('[aria-label="New part"]').press("Enter");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type("Work: Alpha");
  await page.keyboard.press("Enter");
  await l(".addtask").fill("Work: Beta");
  await l(".addtask").press("Enter");
  await l(".addtask").press("Escape");
  assert.equal(await l("[data-task]").count(), 2);

  // Whiteboard: sticky note, template, stickies to tasks.
  const area = l('[aria-label="Sketch area"]');
  await title("Sticky note").click();
  const r = await area.boundingBox();
  await page.mouse.click(r.x + r.width / 3, r.y + r.height / 3);
  await page.getByLabel("Whiteboard label").fill("Gamma idea");
  await page.keyboard.press("Enter");
  const sticky = area.locator('[data-kind="sticky"]');
  await sticky.waitFor();
  const strip = page.getByRole("toolbar", { name: "Transform selection" });
  await strip.waitFor();
  assert.equal(await strip.locator("button").count(), 3);
  const geometry = () => sticky.evaluate(el => {
    const m = el.getScreenCTM(), r = el.getBoundingClientRect();
    return { angle: Math.atan2(m.b, m.a) * 180 / Math.PI, scale: Math.hypot(m.a, m.b),
      x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  async function transform(name, dx, dy) {
    const r = await strip.getByRole("button", { name }).boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (name === "Move") {
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      const touch = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [{ x, y }]);
      await touch("touchMove", [{ x: x + dx, y: y + dy }]);
      await touch("touchEnd", []);
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await session.detach();
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 5 });
      await page.mouse.up();
    }
    return geometry();
  }
  const initial = await geometry();
  await page.keyboard.down("Shift");
  const rotated = await transform("Rotate", 48, 0);
  await page.keyboard.up("Shift");
  assert.ok(Math.abs(rotated.angle) >= 14 && Math.abs(rotated.angle / 15 - Math.round(rotated.angle / 15)) < .001);
  const scaled = await transform("Scale", 60, 0);
  assert.ok(scaled.scale > initial.scale);
  assert.ok(Math.hypot(initial.x - scaled.x, initial.y - scaled.y) < 2);
  const translatedNote = await transform("Move", 32, 12);
  assert.ok(Math.abs(translatedNote.x - scaled.x - 32) < 2);
  for (const expected of [scaled, rotated, initial]) {
    await page.keyboard.press("Control+z");
    const actual = await geometry();
    for (const key of Object.keys(expected)) assert.ok(Math.abs(actual[key] - expected[key]) < .01, key);
  }
  const before = await area.locator("[data-item]").count();
  if (await title("Deselect").count()) await title("Deselect").click();
  await title("Templates").click();
  await page.getByRole("button", { name: "Moodboard" }).click();
  assert.ok((await area.locator("[data-item]").count()) > before);
  await title("Select and resize").click();
  await area.locator('[data-kind="sticky"]', { hasText: "Gamma idea" }).first().click();
  await title("Make tasks").click();
  await l(".wb-pop").getByRole("button", { name: "Work" }).click();
  await area.locator('[data-kind="task"]').waitFor();
  assert.equal(await l("[data-task]").count(), 3);
  await text("Gamma idea").first().waitFor();

  // Whiteboard: the mouse wheel zooms toward the pointer.
  const pct = async () => parseInt(await title("Actual size (100%)").innerText());
  await area.hover();
  const zoomBefore = await pct();
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(100);
  assert.ok((await pct()) < zoomBefore, "whiteboard wheel zooms out");
  // A small, trackpad-sized wheel delta also zooms (never pans).
  const zoomMid = await pct();
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -6);
  await page.waitForTimeout(100);
  assert.ok((await pct()) > zoomMid, "small wheel deltas zoom in");
  assert.equal(await l(".wb .dotgrid").count(), 1, "whiteboard has a dot grid");

  // Diagram: connect two tasks by dragging the handle, then open a task from its node.
  // Every panel is always a tab: no "+" to add one, no way to close one.
  assert.equal(await l(".slotadd").count(), 0);
  await left.locator('button[data-tab="diagram"]').click();
  const dg = l(".slot").filter({ has: l('button[data-drop="diagram"]') });
  assert.deepEqual(await left.locator(".slottabs button").evaluateAll((bs) => bs.map((b) => b.dataset.tab)), ["sketch", "diagram"]);
  await left.locator('button[data-tab="sketch"]').click({ button: "right" });
  assert.equal(await page.getByRole("menuitem", { name: /Close/ }).count(), 0);
  await page.keyboard.press("Escape");
  assert.equal(await l(".addmenu").count(), 0);
  const alpha = dg.locator("[data-node]", { hasText: "Alpha" });
  const beta = dg.locator("[data-node]", { hasText: "Beta" });
  await alpha.waitFor();
  const h = await alpha.locator('.nodehandle[data-side="right"]').boundingBox();
  const t = await beta.boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 });
  await page.mouse.up();
  await dg.getByRole("button", { name: "Select link: Alpha blocks Beta" }).waitFor();
  // Free canvas: dragging a node anywhere persists its position; the edge follows.
  const graph = dg.locator(".graphscroll");
  const k0 = Number(await dg.locator(".diagram .canvas").getAttribute("data-k"));
  const bb = await beta.boundingBox();
  await page.mouse.move(bb.x + 20, bb.y + bb.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + 20 + 60, bb.y + bb.height / 2 + 90, { steps: 6 });
  await page.mouse.up();
  const moved = await beta.boundingBox();
  // Light grid snap may pull it a few pixels onto the dots.
  assert.ok(Math.abs(moved.x - bb.x - 60) < 8 && Math.abs(moved.y - bb.y - 90) < 8, "node follows the pointer");
  assert.equal(await dg.locator(".dotgrid").count(), 1, "diagram has a dot grid");
  // Wheel zooms toward the pointer instead of scrolling.
  const gb = await graph.boundingBox();
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  const kBefore = Number(await dg.locator(".diagram .canvas").getAttribute("data-k"));
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(100);
  const kAfter = Number(await dg.locator(".diagram .canvas").getAttribute("data-k"));
  assert.ok(kAfter > kBefore, `diagram wheel zooms in (${kBefore} -> ${kAfter})`);
  // Double-click on empty canvas adds a task right there.
  const nodes = await dg.locator("[data-node]").count();
  const free = await page.evaluate(([x, y, w, h]) => {
    for (let j = h - 30; j > 40; j -= 24) for (let i = x + 30; i < x + w - 30; i += 24) {
      const el = document.elementFromPoint(i, y + j);
      if (el?.classList.contains("graphscroll")) return [i, y + j];
    }
  }, [gb.x, gb.y, gb.width, gb.height]);
  await page.mouse.dblclick(free[0], free[1]);
  await dg.getByLabel("Task title").fill("Free node");
  await page.keyboard.press("Enter");
  await dg.locator("[data-node]", { hasText: "Free node" }).waitFor();
  assert.equal(await dg.locator("[data-node]").count(), nodes + 1);
  // Box-select from empty canvas picks up the node; Delete takes it off the diagram but keeps the task.
  const freeNode = dg.locator("[data-node]", { hasText: "Free node" });
  const fb = await freeNode.boundingBox();
  const start = await page.evaluate(([x, y, w, h]) => {
    for (let j = h - 12; j > 40; j -= 12) for (let i = x + 12; i < x + w - 12; i += 12) {
      const el = document.elementFromPoint(i, y + j);
      if (el?.classList.contains("graphscroll")) return [i, y + j];
    }
  }, [gb.x, gb.y, gb.width, gb.height]);
  await page.mouse.move(start[0], start[1]);
  await page.mouse.down();
  await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2, { steps: 6 });
  await dg.locator(".marquee").waitFor();
  await page.mouse.up();
  assert.match(await freeNode.getAttribute("class"), /\bsel\b/, "box-select selects the node");
  await page.keyboard.press("Delete");
  await freeNode.waitFor({ state: "detached" });
  assert.equal(await l('[data-task]:has(.tasktitle:text("Free node"))').count(), 1, "the task stays in the plan");
  await dg.getByTitle(/^Show \d+ removed task/).click();
  await freeNode.waitFor();
  // Selecting the link shows its remove control.
  await dg.getByRole("button", { name: "Select link: Alpha blocks Beta" }).click();
  await dg.getByRole("button", { name: "Remove link: Alpha blocks Beta" }).waitFor();
  await dg.getByTitle("Fit diagram").click();
  await dg.locator("[data-node]", { hasText: "Beta" }).locator(".nodetitle").click();
  await l('[data-task]:has(.tasktitle:text("Beta")) .details').waitFor();

  // Doc: [[ links a live task chip.
  await l('button[data-drop="doc"]').click();
  const notes = l('.docedit[aria-label="Project notes"]');
  const k = page.keyboard;
  await notes.click();
  await k.type("See [[Alp");
  await l('.docmenu[aria-label="Link a task"]').waitFor();
  await k.press("Enter");
  await notes.locator(".taskref .refname", { hasText: "Alpha" }).waitFor();
  // The chip is live: renaming the task elsewhere renames the chip.
  assert.equal(await notes.locator(".taskref .taskdot").getAttribute("data-status"), "0");
  // Clicking a chip opens its task in the plan.
  {
    const opened = page.evaluate(() => new Promise((r) => addEventListener("planner:opentask", (e) => r(e.detail.id), { once: true })));
    await notes.locator(".taskref").click();
    assert.ok(await opened);
  }
  // One Backspace removes the whole chip and undo brings it back as a chip.
  {
    const chip = await notes.locator(".taskref").boundingBox();
    await page.mouse.click(chip.x + chip.width + 2, chip.y + chip.height / 2);
    await k.press("End");
    await k.press("Backspace"); // the space after the chip
    await k.press("Backspace");
    assert.equal(await notes.locator(".taskref").count(), 0);
    assert.equal((await notes.innerText()).trim(), "See");
    await k.press("Control+z");
    await notes.locator(".taskref .refname", { hasText: "Alpha" }).waitFor();
  }

  // Doc editing: slash menu, markdown shortcuts, selection bubble, undo, link paste.
  await k.press("Control+End");
  await k.press("Enter");
  await k.type("/head");
  await l('.docmenu[aria-label="Insert block"]').waitFor();
  await k.press("ArrowDown");
  await k.press("Enter");
  await k.type("Plan");
  assert.equal(await notes.locator("h2").innerText(), "Plan");
  await k.press("Enter");
  await k.type("[] first");
  assert.equal(await notes.locator("ul[data-type=taskList] li > div").innerText(), "first");
  await k.press("Enter");
  await k.type("second");
  assert.equal(await notes.locator("ul[data-type=taskList] li").count(), 2);
  await k.press("Enter");
  await k.press("Enter");
  await k.type("- bullet");
  await k.press("Enter");
  await k.press("Enter");
  await k.type("1. numbered");
  await k.press("Enter");
  await k.press("Enter");
  await k.type("> quoted");
  await k.press("Enter");
  await k.press("Enter");
  assert.equal(await notes.locator("ol li").innerText(), "numbered");
  assert.equal(await notes.locator("blockquote").innerText(), "quoted");
  await k.type("bold me");
  await k.press("Shift+Home");
  await l(".docbubble").waitFor();
  await title("Bold (Ctrl+B)").click();
  assert.equal(await notes.locator("strong").innerText(), "bold me");
  await k.press("Control+z");
  assert.equal(await notes.locator("strong").count(), 0);
  await k.press("Control+Shift+z");
  assert.equal(await notes.locator("strong").count(), 1);
  // Checking a box ticks it in place.
  await notes.locator("ul[data-type=taskList] input").first().check();
  assert.equal(await notes.locator('ul[data-type=taskList] li[data-checked="true"]').count(), 1);
  await k.press("Control+End");
  await k.press("Enter");
  await notes.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "https://example.com/x");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  assert.equal(await notes.locator('a[href="https://example.com/x"]').innerText(), "example.com");
  // Dragging a task from the plan into the doc drops a chip where it lands.
  {
    const grab = await l('[data-task] .tasktitle:text("Beta")').boundingBox();
    const dest = await notes.locator("h2").boundingBox();
    const [gx, gy, tx, ty] = [grab.x + 10, grab.y + grab.height / 2, dest.x + dest.width - 2, dest.y + dest.height / 2];
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(gx + ((tx - gx) * i) / 10, gy + ((ty - gy) * i) / 10);
    await page.mouse.up();
    await notes.locator("h2 .taskref", { hasText: "Beta" }).waitFor();
  }
  await page.evaluate(() => document.activeElement?.blur());

  // GitHub issues go into a part as tasks, once, with a chip. The GitHub API is mocked.
  await page.route("https://api.github.com/**", (route) => route.fulfill({
    json: [
      { number: 11, title: "Crash on start", state: "open", body: "", pull_request: undefined },
      { number: 12, title: "Slow load", state: "open", body: "" },
    ],
  }));
  await title("Project settings").click();
  await page.keyboard.press("Escape");
  await l(".bigsheet").waitFor({ state: "detached" });
  const repoBtn = l('button[data-drop="repo"]');
  assert.equal(await repoBtn.count(), 1, "GitHub is always a tab");
  if (await repoBtn.count()) {
    await repoBtn.click();
    await l('[aria-label="GitHub repository"]').fill("octo/demo");
    await page.getByRole("button", { name: "Connect" }).click();
    await title("Load open issues").click();
    const row = l('[data-issue="11"]');
    await row.waitFor();
    await row.hover();
    await row.getByTitle("Add #11 to a part").click();
    await l(".task .issuechip", { hasText: "#11" }).waitFor();
    assert.equal(await l('.task:has(.tasktitle:text("Crash on start"))').count(), 1);
    await row.getByTitle(/Show task/).waitFor();
    // Drag the second issue onto the Work part through the drag bus.
    const from = await l('[data-issue="12"]').boundingBox();
    const to = await l('[data-section="Work"]').boundingBox();
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 12, { steps: 10 });
    await page.mouse.up();
    await l(".task .issuechip").nth(1).waitFor();
    assert.equal(await l(".task .issuechip").count(), 2);
  } else console.log("repo panel not in the panel list; issue flow skipped");

  // Themes belong to the project and switch the root attribute; the rail icons stay readable on Paper.
  await title("Project settings").click();
  const dialog = page.getByRole("dialog", { name: "Project settings" });
  await dialog.getByRole("tab", { name: "Look" }).click();
  await dialog.getByRole("button", { name: "Liquid" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "liquid");
  // Liquid is the to-do list's clear glass on a neutral near-black, not blue.
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()), "#0b0b0d");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.glass), "on");
  await dialog.getByRole("button", { name: "Ember", exact: true }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.glass), "off");
  await dialog.getByRole("button", { name: "Paper" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "paper");
  await dialog.getByText("Customize", { exact: true }).click();
  // Glass and status presets drive CSS vars live; a preset replaces both status colours.
  const vars = () => page.evaluate(() => {
    const r = document.documentElement, cs = getComputedStyle(r);
    return { mix: r.style.getPropertyValue("--glass-mix"), blur: r.style.getPropertyValue("--glass-blur"),
      done: r.style.getPropertyValue("--done"), doing: r.style.getPropertyValue("--doing"), glass: r.dataset.glass,
      stored: JSON.parse(localStorage.getItem("planner-appearance") || "{}") };
  });
  const glass0 = await vars();
  assert.equal(glass0.glass, "off");
  await dialog.getByRole("slider", { name: "Glass" }).fill("100");
  const glassy = await vars();
  assert.equal(glassy.glass, "on");
  assert.notEqual(glassy.blur, glass0.blur);
  // The look is saved in the project, not on the device.
  await dialog.getByRole("button", { name: /Coral and amber/ }).click();
  const coral = await vars();
  assert.equal(coral.done, "#b4402c");
  assert.equal(coral.doing, "#8f5e00");
  await dialog.getByRole("button", { name: /Mint and violet/ }).click();
  const mint = await vars();
  assert.equal(mint.done, "#0f7a58");
  assert.notEqual(mint.doing, coral.doing);
  await dialog.getByRole("button", { name: "Liquid" }).click();
  await dialog.getByRole("button", { name: /Mint and violet/ }).click();
  assert.equal((await vars()).done, "#7be0c0");
  await dialog.getByRole("button", { name: "Black", exact: true }).click();
  await dialog.getByRole("button", { name: /^Theme$/ }).click();
  await dialog.getByRole("button", { name: "Paper" }).click();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  const contrast = await page.evaluate(() => {
    const ch = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (s) => { const m = s.match(/[\d.]+/g).map(Number).slice(0, 3).map((n) => (s.startsWith("color(") ? n * 255 : n)); return 0.2126 * ch(m[0]) + 0.7152 * ch(m[1]) + 0.0722 * ch(m[2]); };
    const icon = document.querySelector(".rail nav button .lucide");
    const color = getComputedStyle(document.querySelector(".rail")).backgroundColor;
    const a = lum(getComputedStyle(icon).color), c = lum(color);
    return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
  });
  assert.ok(contrast >= 3, "rail icon contrast " + contrast);

  // Project backdrop applies to the canvas only.
  await title("Project settings").click();
  await page.getByRole("tab", { name: "Look" }).click();
  await page.getByRole("button", { name: "Dots", exact: true }).click();
  assert.equal(await l(".stage").getAttribute("data-backdrop"), "dots");
  await page.getByRole("button", { name: "None", exact: true }).click();
  assert.equal(await l(".stage").getAttribute("data-backdrop"), null);
  await page.keyboard.press("Escape");
  await l(".bigsheet").waitFor({ state: "detached" });
  // Old settings migrate: T3 is now Black, old option names map to the new ones.
  // Your own look still applies outside projects, on Home.
  await page.evaluate(() => localStorage.setItem("planner-appearance", JSON.stringify({ theme: "t3", size: "S", density: "comfortable", font: "serif" })));
  await page.reload();
  await title("Home").click();
  await l(".projecthome").waitFor();
  await page.waitForFunction(() => document.documentElement.dataset.theme);
  assert.deepEqual(await page.evaluate(() => { const d = document.documentElement.dataset; return [d.theme, d.size, d.density, d.font]; }),
    ["black", "s", "normal", "instrument"]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("features passed");
}

async function columns() {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  // Reduced motion: tabs move instantly, so measured boxes are final (and that path stays tested).
  await page.emulateMedia({ reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (x) => page.locator(x),
    title = (x) => page.getByTitle(x, { exact: true });
  await page.goto(base);
  await l("[name=project]").fill("Columns");
  await l("[name=project]").press("Enter");
  await page.getByText("What are the parts?").waitFor();
  const slots = () => l(".slot").count();
  const group = (g) => l(`.slot[data-group="${g}"]`);
  const tabsOf = (g) => group(g).locator(".slottabs button").evaluateAll((bs) => bs.map((b) => b.dataset.tab));
  assert.equal(await slots(), 3);
  assert.deepEqual(await tabsOf("top"), ["parts", "status"]);
  assert.deepEqual(await tabsOf("left"), ["sketch", "diagram"]);
  assert.deepEqual(await tabsOf("right"), ["doc", "files", "repo"]);
  // Every card shares one surface, and panel chrome never hides until hover.
  const looks = await page.evaluate(() => [...document.querySelectorAll(".card")].map((c) => {
    const s = getComputedStyle(c);
    return [s.backgroundColor, s.borderTopColor, s.borderRadius, s.boxShadow].join(" ");
  }));
  assert.equal(new Set(looks).size, 1, looks.join("\n"));
  await page.mouse.move(2, 2);
  const hiddenChrome = await page.evaluate(() =>
    [...document.querySelectorAll(".slotgrip, .slotadd, .slottabs button")].filter((el) => getComputedStyle(el).opacity !== "1" || getComputedStyle(el).display === "none").length);
  assert.equal(hiddenChrome, 0);

  // Files is already a tab in the right group (Links is retired).
  await group("right").locator('[data-tab="files"]').click();
  assert.equal(await l('[data-tab="links"]').count(), 0);
  const files = l(".files");
  await files.locator("input[type=file]").setInputFiles([{ name: "dot.png", mimeType: "image/png", buffer: png }]);
  await l(".fitem[data-kind=file]").waitFor();

  // Dragging a file inside Files never copies it.
  await l(".fitem[data-kind=file]").dragTo(l('.panelbody[data-drop="files"]'));
  await page.waitForTimeout(400);
  assert.equal(await l(".fitem[data-kind=file]").count(), 1);
  // ...but it does land on the whiteboard.
  const boardItems = () => l('[aria-label="Sketch area"] [data-item]').count();
  const had = await boardItems();
  await l(".fitem[data-kind=file]").dragTo(l('.panelbody[data-drop="sketch"]'));
  await page.waitForFunction((n) => document.querySelectorAll('[aria-label="Sketch area"] [data-item]').length > n, had);
  await title("Undo").click();
  assert.equal(await boardItems(), had);
  await title("Redo").click();
  assert.equal(await boardItems(), had + 1);
  assert.equal(await l(".fitem[data-kind=file]").count(), 1);

  // Pasting a link adds a link row; rename, remove, undo.
  await files.hover();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "https://example.com/docs");
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, cancelable: true }));
  });
  const link = l(".fitem[data-kind=link]");
  await link.waitFor();
  assert.equal(await link.locator("a").getAttribute("target"), "_blank");
  await link.locator(".fnamelabel").dblclick();
  await link.locator(".fname").fill("Docs");
  await page.keyboard.press("Enter");
  await l('.fitem[data-kind=link] .fnamelabel:text("Docs")').waitFor();
  await link.hover();
  await link.getByTitle("Remove Docs").click();
  await l(".undobar").waitFor();
  assert.equal(await link.count(), 0);
  await title("Undo remove").click();
  await link.waitFor();
  await l(".fitem[data-kind=file]").hover();
  await l(".fitem[data-kind=file]").getByRole("button", { name: /^Remove dot/ }).click();
  await l(".fitem[data-kind=file]").waitFor({ state: "detached" });
  await title("Undo remove").click();
  await l(".fitem[data-kind=file]").waitFor();

  // Drag a tab across groups, then reorder it inside its new group.
  async function dragTab(from, to, side = "after") {
    const a = await from.boundingBox();
    const t = await to.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, { steps: 3 });
    await page.mouse.move(side === "after" ? t.x + t.width - 3 : t.x + 3, t.y + t.height / 2, { steps: 10 });
    await l(".tabcaret").waitFor();
    await page.mouse.up();
  }
  const tab = (id) => l(`.slottabs button[data-tab="${id}"]`);
  await dragTab(tab("files"), tab("sketch"), "after");
  assert.deepEqual(await tabsOf("right"), ["doc", "repo"]);
  assert.deepEqual(await tabsOf("left"), ["sketch", "files", "diagram"]);
  assert.equal(await tab("files").getAttribute("aria-pressed"), "true");
  await dragTab(tab("files"), tab("sketch"), "before");
  assert.deepEqual(await tabsOf("left"), ["files", "sketch", "diagram"]);
  // Escape cancels a tab drag: the ghost, caret and drag cursor all go.
  {
    const a = await tab("doc").boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x - 200, a.y + 4, { steps: 6 });
    await l(".tabghost").waitFor();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => [".tabghost", ".tabcaret", ".dropstrip", ".dragged"].map((x) => document.querySelectorAll(x).length)), [0, 0, 0, 0]);
    assert.equal(await page.evaluate(() => document.body.classList.contains("tabdragging")), false);
    assert.deepEqual(await tabsOf("right"), ["doc", "repo"]);
  }
  // A bottom group can empty out: the other spans the row, and while a tab is
  // dragged a strip at that edge brings the group back.
  await dragTab(tab("doc"), tab("sketch"), "after");
  await dragTab(tab("repo"), tab("doc"), "after");
  assert.deepEqual(await tabsOf("left"), ["files", "sketch", "doc", "repo", "diagram"]);
  assert.equal(await l(".dockcol").count(), 1);
  assert.equal(await l(".dropstrip").count(), 0);
  const dd = await tab("doc").boundingBox();
  const row = await l(".dock").boundingBox();
  await page.mouse.move(dd.x + dd.width / 2, dd.y + dd.height / 2);
  await page.mouse.down();
  await page.mouse.move(row.x + row.width - 40, row.y + row.height / 2, { steps: 10 });
  await l(".dropstrip[data-target]").waitFor();
  await page.mouse.up();
  assert.deepEqual(await tabsOf("right"), ["doc"]);
  assert.deepEqual(await tabsOf("left"), ["files", "sketch", "repo", "diagram"]);
  // The top group keeps its last tab.

  // Parts and Status are tabs too: Status moves down beside the whiteboard and both views show.
  await dragTab(tab("status"), tab("sketch"), "after");
  assert.deepEqual(await tabsOf("top"), ["parts"]);
  assert.deepEqual(await tabsOf("left"), ["files", "sketch", "status", "repo", "diagram"]);
  await group("top").locator(".sections:not(.bystatus)").waitFor();
  await group("left").locator(".sections.bystatus").waitFor();
  // Type-anywhere opens one add box, in Parts.
  await l('[aria-label="New part"]').fill("Build");
  await l('[aria-label="New part"]').press("Enter");
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.type("x");
  assert.equal(await l(".addtask").count(), 1);
  assert.equal(await group("top").locator(".addtask").count(), 1);
  await page.keyboard.press("Escape");
  // Other panels can join the top group, and the grip moves the shown tab.
  await dragTab(tab("files"), tab("parts"), "after");
  assert.deepEqual(await tabsOf("top"), ["parts", "files"]);
  const grip = await group("top").locator(".slotgrip").boundingBox();
  const dc = await tab("doc").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(dc.x + 3, dc.y + dc.height / 2, { steps: 10 });
  await page.mouse.up();
  assert.deepEqual(await tabsOf("top"), ["parts"]);
  assert.deepEqual(await tabsOf("right"), ["files", "doc"]);
  // The tab menu moves a panel too.
  await tab("status").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to top" }).click();
  assert.deepEqual(await tabsOf("top"), ["parts", "status"]);
  await page.reload();
  await tab("parts").waitFor();
  assert.deepEqual(await tabsOf("top"), ["parts", "status"]);
  assert.deepEqual(await tabsOf("left"), ["sketch", "repo", "diagram"]);
  assert.deepEqual(await tabsOf("right"), ["files", "doc"]);
  assert.deepEqual(errors, []);
  await page.close();

  // A phone gets one tabbed area.
  const phone = await b.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true });
  await phone.addInitScript(() => localStorage.setItem("planner-layout", "{}"));
  await phone.goto(base);
  await phone.getByText("What are you making?").waitFor();
  await phone.locator("[name=project]").fill("Pocket");
  await phone.locator("[name=project]").press("Enter");
  await phone.getByText("What are the parts?").waitFor();
  assert.equal(await phone.locator(".slot").count(), 2);
  assert.equal(await phone.locator('.slot[data-group="top"] .slottabs button').count(), 2);
  assert.equal(await phone.locator(".dock .slottabs button").count(), 5);
  assert.equal(await phone.locator(".slotpop").count(), 0, "no pop-out on a phone");
  assert.equal(await phone.locator(".slotgrip").count(), 0);
  // One column: the plan card spans the width and sits above the panels.
  const [top, dock] = await phone.evaluate(() => [".card.plan", ".dock .card"].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(top.width > 340 && Math.abs(top.width - dock.width) < 2 && dock.top > top.bottom);
  await phone.close();
  console.log("columns passed");
}

// Pop-out windows, and nothing stale left on screen after a menu, prompt or drag ends.
async function popouts() {
  const page = await b.newPage({ viewport: { width: 1280, height: 840 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (x) => page.locator(x);
  // In-app fallback first: hide Document Picture-in-Picture like Firefox and Safari.
  await page.addInitScript(() => { if (!sessionStorage.pip) delete window.documentPictureInPicture; });
  await page.goto(base);
  await l("[name=project]").fill("Windows");
  await l("[name=project]").press("Enter");
  await page.getByText("What are the parts?").waitFor();
  const right = l('.slot[data-group="right"]');
  // The pop-out control keeps its spot: revealing it never moves the tabs.
  const tabsBefore = await right.locator(".slottabs").boundingBox();
  await right.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.slot[data-group="right"] .slotpop')).opacity === "1");
  assert.deepEqual(await right.locator(".slottabs").boundingBox(), tabsBefore);
  await right.locator(".slotpop").click();
  const win = l('.popfloat[data-panel="doc"]');
  await win.waitFor();
  assert.equal(await right.getAttribute("data-panel"), "files", "the group shows its next tab");
  assert.equal(await right.locator('[data-tab="doc"]').getAttribute("data-popped"), "true");
  // Drag it by its header; it stays a live panel.
  const head = await win.locator(".pophead").boundingBox();
  await page.mouse.move(head.x + 60, head.y + head.height / 2);
  await page.mouse.down();
  await page.mouse.move(head.x - 140, head.y - 120, { steps: 6 });
  await page.mouse.up();
  const moved = await win.boundingBox();
  assert.ok(Math.abs(moved.x - (head.x - 200)) < 30 && moved.y < head.y - 80, "window moved");
  await win.locator(".docedit").click();
  await page.keyboard.type("Typed in a window");
  await page.getByTitle("Put Doc back").click();
  await win.waitFor({ state: "detached" });
  await right.locator('[data-tab="doc"]').click();
  assert.equal((await right.locator(".docedit").innerText()).trim(), "Typed in a window");
  assert.equal(await l("[data-popped]").count(), 0);

  // Tab menu: Escape, an outside press and choosing an item all close it.
  for (const how of ["Escape", "outside"]) {
    await right.locator('[data-tab="files"]').click({ button: "right" });
    await l(".addmenu").waitFor();
    if (how === "Escape") await page.keyboard.press("Escape");
    else await page.mouse.click(640, 120);
    assert.equal(await l(".addmenu").count(), 0, how);
  }
  // Whiteboard toolbar menus close when you click elsewhere.
  const board = l('.slot[data-group="left"]');
  await board.getByTitle("Shapes", { exact: true }).click();
  await board.locator(".wb-pop").waitFor();
  await page.mouse.click(640, 120);
  assert.equal(await board.locator(".wb-pop").count(), 0);
  // Delete prompts: Escape cancels; Delete removes the page and the prompt.
  await board.getByTitle("New whiteboard page").click();
  await board.getByTitle("Delete whiteboard page").click();
  await board.getByText("Delete page?").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await board.getByText("Delete page?").count(), 0);
  await board.getByTitle("Delete whiteboard page").click();
  await board.getByRole("button", { name: "Delete", exact: true }).click();
  assert.equal(await board.getByText("Delete page?").count(), 0, "prompt gone after delete");
  // Nothing invisible sits on top of the controls.
  const covered = await page.evaluate(() => [...document.querySelectorAll(".slottabs button, .slotgrip, .pagebar button, .wb-dock button")]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height && r.top >= 0 && r.bottom <= innerHeight; })
    .filter((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !el.contains(hit); })
    .map((el) => el.outerHTML.slice(0, 80)));
  assert.deepEqual(covered, []);

  // Document Picture-in-Picture, where the browser has it.
  await page.evaluate(() => { sessionStorage.pip = "1"; });
  await page.reload();
  await page.getByText("What are the parts?").waitFor();
  if (await page.evaluate(() => "documentPictureInPicture" in window)) {
    await right.locator('[data-tab="doc"]').click({ button: "right" });
    const opened = page.context().waitForEvent("page");
    await page.getByRole("menuitem", { name: "Open in window" }).click();
    const pip = await opened;
    const pipDoc = pip.locator(".popwin .docedit");
    await pipDoc.waitFor();
    assert.equal(await pip.evaluate(() => document.documentElement.dataset.theme), await page.evaluate(() => document.documentElement.dataset.theme));
    assert.equal((await pipDoc.innerText()).trim(), "Typed in a window");
    // The editor works in the other document: typing, the / menu and the selection bubble render there.
    await pipDoc.click();
    await pip.keyboard.press("Control+End");
    await pip.keyboard.press("Enter");
    await pip.keyboard.type("/h1");
    await pip.locator(".docmenu").waitFor();
    await pip.keyboard.press("Enter");
    await pip.keyboard.type("Window heading");
    await pip.keyboard.press("Shift+Home");
    await pip.locator(".docbubble").waitFor();
    assert.equal(await pip.locator(".docedit h1").innerText(), "Window heading");
    await page.evaluate(() => documentPictureInPicture.window.close());
    await page.waitForFunction(() => !document.querySelector("[data-popped]"));
    await right.locator('[data-tab="doc"]').click();
    await right.locator(".docedit h1", { hasText: "Window heading" }).waitFor();
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log("popouts passed");
}

try {
  // ONLY=popouts (or any suite name) runs one suite.
  const suites = { desktop: () => run(1280), phone: () => run(390), legacy, features, columns, popouts };
  await Promise.all(Object.entries(suites).filter(([k]) => !process.env.ONLY || k === process.env.ONLY).map(([, f]) => f()));
} finally {
  await b.close();
}
