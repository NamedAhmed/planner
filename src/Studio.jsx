import React, { useEffect, useState, useRef } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Plus,
  X,
  Ellipsis,
  Search,
  Share2,
  Maximize2,
  Minimize2,
  Undo2,
  Redo2,
  LockKeyhole,
  ListChecks,
  Flag,
  ArrowDown,
  ArrowUp,
} from "lucide-react";

import {
  progress,
  sectionsOf,
  sectionOf,
  toggleTask,
  moveSection,
  reorderTask,
} from "./studioModel";
import { Selection } from "./PlanTools";
import { stages, pretty, day } from "./plan";

import "./studio.css";

import {
  Meter,
  Rail,
  Controls,
  ToolWindow,
  PanelChoice,
  getPrefs,
  colors,
} from "./StudioShell";
import StudioDialogs from "./StudioDialogs";
import "./desk.css";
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
  filtering,
  say,
  closed,
  fold,
  selected,
  pick,
  selection,
}) {
  const [stepsFor, expand] = useState("");
  const [adding, add] = useState(false),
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
  const input = useRef(null);
  function drop(e, before) {
    e.preventDefault();
    e.stopPropagation();
    const obj = reorderTask(
      p,
      e.dataTransfer.getData("text/plain"),
      name,
      before,
    );
    if (obj) patch(obj);
  }
  const items = rows.filter(
    (t) => visible.has(t.id) && (!hide || t.status !== 2),
  );
  return (
    <section
      className="part"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => drop(e)}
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
              disabled={filtering}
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
              disabled={selection}
              title={"Add task to " + name}
              onClick={() => {
                fold(false);
                add(true);
                requestAnimationFrame(() => input.current?.focus());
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
          {items.map((t) => {
            const dependency =
              t.status !== 2 &&
              p.tasks.find((a) => a.id === t.after && a.status !== 2);
            const marked = selected.includes(t.id);
            return (
              <React.Fragment key={t.id}>
                <div
                  className={
                    "workrow " +
                    (t.status === 2 ? "complete" : "") +
                    (marked ? " chosen" : "")
                  }
                  onDrop={(e) => drop(e, t.id)}
                  draggable={!selection}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", t.id)
                  }
                >
                  <button
                    className={
                      selection ? "mark multick" : "mark state" + t.status
                    }
                    title={
                      selection
                        ? "Select " + t.title
                        : (t.status === 2 ? "Reopen " : "Complete ") + t.title
                    }
                    aria-pressed={selection ? marked : t.status === 2}
                    onClick={() =>
                      selection ? pick(t.id) : save(toggleTask(t))
                    }
                  >
                    {(selection ? marked : t.status === 2) && <Check />}
                  </button>
                  <button
                    className="worktitle"
                    onClick={() => (selection ? pick(t.id) : open(t))}
                  >
                    <span>
                      {t.status !== 2 &&
                        ["High", "Urgent"].includes(t.priority) && (
                          <Flag
                            className={"prio " + t.priority}
                            aria-label={t.priority}
                          />
                        )}
                      {t.title}
                    </span>
                    {t.end && t.status !== 2 && (
                      <small
                        className={"duedate " + (t.end < day() ? "late" : "")}
                      >
                        {t.end === day() ? "Today" : pretty(t.end)}
                      </small>
                    )}
                    {t.who && (
                      <b
                        title={t.who}
                        style={{
                          "--tint":
                            colors[
                              Math.max(0, p.people.indexOf(t.who)) %
                                colors.length
                            ],
                        }}
                      >
                        {t.who[0].toUpperCase()}
                      </b>
                    )}
                  </button>
                  {!selection && dependency && (
                    <button
                      className="locked"
                      title={"Open prerequisite " + dependency.title}
                      onClick={() => open(dependency)}
                    >
                      <LockKeyhole />
                    </button>
                  )}
                  {!selection && t.steps?.length > 0 && (
                    <button
                      className="stepbadge"
                      aria-expanded={stepsFor === t.id}
                      title={"Steps for " + t.title}
                      onClick={() => expand(stepsFor === t.id ? "" : t.id)}
                    >
                      <ListChecks />
                      {t.steps.filter((s) => s.done).length}/{t.steps.length}
                    </button>
                  )}
                </div>
                {!selection && t.steps?.length > 0 && stepsFor === t.id && (
                  <div className="nestedsteps">
                    {t.steps.map((s) => (
                      <label key={s.id}>
                        <input
                          type="checkbox"
                          checked={!!s.done}
                          onChange={() =>
                            save({
                              ...t,
                              steps: t.steps.map((a) =>
                                a === s ? { ...a, done: !a.done } : a,
                              ),
                            })
                          }
                        />
                        <span>{s.title}</span>
                      </label>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
          {!selection && (adding || !total) && (
            <form
              className="inline addinline"
              onSubmit={(e) => {
                e.preventDefault();
                if (create(e.target.elements.title.value, { tag: name })) {
                  e.target.reset();
                  add(true);
                  e.target.elements.title.rows = 1;
                  e.target.elements.title.focus();
                }
              }}
            >
              <Plus />
              <textarea
                ref={input}
                rows="1"
                name="title"
                autoFocus={adding}
                onInput={(e) =>
                  (e.target.rows = Math.min(
                    6,
                    e.target.value.split("\n").length,
                  ))
                }
                placeholder={"Add a task to " + name + "…"}
                onKeyDown={(e) => {
                  if (e.key === "Escape") add(false);
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form.requestSubmit();
                  }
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
  const { p, patch, show, open, say, q, query, zoom, focus } = props;
  const [filter, choose] = useState(null);
  const previousCount = useRef(p.tasks.length);
  useEffect(() => {
    if (p.tasks.length > previousCount.current) choose(null);
    previousCount.current = p.tasks.length;
  }, [p.tasks.length]);
  const tasks = props.tasks.filter(
    (t) =>
      filter === null ||
      (filter === "open" ? t.status !== 2 : t.status === filter),
  );
  const filtering = !!q || filter !== null;
  useEffect(() => {
    if (q) choose(null);
  }, [q]);

  const { prefs, update, undoPlan, canUndo, canRedo, modal } = props;
  const [adding, add] = useState(false),
    [selection, select] = useState(false),
    [selected, mark] = useState([]);
  const hide = !filtering && !!prefs.hide,
    folded = prefs.folded || [];
  function finish() {
    select(false);
    mark([]);
  }
  function pick(id) {
    mark((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }
  useEffect(() => {
    function handle(e) {
      if (
        modal ||
        props.picking ||
        e.target.closest(".sketchpad") ||
        e.target.closest("input,textarea,select,[contenteditable=true]")
      )
        return;
      if (e.key === "Escape") {
        finish();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.repeat) {
        if (e.key.toLowerCase() === "n") {
          e.preventDefault();
          open(null);
        }
        if (e.key === "/") {
          e.preventDefault();
          show("Search");
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        finish();
        undoPlan(e.shiftKey);
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  const sections = sectionsOf(p),
    visible = new Set(tasks.map((t) => t.id));
  const collapsed =
    sections.length > 0 && sections.every((n) => folded.includes(n));
  const selectable = tasks
    .filter(
      (t) =>
        filtering ||
        (!folded.includes(sectionOf(t)) && (!hide || t.status !== 2)),
    )
    .map((t) => t.id);
  const allSelected =
    selectable.length > 0 && selectable.every((id) => selected.includes(id));
  const parts = useRef(null);
  useEffect(() => {
    const box = parts.current,
      key = "studio-scroll-" + p.id;
    box.scrollTop = Number(sessionStorage.getItem(key)) || 0;
    const store = () => sessionStorage.setItem(key, box.scrollTop);
    box.addEventListener("scroll", store);
    return () => box.removeEventListener("scroll", store);
  }, [p.id]);
  function insert(name) {
    const v = name.trim();
    if (!v) return;
    if (sections.includes(v)) return say("That section already exists.");
    patch({ sections: [...sections, v] });
    query("");
    add(false);
    update({ folded: folded.filter((n) => n !== v) });
  }
  return (
    <section className="planpane glass">
      <div className="planhead">
        <div className="scaption">
          <button
            title="Switch project"
            className="projectname"
            onClick={() => show("Projects")}
          >
            <h1>{p.name}</h1>
            <ChevronDown />
          </button>
          {p.deadline && (
            <button className="targetdate" onClick={() => show("Workspace")}>
              Due {pretty(p.deadline)}
            </button>
          )}
          <div className="spacer" />
          <button
            title="Undo plan change"
            disabled={!canUndo}
            onClick={() => {
              finish();
              undoPlan();
            }}
          >
            <Undo2 />
          </button>
          <button
            title="Redo plan change"
            disabled={!canRedo}
            onClick={() => {
              finish();
              undoPlan(true);
            }}
          >
            <Redo2 />
          </button>
          <button title="Search tasks" onClick={() => show("Search")}>
            <Search />
          </button>
          <button title="Project tools" onClick={() => show("Tools")}>
            <Ellipsis />
          </button>
          <button
            title="Share"
            className="sharebutton"
            onClick={() => show("Share")}
          >
            <Share2 />
            <span>Share</span>
          </button>
          <button
            className="enlarge"
            title={zoom === "plan" ? "Restore plan" : "Expand plan"}
            onClick={() => focus(zoom ? "" : "plan")}
          >
            {zoom ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className="plancore">
        <Meter
          p={p}
          filter={filter}
          choose={(v) => {
            finish();
            query("");
            choose(v);
            parts.current.scrollTop = 0;
          }}
        />
        <div className="taskzone">
          <div className="planstats">
            {filtering ? (
              <button
                className="clearfilter"
                onClick={() => {
                  query("");
                  choose(null);
                  finish();
                }}
              >
                {tasks.length} ·{" "}
                {q || (filter === "open" ? "Open" : stages[filter])}
                <X />
              </button>
            ) : (
              <span>
                {sections.length}{" "}
                {sections.length === 1 ? "section" : "sections"}
              </span>
            )}
            <div className="spacer" />
            <button
              aria-pressed={selection}
              onClick={() => (selection ? finish() : select(true))}
            >
              {selection ? "Cancel" : "Select"}
            </button>
            {!filtering && (
              <>
                <button
                  aria-pressed={hide}
                  onClick={() => {
                    finish();
                    update({ hide: !hide });
                  }}
                >
                  {hide ? "Show done" : "Hide done"}
                </button>
                <button
                  title={collapsed ? "Expand all" : "Collapse all"}
                  onClick={() => update({ folded: collapsed ? [] : sections })}
                >
                  {collapsed ? <ChevronDown /> : <ChevronUp />}
                </button>
              </>
            )}
            <button
              className="newsection"
              onClick={() => {
                add(true);
                finish();
              }}
            >
              <Plus />
              Add section
            </button>
          </div>
          {adding && (
            <form
              className="inline newpart"
              onSubmit={(e) => {
                e.preventDefault();
                insert(e.target.elements.section.value);
                choose(null);
                requestAnimationFrame(() =>
                  parts.current?.lastElementChild?.scrollIntoView({
                    block: "nearest",
                  }),
                );
              }}
            >
              <input
                name="section"
                aria-label="Section name"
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
          )}
          {selection && (
            <Selection
              {...{ p, patch, say, finish, allSelected }}
              ids={selected.filter((id) => selectable.includes(id))}
              chooseAll={() => mark(allSelected ? [] : selectable)}
            />
          )}
          <div
            className={"parts" + (prefs.list ? " listparts" : "")}
            ref={parts}
          >
            {filtering && !tasks.length && <p>No tasks match this filter.</p>}
            {sections.map((name) => {
              const rows = p.tasks.filter((t) => sectionOf(t) === name);
              if (filtering && !rows.some((t) => visible.has(t.id)))
                return null;
              return (
                <Section
                  key={name}
                  {...props}
                  {...{
                    name,
                    rows,
                    visible,
                    hide,
                    filtering,
                    selected,
                    pick,
                    selection,
                  }}
                  closed={!filtering && folded.includes(name)}
                  fold={(v) =>
                    update({
                      folded: v
                        ? [...folded, name]
                        : folded.filter((a) => a !== name),
                    })
                  }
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
          </div>
        </div>
      </div>
    </section>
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
export default function Studio(props) {
  const { p, show, modal } = props;
  const [prefs, change] = useState(() => getPrefs(p.id)),
    [zoom, focus] = useState(""),
    [mobile, tab] = useState("plan"),
    [side, pick] = useState(null);
  const { expanded = false, split = 50, top = 52, slots, rail = true } = prefs;
  function update(obj) {
    const next = { ...prefs, ...obj };
    change(next);
    try {
      localStorage.setItem("studio-" + p.id, JSON.stringify(next));
    } catch {
      props.say("Couldn’t save layout on this device.");
    }
  }
  function setSlots(next, v, layout = {}) {
    update({ ...layout, slots: next });
    focus("");
    if (v) tab(v);
    else if (!next.includes(mobile)) tab("plan");
  }
  useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape" && !modal) {
        if (side !== null) pick(null);
        else focus("");
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [modal, side]);
  useEffect(() => {
    const narrow = matchMedia("(max-width: 800px)");
    const adapt = () => {
      if (narrow.matches) focus("");
    };
    narrow.addEventListener("change", adapt);
    return () => narrow.removeEventListener("change", adapt);
  }, []);
  const controls = <Controls {...{ show, slots, tab, mobile, pick }} />;
  const custom = { ...props, prefs, update };
  return (
    <main
      className={[
        "studio",
        rail ? "" : "norail",
        zoom ? "zoomed" : "",
        slots.length ? "" : "solo",
        prefs.compact ? "compact" : "",
        prefs.owners === false ? "noowners" : "",
        prefs.dates === false ? "nodates" : "",
      ].join(" ")}
      data-tab={mobile}
      style={{
        "--split": split + "%",
        "--top": top + "%",
        "--accent": p.tint || props.accent,
        "--glass": (prefs.shade ?? 50) / 100,
      }}
    >
      {rail ? (
        <Rail
          {...props}
          expanded={expanded}
          setExpanded={(v) => update({ expanded: v })}
        >
          {controls}
        </Rail>
      ) : (
        <div className="noRailControls">{controls}</div>
      )}
      <div className="stagearea">
        <div
          className={
            "workplan " +
            (mobile === "plan" ? "currentpanel " : "") +
            (zoom === "plan" ? "big" : "")
          }
        >
          <Plan {...custom} zoom={zoom} focus={focus} picking={side !== null} />
        </div>
        {slots.length > 0 && (
          <>
            <Split
              label="Resize project and panels"
              vertical
              initial={top}
              reset={52}
              onChange={(v) => update({ top: Math.max(34, Math.min(70, v)) })}
            />
            <div className={"dock count" + slots.length}>
              {slots.map((v, i) => (
                <React.Fragment key={v}>
                  {i === 1 && (
                    <Split
                      label="Resize lower panels"
                      initial={split}
                      reset={50}
                      onChange={(v) =>
                        update({ split: Math.max(30, Math.min(70, v)) })
                      }
                    />
                  )}
                  <ToolWindow
                    {...custom}
                    id={v}
                    index={i}
                    zoom={zoom}
                    focus={focus}
                    mobile={mobile}
                    pick={pick}
                    hide={() => setSlots(slots.filter((s) => s !== v))}
                  />
                </React.Fragment>
              ))}
            </div>
          </>
        )}
      </div>
      {side !== null && (
        <PanelChoice
          prefs={prefs}
          update={update}
          slots={slots}
          change={setSlots}
          side={side}
          setSide={pick}
          close={() => pick(null)}
        />
      )}
      {modal && <StudioDialogs key={modal} {...custom} tab={tab} pick={pick} />}
    </main>
  );
}
