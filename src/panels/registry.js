import { createElement, lazy } from "react";
import { FileText, Files, GitBranch, Kanban, ListChecks, Network, PencilRuler } from "lucide-react";
import Plan from "../Plan.jsx";
import SketchPanel from "./SketchPanel.jsx";
import DocPanel from "./DocPanel.jsx";
import FilesPanel from "./FilesPanel.jsx";

import RepoPanel from "./RepoPanel.jsx";
import { layoutOf as layoutFor } from "./layoutModel.js";

const PartsPanel = (props) => createElement(Plan, { ...props, view: "parts" });
const StatusPanel = (props) => createElement(Plan, { ...props, view: "status" });

const DiagramPanel = lazy(() => import("./DiagramPanel.jsx"));

export const panels = {
  parts: { name: "Parts", icon: ListChecks, blurb: "Tasks grouped by part", Component: PartsPanel, plan: true },
  status: { name: "Status", icon: Kanban, blurb: "Tasks grouped by status", Component: StatusPanel, plan: true },
  sketch: { name: "Whiteboard", icon: PencilRuler, blurb: "Draw and drop reference images", Component: SketchPanel },
  doc: { name: "Doc", icon: FileText, blurb: "Type / for blocks, [[ to link a task", Component: DocPanel },
  files: { name: "Files", icon: Files, blurb: "Files and links. Drag one onto a task", Component: FilesPanel },
  diagram: { name: "Diagram", icon: Network, blurb: "Drag between tasks to connect them", Component: DiagramPanel },
  repo: { name: "GitHub", icon: GitBranch, blurb: "Import issues from a public repo", Component: RepoPanel },
};

export const panelIds = Object.keys(panels);
export const defaultPanels = ["sketch", "doc"];

/** The project's tab groups (stored layout, else the old two slots). */
export function layoutOf(p) {
  const [first, second] = p.panels || [];
  const valid = (id) => Object.hasOwn(panels, id) && !panels[id].plan;
  const left = valid(first) ? first : defaultPanels[0];
  const right = valid(second) && second !== left ? second : defaultPanels.find((id) => id !== left);
  return layoutFor(p, panelIds, [left, right]);
}
