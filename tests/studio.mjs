import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3017";
const b = await chromium.launch({ channel: "chrome" });
async function run(width) {
  const page = await b.newPage({
    viewport: { width, height: 840 },
    hasTouch: width < 800,
  });
  page.setDefaultTimeout(4800);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let requests = 0;
  await page.route("https://e.widgetbot.io/**", (route) => {
    requests++;
    route.fulfill({ body: "Test channel" });
  });
  const l = (s) => page.locator(s),
    title = (s) => page.getByTitle(s, { exact: true }),
    text = (s) => page.getByText(s, { exact: true });
  const click = (el) => (width < 800 ? el.tap() : el.click());
  await page.goto(base + "/?layout=studio");
  await l(".projecttitle").waitFor();
  assert.equal(await l(".projecttitle strong").textContent(), "33%");
  await click(title("Complete Build the platform scene"));
  assert.equal(await l(".projecttitle strong").textContent(), "44%");
  assert.equal(await l(".partprogress span").first().textContent(), "67%");
  await click(title("Reopen Build the platform scene"));
  await click(text("Hide done"));
  assert.equal(await l(".workrow").count(), 6);
  assert.equal(await l(".projecttitle strong").textContent(), "33%");
  await click(text("Show done"));
  await click(title("Collapse all"));
  assert.equal(await l(".workrow").count(), 0);
  await click(title("Expand all"));
  await click(text("Add section"));
  await l("[name=section]").fill("Testing");
  await l("[name=section]").press("Enter");
  await l("[name=title]").last().fill("Check audio");
  await l("[name=title]").last().press("Enter");
  await click(title("Complete Check audio"));
  assert.equal(await l(".projecttitle strong").textContent(), "40%");
  await click(title("Options for Testing"));
  await click(text("Rename"));
  await l("[name=rename]").fill("QA");
  await l("[name=rename]").press("Enter");
  await text("QA").waitFor();
  if (width < 800) await click(title("Whiteboard"));
  else {
    const split = title("Resize project and panels");
    const before = await l(".workplan").boundingBox();
    await split.press("ArrowLeft");
    assert.ok((await l(".workplan").boundingBox()).width < before.width);
    await click(title("Expand Whiteboard"));
    await click(title("Restore Whiteboard"));
  }
  const area = l('[aria-label="Sketch area"]');
  const rect = await area.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    rect.x + rect.width / 2 + 44,
    rect.y + rect.height / 2 + 18,
    { steps: 5 },
  );
  await page.mouse.up();
  assert.equal(await area.locator("polyline").count(), 1);
  await click(title("Undo stroke"));
  await click(title("Redo stroke"));
  await l(".sketchpad input[type=file]").setInputFiles("public/dawn-ridge.jpg");
  await area.locator("image").waitFor();
  if (width < 800) await click(title("Notes"));
  await click(title("New note"));
  await l('[placeholder="Note title"]').fill("Decisions");
  await click(title("Create note"));
  await l('[aria-label="Project notes"]').fill("Try a night train");
  await page.reload();
  if (width < 800) await click(title("Notes"));
  assert.equal(
    await l('[aria-label="Project notes"]').inputValue(),
    "Try a night train",
  );
  assert.equal(await area.locator("polyline").count(), 1);
  await area.locator("image").waitFor({ state: "attached" });
  await click(title("Discord"));
  await l("[name=channel]").fill(
    "https://discord.com/channels/123456789012345678/213456789012345678",
  );
  await click(text("Save channel"));
  assert.equal(requests, 0);
  await click(text("Load channel"));
  await page.waitForSelector("iframe");
  await page.waitForLoadState("networkidle");
  assert.equal(requests, 1);
  if (width < 800) await click(title("Projects"));
  await click(
    title("New project")
      .filter({ visible: true })
      .or(l(".veil .primary"))
      .first(),
  );
  await l("[name=name]").fill("Prototype");
  await l("[name=name]").press("Enter");
  await click(text("App"));
  assert.equal(await l(".part").count(), 6);
  assert.equal(await l(".projecttitle strong").textContent(), "0%");
  assert.equal(await area.locator("polyline").count(), 0);
  assert.equal(await l('[aria-label="Project notes"]').inputValue(), "");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(width, "Studio passed");
}
try {
  await Promise.all([run(1360), run(390)]);
} finally {
  await b.close();
}
