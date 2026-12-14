import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Plus,
  X,
  Pencil,
  Trash2,
  Download,
  Search,
  Ellipsis,
  Eye,
  SquarePen,
} from "lucide-react";
import { uid } from "./plan";
import { download } from "./transfer";
import { sectionsOf } from "./studioModel";
const NotePreview = React.lazy(() => import("./NotePreview"));
export function Notes({ p, patch, create, say, open }) {
  const notes = p.notes || [];
  const [selected, select] = useState(
    () => localStorage.getItem("studio-note-" + p.id) || "brief",
  );
  const [mode, set] = useState(""),
    [excerpt, highlight] = useState(""),
    [search, filter] = useState(""),
    [reading, preview] = useState(false);
  const editor = useRef(null);
  const all = [
    { id: "brief", title: "Project brief", text: p.brief },
    ...notes,
  ];
  const current = all.find((n) => n.id === selected) || all[0];
  const id = current.id;
  function visit(next) {
    select(next);
    set("");
    highlight("");
    filter("");
    preview(false);
  }
  useEffect(() => {
    localStorage.setItem("studio-note-" + p.id, id);
  }, [id, p.id]);
  useEffect(() => {
    const el = editor.current;
    if (!el) return;
    const capture = () =>
      highlight(el.value.slice(el.selectionStart, el.selectionEnd).trim());
    el.addEventListener("select", capture);
    el.addEventListener("selectionchange", capture);
    return () => {
      el.removeEventListener("select", capture);
      el.removeEventListener("selectionchange", capture);
    };
  }, [id, reading]);
  function saveText(text) {
    patch(
      id === "brief"
        ? { brief: text }
        : { notes: notes.map((n) => (n.id === id ? { ...n, text } : n)) },
    );
  }
  function writeTitle(e) {
    e.preventDefault();
    const title = e.target.elements.title.value.trim();
    if (!title) return;
    if (
      all.some(
        (n) =>
          n.title.toLowerCase() === title.toLowerCase() &&
          (mode === "new" || n.id !== id),
      )
    )
      return say("There’s already a note with that name.");
    if (mode === "rename") {
      const rewrite = (text) =>
        text.replace(/\[\[([^\]\n]+)\]\]/g, (match, name) =>
          name.trim().toLowerCase() === current.title.toLowerCase()
            ? "[[" + title + "]]"
            : match,
        );
      const next = {
        notes: notes.map((n) => ({
          ...n,
          title: n.id === id ? title : n.title,
          text: rewrite(n.text),
        })),
        brief: rewrite(p.brief),
      };
      if (
        p.tasks.some(
          (t) => t.description && rewrite(t.description) !== t.description,
        )
      )
        next.tasks = p.tasks.map((t) =>
          t.description ? { ...t, description: rewrite(t.description) } : t,
        );
      patch(next);
      set("");
    } else {
      const note = { id: uid(), title, text: "" };
      patch({ notes: [...notes, note] });
      visit(note.id);
      requestAnimationFrame(() => editor.current?.focus());
    }
  }
  function follow(title) {
    const equal = (n) => n.title.toLowerCase() === title.toLowerCase();
    const n = all.find(equal),
      t = p.tasks.find(equal);
    if (n) {
      select(n.id);
      set("");
      highlight("");
    } else if (t) open(t);
    else say("There’s no matching note or task.");
  }
  const matching = all.filter((n) =>
    (n.title + " " + n.text).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div
      className="pad"
      onKeyDown={(e) => {
        if (e.key === "Escape" && mode) {
          e.stopPropagation();
          set("");
        }
      }}
    >
      <div className="notechoose">
        {mode === "new" || mode === "rename" ? (
          <form className="inline" onSubmit={writeTitle}>
            <input
              placeholder="Note title"
              aria-label="Note title"
              name="title"
              required
              autoFocus
              defaultValue={mode === "rename" ? current.title : ""}
            />
            <button
              title={mode === "rename" ? "Save note name" : "Create note"}
            >
              <Check />
            </button>
            <button type="button" title="Cancel note" onClick={() => set("")}>
              <X />
            </button>
          </form>
        ) : mode === "delete" ? (
          <>
            <small>Delete this note?</small>
            <div className="spacer" />
            <button onClick={() => set("")}>Cancel</button>
            <button
              onClick={() => {
                patch({ notes: notes.filter((n) => n.id !== id) });
                visit("brief");
              }}
            >
              Delete
            </button>
          </>
        ) : mode === "search" ? (
          <>
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search all notes"
              value={search}
              onChange={(e) => filter(e.target.value)}
              autoFocus
            />
            <button
              title="Close note search"
              onClick={() => {
                filter("");
                set("");
              }}
            >
              <X />
            </button>
          </>
        ) : mode === "menu" ? (
          <>
            {id !== "brief" && (
              <button title="Rename note" onClick={() => set("rename")}>
                <Pencil />
                Rename
              </button>
            )}
            <button
              title="Download note"
              onClick={() => {
                download(
                  current.title + ".md",
                  new Blob([current.text], { type: "text/markdown" }),
                );
                set("");
              }}
            >
              <Download />
              Export
            </button>
            {id !== "brief" && (
              <button title="Delete note" onClick={() => set("delete")}>
                <Trash2 />
              </button>
            )}
            <div className="spacer" />
            <button title="Close note actions" onClick={() => set("")}>
              <X />
            </button>
          </>
        ) : (
          <>
            <select
              aria-label="Choose note"
              value={id}
              onChange={(e) => visit(e.target.value)}
            >
              {all.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
            <button title="New note" onClick={() => set("new")}>
              <Plus />
            </button>
            <div className="spacer" />
            <button title="Search notes" onClick={() => set("search")}>
              <Search />
            </button>
            <button
              title={reading ? "Edit note" : "Preview Markdown"}
              aria-pressed={reading}
              onClick={() => {
                highlight("");
                preview(!reading);
              }}
            >
              {reading ? <SquarePen /> : <Eye />}
            </button>
            <button title="Note actions" onClick={() => set("menu")}>
              <Ellipsis />
            </button>
          </>
        )}
      </div>
      {mode === "search" && (
        <div className="scrollpane notesearch">
          {matching.map((n) => (
            <button key={n.id} onClick={() => visit(n.id)}>
              {n.title}
              <small>{n.text.slice(0, 120)}</small>
            </button>
          ))}
          {!matching.length && <p>No matching notes.</p>}
        </div>
      )}
      {reading ? (
        <div hidden={mode === "search"} className="scrollpane noteread">
          <React.Suspense fallback={<p>Opening…</p>}>
            <NotePreview text={current.text} follow={follow} />
          </React.Suspense>
        </div>
      ) : (
        <textarea
          key={id}
          aria-label="Project notes"
          ref={editor}
          hidden={mode === "search"}
          placeholder="Jot down an idea…"
          value={current.text}
          onChange={(e) => saveText(e.target.value)}
        />
      )}
      {excerpt && !mode && !reading && (
        <select
          className="fromnote"
          aria-label="Add selected lines as tasks"
          value=""
          onChange={(e) => {
            if (create(excerpt, { tag: e.target.value })) highlight("");
          }}
        >
          <option value="" disabled>
            Add selected lines as tasks in…
          </option>
          {(sectionsOf(p).length ? sectionsOf(p) : ["General"]).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      )}
    </div>
  );
}
