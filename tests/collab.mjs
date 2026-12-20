// Two browsers share one project through Convex. Needs a dev server on port 3027 with
// VITE_CONVEX_URL set (npx vite --port 3027) and Chrome. PLANNER_URL overrides.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3027";
const b = await chromium.launch({ channel: "chrome" });
const mk = async (name) => {
  const ctx = await b.newContext({ viewport: { width: 1100, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
  if (name) await ctx.addInitScript((n) => localStorage.setItem("planner-guest-name", n), name);
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
};
const errors = [];
try {
  const A = await mk("Alice");
  await A.goto(base);
  await A.getByText("What are you making?").waitFor();
  await A.locator("[name=project]").fill("Collab test");
  await A.locator("[name=project]").press("Enter");
  await A.getByText("What are the parts?").waitFor();
  await A.locator('[aria-label="New part"]').fill("Work");
  await A.locator('[aria-label="New part"]').press("Enter");
  await A.evaluate(() => document.activeElement?.blur());
  await A.keyboard.type("Work: From Alice");
  await A.keyboard.press("Enter");
  await A.getByText("From Alice").waitFor();
  await A.locator(".addtask").press("Escape");
  // Join as soon as the link is copied, before waiting for the Live badge.
  const B = await mk();
  await B.goto(base);
  await B.getByText("What are you making?").waitFor();
  await A.getByTitle("Share", { exact: true }).click();
  const shareMenu = page => page.getByRole("dialog", { name: "Share project" });
  await shareMenu(A).getByRole("button", { name: "Copy" }).click();
  await shareMenu(A).getByText("Copied").waitFor();
  const url = await A.evaluate(() => navigator.clipboard.readText());
  assert.match(url, /\?p=[0-9a-f-]{36}$/);
  await B.goto(url);
  await B.getByLabel("Your name").fill("Bob");
  await B.getByRole("button", { name: "Open project" }).click();
  await B.getByText("From Alice").waitFor({ timeout: 8000 });
  await shareMenu(A).getByText("Live", { exact: true }).waitFor({ timeout: 8000 });
  await B.evaluate(() => document.activeElement?.blur());
  await B.keyboard.type("Work: From Bob");
  await B.keyboard.press("Enter");
  await B.getByText("From Bob").waitFor();
  await B.locator(".addtask").press("Escape");

  await A.getByText("From Bob").waitFor({ timeout: 3000 });
  await shareMenu(A).getByTitle("Bob", { exact: true }).waitFor({ timeout: 8000 });
  await A.keyboard.press("Escape");
  const task = page => page.locator("[data-task]").filter({ hasText: "From Alice" });
  await task(A).hover();
  await task(A).getByTitle("Assign task").click();
  await A.locator(".peoplelist").getByText("Bob", { exact: true }).click();
  await A.keyboard.press("Escape");
  await task(B).getByTitle("Assigned to Bob").waitFor({ timeout: 8000 });
  await A.getByTitle("Start From Bob", { exact: true }).click();
  await A.getByTitle("Complete From Bob", { exact: true }).click();
  await B.getByTitle("Reopen From Bob", { exact: true }).waitFor({ timeout: 3000 });

  await B.getByTitle("Share", { exact: true }).click();
  await shareMenu(B).getByTitle("Alice", { exact: true }).waitFor({ timeout: 8000 });
  await B.keyboard.press("Escape");
  const area = page => page.locator('[aria-label="Sketch area"]');
  const strokes = page => area(page).locator("[data-artwork] polyline");
  const draw = async (page, offset) => {
    await page.getByTitle("Draw", { exact: true }).click();
    const box = await area(page).boundingBox();
    const x = box.x + box.width / 2 + offset, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y + 30, { steps: 5 });
    await page.mouse.up();
  };
  const both = fn => Promise.all([A, B].map(fn));
  await Promise.all([draw(A, -70), draw(B, 40)]);
  await both(page => strokes(page).nth(1).waitFor());
  const ink = page => strokes(page).evaluateAll(nodes => nodes.map(el => el.getAttribute("points")).sort());
  const original = await ink(A);
  assert.deepEqual(await ink(B), original);
  await A.getByTitle("Undo", { exact: true }).click();
  await both(page => strokes(page).nth(1).waitFor({ state: "detached" }));
  await both(page => strokes(page).first().waitFor());
  await A.getByTitle("Redo", { exact: true }).click();
  await both(page => strokes(page).nth(1).waitFor());
  assert.deepEqual(await ink(B), original);
  await A.getByTitle("New whiteboard page").click();
  await B.locator('[data-drop="sketch"] button[title="Page 2"]').waitFor();
  assert.equal(await strokes(B).count(), 2, "Bob stays on page one");
  await A.locator('button[data-tab="diagram"]').click();
  await draw(B, -15);
  // A new mobile guest has no cached copy of the project.
  const C = await mk();
  await C.setViewportSize({ width: 390, height: 844 });
  await C.goto(url);
  await C.getByLabel("Your name").fill("Cam");
  await C.getByRole("button", { name: "Open project" }).click();
  await C.getByTitle("Open whiteboard").click();
  await strokes(C).nth(2).waitFor();
  assert.deepEqual(await ink(C), await ink(B));
  await C.getByTitle("Draw", { exact: true }).click();
  const box = await area(C).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await C.mouse.move(x, y);
  await C.mouse.down();
  // Hold the pen down past the sample interval.
  await C.waitForTimeout(150);
  await C.mouse.move(x + 20, y + 20);
  await area(B).locator("[data-preview]").waitFor({ timeout: 3000 });
  assert.equal(await strokes(B).count(), 3, "previews are not saved artwork");
  await C.mouse.move(x + 45, y + 10);
  await C.mouse.up();
  await strokes(B).nth(3).waitFor();
  await area(B).locator("[data-preview]").waitFor({ state: "detached" });
  await C.getByTitle("Undo", { exact: true }).click();
  await strokes(B).nth(3).waitFor({ state: "detached" });
  assert.equal(await strokes(B).count(), 3);
  await B.reload();
  await strokes(B).nth(2).waitFor();
  assert.equal(await area(A).count(), 0, "Alice stays on diagram");
  await A.locator('button[data-tab="sketch"]').click();
  await A.locator('[data-drop="sketch"] button.on[title="Page 2"]').waitFor();
  assert.equal(await strokes(A).count(), 0);
  await A.locator('[data-drop="sketch"] button[title="Page 1"]').click();
  await strokes(A).nth(2).waitFor();

  // Reconnect after both sides edit an existing page.
  await B.context().setOffline(true);
  await draw(B, -90);
  await draw(A, 70);
  await strokes(C).nth(3).waitFor();
  await B.context().setOffline(false);
  await Promise.all([A, B, C].map(page => strokes(page).nth(4).waitFor({ timeout: 12000 })));
  assert.deepEqual(await ink(A), await ink(C));
  assert.deepEqual(await ink(B), await ink(C));
  // Two tabs sharing localStorage must also have separate navigation.
  const duplicate = await A.context().newPage();
  await duplicate.goto(url);
  await strokes(duplicate).nth(4).waitFor();
  await duplicate.locator('button[data-tab="diagram"]').click();
  await duplicate.locator('button[data-tab="diagram"][aria-pressed=true]').waitFor();
  await draw(A, 100);
  await strokes(C).nth(5).waitFor();
  assert.equal(await area(duplicate).count(), 0);
  assert.equal(await strokes(A).count(), 6);
  assert.deepEqual(errors, []);
  console.log("collab ok");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b.close();
}
