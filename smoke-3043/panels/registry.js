import { FileText, Files, GitBranch, Link2, Network, PencilRuler } from "lucide-react";
import SketchPanel from "./SketchPanel.jsx";
import DocPanel from "./DocPanel.jsx";
import FilesPanel from "./FilesPanel.jsx";
import LinksPanel from "./LinksPanel.jsx";
import DiagramPanel from "./DiagramPanel.jsx";
import RepoPanel from "./RepoPanel.jsx";

export const panels = {
  sketch: { name: "Whiteboard", icon: PencilRuler, blurb: "Draw and drop reference images", Component: SketchPanel },
  doc: { name: "Doc", icon: FileText, blurb: "Type @ to link a task or - to capture an idea", Component: DocPanel },
  files: { name: "Files", icon: Files, blurb: "Drag a local file onto a task", Component: FilesPanel },
  links: { name: "Links", icon: Link2, blurb: "Drag a link onto a task", Component: LinksPanel },
  diagram: { name: "Diagram", icon: Network, blurb: "Drag between tasks to connect them", Component: DiagramPanel },
  repo: { name: "GitHub", icon: GitBranch, blurb: "Import issues from a public repo", Component: RepoPanel },
};

export const defaultPanels = ["sketch", "doc"];

/** The two bottom-slot ids, falling back to the defaults. */
export function slotsOf(p) {
  const [first, second] = p.panels || [];
  const valid = (id) => Object.hasOwn(panels, id);
  const left = valid(first) ? first : defaultPanels.find((id) => id !== second);
  return [left, valid(second) && second !== left ? second : defaultPanels.find((id) => id !== left)];
}

/** Panel ids a project may switch between (defaults to all). */
export const enabledOf = (p) => {
  const ids = Array.isArray(p.enabled) ? p.enabled.filter((id) => Object.hasOwn(panels, id)) : Object.keys(panels);
  return [...new Set([...ids, ...slotsOf(p)])];
};

/** Put `id` in slot `i`; if the other slot holds it, the two swap. */
export function setSlot(p, i, id) {
  const next = slotsOf(p);
  const j = next.indexOf(id);
  if (j >= 0 && j !== i) next[j] = next[i];
  next[i] = id;
  return { panels: next };
}
