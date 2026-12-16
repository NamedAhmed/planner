import React, { useEffect, useRef, useState } from "react";
import { Ellipsis, Layers, Plus, SlidersHorizontal } from "lucide-react";
import Plan, { Ring } from "./Plan";
import Slot from "./panels/Slot";
import { setSlot, slotsOf } from "./panels/registry";
import useNarrow from "./panels/useNarrow";
import { capture, sectionsOf } from "./model";
import {
  ImportDialog,
  NewProject,
  NewProjectDialog,
  PasteDialog,
  ProjectsDialog,
  Rail,
  SettingsDialog,
  Share,
  ToolsDialog,
  JoinDialog,
  canvasBackdrop,
  colors as accents,
} from "./Shell";

const layoutKey = "planner-layout";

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

function Header({ p, update, tools, sync, share }) {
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
      {sync && share && <Share key={p.id} {...{ p, update, sync, share }} />}
      <button className="gear" title="Tools" onClick={tools}>
        <Ellipsis />
      </button>
    </div>
  );
}

function First({ create, projects, update, select, setup }) {
  const archived = projects.filter((a) => a.archived);
  return (
    <main className="first">
      <section className="glass welcome">
        <h1>What are you making?</h1>
        <p>Name it, then split it into parts.</p>
        <NewProject create={create} autoFocus />
        <button className="setup" onClick={setup}>
          <SlidersHorizontal />
          Set up with options
        </button>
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
  const quick = useRef(null);
  useEffect(() => {
    localStorage[layoutKey] = JSON.stringify(layout);
  }, [layout]);
  useEffect(() => {
    show("");
  }, [p?.id]);
  const canvas = p?.bg && p.bg !== "#000000" ? p.bg : "var(--bg)";
  useEffect(() => {
    // Match the exposed canvas during overscroll, then restore the personal theme.
    document.body.style.background = canvas;
    return () => document.body.style.removeProperty("background");
  }, [canvas]);
  if (!p)
    return (
      <>
        <First {...props} setup={() => show("New project")} />
        {props.join && <JoinDialog {...props.join} />}
        {modal === "New project" && (
          <NewProjectDialog {...props} show={show} close={() => show("")} />
        )}
      </>
    );
  const set = (key, min, max) => (v) =>
    setLayout((l) => ({ ...l, [key]: Math.max(min, Math.min(max, v)) }));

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

  const [left, right] = slotsOf(p);
  const slotProps = { p, patch, say };
  return (
    <main
      className="studio"
      style={{
        "--tint": p.tint || accents[0],
        "--canvas": canvas,
        "--top": layout.top + "%",
        "--split": layout.split + "%",
      }}
    >
      {!narrow && (
        <Rail {...props} show={show} />
      )}
      <div className="stage" {...canvasBackdrop(p.backdrop)}>
        <section className="plan glass">
          <Header p={p} update={update} tools={() => show("Tools")} sync={props.sync} share={props.share} />
          <Plan p={p} patch={patch} say={say} quick={quick} peers={props.sync?.peers} setViewing={props.sync?.setViewing} />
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
          <Slot key={p.id + "-0"} id={left} {...slotProps} onPick={(id, change) => patch({ ...setSlot(p, 0, id), ...change })} />
          {!narrow && (
            <Split
              label="Resize panels"
              value={layout.split}
              reset={50}
              set={set("split", 25, 75)}
            />
          )}
          <Slot key={p.id + "-1"} id={right} {...slotProps} onPick={(id, change) => patch({ ...setSlot(p, 1, id), ...change })} />
        </div>
      </div>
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
      {props.join && <JoinDialog {...props.join} />}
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
          share={props.share}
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
