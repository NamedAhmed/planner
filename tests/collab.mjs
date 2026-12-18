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
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  return page;
};
try {
  const A = await mk("Alice");
  await A.goto(base);
  await A.getByText("What are you making?").waitFor();
  await A.locator("[name=project]").fill("Collab test");
  await A.locator("[name=project]").press("Enter");
  await A.getByText("What are the parts?").waitFor();
  await A.locator('[aria-label="New section"]').fill("Work");
  await A.locator('[aria-label="New section"]').press("Enter");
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
  await A.getByText("Link copied").waitFor();
  const url = await A.evaluate(() => navigator.clipboard.readText());
  assert.match(url, /\?p=[0-9a-f-]{36}$/);
  const shareMenu = page => page.getByRole("dialog", { name: "Share project" });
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
  console.log("collab ok");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b.close();
}
