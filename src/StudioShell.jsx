import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Layers,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  Globe,
  Plus,
  Settings2,
  PanelsTopLeft,
  ListChecks,
  Check,
  X,
  PanelLeft,
  PanelRight,
  ArrowLeftRight,
  Maximize2,
  Minimize2,
  PencilRuler,
  NotebookPen,
  Columns3,
  CalendarDays,
  Users,
  Files,
  Link2,
  ChartGantt,
  Network,
  GitPullRequest,
  FileText,
} from "lucide-react";
import { Picker } from "./Workspaces";
import { progress } from "./studioModel";
import { stages } from "./plan";
import Sketch from "./Sketch";
import { Notes } from "./Notes";
import {
  BoardPanel,
  CalendarPanel,
  TeamPanel,
  RoadmapPanel,
  DiagramPanel,
} from "./SchedulePanels";
import { FilePanel, LinkPanel, RepoPanel } from "./ResourcePanels";
const DocumentPanel = React.lazy(() => import("./DocumentPanel"));
export const colors = ["#88c9ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];
export function projectIcon(name) {
  return /night shift|game/i.test(name)
    ? Gamepad2
    : /physics|school|presentation/i.test(name)
      ? GraduationCap
      : /portfolio|site/i.test(name)
        ? Globe
        : FolderOpen;
}
export const tools = {
  sketch: ["Whiteboard", PencilRuler, Sketch, "Sketch or annotate an image"],
  notes: ["Notes", NotebookPen, Notes, "Turn selected lines into tasks"],
  doc: ["Documents", FileText, DocumentPanel, "Write formatted project pages"],
  files: ["Files", Files, FilePanel, "Keep references on this device"],
  board: ["Board", Columns3, BoardPanel, "Move tasks between stages"],
  calendar: [
    "Calendar",
    CalendarDays,
    CalendarPanel,
    "Plan a day or move a deadline",
  ],
  roadmap: ["Roadmap", ChartGantt, RoadmapPanel, "Schedule tasks over time"],
  diagram: ["Dependencies", Network, DiagramPanel, "Trace what blocks a task"],
  team: ["Team", Users, TeamPanel, "Review and assign work"],
  repo: ["GitHub", GitPullRequest, RepoPanel, "Bring in public issues"],
  links: ["Links", Link2, LinkPanel, "Save project resources"],
};
export const defaultSlots = ["sketch", "notes"];
export function getPrefs(id) {
  try {
    const prefs = JSON.parse(localStorage.getItem("studio-" + id)) || {};
    const initial = prefs.slots || prefs.panels || defaultSlots;
    const slots = initial.filter((v) => Object.hasOwn(tools, v));
    if (initial.length && !slots.length) slots.push(...defaultSlots);
    delete prefs.panels;
    return { ...prefs, slots: [...new Set(slots)].slice(0, 2) };
  } catch {
    return { slots: defaultSlots };
  }
}
export function Rail({
  p,
  projects,
  go,
  show,
  expanded,
  setExpanded,
  mode,
  switchLayout,
  children,
}) {
  return (
    <aside className={"projectrail glass " + (expanded ? "expanded" : "")}>
      <button
        className="brand"
        title={expanded ? "Collapse projects" : "Expand projects"}
        onClick={() => setExpanded(!expanded)}
      >
        <Layers />
        {expanded && "Projects"}
      </button>
      <div className="railitems">
        {projects.map((a, i) => {
          let Icon = projectIcon(a.name);
          return (
            <button
              title={a.name}
              key={a.id}
              aria-current={a.id === p.id}
              onClick={() => go(a.id)}
              style={{ "--tint": a.tint || colors[i % colors.length] }}
            >
              <Icon />
              {expanded && <span>{a.name}</span>}
            </button>
          );
        })}
        <button title="New project" onClick={() => show("New project")}>
          <Plus />
          {expanded && "New project"}
        </button>
      </div>
      {children}
      <div className="railbottom">
        <Picker mode={mode} switchLayout={switchLayout} />
        <button title="Project settings" onClick={() => show("Workspace")}>
          <Settings2 />
          {expanded && "Settings"}
        </button>
      </div>
    </aside>
  );
}
export function Meter({ p, filter, choose }) {
  const { total, done, percent } = progress(p.tasks);
  const counts = stages.map(
    (_, i) => p.tasks.filter((t) => t.status === i).length,
  );
  return (
    <aside className="projecttitle">
      <button
        className="planring"
        title={
          filter === null ? "Show unfinished tasks" : "Clear status filter"
        }
        onClick={() => choose(filter === null ? "open" : null)}
        aria-pressed={filter === "open"}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="53" />
          <circle
            className="arc"
            cx="60"
            cy="60"
            r="53"
            pathLength="100"
            strokeDasharray={percent + " 100"}
            strokeLinecap={done ? "round" : "butt"}
          />
        </svg>
        <span>
          <strong aria-live="polite">{percent}%</strong>
          <small>
            {done} of {total} done
          </small>
        </span>
      </button>
      <div className="breakdown">
        {[2, 1, 0].map((i) => (
          <button
            key={i}
            className={"bucket s" + i}
            aria-pressed={filter === i}
            onClick={() => choose(filter === i ? null : i)}
            title={"Filter by " + stages[i]}
          >
            <i />
            {stages[i]}
            <b>{counts[i]}</b>
          </button>
        ))}
      </div>
    </aside>
  );
}
const starterLayouts = [
  { name: "Sketch", slots: defaultSlots },
  { name: "Scheduling", slots: ["calendar", "roadmap"] },
  { name: "Team review", slots: ["board", "team"] },
  { name: "Writing", slots: ["doc", "files"] },
  { name: "Development", slots: ["repo", "diagram"] },
];
function Layouts({ prefs, update, slots, change, close }) {
  const saved = prefs.layouts || [];
  const [remove, ask] = useState("");
  function store(e) {
    e.preventDefault();
    const name = e.target.elements.title.value.trim();
    if (!name) return;
    const current = {
      name,
      slots,
      split: prefs.split ?? 50,
      top: prefs.top ?? 52,
      list: !!prefs.list,
      compact: !!prefs.compact,
    };
    update({ layouts: [current, ...saved.filter((l) => l.name !== name)] });
    e.target.reset();
  }
  return (
    <>
      <form className="formline" onSubmit={store}>
        <input
          name="title"
          aria-label="Layout name"
          placeholder="Name this layout"
          required
          maxLength={48}
        />
        <button className="soft">Save current</button>
      </form>
      <div className="layoutslist scrollpane">
        {[...saved, ...starterLayouts].map(
          ({ name, slots: pair, ...dimensions }, i) => {
            const custom = i < saved.length;
            return (
              <div className="formline" key={name + custom}>
                <button
                  className="preset"
                  onClick={() => {
                    change(pair, undefined, {
                      top: 52,
                      split: 50,
                      ...dimensions,
                    });
                    close();
                  }}
                >
                  <span className="pairicons">
                    {pair.map((id) => {
                      const Icon = tools[id][1];
                      return <Icon key={id} />;
                    })}
                    {!pair.length && <ListChecks />}
                  </span>
                  <span>
                    {name}
                    <small>
                      {pair.map((id) => tools[id][0]).join(" + ") ||
                        "Plan only"}
                    </small>
                  </span>
                </button>
                {custom &&
                  (remove === name ? (
                    <>
                      <button onClick={() => ask("")}>Cancel</button>
                      <button
                        onClick={() => {
                          update({
                            layouts: saved.filter((l) => l.name !== name),
                          });
                          ask("");
                        }}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <button
                      title={"Remove layout " + name}
                      onClick={() => ask(name)}
                    >
                      <X />
                    </button>
                  ))}
              </div>
            );
          },
        )}
      </div>
    </>
  );
}
export function PanelChoice(props) {
  const { slots, change, side, setSide, close } = props;
  const [layouts, browse] = useState(false);
  function choose(v) {
    let next = [...slots];
    if (next.includes(v) && next[side] !== v && next.length === 2)
      next.reverse();
    else if (!next.includes(v)) next[Math.min(side, next.length)] = v;
    change(next, v);
    close();
  }
  return (
    <Dialog
      label="Panels"
      close={close}
      className="chooser"
      heading={layouts ? "Layouts" : "Panels"}
    >
      <div className="switchline">
        {layouts ? (
          <button onClick={() => browse(false)}>
            <PanelsTopLeft />
            Choose panels
          </button>
        ) : (
          <div className="segments">
            {["Left", "Right"].map((n, i) => (
              <button
                key={n}
                aria-pressed={side === i}
                onClick={() => setSide(i)}
              >
                {i === 0 ? <PanelLeft /> : <PanelRight />}
                {n}
              </button>
            ))}
          </div>
        )}
        {layouts ? (
          <small>Saved per project</small>
        ) : (
          <button onClick={() => browse(true)}>
            <Layers />
            Layouts
          </button>
        )}
      </div>
      {layouts ? (
        <Layouts {...props} />
      ) : (
        <>
          <div className="choicegrid">
            {Object.entries(tools).map(([v, [name, Icon, , text]]) => (
              <button
                key={v}
                aria-pressed={slots[side] === v}
                title={text}
                onClick={() => choose(v)}
              >
                <Icon />
                <span>{name}</span>
                {slots.includes(v) && <Check />}
              </button>
            ))}
          </div>
          <div className="switchline">
            <button
              onClick={() => {
                change(defaultSlots, undefined, { top: 52, split: 50 });
                close();
              }}
            >
              Reset panels
            </button>
            <button
              title="Swap panels"
              disabled={slots.length < 2}
              onClick={() => {
                change([...slots].reverse());
                close();
              }}
            >
              <ArrowLeftRight /> Swap
            </button>
            <button
              onClick={() => {
                change([]);
                close();
              }}
            >
              Plan only
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
export function Dialog({
  label,
  close,
  children,
  className = "",
  heading = label,
}) {
  const box = useRef();
  const onClose = useRef(close);
  onClose.current = close;
  useEffect(() => {
    const el = box.current,
      before = document.activeElement;
    const focusable = () =>
      Array.from(
        el.querySelectorAll(
          "input,button,textarea,select,a[href],[tabindex='0']",
        ),
      ).filter((n) => !n.disabled && n.getClientRects().length);
    (el.querySelector("[data-focus]") || focusable()[0] || el).focus();
    function trap(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose.current();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = focusable(),
        i = nodes.indexOf(document.activeElement);
      if (
        i < 0 ||
        (!e.shiftKey && i === nodes.length - 1) ||
        (e.shiftKey && i === 0)
      ) {
        e.preventDefault();
        nodes[e.shiftKey ? nodes.length - 1 : 0]?.focus();
      }
    }
    el.addEventListener("keydown", trap);
    return () => {
      el.removeEventListener("keydown", trap);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="studiosheetveil"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={"studiosheet glass " + className}
        ref={box}
        tabIndex={-1}
      >
        <div className="studiosheethead">
          <h2>{heading}</h2>
          <button title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function ToolWindow({
  id,
  index,
  zoom,
  focus,
  hide,
  pick,
  mobile,
  ...props
}) {
  const [name, Icon, Panel] = tools[id];
  return (
    <section
      className={
        "toolpanel glass " +
        id +
        (zoom === id ? " big" : "") +
        (mobile === id ? " currentpanel" : "")
      }
    >
      <div className="toolhead">
        <button
          className="toolname"
          title={"Change " + name + " panel"}
          onClick={() => pick(index)}
        >
          <Icon />
          <h2>{name}</h2>
          <ChevronDown />
        </button>
        <div className="spacer" />
        <button
          className="enlarge"
          title={(zoom === id ? "Restore " : "Expand ") + name}
          onClick={() => focus(zoom === id ? "" : id)}
        >
          {zoom === id ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button className="closepanel" title={"Hide " + name} onClick={hide}>
          <X />
        </button>
      </div>
      <React.Suspense fallback={<p>Opening…</p>}>
        <Panel {...props} />
      </React.Suspense>
    </section>
  );
}
export function Controls({ show, slots, tab, mobile, pick }) {
  return (
    <div className="panelstrip">
      <button
        className="mobileprojects"
        title="Projects"
        onClick={() => show("Projects")}
      >
        <Layers />
      </button>
      <button
        className="plantab"
        aria-pressed={mobile === "plan"}
        onClick={() => tab("plan")}
      >
        <ListChecks />
        Plan
      </button>
      {slots.map((v) => {
        const [name, Icon] = tools[v];
        return (
          <button
            className={"tooltab " + (mobile === v ? "now" : "")}
            title={name}
            key={v}
            onClick={() => tab(v)}
          >
            <Icon />
            <span>{name}</span>
          </button>
        );
      })}
      <button
        title="Customize panels"
        onClick={() =>
          pick(slots.length === 1 ? 1 : Math.max(0, slots.indexOf(mobile)))
        }
      >
        <PanelsTopLeft />
        <span>Panels</span>
      </button>
      <button
        className="mobileprefs"
        title="Settings"
        onClick={() => show("Workspace")}
      >
        <Settings2 />
      </button>
    </div>
  );
}
