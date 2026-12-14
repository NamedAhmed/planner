import React, { useState, useRef } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  ZoomIn,
  ZoomOut,
  UserRoundPlus,
  ArrowRight,
} from "lucide-react";
import { day, pretty, shift, stages, schedule } from "./plan";
import { sectionOf, sectionsOf, toggleTask, progress } from "./studioModel";
import {
  monthDays,
  changeMonth,
  setStage,
  moveDue,
  spanOnGrid,
  dependencyMap,
} from "./panelModel";
import "./schedule.css";

function drag(e, t) {
  e.dataTransfer.setData("text/plain", t.id);
  e.dataTransfer.effectAllowed = "move";
}
function Drop({ as: Tag = "div", tasks, move, className, children, ...props }) {
  const [over, hover] = useState(false);
  return (
    <Tag
      className={className + (over ? " dropover" : "")}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("text/plain")) {
          e.preventDefault();
          hover(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) hover(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        const t = tasks.find(
          (t) => t.id === e.dataTransfer.getData("text/plain"),
        );
        if (t) move(t);
      }}
      {...props}
    >
      {children}
    </Tag>
  );
}
function MiniTask({ t, open, save, showOwner = true, showSection = true }) {
  return (
    <div className="minitask" draggable onDragStart={(e) => drag(e, t)}>
      <button
        title={(t.status === 2 ? "Reopen from panel " : "Finish ") + t.title}
        className={"minicheck s" + t.status}
        onClick={() => save(toggleTask(t))}
      >
        {t.status === 2 && <Check />}
      </button>
      <button className="minititle" onClick={() => open(t)}>
        {t.title}
        <small>
          {[
            showSection && sectionOf(t),
            showOwner && t.who,
            t.end && pretty(t.end),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </button>
    </div>
  );
}
function Toolbar({ children }) {
  return <div className="panelbar">{children}</div>;
}
function SectionFilter({ p, value, onChange }) {
  return (
    <select
      aria-label="Filter panel by section"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All sections</option>
      {sectionsOf(p).map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
function GroupPanel({ p, open, save, show, team = false }) {
  const [section, choose] = useState(""),
    [hide, change] = useState(team);
  const groups = team
    ? [
        ...new Set([
          ...p.people,
          ...p.tasks.map((t) => t.who).filter(Boolean),
          "",
        ]),
      ]
    : stages;
  const filter = sectionsOf(p).includes(section) ? section : "";
  const tasks = p.tasks.filter((t) => !filter || sectionOf(t) === filter);
  return (
    <>
      <Toolbar>
        <SectionFilter p={p} value={filter} onChange={choose} />
        <div className="spacer" />
        {team && (
          <>
            <button onClick={() => change(!hide)}>
              {hide ? "Include done" : "Open only"}
            </button>
            <button title="Manage people" onClick={() => show("People")}>
              <UserRoundPlus />
            </button>
          </>
        )}
      </Toolbar>
      <div className="groupgrid scrollpane">
        {groups.map((g, i) => {
          const rows = tasks.filter((t) =>
              team ? (t.who || "") === g : t.status === i,
            ),
            title = g || "Unassigned",
            shown = rows.filter((t) => !hide || t.status !== 2);
          const complete = progress(rows);
          const defaults = team ? { who: g } : { status: i };
          return (
            <Drop
              tasks={p.tasks}
              move={(t) => save(team ? { ...t, who: g } : setStage(t, i))}
              key={g}
              className="workgroup"
              aria-label={title}
            >
              <div className="grouphead">
                {team ? (
                  <b>{title.slice(0, 1)}</b>
                ) : (
                  <i className={"statusdot s" + i} />
                )}
                <span>{title}</span>
                <small>{shown.length}</small>
                <button
                  title={"Create task in " + title}
                  onClick={() => open(null, { ...defaults, tag: filter })}
                >
                  <Plus />
                </button>
              </div>
              {team && (
                <div
                  className="grouptrack"
                  title={complete.done + " of " + complete.total + " complete"}
                >
                  <i style={{ width: complete.percent + "%" }} />
                </div>
              )}
              {shown.map((t) => (
                <MiniTask
                  key={t.id}
                  {...{ t, open, save }}
                  showOwner={!team}
                  showSection={!filter}
                />
              ))}
              {!shown.length && (
                <button
                  className="ghostadd"
                  onClick={() => open(null, { ...defaults, tag: filter })}
                >
                  <Plus />
                  Add task
                </button>
              )}
            </Drop>
          );
        })}
      </div>
    </>
  );
}
export function BoardPanel(props) {
  return <GroupPanel {...props} />;
}
export function TeamPanel(props) {
  return <GroupPanel {...props} team />;
}

export function CalendarPanel({ p, prefs, open, save }) {
  const [selected, choose] = useState(day),
    [unscheduled, toggle] = useState(false);
  const monday = prefs.monday !== false,
    days = monthDays(selected, monday);
  const byDate = new Map();
  for (const t of p.tasks) {
    const date = t.end || "";
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(t);
  }
  const rows = byDate.get(unscheduled ? "" : selected) || [];
  function select(value) {
    choose(value);
    toggle(false);
  }
  return (
    <>
      <Toolbar>
        <button
          title="Previous month"
          onClick={() => select(changeMonth(selected, -1))}
        >
          <ChevronLeft />
        </button>
        <strong>
          {new Date(selected + "T12:00:00").toLocaleString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </strong>
        <button
          title="Next month"
          onClick={() => select(changeMonth(selected, 1))}
        >
          <ChevronRight />
        </button>
        <div className="spacer" />
        <button onClick={() => select(day())}>Today</button>
      </Toolbar>
      <div className="monthview scrollpane">
        <div className="calgrid">
          {(monday ? "MTWTFSS" : "SMTWTFS").split("").map((s, i) => (
            <small key={i}>{s}</small>
          ))}
          {days.map((d) => {
            const tasks = byDate.get(d) || [],
              outside = d.slice(0, 7) !== selected.slice(0, 7);
            return (
              <Drop
                as="button"
                key={d}
                tasks={p.tasks}
                move={(t) => {
                  save(moveDue(t, d));
                  select(d);
                }}
                className={
                  "caldate " +
                  (outside ? "othermonth " : "") +
                  (d === day() ? "isday " : "") +
                  (d === p.deadline ? "isdeadline" : "")
                }
                aria-pressed={!unscheduled && selected === d}
                title={
                  d +
                  " · " +
                  tasks.length +
                  " due" +
                  (d === p.deadline ? " · Project target" : "")
                }
                onClick={() => select(d)}
              >
                {+d.slice(-2)}
                <span>
                  {tasks.slice(0, 3).map((t) => (
                    <i key={t.id} className={"statusdot s" + t.status} />
                  ))}
                </span>
              </Drop>
            );
          })}
        </div>
        <div className="dayitems">
          <div className="grouphead">
            <span>{unscheduled ? "Unscheduled" : pretty(selected)}</span>
            <button
              title="Add task to day"
              onClick={() =>
                open(
                  null,
                  unscheduled ? {} : { start: selected, end: selected },
                )
              }
            >
              <Plus />
            </button>
          </div>
          {p.deadline === selected && !unscheduled && (
            <small>Project target</small>
          )}
          {rows.map((t) => (
            <MiniTask key={t.id} {...{ t, open, save }} />
          ))}
          {!rows.length && (
            <p>{unscheduled ? "Every task has a date." : "Nothing due."}</p>
          )}
          <button
            className="calunscheduled"
            onClick={() => toggle(!unscheduled)}
          >
            {unscheduled
              ? "Back to " + pretty(selected)
              : "Unscheduled · " + (byDate.get("")?.length || 0)}
          </button>
        </div>
      </div>
    </>
  );
}
export function RoadmapPanel({ p, save, open }) {
  const [start, move] = useState(() => shift(day(), -1)),
    [count, span] = useState(14),
    [section, filter] = useState("");
  const columns = Array.from({ length: count }, (_, i) => shift(start, i));
  const active = sectionsOf(p).includes(section) ? section : "";
  const tasks = p.tasks.filter((t) => !active || active === sectionOf(t));
  const dragState = useRef(null);
  const [preview, paint] = useState(null);
  function startMove(e, t, resize) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const target = e.currentTarget.closest(".ganttrow");
    target.setPointerCapture(e.pointerId);
    dragState.current = {
      x: e.clientX,
      step:
        target.querySelector(".rowtrack").getBoundingClientRect().width / count,
      task: t,
      resize,
      target,
    };
  }
  function track(e) {
    const d = dragState.current;
    if (!d || d.target !== e.currentTarget) return;
    const n = Math.round((e.clientX - d.x) / d.step);
    if (!n) {
      paint(null);
      return;
    }
    const t = d.task,
      end = shift(t.end || t.start, n);
    paint(
      d.resize
        ? { ...t, end: end < t.start ? t.start : end }
        : schedule(t, shift(t.start, n)),
    );
  }
  function finish() {
    const d = dragState.current;
    if (!d) return;
    if (preview) save(preview);
    else if (!d.resize) open(d.task);
    dragState.current = null;
    paint(null);
  }
  function jump(n) {
    move(shift(start, n * count));
  }
  return (
    <>
      <Toolbar>
        <button title="Earlier" onClick={() => jump(-1)}>
          <ChevronLeft />
        </button>
        <button title="Jump to today" onClick={() => move(shift(day(), -1))}>
          {pretty(start)} – {pretty(columns.at(-1))}
        </button>
        <button title="Later" onClick={() => jump(1)}>
          <ChevronRight />
        </button>
        <div className="spacer" />
        <SectionFilter p={p} value={active} onChange={filter} />
        <select
          aria-label="Roadmap range"
          value={count}
          onChange={(e) => span(+e.target.value)}
        >
          {[7, 14, 28].map((n) => (
            <option value={n} key={n}>
              {n} days
            </option>
          ))}
        </select>
      </Toolbar>
      <div className="gantt scrollpane" style={{ "--days": count }}>
        <div className="ganttrow gantthead">
          <div className="rowtitle">Task</div>
          <div className="rowtrack">
            {columns.map((d) => (
              <small key={d} className={d === day() ? "today" : ""} title={d}>
                {+d.slice(-2)}
              </small>
            ))}
          </div>
        </div>
        {tasks.map((t) => {
          const task = preview?.id === t.id ? preview : t,
            bar = spanOnGrid(task, start, count);
          return (
            <div
              key={t.id}
              className="ganttrow"
              onPointerMove={track}
              onPointerUp={finish}
              onPointerCancel={() => {
                dragState.current = null;
                paint(null);
              }}
            >
              <button
                className="rowtitle"
                title={t.title}
                onClick={() => open(t)}
                draggable
                onDragStart={(e) => drag(e, t)}
              >
                <i className={"statusdot s" + task.status} />
                <span>{t.title}</span>
              </button>
              <div className="rowtrack">
                {columns.map((d) => (
                  <Drop
                    as="button"
                    className={
                      "roadslot " +
                      (d === day() ? "today " : "") +
                      (d === p.deadline ? "target" : "")
                    }
                    key={d}
                    tasks={p.tasks}
                    move={(source) => save(schedule(source, d))}
                    title={"Start " + t.title + " on " + d}
                    onClick={() => save(schedule(t, d))}
                  />
                ))}
                {bar ? (
                  <div
                    className={
                      "timeblock s" +
                      task.status +
                      (bar.before ? " cutsleft" : "") +
                      (bar.after ? " cutsright" : "")
                    }
                    style={{
                      left: (100 * bar.left) / count + "%",
                      width: (100 * bar.width) / count + "%",
                    }}
                  >
                    <button
                      title={
                        t.title +
                        " · " +
                        pretty(task.start) +
                        " – " +
                        pretty(task.end || task.start)
                      }
                      onPointerDown={(e) => startMove(e, t, false)}
                      onClick={(e) => {
                        if (!e.detail) open(t);
                      }}
                    />
                    {!bar.after && (
                      <button
                        className="timehandle"
                        title={"Resize " + t.title}
                        onPointerDown={(e) => startMove(e, t, true)}
                        onKeyDown={(e) => {
                          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                            e.preventDefault();
                            const end = shift(
                              t.end || t.start,
                              e.key === "ArrowRight" ? 1 : -1,
                            );
                            if (end >= t.start) save({ ...t, end });
                          }
                        }}
                      />
                    )}
                  </div>
                ) : task.start ? (
                  <button className="timejump" onClick={() => move(task.start)}>
                    {pretty(task.start)} <ArrowRight />
                  </button>
                ) : (
                  <span className="timemissing">Pick a start day</span>
                )}
              </div>
            </div>
          );
        })}
        {!tasks.length && (
          <button
            onClick={() => open(null, { tag: active, start, end: start })}
          >
            <Plus />
            Add task
          </button>
        )}
      </div>
    </>
  );
}
export function DiagramPanel({ p, open, save }) {
  const [focus, choose] = useState(""),
    [zoom, scale] = useState(1);
  const selected = p.tasks.some((t) => t.id === focus) ? focus : "";
  const graph = dependencyMap(p.tasks, selected);
  return (
    <>
      <Toolbar>
        <select
          value={selected}
          aria-label="Trace a task"
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All dependencies</option>
          {p.tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <div className="spacer" />
        <button
          title="Zoom out diagram"
          disabled={zoom <= 0.6}
          onClick={() => scale(zoom - 0.2)}
        >
          <ZoomOut />
        </button>
        <button title="Reset diagram zoom" onClick={() => scale(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button
          title="Zoom in diagram"
          disabled={zoom >= 1.5}
          onClick={() => scale(zoom + 0.2)}
        >
          <ZoomIn />
        </button>
      </Toolbar>
      <div className="traceview scrollpane">
        {!graph.points.length ? (
          <button onClick={() => open(null)}>
            <Plus />
            New task
          </button>
        ) : (
          <div
            style={{
              position: "relative",
              width: graph.width,
              height: graph.height,
              zoom,
            }}
          >
            <svg width={graph.width} height={graph.height}>
              {graph.edges.map(([a, b]) => {
                const x = a.x + 171,
                  y = a.y + 31,
                  end = b.x - 4,
                  to = b.y + 31;
                return (
                  <path
                    key={b.task.id}
                    d={`M${x} ${y} C${x + 26} ${y} ${end - 26} ${to} ${end} ${to} m-6 -4 l6 4 -6 4`}
                    stroke={a.task.status === 2 ? "var(--accent)" : "#ffffff80"}
                    strokeWidth="1.6"
                    fill="none"
                  />
                );
              })}
            </svg>
            {graph.points.map(({ task: t, x, y }) => (
              <Drop
                as="button"
                tasks={p.tasks}
                move={(source) => {
                  if (t.id !== source.id) save({ ...t, after: source.id });
                }}
                key={t.id}
                className="tracenode"
                style={{ left: x, top: y }}
                aria-pressed={selected === t.id}
                draggable
                onDragStart={(e) => drag(e, t)}
                title={t.title + " · Drop a prerequisite here"}
                onClick={() => open(t)}
              >
                <i className={"statusdot s" + t.status} />
                <span>{t.title}</span>
              </Drop>
            ))}
          </div>
        )}
      </div>
      <small className="tracehint">
        Drag a task onto one that depends on it.
      </small>
    </>
  );
}
