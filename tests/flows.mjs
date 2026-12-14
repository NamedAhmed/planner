import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { day, shift } from "../src/plan.js";
const base = process.env.PLANNER_URL || "http://localhost:3017";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
async function check(width) {
  const context = await browser.newContext({
    viewport: { width, height: 840 },
    hasTouch: width < 500,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4800);
  page.on("pageerror", (error) => errors.push(error.message));
  const l = (s) => page.locator(s);
  const title = (t) => page.getByTitle(t, { exact: true });
  const text = (t) => page.getByText(t, { exact: true });
  const click = async (loc) => (width < 500 ? loc.tap() : loc.click());
  const projects = () =>
    page.evaluate(() => JSON.parse(localStorage["planner-v1"]));
  const tasks = async () => (await projects())[0].tasks;
  const get = async (name) => (await tasks()).find((t) => t.title === name);
  const goto = async (mode) => {
    await page.goto(base + "/?layout=" + mode);
    await l("main").waitFor();
    assert.equal(
      await l("nav [aria-current=true]")
        .innerText()
        .then((s) => s.toLowerCase()),
      mode,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  };
  for (const mode of ["outline", "map", "timeline"]) {
    await goto(mode);
    await click(title("Search tasks"));
    await l("[name=search]").fill("platform");
    await click(text("Filter tasks"));
    await l(".filter").waitFor();
    await click(l(".filter button"));
    await click(title("Share"));
    await click(text("Copy project link"));
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(link.startsWith(base + "/?layout=" + mode + "#copy="));
    const copy = await browser.newPage();
    await copy.goto(link);
    await copy.locator("main").waitFor({ timeout: 5000 });
    assert.equal(await copy.locator("h1").innerText(), "Night Shift");
    await copy.close();
    await click(title("Project tools"));
    await click(text("Paste tasks"));
    await l("[name=batch]").fill(
      "- Check " + mode + " @Maya #Review\n- [x] Notes " + mode,
    );
    await click(text("Save"));
    assert.equal((await get("Check " + mode)).who, "Maya");
    assert.equal((await get("Notes " + mode)).status, 2);
    console.log(width, mode, "direct entry, search, snapshot and paste passed");
  }
  await goto("outline");
  const brief = l(".writing textarea");
  await brief.fill(
    "Draft dialogue @Ahmed #Story\nTest train sounds @Leo #Audio",
  );
  await brief.selectText();
  await click(text("Turn into tasks"));
  await page.waitForFunction(() =>
    localStorage["planner-v1"].includes('"title":"Draft dialogue"'),
  );
  assert.equal((await get("Test train sounds")).tag, "Audio");
  await l(".capture textarea").fill("Check camera @Maya #Art");
  await l(".capture textarea").press("Enter");
  await click(title("Complete Check camera"));
  await click(title("Reopen Check camera"));
  await l(".select select").selectOption("who");
  await click(l(".title").filter({ hasText: "Check camera" }));
  await l('[placeholder="Task title"]').fill("Check angles");
  await l('[aria-label="Assigned to"]').selectOption("Leo");
  await click(text("Save"));
  await page.reload();
  await l("main").waitFor();
  assert.equal((await get("Check angles")).who, "Leo");
  await click(l("nav").getByRole("button", { name: "Map", exact: true }));
  await click(title("Search tasks"));
  await l("[name=search]").fill("platform");
  await click(text("Filter tasks"));
  await click(l(".node").first());
  await click(title("Close"));
  await click(l(".filter button"));
  await goto("map");
  await click(title("Fit map"));
  const connect = title("Connect from Build the platform scene");
  await click(connect);
  await l(".mapfoot>button").waitFor();
  await click(
    l('.node[aria-label="Choose a colour palette"] > div:last-child'),
  );
  await l(".toast").filter({ hasText: "loop" }).waitFor();
  await click(l(".mapfoot>button"));
  await click(connect);
  await click(
    l('.node[aria-label="Design the ticket puzzle"] > div:last-child'),
  );
  assert.equal(
    (await get("Design the ticket puzzle")).after,
    (await get("Build the platform scene")).id,
  );
  await click(title("Zoom in"));
  await click(title("Zoom out"));
  await click(title("Fit map"));
  const n = l('.node[aria-label="Build the platform scene"]');
  const bb = await n.boundingBox();
  const before = await get("Build the platform scene");
  await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(
    bb.x + bb.width * 0.5 + 25,
    bb.y + bb.height * 0.6 + 20,
    { steps: 6 },
  );
  await page.mouse.up();
  const pos = width < 500 ? "mobilePos" : "pos";
  assert.notDeepEqual(
    (await get("Build the platform scene"))[pos],
    before[pos],
  );
  await click(title("Arrange dependencies"));
  await click(l("nav").getByRole("button", { name: "Timeline", exact: true }));
  await click(title("Schedule Collect player feedback"));
  await click(title(shift(day(), 4)));
  assert.equal((await get("Collect player feedback")).start, shift(day(), 4));
  const bar = l(".duration").filter({ hasText: "Maya" }).nth(1);
  const box = await bar.boundingBox(),
    unit = (await l(".dates .week").boundingBox()).width / 7;
  await page.mouse.move(box.x + 8, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 8 + unit, box.y + 10, { steps: 6 });
  await page.mouse.up();
  const moved = await get("Build the platform scene");
  assert.equal(moved.start, shift(day(), 1));
  assert.equal(moved.end, shift(day(), 3));
  await click(title("Next week"));
  await click(title("Previous week"));
  await click(l(".range .primary"));
  await l('[placeholder="Task title"]').fill("Final review");
  await click(text("Save"));
  await click(l("nav").getByRole("button", { name: "Outline", exact: true }));
  assert.ok(await get("Final review"));
  await click(title("Projects"));
  await click(text("New project"));
  await l("[name=name]").fill("Empty project");
  await click(text("Create project"));
  for (const name of ["Outline", "Map", "Timeline"]) {
    await click(l("nav").getByRole("button", { name: name, exact: true }));
    assert.equal(await l("h1").innerText(), "Empty project");
  }
  await context.close();
  console.log(
    width,
    "edits, conversion, dates, drag, dependencies, empty projects passed",
  );
}
try {
  await Promise.all([check(1360), check(390)]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
