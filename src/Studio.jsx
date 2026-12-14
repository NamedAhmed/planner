import React, { useEffect, useState, useRef } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Plus,
  X,
  Ellipsis,
  Settings2,
  FolderOpen,
  Layers,
  Search,
  PanelsTopLeft,
  Share2,
  Gamepad2,
  GraduationCap,
  Globe,
  Maximize2,
  Minimize2,
  MessageCircle,
  ArrowUpRight,
  NotebookPen,
  PencilRuler,
  ListChecks,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import { Picker } from "./Workspaces";
import {
  progress,
  sectionsOf,
  sectionOf,
  toggleTask,
  moveSection,
  channelID,
} from "./studioModel";
import { uid, pretty } from "./plan";
import Sketch from "./Sketch";
import "./studio.css";

const tools = {
  sketch: ["Whiteboard", PencilRuler],
  notes: ["Notes", NotebookPen],
  discord: ["Discord", MessageCircle],
};
const order = Object.keys(tools);
const colors = ["#88c9ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];
function projectIcon(name) {
  return /night shift|game/i.test(name)
    ? Gamepad2
    : /physics|school|presentation/i.test(name)
      ? GraduationCap
      : /portfolio|site/i.test(name)
        ? Globe
        : FolderOpen;
}
function Rail({
  p,
  projects,
  go,
  show,
  expanded,
  setExpanded,
  mode,
  switchLayout,
  children,
}) {
  return (
    <aside className={"projectrail glass " + (expanded ? "expanded" : "")}>
      <button
        className="brand"
        title={expanded ? "Collapse projects" : "Expand projects"}
        onClick={() => setExpanded(!expanded)}
      >
        <Layers />
        {expanded && "Projects"}
      </button>
      <div className="railitems">
        {projects.map((a, i) => {
          let Icon = projectIcon(a.name);
          return (
            <button
              title={a.name}
              key={a.id}
              aria-current={a.id === p.id}
              onClick={() => go(a.id)}
              style={{ "--tint": colors[i % colors.length] }}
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
      </div>
      {children}
      <div className="railbottom">
        <Picker mode={mode} switchLayout={switchLayout} />
        <button title="Project settings" onClick={() => show("Workspace")}>
          <Settings2 />
          {expanded && "Settings"}
        </button>
      </div>
    </aside>
  );
}
function Section({
  name,
  rows,
  visible,
  p,
  save,
  create,
  open,
  patch,
  hide,
  query,
  say,
  collapsed,
}) {
  const [closed, fold] = useState(collapsed),
    [adding, add] = useState(false),
    [editing, edit] = useState(false),
    [menu, more] = useState(false);
  const { done, total, percent } = progress(rows);
  const sections = sectionsOf(p),
    i = sections.indexOf(name);
  function reorder(delta) {
    [sections[i], sections[i + delta]] = [sections[i + delta], sections[i]];
    patch({ sections });
    more(false);
  }
  const items = rows.filter(
    (t) => visible.has(t.id) && (!hide || t.status !== 2),
  );
  return (
    <section
      className="part"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const t = p.tasks.find(
          (a) => a.id === e.dataTransfer.getData("text/plain"),
        );
        if (t && sectionOf(t) !== name)
          patch({
            sections,
            tasks: p.tasks.map((a) =>
              a.id === t.id ? { ...a, tag: name } : a,
            ),
          });
      }}
    >
      <div className="parthead">
        {editing ? (
          <form
            className="inline"
            onSubmit={(e) => {
              e.preventDefault();
              const v = e.target.elements.rename.value.trim();
              if (!v) return;
              if (v !== name && sections.includes(v))
                return say("That section already exists.");
              patch(moveSection(p, name, v));
              edit(false);
            }}
          >
            <input
              name="rename"
              aria-label="Section name"
              autoFocus
              defaultValue={name}
              onKeyDown={(e) => {
                if (e.key === "Escape") edit(false);
              }}
            />
            <button title="Save section">
              <Check />
            </button>
            <button
              type="button"
              title="Cancel rename"
              onClick={() => edit(false)}
            >
              <X />
            </button>
          </form>
        ) : (
          <>
            <button
              className="partname"
              aria-expanded={!closed}
              onClick={() => fold(!closed)}
            >
              {closed ? <ChevronRight /> : <ChevronDown />}
              <strong>{name}</strong>
              <small>
                {done}/{total}
              </small>
            </button>
            <div className="partprogress">
              <div>
                <i style={{ width: percent + "%" }} />
              </div>
              <span>{percent}%</span>
            </div>
            <button
              title={"Add task to " + name}
              onClick={() => {
                fold(false);
                add(true);
              }}
            >
              <Plus />
            </button>
            <button title={"Options for " + name} onClick={() => more(!menu)}>
              <Ellipsis />
            </button>
          </>
        )}
      </div>
      {menu && (
        <div className="partmenu">
          <button
            onClick={() => {
              edit(true);
              more(false);
            }}
          >
            Rename
          </button>
          <button disabled={i === 0} onClick={() => reorder(-1)}>
            <ArrowUp />
            Up
          </button>
          <button
            disabled={i === sections.length - 1}
            onClick={() => reorder(1)}
          >
            <ArrowDown />
            Down
          </button>
          {!total && (
            <button onClick={() => patch(moveSection(p, name, ""))}>
              Remove
            </button>
          )}
        </div>
      )}
      {!closed && (
        <>
          {items.map((t) => (
            <div
              key={t.id}
              className={"workrow " + (t.status === 2 ? "complete" : "")}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
            >
              <button
                className={"mark state" + t.status}
                title={(t.status === 2 ? "Reopen " : "Complete ") + t.title}
                aria-pressed={t.status === 2}
                onClick={() => save(toggleTask(t))}
              >
                {t.status === 2 && <Check />}
              </button>
              <button className="worktitle" onClick={() => open(t)}>
                <span>{t.title}</span>
                {t.end && t.status !== 2 && <small>{pretty(t.end)}</small>}
                {t.who && (
                  <b
                    title={t.who}
                    style={{
                      "--tint":
                        colors[
                          Math.max(0, p.people.indexOf(t.who)) % colors.length
                        ],
                    }}
                  >
                    {t.who[0].toUpperCase()}
                  </b>
                )}
              </button>
            </div>
          ))}
          {(adding || !total) && (
            <form
              className="inline addinline"
              onSubmit={(e) => {
                e.preventDefault();
                if (create(e.target.elements.title.value, { tag: name })) {
                  e.target.reset();
                  e.target.elements.title.focus();
                }
              }}
            >
              <Plus />
              <input
                name="title"
                autoFocus={adding}
                placeholder={"Add a task to " + name + "…"}
                onKeyDown={(e) => {
                  if (e.key === "Escape") add(false);
                }}
              />
              <button title="Add task">Add</button>
              {total > 0 && (
                <button
                  title="Close input"
                  type="button"
                  onClick={() => add(false)}
                >
                  <X />
                </button>
              )}
            </form>
          )}
        </>
      )}
    </section>
  );
}
function Plan(props) {
  const { p, tasks, patch, show, open, say, q, query } = props;
  const [adding, add] = useState(false),
    [hide, setHide] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const { done, total, percent } = progress(p.tasks),
    sections = sectionsOf(p),
    visible = new Set(tasks.map((t) => t.id));
  function insert(name) {
    const v = name.trim();
    if (!v) return;
    if (sections.includes(v)) return say("That section already exists.");
    patch({ sections: [...sections, v] });
    query("");
    add(false);
    setCollapsed(false);
  }
  return (
    <section className="planpane glass">
      <div className="planhead">
        <div className="scaption">
          <button title="Switch project" onClick={() => show("Projects")}>
            <FolderOpen />
            Projects <ChevronRight />
          </button>
          <div className="spacer" />
          <button title="Search tasks" onClick={() => show("Search")}>
            <Search />
          </button>
          <button title="Project tools" onClick={() => show("Tools")}>
            <Ellipsis />
          </button>
          <button title="Share" onClick={() => show("Share")}>
            <Share2 />
            Share
          </button>
        </div>
        <div className="projecttitle">
          <h1>{p.name}</h1>
          <strong aria-live="polite">{percent}%</strong>
        </div>
        <div className="mastertrack">
          <div style={{ width: percent + "%" }} />
        </div>
        <div className="planstats">
          <span>
            {done} of {total} tasks done
          </span>
          <div className="spacer" />
          <button aria-pressed={hide} onClick={() => setHide(!hide)}>
            {hide ? "Show done" : "Hide done"}
          </button>
          <button
            title={collapsed ? "Expand all" : "Collapse all"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <ChevronDown /> : <ChevronUp />}
          </button>
        </div>
      </div>
      <div className="parts">
        {q && !tasks.length && <p>No tasks match your search.</p>}
        {sections.map((name) => {
          const rows = p.tasks.filter((t) => sectionOf(t) === name);
          if (q && !rows.some((t) => visible.has(t.id))) return null;
          return (
            <Section
              key={name + collapsed}
              {...props}
              {...{ name, rows, visible, hide, collapsed }}
            />
          );
        })}
        {!sections.length && (
          <div className="starter">
            <h2>What are the parts of this project?</h2>
            <p>Start with one section, or use a starting set.</p>
            <div>
              {Object.entries({
                App: [
                  "Research",
                  "Prototype",
                  "Design",
                  "Development",
                  "Testing",
                  "Release",
                ],
                Game: [
                  "Concept",
                  "Art",
                  "Gameplay",
                  "Sound",
                  "Playtesting",
                  "Polish",
                ],
                School: [
                  "Research",
                  "Outline",
                  "First draft",
                  "Review",
                  "Presentation",
                ],
              }).map(([label, names]) => (
                <button
                  key={label}
                  title={names.join(", ")}
                  onClick={() => patch({ sections: names })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {adding ? (
          <form
            className="inline newpart"
            onSubmit={(e) => {
              e.preventDefault();
              insert(e.target.elements.section.value);
            }}
          >
            <input
              name="section"
              autoFocus
              placeholder="Section name"
              onKeyDown={(e) => {
                if (e.key === "Escape") add(false);
              }}
            />
            <button>Add section</button>
            <button
              type="button"
              title="Cancel section"
              onClick={() => add(false)}
            >
              <X />
            </button>
          </form>
        ) : (
          <button className="newpart" onClick={() => add(true)}>
            <Plus />
            Add section
          </button>
        )}
      </div>
    </section>
  );
}
function Notes({ p, patch }) {
  const [id, select] = useState(
      () => localStorage.getItem("studio-note-" + p.id) || "brief",
    ),
    [creating, start] = useState(false);
  useEffect(() => {
    localStorage.setItem("studio-note-" + p.id, id);
  }, [p.id, id]);
  const notes = p.notes || [],
    current = notes.find((n) => n.id === id);
  return (
    <div className="pad">
      <div className="notechoose">
        {creating ? (
          <form
            className="inline"
            onSubmit={(e) => {
              e.preventDefault();
              const title = e.target.elements.title.value.trim();
              if (!title) return;
              const n = { id: uid(), title, text: "" };
              patch({ notes: [...notes, n] });
              select(n.id);
              start(false);
            }}
          >
            <input placeholder="Note title" name="title" autoFocus />
            <button title="Create note">
              <Check />
            </button>
            <button
              type="button"
              title="Cancel note"
              onClick={() => start(false)}
            >
              <X />
            </button>
          </form>
        ) : (
          <>
            <select
              aria-label="Choose note"
              value={current?.id || "brief"}
              onChange={(e) => select(e.target.value)}
            >
              <option value="brief">Project brief</option>
              {notes.map((n) => (
                <option value={n.id} key={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
            <button title="New note" onClick={() => start(true)}>
              <Plus />
            </button>
          </>
        )}
      </div>
      <textarea
        key={id}
        aria-label="Project notes"
        placeholder="Jot down an idea…"
        value={current ? current.text : p.brief}
        onChange={(e) =>
          patch(
            current
              ? {
                  notes: notes.map((n) =>
                    n.id === id ? { ...n, text: e.target.value } : n,
                  ),
                }
              : { brief: e.target.value },
          )
        }
      />
    </div>
  );
}
function Discord({ p, patch }) {
  const url = p.links?.Discord || "",
    id = channelID(url);
  const [enabled, set] = useState(false),
    [editing, edit] = useState(!id);
  return (
    <div className="chat">
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = e.target.elements.channel.value.trim();
            if (value && !channelID(value))
              return e.target.elements.channel.setCustomValidity(
                "Paste a Discord server channel link.",
              );
            patch({ links: { ...p.links, Discord: value } });
            set(false);
            edit(!value);
          }}
        >
          <p>
            Copy a server channel link from Discord. Direct messages aren’t
            supported.
          </p>
          <input
            name="channel"
            type="url"
            aria-label="Channel link"
            onChange={(e) => e.target.setCustomValidity("")}
            placeholder="https://discord.com/channels/…"
            defaultValue={url}
          />
          <button>Save channel</button>
        </form>
      ) : (
        <>
          <div className="chatlinks">
            <a href={url} target="_blank" rel="noreferrer">
              Open Discord <ArrowUpRight />
            </a>
            <button onClick={() => edit(true)}>Change channel</button>
          </div>
          {enabled ? (
            <iframe
              title="Discord channel"
              src={"https://e.widgetbot.io/channels/" + id}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="connect">
              <p>
                Embedded chat requires{" "}
                <a
                  href="https://docs.widgetbot.io/tutorial/"
                  target="_blank"
                  rel="noreferrer"
                >
                  WidgetBot
                </a>{" "}
                on your server. Loading it shares the channel and server IDs
                with WidgetBot. Check channel visibility before enabling.
              </p>
              <button onClick={() => set(true)}>Load channel</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function Split({ vertical = false, onChange, initial, reset, label }) {
  const drag = useRef(null);
  return (
    <div
      className="split"
      title={label}
      role="separator"
      aria-label={label}
      aria-valuenow={Math.round(initial)}
      aria-orientation={vertical ? "horizontal" : "vertical"}
      tabIndex={0}
      onDoubleClick={() => onChange(reset)}
      onKeyDown={(e) => {
        if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          onChange(
            initial + (["ArrowUp", "ArrowLeft"].includes(e.key) ? -3 : 3),
          );
        }
      }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.parentElement.getBoundingClientRect();
        drag.current = {
          start: vertical ? e.clientY : e.clientX,
          size: vertical ? rect.height : rect.width,
          value: initial,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d)
          onChange(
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
function getPrefs(id) {
  try {
    return JSON.parse(localStorage.getItem("studio-" + id)) || {};
  } catch {
    return {};
  }
}
export default function Studio(props) {
  const { p, show } = props;
  const [prefs, change] = useState(() => getPrefs(p.id)),
    [zoom, focus] = useState(""),
    [mobile, tab] = useState("plan"),
    [picker, customise] = useState(false);
  const {
    expanded = false,
    width = 55,
    height = 54,
    panels = ["sketch", "notes"],
    rail = true,
  } = prefs;

  function update(obj) {
    change((prev) => {
      const value = { ...prev, ...obj };
      try {
        localStorage.setItem("studio-" + p.id, JSON.stringify(value));
      } catch {}
      return value;
    });
  }
  function flip(v) {
    const next = panels.includes(v)
      ? panels.filter((i) => i !== v)
      : [...panels, v];
    update({ panels: next });
    if (mobile === v) tab("plan");
  }
  function size(key, n) {
    update({
      [key]: Math.min(
        key === "width" ? 70 : 74,
        Math.max(key === "width" ? 36 : 26, n),
      ),
    });
  }
  useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape") {
        focus("");
        customise(false);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const ordered = order.filter((v) => panels.includes(v));
  const controls = (
    <div className="panelstrip">
      <button
        className="mobileprojects"
        title="Projects"
        onClick={() => show("Projects")}
      >
        <Layers />
      </button>
      <button
        className="plantab"
        aria-pressed={mobile === "plan"}
        onClick={() => tab("plan")}
      >
        <ListChecks />
        Plan
      </button>
      {order.map((v) => {
        let [name, Icon] = tools[v];
        return (
          <button
            title={name}
            key={v}
            aria-pressed={panels.includes(v)}
            className={mobile === v ? "now" : ""}
            onClick={() => {
              if (matchMedia("(max-width: 800px)").matches) {
                if (!panels.includes(v)) flip(v);
                tab(v);
              } else flip(v);
            }}
          >
            <Icon />
            <span>{name}</span>
          </button>
        );
      })}
      <button
        title="Customize panels"
        aria-pressed={picker}
        onClick={() => customise(!picker)}
      >
        <PanelsTopLeft />
      </button>
    </div>
  );
  return (
    <main
      className={
        "studio " +
        (rail ? "" : "norail ") +
        (zoom ? "zoomed " : "") +
        (panels.length ? "" : "solo")
      }
      style={{ "--planwidth": width + "%", "--sketchheight": height + "%" }}
      data-tab={mobile}
    >
      {rail ? (
        <Rail
          {...props}
          expanded={expanded}
          setExpanded={(expanded) => update({ expanded })}
        >
          {controls}
        </Rail>
      ) : (
        <div className="noRailControls">{controls}</div>
      )}
      <div className="stagearea">
        <div
          className={"workplan " + (mobile === "plan" ? "currentpanel" : "")}
        >
          <Plan {...props} />
        </div>
        {panels.length > 0 && (
          <>
            <Split
              label="Resize project and panels"
              initial={width}
              reset={55}
              onChange={(n) => size("width", n)}
            />
            <div className={"dock count" + ordered.length}>
              {ordered.map((v, i) => {
                const [name, Icon] = tools[v];
                return (
                  <React.Fragment key={v}>
                    {i === 1 && (
                      <Split
                        label="Resize stacked panels"
                        vertical
                        initial={height}
                        reset={54}
                        onChange={(n) => size("height", n)}
                      />
                    )}
                    <section
                      className={
                        "toolpanel glass " +
                        v +
                        (zoom === v ? " big" : "") +
                        (mobile === v ? " currentpanel" : "")
                      }
                    >
                      <div className="toolhead">
                        <Icon />
                        <h2>{name}</h2>
                        <div className="spacer" />
                        <button
                          title={(zoom === v ? "Restore " : "Expand ") + name}
                          onClick={() => focus(zoom === v ? "" : v)}
                        >
                          {zoom === v ? <Minimize2 /> : <Maximize2 />}
                        </button>
                        <button
                          title={"Hide " + name}
                          onClick={() => {
                            focus("");
                            flip(v);
                          }}
                        >
                          <X />
                        </button>
                      </div>
                      {v === "sketch" ? (
                        <Sketch {...props} />
                      ) : v === "notes" ? (
                        <Notes {...props} />
                      ) : (
                        <Discord {...props} />
                      )}
                    </section>
                  </React.Fragment>
                );
              })}
            </div>
          </>
        )}
      </div>
      {picker && (
        <div
          className="panelveil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) customise(false);
          }}
        >
          <div className="panelmenu glass">
            <div className="toolhead">
              <h2>Panels</h2>
              <div className="spacer" />
              <button title="Close panels" onClick={() => customise(false)}>
                <X />
              </button>
            </div>
            <label className="railpref">
              <input
                type="checkbox"
                checked={rail}
                onChange={() => update({ rail: !rail })}
              />
              Project bar
            </label>
            {order.map((v) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={panels.includes(v)}
                  onChange={() => flip(v)}
                />
                {tools[v][0]}
              </label>
            ))}
            <button
              onClick={() => {
                update({
                  panels: ["sketch", "notes"],
                  width: 55,
                  height: 54,
                  rail: true,
                  expanded: false,
                });
                tab("plan");
                customise(false);
              }}
            >
              Reset panels
            </button>
            <Picker {...props} />
          </div>
        </div>
      )}
    </main>
  );
}
