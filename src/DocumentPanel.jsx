import React, { useState } from "react";
import { Check, X, Plus, Pencil, Trash2 } from "lucide-react";
import { Blocks } from "./Pages";
import { uid } from "./plan";
const blank = { type: "doc", content: [{ type: "paragraph" }] };
export default function DocumentPanel({ p, patch }) {
  const [id, choose] = useState(
      () => localStorage.getItem("planner-doc-" + p.id) || "home",
    ),
    [mode, set] = useState("");
  const pages = p.pages || [],
    page = pages.find((a) => a.id === id);
  function visit(id) {
    choose(id);
    localStorage.setItem("planner-doc-" + p.id, id);
    set("");
  }
  function update(fields) {
    patch({ pages: pages.map((a) => (a.id === id ? { ...a, ...fields } : a)) });
  }
  return (
    <>
      {mode === "delete" ? (
        <div className="panelbar">
          <span>Delete this page?</span>
          <div className="spacer" />
          <button onClick={() => set("")}>Cancel</button>
          <button
            onClick={() => {
              patch({ pages: pages.filter((a) => a.id !== id) });
              visit("home");
            }}
          >
            Delete
          </button>
        </div>
      ) : mode ? (
        <form
          className="panelbar"
          onSubmit={(e) => {
            e.preventDefault();
            const name = e.target.elements.name.value.trim();
            if (!name) return;
            if (mode === "new") {
              const page = { name, id: uid(), doc: blank };
              patch({ pages: [...pages, page] });
              visit(page.id);
            } else {
              update({ name });
              set("");
            }
          }}
        >
          <input
            autoFocus
            aria-label="Document name"
            name="name"
            required
            placeholder="Page title"
            defaultValue={mode === "rename" ? page?.name : ""}
          />
          <button title="Save page">
            <Check />
          </button>
          <button type="button" title="Cancel" onClick={() => set("")}>
            <X />
          </button>
        </form>
      ) : (
        <div className="panelbar">
          <select
            aria-label="Choose page"
            value={page?.id || "home"}
            onChange={(e) => visit(e.target.value)}
          >
            <option value="home">Project page</option>
            {pages.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name || "Untitled"}
              </option>
            ))}
          </select>
          <button title="New page" onClick={() => set("new")}>
            <Plus />
          </button>
          {page && (
            <>
              <button title="Rename page" onClick={() => set("rename")}>
                <Pencil />
              </button>
              <button title="Delete page" onClick={() => set("delete")}>
                <Trash2 />
              </button>
            </>
          )}
        </div>
      )}
      <Blocks
        studio
        key={page?.id || "home"}
        doc={page ? page.doc : p.homeBlocks || blank}
        onSave={(doc) => (page ? update({ doc }) : patch({ homeBlocks: doc }))}
      />
    </>
  );
}
