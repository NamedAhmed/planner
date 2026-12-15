import { normalize, uid } from "./model.js";

export function download(name, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function exportProject(p) {
  const copy = { ...p };
  delete copy.archived;
  download(
    p.name + ".planner.json",
    new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }),
  );
}

/** Validate a Planner JSON file and return an independent copy of it. */
export function importProject(p) {
  if (
    !p ||
    typeof p !== "object" ||
    typeof p.name !== "string" ||
    !p.name.trim() ||
    !Array.isArray(p.tasks) ||
    !p.tasks.every((t) => t && typeof t.title === "string")
  )
    throw new Error("This file doesn’t contain a valid Planner project.");
  const copy = normalize({ ...p, id: uid() });
  delete copy.archived;
  return copy;
}
