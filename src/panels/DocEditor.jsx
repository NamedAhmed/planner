import { useContentSpace, placeContent, CursorLayer, EditorsTag } from "../sync/live.jsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";
import {
  AtSign, Bold, Check, Code, ExternalLink, Heading1, Heading2, Heading3, Image as ImageIcon, Italic, Link2,
  List, ListChecks, ListOrdered, Minus, Pilcrow, Quote, SquareCode, Strikethrough, Unlink,
} from "lucide-react";
import { reference } from "../localFiles.js";
import { sectionOf } from "../model.js";
import { fileKey } from "./assets.jsx";
import { prepareDrop, receive, mime } from "./drop.js";
import { safeURL } from "./urls.js";
import { docExtensions } from "./docSchema.js";
import {
  assetNodes, ideaToTask, liveDocs, menuTrigger, openTask, pageDoc, setPageDoc, slashMatches,
} from "./docModel.js";

const SLASH_ICONS = { p: Pilcrow, h1: Heading1, h2: Heading2, h3: Heading3, ul: List, ol: ListOrdered, todo: ListChecks,
  quote: Quote, code: SquareCode, rule: Minus, task: AtSign, image: ImageIcon };

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const httpsURL = (raw) => {
  const v = (raw || "").trim();
  if (!v || /\s/.test(v)) return "";
  return safeURL(/^[a-z][\w+.-]*:/i.test(v) ? v : "https://" + v);
};

/** One page in a ProseMirror editor (Tiptap). Keyed by page id by the panel. */
export default function DocEditor({ p, page, patch, say }) {
  const body = useRef();
  const space = "doc:" + page.id;
  useContentSpace(space, body);
  const wrap = useRef(), upload = useRef(), menuEl = useRef(), bubbleEl = useRef();
  const live = useRef();
  live.current = { p, page, patch, say };
  const emitted = useRef(null);
  const [menu, setMenu] = useState(null); // { type, from, to, query, x, y, above }
  const [pick, setPick] = useState(0);
  const [bubble, setBubble] = useState(null); // { x, y, below, link }
  const [linking, setLinking] = useState(null); // string being edited
  const dismissed = useRef(-1);
  const state = useRef({});

  const extensions = useMemo(docExtensions, []);
  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: pageDoc(page),
    injectCSS: false,
    editorProps: {
      attributes: { "aria-label": "Project notes", spellcheck: "true", class: "docedit" },
      handleKeyDown: (view, e) => keyDown(e),
      handlePaste: (view, e) => paste(e),
      handleDrop: (view, e) => {
        const dt = e.dataTransfer;
        // Files and planner items go through the drop bus, which inserts them at the pointer.
        return !!dt && (dt.files.length > 0 || dt.types.includes(mime));
      },
      handleClick: (view, pos, e) => {
        if (!(e.ctrlKey || e.metaKey)) return false;
        const href = view.state.doc.resolve(pos).marks().find((m) => m.type.name === "link")?.attrs.href;
        const url = safeURL(href);
        if (url) { window.open(url, "_blank", "noopener,noreferrer"); return true; }
        return false;
      },
    },
    // Node views are built when the editor mounts, before any effect runs: give them data first.
    onBeforeCreate: ({ editor }) => connect(editor),
    onUpdate: ({ editor }) => {
      const doc = editor.getJSON();
      emitted.current = doc;
      const { p, page, patch } = live.current;
      patch(setPageDoc(p, page.id, doc));
    },
    onTransaction: ({ editor }) => scan(editor),
    onFocus: ({ editor }) => scan(editor),
    onBlur: ({ event }) => {
      // Clicks inside our menus keep focus (pointerdown is prevented); anything else closes them.
      if (event?.relatedTarget && wrap.current?.contains(event.relatedTarget)) return;
      state.current.open = null;
      setMenu(null);
      setBubble(null);
      setLinking(null);
    },
  }, []);

  // Live data for chips, images and "make task".
  function connect(ed) {
    const s = ed.storage;
    s.taskRef.tasks = new Map(live.current.p.tasks.map((t) => [t.id, t]));
    s.taskRef.open = openTask;
    s.image.load = async (attrs) => {
      if (!attrs.ref) return "";
      const blob = await reference(fileKey(live.current.p.id, attrs)).catch(() => null);
      return blob ? URL.createObjectURL(blob) : "";
    };
    s.ideas.make = (pos) => makeTask(pos);
  }
  useLayoutEffect(() => {
    if (!editor) return;
    editor.storage.taskRef.tasks = new Map(p.tasks.map((t) => [t.id, t]));
    editor.storage.taskRef.views.forEach((paint) => paint());
  }, [editor, p.tasks]);

  // A remote edit to this page replaces the content (local newer edits already won the merge).
  useEffect(() => {
    if (!editor || !page.doc || page.doc === emitted.current) return;
    const current = editor.getJSON();
    if (same(page.doc, current)) return;
    const { from, to } = editor.state.selection;
    editor.chain().setMeta("addToHistory", false).setContent(page.doc, { emitUpdate: false }).run();
    const max = editor.state.doc.content.size;
    try { editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) }); } catch {}
    emitted.current = page.doc;
  }, [editor, page.doc]);

  // Drops on this panel land at the pointer.
  useEffect(() => {
    if (!editor) return;
    const entry = { pageId: page.id, insert: (assets, point) => insert(assets, point) };
    liveDocs.set(p.id, entry);
    return () => { if (liveDocs.get(p.id) === entry) liveDocs.delete(p.id); };
  }, [editor, p.id, page.id]);

  function relative(rect) {
    const box = wrap.current.getBoundingClientRect();
    return { x: rect.left - box.left, y: rect.top - box.top, bottom: rect.bottom - box.top, w: box.width, h: box.height };
  }

  /** Open or close the / and [[ menus and the selection bubble from the editor state. */
  function scan(ed) {
    if (!wrap.current || ed.isDestroyed) return;
    const { state: st, view } = ed;
    const sel = st.selection;
    const focused = view.hasFocus();
    // Typing a link address moves focus into the bubble; keep it open.
    if (!focused && state.current.linking != null) return;
    // Menus
    let next = null;
    if (focused && sel.empty && sel.$from.parent.isTextblock && sel.$from.parent.type.name !== "codeBlock") {
      const $f = sel.$from;
      const before = $f.parent.textBetween(0, $f.parentOffset, undefined, "\ufffc");
      const t = menuTrigger(before);
      if (t && !(t.type === "slash" && $f.parent.type.name !== "paragraph")) {
        const from = $f.pos - t.length;
        if (dismissed.current !== from) {
          const c = relative(view.coordsAtPos(from));
          const above = c.bottom > c.h * 0.58 && c.y > 160;
          next = { type: t.type, from, to: $f.pos, query: t.query, x: Math.max(4, Math.min(c.x - 6, c.w - 264)), y: above ? c.y - 4 : c.bottom + 4, above };
        }
      } else dismissed.current = -1;
    }
    const m = state.current.open;
    if (next && (!m || m.type !== next.type || m.query !== next.query)) setPick(0);
    const keep = m && next && m.type === next.type && m.from === next.from && m.query === next.query && m.x === next.x && m.y === next.y;
    if (!keep && (m || next)) { state.current.open = next; setMenu(next); }
    // Bubble: a text selection, or the caret inside a link.
    const link = ed.isActive("link");
    const inCode = sel.$from.parent.type.name === "codeBlock";
    if (!focused || next || inCode || (sel.empty && !link) || sel.node) {
      setBubble(null);
      if (!focused) setLinking(null);
      return;
    }
    const a = view.coordsAtPos(sel.from), b = view.coordsAtPos(sel.to);
    const top = relative({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });
    const below = top.y < 48;
    const kind = sel.empty ? "link" : "format";
    setBubble({ x: Math.max(4, top.x - 8), y: below ? top.bottom + 8 : top.y - 8, below, kind, href: link ? ed.getAttributes("link").href : "" });
  }

  // Keep the bubble inside the panel.
  useLayoutEffect(() => {
    for (const el of [bubbleEl.current, menuEl.current]) {
      if (!el || !wrap.current) continue;
      const max = wrap.current.clientWidth - el.offsetWidth - 4;
      if (el.offsetLeft > max) el.style.left = Math.max(4, max) + "px";
    }
  });

  const tasks = menu?.type === "task"
    ? p.tasks.filter((t) => (t.title + " " + sectionOf(t)).toLowerCase().includes(menu.query.toLowerCase())).slice(0, 50)
    : [];
  const items = menu?.type === "slash" ? slashMatches(menu.query) : [];
  const options = menu?.type === "task" ? tasks : items;
  const active = Math.max(0, Math.min(pick, options.length - 1));
  state.current.menu = menu && options.length ? { ...menu, options, active } : null;
  state.current.linking = linking;

  useEffect(() => {
    menuEl.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, menu?.type]);

  function keyDown(e) {
    const m = state.current.menu;
    if (m) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const n = m.options.length;
        setPick((m.active + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") { choose(m.options[m.active], m); return true; }
      if (e.key === "Escape") { dismissed.current = m.from; state.current.open = null; setMenu(null); return true; }
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      const ed = editorRef.current;
      if (ed && (!ed.state.selection.empty || ed.isActive("link"))) { startLink(); return true; }
    }
    return false;
  }

  const editorRef = useRef();
  editorRef.current = editor;

  function choose(option, m = state.current.menu) {
    const ed = editorRef.current;
    if (!ed || !m || !option) return;
    const range = { from: m.from, to: m.to };
    if (m.type === "task") {
      ed.chain().focus().command(({ tr }) => { closeHistory(tr); return true; }).insertContentAt(range, [
        { type: "taskRef", attrs: { id: option.id, label: option.title, converted: false } },
        { type: "text", text: " " },
      ]).run();
      return;
    }
    const c = ed.chain().focus().deleteRange(range);
    ({
      p: () => c.setParagraph(),
      h1: () => c.setHeading({ level: 1 }), h2: () => c.setHeading({ level: 2 }), h3: () => c.setHeading({ level: 3 }),
      ul: () => c.toggleBulletList(), ol: () => c.toggleOrderedList(), todo: () => c.toggleTaskList(),
      quote: () => c.toggleBlockquote(), code: () => c.setCodeBlock(), rule: () => c.setHorizontalRule(),
      task: () => c.insertContent("[["), image: () => c,
    })[option.id]().run();
    if (option.id === "image") upload.current?.click();
  }

  function startLink() {
    const ed = editorRef.current;
    if (!ed) return;
    if (ed.isActive("link")) ed.chain().extendMarkRange("link").run();
    setLinking(ed.getAttributes("link").href || "");
  }
  function applyLink(value) {
    const ed = editorRef.current;
    const url = httpsURL(value);
    const c = ed.chain().focus().extendMarkRange("link");
    if (!value.trim()) c.unsetLink().run();
    else if (url) c.setLink({ href: url }).run();
    else return say("Use a web address");
    setLinking(null);
  }

  function paste(e) {
    const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
    if (files.length) { addImages(files); return true; }
    const text = (e.clipboardData?.getData("text/plain") || "").trim();
    const ed = editorRef.current;
    if (!ed || !ed.state.selection.empty || !/^https:\/\/\S+$/.test(text) || ed.isActive("codeBlock")) return false;
    const url = safeURL(text);
    if (!url) return false;
    const label = new URL(url).hostname.replace(/^www\./, "");
    ed.chain().focus().insertContent([{ type: "text", text: label, marks: [{ type: "link", attrs: { href: url } }] }, { type: "text", text: " " }]).run();
    return true;
  }

  /** Insert dropped or pasted items at a screen point, or at the caret. */
  function insert(assets, point) {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    let pos = null;
    if (point?.client) pos = ed.view.posAtCoords({ left: point.x, top: point.y })?.pos ?? null;
    if (pos == null) pos = ed.isFocused ? ed.state.selection.to : ed.state.doc.content.size;
    const inline = assets.every((a) => a.kind === "task" || a.kind === "link");
    const $pos = ed.state.doc.resolve(pos);
    if (inline && $pos.parent.isTextblock && $pos.parent.type.name !== "codeBlock") {
      const content = assets.flatMap((a) => [
        a.kind === "task" ? { type: "taskRef", attrs: { id: a.taskId, label: a.title || "", converted: false } }
          : { type: "text", text: a.name || a.url, marks: [{ type: "link", attrs: { href: a.url } }] },
        { type: "text", text: " " },
      ]);
      ed.chain().focus().insertContentAt(pos, content).run();
    } else {
      ed.chain().focus().insertContentAt(pos, assetNodes(assets)).run();
    }
  }

  async function addImages(files) {
    const list = Array.from(files);
    if (!list.length) return;
    try {
      const assets = await prepareDrop(live.current.p.id, "doc", list.map((file) => ({ kind: "file", file })));
      const now = live.current;
      const r = receive(now.p, "doc", assets);
      if (r.pages) now.patch(r);
      if (assets.some((a) => a.kind === "file")) now.say("Added " + (list.length > 1 ? list.length + " files" : list[0].name || "file"));
    } catch (error) {
      live.current.say(error.message || "Couldn’t add this image");
    }
  }

  function makeTask(pos) {
    const ed = editorRef.current;
    const node = ed?.state.doc.nodeAt(pos);
    if (!node || node.type.name !== "paragraph") return;
    const { p, patch, say } = live.current;
    const r = ideaToTask(p, node.textContent.trim());
    if (!r) return;
    patch(r.patch);
    ed.chain().insertContentAt({ from: pos + 1, to: pos + node.nodeSize - 1 },
      { type: "taskRef", attrs: { id: r.task.id, label: r.task.title, converted: true } }).run();
    say("Added to " + r.task.tag);
  }

  const mark = (name) => editor?.isActive(name);
  const FORMAT = editor ? [
    ["Bold", "Ctrl+B", Bold, () => editor.chain().focus().toggleBold().run(), mark("bold")],
    ["Italic", "Ctrl+I", Italic, () => editor.chain().focus().toggleItalic().run(), mark("italic")],
    ["Strikethrough", "Ctrl+Shift+S", Strikethrough, () => editor.chain().focus().toggleStrike().run(), mark("strike")],
    ["Code", "Ctrl+E", Code, () => editor.chain().focus().toggleCode().run(), mark("code")],
    ["Link", "Ctrl+K", Link2, startLink, mark("link")],
    null,
    ["Heading 1", "# ", Heading1, () => editor.chain().focus().toggleHeading({ level: 1 }).run(), editor.isActive("heading", { level: 1 })],
    ["Heading 2", "## ", Heading2, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 })],
    ["Bulleted list", "- ", List, () => editor.chain().focus().toggleBulletList().run(), mark("bulletList")],
    ["Checklist", "[] ", ListChecks, () => editor.chain().focus().toggleTaskList().run(), mark("taskList")],
  ] : [];

  return (
    <div className="docwrap" ref={wrap} onScrollCapture={() => editor && scan(editor)}>
      <input ref={upload} type="file" accept="image/*" multiple hidden aria-label="Add image"
        onChange={(e) => { addImages(e.target.files); e.target.value = ""; }} />
      <div className="docscroll">
        <div className="docbody" ref={body} data-live-field={space}>
          <EditorsTag field={space} />
          <EditorContent editor={editor} className="doccontent" />
          <CursorLayer space={space} place={placeContent} />
        </div>
      </div>
      {bubble && (
        <div ref={bubbleEl} className={"docbubble" + (bubble.below ? " below" : "")} role="toolbar" aria-label="Format"
          style={{ left: bubble.x, top: bubble.y }}
          onPointerDown={(e) => { if (e.target.tagName !== "INPUT") e.preventDefault(); }}>
          {linking != null ? (
            <form onSubmit={(e) => { e.preventDefault(); applyLink(e.currentTarget.elements.url.value); }}>
              <input name="url" autoFocus defaultValue={linking} placeholder="Paste a link" aria-label="Link address"
                onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setLinking(null); editor.commands.focus(); } }}
                onBlur={() => setLinking(null)} />
              <button type="submit" title="Apply link" aria-label="Apply link"><Check /></button>
            </form>
          ) : bubble.kind === "link" ? (<>
            <a className="dochref" href={safeURL(bubble.href) || undefined} target="_blank" rel="noopener noreferrer"
              title={bubble.href}><ExternalLink /><span>{(bubble.href || "").replace(/^https?:\/\/(www\.)?/, "")}</span></a>
            <i aria-hidden="true" />
            <button title="Edit link (Ctrl+K)" aria-label="Edit link" onClick={startLink}><Link2 /></button>
            <button title="Remove link" aria-label="Remove link"
              onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}><Unlink /></button>
          </>) : FORMAT.map((f, i) => {
            if (!f) return <i key={i} aria-hidden="true" />;
            const [label, keys, Icon, run, on] = f;
            return <button key={label} title={label + " (" + keys.trim() + ")"} aria-label={label} aria-pressed={!!on}
              onClick={run}><Icon /></button>;
          })}
        </div>
      )}
      {menu && options.length > 0 && (
        <div ref={menuEl} className={"docmenu" + (menu.above ? " above" : "")} role="listbox"
          aria-label={menu.type === "task" ? "Link a task" : "Insert block"}
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.preventDefault()}>
          {menu.type === "task" ? tasks.map((t, i) => (
            <button key={t.id} role="option" aria-selected={i === active} tabIndex={-1}
              onPointerEnter={() => setPick(i)} onClick={() => choose(t)}>
              <i className="taskdot" data-status={t.status} aria-hidden="true" />
              <span>{t.title}</span><small>{sectionOf(t)}</small>
            </button>
          )) : items.map((it, i) => {
            const Icon = SLASH_ICONS[it.id];
            return (
              <button key={it.id} role="option" aria-selected={i === active} tabIndex={-1}
                onPointerEnter={() => setPick(i)} onClick={() => choose(it)}>
                <Icon /><span>{it.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
