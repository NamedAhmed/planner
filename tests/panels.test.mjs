import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/model.js";
import { pagesOf, pageLineToTask, setPageText } from "../src/panels/docModel.js";

test("an old project's note becomes the doc's first page", () => {
  const p = normalize({ id: "a", name: "Old", tasks: [], note: "Brief\n- jump" });
  const pages = pagesOf(p);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].text, "Brief\n- jump");
});

test("doc keeps the note once pages exist and converts idea lines", () => {
  const p = normalize({ id: "a", name: "Old", tasks: [], sections: ["Art"], note: "- jump" });
  const r = pageLineToTask(p, "home", 0);
  assert.equal(r.tasks[0].title, "jump");
  assert.equal(r.pages[0].text, "✓ jump");
  const next = { ...p, ...setPageText(p, "home", "kept") };
  assert.equal(pagesOf(next)[0].text, "kept");
});

import { applySlash, continueList, linkSelection, markdownShortcut, pasteLink, setLineKind, slashMatches, slashQuery, toggleCheck, toggleWrap } from "../src/panels/docModel.js";
import { addIssueTask, findIssueTask, syncIssueStates } from "../src/panels/issues.js";

test("toggleWrap wraps, unwraps and keeps bold apart from italic", () => {
  assert.deepEqual(toggleWrap("a word b", 2, 6, "**"), { text: "a **word** b", start: 4, end: 8 });
  assert.equal(toggleWrap("a **word** b", 4, 8, "**").text, "a word b");
  assert.equal(toggleWrap("a **word** b", 2, 10, "**").text, "a word b");
  assert.equal(toggleWrap("**word**", 2, 6, "*").text, "***word***");
  assert.equal(toggleWrap("x", 1, 1, "`").text, "x``");
});

test("setLineKind sets and toggles block prefixes across lines", () => {
  assert.equal(setLineKind("a\nb", 0, 3, "ol").text, "1. a\n2. b");
  assert.equal(setLineKind("1. a\n2. b", 0, 9, "ol").text, "a\nb");
  assert.equal(setLineKind("- a", 0, 3, "h2").text, "## a");
  assert.equal(setLineKind("- [x] a", 0, 7, "todo").text, "a");
});

test("typed shortcuts: [] checklist, enter continues lists, fences open", () => {
  assert.equal(markdownShortcut("[] ", 3).text, "- [ ] ");
  assert.equal(markdownShortcut("hello [] ", 9), null);
  assert.equal(continueList("- a", 3, 3).text, "- a\n- ");
  assert.equal(continueList("- [x] a", 7, 7).text, "- [x] a\n- [ ] ");
  assert.equal(continueList("9. a", 4, 4).text, "9. a\n10. ");
  assert.equal(continueList("- ", 2, 2).text, "");
  const f = continueList("x\n```", 5, 5);
  assert.equal(f.text, "x\n```\n\n```");
  assert.equal(f.start, 6);
  assert.equal(continueList("```\n\n```", 8, 8), null);
  assert.equal(toggleCheck("- [ ] a", 3).text, "- [x] a");
});

test("pasting a URL makes a link, over a selection links it, otherwise paste normally", () => {
  assert.equal(pasteLink("see ", 4, 4, "https://www.example.com/a").text, "see [example.com](https://www.example.com/a)");
  assert.equal(pasteLink("read docs", 5, 9, "https://x.dev/").text, "read [docs](https://x.dev/)");
  assert.equal(pasteLink("a", 1, 1, "javascript:alert(1)"), null);
  assert.equal(pasteLink("a", 1, 1, "two words https://x.dev"), null);
  assert.equal(linkSelection("go", 0, 2).text, "[go](https://)");
});

test("slash menu opens only at line start and filters", () => {
  assert.deepEqual(slashQuery("hi\n/he", 6), { start: 3, end: 6, value: "he" });
  assert.equal(slashQuery("a /he", 5), null);
  assert.equal(slashQuery("```\n/he", 7), null);
  assert.deepEqual(slashMatches("he").map((i) => i.id), ["h1", "h2", "h3"]);
  assert.equal(applySlash("/todo", { start: 0, end: 5 }, "todo").text, "- [ ] ");
  assert.equal(applySlash("/code", { start: 0, end: 5 }, "code").start, 4);
  assert.equal(applySlash("a\n/task", { start: 2, end: 7 }, "task").text, "a\n[[");
});

test("an issue becomes a task once; the same issue again points at the existing task", () => {
  const p = normalize({ id: "a", name: "X", tasks: [], sections: ["Art", "Code"] });
  const issue = { repo: "o/r", number: 7, url: "https://github.com/o/r/issues/7", state: "open" };
  const r = addIssueTask(p, issue, "Code", { title: "Fix jump" });
  assert.equal(r.task.tag, "Code");
  assert.deepEqual(r.task.issue, issue);
  const p2 = { ...p, ...r.patch };
  assert.equal(addIssueTask(p2, issue, "Art", { title: "Fix jump" }).existing.id, r.task.id);
  // An older import with only `source` also counts as the same issue.
  const old = { ...p, tasks: [{ id: "t", title: "Old", status: 0, steps: [], source: "https://github.com/O/R/issues/7" }] };
  assert.equal(findIssueTask(old, issue).id, "t");
  assert.equal(addIssueTask(p, { ...issue, number: 8, url: issue.url.replace("7", "8"), state: "closed" }, "Art").task.status, 2);
  const sync = syncIssueStates(p2, "o/r", [{ number: 7, state: "closed" }]);
  assert.equal(sync.tasks[0].status, 2);
  assert.equal(sync.tasks[0].issue.state, "closed");
  assert.equal(syncIssueStates(p2, "o/r", [{ number: 7, state: "open" }]), null);
});
