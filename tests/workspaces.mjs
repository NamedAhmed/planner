import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.PLANNER_URL || "http://localhost:3017";
const browser = await chromium.launch({ channel: "chrome" });
async function run(width) {
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    hasTouch: width < 600,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(4200);
  const l = (s) => page.locator(s);
  const title = (s) => page.getByTitle(s, { exact: true });
  const txt = (s) => page.getByText(s, { exact: true });
  const click = async (el) => (width < 600 ? el.tap() : el.click());
  const goto = async (mode) => {
    await page.goto(base + "/?layout=" + mode);
    await l("main").waitFor();
    assert.ok(
      await l(".experiment").evaluate((el) =>
        el.classList.contains(
          new URLSearchParams(location.search).get("layout"),
        ),
      ),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  };
  const data = () =>
    page.evaluate(() => JSON.parse(localStorage["planner-v1"])[0]);
  const item = async () =>
    (await data()).tasks.find((t) => t.title === "Review audio");
  await goto("board");
  await click(txt("Add a card").first());
  await l(".composer textarea").fill("Review audio @Leo #Sound");
  await l(".composer textarea").press("Enter");
  await click(title("Cancel"));
  const card = l(".ticket").filter({ hasText: "Review audio" });
  if (width > 600) await card.dragTo(l(".lane").nth(1).locator(".lanetop"));
  else {
    await click(title("Move Review audio"));
    await click(l(".veil").getByText("In progress", { exact: true }));
  }
  assert.equal((await item()).status, 1);
  await click(txt("Add another list"));
  await l(".composer textarea").fill("Review");
  await l(".composer textarea").press("Enter");
  await l(".lane").filter({ hasText: "Review" }).last().waitFor();
  assert.equal((await data()).lists.length, 4);
  console.log(width, "Board passed");
  await goto("issues");
  await click(txt("Review audio"));
  await l(".inspector textarea").fill("Use headphones.");
  await l(".inspector select").nth(1).selectOption("Maya");
  await l(".inspector select").nth(2).selectOption("High");
  await click(title("Close issue"));
  if (width > 600) {
    await page.keyboard.press("j");
    await l(".inspector").waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("c");
    await l('[placeholder="Task title"]').waitFor();
    await page.keyboard.press("Escape");
  }
  assert.equal((await item()).who, "Maya");
  assert.equal((await item()).priority, "High");
  console.log(width, "Issues passed");
  await goto("vault");
  await click(title("New note"));
  await l("[name=note]").fill("Studio");
  await l("[name=note]").press("Enter");
  await l("[aria-label=Markdown]").fill(
    "## Audio\n\nListen to [[Review audio]]",
  );
  await click(title("Reading view"));
  await click(l(".wiki"));
  await txt("Use headphones.").waitFor();
  if (width < 600) await click(title("Backlinks"));
  await l(".linksrail").getByText("Studio", { exact: true }).waitFor();
  await page.reload();
  await l(".markdown").waitFor();
  assert.equal((await data()).notes[0].title, "Studio");
  console.log(width, "Vault passed");
  await goto("pages");
  await l('[aria-label="Status of Review audio"]').selectOption("2");
  if (width < 600) await click(title("Toggle sidebar"));
  await click(title("New page"));
  await l(".pagetitle").fill("Sound checklist");
  await l(".tiptap").click();
  await page.keyboard.type("/");
  await click(txt("Heading"));
  await page.keyboard.type("Playtest");
  await l(".tiptap h2").waitFor();
  await page.reload();
  if (width < 600) await click(title("Toggle sidebar"));
  await click(txt("Sound checklist"));
  assert.equal(await l(".tiptap h2").innerText(), "Playtest");
  console.log(width, "Pages passed");
  await goto("board");
  assert.equal((await item()).status, 2);
  await l(".lane").nth(2).getByText("Review audio").waitFor();
  await l(".picker select").selectOption("issues");
  await l(".issues .desk").waitFor();
  assert.deepEqual(errors, []);
  console.log(width, "Cross-layout changes passed");
}
try {
  await Promise.all([run(1360), run(390)]);
} finally {
  await browser.close();
}
