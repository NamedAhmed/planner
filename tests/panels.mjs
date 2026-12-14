import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { day, shift } from "../src/plan.js";
const base = process.env.PLANNER_URL || "http://localhost:3017";
const browser = await chromium.launch({ channel: "chrome" });
async function run(width) {
  const mobile = width < 800;
  const page = await browser.newPage({
    viewport: { width, height: 840 },
    hasTouch: mobile,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const l = (s) => page.locator(s),
    title = (t) => page.getByTitle(t, { exact: true }),
    label = (t) => page.getByLabel(t, { exact: true }),
    txt = (t) => page.getByText(t, { exact: true });
  const click = (el) => (mobile ? el.tap() : el.click());
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const get = () =>
    page.evaluate(() =>
      JSON.parse(localStorage["planner-v1"]).find(
        (a) => a.id === localStorage.plannerProject,
      ),
    );
  const showPlan = async () => {
    if (mobile) await click(l(".plantab"));
  };
  const panel = async (name, side = "Left") => {
    await click(title("Customize panels"));
    await click(btn(side));
    await click(
      l(".choicegrid button").filter({ hasText: new RegExp("^" + name) }),
    );
    await title("Change " + name + " panel").waitFor();
  };
  page.setDefaultTimeout(6000);
  await page.goto(base + "/?layout=studio");
  await l(".projecttitle").waitFor();
  if (!mobile) {
    const board = await l(".sketch").boundingBox(),
      note = await l(".notes").boundingBox(),
      plan = await l(".workplan").boundingBox(),
      meter = await l(".planring").boundingBox();
    assert.ok(plan.height > 370 && plan.height < 480);
    assert.ok(
      meter.width > 80 &&
        meter.width < plan.width / 4 &&
        meter.height === meter.width,
    );
    assert.ok(
      board.y > plan.y + plan.height &&
        note.x > board.x + board.width &&
        Math.abs(note.y - board.y) < 1,
    );
    await title("Resize lower panels").press("ArrowLeft");
    assert.ok((await l(".sketch").boundingBox()).width < board.width);
  }
  await click(title("Filter by In progress"));
  assert.equal(await l(".workrow").count(), 2);
  await click(l(".clearfilter"));
  await click(l(".worktitle").nth(1));
  assert.equal(await l("input[type=date]").count(), 0);
  await click(btn("Steps"));
  await label("Add step").fill("Fix collision");
  await label("Add step").press("Enter");
  await label("Check Fix collision").check();
  await click(btn("Schedule"));
  await click(btn("Tomorrow"));
  await click(btn("Save"));
  await l(".studiosheet").waitFor({ state: "hidden" });
  const plan = await get(),
    task = plan.tasks[1];
  assert.equal(task.steps[0].done, true);
  assert.equal(task.end, shift(day(), 1));
  await click(title("Steps for Build the platform scene"));
  await click(l(".nestedsteps input"));
  assert.equal((await get()).tasks[1].steps[0].done, false);
  await click(title("Undo plan change"));
  assert.equal((await get()).tasks[1].steps[0].done, true);
  await panel("Calendar");
  await click(title("Add task to day"));
  await label("Task title").fill("Design placard");
  await click(btn("Save"));
  await txt("Design placard").first().waitFor({ state: "attached" });
  assert.equal((await get()).tasks.at(-1).start, day());
  if (!mobile) {
    const sel = l(".worktitle").filter({ hasText: "Design placard" });
    await sel.dragTo(l('.caldate[title^="' + shift(day(), 1) + '"]'));
    assert.equal((await get()).tasks.at(-1).end, shift(day(), 1));
  }
  await panel("Roadmap");
  await label("Roadmap range").selectOption("7");
  await click(title("Start Collect player feedback on " + day()));
  assert.equal(
    (await get()).tasks.find((t) => t.title === "Collect player feedback")
      .start,
    day(),
  );
  if (!mobile) {
    const h = title("Resize Collect player feedback");
    await h.press("ArrowRight");
    assert.equal(
      (await get()).tasks.find((t) => t.title === "Collect player feedback")
        .end,
      shift(day(), 1),
    );
  }
  await click(title("Customize panels"));
  await click(btn("Layouts"));
  await label("Layout name").fill("My timeline");
  await click(btn("Save current"));
  await click(l(".preset").filter({ hasText: "Sketch" }));
  await showPlan();
  await click(title("Customize panels"));
  await click(btn("Layouts"));
  await click(l(".preset").filter({ hasText: "My timeline" }));
  await title("Change Roadmap panel").waitFor({ state: "attached" });
  await panel("Dependencies");
  await label("Trace a task").selectOption(task.id);
  assert.equal(await l(".tracenode").count(), 3);
  await click(l(".tracenode").first());
  await click(title("Close"));
  await panel("Team");
  await click(title("Manage people"));
  await label("Name").fill("Sam");
  await click(title("Add person"));
  await click(title("Close"));
  await title("Create task in Sam").waitFor();
  if (!mobile) {
    await l(".worktitle")
      .filter({ hasText: "Build the platform scene" })
      .dragTo(l('.workgroup[aria-label="Sam"]'));
    assert.equal((await get()).tasks[1].who, "Sam");
  }
  await panel("Documents");
  await click(title("New page"));
  await label("Document name").fill("Lighting brief");
  await click(title("Save page"));
  await l(".tiptap").fill("Amber lights on platform two");
  await page.waitForFunction(() =>
    localStorage["planner-v1"].includes("Amber lights on platform two"),
  );
  await panel("Files", "Right");
  await label("Add files").setInputFiles([
    {
      name: "brief.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("This is a file"),
    },
  ]);
  await click(txt("brief.txt"));
  await txt("This is a file").waitFor();
  await page.reload();
  if (mobile) await click(title("Files"));
  await click(txt("brief.txt"));
  await txt("This is a file").waitFor();
  await panel("Links");
  await click(btn("Add link"));
  await label("Link label").fill("Storyboard");
  await label("Link address").fill("https://example.com/board");
  await click(btn("Save"));
  assert.equal(
    await l("a.resourceurl").getAttribute("href"),
    "https://example.com/board",
  );
  await panel("GitHub");
  await label("GitHub repository").fill("org/test");
  await click(btn("Save repository"));
  await page.route("https://api.github.com/repos/org/test/issues**", (route) =>
    route.fulfill({
      json: [
        { number: 6, title: "Test change", pull_request: {} },
        { number: 7, title: "Fix sync", body: "Tasks disappear" },
      ],
    }),
  );
  await click(title("Load issues from GitHub"));
  await click(title("Import issue 7"));
  assert.equal(await label("Task title").inputValue(), "Fix sync");
  await click(btn("Save"));
  await title("Open imported task").waitFor();
  assert.equal(await title("Import issue 6").count(), 0);
  await showPlan();
  await click(title(mobile ? "Settings" : "Project settings"));
  await click(btn("Display"));
  await label("Compact tasks").check();
  await label("Show owners").uncheck();
  await click(title("Close"));
  await page.reload();
  await l(".studio.compact.noowners").waitFor();
  await click(title("Switch project"));
  await click(title("Pin Physics presentation"));
  await click(title("Close"));
  await click(title(mobile ? "Settings" : "Project settings"));
  await click(btn("Data"));
  const downloading = page.waitForEvent("download");
  await click(btn("Export project file"));
  const file = await downloading;
  await click(btn("Import a project"));
  await label("Project file").setInputFiles(await file.path());
  await l(".studiosheet").waitFor({ state: "hidden" });
  assert.notEqual((await get()).id, plan.id);
  assert.equal((await get()).pages[0].name, "Lighting brief");
  await click(title(mobile ? "Settings" : "Project settings"));
  await click(btn("Data"));
  await click(btn("Archive project"));
  await click(btn("Archive"));
  await click(title("Switch project"));
  await click(btn("Archived"));
  await click(title("Restore Night Shift"));
  await click(title("Close"));
  assert.deepEqual(errors, []);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(width, "panel and project workflows passed");
  await page.close();
}
try {
  await Promise.all([run(1360), run(390)]);
} finally {
  await browser.close();
}
