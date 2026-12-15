import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  Layers,
  Plus,
  Settings2,
  Share2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { syncEnabled } from "./sync/client";
import { newProject, progress, sectionsOf, uid } from "./model";
import { exportProject, importProject } from "./transfer";
import { ProjectIcon } from "./icons";
import "./shell.css";

import {
  AccentPicker,
  BackgroundPicker,
  FeatureToggles,
  IconGrid,
  PanelsEditor,
  Preview,
  colors,
  defaultFeatures,
} from "./editors";

export { colors };

/** Modal sheet: traps focus, closes on Escape or a click outside. */
export function Dialog({ label, close, children, className = "" }) {
  const box = useRef();
  const onClose = useRef(close);
  onClose.current = close;
  useEffect(() => {
    const el = box.current,
      before = document.activeElement;
    const focusable = () =>
      [...el.querySelectorAll("input,button,textarea,select,a[href]")].filter(
        (n) => !n.disabled && n.getClientRects().length,
      );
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
      className="sheetveil"
      onMouseDown={(e) => e.currentTarget === e.target && close()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={"sheet glass " + className}
        ref={box}
        tabIndex={-1}
      >
        <div className="sheethead">
          <h2>{label}</h2>
          <button title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function NewProject({ create, placeholder = "Project name", autoFocus }) {
  return (
    <input
      className="newproject"
      name="project"
      aria-label="New project name"
      placeholder={placeholder}
      autoFocus={autoFocus}
      maxLength={80}
      onKeyDown={(e) => {
        const v = e.target.value.trim();
        if (e.key === "Enter" && v) {
          create(v);
          e.target.value = "";
        }
      }}
    />
  );
}

/** The icon rail: project switching on top, settings at the bottom. */
export function Rail({ p, projects, select, show, expanded, setExpanded }) {
  const active = projects.filter((a) => !a.archived);
  return (
    <aside className={"rail glass" + (expanded ? " expanded" : "")}>
      <button
        className="brand"
        title={expanded ? "Collapse projects" : "Expand projects"}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <Layers />
        {expanded && "Projects"}
      </button>
      <nav>
        {active.map((a, i) => {
          return (
            <button
              key={a.id}
              title={a.name}
              aria-current={a.id === p.id}
              style={{ "--tint": a.tint || colors[i % colors.length] }}
              onClick={() => select(a.id)}
            >
              <ProjectIcon name={a.icon} />
              {expanded && <span>{a.name}</span>}
            </button>
          );
        })}
        <button title="New project" onClick={() => show("New project")}>
          <Plus />
          {expanded && "New project"}
        </button>
      </nav>
      <div className="railbottom">
        <button title="Project settings" onClick={() => show("Settings")}>
          <Settings2 />
          {expanded && "Settings"}
        </button>
      </div>
    </aside>
  );
}

export function ProjectsDialog({ p, projects, update, select, show, close }) {
  const [q, filter] = useState(""),
    [archived, view] = useState(false);
  const active = projects.filter((a) => !a.archived),
    archive = projects.filter((a) => a.archived);
  const rows = (archived ? archive : active).filter((a) =>
    a.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Dialog label={archived ? "Archived" : "Projects"} close={close}>
      {(active.length > 4 || q) && (
        <input
          data-focus
          className="field"
          type="search"
          aria-label="Find a project"
          placeholder="Find a project…"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
      )}
      <div className="optionslist">
        {rows.map((a, i) => {
          return (
            <div className="projectentry" key={a.id}>
              <button
                aria-current={a.id === p?.id}
                onClick={() => {
                  if (archived) update(a.id, { archived: false });
                  select(a.id);
                  close();
                }}
              >
                <ProjectIcon name={a.icon} style={{ color: a.tint || colors[i % colors.length] }} />
                <span>{a.name}</span>
                <small>{progress(a.tasks).percent}%</small>
              </button>
              {archived && (
                <button
                  title={"Restore " + a.name}
                  onClick={() => {
                    update(a.id, { archived: false });
                    if (archive.length === 1) view(false);
                  }}
                >
                  <ArchiveRestore />
                </button>
              )}
            </div>
          );
        })}
        {!rows.length && <p>No matching projects.</p>}
      </div>
      <div className="switchline">
        {(archive.length > 0 || archived) && (
          <button
            onClick={() => {
              filter("");
              view(!archived);
            }}
          >
            {archived ? <Layers /> : <Archive />}
            {archived ? "Active" : "Archived"}
          </button>
        )}
        <div className="spacer" />
        <button className="primary" onClick={() => show("New project")}>
          <Plus />
          New project
        </button>
      </div>
    </Dialog>
  );
}

export function SettingsDialog({ p, update, add, remove, say, show, close, resetLayout }) {
  const [tab, choose] = useState("General");
  const [confirm, ask] = useState("");
  const [draft, type] = useState(p.name);
  const members = p.members || [];
  const set = (obj) => update(p.id, obj);
  const setMembers = (list, extra = {}) => set({ members: list, ...extra });
  function duplicate(template) {
    add(
      template
        ? {
            ...newProject(p.name + " template", p),
            sections: sectionsOf(p),
          }
        : { ...structuredClone(p), id: uid(), name: p.name + " copy" },
    );
    close();
  }
  const tabs = ["General", "Look", "Panels", "Features", "People", "Data"];
  return (
    <Dialog label="Settings" close={close} className="settings">
      <div className="segments" role="tablist">
        {tabs.map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={tab === g}
            onClick={() => choose(g)}
          >
            {g}
          </button>
        ))}
      </div>
      {tab === "General" && (
        <>
          <label>
            Project name
            <input
              className="field"
              name="name"
              value={draft}
              maxLength={80}
              onChange={(e) => {
                type(e.target.value);
                if (e.target.value.trim()) set({ name: e.target.value.trim() });
              }}
              onBlur={() => type(p.name)}
            />
          </label>
          <span className="group">Icon</span>
          <IconGrid value={p.icon} onChange={(icon) => set({ icon })} />
        </>
      )}
      {tab === "Look" && (
        <>
          <span className="group">Accent</span>
          <AccentPicker value={p.tint || colors[0]} onChange={(tint) => set({ tint })} />
          <span className="group">Background</span>
          <BackgroundPicker value={p.bg} onChange={(bg) => set({ bg })} />
          <div className="switchline">
            <div className="spacer" />
            <button
              onClick={() => {
                set({ tint: colors[0], bg: "#000000" });
                resetLayout();
              }}
            >
              Reset look and layout
            </button>
          </div>
        </>
      )}
      {tab === "Panels" && (
        <PanelsEditor value={p} onChange={set} />
      )}
      {tab === "Features" && (
        <FeatureToggles
          value={{ ...defaultFeatures, ...p.features }}
          onChange={(features) => set({ features })}
        />
      )}
      {tab === "People" && (
        <div className="people">
          {!syncEnabled && <small className="note">Sharing is off. Add the Supabase keys to turn it on (docs/sync.md).</small>}
          {members.map((m) => (
            <div className="person" key={m.id}>
              <label className="dot" title={"Color for " + m.name} style={{ background: m.color }}>
                <input
                  type="color"
                  aria-label={"Color for " + m.name}
                  value={m.color}
                  onChange={(e) =>
                    setMembers(members.map((a) => (a.id === m.id ? { ...a, color: e.target.value } : a)))
                  }
                />
              </label>
              <input
                className="field"
                aria-label={"Name of " + m.name}
                defaultValue={m.name}
                maxLength={40}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (!name) e.target.value = m.name;
                  else if (name !== m.name)
                    setMembers(members.map((a) => (a.id === m.id ? { ...a, name } : a)));
                }}
                onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
              />
              <button
                title={"Remove " + m.name}
                onClick={() =>
                  setMembers(
                    members.filter((a) => a.id !== m.id),
                    {
                      tasks: p.tasks.map((t) =>
                        t.assignee === m.id ? { ...t, assignee: "" } : t,
                      ),
                    },
                  )
                }
              >
                <X />
              </button>
            </div>
          ))}
          <input
            className="field"
            aria-label="Add a person"
            placeholder="+ Add a person"
            maxLength={40}
            onKeyDown={(e) => {
              const name = e.target.value.trim();
              if (e.key !== "Enter" || !name || e.nativeEvent.isComposing) return;
              setMembers([
                ...members,
                { id: uid(), name, color: colors[members.length % colors.length] },
              ]);
              e.target.value = "";
            }}
          />
        </div>
      )}
      {tab === "Data" && (
        <>
          <div className="optionslist">
            <button onClick={() => exportProject(p)}>
              <Download />
              Export project file
            </button>
            <button onClick={() => show("Import project")}>
              <Upload />
              Import a project
            </button>
            <button onClick={() => duplicate(false)}>
              <Copy />
              Duplicate project
            </button>
            <button onClick={() => duplicate(true)}>
              <FilePlus2 />
              Reuse sections
            </button>
          </div>
          {confirm ? (
            <div className="switchline">
              <span>
                {confirm === "delete" ? "Delete" : "Archive"} “{p.name}”?
              </span>
              <div className="spacer" />
              <button onClick={() => ask("")}>Cancel</button>
              <button
                className="danger"
                onClick={() => {
                  if (confirm === "delete") remove(p.id);
                  else update(p.id, { archived: true });
                  say(confirm === "delete" ? "Project deleted" : "Archived");
                  close();
                }}
              >
                {confirm === "delete" ? "Delete" : "Archive"}
              </button>
            </div>
          ) : (
            <div className="optionslist">
              <button onClick={() => ask("archive")}>
                <Archive />
                Archive project
              </button>
              <button className="danger" onClick={() => ask("delete")}>
                <Trash2 />
                Delete project
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
export function ToolsDialog({ show, close, newTask, share }) {
  return (
    <Dialog label="Tools" close={close}>
      <div className="optionslist">
        <button
          onClick={() => {
            close();
            newTask();
          }}
        >
          <Plus />
          New task
        </button>
        <button onClick={() => show("Paste tasks")}>
          <ClipboardList />
          Paste tasks
        </button>
        <button onClick={() => show("Projects")}>
          <Layers />
          Projects
        </button>
        {syncEnabled && share && (
          <button
            onClick={() => {
              close();
              share();
            }}
          >
            <Share2 />
            Share
          </button>
        )}
        <button onClick={() => show("Settings")}>
          <Settings2 />
          Project settings
        </button>
      </div>
    </Dialog>
  );
}

export function PasteDialog({ paste, close }) {
  return (
    <Dialog label="Paste tasks" close={close}>
      <form
        className="stackform"
        onSubmit={(e) => {
          e.preventDefault();
          paste(e.target.elements.batch.value);
          close();
        }}
      >
        <textarea
          data-focus
          className="field"
          name="batch"
          rows="7"
          required
          aria-label="Tasks, one per line"
        />
        <div className="switchline">
          <div className="spacer" />
          <button className="primary">Add tasks</button>
        </div>
      </form>
    </Dialog>
  );
}

export function NewProjectDialog({ create, show, close }) {
  const [draft, set] = useState({
    name: "",
    icon: "Folder",
    tint: colors[0],
    bg: "#000000",
    panels: ["sketch", "doc"],
    enabled: undefined,
    features: { ...defaultFeatures },
  });
  const [people, setPeople] = useState("");
  const patch = (obj) => set((d) => ({ ...d, ...obj }));
  const names = people
    .split(/[,\n]/)
    .map((n) => n.trim())
    .filter(Boolean);
  const members = names.map((name, i) => ({ id: uid(), name, color: colors[i % colors.length] }));
  return (
    <Dialog label="New project" close={close} className="wide">
      <form
        className="stackform newform"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim()) return;
          create({ ...draft, name: draft.name.trim(), members });
          close();
        }}
      >
        <Preview p={draft} />
        <input
          data-focus
          className="field"
          aria-label="Project name"
          name="name"
          placeholder="Project name"
          maxLength={80}
          required
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <span className="group">Icon</span>
        <IconGrid value={draft.icon} onChange={(icon) => patch({ icon })} />
        <span className="group">Accent</span>
        <AccentPicker value={draft.tint} onChange={(tint) => patch({ tint })} />
        <span className="group">Background</span>
        <BackgroundPicker value={draft.bg} onChange={(bg) => patch({ bg })} />
        <span className="group">Panels</span>
        <PanelsEditor value={draft} onChange={patch} />
        <span className="group">Features</span>
        <FeatureToggles value={draft.features} onChange={(features) => patch({ features })} />
        <label>
          People (optional, comma separated)
          <input
            className="field"
            name="people"
            placeholder="Maya, Sam"
            value={people}
            onChange={(e) => setPeople(e.target.value)}
          />
        </label>
        <div className="switchline sticky">
          <button type="button" onClick={() => show("Import project")}>
            <Upload />
            Import
          </button>
          <div className="spacer" />
          <button className="primary">Create project</button>
        </div>
      </form>
    </Dialog>
  );
}
export function ImportDialog({ add, say, close }) {
  const [error, report] = useState("");
  return (
    <Dialog label="Import project" close={close}>
      <p>Open a Planner JSON file as a separate project.</p>
      <input
        type="file"
        accept=".json,application/json"
        aria-label="Project file"
        onChange={async (e) => {
          const f = e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            if (f.size > 5000000) throw new Error("too large");
            add(importProject(JSON.parse(await f.text())));
            say("Project imported");
            close();
          } catch {
            report(
              "Couldn’t read that file. Choose a valid Planner project under 5 MB.",
            );
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}

/** Opening a share link: ask for a name, nothing else. */
export function JoinDialog({ name: initial, accept, decline }) {
  const [name, type] = useState(initial || "");
  const ok = name.trim().length > 0;
  return (
    <Dialog label="Join project" close={decline}>
      <form
        className="joinform"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) accept(name.trim());
        }}
      >
        <p>Someone shared a project with you. What should they call you?</p>
        <input
          className="field"
          aria-label="Your name"
          placeholder="Your name"
          maxLength={40}
          data-focus
          value={name}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary" disabled={!ok}>
          Open project
        </button>
      </form>
    </Dialog>
  );
}
