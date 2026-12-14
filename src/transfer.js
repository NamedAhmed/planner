import { uid } from "./plan.js";

export function safeURL(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}

export function snapshot(p) {
  const copy = { ...p, links: {} };
  for (const key of ["pinned", "archived", "bookmarks"]) delete copy[key];
  return copy;
}

export function projectLink(p, mode) {
  return (
    location.origin +
    "/?layout=" +
    mode +
    "#copy=" +
    encodeURIComponent(JSON.stringify(snapshot(p)))
  );
}

export function download(name, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function exportProject(p) {
  download(
    p.name + ".planner.json",
    new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }),
  );
}
function text(s) {
  return typeof s === "string";
}
function uniqueItems(items, valid) {
  return (
    Array.isArray(items) &&
    items.every((i) => i && text(i.id) && i.id && valid(i)) &&
    new Set(items.map((i) => i.id)).size === items.length
  );
}
function doc(node, depth = 0) {
  return (
    depth < 80 &&
    node &&
    text(node.type) &&
    (node.text === undefined || text(node.text)) &&
    (node.content === undefined ||
      (Array.isArray(node.content) &&
        node.content.every((n) => doc(n, depth + 1))))
  );
}
function validTask(t) {
  return (
    text(t.title) &&
    [0, 1, 2].includes(t.status) &&
    [
      "description",
      "tag",
      "who",
      "start",
      "end",
      "after",
      "priority",
      "source",
    ].every((key) => t[key] == null || text(t[key])) &&
    (!t.steps || uniqueItems(t.steps, (s) => text(s.title)))
  );
}
export function importProject(p, shared = false) {
  if (
    !p ||
    !text(p.name) ||
    !p.name.trim() ||
    !uniqueItems(p.tasks, validTask) ||
    !Array.isArray(p.views) ||
    !p.views.length ||
    !p.views.every((v) => ["Board", "Brief", "Canvas", "Files"].includes(v)) ||
    !Array.isArray(p.people) ||
    !p.people.every(text) ||
    !Array.isArray(p.lines) ||
    !p.lines.every(text) ||
    ![p.sections, p.inkColors].every(
      (xs) => xs === undefined || (Array.isArray(xs) && xs.every(text)),
    ) ||
    (p.sketchLabels !== undefined &&
      (!Array.isArray(p.sketchLabels) ||
        !p.sketchLabels.every(
          (a) =>
            a &&
            text(a.text) &&
            Number.isFinite(a.x) &&
            Number.isFinite(a.y) &&
            text(a.color),
        ))) ||
    !uniqueItems(p.notes || [], (n) => text(n.title) && text(n.text)) ||
    !uniqueItems(p.pages || [], (n) => text(n.name) && doc(n.doc)) ||
    !uniqueItems(
      p.lists || [],
      (n) => text(n.name) && [0, 1, 2].includes(n.status),
    ) ||
    (p.homeBlocks && !doc(p.homeBlocks)) ||
    (p.brief !== undefined && !text(p.brief)) ||
    (p.deadline !== undefined && !text(p.deadline)) ||
    (p.tint !== undefined && !/^#[0-9a-f]{6}$/i.test(p.tint))
  )
    throw new Error("This file doesn’t contain a valid Planner project.");
  const copy = { brief: "", ...snapshot(p), id: uid() };
  if (!shared) {
    copy.links = Object.fromEntries(
      Object.entries(p.links || {}).filter(
        ([k, url]) => ["GitHub", "To-do list"].includes(k) && safeURL(url),
      ),
    );
    copy.bookmarks = Array.isArray(p.bookmarks)
      ? p.bookmarks.filter(
          (b) => b && text(b.id) && text(b.name) && safeURL(b.url),
        )
      : [];
  }
  return copy;
}
export function repoPath(value) {
  const clean = String(value)
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  return /^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(clean) &&
    ![".", ".."].includes(clean.split("/")[1])
    ? clean
    : "";
}
