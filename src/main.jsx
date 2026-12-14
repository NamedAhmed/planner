import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Columns3,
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
} from "lucide-react";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/instrument-serif";
import "@fontsource-variable/geist";
import "./style.css";
const uid = () => crypto.randomUUID();
const views = ["Board", "Brief", "Canvas", "Files"],
  icons = [Columns3, FileText, PencilRuler, Folder],
  stages = ["To do", "In progress", "Done"];
function project(name, brief, tasks = []) {
  return {
    id: uid(),
    name,
    brief,
    tasks: tasks.map(([title, tag, status, who, description], i) => ({
      id: uid(),
      title,
      tag,
      status,
      who,
      description,
      number: i + 1,
    })),
    views,
    lines: [],
    links: {},
    people: ["Ahmed", "Maya", "Leo"],
  };
}
const samples = () => [
  project(
    "Night Shift",
    "A point-and-click mystery on the last train home.\n\nThe demo\n\nOne station, three passengers, and a train that keeps arriving at the same platform. The player has ten minutes to figure out why.\n\nFirst playtest\n\nCan someone solve the ticket puzzle without a hint? Watch where they get stuck.",
    [
      [
        "Design the ticket puzzle",
        "Design",
        0,
        "Maya",
        "The departure board should hide a clue.",
      ],
      ["Write passenger dialogue", "Story", 0, "Ahmed"],
      ["Record station ambience", "Audio", 0, "Leo"],
      [
        "Build the platform scene",
        "Art",
        1,
        "Maya",
        "Draw the skyline and light the train windows.",
      ],
      ["Implement day / night cycle", "Code", 1, "Ahmed"],
      ["Prototype player movement", "Code", 2, "Leo"],
      ["Map out the opening scene", "Story", 2, "Ahmed"],
      ["Choose a colour palette", "Art", 2, "Maya"],
    ],
  ),
  project("Portfolio v2", "A small home for recent work.", [
    ["Pick three projects", "Design", 0, "Ahmed"],
    ["Build the homepage", "Code", 1, "Ahmed"],
  ]),
  project(
    "Physics presentation",
    "How sound travels through different materials.",
    [
      ["Find a demo", "Research", 0, "Ahmed"],
      ["Outline the slides", "Slides", 1, "Ahmed"],
    ],
  ),
];
const activeKey = "planner-v1";
function init() {
  try {
    if (location.hash.startsWith("#copy=")) {
      let p = JSON.parse(decodeURIComponent(location.hash.slice(6)));
      if (
        typeof p.name === "string" &&
        Array.isArray(p.tasks) &&
        p.views?.length &&
        p.views.every((v) => views.includes(v)) &&
        Array.isArray(p.people) &&
        Array.isArray(p.lines)
      )
        return [
          { ...p, id: uid() },
          ...JSON.parse(localStorage.getItem(activeKey) || "[]"),
        ];
    }
  } catch {}
  return JSON.parse(localStorage.getItem(activeKey) || "null") || samples();
}
function App() {
  const [projects, set] = state(init),
    [index, select] = state(0),
    [view, tab] = state(""),
    [modal, show] = state(""),
    [draft, edit] = state({}),
    [q, query] = state(""),
    [mobile, switchPage] = state("Tasks"),
    [folded, fold] = state({ 2: true }),
    [dragging, drag] = state(false),
    [msg, say] = state(""),
    [files, upload] = state({}),
    [accent, color] = state(localStorage.accent || "#ff6b57");
  let p = projects[index];
  const patch = (obj) =>
      set((arr) => arr.map((a) => (a.id === p.id ? { ...a, ...obj } : a))),
    close = () => show(""),
    field = (key, value) => edit({ ...draft, [key]: value });
  useEffect(() => {
    try {
      localStorage.setItem(activeKey, JSON.stringify(projects));
      if (location.hash.startsWith("#copy="))
        history.replaceState(null, "", location.pathname);
    } catch {
      say("Storage full. Changes are only in this tab.");
    }
  }, [projects]);
  useEffect(() => {
    if (msg) {
      let t = setTimeout(() => say(""), 3500);
      return () => clearTimeout(t);
    }
  }, [msg]);
  useEffect(() => {
    let fn = (e) => {
      if (e.key === "Escape") close();
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show("Search");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  const save = (t) => {
    patch({
      tasks: p.tasks.some((a) => a.id === t.id)
        ? p.tasks.map((a) => (a.id === t.id ? t : a))
        : [...p.tasks, t],
    });
    close();
  };
  const task = (status, t, title = "") => {
    edit(
      t || {
        status,
        id: uid(),
        title,
        who: p.people[0],
        tag: "",
        number: Math.max(0, ...p.tasks.map((a) => a.number)) + 1,
      },
    );
    show(t ? "Edit task" : "New task");
  };
  const go = (i) => {
    select(i);
    tab("");
    query("");
    switchPage("Tasks");
    fold({ 2: true });
  };
  const link = (key) => {
    let url = p.links[key];
    if (url && /^https:\/\//i.test(url))
      window.open(url, "_blank", "noopener,noreferrer");
    else show("Connections");
  };
  let done = p.tasks.filter((t) => t.status === 2).length;
  const panels = p.views.filter((v) => v !== "Board");
  const hasTasks = p.views.includes("Board");
  const panel = panels.includes(view) ? view : panels[0];
  const mobilePage =
    mobile === "Projects"
      ? "Projects"
      : mobile === "Tasks" && hasTasks
        ? "Tasks"
        : panel
          ? "Panel"
          : "Tasks";
  const visible = p.tasks.filter((t) =>
    [t.title, t.tag, t.who].join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  const progress = p.tasks.length ? done / p.tasks.length : 0;
  function move(t, status) {
    save({ ...t, status, previous: t.status === 2 ? t.previous : t.status });
  }
  function add(e) {
    e.preventDefault();
    let title = e.target.elements.title.value.trim();
    if (!title) return;
    save({
      id: uid(),
      title,
      status: 0,
      who: "",
      tag: "",
      number: Math.max(0, ...p.tasks.map((t) => t.number)) + 1,
    });
    query("");
    fold({ ...folded, 0: false });
    e.target.reset();
    e.target.elements.title.focus();
  }
  return (
    <div
      className="shell"
      style={{ "--accent": accent }}
      data-page={mobilePage}
    >
      <aside className="col projects">
        <header>
          <h2>Projects</h2>
          <button title="New project" onClick={() => show("New project")}>
            <Plus />
          </button>
        </header>
        {hasTasks && (
          <div
            className="ring"
            aria-label={done + " of " + p.tasks.length + " tasks completed"}
          >
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="90" />
              <circle
                cx="100"
                cy="100"
                r="90"
                pathLength="100"
                strokeDasharray={progress * 100 + " 100"}
                transform="rotate(-90 100 100)"
                style={{ opacity: progress ? 1 : 0 }}
              />
            </svg>
            <div>
              <strong>
                {done}
                <span>/{p.tasks.length}</span>
              </strong>
              <small>Complete</small>
            </div>
          </div>
        )}
        <div className="project-list">
          {projects.map((a, i) => (
            <button key={a.id} aria-current={index === i} onClick={() => go(i)}>
              <i />
              {a.name}
              <span className="right">
                {a.tasks.filter((t) => t.status !== 2).length}
              </span>
            </button>
          ))}
        </div>
        <footer>
          <button title="Workspace settings" onClick={() => show("Workspace")}>
            <Settings2 />
            Settings
          </button>
          <button title="Connections" onClick={() => show("Connections")}>
            <Link2 />
          </button>
          <button title="Share" onClick={() => show("Share")}>
            <Share2 />
            Share
          </button>
        </footer>
      </aside>
      {hasTasks && (
        <main className="col tasks">
          <header>
            <h1>{p.name}</h1>
            <button title="Search tasks" onClick={() => show("Search")}>
              <Search />
            </button>
          </header>
          <p className="voice">
            {p.tasks.length === 0
              ? "What are we making?"
              : done === p.tasks.length
                ? "Wait, don't close the app. I don't know what happens to me."
                : p.tasks.length - done === 1
                  ? "One left. I already told people."
                  : p.tasks.length -
                    done +
                    " things left. We can still call it a quick project."}
          </p>
          <form key={p.id} className="quick" onSubmit={add}>
            <input
              name="title"
              placeholder="Add a task…"
              aria-label="Add a task"
              autoComplete="off"
            />
            <button
              type="button"
              title="Task details"
              onClick={(e) =>
                task(0, null, e.currentTarget.form.elements.title.value)
              }
            >
              <Ellipsis />
            </button>
            <button className="hot">Add</button>
          </form>
          {q && (
            <button className="filter" onClick={() => query("")}>
              {q}
              <X />
            </button>
          )}
          <div className="list">
            {q && !visible.length && <p>No matching tasks.</p>}
            {[1, 0, 2].map((i) => {
              const rows = visible.filter((t) => t.status === i);
              if (!rows.length && !dragging) return null;
              return (
                <section
                  key={i}
                  className={i === 2 ? "finished" : ""}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    let t = p.tasks.find(
                      (t) => t.id === e.dataTransfer.getData("text/plain"),
                    );
                    if (t) move(t, i);
                    drag(false);
                  }}
                >
                  <button
                    className="group"
                    aria-expanded={!folded[i]}
                    onClick={() => fold({ ...folded, [i]: !folded[i] })}
                  >
                    {folded[i] ? <ChevronRight /> : <ChevronDown />}
                    {stages[i]} · {rows.length}
                  </button>
                  {!folded[i] &&
                    rows.map((t) => (
                      <div
                        className="row"
                        key={t.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", t.id);
                          drag(true);
                        }}
                        onDragEnd={() => drag(false)}
                      >
                        <button
                          className="check"
                          aria-label={
                            (i === 2 ? "Reopen " : "Complete ") + t.title
                          }
                          onClick={() =>
                            move(t, i === 2 ? (t.previous ?? 0) : 2)
                          }
                        >
                          {i === 2 && <Check />}
                        </button>
                        <button className="title" onClick={() => task(i, t)}>
                          <span>{t.title}</span>
                          {t.who && <small>{t.who}</small>}
                        </button>
                      </div>
                    ))}
                </section>
              );
            })}
          </div>
        </main>
      )}
      {panel && (
        <section className="col panel">
          <header>
            <h2>{panel}</h2>
            <div className="tools">
              {panels.map((v) => {
                const I = icons[views.indexOf(v)];
                return (
                  <button
                    key={v}
                    title={v}
                    aria-pressed={panel === v}
                    onClick={() => tab(v)}
                  >
                    <I />
                  </button>
                );
              })}
            </div>
          </header>
          {panel === "Brief" && (
            <textarea
              className="doc"
              aria-label="Project brief"
              placeholder="Write your project brief…"
              value={p.brief}
              onChange={(e) => patch({ brief: e.target.value })}
            />
          )}
          {panel === "Canvas" && <Canvas p={p} patch={patch} />}
          {panel === "Files" && (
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
        </section>
      )}
      <nav>
        {[
          "Projects",
          ...(hasTasks ? ["Tasks"] : []),
          ...(panel ? ["Panel"] : []),
        ].map((v) => (
          <button
            key={v}
            aria-current={mobilePage === v}
            onClick={() => switchPage(v)}
          >
            {v === "Panel" ? panel : v}
          </button>
        ))}
      </nav>
      {modal && (
        <div
          className="veil"
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              let data = Object.fromEntries(new FormData(e.target));
              if (modal === "New project") {
                let a = project(data.name, "");
                a.people = ["Me"];
                set([...projects, a]);
                go(projects.length);
              } else if (modal.endsWith("task")) {
                save(draft);
                fold({ ...folded, [draft.status]: false });
                if (modal === "New task")
                  document.querySelector(".quick")?.reset();
              } else if (modal === "Connections") patch({ links: data });
              else if (modal === "Search") {
                query(data.search);
                switchPage("Tasks");
                fold({});
                if (!p.views.includes("Board"))
                  patch({ views: ["Board", ...p.views] });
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
                  onChange={(e) => field("status", +e.target.value)}
                >
                  {stages.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Label (optional)"
                  value={draft.tag}
                  onChange={(e) => field("tag", e.target.value)}
                />
                <select
                  value={draft.who || ""}
                  onChange={(e) => field("who", e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {p.people.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                {modal === "Edit task" && (
                  <button
                    type="button"
                    onClick={() => {
                      patch({
                        tasks: p.tasks.filter((t) => t.id !== draft.id),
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
                  Project shortcuts open in a new tab. Paste a channel,
                  repository or to-do list URL.
                </p>
                {["Discord", "GitHub", "To-do list"].map((n) => (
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
            {modal === "Share" ? (
              <>
                <p>
                  Send a snapshot of this project. Anyone with the link can open
                  an independent copy, no account needed. Includes tasks, names,
                  brief and sketches. Changes won’t sync.
                </p>
                <button
                  className="hot"
                  type="button"
                  onClick={async () => {
                    let url =
                      location.origin +
                      "/#copy=" +
                      encodeURIComponent(JSON.stringify({ ...p, links: {} }));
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
              <button className="hot">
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
      {msg && <div className="toast">{msg}</div>}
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
