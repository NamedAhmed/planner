import React, { useEffect, useRef, useState } from "react";
import { Ellipsis, Layers, Maximize2, Plus, X } from "lucide-react";
import Plan, { Ring } from "./Plan";
import Notes from "./Notes";
import Sketch from "./Sketch";
import { capture, convertLine, sectionsOf, uid } from "./model";
import {
  ImportDialog,
  NewProject,
  NewProjectDialog,
  PasteDialog,
  ProjectsDialog,
  Rail,
  SettingsDialog,
  ToolsDialog,
  colors as accents,
} from "./Shell";

const layoutKey = "planner-layout";

function useNarrow() {
  const query = "(max-width: 800px)";
  const [narrow, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query),
      change = () => set(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  return narrow;
}

function Split({ vertical = false, value, set, reset, label }) {
  const drag = useRef(null);
  return (
    <div
      className={"split" + (vertical ? " vertical" : "")}
      title={label}
      role="separator"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-orientation={vertical ? "horizontal" : "vertical"}
      tabIndex={0}
      onDoubleClick={() => set(reset)}
      onKeyDown={(e) => {
        if (!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        set(value + (["ArrowUp", "ArrowLeft"].includes(e.key) ? -3 : 3));
      }}
      onPointerDown={(e) => {
        const r = e.currentTarget.parentElement.getBoundingClientRect();
        drag.current = {
          start: vertical ? e.clientY : e.clientX,
          size: vertical ? r.height : r.width,
          value,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d)
          set(
            d.value +
              (100 * ((vertical ? e.clientY : e.clientX) - d.start)) / d.size,
          );
      }}
      onLostPointerCapture={() => (drag.current = null)}
    >
      <i />
    </div>
  );
}

function Thumbnail({ p, open }) {
  const labels = p.sketchLabels || [];
  return (
    <button className="thumb" title="Open whiteboard" onClick={open}>
      <svg viewBox="0 0 900 460" aria-hidden="true">
        {p.lines.map((line, i) => (
          <polyline
            key={i}
            points={line}
            fill="none"
            stroke={p.inkColors?.[i] || "#82cfff"}
            strokeWidth="6"
            strokeLinecap="round"
          />
        ))}
        {labels.map((a, i) => (
          <text key={i} x={a.x} y={a.y} fill={a.color} fontSize="26">
            {a.text}
          </text>
        ))}
      </svg>
      {!p.lines.length && !labels.length && <span>Tap to sketch</span>}
      <Maximize2 />
    </button>
  );
}

function Header({ p, update, tools }) {
  const [naming, name] = useState(false);
  return (
    <div className="planhead">
      <Ring tasks={p.tasks} />
      <div className="title">
        {naming ? (
          <input
            className="nameinput"
            aria-label="Project name"
            defaultValue={p.name}
            autoFocus
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v) update(p.id, { name: v });
              name(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.target.blur();
              if (e.key === "Escape") {
                e.target.value = p.name;
                e.target.blur();
              }
            }}
          />
        ) : (
          <h1>
            <button title="Rename project" onClick={() => name(true)}>
              {p.name}
            </button>
          </h1>
        )}
      </div>
      <div className="spacer" />
      <button className="gear" title="Tools" onClick={tools}>
        <Ellipsis />
      </button>
    </div>
  );
}

function First({ create, projects, update, select }) {
  const archived = projects.filter((a) => a.archived);
  return (
    <main className="first">
      <section className="glass welcome">
        <h1>What are you making?</h1>
        <p>Name it, then split it into parts.</p>
        <NewProject create={create} autoFocus />
        {archived.length > 0 && (
          <div className="archived">
            <small>Archived</small>
            {archived.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  update(a.id, { archived: false });
                  select(a.id);
                }}
              >
                {a.name}
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default function Studio(props) {
  const { p, patch, say, update } = props;
  const narrow = useNarrow();
  const [layout, setLayout] = useState(() => {
    try {
      return { top: 52, split: 50, ...JSON.parse(localStorage[layoutKey]) };
    } catch {
      return { top: 52, split: 50 };
    }
  });
  const [modal, show] = useState("");
  const [board, openBoard] = useState(false);
  const quick = useRef(null);
  useEffect(() => {
    localStorage[layoutKey] = JSON.stringify(layout);
  }, [layout]);
  useEffect(() => {
    show("");
  }, [p?.id]);
  if (!p) return <First {...props} />;
  const set = (key, min, max) => (v) =>
    setLayout((l) => ({ ...l, [key]: Math.max(min, Math.min(max, v)) }));

  function findTask(title, reveal) {
    const t = p.tasks.find(
      (a) => a.title.toLowerCase() === title.trim().toLowerCase(),
    );
    if (t && reveal) {
      const el = document.querySelector(`[data-task="${t.id}"]`);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      el?.classList.add("flash");
      setTimeout(() => el?.classList.remove("flash"), 1200);
    }
    return t;
  }
  function toTask(index) {
    const sections = sectionsOf(p);
    const r = convertLine(p.note || "", index, sections, sections[0]);
    if (!r) return;
    patch({
      note: r.text,
      tasks: [...p.tasks, { id: uid(), title: r.title, tag: r.section, status: 0 }],
      sections: sections.includes(r.section)
        ? sections
        : [...sections, r.section],
    });
    say("Added to " + r.section);
  }

  function paste(text) {
    const sections = sectionsOf(p);
    const items = capture(p, text, sections[0]);
    if (!items.length) return;
    patch({
      tasks: [...p.tasks, ...items],
      sections: [...new Set([...sections, ...items.map((t) => t.tag)])],
    });
    say(items.length + (items.length === 1 ? " task added" : " tasks added"));
  }
  const close = () => show("");
  const dialog = { ...props, show, close };

  const whiteboard = (
    <Sketch {...props} hint="Sketch an idea, or drop an image here" />
  );
  return (
    <main
      className="studio"
      style={{
        "--accent": p.tint || accents[0],
        "--top": layout.top + "%",
        "--split": layout.split + "%",
      }}
    >
      {!narrow && (
        <Rail
          {...props}
          show={show}
          expanded={!!layout.expanded}
          setExpanded={(expanded) => setLayout((l) => ({ ...l, expanded }))}
        />
      )}
      <div className="stage">
        <section className="plan glass">
          <Header p={p} update={update} tools={() => show("Tools")} />
          <Plan p={p} patch={patch} say={say} quick={quick} />
        </section>
        {!narrow && (
          <Split
            vertical
            label="Resize plan"
            value={layout.top}
            reset={52}
            set={set("top", 30, 75)}
          />
        )}
        <div className="dock">
          <section className="panel boardpanel glass">
            <h2>Whiteboard</h2>
            {narrow ? (
              <Thumbnail p={p} open={() => openBoard(true)} />
            ) : (
              whiteboard
            )}
          </section>
          {!narrow && (
            <Split
              label="Resize whiteboard and notes"
              value={layout.split}
              reset={50}
              set={set("split", 25, 75)}
            />
          )}
          <section className="panel notespanel glass">
            <h2>Notes</h2>
            <Notes
              p={p}
              patchNote={(note) => patch({ note })}
              toTask={toTask}
              findTask={findTask}
            />
          </section>
        </div>
      </div>
      {narrow && board && (
        <div className="boardfull">
          <section className="panel glass">
            <div className="boardhead">
              <h2>Whiteboard</h2>
              <button title="Close whiteboard" onClick={() => openBoard(false)}>
                <X />
              </button>
            </div>
            {whiteboard}
          </section>
        </div>
      )}
      <nav className="phonebar glass">
        <button onClick={() => show("Projects")}>
          <Layers />
          Projects
        </button>
        <button
          className="plus"
          title="Quick add"
          onClick={() => {
            scrollTo({ top: 0, behavior: "smooth" });
            quick.current?.focus();
          }}
        >
          <Plus />
        </button>
      </nav>
      {modal === "Projects" && <ProjectsDialog {...dialog} />}
      {modal === "Settings" && (
        <SettingsDialog
          {...dialog}
          resetLayout={() => setLayout({ top: 52, split: 50 })}
        />
      )}
      {modal === "Tools" && (
        <ToolsDialog
          {...dialog}
          newTask={() => {
            scrollTo({ top: 0, behavior: "smooth" });
            quick.current?.focus();
          }}
        />
      )}
      {modal === "Paste tasks" && <PasteDialog {...dialog} paste={paste} />}
      {modal === "New project" && <NewProjectDialog {...dialog} />}
      {modal === "Import project" && <ImportDialog {...dialog} />}
    </main>
  );
}
