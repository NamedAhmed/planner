import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Link2,
  Minus,
  Plus,
  AlignStartVertical,
  X,
  CornerDownLeft,
} from "lucide-react";
import {
  day,
  shift,
  pretty,
  distance,
  arrange,
  schedule,
  stages,
  wouldCycle,
} from "./plan";
export function Tick({ t, save }) {
  return (
    <button
      className={"tick s" + t.status}
      title={(t.status === 2 ? "Reopen " : "Complete ") + t.title}
      onClick={() =>
        save({
          ...t,
          status: t.status === 2 ? (t.previous ?? 0) : 2,
          previous: t.status === 2 ? undefined : t.status,
        })
      }
    >
      {t.status === 2 ? <Check /> : null}
    </button>
  );
}
function Meta({ t }) {
  return (
    <span className="meta">
      {t.start && (
        <span>
          <CalendarDays />
          {pretty(t.end || t.start)}
        </span>
      )}
      {t.who && <span>{t.who}</span>}
    </span>
  );
}
export function Capture({
  create,
  placeholder = "Add a task…",
  defaults = {},
  autoFocus = false,
}) {
  const [value, set] = useState("");
  function submit(e) {
    e.preventDefault();
    if (create(value, defaults)) set("");
  }
  return (
    <form className="capture" onSubmit={submit}>
      <Plus />
      <textarea
        autoFocus={autoFocus}
        aria-label={placeholder}
        placeholder={placeholder}
        rows={Math.min(4, value.split("\n").length)}
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
            submit(e);
        }}
      />
      {value.trim() && (
        <button title="Add tasks">
          <CornerDownLeft />
        </button>
      )}
    </form>
  );
}
function Writing({ p, patch, create }) {
  const [selection, select] = useState("");
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    function resize() {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [p.brief]);
  useEffect(() => {
    const el = ref.current;
    function update() {
      select(el.value.slice(el.selectionStart, el.selectionEnd).trim());
    }
    el.addEventListener("select", update);
    el.addEventListener("selectionchange", update);
    return () => {
      el.removeEventListener("select", update);
      el.removeEventListener("selectionchange", update);
    };
  }, []);
  function capture() {
    if (create(selection)) {
      select("");
      ref.current.setSelectionRange(0, 0);
    }
  }
  return (
    <div className="writing">
      <div className="eyebrow">
        Project brief
        {selection && (
          <button
            className="convert"
            onMouseDown={(e) => e.preventDefault()}
            onClick={capture}
          >
            Turn into tasks <ArrowRight />
          </button>
        )}
      </div>
      <textarea
        ref={ref}
        aria-label="Project brief"
        placeholder="What are you making? Write freely, then select lines to turn them into tasks."
        value={p.brief}
        onSelect={(e) => {
          let el = e.currentTarget;
          select(el.value.slice(el.selectionStart, el.selectionEnd).trim());
        }}
        onChange={(e) => patch({ brief: e.target.value })}
      />
    </div>
  );
}
export function Outline(props) {
  const { p, patch, save, open, create, tasks } = props;
  const [group, groupBy] = useState("tag"),
    [fold, setFold] = useState({});
  const labels = { tag: "Section", who: "Person", status: "Status" };
  const groups = new Map();
  for (const t of tasks) {
    const key =
      group === "status"
        ? stages[t.status]
        : t[group] || (group === "who" ? "Unassigned" : "General");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const complete = p.tasks.filter((t) => t.status === 2).length;
  return (
    <main className="outline">
      <article className="paper glass">
        <div className="headline">
          <h1>{p.name}</h1>
          <button
            className="soft"
            title="Edit project"
            onClick={() => props.show("Workspace")}
          >
            Edit
          </button>
        </div>
        {p.views.includes("Brief") && <Writing {...props} />}
        <div className="rowhead">
          <h2>Plan</h2>
          <label className="select">
            By {labels[group].toLowerCase()} <ChevronDown />
            <select
              aria-label="Group tasks by"
              value={group}
              onChange={(e) => {
                groupBy(e.target.value);
                setFold({});
              }}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Capture create={create} placeholder="Add a task or paste a list…" />
        {[...groups].map(([key, rows]) => (
          <section
            key={key}
            className="block"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              let t = p.tasks.find(
                (t) => t.id === e.dataTransfer.getData("text/plain"),
              );
              if (t) save({ ...t, [group]: rows[0][group] });
            }}
          >
            <div className="rowhead">
              <button
                className="group"
                onClick={() => setFold({ ...fold, [key]: !fold[key] })}
              >
                {fold[key] ? <ChevronRight /> : <ChevronDown />}
                {key}
                <span>{rows.length}</span>
              </button>
              <button
                title={"Add to " + key}
                onClick={() => open(null, { [group]: rows[0][group] })}
              >
                <Plus />
              </button>
            </div>
            {!fold[key] &&
              rows.map((t) => (
                <div
                  key={t.id}
                  className="taskrow"
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", t.id)
                  }
                >
                  <Tick t={t} save={save} />
                  <button className="title" onClick={() => open(t)}>
                    <span className={t.status === 2 ? "strike" : ""}>
                      {t.title}
                    </span>
                    <Meta t={t} />
                  </button>
                </div>
              ))}
          </section>
        ))}
      </article>
      <aside className="glass summary">
        <h2>Progress</h2>
        <div className="measure">
          <strong>
            {complete}
            <small> / {p.tasks.length}</small>
          </strong>
          <span>completed</span>
        </div>
        <div className="meter">
          {p.tasks.map((t) => (
            <i key={t.id} className={"s" + t.status} />
          ))}
        </div>
        <h3>Next up</h3>
        {tasks
          .filter(
            (t) =>
              t.status !== 2 &&
              !p.tasks.some((a) => a.id === t.after && a.status !== 2),
          )
          .sort(
            (a, b) =>
              b.status - a.status ||
              (a.start || "z").localeCompare(b.start || "z"),
          )
          .slice(0, 4)
          .map((t) => (
            <button className="next" key={t.id} onClick={() => open(t)}>
              <span>
                {t.title}
                <small>
                  {[t.who, t.start && pretty(t.start)]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
        {complete === p.tasks.length && (
          <p>
            {complete ? "All done." : "Add your first task to get started."}
          </p>
        )}
        <div className="hint">
          Select text in the brief to make tasks. Type @name or #section to
          organize them.
        </div>
      </aside>
    </main>
  );
}

export function MapView({ p, tasks, save, patch, open, say, create }) {
  const surface = useRef(null),
    drag = useRef(null);
  const [camera, cam] = useState({ x: 0, y: 0, z: 1 }),
    [pending, setPending] = useState(null),
    [preview, setPreview] = useState(null);
  const [vertical, orient] = useState(innerWidth < 650);
  useEffect(() => {
    const check = () => orient(innerWidth < 650);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  const W = vertical ? 112 : 234,
    H = vertical ? 121 : 106;
  const auto = arrange(p.tasks);
  if (vertical)
    for (const [id, a] of Object.entries(auto))
      auto[id] = { x: a.y * 0.815, y: a.x * 0.5 };
  function position(t) {
    return preview?.id === t.id
      ? preview
      : ((vertical ? t.mobilePos : t.pos) ?? auto[t.id]);
  }
  function fit(reset = false, whole = false) {
    const r = surface.current.getBoundingClientRect();
    const coords = tasks.map((t) => (reset ? auto[t.id] : position(t)));
    if (!coords.length) {
      cam({ x: 30, y: 30, z: 1 });
      return;
    }
    const left = Math.min(...coords.map((c) => c.x)),
      top = Math.min(...coords.map((c) => c.y));
    const w = Math.max(...coords.map((c) => c.x)) - left + W,
      h = Math.max(...coords.map((c) => c.y)) - top + H;
    const z = Math.min(
      1.15,
      Math.max(whole ? 0.16 : vertical ? 0.76 : 0.62, (r.width - 24) / w),
      Math.max(whole ? 0.16 : 0.65, (r.height - 40) / h),
    );
    cam({
      x: (w * z > r.width ? 22 : (r.width - w * z) / 2) - left * z,
      y: (h * z > r.height ? 22 : (r.height - h * z) / 2 - 12) - top * z,
      z,
    });
  }
  useLayoutEffect(() => {
    fit();
    const resize = () => fit();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [vertical, tasks.map((t) => t.id).join(",")]);
  function zoom(
    f,
    x = surface.current.clientWidth / 2,
    y = surface.current.clientHeight / 2,
  ) {
    cam((c) => {
      const z = Math.max(0.24, Math.min(2.2, c.z * f));
      return { z, x: x - ((x - c.x) * z) / c.z, y: y - ((y - c.y) * z) / c.z };
    });
  }
  function point(e) {
    let r = surface.current.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - camera.x) / camera.z,
      y: (e.clientY - r.top - camera.y) / camera.z,
    };
  }
  function begin(e, t) {
    if (e.button !== 0 || e.target.closest("button,input,textarea")) return;
    e.stopPropagation();
    surface.current.setPointerCapture(e.pointerId);
    drag.current = {
      t,
      x: e.clientX,
      y: e.clientY,
      from: t ? position(t) : camera,
    };
  }
  function move(e) {
    const d = drag.current;
    if (!d) return;
    const x = e.clientX - d.x,
      y = e.clientY - d.y;
    if (!d.moved && Math.hypot(x, y) < 4) return;
    d.moved = true;
    if (d.t) {
      d.pos = { x: d.from.x + x / camera.z, y: d.from.y + y / camera.z };
      setPreview({ ...d.pos, id: d.t.id });
    } else cam({ ...camera, x: d.from.x + x, y: d.from.y + y });
  }
  function pick(t) {
    if (!pending) return open(t);
    if (pending.id === t.id) {
      setPending(null);
      return;
    }
    if (wouldCycle(p.tasks, t.id, pending.id)) {
      say("That would create a loop. Pick another task.");
      return;
    }
    patch({
      tasks: p.tasks.map((a) => ({
        ...a,
        [vertical ? "mobilePos" : "pos"]: position(a),
        after: a.id === t.id ? pending.id : a.after,
      })),
    });
    setPending(null);
  }
  function end() {
    const d = drag.current;
    drag.current = null;
    setPreview(null);
    if (d?.pos) save({ ...d.t, [vertical ? "mobilePos" : "pos"]: d.pos });
    else if (d?.t) pick(d.t);
  }
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") setPending(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <main className="glass diagram">
      <div className="viewhead">
        <h1>{p.name}</h1>
        <div className="tools">
          <button
            title="Arrange dependencies"
            onClick={() => {
              patch({
                tasks: p.tasks.map((t) => ({
                  ...t,
                  pos: null,
                  mobilePos: null,
                })),
              });
              fit(true);
            }}
          >
            <AlignStartVertical /> <span>Arrange</span>
          </button>
          <button
            className="primary"
            onClick={() => {
              open(null, { after: pending?.id || "" });
              setPending(null);
            }}
          >
            <Plus />
            Task
          </button>
        </div>
      </div>
      <div
        className="surface"
        ref={surface}
        onPointerDown={(e) => begin(e)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => {
          drag.current = null;
          setPreview(null);
        }}
        onDoubleClick={(e) => {
          if (!e.target.closest(".node,button")) {
            const at = point(e);
            open(null, {
              [vertical ? "mobilePos" : "pos"]: {
                x: at.x - W / 2,
                y: at.y - H / 2,
              },
            });
          }
        }}
        onWheel={(e) => {
          const r = surface.current.getBoundingClientRect();
          if (e.ctrlKey || e.metaKey)
            zoom(
              Math.exp(-e.deltaY * 0.008),
              e.clientX - r.left,
              e.clientY - r.top,
            );
          else cam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
        }}
      >
        <div
          className={pending ? "world connecting" : "world"}
          style={{
            transform:
              "translate(" +
              camera.x +
              "px," +
              camera.y +
              "px) scale(" +
              camera.z +
              ")",
          }}
        >
          <svg className="wires" width="1" height="1">
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0L10 5L0 10Z" fill="var(--accent)" />
              </marker>
            </defs>
            {tasks.map((t) => {
              const from = tasks.find((a) => a.id === t.after);
              if (!from) return null;
              const a = position(from),
                b = position(t),
                dir = b.x >= a.x ? 1 : -1,
                x = a.x + (dir > 0 ? W : 0),
                y = a.y + H / 2,
                tx = b.x + (dir > 0 ? 0 : W) - dir * 4,
                ty = b.y + H / 2,
                bend = Math.max(35, Math.abs(tx - x) * 0.48) * dir;
              if (vertical && Math.abs(b.y - a.y) > H) {
                const dir = b.y > a.y ? 1 : -1,
                  y = a.y + (dir > 0 ? H : 0),
                  ty = b.y + (dir > 0 ? 0 : H) - dir * 4,
                  mid = (y + ty) / 2;
                return (
                  <path
                    key={t.id}
                    d={`M${a.x + W / 2} ${y} C${a.x + W / 2} ${mid},${b.x + W / 2} ${mid},${b.x + W / 2} ${ty}`}
                    stroke="var(--accent)"
                    strokeWidth="2"
                    fill="none"
                    markerEnd="url(#arrow)"
                  />
                );
              }
              return (
                <path
                  key={t.id}
                  d={`M${x} ${y} C${x + bend} ${y},${tx - bend} ${ty},${tx} ${ty}`}
                  stroke="var(--accent)"
                  strokeWidth="1.8"
                  fill="none"
                  markerEnd="url(#arrow)"
                />
              );
            })}
          </svg>
          {tasks.map((t) => {
            let a = position(t);
            return (
              <div
                key={t.id}
                className={"node " + (pending?.id === t.id ? "chosen" : "")}
                style={{ left: a.x, top: a.y, width: W, height: H }}
                onPointerDown={(e) => begin(e, t)}
                role="group"
                tabIndex={0}
                aria-label={t.title}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === "Enter")
                    pick(t);
                }}
              >
                <div className="rowhead">
                  <Tick t={t} save={save} />
                  <small>{t.who || "Unassigned"}</small>
                  <button
                    title={"Connect from " + t.title}
                    onClick={() => (pending ? pick(t) : setPending(t))}
                  >
                    <Link2 />
                  </button>
                </div>
                <div className={t.status === 2 ? "strike" : ""}>{t.title}</div>
              </div>
            );
          })}
        </div>
        {!tasks.length && (
          <div className="empty">
            Double-click to place a task, or use + Task.
          </div>
        )}
      </div>
      <div className="mapfoot">
        {pending ? (
          <button onClick={() => setPending(null)}>
            Select what follows “{pending.title}” <X />
          </button>
        ) : (
          <span>
            Drag to move · Link two tasks with <Link2 />
          </span>
        )}
        <div className="tools">
          <button title="Zoom out" onClick={() => zoom(0.8)}>
            <Minus />
          </button>
          <button title="Fit map" onClick={() => fit(false, true)}>
            {Math.round(camera.z * 100)}%
          </button>
          <button title="Zoom in" onClick={() => zoom(1.25)}>
            <Plus />
          </button>
        </div>
      </div>
    </main>
  );
}
export function Timeline({ p, tasks, open, save, create }) {
  const [start, set] = useState(() => shift(day(), -1)),
    [placing, place] = useState(null),
    [ghost, preview] = useState(null);
  const drag = useRef(null);
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i));
  function assign(t, d) {
    save(schedule(t, d));
    place(null);
  }
  useEffect(() => {
    if (placing)
      document
        .querySelector(".dates")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [placing]);
  const planned = tasks
    .filter((t) => t.start)
    .sort((a, b) => a.start.localeCompare(b.start));
  const waiting = tasks.filter((t) => !t.start);
  function begin(e, t) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      t,
      x: e.clientX,
      unit: e.currentTarget.parentElement.clientWidth / 7,
      steps: 0,
    };
  }
  function move(e) {
    let d = drag.current;
    if (!d) return;
    d.steps = Math.round((e.clientX - d.x) / d.unit);
    preview({ id: d.t.id, offset: d.steps * d.unit });
  }
  function end() {
    let d = drag.current;
    drag.current = null;
    preview(null);
    if (!d) return;
    if (d.steps) assign(d.t, shift(d.t.start, d.steps));
    else open(d.t);
  }
  return (
    <main className="timeline">
      <section className="glass calendar">
        <div className="viewhead">
          <h1>{p.name}</h1>
          <div className="tools">
            <button title="Previous week" onClick={() => set(shift(start, -7))}>
              <ChevronLeft />
            </button>
            <button onClick={() => set(shift(day(), -1))}>Today</button>
            <button title="Next week" onClick={() => set(shift(start, 7))}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="range">
          <h2>
            {pretty(start)} – {pretty(days[6])}
          </h2>
          <button
            className="primary"
            onClick={() =>
              open(null, {
                start: day() >= start && day() <= days[6] ? day() : start,
              })
            }
          >
            <Plus />
            Task
          </button>
        </div>
        {placing && (
          <button className="notice" onClick={() => place(null)}>
            Pick a day for “{placing.title}” <X />
          </button>
        )}
        <div className="scroll">
          <div className="sheet">
            <div className="line dates">
              <span>Tasks</span>
              <div className="week">
                {days.map((d) => (
                  <button
                    key={d}
                    title={d}
                    className={d === day() ? "today" : ""}
                    onClick={() =>
                      placing ? assign(placing, d) : open(null, { start: d })
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const t = tasks.find(
                        (t) => t.id === e.dataTransfer.getData("text/plain"),
                      );
                      if (t) assign(t, d);
                    }}
                  >
                    <small>
                      {new Date(d + "T12:00:00").toLocaleDateString("en", {
                        weekday: innerWidth <= 560 ? "narrow" : "short",
                      })}
                    </small>
                    {+d.slice(-2)}
                  </button>
                ))}
              </div>
            </div>
            {planned.map((t) => {
              let a = distance(start, t.start),
                b = distance(start, t.end || t.start),
                left = Math.max(0, a),
                span = Math.min(6, b) - left + 1;
              return (
                <div key={t.id} className="line">
                  <div className="label">
                    <Tick t={t} save={save} />
                    <button
                      onClick={() => open(t)}
                      className={t.status === 2 ? "strike" : ""}
                    >
                      {t.title}
                    </button>
                  </div>
                  <div className="week">
                    {days.map((d) => (
                      <button
                        className={"slot " + (d === day() ? "current" : "")}
                        key={d}
                        title={"Move " + t.title + " to " + d}
                        onClick={() => assign(placing || t, d)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          const other = tasks.find(
                            (x) =>
                              x.id === e.dataTransfer.getData("text/plain"),
                          );
                          if (other) assign(other, d);
                        }}
                      />
                    ))}
                    {span > 0 ? (
                      <button
                        title={
                          t.title +
                          " · " +
                          pretty(t.start) +
                          " – " +
                          pretty(t.end || t.start)
                        }
                        className={
                          "duration s" +
                          t.status +
                          (span === 1 ? " single" : "")
                        }
                        style={{
                          left: "calc(" + (left * 100) / 7 + "% + 3px)",
                          width: "calc(" + (span * 100) / 7 + "% - 6px)",
                          transform:
                            "translateX(" +
                            (ghost?.id === t.id ? ghost.offset : 0) +
                            "px)",
                        }}
                        onPointerDown={(e) => begin(e, t)}
                        onPointerMove={move}
                        onPointerUp={end}
                        onPointerCancel={() => {
                          drag.current = null;
                          preview(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") open(t);
                          if (e.key === "ArrowRight" || e.key === "ArrowLeft")
                            assign(
                              t,
                              shift(t.start, e.key === "ArrowLeft" ? -1 : 1),
                            );
                        }}
                      >
                        {t.who || pretty(t.start)}
                      </button>
                    ) : (
                      <button
                        className={"jump " + (b < 0 ? "past" : "")}
                        onClick={() => set(t.start)}
                      >
                        {b < 0 && <ChevronLeft />}
                        {pretty(t.start)}
                        {b >= 0 && <ChevronRight />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <p className="hint">
          Drag a bar to move it. Open a task to change its duration.
        </p>
      </section>
      <aside className="glass queue">
        <h2>
          Unscheduled <small>{waiting.length}</small>
        </h2>
        <Capture create={create} placeholder="Add to queue…" />
        {waiting.map((t) => (
          <div
            className="queueitem"
            key={t.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
          >
            <button onClick={() => open(t)}>{t.title}</button>
            <button
              title={"Schedule " + t.title}
              aria-pressed={placing?.id === t.id}
              onClick={() => place(placing?.id === t.id ? null : t)}
            >
              <CalendarDays />
            </button>
          </div>
        ))}
        {!waiting.length && <p>Every task has a date.</p>}
        <h3>By person</h3>
        {[...new Set(planned.map((t) => t.who || "Unassigned"))].map((n) => (
          <div key={n} className="load">
            <span>{n}</span>
            <div>
              {days.map((d) => {
                const count = planned.filter(
                  (t) =>
                    (t.who || "Unassigned") === n &&
                    t.status !== 2 &&
                    t.start <= d &&
                    (t.end || t.start) >= d,
                ).length;
                return (
                  <i
                    key={d}
                    title={pretty(d) + " · " + count + " open"}
                    className={count > 1 ? "busy" : count ? "assigned" : ""}
                  />
                );
              })}
            </div>
          </div>
        ))}
        <p className="hint">
          Each dot is one day. Amber means overlapping tasks.
        </p>
      </aside>
    </main>
  );
}
