import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { themes } from "./appearance";
import { AppearancePanel } from "./AppearancePanel";
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  LogOut,
  Pencil,
  UserRound,
  CloudOff,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  House,
  Keyboard,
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
import { authEnabled, GoogleButton, signOut } from "./auth";
import { newProject, progress, sectionsOf, uid } from "./model";
import { exportProject, importProject } from "./transfer";
import { ProjectIcon } from "./icons";
import { Avatar, Avatars } from "./Avatar";
import "./shell.css";

import { BackgroundSwatches, ProjectFields, People, colors } from "./editors";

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
      fail("Couldn’t use this image. Try a smaller JPEG or PNG.");
    } finally {
      loading(false);
    }
  }
  return (
    <div className="look">
      <h3>Background</h3>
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
export function Rail({ p, projects, select, show, goHome, user, self, rename }) {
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
          <AccountButton rail {...{ user, self, rename }} />
          <button title="Project settings" aria-label="Project settings" onClick={() => show("Settings")}><Settings2 /><span>Settings</span></button>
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

/** Closes a popover on a click or focus outside, and on Escape. */
function usePopover(open, close, root, button, panel) {
  useEffect(() => {
    if (!open) return;
    const outside = e => {
      if (!root.current?.contains(e.target) && !panel?.current?.contains(e.target)) close();
    };
    function escape(e) {
      if (e.key !== "Escape") return;
      close();
      button?.current?.focus();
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
}

function copyOf(p, template) {
  return template
    ? { ...newProject(p.name + " template", p), sections: sectionsOf(p) }
    : { ...structuredClone(p), id: uid(), name: p.name + " copy" };
}

/** Archive and delete, with one confirm step. Shared by the menu and Settings. */
function DangerActions({ p, update, remove, say, online, done }) {
  const [confirm, ask] = useState("");
  if (confirm) return (
    <div className="confirmline" role="group" aria-label="Confirm">
      <span>{confirm === "delete"
        ? online ? "Remove from this device? Others keep it." : "Delete “" + p.name + "” for good?"
        : "Archive “" + p.name + "”?"}</span>
      <div className="confirmbuttons">
        <button onClick={() => ask("")}>Cancel</button>
        <button className="danger" data-focus autoFocus onClick={() => {
          if (confirm === "delete") remove(p.id);
          else update(p.id, { archived: true });
          say(confirm === "delete" ? (online ? "Removed from this device" : "Project deleted") : "Archived");
          done?.();
        }}>{confirm === "delete" ? (online ? "Remove" : "Delete") : "Archive"}</button>
      </div>
    </div>
  );
  return (
    <>
      <button role="menuitem" onClick={() => ask("archive")}><Archive />Archive</button>
      <button role="menuitem" className="danger" onClick={() => ask("delete")}><Trash2 />{online ? "Remove from this device" : "Delete project"}</button>
    </>
  );
}

/** Everything about the open project, one click from its title. */
export function ProjectMenu({ p, update, add, remove, say, show, sync, startRename }) {
  const [open, toggle] = useState(false);
  const [place, setPlace] = useState(null);
  const root = useRef(null);
  const button = useRef(null);
  const panel = useRef(null);
  const close = () => toggle(false);
  usePopover(open, close, root, button, panel);
  const online = sync && !["off", "local"].includes(sync.status);
  const go = fn => () => { close(); fn(); };
  return (
    <div className="projectmenu" ref={root}>
      <h1>
        <button ref={button} aria-haspopup="menu" aria-expanded={open} title="Project menu"
          onClick={() => {
            // Panels clip their overflow, so the menu opens on the page itself.
            const r = button.current.getBoundingClientRect();
            setPlace({ left: Math.max(8, Math.min(r.left, innerWidth - 248)), top: r.bottom + 6 });
            toggle(o => !o);
          }} onDoubleClick={go(startRename)}>
          <span>{p.name}</span><ChevronDown aria-hidden="true" />
        </button>
      </h1>
      {open && createPortal(
        <div role="menu" aria-label="Project" className="menu glass" ref={panel} style={place}>
          <button role="menuitem" onClick={go(startRename)}><Pencil />Rename</button>
          <button role="menuitem" onClick={go(() => show("Settings"))}><Settings2 />Settings</button>
          <button role="menuitem" onClick={go(() => show("Paste tasks"))}><ClipboardList />Paste tasks</button>
          <button role="menuitem" className="finepointer" onClick={go(() => show("Shortcuts"))}><Keyboard />Keyboard shortcuts</button>
          <hr />
          <button role="menuitem" onClick={go(() => { add(copyOf(p, false)); say("Duplicated"); })}><Copy />Duplicate</button>
          <button role="menuitem" onClick={go(() => { add(copyOf(p, true)); say("New project with the same parts"); })}><FilePlus2 />New project from these parts</button>
          <button role="menuitem" onClick={go(() => exportProject(p))}><Download />Export file</button>
          <hr />
          <DangerActions {...{ p, update, remove, say, online }} done={close} />
        </div>, document.body
      )}
    </div>
  );
}

const wrap = (node, portal) => portal ? createPortal(node, document.body) : node;

/** You: a guest with a name, or a Google account. */
export function AccountButton({ user, self, rename, rail }) {
  const [open, toggle] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const panel = useRef(null);
  const [place, setPlace] = useState(null);
  const [look, showLook] = useState(false);
  usePopover(open, () => toggle(false), root, button, panel);
  const auth = syncEnabled && authEnabled;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  return (
    <div className={"account" + (rail ? " inrail" : "")} ref={root}>
      <button ref={button} className="accountbutton" aria-haspopup="dialog" aria-expanded={open}
        title={user ? user.name + " · " + user.email : auth ? "Sign in" : "You"} aria-label={user ? "Account" : auth ? "Sign in" : "You"}
        onClick={() => {
          // The rail clips its overflow, so its menu opens beside it, outside the rail.
          if (rail) {
            const r = button.current.getBoundingClientRect();
            setPlace({ position: "fixed", left: r.right + 10, bottom: Math.max(8, innerHeight - r.bottom), top: "auto", right: "auto" });
          }
          toggle(o => !o);
        }}>
        {user ? <Avatar member={self} size={22} /> : <UserRound />}
        {rail && <span>{user ? user.name : auth ? "Sign in" : "You"}</span>}
      </button>
      {open && wrap(
        <section role="dialog" aria-label="Account" className="accountmenu glass" ref={panel} style={place || undefined}>
          {user ? (
            <>
              <div className="person">
                <Avatar member={self} size={32} />
                <span><b>{user.name}</b><small>{user.email}</small></span>
              </div>
              <small>Your projects sync to every device you sign in on.</small>
              <hr />
              <button className="rowbutton" onClick={() => { toggle(false); showLook(true); }}><Palette />Theme and text</button>
              <button className="rowbutton" onClick={() => { toggle(false); signOut(); }}><LogOut />Sign out</button>
            </>
          ) : (
            <>
              {auth && <>
                <h3>Sign in</h3>
                <small>Keep projects on every device and invite people by email. What you made as a guest comes with you.</small>
                <GoogleButton width={264} />
                {local && <small className="devnote">Google only accepts sign-ins from addresses listed on its client. Add this one there to test here.</small>}
                <hr />
              </>}
              <label className="guestname">
                <span>Name as a guest</span>
                <input className="field" placeholder="Your name" maxLength={40} defaultValue={self?.name || ""}
                  onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  onBlur={e => { if (e.target.value.trim() !== (self?.name || "")) rename(e.target.value); }} />
              </label>
              <button className="rowbutton" onClick={() => { toggle(false); showLook(true); }}><Palette />Theme and text</button>
            </>
          )}
        </section>
      , rail)}
      {look && createPortal(
        <Dialog label="Theme and text" close={() => showLook(false)} className="settings">
          <AppearancePanel picker={<ThemePicker />} />
        </Dialog>, document.body
      )}
    </div>
  );
}

export function SettingsDialog({ p, update, remove, say, close, resetLayout, user, sync, tab }) {
  const online = sync && !["off", "local"].includes(sync.status);
  const set = obj => update(p.id, obj);
  const body = useRef(null);
  useEffect(() => {
    if (tab) body.current?.querySelector(`[data-section="${tab}"]`)?.scrollIntoView({ block: "start" });
  }, [tab]);
  return (
    <Dialog label="Project settings" close={close} className="settings">
      <div className="settingsbody" ref={body}>
        <section data-section="Project" aria-label="Project">
          <ProjectFields p={p} patch={set} people={false} />
        </section>
        <section data-section="People" aria-labelledby="settings-people">
          <h3 id="settings-people">People</h3>
          <People p={p} patch={set} canInvite={!syncEnabled || !!user} />
        </section>
        <section data-section="Look" aria-labelledby="settings-look">
          <Look p={p} patch={set} />
          <button className="linkbutton" onClick={() => {
            set({ tint: colors[0], bg: "#000000", backdrop: null });
            resetLayout();
            say("Look and layout reset");
          }}>Reset look and layout</button>
        </section>
        <section data-section="Data" className="dangerzone optionslist" aria-label="Archive or delete">
          <DangerActions {...{ p, update, remove, say, online }} done={close} />
        </section>
      </div>
    </Dialog>
  );
}

const SHORTCUTS = [
  ["Any letter", "Start a task in the last part you used"],
  ["Enter", "Save the task and start another"],
  ["Ctrl Z / Ctrl Shift Z", "Undo or redo your own task changes"],
  ["Hold Ctrl", "Show hidden task controls"],
  ["Part: title", "Add a task straight to a part"],
  ["V H N T A P E", "Whiteboard: select, pan, note, text, arrow, draw, erase"],
  ["/", "Doc: insert a block"],
  ["[[", "Doc: link a task"],
];
export function ShortcutsDialog({ close }) {
  return (
    <Dialog label="Keyboard shortcuts" close={close}>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, what]) => (
          <React.Fragment key={keys}><dt><kbd>{keys}</kbd></dt><dd>{what}</dd></React.Fragment>
        ))}
      </dl>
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
    tint: existing?.tint || colors[0], bg: existing?.bg || "#000000", theme: existing?.theme || choice,
    panels: ["sketch", "doc"], members: existing?.members || [],
  }));
  const [parts, type] = useState("");
  if (importing) return <ImportDialog {...{ add, say, close }} />;
  const sections = [...new Set(parts.split(/[,\n]/).map(x => x.trim()).filter(Boolean))].slice(0, 12);
  return (
    <Dialog label={existing ? "Set up “" + existing.name + "”" : "New project"} close={close}>
      <form className="stackform newform" onSubmit={e => {
        e.preventDefault();
        if (!draft.name) return;
        if (existing && choice !== draft.theme) select(draft.theme);
        create(existing ? draft : { ...draft, theme: undefined, sections });
        if (!existing) close();
      }}>
        <ProjectFields p={draft} patch={obj => set(d => ({ ...d, ...obj }))} people={false} />
        {existing && (
          <div className="partsfield">
            <span>Theme</span>
            <ThemePicker value={draft.theme} onChange={theme => set(d => ({ ...d, theme }))} />
          </div>
        )}
        {!existing && (
          <label className="partsfield">
            <span>Parts <small>optional</small></span>
            <input className="field" placeholder="Research, Build, Present" value={parts} maxLength={240}
              onChange={e => type(e.target.value)} />
          </label>
        )}
        <div className="switchline">
          {!existing && <button type="button" className="linkbutton" onClick={() => toggleImport(true)}>Import a file instead</button>}
          <div className="spacer" />
          <button className="primary" disabled={!draft.name}>{existing ? "Start planning" : "Create"}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function ImportDialog({ add, say, close }) {
  const [error, report] = useState("");
  return (
    <Dialog label="Import project" close={close}>
      <p>Choose a Planner project file (.json). It opens as a new project.</p>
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
export function JoinDialog({ name: initial, accept, decline, project, signedIn }) {
  const [name, type] = useState(initial || "");
  const [busy, wait] = useState(false);
  const ok = name.trim().length > 0 && !busy && !project?.missing;
  return (
    <Dialog label={project?.name ? "Join “" + project.name + "”" : "Join project"} close={decline}>
      <form
        className="joinform"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          wait(true);
          await accept(name.trim());
        }}
      >
        {project?.missing ? (
          <p>This link doesn’t open a project. Ask for a new link.</p>
        ) : (
          <p>{signedIn ? "You’ll join with your account name." : "Pick the name others will see."}</p>
        )}
        {!project?.missing && (
          <input
            className="field"
            aria-label="Your name"
            placeholder="Your name"
            maxLength={40}
            data-focus
            value={name}
            onChange={(e) => type(e.target.value)}
          />
        )}
        <button className="primary" disabled={!ok}>
          {busy ? "Opening…" : "Open project"}
        </button>
      </form>
    </Dialog>
  );
}

export function Home(props) {
  const { projects, open, directory, update, p, user, self, rename } = props;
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
              {a.members?.length > 0 && <Avatars members={a.members} max={3} size={20} />}
              {a.tasks && <small className="homepct">{progress(a.tasks).percent}%</small>}
              {a.archived && <ArchiveRestore aria-label="Restore" />}
            </button>
            {!a.archived && <button title={"Settings for " + a.name} aria-label={"Settings for " + a.name} onClick={async () => {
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
        <AccountButton {...{ user, self, rename }} />
        <button title="New project" aria-label="New project" className="primary" onClick={() => show("New project")}><Plus /></button>
      </header>
      {(all.length > 6 || search) && <input type="search" className="field" placeholder="Find a project"
        aria-label="Find a project" value={search} onChange={e => filter(e.target.value)} />}
      {groups.map((section, i) => <React.Fragment key={i}>{section}</React.Fragment>)}
      {!groups.some(Boolean) && (search ? <p className="homeempty">No projects match “{search.trim()}”.</p> :
        <button className="homenew" onClick={() => show("New project")}><Plus />New project</button>)}
      {modal === "New project" && <NewProjectDialog {...dialog} />}
      {modal === "Import project" && <ImportDialog {...dialog} />}
      {modal === "Settings" && p && <SettingsDialog {...dialog} resetLayout={() => localStorage.removeItem("planner-layout")} />}
    </main>
  );
}

export function Share({ p, update, sync, share, user, self, rename, manage }) {
  const [open, toggle] = useState(false);
  const [url, setUrl] = useState("");
  const [copied, mark] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const link = useRef(null);
  useEffect(() => {
    if (!open) return;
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
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => mark(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  async function reveal() {
    const next = !open;
    toggle(next);
    // Publishing on open means the link works the moment it is copied.
    if (next && syncEnabled) {
      const made = await share();
      if (made) setUrl(made);
    }
  }
  async function copy() {
    const made = url || await share();
    if (!made) return;
    setUrl(made);
    try {
      await navigator.clipboard.writeText(made);
      mark(true);
    } catch {
      link.current?.select();
    }
  }
  const live = sync.status === "live";
  const stalled = sync.status === "offline" || sync.status === "error";
  const detail = sync.status === "error" ? "Couldn’t sync. Your changes are saved on this device."
    : sync.status === "offline" ? "Offline. Changes sync when you reconnect."
    : live ? "Live" : syncEnabled ? "Connecting…" : "";
  const here = live ? sync.peers : [];
  const online = new Set(here.map(x => x.id));
  const members = p.members || [];
  const isMe = m => m.id === self?.id || (!!self?.email && m.email === self.email);
  const people = [...members.filter(isMe), ...members.filter(m => !isMe(m))];
  // Guests who are looking at the project but haven't been added yet.
  const visitors = here.filter(x => !members.some(m => m.id === x.id));
  return (
    <div className="sharebox" ref={root}>
      {here.length > 0 && (
        <button className="herenow" title={here.map(x => x.name).join(", ") + " here now"}
          aria-label={here.length + (here.length === 1 ? " person" : " people") + " here now"} onClick={reveal}>
          <Avatars members={here} max={3} size={24} />
        </button>
      )}
      <button className="gear" title={stalled ? detail : "Share"} aria-label="Share" aria-expanded={open} ref={button}
        aria-haspopup="dialog" onClick={reveal}>
        {stalled ? <CloudOff /> : <Share2 />}
      </button>
      {open && (
        <section role="dialog" aria-label="Share project" className="sharemenu glass">
          <header>
            <h3>Share</h3>
            <div className="spacer" />
            <button title="Close" aria-label="Close" onClick={() => { toggle(false); button.current.focus(); }}><X /></button>
          </header>
          {syncEnabled ? (
            <>
              <div className="sharelink">
                <input ref={link} className="field" readOnly aria-label="Project link"
                  value={url || "Creating link…"} onFocus={e => e.target.select()} />
                <button className="primary" disabled={!url} onClick={copy}>
                  {copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}
                </button>
              </div>
              <small>Anyone with the link can edit.</small>
            </>
          ) : <small>Saved on this device. Link sharing is off.</small>}
          {!user && rename && !self?.name && (
            <input className="field selfname" aria-label="Your name" placeholder="Your name"
              maxLength={40} defaultValue={self?.name || ""}
              onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={e => { if (e.target.value.trim() !== (self?.name || "")) rename(e.target.value); }} />
          )}
          {(people.length > 0 || visitors.length > 0) && (
            <div className="sharepeople" aria-label="People">
              {people.map(m => (
                <div className="person" key={m.id}>
                  <Avatar member={m} size={24} />
                  <span>{m.name || m.email}{isMe(m) && <small> (you)</small>}</span>
                  {(isMe(m) ? live : online.has(m.id)) && <i className="herenowdot" title="Here now" />}
                </div>
              ))}
              {visitors.map(x => (
                <div className="person" key={x.id}>
                  <Avatar member={x} size={24} />
                  <span>{x.name}</span>
                  <i className="herenowdot" title="Here now" />
                </div>
              ))}
            </div>
          )}
          {syncEnabled && (user
            ? <People p={p} patch={obj => update(p.id, obj)} inviteOnly />
            : <small>Sign in to invite people by email.</small>)}
          {manage && members.length > 0 && (
            <button className="linkbutton" onClick={() => { toggle(false); manage(); }}>Manage people</button>
          )}
          {detail && (
            <small role="status" className={"syncline" + (live ? " live" : stalled ? " stalled" : "")}>{detail}</small>
          )}
        </section>
      )}
    </div>
  );
}
