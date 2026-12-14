import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let width of [1360, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 840 } });
    page.on("pageerror", (e) => console.log(e.message));
    for (const mode of [
      "outline",
      "map",
      "timeline",
      "board",
      "issues",
      "vault",
      "pages",
      "studio",
    ]) {
      await page.goto("http://localhost:3017/?layout=" + mode);
      await page.waitForSelector("main", { timeout: 3500 });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: "/tmp/plan-" + mode + width + ".png" });
      console.log(
        mode,
        width,
        await page.evaluate(() => document.documentElement.scrollWidth),
      );
    }
  }
} finally {
  await browser.close();
}
