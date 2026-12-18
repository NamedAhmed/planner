import { Extension, Node } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { closeHistory } from "@tiptap/pm/history";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";

/*
 * The doc editor's schema. Node views read live data (tasks, images) from
 * extension storage that the panel fills, so this file has no app imports and
 * also loads in Node for the migration tests.
 */

const el = (doc, tag, cls) => { const n = doc.createElement(tag); if (cls) n.className = cls; return n; };

/** An inline, atomic task chip. Its title and status come from the project's tasks. */
export const TaskRef = Node.create({
  name: "taskRef",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  priority: 1000,
  addAttributes() {
    return {
      id: { default: "" },
      label: { default: "" },
      converted: { default: false },
    };
  },
  addStorage() {
    return { tasks: new Map(), views: new Set(), open: null };
  },
  parseHTML() {
    return [{
      tag: "span[data-task-ref]",
      getAttrs: (dom) => ({ id: dom.getAttribute("data-task-ref"), label: dom.textContent || "", converted: dom.hasAttribute("data-converted") }),
    }];
  },
  renderHTML({ node }) {
    return ["span", { "data-task-ref": node.attrs.id, ...(node.attrs.converted ? { "data-converted": "" } : {}) }, node.attrs.label || "Task"];
  },
  renderText({ node }) {
    return this.storage.tasks.get(node.attrs.id)?.title ?? node.attrs.label ?? "";
  },
  addNodeView() {
    const storage = this.storage;
    return ({ node, view }) => {
      const doc = view.dom.ownerDocument;
      const dom = el(doc, "span", "taskref");
      dom.contentEditable = "false";
      dom.setAttribute("data-task-ref", node.attrs.id);
      const dot = el(doc, "i", "taskdot");
      dot.setAttribute("role", "img");
      const name = el(doc, "span", "refname");
      dom.append(dot, name);
      let attrs = node.attrs;
      const paint = () => {
        const task = storage.tasks.get(attrs.id);
        const title = task?.title ?? attrs.label ?? "";
        name.textContent = title || "Task";
        dot.dataset.status = String(task?.status ?? 0);
        dot.setAttribute("aria-label", ["Not started", "In progress", "Done"][task?.status] || "Not started");
        dom.classList.toggle("gone", !task);
        dom.title = task ? "Open " + task.title : "Task removed";
      };
      paint();
      storage.views.add(paint);
      dom.addEventListener("click", (e) => {
        if (e.button !== 0 || !storage.tasks.get(attrs.id)) return;
        e.preventDefault();
        storage.open?.(attrs.id);
      });
      return {
        dom,
        update(next) {
          if (next.type.name !== "taskRef") return false;
          attrs = next.attrs;
          paint();
          return true;
        },
        stopEvent: (e) => e.type === "click",
        ignoreMutation: () => true,
        destroy() { storage.views.delete(paint); },
      };
    };
  },
  addKeyboardShortcuts() {
    // One keystroke removes the whole chip; undo brings it back as a chip.
    const remove = (dir) => () => {
      const { state, view } = this.editor;
      const sel = state.selection;
      if (!sel.empty) return false;
      const node = dir < 0 ? sel.$from.nodeBefore : sel.$from.nodeAfter;
      if (node?.type.name !== this.name) return false;
      const from = dir < 0 ? sel.from - node.nodeSize : sel.from;
      // Its own undo step, so Ctrl+Z brings back exactly the chip.
      view.dispatch(closeHistory(state.tr).delete(from, from + node.nodeSize).scrollIntoView());
      return true;
    };
    return { Backspace: remove(-1), Delete: remove(1) };
  },
});

/** A picture kept in the device's local files, referenced by id. */
export const DocImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { ref: { default: null }, name: { default: "Image" }, ratio: { default: null } };
  },
  addStorage() {
    return { load: null };
  },
  parseHTML() {
    return [{ tag: "img[data-ref]", getAttrs: (dom) => ({ ref: dom.getAttribute("data-ref"), name: dom.getAttribute("alt") || "Image" }) }];
  },
  renderHTML({ node }) {
    return ["img", { "data-ref": node.attrs.ref, alt: node.attrs.name }];
  },
  addNodeView() {
    const storage = this.storage;
    return ({ node, view }) => {
      const doc = view.dom.ownerDocument;
      const dom = el(doc, "div", "docimage");
      dom.contentEditable = "false";
      const img = el(doc, "img");
      img.alt = node.attrs.name || "Image";
      img.draggable = false;
      if (node.attrs.ratio) dom.style.setProperty("--ratio", String(1 / node.attrs.ratio));
      dom.append(img);
      let url = "", dead = false;
      Promise.resolve(storage.load?.(node.attrs)).then((u) => {
        if (dead) { if (u) URL.revokeObjectURL(u); return; }
        if (u) { url = u; img.src = u; dom.classList.add("ready"); }
        else { dom.classList.add("missing"); dom.textContent = (node.attrs.name || "Image") + " is on another device"; }
      }).catch(() => dom.classList.add("missing"));
      return {
        dom,
        update: (next) => next.type.name === "image" && next.attrs.ref === node.attrs.ref,
        ignoreMutation: () => true,
        destroy() { dead = true; if (url) URL.revokeObjectURL(url); },
      };
    };
  },
});

/** Bullet items show a quiet "make task" button; the panel decides what it does. */
const ideaKey = new PluginKey("docIdeas");
export const Ideas = Extension.create({
  name: "ideas",
  addStorage() {
    return { make: null };
  },
  addProseMirrorPlugins() {
    const storage = this.storage;
    return [new Plugin({
      key: ideaKey,
      props: {
        decorations(state) {
          if (!storage.make) return null;
          const out = [];
          state.doc.descendants((node, pos, parent) => {
            if (node.type.name !== "paragraph") return !node.isTextblock && !node.isAtom;
            if (parent?.type.name !== "listItem") return false;
            const list = state.doc.resolve(pos).node(-1);
            if (list?.type.name !== "bulletList" || parent.firstChild !== node) return false;
            let chip = false;
            node.forEach((c) => { if (c.type.name === "taskRef") chip = true; });
            if (chip || !node.textContent.trim()) return false;
            out.push(Decoration.widget(pos + node.nodeSize - 1, (view) => {
              const b = el(view.dom.ownerDocument, "button", "docidea");
              b.type = "button";
              b.tabIndex = -1;
              b.contentEditable = "false";
              b.title = "Make task: " + node.textContent.trim();
              b.setAttribute("aria-label", "Make task");
              b.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg><span>Task</span>';
              b.addEventListener("mousedown", (e) => e.preventDefault());
              b.addEventListener("click", (e) => { e.preventDefault(); storage.make?.(pos); });
              return b;
            }, { side: 1, ignoreSelection: true, key: "idea" + pos + ":" + node.textContent }));
            return false;
          });
          return DecorationSet.create(state.doc, out);
        },
      },
    })];
  },
});

/** Ctrl/Cmd+Enter ticks the checklist item under the caret. */
const Keys = Extension.create({
  name: "docKeys",
  addKeyboardShortcuts() {
    return {
      "Mod-Enter": () => {
        const { $from } = this.editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d);
          if (n.type.name === "taskItem")
            return this.editor.chain().command(({ tr }) => { tr.setNodeMarkup($from.before(d), undefined, { ...n.attrs, checked: !n.attrs.checked }); return true; }).run();
        }
        return false;
      },
    };
  },
});

export function docExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https" },
      dropcursor: { color: "var(--accent)", width: 2 },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TaskRef,
    DocImage,
    Ideas,
    Keys,
    Placeholder.configure({
      placeholder: ({ node }) => node.type.name === "heading" ? "Heading" : "Write, or type / for blocks",
      includeChildren: false,
    }),
  ];
}
