import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  Plus,
  FileText,
  ChevronRight,
  PanelLeft,
  Heading2,
  List,
  Quote,
  CheckSquare,
  Type,
  Minus,
  ArrowUpDown,
  CalendarDays,
  UserRound,
  CircleDashed,
  SlidersHorizontal,
  Folder,
} from "lucide-react";
import { Actions, Picker, Projects, Avatar } from "./Workspaces";
import { stages, uid } from "./plan";

const commands = [
  ["Text", Type, (c) => c.setParagraph()],
  ["Heading", Heading2, (c) => c.setHeading({ level: 2 })],
  ["Bulleted list", List, (c) => c.toggleBulletList()],
  ["To-do list", CheckSquare, (c) => c.toggleTaskList()],
  ["Quote", Quote, (c) => c.toggleBlockquote()],
  ["Divider", Minus, (c) => c.setHorizontalRule()],
];
export function Blocks({ doc, onSave, studio = false }) {
  const [menu, show] = useState(null);
  const save = useRef(onSave);
  save.current = onSave;
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Placeholder.configure({
        placeholder: "Type / for blocks, or start writing…",
      }),
      TaskList,
      TaskItem,
    ],
    content: doc,
    editorProps: {
      attributes: { "aria-label": "Page blocks" },
      handleKeyDown: (view, e) => {
        if (e.key === "Escape") show(null);
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      save.current(editor.getJSON());
      const { from, $from } = editor.state.selection;
      if (
        !studio &&
        $from.parent.textContent === "/" &&
        $from.parentOffset === 1
      ) {
        let pos = editor.view.coordsAtPos(from);
        show({
          from,
          x: Math.min(pos.left, innerWidth - 230),
          y: Math.max(10, Math.min(pos.bottom + 4, innerHeight - 300)),
        });
      } else show(null);
    },
  });
  useEffect(() => {
    if (
      editor?.isInitialized &&
      !editor.isDestroyed &&
      !editor.isFocused &&
      doc &&
      JSON.stringify(editor.getJSON()) !== JSON.stringify(doc)
    )
      editor.commands.setContent(doc, { emitUpdate: false });
  }, [doc, editor]);
  return (
    <>
      {studio && (
        <div className="docbar">
          {commands.map(([name, Icon, cmd]) => (
            <button
              key={name}
              title={name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor && cmd(editor.chain().focus()).run()}
            >
              <Icon />
            </button>
          ))}
        </div>
      )}
      <EditorContent
        editor={editor}
        className={studio ? "scrollpane" : undefined}
      />
      {menu && (
        <div className="slash" style={{ top: menu.y, left: menu.x }}>
          <div className="caption">Basic blocks</div>
          {commands.map(([name, Icon, cmd]) => (
            <button
              key={name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                cmd(
                  editor
                    .chain()
                    .focus()
                    .deleteRange({ from: menu.from - 1, to: menu.from }),
                ).run();
                show(null);
              }}
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
function Brief({ p, patch }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    function size() {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, [p.brief]);
  return (
    <textarea
      className="pagebrief"
      ref={box}
      aria-label="Project brief"
      placeholder="Write a project brief…"
      value={p.brief}
      onChange={(e) => patch({ brief: e.target.value })}
    />
  );
}
const paragraph = (text) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : undefined,
});
export default function Pages(props) {
  const { p, patch, save, open, show, tasks, create } = props;
  const [side, toggle] = useState(innerWidth > 760),
    [sort, order] = useState(false),
    [active, filter] = useState(false),
    [id, choose] = useState("home"),
    [adding, add] = useState(false);
  const pages = p.pages || [];
  const page = pages.find((a) => a.id === id);
  const rows = tasks.filter((t) => !active || t.status !== 2);
  if (sort) rows.sort((a, b) => (a.end || "z").localeCompare(b.end || "z"));
  const update = (obj) =>
    patch({ pages: pages.map((a) => (a.id === id ? { ...a, ...obj } : a)) });
  function visit(next) {
    choose(next);
    if (innerWidth <= 760) toggle(false);
  }
  const homeDoc = { type: "doc", content: [paragraph("")] };
  return (
    <main className="pages desktopapp">
      {side && (
        <aside
          className="rail"
          onClick={(e) => {
            if (innerWidth <= 760 && e.target.closest("button")) toggle(false);
          }}
        >
          <Picker {...props} />
          <Projects {...props} />
          <div className="caption">
            Pages
            <button
              title="New page"
              onClick={() => {
                const a = {
                  id: uid(),
                  name: "",
                  doc: { type: "doc", content: [paragraph("")] },
                };
                patch({ pages: [...pages, a] });
                visit(a.id);
              }}
            >
              <Plus />
            </button>
          </div>
          <button
            className="sideitem"
            aria-current={!page}
            onClick={() => visit("home")}
          >
            <Folder />
            Project home
          </button>
          {pages.map((a) => (
            <button
              className="sideitem"
              aria-current={a.id === id}
              key={a.id}
              onClick={() => visit(a.id)}
            >
              <FileText />
              {a.name || "Untitled"}
            </button>
          ))}
        </aside>
      )}
      <section className="desk">
        <div className="appbar">
          <button title="Toggle sidebar" onClick={() => toggle(!side)}>
            <PanelLeft />
          </button>
          <button className="trail" onClick={() => show("Projects")}>
            {p.name}
          </button>
          <ChevronRight />
          <strong>{page ? page.name || "Untitled" : "Project home"}</strong>
          <div className="grow" />
          <Actions show={show} />
        </div>
        <div className="pagescroll" key={id}>
          <article className="document">
            {page ? (
              <input
                className="pagetitle"
                autoFocus
                value={page.name}
                placeholder="Untitled"
                aria-label="Page title"
                onChange={(e) => update({ name: e.target.value })}
              />
            ) : (
              <h1>{p.name}</h1>
            )}
            {!page && <Brief p={p} patch={patch} />}
            <Blocks
              key={id}
              doc={page ? page.doc : p.homeBlocks || homeDoc}
              onSave={(doc) =>
                page ? update({ doc }) : patch({ homeBlocks: doc })
              }
            />
            {!page && (
              <>
                <div className="dbhead">
                  <h2>Tasks</h2>
                  <div className="grow" />
                  <button
                    title="Hide completed"
                    aria-pressed={active}
                    onClick={() => filter(!active)}
                  >
                    <SlidersHorizontal />
                    Filter
                  </button>
                  <button
                    title="Sort by date"
                    aria-pressed={sort}
                    onClick={() => order(!sort)}
                  >
                    <ArrowUpDown />
                    Sort
                  </button>
                  <button className="blue" onClick={() => open(null)}>
                    New
                  </button>
                </div>
                <div className="dbscroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Aa &nbsp; Task</th>
                        <th>
                          <CircleDashed /> Status
                        </th>
                        <th>
                          <UserRound /> Person
                        </th>
                        <th>
                          <CalendarDays /> Due date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <div className="dbtitle">
                              <button
                                title={"Open " + t.title}
                                onClick={() => open(t)}
                              >
                                <FileText />
                              </button>
                              <input
                                key={t.title}
                                aria-label={"Rename " + t.title}
                                defaultValue={t.title}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") e.target.blur();
                                }}
                                onBlur={(e) => {
                                  if (
                                    e.target.value.trim() &&
                                    e.target.value.trim() !== t.title
                                  )
                                    save({ ...t, title: e.target.value });
                                  else e.target.value = t.title;
                                }}
                              />
                            </div>
                          </td>
                          <td>
                            <select
                              aria-label={"Status of " + t.title}
                              className={"pill status" + t.status}
                              value={t.status}
                              onChange={(e) =>
                                save({ ...t, status: +e.target.value })
                              }
                            >
                              {stages.map((s, i) => (
                                <option key={s} value={i}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <div className="dbperson">
                              <Avatar name={t.who} />
                              <select
                                aria-label={"Assign " + t.title}
                                value={t.who || ""}
                                onChange={(e) =>
                                  save({ ...t, who: e.target.value })
                                }
                              >
                                <option value="">Empty</option>
                                {p.people.map((n) => (
                                  <option key={n}>{n}</option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td>
                            <input
                              aria-label={"Due date for " + t.title}
                              type="date"
                              value={t.end || ""}
                              onChange={(e) => {
                                const end = e.target.value;
                                save({
                                  ...t,
                                  end,
                                  start: !end
                                    ? ""
                                    : t.start && t.start <= end
                                      ? t.start
                                      : end,
                                });
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {adding ? (
                  <form
                    className="dbadd"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (create(e.target.elements.name.value))
                        e.target.reset();
                    }}
                  >
                    <Plus />
                    <input
                      name="name"
                      autoFocus
                      placeholder="Task name"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") add(false);
                      }}
                      onBlur={() => add(false)}
                    />
                  </form>
                ) : (
                  <button className="newrow" onClick={() => add(true)}>
                    <Plus />
                    New row
                  </button>
                )}
              </>
            )}
          </article>
        </div>
      </section>
    </main>
  );
}
