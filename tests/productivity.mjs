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
  const l = (s) => page.locator(s),
    title = (s) => page.getByTitle(s, { exact: true }),
    text = (s) => page.getByText(s, { exact: true });
  const click = (el) => (width < 800 ? el.tap() : el.click());
  await page.goto(base + "/?layout=studio");
  await l(".projecttitle").waitFor();
  await click(title("Add task to World"));
  const input = l(".addinline textarea").first();
  await input.fill("- Test shadows @Maya\n- [x] Add lights");
  await input.press("Enter");
  await title("Reopen Add lights").waitFor();
  await click(title("Undo plan change"));
  assert.equal(await title("Reopen Add lights").count(), 0);
  await click(title("Redo plan change"));
  await click(text("Select"));
  await click(title("Select Test shadows"));
  await click(title("Select Add lights"));
  await click(title("Move to section"));
  await page.getByLabel("Move selected to").selectOption("Story");
  const story = l(".part").filter({ has: text("Story") });
  assert.equal(await story.locator(".workrow").count(), 5);
  if (width < 800) await click(title("Notes"));
  const note = page.getByLabel("Project notes");
  await note.fill("Sync music\nFix ending");
  await note.selectText();
  await page.getByLabel("Add selected lines as tasks").selectOption("Story");
  if (width < 800) await click(l(".plantab"));
  assert.equal(await story.locator(".workrow").count(), 7);
  await click(title("Undo plan change"));
  assert.equal(await note.inputValue(), "Sync music\nFix ending");
  assert.equal(await story.locator(".workrow").count(), 5);
  await click(title("Customize panels"));
  await click(l(".choicegrid button").filter({ hasText: /^Board/ }));
  await click(title("Finish Build the platform scene"));
  if (width < 800) await click(l(".plantab"));
  await title("Reopen Build the platform scene").waitFor();
  await click(story.locator(".partname"));
  await page.reload();
  await story.waitFor();
  assert.equal(await story.locator(".workrow").count(), 0);
  await click(story.locator(".partname"));
  assert.equal(await story.locator(".workrow").count(), 5);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(width, "productivity passed");
}
try {
  await Promise.all([run(1360), run(390)]);
} finally {
  await b.close();
}
