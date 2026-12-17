import { FileText, Files, GitBranch, Network, PencilRuler } from "lucide-react";
import SketchPanel from "./SketchPanel.jsx";
import DocPanel from "./DocPanel.jsx";
import FilesPanel from "./FilesPanel.jsx";
import DiagramPanel from "./DiagramPanel.jsx";
import RepoPanel from "./RepoPanel.jsx";
import { layoutOf as layoutFor } from "./layoutModel.js";

export const panels = {
  sketch: { name: "Whiteboard", icon: PencilRuler, blurb: "Draw and drop reference images", Component: SketchPanel },
  doc: { name: "Doc", icon: FileText, blurb: "Type @ to link a task or - to capture an idea", Component: DocPanel },
  files: { name: "Files", icon: Files, blurb: "Files and links. Drag one onto a task", Component: FilesPanel },
  diagram: { name: "Diagram", icon: Network, blurb: "Drag between tasks to connect them", Component: DiagramPanel },
  repo: { name: "GitHub", icon: GitBranch, blurb: "Import issues from a public repo", Component: RepoPanel },
};

export const panelIds = Object.keys(panels);
export const defaultPanels = ["sketch", "doc"];

/** The project's panel columns (stored layout, else the old two slots). */
export function layoutOf(p) {
  const [first, second] = p.panels || [];
  const valid = (id) => Object.hasOwn(panels, id);
  const left = valid(first) ? first : defaultPanels[0];
  const right = valid(second) && second !== left ? second : defaultPanels.find((id) => id !== left);
  return layoutFor(p, panelIds, [left, right]);
}
