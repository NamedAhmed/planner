import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { themes } from "./appearance";
import { AppearancePanel } from "./AppearancePanel";
import {
  Archive,
  ArchiveRestore,
  Check,
  CloudOff,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  House,
  Link2,
  Layers,
  Palette,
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

import { BackgroundSwatches, ProjectFields, People, colors, withEmails } from "./editors";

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

export const WelcomeDraft = React.createContext(null);

export const ThemeContext = React.createContext(null);
export { themes };

function ThemePicker({ value, onChange } = {}) {
  const personal = React.useContext(ThemeContext);
  const choice = value ?? personal.choice;
  const select = onChange ?? personal.select;
  return (
    <div className="themechoices" role="group" aria-label={onChange ? "Project theme" : "Personal theme"}>
      {Object.entries(themes).map(([id, name]) => (
        <button type="button" key={id} aria-pressed={id === choice} onClick={() => select(id)}
          title={id === "system" ? "Follow system appearance" : name}>
          <i data-theme={id} aria-hidden="true">
            <b data-theme={id === "system" ? "ember" : undefined} />
            <b data-theme={id === "system" ? "light" : undefined} />
          </i>
          {name}
          {id === choice && <Check aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

function AppearanceButton({ rail }) {
  const [open, toggle] = useState(false);
  return (
    <>
      <button title="Appearance" aria-label="Appearance" onClick={() => toggle(true)}>
        <Palette />{rail && <span>Theme</span>}
      </button>
      {open && createPortal(
        <Dialog label="Appearance" close={() => toggle(false)} className="settings">
          <AppearancePanel picker={<ThemePicker />} />
        </Dialog>, document.body
      )}
    </>
  );
}

// Only local raster data is allowed here. Imported projects can't load remote URLs.
export function canvasBackdrop(value) {
  if (value === "dots" || value === "grid") return { "data-backdrop": value };
  if (typeof value === "string" && /^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/]+=*$/.test(value)) {
    return { "data-backdrop": "image", style: { "--picture": 'url("' + value + '")' } };
  }
  return {};
}

async function readBackdrop(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Bound the inline image so a photo doesn't fill the local project cache.
  for (const quality of [0.78, 0.55, 0.32]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length < 240000 && data.startsWith("data:image/jpeg;")) return data;
  }
  throw new Error("Photo too large");
}

function Look({ p, patch }) {
  const file = useRef();
  const [error, fail] = useState("");
  const [busy, loading] = useState(false);
  const backdrop = React.useMemo(() => canvasBackdrop(p.backdrop), [p.backdrop]);
  const current = backdrop["data-backdrop"] || "none";
  async function upload(e) {
    const photo = e.target.files[0];
    if (!photo) return;
    e.target.value = "";
    fail("");
    loading(true);
    try {
      const data = await readBackdrop(photo);
      if (file.current) patch({ backdrop: data });
    } catch {
      fail("Couldn't use this image. Try a smaller JPEG or PNG.");
    } finally {
      loading(false);
    }
  }
  return (
    <div className="look">
      <h3>Appearance</h3>
      <AppearancePanel picker={<ThemePicker />} />
      <h3>Project canvas</h3>
      <BackgroundSwatches p={p} patch={patch} />
      <div className="backdrops" role="group" aria-label="Backdrop">
        {["none", "dots", "grid", "image"].map(id => (
          <button key={id} aria-pressed={current === id} disabled={busy} onClick={() => {
            fail("");
            if (id === "image") file.current.click();
            else patch({ backdrop: id === "none" ? null : id });
          }}>
            <i {...(id === "image" ? current === id ? backdrop : {} : canvasBackdrop(id))} aria-hidden="true">
              {id === "image" && current !== id && <Upload />}
            </i>
            {id === "image" && busy ? "Loading…" : id[0].toUpperCase() + id.slice(1)}
            {current === id && <Check aria-hidden="true" />}
          </button>
        ))}
      </div>
      <input hidden ref={file} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      {error && <p className="danger" role="alert">{error}</p>}
    </div>
  );
}

export function NewProject({ create, placeholder = "Project name", autoFocus }) {
  const [name, type] = React.useContext(WelcomeDraft);
  return (
    <input
      value={name}
      onChange={e => type(e.target.value)}
      className="newproject"
      name="project"
      aria-label="New project name"
      placeholder={placeholder}
      autoFocus={autoFocus}
      maxLength={80}
      onKeyDown={(e) => {
        const v = e.target.value.trim();
        if (e.key === "Enter" && !e.nativeEvent.isComposing && v) {
          create(v);
        }
      }}
    />
  );
}

/** The icon rail: project switching on top, settings at the bottom. */
export function Rail({ p, projects, select, show, goHome }) {
  return (
    <div className="railspace">
      <aside className="rail glass">
        <button className="brand" title="Home" onClick={goHome}><House /><span>Home</span></button>
        <nav>
          {projects.filter(a => !a.archived).map(a => (
            <button key={a.id} title={a.name} aria-current={a.id === p.id}
              style={{ "--tint": a.tint || colors[0] }} onClick={() => select(a.id)}>
              <ProjectIcon name={a.icon} /><span>{a.name}</span>
            </button>
          ))}
          <button title="New project" onClick={() => show("New project")}><Plus /><span>New project</span></button>
        </nav>
        <div className="railbottom">
          <AppearanceButton rail />
          <button title="Project settings" onClick={() => show("Settings")}><Settings2 /><span>Settings</span></button>
        </div>
      </aside>
    </div>
  );
}

export function ProjectsDialog({ p, projects, update, select, show, close, goHome }) {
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
        <button title="Home" onClick={goHome}><House /></button>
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
  const [tab, choose] = useState("Project");
  const [confirm, ask] = useState("");
  const set = obj => update(p.id, obj);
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
  const tabs = ["Project", "Look", "Data"];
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
      {tab === "Project" && (
        <>
          <ProjectFields p={p} patch={set} />
          <button className="resetlook" onClick={() => {
            set({ tint: colors[0], bg: "#000000", backdrop: null });
            resetLayout();
          }}>Reset look and layout</button>
        </>
      )}
      {tab === "Look" && <Look p={p} patch={set} />}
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
export function ToolsDialog({ show, close, newTask, goHome }) {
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
        <button onClick={goHome}><House />Home</button>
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

export function NewProjectDialog({ create, add, say, close, existing }) {
  const { choice, select } = React.useContext(ThemeContext);
  const [initialName] = React.useContext(WelcomeDraft);
  const [importing, toggleImport] = useState(false);
  const [draft, set] = useState(() => ({
    name: existing?.name ?? initialName.trim(), icon: existing?.icon || "Folder",
    tint: existing?.tint || colors[0], bg: existing?.bg || "#000000", theme: choice,
    panels: ["sketch", "doc"], members: existing?.members || [],
  }));
  const [pending, changePending] = useState("");
  if (importing) return <ImportDialog {...{ add, say, close }} />;
  return (
    <Dialog label="New project" close={close}>
      <form className="stackform newform" onSubmit={e => {
        e.preventDefault();
        if (!draft.name) return;
        if (existing?.theme && choice !== draft.theme) select(draft.theme);
        create({ ...draft, members: withEmails(draft.members, pending) });
        if (!existing) close();
      }}>
        <ProjectFields p={draft} patch={obj => set(d => ({ ...d, ...obj }))} {...{ pending, changePending }}>
          <ThemePicker value={draft.theme} onChange={theme => set(d => ({ ...d, theme }))} />
        </ProjectFields>
        <div className="switchline">
          {!existing && <button type="button" onClick={() => toggleImport(true)}><Upload />Import</button>}
          <div className="spacer" />
          <button className="primary" disabled={!draft.name}>{existing ? "Start planning" : "Create project"}</button>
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

export function Home(props) {
  const { projects, open, directory, account, update, p } = props;
  const [modal, show] = useState("");
  const [search, filter] = useState("");
  // A resumed home tab can still be running an old bundle after a deployment.
  useEffect(() => {
    if (!import.meta.env.PROD || modal || search) return;
    const controller = new AbortController();
    async function checkVersion() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const html = await res.text();
        const entry = html.match(/<script[^>]+src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
        if (entry && !controller.signal.aborted && document.visibilityState === "visible"
            && !document.querySelector('[role="dialog"], input:focus, [contenteditable="true"]:focus')
            && document.querySelector('script[type="module"]')?.getAttribute("src") !== entry) {
          location.reload();
        }
      } catch { /* Offline or the project list closed. */ }
    }
    document.addEventListener("visibilitychange", checkVersion);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", checkVersion);
    };
  }, [modal, search]);
  const local = new Map(projects.map(a => [a.id, a]));
  const entries = new Map(local);
  for (const item of directory) {
    const cached = local.get(item.id);
    entries.set(item.id, { ...cached, ...item });
  }
  const all = [...entries.values()];
  const close = () => show("");
  const dialog = { ...props, show, close };
  function group(title, match) {
    const rows = all.filter(a => match(a) && a.name.toLowerCase().includes(search.trim().toLowerCase()));
    if (!rows.length) return null;
    return (
      <section className="optionslist">
        <h2>{title}</h2>
        {rows.map(a => (
          <div className="projectentry" key={a.id}>
            <button onClick={async () => {
              if (a.archived) update(a.id, { archived: false });
              await open(a.id);
            }}>
              <ProjectIcon name={a.icon} style={{ color: a.tint || colors[0] }} />
              <span>{a.name}</span>
              {a.archived && <ArchiveRestore />}
            </button>
            {!a.archived && <button title={"Settings for " + a.name} onClick={async () => {
              if (await open(a.id, true)) show("Settings");
            }}><Settings2 /></button>}
          </div>
        ))}
      </section>
    );
  }
  const groups = [
    group("Your projects", a => !a.archived && !a.shared),
    group("Shared with you", a => !a.archived && a.shared),
    group("Archived", a => a.archived),
  ];
  return (
    <main className="projecthome">
      <header>
        <h1>Projects</h1>
        <div className="spacer" />
        <AppearanceButton />
        {account}
        <button title="New project" className="primary" onClick={() => show("New project")}><Plus /></button>
      </header>
      {(all.length > 6 || search) && <input type="search" className="field" placeholder="Find a project"
        aria-label="Find a project" value={search} onChange={e => filter(e.target.value)} />}
      {groups.map((section, i) => <React.Fragment key={i}>{section}</React.Fragment>)}
      {!groups.some(Boolean) && (search ? <p>No matching projects.</p> :
        <button onClick={() => show("New project")}><Plus />New project</button>)}
      {modal === "New project" && <NewProjectDialog {...dialog} />}
      {modal === "Import project" && <ImportDialog {...dialog} />}
      {modal === "Settings" && p && <SettingsDialog {...dialog} resetLayout={() => localStorage.removeItem("planner-layout")} />}
    </main>
  );
}

export function Share({ p, update, sync, share }) {
  const [copied, mark] = useState(false);
  const [open, toggle] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return;
    root.current.querySelector("input")?.focus();
    const outside = e => {
      if (!root.current.contains(e.target)) toggle(false);
    };
    function escape(e) {
      if (e.key !== "Escape") return;
      toggle(false);
      button.current.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const live = sync.status === "live";
  const stalled = sync.status === "offline" || sync.status === "error";
  const detail = sync.status === "error" ? "Couldn’t sync. Your changes are on this device."
    : sync.status === "offline" ? "Offline. Changes will sync when you reconnect."
    : live ? "Live" : "Connecting";
  return (
    <div className="sharebox" ref={root}>
      <button className="gear" title="Share" aria-label="Share" aria-expanded={open} ref={button}
        aria-haspopup="dialog" onClick={() => {
          toggle(!open);
          if (!copied && syncEnabled) {
            share();
            mark(true);
          }
        }}>
        {stalled ? <CloudOff aria-label={detail} /> : <Share2 />}
        {live && sync.peers.length > 0 && <i />}
      </button>
      {open && (
        <section role="dialog" aria-label="Share project" className="sharemenu glass">
          <header>
            <h3>People</h3>
            <div className="spacer" />
            {syncEnabled && <button title="Copy link" onClick={share}><Link2 /></button>}
            <button title="Close" onClick={() => { toggle(false); button.current.focus(); }}><X /></button>
          </header>
          <People p={p} patch={obj => update(p.id, obj)} compact />
          <small>{syncEnabled ? "Anyone with the link can edit." : "Saved on this device. Link sharing is off."}</small>
          {syncEnabled && (
            <div className="presence">
              <small role="status" className={live ? "live" : ""}>
                {detail}
              </small>
              {live && sync.peers.map(peer => <span key={peer.id} title={peer.name} style={{ color: peer.color }}>
                {peer.name.slice(0, 1).toUpperCase()}
              </span>)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
