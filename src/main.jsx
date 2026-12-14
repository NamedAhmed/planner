import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ChevronDown,
  ChevronRight,
  Plus,
  PanelLeft,
  Columns3,
  FileText,
  PencilRuler,
  Folder,
  Search,
  Settings2,
  Share2,
  Check,
  Ellipsis,
  MessageCircle,
  Gamepad2,
  GraduationCap,
  Orbit,
  Link2,
  Paperclip,
  ArrowUpRight,
  X,
  Undo2,
  Trash2,
  Grip,
  UserRound,
  SlidersHorizontal,
  Circle,
  CircleDashed,
  CircleCheck,
  Clock3,
  Flag,
  FolderGit2,
  Menu,
} from "lucide-react";
import "@fontsource/instrument-serif";
import "@fontsource-variable/geist";
import "./style.css";
const uid = () => crypto.randomUUID();
const views = ["Board", "Brief", "Canvas", "Files"],
  icons = [Columns3, FileText, PencilRuler, Folder],
  stages = ["Backlog", "In progress", "Done"],
  marks = [CircleDashed, Clock3, CircleCheck];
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
function Avatar({ name }) {
  return (
    <b
      className={
        "avatar " + (name === "Maya" ? "purple" : name === "Leo" ? "blue" : "")
      }
    >
      {name?.slice(0, 1).toUpperCase()}
    </b>
  );
}
function Skyline({ small = false }) {
  let seed = 34;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return (
    <svg
      className={small ? "art" : "sky"}
      viewBox="0 0 900 160"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sunset" x2="0" y2="1">
          <stop stopColor="#33283e" />
          <stop offset=".5" stopColor="#bc5555" />
          <stop offset="1" stopColor="#ff985b" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#191719" />
          <stop offset=".65" stopColor="#191719" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="900" height="160" fill="url(#sunset)" />
      <circle cx="674" cy="89" r="49" fill="#ffb875" />
      {Array.from({ length: 70 }, (_, i) => (
        <rect
          key={i}
          x={rand() * 900}
          y={rand() * 60}
          width="1.5"
          height="1.5"
          fill="#ffdca9"
          opacity={rand()}
        />
      ))}
      {Array.from({ length: 24 }, (_, i) => (
        <rect
          key={i}
          x={rand() * 900}
          y={rand() * 75 + 26}
          width={rand() * 130}
          height={rand() * 4}
          fill="#ff8967"
          opacity=".24"
        />
      ))}
      {["#83404c", "#452d40", "#211e2b"].map((color, k) =>
        Array.from({ length: 42 }, (_, i) => {
          const x = i * 23,
            y = 54 + rand() * 60 + 18 * k + (Math.abs(x - 670) < 80 ? 34 : 0);
          return (
            <g key={i}>
              <rect x={x} y={y} width="26" height="135" fill={color} />
              <rect x={x + 4} y={y - 6} width="12" height="8" fill={color} />
              {i % 4 === 0 && (
                <path d={`M${x + 8} ${y}v-27`} stroke={color} strokeWidth="2" />
              )}
              {Array.from({ length: 12 }, (_, j) => (
                <rect
                  key={j}
                  x={x + 3 + (j % 3) * 7}
                  y={y + 5 + Math.floor(j / 3) * 8}
                  width="3"
                  height="4"
                  fill={rand() > 0.68 ? "#ffb071" : color}
                  opacity=".72"
                />
              ))}
            </g>
          );
        }),
      )}
      <path
        d="M790 160V13h5v147M769 31h46v5h-46M778 19h31v4h-31M508 160V71h4v89M495 79h31v3h-31"
        fill="#191923"
      />
      <path
        d="M360 30Q440 110 510 79Q656 134 790 32Q840 60 930 40M375 50Q440 121 510 83Q671 150 797 36Q875 90 930 52"
        fill="none"
        stroke="#191923"
        strokeWidth="1.7"
      />
      {!small && <rect width="900" height="160" fill="url(#fade)" />}
    </svg>
  );
}
function App() {
  const [projects, set] = state(init),
    [index, select] = state(0),
    [view, tab] = state(""),
    [modal, show] = state(""),
    [draft, edit] = state({}),
    [q, query] = state(""),
    [side, toggle] = state(innerWidth > 760),
    [msg, say] = state(""),
    [files, upload] = state({}),
    [accent, color] = state(localStorage.accent || "#ff816c");
  let p = projects[index],
    page = p.views.includes(view) ? view : p.views[0];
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
    patch({ tasks: [...p.tasks.filter((a) => a.id !== t.id), t] });
    close();
  };
  const task = (status, t) => {
    edit(
      t || {
        status,
        id: uid(),
        title: "",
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
    if (innerWidth <= 760) toggle(false);
  };
  const link = (key) => {
    let url = p.links[key];
    if (url && /^https:\/\//i.test(url))
      window.open(url, "_blank", "noopener,noreferrer");
    else show("Connections");
  };
  let done = p.tasks.filter((t) => t.status === 2).length;
  return (
    <div className="shell" style={{ "--accent": accent }}>
      {side && (
        <>
          <div className="shade" onClick={() => toggle(false)} />
          <aside>
            <header>
              <Layers color="var(--accent)" size={24} />
              <strong>Planner</strong>
              <button
                className="right"
                title="Collapse sidebar"
                onClick={() => toggle(false)}
              >
                <PanelLeft />
              </button>
            </header>
            <button className="nav" onClick={() => show("Search")}>
              <Search />
              Search <kbd>⌘ K</kbd>
            </button>
            <div className="label">
              Projects
              <button title="New project" onClick={() => show("New project")}>
                <Plus />
              </button>
            </div>
            {projects.map((a, i) => {
              let I = [Gamepad2, Orbit, GraduationCap][i] || Folder;
              return (
                <button
                  key={a.id}
                  className={"nav " + (i === index ? "selected" : "")}
                  onClick={() => go(i)}
                >
                  <I color={["#ff937a", "#bba0ef", "#8ebee0"][i]} />
                  {a.name}
                </button>
              );
            })}
            <button className="nav faint" onClick={() => show("New project")}>
              <Plus />
              New project
            </button>
            <div className="label">
              Connections
              <button
                title="Edit connections"
                onClick={() => show("Connections")}
              >
                <Settings2 />
              </button>
            </div>
            {["Discord", "GitHub", "To-do list"].map((name, i) => {
              let I = [MessageCircle, FolderGit2, CircleCheck][i];
              return (
                <button className="nav" key={name} onClick={() => link(name)}>
                  <I />
                  {name}
                  {p.links[name] ? (
                    <ArrowUpRight className="right" />
                  ) : (
                    <Plus className="right" />
                  )}
                </button>
              );
            })}
            <footer>
              <button className="nav" onClick={() => show("Workspace")}>
                <Avatar name="Ahmed" />
                My workspace
                <Settings2 className="right" />
              </button>
            </footer>
          </aside>
        </>
      )}
      <main>
        <header>
          {!side && (
            <button title="Show sidebar" onClick={() => toggle(true)}>
              <PanelLeft />
            </button>
          )}
          <span className="crumb">Projects</span>
          <ChevronRight className="crumb" />
          <b>{p.name}</b>
          <div className="right people">
            {p.people.slice(0, 4).map((n) => (
              <Avatar name={n} key={n} />
            ))}
          </div>
          <button className="outline" onClick={() => show("Share")}>
            <Share2 />
            Share
          </button>
        </header>
        <section>
          <div className="hero">
            <Skyline />
            <div>
              <small>
                PROJECT &nbsp; / &nbsp; {String(index + 1).padStart(2, "0")}
              </small>
              <h1>{p.name}</h1>
              <span>
                {done} of {p.tasks.length} tasks complete
              </span>
              <progress value={done} max={p.tasks.length || 1} />
            </div>
          </div>
          <nav>
            {p.views.map((v) => {
              let I = icons[views.indexOf(v)];
              return (
                <button
                  key={v}
                  className={page === v ? "active" : ""}
                  onClick={() => tab(v)}
                >
                  <I />
                  {v}
                </button>
              );
            })}
            <button title="Customize panels" onClick={() => show("Workspace")}>
              <Plus />
            </button>
          </nav>
          {page === "Board" && (
            <>
              <div className="bar">
                <h2>Project board</h2>
                <button
                  className="right outline"
                  title="Search tasks"
                  onClick={() => show("Search")}
                >
                  <Search />
                  {q || ""}
                </button>
                {q && (
                  <button onClick={() => query("")}>
                    <X />
                  </button>
                )}
                <button className="hot" onClick={() => task(0)}>
                  <Plus />
                  New task
                </button>
              </div>
              <div className="board">
                {stages.map((s, i) => {
                  let tasks = p.tasks.filter(
                      (t) =>
                        t.status === i &&
                        [t.title, t.tag, t.who]
                          .join(" ")
                          .toLowerCase()
                          .includes(q.toLowerCase()),
                    ),
                    I = marks[i];
                  return (
                    <article
                      key={s}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        let t = p.tasks.find(
                          (t) => t.id === e.dataTransfer.getData("text/plain"),
                        );
                        if (t) save({ ...t, status: i });
                      }}
                    >
                      <div className="stage">
                        <I color={["#aaa6a0", "#edb460", "#75c4a2"][i]} />
                        {s}
                        <em>{tasks.length}</em>
                        <button
                          className="right"
                          title={"Add to " + s}
                          onClick={() => task(i)}
                        >
                          <Plus />
                        </button>
                      </div>
                      {tasks.map((t) => (
                        <button
                          className="card"
                          key={t.id}
                          draggable
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", t.id)
                          }
                          onClick={() => task(i, t)}
                        >
                          <small>
                            {p.name
                              .trim()
                              .split(/\s+/)
                              .slice(0, 3)
                              .map((word) => word[0])
                              .join("")
                              .toUpperCase()}
                            -{String(t.number).padStart(2, "0")}
                          </small>
                          <b>{t.title}</b>
                          <div>
                            {t.tag && (
                              <span className={"tag " + t.tag.toLowerCase()}>
                                {t.tag}
                              </span>
                            )}
                            <span className="right" />
                            <Avatar name={t.who} />
                          </div>
                        </button>
                      ))}
                      <button className="faint add" onClick={() => task(i)}>
                        <Plus />
                        Add task
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
          {page === "Brief" && (
            <textarea
              className="doc"
              aria-label="Project brief"
              placeholder="Write your project brief…"
              value={p.brief}
              onChange={(e) => patch({ brief: e.target.value })}
            />
          )}
          {page === "Canvas" && <Canvas p={p} patch={patch} />}
          {page === "Files" && (
            <>
              <h2>Files</h2>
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
      </main>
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
              } else if (modal.endsWith("task")) save(draft);
              else if (modal === "Connections") patch({ links: data });
              else if (modal === "Search") {
                query(data.search);
                tab("Board");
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
              <button type="button" className="right" onClick={close}>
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
                    {v}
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
                    {n}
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
                    ? "Filter board"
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
