import React, { useEffect, useRef, useState } from "react";
import { Layers, Plus, Settings2, SlidersHorizontal } from "lucide-react";
import { ProjectSettings } from "./Sheets";
import { Ring } from "./Plan";
import { LiveProvider } from "./sync/live.jsx";
import Dock from "./panels/Dock";
import useNarrow from "./panels/useNarrow";
import { capture, sectionsOf } from "./model";
import {
  ImportDialog,
  NewProject,
  NewProjectDialog,
  PasteDialog,
  ProjectsDialog,
  Rail,
  Share,
  AccountButton,
  ShortcutsDialog,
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

function Header({ p, update, sync, share, user, self, rename, manage, settings }) {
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
      {sync && share && <Share key={p.id} {...{ p, update, sync, share, user, self, rename, manage }} />}
      <button className="gear" title="Project settings" aria-label="Project settings" onClick={settings}>
        <Settings2 />
      </button>
    </div>
  );
}

function First({ create, projects, update, select, setup, user, self, rename }) {
  const archived = projects.filter((a) => a.archived);
  return (
    <main className="first">
      <div className="welcomeaccount"><AccountButton {...{ user, self, rename }} /></div>
      <section className="glass welcome">
        <h1>What are you making?</h1>
        <p>Name it, then split it into parts.</p>
        <NewProject create={create} autoFocus />
        <button className="setup" onClick={setup}>
          <SlidersHorizontal />
          Icon, colour and parts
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
  const { p, patch, say, update, self } = props;
  const member = p?.members?.find(m => m.id === self.id || (self.email && self.email === m.email));
  const me = { id: self.id, name: self.name || "Guest", color: member?.color || self.color || "var(--accent)" };
  const narrow = useNarrow();
  const [layout, setLayout] = useState(() => {
    try {
      return { top: 52, ...JSON.parse(localStorage[layoutKey]) };
    } catch {
      return { top: 52 };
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
  // Say when someone opens the shared project, once per person per visit.
  const met = useRef(null);
  const peers = props.sync?.peers;
  useEffect(() => {
    if (!peers) return;
    if (!met.current || met.current.id !== p?.id) {
      met.current = { id: p?.id, at: Date.now(), seen: new Set(peers.map(x => x.id)) };
      return;
    }
    const fresh = peers.filter(x => !met.current.seen.has(x.id));
    for (const x of fresh) met.current.seen.add(x.id);
    // People already here when you opened the project didn't just join.
    if (Date.now() - met.current.at < 6000) return;
    if (fresh.length === 1) say(fresh[0].name + " joined");
    else if (fresh.length > 1) say(fresh.length + " people joined");
  }, [peers, p?.id]);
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

  return (
    <main
      className="studio"
      style={{
        "--tint": p.tint || accents[0],
        "--canvas": canvas,
        "--top": layout.top + "%",
      }}
    >
      {!narrow && (
        <Rail {...props} show={show} />
      )}
      <div className="stage" {...canvasBackdrop(p.backdrop)}>
        <LiveProvider key={p.id} id={p.id} active={props.sync?.status === "live"} me={me}>
          <Dock
            p={p}
            patch={patch}
            say={say}
            narrow={narrow}
            quick={quick}
            peers={props.sync?.peers}
            setViewing={props.sync?.setViewing}
            head={<Header p={p} update={update} sync={props.sync} share={props.share}
              user={props.user} self={props.self} rename={props.rename} manage={() => show("Settings/People")}
              settings={() => show("Settings")} />}
            split={
              <Split
                vertical
                label="Resize plan"
                value={layout.top}
                reset={52}
                set={set("top", 30, 75)}
              />
            }
          />
        </LiveProvider>
      </div>
      <nav className="phonebar glass">
        <button onClick={props.goHome}>
          <Layers />
          Projects
        </button>
        <button
          className="plus"
          title="Add a task"
          aria-label="Add a task"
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
      {modal.startsWith("Settings") && (
        <ProjectSettings
          {...dialog}
          paste={paste}
          tab={modal.split("/")[1]}
          resetLayout={() => setLayout({ top: 52 })}
        />
      )}
      {modal === "Paste tasks" && <PasteDialog {...dialog} paste={paste} />}
      {modal === "Shortcuts" && <ShortcutsDialog {...dialog} />}
      {modal === "New project" && <NewProjectDialog {...dialog} />}
      {modal === "Import project" && <ImportDialog {...dialog} />}
    </main>
  );
}
