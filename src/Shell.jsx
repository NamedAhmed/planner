import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Gamepad2,
  Globe,
  GraduationCap,
  Layers,
  Plus,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { newProject, progress, sectionsOf, uid } from "./model";
import { exportProject, importProject } from "./transfer";

export const colors = ["#5eb8ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];

export function projectIcon(name) {
  return /game/i.test(name)
    ? Gamepad2
    : /physics|school|talk|presentation/i.test(name)
      ? GraduationCap
      : /portfolio|site|web/i.test(name)
        ? Globe
        : FolderOpen;
}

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
          const Icon = projectIcon(a.name);
          return (
            <button
              key={a.id}
              title={a.name}
              aria-current={a.id === p.id}
              style={{ "--tint": a.tint || colors[i % colors.length] }}
              onClick={() => select(a.id)}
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
          const Icon = projectIcon(a.name);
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
                <Icon style={{ color: a.tint || colors[i % colors.length] }} />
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

export function SettingsDialog({
  p,
  update,
  add,
  remove,
  say,
  show,
  close,
  resetLayout,
}) {
  const [tab, choose] = useState("Project");
  const [name, type] = useState(p.name);
  const [confirm, ask] = useState("");
  const accent = p.tint || colors[0];
  function duplicate(template) {
    add(
      template
        ? {
            ...newProject(p.name + " template"),
            sections: sectionsOf(p),
            tint: p.tint,
          }
        : { ...structuredClone(p), id: uid(), name: p.name + " copy" },
    );
    close();
  }
  return (
    <Dialog label="Settings" close={close} className="settings">
      <div className="segments" role="tablist">
        {["Project", "Display", "Data"].map((g) => (
          <button
            key={g}
            role="tab"
            aria-selected={tab === g}
            aria-pressed={tab === g}
            onClick={() => choose(g)}
          >
            {g}
          </button>
        ))}
      </div>
      {tab === "Project" && (
        <form
          className="stackform"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            update(p.id, { name: name.trim() });
            close();
          }}
        >
          <label>
            Project name
            <input
              className="field"
              name="name"
              value={name}
              required
              maxLength={80}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <div className="switchline">
            <div className="spacer" />
            <button className="primary">Save</button>
          </div>
        </form>
      )}
      {tab === "Display" && (
        <>
          <div className="switchline">
            <span>Accent</span>
            <div className="swatches">
              {colors.map((c) => (
                <button
                  key={c}
                  title={"Accent " + c}
                  style={{ background: c }}
                  aria-pressed={accent === c}
                  onClick={() => update(p.id, { tint: c })}
                >
                  {accent === c && <Check />}
                </button>
              ))}
              <label title="Custom accent" className="customswatch">
                <input
                  type="color"
                  aria-label="Custom accent"
                  value={accent}
                  onChange={(e) => update(p.id, { tint: e.target.value })}
                />
              </label>
            </div>
          </div>
          <div className="switchline">
            <div className="spacer" />
            <button
              onClick={() => {
                update(p.id, { tint: colors[0] });
                resetLayout();
              }}
            >
              Reset display
            </button>
          </div>
        </>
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

export function ToolsDialog({ show, close, newTask }) {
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
  return (
    <Dialog label="New project" close={close}>
      <form
        className="stackform"
        onSubmit={(e) => {
          e.preventDefault();
          const name = e.target.elements.name.value.trim();
          if (name) {
            create(name);
            close();
          }
        }}
      >
        <input
          data-focus
          className="field"
          aria-label="Project name"
          name="name"
          placeholder="Project name"
          maxLength={80}
          required
        />
        <div className="switchline">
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
