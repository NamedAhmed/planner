import { FileText, Files, GitBranch, Link2, Network, PencilRuler, Users } from "lucide-react";
import SketchPanel from "./SketchPanel.jsx";
import DocPanel from "./DocPanel.jsx";
import FilesPanel from "./FilesPanel.jsx";
import LinksPanel from "./LinksPanel.jsx";
import TeamPanel from "./TeamPanel.jsx";
import DiagramPanel from "./DiagramPanel.jsx";
import RepoPanel from "./RepoPanel.jsx";

export const panels = {
  sketch: { name: "Whiteboard", icon: PencilRuler, blurb: "Draw and drop reference images", Component: SketchPanel },
  doc: { name: "Doc", icon: FileText, blurb: "Pages of notes; ideas become tasks", Component: DocPanel },
  files: { name: "Files", icon: Files, blurb: "Files kept on this device", Component: FilesPanel },
  links: { name: "Links", icon: Link2, blurb: "Bookmarks for the project", Component: LinksPanel },
  team: { name: "Team", icon: Users, blurb: "Open tasks by person", Component: TeamPanel },
  diagram: { name: "Diagram", icon: Network, blurb: "How tasks depend on each other", Component: DiagramPanel },
  repo: { name: "GitHub", icon: GitBranch, blurb: "Import issues from a public repo", Component: RepoPanel },
};

export const defaultPanels = ["sketch", "doc"];

/** The two bottom-slot ids, falling back to the defaults. */
export const slotsOf = (p) =>
  defaultPanels.map((d, i) => (panels[p.panels?.[i]] ? p.panels[i] : d));

/** Panel ids a project may switch between (defaults to all). */
export const enabledOf = (p) => {
  const ids = Array.isArray(p.enabled) ? p.enabled.filter((id) => panels[id]) : Object.keys(panels);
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
