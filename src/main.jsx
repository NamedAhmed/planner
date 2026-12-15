import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./app.css";
import { load, newProject, storageKey } from "./model";
import Studio from "./Studio";

function App() {
  const [projects, set] = useState(() =>
    load(localStorage.getItem(storageKey)),
  );
  const [currentId, select] = useState(() => localStorage.plannerProject);
  const [msg, say] = useState("");
  const history = useRef(new Map()); // project id -> { past, future, key, at }
  const p =
    projects.find((a) => a.id === currentId && !a.archived) ||
    projects.find((a) => !a.archived) ||
    null;
  const current = useRef(p);
  current.current = p;

  function update(id, obj) {
    set((arr) => arr.map((a) => (a.id === id ? { ...a, ...obj } : a)));
  }
  /** Change the open project. Task and section edits can be undone with Cmd-Z;
   *  repeated edits with the same `key` (typing) collapse into one step. */
  function patch(obj, key) {
    const now = current.current;
    if (!now) return;
    if (obj.tasks || obj.sections) {
      const h = history.current.get(now.id) || { past: [], future: [] };
      const fresh = !key || h.key !== key || Date.now() - h.at > 1500;
      if (fresh) {
        h.past.push({ tasks: now.tasks, sections: now.sections });
        if (h.past.length > 50) h.past.shift();
      }
      h.future = [];
      h.key = key;
      h.at = Date.now();
      history.current.set(now.id, h);
    }
    update(now.id, obj);
  }
  function undo(redo = false) {
    const now = current.current;
    const h = now && history.current.get(now.id);
    if (!h) return;
    const [from, to] = redo ? [h.future, h.past] : [h.past, h.future];
    if (!from.length) return;
    to.push({ tasks: now.tasks, sections: now.sections });
    h.key = null;
    update(now.id, from.pop());
    say(redo ? "Redone" : "Undone");
  }
  function add(project) {
    set((arr) => [...arr, project]);
    select(project.id);
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(projects));
    } catch {
      say("Couldn’t save. Browser storage is full.");
    }
  }, [projects]);
  useEffect(() => {
    if (p) localStorage.plannerProject = p.id;
  }, [p?.id]);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => say(""), 3000);
    return () => clearTimeout(timer);
  }, [msg]);
  useEffect(() => {
    function sync(e) {
      if (e.key !== storageKey || !e.newValue) return;
      history.current.clear();
      set(load(e.newValue));
    }
    function keys(e) {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      if (
        e.target.closest?.(
          "input,textarea,select,[contenteditable=true],.sketchpad",
        )
      )
        return;
      e.preventDefault();
      undo(e.shiftKey);
    }
    window.addEventListener("storage", sync);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  return (
    <>
      <Studio
        {...{ p, projects, patch, say, select, add }}
        update={update}
        create={(opts) =>
          add(typeof opts === "string" ? newProject(opts) : newProject(opts.name, opts))
        }
        remove={(id) => {
          history.current.delete(id);
          set((arr) => arr.filter((a) => a.id !== id));
        }}
      />
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
