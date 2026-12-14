import React, { useState as state, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  Plus,
  FileText,
  PencilRuler,
  Folder,
  Search,
  Settings2,
  Share2,
  Check,
  Ellipsis,
  Link2,
  ArrowUpRight,
  X,
  Undo2,
  Trash2,
  Network,
  ChartNoAxesGantt,
  ListTree,
  Layers,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import { Outline, MapView, Timeline } from "./Layouts";
import {
  uid,
  samples,
  newProject,
  modes,
  stages,
  parseLines,
  wouldCycle,
  day,
  shift,
} from "./plan";
import { Board, Issues, Picker } from "./Workspaces";
import Studio from "./Studio";
import { importProject, projectLink, exportProject } from "./transfer";
const Vault = React.lazy(() => import("./Vault"));
const Pages = React.lazy(() => import("./Pages"));
const activeKey = "planner-v1",
  views = ["Board", "Brief", "Canvas", "Files"];
const layouts = [
    Outline,
    MapView,
    Timeline,
    Board,
    Issues,
    Vault,
    Pages,
    Studio,
  ],
  icons = [ListTree, Network, ChartNoAxesGantt];
const nameOf = (v) => v[0].toUpperCase() + v.slice(1);
function getLayout() {
  const requested = new URLSearchParams(location.search).get("layout");
  return modes.includes(requested)
    ? requested
    : modes.includes(localStorage.layout)
      ? localStorage.layout
      : "studio";
}
function init() {
  const saved = JSON.parse(localStorage.getItem(activeKey) || "[]");
  if (location.hash.startsWith("#copy=")) {
    try {
      const p = JSON.parse(decodeURIComponent(location.hash.slice(6)));
      return [importProject(p, true), ...saved];
    } catch {}
  }
  if (!saved.length) return samples();
  // Give the original, untouched demo a schedule without replacing personal projects.
  const old = [
    "Design the ticket puzzle",
    "Write passenger dialogue",
    "Record station ambience",
    "Build the platform scene",
    "Implement day / night cycle",
    "Prototype player movement",
    "Map out the opening scene",
    "Choose a colour palette",
  ];
  for (const p of saved) {
    if (
      p.name !== "Night Shift" ||
      p.version ||
      p.tasks.length !== 8 ||
      !old.every(
        (name, i) =>
          name === p.tasks[i].title && !p.tasks[i].start && !p.tasks[i].after,
      )
    )
      continue;
    p.version = 2;
    const data = [
      [6, 2, 2],
      [6, 0, 2],
      [3, 3, 2],
      [7, 0, 3],
      [5, 2, 2],
      [null, -1, 1],
      [null, -1, 1],
      [null, -1, 1],
    ];
    p.tasks.forEach((t, i) => {
      const [parent, n, len] = data[i];
      t.after = p.tasks[parent]?.id || "";
      if (i !== 2) {
        t.start = shift(day(), n);
        t.end = shift(t.start, len - 1);
      }
    });
  }
  return saved;
}
function App() {
  const [projects, set] = state(init),
    [projectID, select] = state(() =>
      location.hash.startsWith("#copy=")
        ? projects[0].id
        : localStorage.plannerProject,
    ),
    [mode, layout] = state(getLayout),
    [modal, show] = state(""),
    [draft, edit] = state({}),
    [q, query] = state(""),
    [msg, say] = state(""),
    [unsaved, markUnsaved] = state(false),
    [files, upload] = state({}),
    [accent, color] = state(localStorage.accent || "#5eb8ff");
  const p =
    projects.find((a) => a.id === projectID && !a.archived) ||
    projects.find((a) => !a.archived) ||
    projects[0];
  const historyByProject = useRef(new Map());
  const stack = historyByProject.current.get(p.id) || { past: [], future: [] };
  function apply(obj) {
    set((arr) => arr.map((a) => (a.id === p.id ? { ...a, ...obj } : a)));
  }
  function snapshot() {
    return { tasks: p.tasks, sections: p.sections, people: p.people };
  }
  function undoPlan(redo = false) {
    const from = redo ? stack.future : stack.past,
      to = redo ? stack.past : stack.future;
    if (!from.length) return;
    to.push(snapshot());
    apply(from.pop());
    say(redo ? "Redone" : "Undone");
  }
  const patch = (obj) => {
      if (obj.tasks && obj.notes) {
        historyByProject.current.delete(p.id);
      } else if (obj.tasks || obj.sections || obj.people) {
        if (mode === "studio") {
          stack.past.push(snapshot());
          if (stack.past.length > 50) stack.past.shift();
          stack.future = [];
          historyByProject.current.set(p.id, stack);
        } else historyByProject.current.delete(p.id);
      }
      apply(obj);
    },
    close = () => show(""),
    field = (key, value) => edit({ ...draft, [key]: value });
  useEffect(() => {
    try {
      localStorage.setItem(activeKey, JSON.stringify(projects));
      markUnsaved(false);
      if (location.hash.startsWith("#copy="))
        history.replaceState(null, "", location.pathname + location.search);
    } catch {
      markUnsaved(true);
    }
  }, [projects]);
  useEffect(() => {
    try {
      localStorage.plannerProject = p.id;
    } catch {}
  }, [p.id]);
  useEffect(() => {
    if (!location.search) history.replaceState(null, "", "?layout=" + mode);
    const sync = (e) => {
      if (
        e.key === activeKey &&
        e.newValue &&
        e.newValue === localStorage.getItem(activeKey) &&
        !unsaved
      ) {
        historyByProject.current.clear();
        set(JSON.parse(e.newValue));
      }
    };
    const pop = () => {
      layout(getLayout());
      query("");
      show("");
    };
    function keys(e) {
      if (e.key === "Escape") close();
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"]')
      ) {
        e.preventDefault();
        show("Search");
      }
    }
    window.addEventListener("storage", sync);
    window.addEventListener("popstate", pop);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("popstate", pop);
      window.removeEventListener("keydown", keys);
    };
  }, [unsaved]);
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => say(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [msg]);
  function go(id) {
    select(id);
    query("");
    close();
  }
  function addProject(a) {
    const next = [...projects, a];
    try {
      localStorage.setItem(activeKey, JSON.stringify(next));
    } catch {
      say("Free up browser storage before adding a project.");
      return;
    }
    set(next);
    go(a.id);
  }
  function switchLayout(v) {
    localStorage.layout = v;
    history.pushState(null, "", "?layout=" + v);
    query("");
    layout(v);
    close();
  }
  function save(t) {
    if (!t.title.trim()) {
      say("Add a title first.");
      return;
    }
    if (wouldCycle(p.tasks, t.id, t.after)) {
      say("That dependency creates a loop.");
      return;
    }
    if (t.start && t.end && t.end < t.start) {
      say("End date must be on or after the start.");
      return;
    }
    if (modal === "New task") query("");
    const next = {
      ...t,
      title: t.title.trim(),
      end: t.start ? t.end || t.start : "",
    };
    patch({
      tasks: p.tasks.some((a) => a.id === t.id)
        ? p.tasks.map((a) => (a.id === t.id ? next : a))
        : [...p.tasks, next],
    });
    close();
  }
  function create(text, defaults = {}) {
    const items = parseLines(text, p.people);
    if (!items.length) return false;
    const first = Math.max(0, ...p.tasks.map((t) => t.number || 0)) + 1;
    patch({
      tasks: [
        ...p.tasks,
        ...items.map((t, i) => ({
          ...t,
          ...defaults,
          id: uid(),
          number: first + i,
        })),
      ],
    });
    query("");
    close();
    say(items.length === 1 ? "Task added" : items.length + " tasks added");
    return true;
  }
  function open(t, defaults = {}) {
    edit(
      t || {
        id: uid(),
        title: "",
        who: "",
        status: 0,
        tag: "",
        number: Math.max(0, ...p.tasks.map((a) => a.number || 0)) + 1,
        ...defaults,
      },
    );
    show(t ? "Edit task" : "New task");
  }
  function link(n) {
    const url = p.links[n];
    if (/^https:\/\//i.test(url))
      window.open(url, "_blank", "noopener,noreferrer");
  }
  const classic = modes.indexOf(mode) < 3;
  const Layout = layouts[modes.indexOf(mode)];
  const tasks = p.tasks.filter((t) =>
    [t.title, t.tag, t.who, t.description, t.priority]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <div
      className={
        classic
          ? "shell"
          : mode === "studio"
            ? "shell studio-shell"
            : "shell experiment " + mode
      }
      style={{ "--accent": accent }}
    >
      {classic && (
        <header className="top">
          <button
            className="switcher"
            title="Projects"
            onClick={() => show("Projects")}
          >
            <Layers />
            <span>{p.name}</span>
            <ChevronDown />
          </button>
          <nav className="glass">
            {modes.slice(0, 3).map((v, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={v}
                  aria-current={v === mode}
                  onClick={() => switchLayout(v)}
                >
                  <Icon />
                  {nameOf(v)}
                </button>
              );
            })}
            <Picker mode={mode} switchLayout={switchLayout} />
          </nav>
          <div className="tools">
            <button title="Search tasks" onClick={() => show("Search")}>
              <Search />
            </button>
            <button title="Project tools" onClick={() => show("Tools")}>
              <Ellipsis />
            </button>
            <button
              className="soft"
              title="Share"
              onClick={() => show("Share")}
            >
              <Share2 />
              <span>Share</span>
            </button>
          </div>
        </header>
      )}
      {q && mode !== "studio" && (
        <div className="filter">
          <button onClick={() => query("")}>
            {tasks.length} results for “{q}” <X />
          </button>
        </div>
      )}
      {p.views.includes("Board") ? (
        <React.Suspense fallback={<p>Opening project…</p>}>
          <Layout
            key={p.id + mode}
            {...{
              p,
              tasks,
              save,
              open,
              patch,
              say,
              show,
              create,
              projects: projects
                .filter((a) => !a.archived || a.id === p.id)
                .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)),
              allProjects: projects,
              setProjects: set,
              addProject,
              draft,
              edit,
              accent,
              color,
              go,
              modal,
              mode,
              switchLayout,
              undoPlan,
              canUndo: !!stack.past.length,
              canRedo: !!stack.future.length,
              query,
              q,
            }}
          />
        </React.Suspense>
      ) : (
        <section className="glass paper">
          <button onClick={() => show("Projects")}>Projects</button>
          <h1>{p.name}</h1>
          <p>
            Tasks are hidden. Open a project tool or enable tasks to use the
            planning layouts.
          </p>
          <button onClick={() => show("Tools")}>Project tools</button>
          <button onClick={() => patch({ views: ["Board", ...p.views] })}>
            Show tasks
          </button>
        </section>
      )}
      {modal && (mode !== "studio" || !p.views.includes("Board")) && (
        <div
          className="veil"
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <form
            key={modal}
            className={modal === "Canvas" ? "wide" : ""}
            onSubmit={(e) => {
              e.preventDefault();
              let data = Object.fromEntries(new FormData(e.target));
              if (modal === "New project") {
                const a = newProject(data.name.trim());
                if (!a.name) return;
                addProject(a);
                return;
              } else if (modal === "Paste tasks") {
                create(data.batch);
                return;
              } else if (modal.endsWith("task")) {
                save(draft);
                return;
              } else if (modal === "Connections") patch({ links: data });
              else if (modal === "Search") {
                query(data.search.trim());
              } else if (modal === "Workspace") {
                patch({
                  name: data.name,
                  people: [
                    ...new Set(
                      data.people
                        .split(",")
                        .map((n) => n.trim())
                        .filter(Boolean),
                    ),
                  ],
                  views: views.filter((v) => data[v]),
                });
                color(data.color);
                localStorage.accent = data.color;
              }
              close();
            }}
          >
            <div className="bar">
              <h2>{modal}</h2>
              <button
                type="button"
                title="Close"
                className="right"
                onClick={close}
              >
                <X />
              </button>
            </div>
            {modal === "Projects" && (
              <>
                {projects.map((a) => (
                  <button
                    type="button"
                    className="menuitem"
                    key={a.id}
                    onClick={() => go(a.id)}
                  >
                    {a.name}
                    {a.id === p.id && <Check />}
                  </button>
                ))}
                <button
                  type="button"
                  className="primary"
                  onClick={() => show("New project")}
                >
                  <Plus />
                  New project
                </button>
              </>
            )}
            {modal === "Tools" && (
              <>
                <button
                  type="button"
                  className="menuitem"
                  onClick={() => show("Workspace")}
                >
                  <Settings2 />
                  Project settings
                </button>
                {p.views.includes("Brief") && (
                  <button
                    type="button"
                    className="menuitem"
                    onClick={() => show("Brief")}
                  >
                    <FileText />
                    Brief
                  </button>
                )}
                {p.views.includes("Canvas") && (
                  <button
                    type="button"
                    className="menuitem"
                    onClick={() => show("Canvas")}
                  >
                    <PencilRuler />
                    Sketch canvas
                  </button>
                )}
                {p.views.includes("Files") && (
                  <button
                    type="button"
                    className="menuitem"
                    onClick={() => show("Files")}
                  >
                    <Folder />
                    Files
                  </button>
                )}
                <button
                  type="button"
                  className="menuitem"
                  onClick={() => show("Connections")}
                >
                  <Link2 />
                  Connections
                </button>
                <button
                  type="button"
                  className="menuitem"
                  onClick={() => show("Paste tasks")}
                >
                  <Plus />
                  Paste tasks
                </button>
              </>
            )}
            {modal === "Paste tasks" && (
              <>
                <p>One task per line. You can include @name and #section.</p>
                <textarea
                  name="batch"
                  autoFocus
                  required
                  placeholder="Write first draft @Ahmed #Story"
                />
              </>
            )}
            {modal === "Brief" && (
              <textarea
                className="doc"
                aria-label="Project brief"
                placeholder="Write your project brief…"
                value={p.brief}
                onChange={(e) => patch({ brief: e.target.value })}
              />
            )}
            {modal === "Canvas" && <Canvas p={p} patch={patch} />}
            {modal === "Files" && (
              <>
                <p>
                  Preview local files in this tab. Files aren’t uploaded or
                  included in shares.
                </p>
                <input
                  aria-label="Add files"
                  type="file"
                  multiple
                  onChange={(e) =>
                    upload({
                      ...files,
                      [p.id]: [...(files[p.id] || []), ...e.target.files],
                    })
                  }
                />
                {(files[p.id] || []).map((f, i) => (
                  <div key={i}>
                    <p>{f.name}</p>
                    {f.type.startsWith("image/") ? (
                      <img width="320" src={URL.createObjectURL(f)} />
                    ) : f.type === "application/pdf" ? (
                      <iframe
                        width="100%"
                        height="420"
                        src={URL.createObjectURL(f)}
                      />
                    ) : (
                      <a href={URL.createObjectURL(f)} download={f.name}>
                        Download
                      </a>
                    )}
                  </div>
                ))}
              </>
            )}

            {modal === "Search" && (
              <input
                autoFocus
                name="search"
                defaultValue={q}
                placeholder="Filter by task, person or label"
              />
            )}
            {modal === "New project" && (
              <input
                autoFocus
                name="name"
                required
                placeholder="Project name"
              />
            )}
            {modal.endsWith("task") && (
              <>
                <input
                  autoFocus
                  required
                  placeholder="Task title"
                  value={draft.title}
                  onChange={(e) => field("title", e.target.value)}
                />
                <textarea
                  placeholder="Details"
                  value={draft.description || ""}
                  onChange={(e) => field("description", e.target.value)}
                />
                <select
                  value={draft.status}
                  aria-label="Status"
                  onChange={(e) => field("status", +e.target.value)}
                >
                  {stages.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  list="existing-sections"
                  placeholder="Section (optional)"
                  value={draft.tag}
                  onChange={(e) => field("tag", e.target.value)}
                />
                <datalist id="existing-sections">
                  {[
                    ...new Set([
                      ...(p.sections || []),
                      ...p.tasks.map((t) => t.tag).filter(Boolean),
                    ]),
                  ].map((tag) => (
                    <option key={tag} value={tag} />
                  ))}
                </datalist>
                <select
                  aria-label="Assigned to"
                  value={draft.who || ""}
                  onChange={(e) => field("who", e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {p.people.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <div className="datefields">
                  <label>
                    Start
                    <input
                      type="date"
                      value={draft.start || ""}
                      onChange={(e) => {
                        let start = e.target.value;
                        edit({
                          ...draft,
                          start,
                          end: !start
                            ? ""
                            : draft.end >= start
                              ? draft.end
                              : start,
                        });
                      }}
                    />
                  </label>
                  <label>
                    End
                    <input
                      type="date"
                      min={draft.start || ""}
                      value={draft.end || ""}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          start: draft.start || e.target.value,
                          end: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
                <label>
                  Depends on
                  <select
                    value={draft.after || ""}
                    onChange={(e) => field("after", e.target.value)}
                  >
                    <option value="">Nothing</option>
                    {p.tasks
                      .filter((t) => !wouldCycle(p.tasks, draft.id, t.id))
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                </label>
                {modal === "Edit task" && (
                  <button
                    type="button"
                    onClick={() => {
                      patch({
                        tasks: p.tasks
                          .filter((t) => t.id !== draft.id)
                          .map((t) =>
                            t.after === draft.id ? { ...t, after: "" } : t,
                          ),
                      });
                      close();
                    }}
                  >
                    <Trash2 />
                    Delete task
                  </button>
                )}
              </>
            )}
            {modal === "Workspace" && (
              <>
                <label>
                  Project name
                  <input name="name" required defaultValue={p.name} />
                </label>
                <label>
                  People · comma separated
                  <input name="people" defaultValue={p.people.join(", ")} />
                </label>
                <label>
                  Accent{" "}
                  <input type="color" name="color" defaultValue={accent} />
                </label>
                {views.map((v) => (
                  <label key={v}>
                    <input
                      type="checkbox"
                      disabled={false}
                      name={v}
                      defaultChecked={p.views.includes(v)}
                      onChange={(e) => {
                        if (!e.target.form.querySelector("input:checked"))
                          e.target.checked = true;
                      }}
                    />{" "}
                    {v === "Board" ? "Tasks" : v}
                  </label>
                ))}
              </>
            )}
            {modal === "Connections" && (
              <>
                <p>
                  Project shortcuts open in a new tab. Paste a repository or
                  to-do list URL.
                </p>
                {["GitHub", "To-do list"].map((n) => (
                  <label key={n}>
                    {n}{" "}
                    {p.links[n] && (
                      <button type="button" onClick={() => link(n)}>
                        Open <ArrowUpRight />
                      </button>
                    )}
                    <input
                      name={n}
                      type="url"
                      pattern="https://.+"
                      defaultValue={p.links[n]}
                      placeholder="https://…"
                    />
                  </label>
                ))}
              </>
            )}
            {["Projects", "Tools", "Canvas", "Files", "Brief"].includes(
              modal,
            ) ? null : modal === "Share" ? (
              <>
                <p>
                  Send a snapshot of this project. Anyone with the link can open
                  an independent copy, no account needed. Includes tasks, names,
                  brief, sketches, notes and pages. Local images and connections
                  stay on this device. Changes won’t sync.
                </p>
                <button
                  className="primary"
                  type="button"
                  onClick={async () => {
                    let url = projectLink(p, mode);
                    try {
                      await navigator.clipboard.writeText(url);
                      say("Project link copied");
                      close();
                    } catch {
                      prompt("Copy this link", url);
                    }
                  }}
                >
                  <Link2 />
                  Copy project link
                </button>
              </>
            ) : (
              <button className="primary">
                {modal === "New project"
                  ? "Create project"
                  : modal === "Search"
                    ? "Filter tasks"
                    : "Save"}
              </button>
            )}
          </form>
        </div>
      )}
      {unsaved && (
        <div className="savelimit" role="alert">
          Browser storage full. Recent changes are only in this tab.
          <button onClick={() => exportProject(p)}>Download project</button>
        </div>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}
function Canvas({ p, patch }) {
  let drawing = useRef(false);
  function point(e) {
    let r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) * 900) / r.width),
      Math.round(((e.clientY - r.top) * 460) / r.height),
    ].join(",");
  }
  return (
    <>
      <button
        className="bar"
        onClick={() => patch({ lines: p.lines.slice(0, -1) })}
      >
        <Undo2 />
        Undo stroke
      </button>
      <svg
        className="canvas"
        viewBox="0 0 900 460"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          patch({ lines: [...p.lines, point(e)] });
        }}
        onPointerMove={(e) => {
          if (drawing.current)
            patch({
              lines: [...p.lines.slice(0, -1), p.lines.at(-1) + " " + point(e)],
            });
        }}
        onLostPointerCapture={() => (drawing.current = false)}
      >
        {p.lines.map((l, i) => (
          <polyline
            points={l}
            key={i}
            stroke="var(--accent)"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ))}
      </svg>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
