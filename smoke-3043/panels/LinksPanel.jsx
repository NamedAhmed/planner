import React, { useState } from "react";
import { ArrowUpRight, Link2, Plus, X } from "lucide-react";
import { uid } from "../model.js";
import { safeURL } from "./urls.js";
import { ResourceGrip } from "./FilesPanel.jsx";
import { startDrag } from "./drop.js";

export default function LinksPanel({ p, patch }) {
  const [adding, add] = useState(false);
  const rows = (p.bookmarks || []).filter((b) => safeURL(b.url));
  return (
    <div className="resources">
      <div className="pagebar">
        <div className="spacer" />
        <button title={adding ? "Cancel" : "Add link"} onClick={() => add(!adding)}>
          {adding ? <X /> : <Plus />}
        </button>
      </div>
      {adding && (
        <form
          className="inlineform"
          onSubmit={(e) => {
            e.preventDefault();
            const { title, address } = e.target.elements;
            const url = safeURL(address.value);
            if (!url) {
              address.setCustomValidity("Enter an https link.");
              address.reportValidity();
              return;
            }
            patch({
              bookmarks: [
                ...(p.bookmarks || []),
                { id: uid(), name: title.value.trim() || new URL(url).hostname, url },
              ],
            });
            add(false);
          }}
        >
          <input name="title" placeholder="Label" aria-label="Link label" autoFocus />
          <input
            name="address"
            type="url"
            required
            placeholder="https://"
            aria-label="Link address"
            onChange={(e) => e.target.setCustomValidity("")}
          />
          <button>Save</button>
        </form>
      )}
      <div className="rows">
        {rows.map((b) => (
          <div key={b.id} className="row">
            <ResourceGrip payload={{ kind: "link", url: b.url, title: b.name }} />
            <a draggable title="Drag onto a task or panel" href={safeURL(b.url)} target="_blank" rel="noreferrer"
              onDragStart={(e) => startDrag(e, { kind: "link", url: b.url, title: b.name })}>
              <Link2 />
              <span>
                {b.name}
                <small>{new URL(b.url).hostname}</small>
              </span>
              <ArrowUpRight />
            </a>
            <button
              title={"Remove " + b.name}
              onClick={() => patch({ bookmarks: p.bookmarks.filter((x) => x.id !== b.id) })}
            >
              <X />
            </button>
          </div>
        ))}
        {!rows.length && !adding && <p className="muted">No links yet.</p>}
      </div>
    </div>
  );
}
