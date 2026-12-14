import React, { useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  FolderOpen,
  Search,
  FileText,
  FilePlus,
  PanelLeft,
  PanelRight,
  BookOpen,
  PenLine,
  Link2,
  ArrowLeft,
  ChevronDown,
  Check,
  X,
  Plus,
  Network,
  Folder,
  ArrowUpRight,
} from "lucide-react";
import { Picker, Actions } from "./Workspaces";
import { uid } from "./plan";

const pattern = /\[\[([^\]\n]+)\]\]/g;
export default function Vault(props) {
  const { p, patch, show, open, say } = props;
  const [current, set] = useState("brief"),
    [editing, edit] = useState(false),
    [left, toggle] = useState(innerWidth > 720),
    [right, inspect] = useState(innerWidth > 1050),
    [search, query] = useState(""),
    [creating, start] = useState(false),
    [history, remember] = useState([]);
  const notes = p.notes || [];
  const all = [
    { id: "brief", title: "Project brief", text: p.brief },
    ...notes,
    ...p.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      text: t.description || "",
      task: t,
    })),
  ];
  const note = all.find((n) => n.id === current) || all[0];
  const find = (title) =>
    all.find((n) => n.title.toLowerCase() === title.toLowerCase());
  function visit(id, write = false) {
    if (id !== note.id) remember([...history, note.id]);
    set(id);
    edit(write);
    start(false);
    if (innerWidth <= 720) {
      toggle(false);
      inspect(false);
    }
  }
  function newNote(name) {
    name = name.trim();
    if (!name) return;
    const existing = find(name);
    if (existing) return visit(existing.id);
    const n = { id: uid(), title: name, text: "" };
    patch({ notes: [...notes, n] });
    visit(n.id, true);
  }
  function update(text) {
    if (note.id === "brief") patch({ brief: text });
    else if (note.task)
      patch({
        tasks: p.tasks.map((t) =>
          t.id === note.id ? { ...t, description: text } : t,
        ),
      });
    else
      patch({
        notes: notes.map((n) => (n.id === note.id ? { ...n, text } : n)),
      });
  }
  function follow(name) {
    let n = find(name);
    if (n) visit(n.id);
    else newNote(name);
  }
  const links = (n) => [
    ...new Set(Array.from(n.text.matchAll(pattern), (m) => m[1].trim())),
  ];
  const inbound = all.filter(
    (n) =>
      n.id !== note.id &&
      (links(n).some(
        (name) => name.toLowerCase() === note.title.toLowerCase(),
      ) ||
        n.task?.after === note.id),
  );
  const outgoing = [
    ...new Set([
      ...links(note),
      ...all.filter((n) => n.id === note.task?.after).map((n) => n.title),
    ]),
  ];
  function tree(n) {
    return (
      <button
        key={n.id}
        className="sideitem"
        aria-current={note.id === n.id}
        onClick={() => visit(n.id)}
      >
        <FileText />
        {n.title}
      </button>
    );
  }
  const matching = (n) =>
    [n.title, n.text].join(" ").toLowerCase().includes(search.toLowerCase());
  return (
    <main className="vault desktopapp">
      <section className="ribbon">
        <button title="Files and search" onClick={() => toggle(!left)}>
          <FolderOpen />
        </button>
        <button
          title="New note"
          onClick={() => {
            toggle(true);
            start(true);
          }}
        >
          <FilePlus />
        </button>
        <button
          title="Dependency graph"
          onClick={() => props.switchLayout("map")}
        >
          <Network />
        </button>
        <div className="grow" />
        <button title="Projects" onClick={() => show("Projects")}>
          <Folder />
        </button>
      </section>
      {left && (
        <aside className="rail">
          <Picker {...props} />
          <div className="noteinput">
            <Search />
            <input
              aria-label="Search notes"
              placeholder="Find a note"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </div>
          <div className="caption">
            <button onClick={() => show("Projects")}>
              {p.name}
              <ChevronDown />
            </button>
            <button title="Create note" onClick={() => start(true)}>
              <Plus />
            </button>
          </div>
          {creating && (
            <form
              className="noteinput"
              onSubmit={(e) => {
                e.preventDefault();
                newNote(e.target.elements.note.value);
              }}
            >
              <input
                autoFocus
                name="note"
                required
                placeholder="Note title"
                onKeyDown={(e) => {
                  if (e.key === "Escape") start(false);
                }}
              />
              <button title="Save note">
                <Check />
              </button>
            </form>
          )}
          {all.filter((n) => !n.task && matching(n)).map(tree)}
          <div className="caption">Tasks</div>
          {all.filter((n) => n.task && matching(n)).map(tree)}
        </aside>
      )}
      <section className="desk">
        <div className="appbar">
          <button
            title="Toggle notes"
            onClick={() => {
              toggle(!left);
              if (innerWidth <= 720) inspect(false);
            }}
          >
            <PanelLeft />
          </button>
          <button
            disabled={!history.length}
            title="Back"
            onClick={() => {
              set(history.at(-1));
              remember(history.slice(0, -1));
              edit(false);
            }}
          >
            <ArrowLeft />
          </button>
          <span className="tabname">
            <FileText />
            {note.title}
          </span>
          <div className="grow" />
          <button
            title={editing ? "Reading view" : "Edit markdown"}
            onClick={() => edit(!editing)}
          >
            {editing ? <BookOpen /> : <PenLine />}
          </button>
          <button
            title="Backlinks"
            onClick={() => {
              inspect(!right);
              if (innerWidth <= 720) toggle(false);
            }}
          >
            <PanelRight />
          </button>
          <Actions show={show} />
        </div>
        <div className="vaultscroll" key={note.id}>
          <article className="markdown">
            <div className="breadcrumb">
              {p.name} / {note.task ? "Tasks" : "Notes"}
            </div>
            <h1>{note.title}</h1>
            {note.task && (
              <button className="tasklink" onClick={() => open(note.task)}>
                Task properties <ArrowUpRight />
              </button>
            )}
            {editing ? (
              <>
                <textarea
                  autoFocus
                  aria-label="Markdown"
                  placeholder="Write Markdown. Use [[double brackets]] to link a note."
                  value={note.text}
                  onChange={(e) => update(e.target.value)}
                />
                <div className="mdlinks">
                  {links(note).map((name) => (
                    <button key={name} onClick={() => follow(name)}>
                      {name}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="reading" onDoubleClick={() => edit(true)}>
                <Markdown
                  remarkPlugins={[gfm]}
                  components={{
                    a: ({ href, children }) =>
                      href?.startsWith("#wiki-") ? (
                        <button
                          className="wiki"
                          onClick={() => follow(String(children))}
                        >
                          {children}
                        </button>
                      ) : (
                        <a href={href} target="_blank" rel="noreferrer">
                          {children}
                        </a>
                      ),
                    img: ({ alt }) => <span>{alt}</span>,
                  }}
                >
                  {note.text.replace(
                    pattern,
                    (_, name) => "[" + name.trim() + "](#wiki-link)",
                  )}
                </Markdown>
                {!note.text && (
                  <button onClick={() => edit(true)}>Start writing…</button>
                )}
              </div>
            )}
            {note.id === "brief" && (
              <>
                <h2>Project notes</h2>
                <div className="mdlinks">
                  {all.slice(1).map((n) => (
                    <button key={n.id} onClick={() => visit(n.id)}>
                      <FileText />
                      {n.title}
                    </button>
                  ))}
                </div>
              </>
            )}
          </article>
        </div>
        <div className="vaultfoot">
          {note.text.trim().split(/\s+/).filter(Boolean).length} words &nbsp; ·
          &nbsp; {inbound.length} backlinks
        </div>
      </section>
      {right && (
        <aside className="linksrail">
          <div className="caption">
            Backlinks{" "}
            <button title="Close links" onClick={() => inspect(false)}>
              <X />
            </button>
          </div>
          {inbound.map(tree)}
          {!inbound.length && <p>No notes link here yet.</p>}
          <div className="caption">Outgoing links</div>
          {outgoing.map((name) => (
            <button
              key={name}
              className="sideitem"
              onClick={() => follow(name)}
            >
              <Link2 />
              {name}
            </button>
          ))}
          {!outgoing.length && (
            <p>Type [[Note title]] while editing to link notes.</p>
          )}
          {note.id === "brief" && (
            <>
              <div className="caption">Sections</div>
              {[...new Set(p.tasks.map((t) => t.tag).filter(Boolean))].map(
                (tag) => (
                  <details key={tag}>
                    <summary>{tag}</summary>
                    {all.filter((n) => n.task?.tag === tag).map(tree)}
                  </details>
                ),
              )}
            </>
          )}
        </aside>
      )}
    </main>
  );
}
