import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Plus, RefreshCw } from "lucide-react";
import { sectionsOf } from "../model.js";
import { repoPath } from "./urls.js";
import { emit } from "./drop.js";
import { applyIssue, findIssueTask, syncIssueStates } from "./issues.js";

export default function RepoPanel({ p, patch, say }) {
  const repo = repoPath(p.repo || "");
  const [rows, set] = useState(null);
  const parts = sectionsOf(p);
  const [menu, setMenu] = useState(null); // issue number whose part picker is open
  const [busy, load] = useState(false);
  const [error, report] = useState("");
  const ctl = useRef();
  const latest = useRef();
  latest.current = { p, patch };
  const drag = useRef(null);
  useEffect(() => {
    set(null);
    report("");
    return () => ctl.current?.abort();
  }, [repo]);
  useEffect(() => {
    if (menu == null) return;
    const close = (e) => { if (!e.target.closest?.(".partmenu")) setMenu(null); };
    const esc = (e) => e.key === "Escape" && setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", esc); };
  }, [menu]);

  async function fetchIssues() {
    if (!repo || busy) return;
    const req = (ctl.current = new AbortController());
    load(true);
    report("");
    const timer = setTimeout(() => req.abort(), 15000);
    try {
      const res = await fetch(
        "https://api.github.com/repos/" + repo + "/issues?state=all&per_page=100",
        {
          signal: req.signal,
          headers: { Accept: "application/vnd.github+json" },
          credentials: "omit",
          referrerPolicy: "no-referrer",
        },
      );
      if (!res.ok)
        throw new Error(
          res.status === 404
            ? "No public repository at that address."
            : res.status === 403 || res.status === 429
              ? "GitHub's request limit was reached. Try later."
              : "GitHub couldn't load this repository.",
        );
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Unexpected response from GitHub.");
      const issues = data.filter((r) => !r.pull_request);
      set(issues.filter((r) => r.state !== "closed"));
      // Tasks already linked to an issue follow its state; closed issues show as done.
      const cur = latest.current;
      const sync = syncIssueStates(cur.p, repo, issues.map((r) => ({ number: r.number, state: r.state })));
      if (sync) cur.patch(sync);
    } catch (err) {
      report(
        req.signal.aborted
          ? "The request timed out."
          : err instanceof TypeError
            ? "Couldn't reach GitHub."
            : err.message,
      );
    } finally {
      clearTimeout(timer);
      load(false);
    }
  }
  const urlOf = (r) => "https://github.com/" + repo + "/issues/" + r.number;
  const issueOf = (r) => ({ repo, number: r.number, url: urlOf(r), state: r.state || "open" });
  const payloadOf = (r) => ({ kind: "issue", title: "#" + r.number + " " + r.title, body: r.body, issue: issueOf(r) });
  const imported = (r) => findIssueTask(p, issueOf(r));
  function add(r, part) {
    setMenu(null);
    applyIssue(p, patch, say, payloadOf(r), part);
  }

  // Dragging a row onto a plan part or task list goes through the shared drag bus.
  function down(e, r) {
    if (e.button !== 0 || drag.current || e.target.closest("button")) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, r, el: e.currentTarget };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.moved = true;
      d.el.setPointerCapture(e.pointerId);
      d.ghost = document.createElement("div");
      d.ghost.className = "resource-drag";
      d.ghost.textContent = "#" + d.r.number + " " + d.r.title;
      document.body.append(d.ghost);
    }
    d.ghost.style.transform = `translate(${e.clientX}px,${e.clientY - 40}px)`;
    emit("dragmove", e, payloadOf(d.r));
  }
  function up(e, cancel) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    d.ghost?.remove();
    if (d.moved) {
      if (!cancel) emit("drop", e, payloadOf(d.r));
      emit("dragend", e, payloadOf(d.r));
      d.suppress = true;
      d.el.dataset.dragged = "1";
      setTimeout(() => delete d.el.dataset.dragged, 0);
    }
  }

  if (!repo)
    return (
      <form
        className="inlineform stack"
        onSubmit={(e) => {
          e.preventDefault();
          const path = repoPath(e.target.elements.path.value);
          if (!path) return report("Use owner/repository.");
          patch({ repo: path });
        }}
      >
        <input name="path" placeholder="owner/repository" aria-label="GitHub repository" required />
        {error && <small role="alert">{error}</small>}
        <button>Connect</button>
      </form>
    );
  return (
    <div className="resources">
      <div className="pagebar">
        <button className="repo-name" title="Change repository" onClick={() => patch({ repo: "" })}>
          {repo}
        </button>
        <div className="spacer" />
        <button title="Load open issues" onClick={fetchIssues} disabled={busy}>
          <RefreshCw />
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      {!rows && !busy && !error && (
        <p className="muted">Load open issues, then add the ones you want.</p>
      )}
      <div className="rows issues">
        {(rows || []).map((r) => {
          const task = imported(r);
          return (
            <div key={r.number} className="row issuerow" data-issue={r.number}
              onPointerDown={(e) => down(e, r)} onPointerMove={move}
              onPointerUp={(e) => up(e)} onLostPointerCapture={(e) => up(e, true)}
              onClickCapture={(e) => { if (e.currentTarget.dataset.dragged) { e.preventDefault(); e.stopPropagation(); } }}>
              <a href={urlOf(r)} target="_blank" rel="noreferrer" draggable={false}>
                <span>
                  <small>#{r.number}</small>
                  {r.title}
                </span>
                <ArrowUpRight />
              </a>
              {task ? (
                <button title={"In " + (task.tag || "General") + ". Show task"} className="added"
                  onClick={() => window.dispatchEvent(new CustomEvent("planner:opentask", { detail: { id: task.id } }))}>
                  <Check />
                </button>
              ) : (
                <span className="addwrap">
                  <button title={"Add #" + r.number + " to a part"} aria-haspopup="menu" aria-expanded={menu === r.number}
                    onClick={() => parts.length > 1 ? setMenu(menu === r.number ? null : r.number) : add(r, parts[0])}>
                    <Plus />
                  </button>
                  {menu === r.number && (
                    <div className="partmenu" role="menu">
                      {parts.map((name) => (
                        <button key={name} role="menuitem" onClick={() => add(r, name)}>{name}</button>
                      ))}
                    </div>
                  )}
                </span>
              )}
            </div>
          );
        })}
        {rows && !rows.length && <p className="muted">No open issues.</p>}
      </div>
    </div>
  );
}
