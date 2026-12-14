import React, { useState, useEffect } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Ellipsis,
  Filter,
  FolderKanban,
  Inbox,
  Layers,
  ListFilter,
  PanelLeft,
  Plus,
  Search,
  Share2,
  SquarePen,
  UserRound,
  X,
  Clock,
  AlignLeft,
  ArrowRight,
} from "lucide-react";
import { uid, pretty, stages, modes } from "./plan";
import "./workspaces.css";

export const titles = [
  "Outline",
  "Map",
  "Timeline",
  "Board",
  "Issues",
  "Vault",
  "Pages",
  "Studio",
];
const refs = [
  "Writing & tasks",
  "Dependencies",
  "Schedule",
  "Trello",
  "Linear",
  "Obsidian",
  "Notion",
  "Project panels",
];
export function Picker({ mode, switchLayout }) {
  return (
    <label className="picker" title="Switch layout">
      <Layers />
      {titles[modes.indexOf(mode)]}
      <ChevronDown />
      <select
        aria-label="Switch layout"
        value={mode}
        onChange={(e) => switchLayout(e.target.value)}
      >
        {[7, 3, 4, 5, 6, 0, 1, 2].map((i) => (
          <option key={i} value={modes[i]}>
            {titles[i]} — {refs[i]}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Actions({ show }) {
  return (
    <div className="actions">
      <button title="Project tools" onClick={() => show("Tools")}>
        <Ellipsis />
      </button>
      <button title="Share" onClick={() => show("Share")}>
        <Share2 /> <span>Share</span>
      </button>
    </div>
  );
}
export function Projects({ projects, p, go, show }) {
  return (
    <>
      <div className="caption">
        Projects
        <button title="New project" onClick={() => show("New project")}>
          <Plus />
        </button>
      </div>
      {projects.map((a) => (
        <button
          className="sideitem"
          key={a.id}
          aria-current={p.id === a.id}
          onClick={() => go(a.id)}
        >
          <FolderKanban />
          {a.name}
        </button>
      ))}
    </>
  );
}
export function Avatar({ name }) {
  return name ? (
    <span
      title={name}
      className="face"
      style={{ "--h": (name.charCodeAt(0) * 41) % 360 }}
    >
      {name[0].toUpperCase()}
    </span>
  ) : (
    <UserRound />
  );
}
const labelColor = (tag) =>
  ["#41ba83", "#f6c945", "#e77ebd", "#9392f2", "#f38b5e", "#51b9de"][
    [...tag].reduce((n, c) => n + c.charCodeAt(0), 0) % 6
  ];
const defaults = stages.map((name, status) => ({
  name,
  status,
  id: String(status),
}));
function Composer({ submit, cancel, label }) {
  const [text, set] = useState("");
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          submit(text.trim());
          set("");
          e.target.querySelector("textarea").focus();
        }
      }}
    >
      <textarea
        autoFocus
        placeholder={
          label === "Add list"
            ? "Enter list name…"
            : "Enter a title or paste several cards…"
        }
        value={text}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancel();
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.target.form.requestSubmit();
          }
        }}
      />
      <div>
        <button className="blue">{label}</button>
        <button type="button" title="Cancel" onClick={cancel}>
          <X />
        </button>
      </div>
    </form>
  );
}
export function Board(props) {
  const { p, patch, open, tasks, create, show } = props;
  const [add, setAdd] = useState(""),
    [target, hover] = useState(""),
    [edit, rename] = useState(""),
    [moving, move] = useState(null);
  useEffect(() => {
    function esc(e) {
      if (e.key === "Escape") {
        move(null);
        hover("");
      }
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const lists = p.lists || defaults;
  function listOf(t) {
    return (
      lists.find((c) => c.id === t.list && c.status === t.status) ||
      lists.find((c) => c.status === t.status)
    );
  }
  function relocate(id, col, before) {
    const t = p.tasks.find((a) => a.id === id);
    if (!t || id === before) return;
    let next = p.tasks.filter((a) => a.id !== id);
    const at = next.findIndex((a) => a.id === before);
    next.splice(at < 0 ? next.length : at, 0, {
      ...t,
      status: col.status,
      list: col.id,
      previous: t.status === 2 ? t.previous : t.status,
    });
    patch({ tasks: next });
    move(null);
    hover("");
  }
  function drop(e, c, before) {
    e.preventDefault();
    e.stopPropagation();
    relocate(e.dataTransfer.getData("text/plain"), c, before);
  }
  return (
    <main className="boardapp">
      <div className="appbar">
        <Picker {...props} />
        <button
          className="boardname"
          title="Projects"
          onClick={() => show("Projects")}
        >
          {p.name}
          <ChevronDown />
        </button>
        <div className="grow" />
        <div className="members">
          {p.people.map((n) => (
            <Avatar name={n} key={n} />
          ))}
        </div>
        <button title="Search tasks" onClick={() => show("Search")}>
          <Search />
        </button>
        <Actions show={show} />
      </div>
      <div className="boardscroll">
        {lists.map((c) => {
          const rows = tasks.filter((t) => listOf(t)?.id === c.id);
          return (
            <article
              className={"lane " + (target === c.id ? "over" : "")}
              key={c.id}
              onDragOver={(e) => {
                e.preventDefault();
                hover(c.id);
              }}
              onDrop={(e) => drop(e, c)}
            >
              <div className="lanetop">
                {edit === c.id ? (
                  <input
                    autoFocus
                    defaultValue={c.name}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.target.blur();
                      if (e.key === "Escape") rename("");
                    }}
                    onBlur={(e) => {
                      if (e.target.value.trim())
                        patch({
                          lists: lists.map((a) =>
                            a.id === c.id
                              ? { ...a, name: e.target.value.trim() }
                              : a,
                          ),
                        });
                      rename("");
                    }}
                  />
                ) : (
                  <button title="Rename list" onClick={() => rename(c.id)}>
                    {c.name}
                  </button>
                )}
                <small>{rows.length}</small>
                <button title={"Add to " + c.name} onClick={() => setAdd(c.id)}>
                  <Plus />
                </button>
              </div>
              <div className="cards">
                {rows.map((t) => (
                  <div
                    className="ticket"
                    key={t.id}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", t.id)
                    }
                    onDragEnd={() => hover("")}
                    onDrop={(e) => drop(e, c, t.id)}
                  >
                    <button className="cardbody" onClick={() => open(t)}>
                      {t.tag && (
                        <span style={{ background: labelColor(t.tag) }}>
                          {t.tag}
                        </span>
                      )}
                      <strong>{t.title}</strong>
                      <div>
                        {t.end && (
                          <small className={t.status === 2 ? "checked" : ""}>
                            {t.status === 2 ? <Check /> : <Clock />}
                            {pretty(t.end)}
                          </small>
                        )}
                        {t.description && <AlignLeft />}
                        <div className="grow" />
                        {t.who && <Avatar name={t.who} />}
                      </div>
                    </button>
                    <button
                      className="cardmove"
                      title={"Move " + t.title}
                      onClick={() => move(t)}
                    >
                      <Ellipsis />
                    </button>
                  </div>
                ))}
              </div>
              {add === c.id ? (
                <Composer
                  label="Add card"
                  submit={(v) => create(v, { status: c.status, list: c.id })}
                  cancel={() => setAdd("")}
                />
              ) : (
                <button className="addcard" onClick={() => setAdd(c.id)}>
                  <Plus />
                  Add a card
                </button>
              )}
            </article>
          );
        })}
        {add === "list" ? (
          <div className="lane">
            <Composer
              label="Add list"
              submit={(name) => {
                let id = uid();
                patch({ lists: [...lists, { id, name, status: 0 }] });
                setAdd(id);
              }}
              cancel={() => setAdd("")}
            />
          </div>
        ) : (
          <button className="addlane" onClick={() => setAdd("list")}>
            <Plus />
            Add another list
          </button>
        )}
      </div>
      {moving && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) move(null);
          }}
        >
          <form onSubmit={(e) => e.preventDefault()}>
            <div className="bar">
              <h2>Move card</h2>
              <button className="right" onClick={() => move(null)}>
                <X />
              </button>
            </div>
            {lists.map((c) => (
              <button
                key={c.id}
                type="button"
                className="menuitem"
                onClick={() => relocate(moving.id, c)}
              >
                {c.name}
                {listOf(moving).id === c.id && <Check />}
              </button>
            ))}
          </form>
        </div>
      )}
    </main>
  );
}
const statusIcons = [CircleDashed, CircleDot, CircleCheck];
export function Issues(props) {
  const { p, open, tasks, save, show, modal } = props;
  const [id, pick] = useState(null),
    [filter, change] = useState("All issues"),
    [person, assign] = useState(""),
    [side, toggle] = useState(false);
  const visible = tasks
    .filter(
      (t) =>
        (filter === "All issues" ||
          (filter === "Active" && t.status === 1) ||
          (filter === "Backlog" && t.status === 0) ||
          (filter === "Completed" && t.status === 2)) &&
        (!person || t.who === person),
    )
    .sort((a, b) => [1, 0, 2].indexOf(a.status) - [1, 0, 2].indexOf(b.status));
  const t = visible.find((a) => a.id === id),
    key = p.name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 4);
  function cycle(a) {
    save({ ...a, status: (a.status + 1) % 3 });
  }
  useEffect(() => {
    function keys(e) {
      if (
        modal ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest("textarea,input,select")
      )
        return;
      if (e.key === "Escape") {
        pick(null);
        toggle(false);
      }
      if (e.key === "c") open(null, { who: person });
      if (e.key === "s" && t) cycle(t);
      if (e.key === "Enter" && t && !e.target.closest("button")) open(t);
      if (["j", "k"].includes(e.key) && visible.length) {
        const next =
          visible[
            Math.max(
              0,
              Math.min(
                visible.length - 1,
                visible.indexOf(t) + (e.key === "j" ? 1 : -1),
              ),
            )
          ];
        pick(next.id);
        document
          .getElementById("issue-" + next.id)
          ?.scrollIntoView({ block: "nearest" });
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  return (
    <main className={"issues desktopapp " + (side ? "withside" : "")}>
      <aside
        className="rail"
        onClick={(e) => {
          if (e.target.closest("button")) toggle(false);
        }}
      >
        <Picker {...props} />
        <button className="sideitem" onClick={() => show("Search")}>
          <Search />
          Search <kbd>⌘ K</kbd>
        </button>
        <button
          className="sideitem"
          onClick={() => open(null, { who: person })}
        >
          <SquarePen />
          New issue <kbd>C</kbd>
        </button>
        <div className="caption">Views</div>
        {["All issues", "Active", "Backlog", "Completed"].map((name, i) => {
          let Icon = [Layers, CircleDot, Inbox, CircleCheck][i];
          return (
            <button
              className="sideitem"
              key={name}
              aria-current={filter === name}
              onClick={() => {
                change(name);
                pick(null);
              }}
            >
              <Icon />
              {name}
            </button>
          );
        })}
        <Projects {...props} />
      </aside>
      <section className="desk">
        <div className="appbar">
          <button
            className="railbutton"
            title="Sidebar"
            onClick={() => toggle(!side)}
          >
            <PanelLeft />
          </button>
          <span className="trail">{p.name}</span>
          <ChevronRight />
          <strong>{filter}</strong>
          <div className="grow" />
          <Actions show={show} />
        </div>
        <div className="issuebar">
          <label>
            <ListFilter />
            <select
              aria-label="Filter assignee"
              value={person}
              onChange={(e) => assign(e.target.value)}
            >
              <option value="">All people</option>
              {p.people.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span>{visible.length} issues</span>
          <div className="grow" />
          <button
            className="violet"
            onClick={() =>
              open(null, { who: person, status: filter === "Active" ? 1 : 0 })
            }
          >
            <Plus />
            New issue
          </button>
        </div>
        <div className="issuebody">
          <div className="issuegrid">
            {[1, 0, 2].map((s) => {
              const rows = visible.filter((t) => t.status === s),
                Icon = statusIcons[s];
              if (!rows.length) return null;
              return (
                <section key={s}>
                  <div className={"issuehead st" + s}>
                    <Icon />
                    {stages[s]} <span>{rows.length}</span>
                    <button
                      title={"Add to " + stages[s]}
                      onClick={() => open(null, { status: s, who: person })}
                    >
                      <Plus />
                    </button>
                  </div>
                  {rows.map((a) => (
                    <div
                      id={"issue-" + a.id}
                      key={a.id}
                      className={
                        "issue st" + s + (id === a.id ? " selected" : "")
                      }
                    >
                      <button
                        title={"Change status of " + a.title}
                        onClick={() => cycle(a)}
                      >
                        <Icon />
                      </button>
                      <button className="issueopen" onClick={() => pick(a.id)}>
                        <small>
                          {key}-{a.number}
                        </small>
                        <span>{a.title}</span>
                        {a.priority && a.priority !== "No priority" && (
                          <small className="priority">{a.priority}</small>
                        )}
                        {a.tag && <em>{a.tag}</em>}
                        {a.end && <time>{pretty(a.end)}</time>}
                        <Avatar name={a.who} />
                      </button>
                    </div>
                  ))}
                </section>
              );
            })}
            {!visible.length && <p className="none">No issues in this view.</p>}
          </div>
          {t && (
            <section className="inspector">
              <div className="bar">
                <span>
                  {key}-{t.number}
                </span>
                <button
                  className="right"
                  title="Close issue"
                  onClick={() => pick(null)}
                >
                  <X />
                </button>
              </div>
              <button className="issuename" onClick={() => open(t)}>
                {t.title}
              </button>
              <textarea
                aria-label="Description"
                placeholder="Add a description…"
                value={t.description || ""}
                onChange={(e) => save({ ...t, description: e.target.value })}
              />
              <label>
                Status
                <select
                  value={t.status}
                  onChange={(e) => save({ ...t, status: +e.target.value })}
                >
                  {stages.map((v, i) => (
                    <option value={i} key={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Assignee
                <select
                  value={t.who || ""}
                  onChange={(e) => save({ ...t, who: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {p.people.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  value={t.priority || "No priority"}
                  onChange={(e) => save({ ...t, priority: e.target.value })}
                >
                  {["No priority", "Urgent", "High", "Medium", "Low"].map(
                    (n) => (
                      <option key={n}>{n}</option>
                    ),
                  )}
                </select>
              </label>
              <button className="moreissue" onClick={() => open(t)}>
                Edit issue <ArrowRight />
              </button>
            </section>
          )}
        </div>
        <div className="shortcuts">
          J / K &nbsp; Navigate &nbsp; · &nbsp; S &nbsp; Cycle status &nbsp; ·
          &nbsp; C &nbsp; Create issue
        </div>
      </section>
    </main>
  );
}
