// Desktop live presence. Run with Chrome and a configured Planner dev server.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3037";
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
  await A.locator("[name=project]").fill("Cursor test");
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
  await shareMenu(A).getByTitle("Bob", { exact: true }).waitFor({ timeout: 8000 });
  await A.keyboard.press("Escape");
  const cursor = A.locator("body > .livecursors .livecursor").filter({ hasText: "Bob" });
  const show = async space => {
    const box = await B.locator(space).boundingBox();
    const x = Math.round(box.x + box.width * .42), y = Math.round(box.y + box.height * .48);
    // The project's Live badge can precede the Broadcast subscription.
    for (let i = 0; i < 15; i++) {
      await B.mouse.move(x - 1, y);
      await B.mouse.move(x, y);
      if (await cursor.waitFor({ timeout: 300 }).then(() => true, () => false)) break;
    }
    await cursor.waitFor({ timeout: 500 });
    return { x, y };
  };
  const board = ".drawingview";
  const world = (page, point) => page.locator('[aria-label="Sketch area"]').evaluate((svg, point) => {
    const { x, y } = new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM().inverse());
    return { x, y };
  }, point);
  await show(".sections");
  await A.waitForFunction(() => getComputedStyle(document.querySelector(".livecursor")).opacity === "1");
  await cursor.evaluate(node => {
    window.blinked = false;
    function sample() {
      if (!node.isConnected || Number(getComputedStyle(node).opacity) === 0) window.blinked = true;
      window.sampleFrame = requestAnimationFrame(sample);
    }
    sample();
  });
  const point = await show(board);
  const target = await world(B, point);
  const check = async () => {
    await A.waitForFunction(target => {
      const svg = document.querySelector('[aria-label="Sketch area"]');
      const rect = document.querySelector(".livecursor")?.getBoundingClientRect();
      if (!rect) return false;
      const p = new DOMPoint(rect.x, rect.y).matrixTransform(svg.getScreenCTM().inverse());
      return Math.hypot(p.x - target.x, p.y - target.y) <= 2;
    }, target, { timeout: 1500 });
  };
  await check();
  assert.equal(await A.evaluate(() => {
    cancelAnimationFrame(window.sampleFrame);
    return window.blinked;
  }), false);
  await A.mouse.move(point.x, point.y);
  await A.mouse.down({ button: "middle" });
  await A.mouse.move(point.x + 36, point.y + 25, { steps: 4 });
  await A.mouse.up({ button: "middle" });
  const zoom = () => A.locator('[aria-label="Sketch area"]').evaluate(svg => svg.getScreenCTM().a);
  assert.ok(Math.abs((await world(A, point)).x - target.x) > 10);
  const before = await zoom();
  await A.mouse.wheel(0, -140);
  await A.waitForFunction(k => document.querySelector('[aria-label="Sketch area"]').getScreenCTM().a !== k, before);
  await check();
  await cursor.waitFor({ state: "hidden", timeout: 3500 });
  await show(board);
  await B.mouse.move(-1, -1);
  await cursor.waitFor({ state: "hidden", timeout: 1000 });
  await show(board);
  // Hold the pointer down until Bob sees movement, before Convex can save it.
  await A.getByTitle("Sticky note", { exact: true }).click();
  await A.mouse.click(point.x, point.y);
  await A.getByLabel("Whiteboard label").fill("Moving note");
  await A.keyboard.press("Enter");
  const sticky = '[data-artwork] [data-kind="sticky"]';
  await B.locator(sticky).waitFor();
  const start = await B.locator(sticky).evaluate(el => el.getCTM().e);
  const handle = await A.getByRole("toolbar", { name: "Transform selection" })
    .getByRole("button", { name: "Move" }).boundingBox();
  const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
  await A.mouse.move(x, y);
  await A.mouse.down();
  await A.mouse.move(x + 70, y, { steps: 24 });
  await B.waitForFunction(({ sticky, start }) => document.querySelector(sticky).getCTM().e > start + 10,
    { sticky, start }, { timeout: 1400 });
  await A.mouse.move(x + 100, y, { steps: 6 });
  await A.mouse.up();
  const finalPose = await A.locator(sticky).getAttribute("transform");
  await B.waitForFunction(({ sticky, finalPose }) =>
    document.querySelector(sticky).getAttribute("transform") === finalPose, { sticky, finalPose });
  await B.waitForTimeout(1600);
  assert.equal(await B.locator(sticky).getAttribute("transform"), finalPose);
  await show(board);
  // A page the receiver cannot see keeps the previous position until expiry.
  await B.getByTitle("New whiteboard page").press("Enter");
  await B.mouse.move(point.x + 10, point.y);
  await A.waitForTimeout(300);
  assert.equal(await cursor.count(), 1);
  await show(".sections");
  const task = page => page.locator("[data-task]").filter({ hasText: "From Alice" });
  await task(B).locator(".tasktitle").dblclick();
  await task(A).locator(".livetag").getByText("Bob").waitFor();
  await B.keyboard.press("Enter");
  await task(A).locator(".livetag").waitFor({ state: "hidden" });
  await show(".docbody");
  await B.locator(".docedit").click();
  await A.locator(".docbody .livetag").getByText("Bob").waitFor();
  for (const page of [A, B]) await page.locator('button[data-tab="diagram"]').click();
  await B.locator(".graphscroll").waitFor();
  await show(".graphscroll");
  // Probe concurrent title edits in this disposable shared project.
  await task(A).locator(".tasktitle").dblclick();
  await A.locator("input.tasktitle").fill("Alice revision");
  await task(B).locator(".tasktitle").dblclick();
  await B.locator("input.tasktitle").fill("Bob revision");
  await A.locator("input.tasktitle").press("Enter");
  await A.locator(".tasktitle").filter({ hasText: "Alice revision" }).waitFor();
  await B.waitForTimeout(800);
  await B.locator("input.tasktitle").press("Enter");
  await A.locator(".tasktitle").filter({ hasText: "Bob revision" }).waitFor();
  await B.locator(".tasktitle").filter({ hasText: "Bob revision" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Cursors, board transforms, expiry, page switch and editing tags passed");
} finally {
  await b.close();
}
