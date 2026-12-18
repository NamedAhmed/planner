import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getSchema } from "@tiptap/core";
import { normalize } from "../src/model.js";
import { docExtensions } from "../src/panels/docSchema.js";
import {
  addPage, docToText, ideaToTask, menuTrigger, nodesOf, pageDoc, pagesOf, receiveDoc, removePage, setPageDoc, slashMatches, textToDoc,
} from "../src/panels/docModel.js";
import { mergeProjects, stampChanges } from "../src/sync/merge.js";

const schema = getSchema(docExtensions());
const valid = (doc) => { schema.nodeFromJSON(doc).check(); return true; };
// Written by the pre-Round-8 editor's own functions (setPageText, pageLineToTask): real stored shapes.
const fixture = JSON.parse(readFileSync(new URL("./fixtures/doc-v1.json", import.meta.url), "utf8"));
// The old format had two spellings for italic and bullets; the new one writes one of each.
const canon = (text) => text.replace(/(?<![\w_])_([^_\s][^_\n]*?)_(?![\w_])/g, "*$1*").replace(/^(\s*)\* /gm, "$1- ");

test("migration: every stored page converts to a valid document and back to the same text and chips", () => {
  for (const page of fixture.pages) {
    const doc = pageDoc(page);
    assert.ok(valid(doc), page.id);
    const back = docToText(doc);
    assert.equal(back.text, canon(page.text), page.id + " text survives");
    assert.deepEqual(back.refs, page.refs.map((r) => ({ taskId: r.taskId, start: r.start, end: r.end, ...(r.converted ? { converted: true } : {}) })), page.id + " chips survive");
  }
});

test("migration: blocks, marks and chips land as the right nodes", () => {
  const doc = pageDoc(fixture.pages[0]);
  const types = doc.content.map((n) => n.type);
  assert.deepEqual(types.slice(0, 4), ["heading", "paragraph", "paragraph", "heading"]);
  assert.ok(types.includes("taskList") && types.includes("orderedList") && types.includes("blockquote")
    && types.includes("codeBlock") && types.includes("horizontalRule"));
  const marks = new Set(nodesOf(doc, "text").flatMap((t) => (t.marks || []).map((m) => m.type)));
  for (const m of ["bold", "italic", "strike", "code", "link"]) assert.ok(marks.has(m), m);
  const chips = nodesOf(doc, "taskRef").map((c) => c.attrs);
  assert.deepEqual(chips.map((c) => c.id), [fixture.tasks[2].id, "t1", "deleted"]);
  assert.equal(chips[0].converted, true, "a converted idea keeps its tick");
  assert.equal(chips[2].label, "Gone task", "a chip to a deleted task keeps its saved title");
  const nested = doc.content.find((n) => n.type === "bulletList").content[0].content[1];
  assert.equal(nested.type, "bulletList", "indented bullets nest");
  assert.equal(doc.content.find((n) => n.type === "codeBlock").attrs.language, "js");
  assert.deepEqual(doc.content.find((n) => n.type === "taskList").content.map((i) => i.attrs.checked), [false, true]);
});

test("migration: an old project's single note and empty pages still open", () => {
  const p = normalize({ id: "a", name: "Old", tasks: [], note: "Brief\n- jump" });
  const [page] = pagesOf(p);
  assert.equal(page.text, "Brief\n- jump");
  const doc = pageDoc(page);
  assert.ok(valid(doc));
  assert.equal(docToText(doc).text, "Brief\n- jump");
  assert.ok(valid(pageDoc({ id: "x" })));
  assert.ok(valid(textToDoc("```\nunclosed")));
  assert.ok(valid(textToDoc("x", [{ taskId: "t", start: 0, end: 9 }])), "a broken range is ignored");
});

test("saving keeps the old fields; a saved doc wins over text", () => {
  const p = { id: "a", tasks: [], pages: fixture.pages };
  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "new" }] }] };
  const next = setPageDoc(p, "home", doc);
  const home = next.pages.find((a) => a.id === "home");
  assert.equal(home.text, fixture.pages[0].text, "old text stays readable");
  assert.deepEqual(home.refs, fixture.pages[0].refs);
  assert.equal(pageDoc(home), doc);
  assert.equal(next.pages[1], fixture.pages[1], "other pages untouched");
  const { page, patch } = addPage(p, " Ideas ");
  assert.equal(page.name, "Ideas");
  assert.ok(valid(page.doc));
  assert.equal(patch.pages.length, 3);
  assert.equal(removePage({ pages: [page] }, page.id).pages.length, 1, "the last page is replaced, not left empty");
});

test("pages merge by id: concurrent edits to different pages both survive", () => {
  const base = stampChanges(null, { id: "a", tasks: [], pages: [{ id: "p1", doc: textToDoc("one") }, { id: "p2", doc: textToDoc("two") }] });
  const a = stampChanges(base, { ...base, ...setPageDoc(base, "p1", textToDoc("one by A")) }, 100);
  const b = stampChanges(base, { ...base, ...setPageDoc(base, "p2", textToDoc("two by B")) }, 200);
  for (const m of [mergeProjects(a, b), mergeProjects(b, a)]) {
    const text = (id) => docToText(m.pages.find((x) => x.id === id).doc).text;
    assert.equal(text("p1"), "one by A");
    assert.equal(text("p2"), "two by B");
  }
  const gone = stampChanges(a, { ...a, pages: a.pages.filter((x) => x.id !== "p2") }, 300);
  assert.deepEqual(mergeProjects(gone, b).pages.map((x) => x.id), ["p1"], "a deleted page stays deleted");
});

test("drops on a closed doc append to the active page; files become attachments", () => {
  const p = normalize({ id: "a", name: "A", tasks: [{ id: "t", title: "Alpha" }], pages: fixture.pages, activeDoc: "pg2" });
  const r = receiveDoc(p, [
    { kind: "task", taskId: "t", title: "Alpha" },
    { kind: "image", ref: "img", name: "a.png", ratio: 0.5 },
    { kind: "link", url: "https://x.dev/", name: "x.dev" },
    { kind: "file", ref: "f", name: "spec.pdf" },
  ]);
  const page = r.pages.find((x) => x.id === "pg2");
  assert.ok(valid(page.doc));
  assert.deepEqual(page.doc.content.slice(-3).map((n) => n.type), ["paragraph", "image", "paragraph"]);
  assert.equal(nodesOf(page.doc, "taskRef").at(-1).attrs.id, "t");
  assert.equal(page.attachments.at(-1).name, "spec.pdf");
  assert.equal(page.text, fixture.pages[1].text, "old text untouched");
});

test("menus: / at block start, [[ or @ after a space", () => {
  assert.deepEqual(menuTrigger("/he"), { type: "slash", length: 3, query: "he" });
  assert.equal(menuTrigger("a /he"), null);
  assert.deepEqual(menuTrigger("See [[Alp"), { type: "task", length: 5, query: "Alp" });
  assert.deepEqual(menuTrigger("@be"), { type: "task", length: 3, query: "be" });
  assert.equal(menuTrigger("me@x"), null, "an email is not a mention");
  assert.deepEqual(slashMatches("he").map((i) => i.id), ["h1", "h2", "h3"]);
  assert.deepEqual(slashMatches("check").map((i) => i.id), ["todo"]);
});

test("a bullet idea becomes a task routed by its section prefix", () => {
  const p = normalize({ id: "a", name: "A", tasks: [], sections: ["Art", "Code"] });
  const r = ideaToTask(p, "Code: Enemy behaviour");
  assert.equal(r.task.title, "Enemy behaviour");
  assert.equal(r.task.tag, "Code");
  assert.equal(r.patch.tasks.length, 1);
  assert.equal(ideaToTask(p, "Plain idea").task.tag, "Art");
});
