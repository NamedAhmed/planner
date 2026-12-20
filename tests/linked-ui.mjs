import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
// Run with both local Vite servers on 5173 (To-do) and 3027 (Planner).
// Seed a linked project and block cloud sync so the test never writes to an account.
const b = await chromium.launch({ channel: "chrome" });
try {
  await Promise.all(
    [1280, 390].map(async (width) => {
      const c = await b.newContext({
        viewport: { width, height: 850 },
        hasTouch: width < 500,
      });
      c.setDefaultTimeout(4500);
      const id = randomUUID();
      await c.routeWebSocket(/convex\.cloud/, () => {});
      await c.addInitScript((id) => {
        if (location.port === "5173") {
          const make = (k, title) => ({
            id: k,
            title,
            kind: "project",
            done: false,
            position: 1,
            created: new Date().toISOString(),
            due: null,
          });
          localStorage.setItem(
            "todolist:v2",
            JSON.stringify({
              tasks: {
                a: { ...make("a", "Kitchen remodel"), planner: id },
                b: make("b", "Groceries"),
              },
            }),
          );
        }
        if (location.port === "3027" && !localStorage.getItem("planner-bare-1"))
          localStorage.setItem(
            "planner-bare-1",
            JSON.stringify([
              {
                id,
                name: "Kitchen remodel",
                linked: "todo",
                tasks: [
                  {
                    id: "old",
                    title: "Keep this task",
                    status: 0,
                    tag: "Work",
                  },
                ],
                sections: ["Work"],
              },
            ]),
          );
      }, id);
      const t = await c.newPage();
      await t.goto("http://localhost:5173");
      const link = t.getByRole("link", { name: "Open in Planner" });
      await link.waitFor();
      await t.getByText("Kitchen remodel", { exact: true }).click();
      assert.equal(
        await t
          .locator(".linked-title button,.planner-section,.sub-add")
          .count(),
        0,
      );
      const g = t.getByRole("button", { name: "Groceries", exact: true });
      await g.click();
      assert.equal(await g.getAttribute("aria-expanded"), "true");
      await g.click();
      const [p] = await Promise.all([c.waitForEvent("page"), link.click()]);
      const d = p.getByRole("dialog", { name: "New project" });
      await d.waitFor();
      const name = d.getByLabel("Project name");
      assert.equal(await name.inputValue(), "Kitchen remodel");
      await d.getByTitle("Choose icon").click();
      await d.getByTitle("Rocket", { exact: true }).click();
      await name.fill("Kitchen update");
      await d.getByTitle("Accent #f8be7e").click();
      await d.getByText("Customize", { exact: true }).click();
      await d.getByLabel("Invite by email").waitFor();
      await d.getByText("Customize", { exact: true }).click();
      await d.getByRole("button", { name: "Paper", exact: true }).click();
      for (const page of [t, p]) {
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      const titleBox = await t
        .locator(".linked-title .task-title")
        .boundingBox();
      const linkBox = await link.boundingBox();
      assert.ok(
        linkBox.x >= titleBox.x + titleBox.width &&
          Math.abs(linkBox.y - titleBox.y) < 5,
      );
      await d.getByRole("button", { name: "Start planning" }).click();
      await p.getByText("Keep this task", { exact: true }).first().waitFor();
      await p.goto(await link.getAttribute("href"));
      await d.waitFor();
      assert.equal(await name.inputValue(), "Kitchen update");
      assert.equal(
        await d
          .getByRole("button", { name: "Paper", exact: true })
          .getAttribute("aria-pressed"),
        "true",
      );
      await d.getByRole("button", { name: "Dusk", exact: true }).click();
      await d.getByRole("button", { name: "Start planning" }).click();
      await p.getByText("Keep this task", { exact: true }).first().waitFor();
      await p.reload();
      await p.getByText("Keep this task", { exact: true }).first().waitFor();
      assert.equal(await d.count(), 0);
      assert.equal(await p.locator("html").getAttribute("data-theme"), "dusk");
      const docs = await p.evaluate(() =>
        JSON.parse(localStorage["planner-bare-1"]),
      );
      assert.equal(docs.length, 1);
      assert.equal(docs[0].id, id);
      assert.equal(docs[0].tint, "#f8be7e");
      assert.equal(docs[0].icon, "Rocket");
      assert.equal(docs[0].name, "Kitchen update");
      console.log(width, "passed");
      await c.close();
    }),
  );
} finally {
  await b.close();
}
