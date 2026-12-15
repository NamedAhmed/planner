import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  Check,
  Download,
  Layers,
  Maximize2,
  Plus,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Plan, { Ring } from "./Plan";
import Notes from "./Notes";
import Sketch from "./Sketch";
import {
  convertLine,
  pretty,
  progress,
  sectionProgress,
  sectionsOf,
  uid,
} from "./model";
import { exportProject, importProject } from "./transfer";

const accents = ["#5eb8ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];
const layoutKey = "planner-layout";

function useNarrow() {
  const query = "(max-width: 800px)";
  const [narrow, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query),
      change = () => set(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  return narrow;
}

/** Close a floating element on Escape or a click outside it. */
function useDismiss(ref, close) {
  useEffect(() => {
    const down = (e) => !ref.current?.contains(e.target) && close();
    const key = (e) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, []);
}

function NewProject({ create, placeholder = "+ New project", autoFocus }) {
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

function Rail({ p, projects, select, update, create, close }) {
  const [menu, show] = useState(null);
  const [archive, browse] = useState(false);
  const active = projects.filter((a) => !a.archived),
    archived = projects.filter((a) => a.archived);
  return (
    <aside className="rail glass">
      <div className="brand">
        <Layers />
        <span>Projects</span>
        {close && (
          <button title="Close projects" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <nav>
        {active.map((a) => (
          <button
            key={a.id}
            className="railproject"
            aria-current={a.id === p?.id}
            style={{ "--tint": a.tint || "var(--accent)" }}
            onClick={() => {
              select(a.id);
              close?.();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              show({ id: a.id, x: e.clientX, y: e.clientY });
            }}
          >
            <span className="railname">
              <span>{a.name}</span>
              <small>{progress(a.tasks).percent}%</small>
            </span>
            <span className="railbars" aria-hidden="true">
              {sectionProgress(a).map((s) => (
                <i key={s.name} title={s.name + " " + s.percent + "%"}>
                  <b style={{ width: s.percent + "%" }} />
                </i>
              ))}
            </span>
          </button>
        ))}
      </nav>
      <NewProject create={create} />
      {archived.length > 0 && (
        <div className="archived">
          <button className="ghost" onClick={() => browse(!archive)}>
            <Archive />
            Archived ({archived.length})
          </button>
          {archive &&
            archived.map((a) => (
              <button
                key={a.id}
                title={"Restore " + a.name}
                onClick={() => {
                  update(a.id, { archived: false });
                  select(a.id);
                }}
              >
                {a.name}
              </button>
            ))}
        </div>
      )}
      {menu && (
        <RailMenu
          {...menu}
          close={() => show(null)}
          archive={() => update(menu.id, { archived: true })}
        />
      )}
    </aside>
  );
}

function RailMenu({ x, y, close, archive }) {
  const box = useRef();
  useDismiss(box, close);
  return (
    <div className="railmenu glass" ref={box} style={{ left: x, top: y }}>
      <button
        onClick={() => {
          archive();
          close();
        }}
      >
        <Archive />
        Archive
      </button>
    </div>
  );
}

function SettingsPopover({ p, update, remove, add, say, close }) {
  const box = useRef(),
    file = useRef();
  const [confirm, ask] = useState(false);
  useDismiss(box, close);
  return (
    <div className="popover glass" ref={box} role="dialog" aria-label="Settings">
      <h4>Accent</h4>
      <div className="swatches">
        {accents.map((c) => (
          <button
            key={c}
            title={"Accent " + c}
            style={{ background: c }}
            aria-pressed={(p.tint || accents[0]) === c}
            onClick={() => update(p.id, { tint: c })}
          >
            {(p.tint || accents[0]) === c && <Check />}
          </button>
        ))}
        <label title="Custom accent" className="customswatch">
          <input
            type="color"
            aria-label="Custom accent"
            value={p.tint || accents[0]}
            onChange={(e) => update(p.id, { tint: e.target.value })}
          />
        </label>
      </div>
      <button onClick={() => exportProject(p)}>
        <Download />
        Export project
      </button>
      <button onClick={() => file.current.click()}>
        <Upload />
        Import project…
      </button>
      <input
        type="file"
        hidden
        ref={file}
        accept=".json,application/json"
        onChange={async (e) => {
          const f = e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            add(importProject(JSON.parse(await f.text())));
            say("Project imported");
            close();
          } catch {
            say("That file isn’t a Planner project.");
          }
        }}
      />
      <button
        onClick={() => {
          update(p.id, { archived: true });
          close();
        }}
      >
        <Archive />
        Archive project
      </button>
      {confirm ? (
        <div className="confirm">
          <span>Delete “{p.name}”?</span>
          <button onClick={() => ask(false)}>Keep</button>
          <button
            className="danger"
            onClick={() => {
              remove(p.id);
              close();
            }}
          >
            Delete
          </button>
        </div>
      ) : (
        <button className="danger" onClick={() => ask(true)}>
          <Trash2 />
          Delete project
        </button>
      )}
    </div>
  );
}

function Split({ vertical = false, value, set, reset, label }) {
  const drag = useRef(null);
  return (
    <div
      className={"split" + (vertical ? " vertical" : "")}
      title={label}
      role="separator"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-orientation={vertical ? "horizontal" : "vertical"}
      tabIndex={0}
      onDoubleClick={() => set(reset)}
      onKeyDown={(e) => {
        if (!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        set(value + (["ArrowUp", "ArrowLeft"].includes(e.key) ? -3 : 3));
      }}
      onPointerDown={(e) => {
        const r = e.currentTarget.parentElement.getBoundingClientRect();
        drag.current = {
          start: vertical ? e.clientY : e.clientX,
          size: vertical ? r.height : r.width,
          value,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d)
          set(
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

function Thumbnail({ p, open }) {
  const labels = p.sketchLabels || [];
  return (
    <button className="thumb" title="Open whiteboard" onClick={open}>
      <svg viewBox="0 0 900 460" aria-hidden="true">
        {p.lines.map((line, i) => (
          <polyline
            key={i}
            points={line}
            fill="none"
            stroke={p.inkColors?.[i] || "#82cfff"}
            strokeWidth="6"
            strokeLinecap="round"
          />
        ))}
        {labels.map((a, i) => (
          <text key={i} x={a.x} y={a.y} fill={a.color} fontSize="26">
            {a.text}
          </text>
        ))}
      </svg>
      {!p.lines.length && !labels.length && <span>Tap to sketch</span>}
      <Maximize2 />
    </button>
  );
}

function Header({ p, update, settings, openSettings }) {
  const [dating, date] = useState(false);
  const [naming, name] = useState(false);
  return (
    <div className="planhead">
      <Ring tasks={p.tasks} />
      <div className="title">
        {naming ? (
          <input
            className="nameinput"
            aria-label="Project name"
            defaultValue={p.name}
            autoFocus
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v) update(p.id, { name: v });
              name(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.target.blur();
              if (e.key === "Escape") {
                e.target.value = p.name;
                e.target.blur();
              }
            }}
          />
        ) : (
          <h1>
            <button title="Rename project" onClick={() => name(true)}>
              {p.name}
            </button>
          </h1>
        )}
        {dating ? (
          <input
            type="date"
            aria-label="Target date"
            autoFocus
            value={p.deadline || ""}
            onChange={(e) => update(p.id, { deadline: e.target.value })}
            onBlur={() => date(false)}
          />
        ) : (
          <button className="deadline" onClick={() => date(true)}>
            {p.deadline ? "Due " + pretty(p.deadline) : "+ Target date"}
          </button>
        )}
      </div>
      <div className="spacer" />
      <button
        className="gear"
        title="Settings"
        aria-expanded={settings}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={openSettings}
      >
        <Settings2 />
      </button>
    </div>
  );
}

function First({ create, projects, update, select }) {
  const archived = projects.filter((a) => a.archived);
  return (
    <main className="first">
      <section className="glass welcome">
        <h1>What are you making?</h1>
        <p>Name it. You’ll split it into parts next.</p>
        <NewProject
          create={create}
          autoFocus
          placeholder="A small 2D game with Sam"
        />
        {archived.length > 0 && (
          <div className="archived">
            <small>Archived</small>
            {archived.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  update(a.id, { archived: false });
                  select(a.id);
                }}
              >
                {a.name}
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default function Studio(props) {
  const { p, patch, say, update } = props;
  const narrow = useNarrow();
  const [layout, setLayout] = useState(() => {
    try {
      return { top: 52, split: 50, ...JSON.parse(localStorage[layoutKey]) };
    } catch {
      return { top: 52, split: 50 };
    }
  });
  const [settings, openSettings] = useState(false);
  const [rail, openRail] = useState(false);
  const [board, openBoard] = useState(false);
  const quick = useRef(null);
  useEffect(() => {
    localStorage[layoutKey] = JSON.stringify(layout);
  }, [layout]);
  useEffect(() => {
    openSettings(false);
  }, [p?.id]);
  if (!p) return <First {...props} />;
  const set = (key, min, max) => (v) =>
    setLayout((l) => ({ ...l, [key]: Math.max(min, Math.min(max, v)) }));

  function findTask(title, reveal) {
    const t = p.tasks.find(
      (a) => a.title.toLowerCase() === title.trim().toLowerCase(),
    );
    if (t && reveal) {
      const el = document.querySelector(`[data-task="${t.id}"]`);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      el?.classList.add("flash");
      setTimeout(() => el?.classList.remove("flash"), 1200);
    }
    return t;
  }
  function toTask(index) {
    const sections = sectionsOf(p);
    const r = convertLine(p.note || "", index, sections, sections[0]);
    if (!r) return;
    patch({
      note: r.text,
      tasks: [...p.tasks, { id: uid(), title: r.title, tag: r.section, status: 0 }],
      sections: sections.includes(r.section)
        ? sections
        : [...sections, r.section],
    });
    say("Added to " + r.section);
  }

  const whiteboard = (
    <Sketch {...props} hint="Sketch an idea, or drop an image here" />
  );
  return (
    <main
      className="studio"
      style={{
        "--accent": p.tint || accents[0],
        "--top": layout.top + "%",
        "--split": layout.split + "%",
      }}
    >
      {(!narrow || rail) && (
        <>
          {narrow && <div className="veil" onClick={() => openRail(false)} />}
          <Rail {...props} close={narrow ? () => openRail(false) : null} />
        </>
      )}
      <div className="stage">
        <section className="plan glass">
          <Header
            p={p}
            update={update}
            settings={settings}
            openSettings={() => openSettings(!settings)}
          />
          {settings && (
            <SettingsPopover {...props} close={() => openSettings(false)} />
          )}
          <Plan p={p} patch={patch} say={say} quick={quick} />
        </section>
        {!narrow && (
          <Split
            vertical
            label="Resize plan"
            value={layout.top}
            reset={52}
            set={set("top", 30, 75)}
          />
        )}
        <div className="dock">
          <section className="panel boardpanel glass">
            <h2>Whiteboard</h2>
            {narrow ? (
              <Thumbnail p={p} open={() => openBoard(true)} />
            ) : (
              whiteboard
            )}
          </section>
          {!narrow && (
            <Split
              label="Resize whiteboard and notes"
              value={layout.split}
              reset={50}
              set={set("split", 25, 75)}
            />
          )}
          <section className="panel notespanel glass">
            <h2>Notes</h2>
            <Notes
              p={p}
              patchNote={(note) => patch({ note })}
              toTask={toTask}
              findTask={findTask}
            />
          </section>
        </div>
      </div>
      {narrow && board && (
        <div className="boardfull">
          <section className="panel glass">
            <div className="boardhead">
              <h2>Whiteboard</h2>
              <button title="Close whiteboard" onClick={() => openBoard(false)}>
                <X />
              </button>
            </div>
            {whiteboard}
          </section>
        </div>
      )}
      <nav className="phonebar glass">
        <button onClick={() => openRail(true)}>
          <Layers />
          Projects
        </button>
        <button
          className="plus"
          title="Quick add"
          onClick={() => {
            scrollTo({ top: 0, behavior: "smooth" });
            quick.current?.focus();
          }}
        >
          <Plus />
        </button>
      </nav>
    </main>
  );
}
