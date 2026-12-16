import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Plus, RefreshCw } from "lucide-react";
import { sectionsOf, uid } from "../model.js";
import { repoPath } from "./urls.js";

export default function RepoPanel({ p, patch, say }) {
  const repo = repoPath(p.repo || "");
  const [rows, set] = useState(null);
  const parts = sectionsOf(p);
  const [chosen, choose] = useState("");
  const part = parts.includes(chosen) ? chosen : parts[0] || "Issues";
  const [busy, load] = useState(false);
  const [error, report] = useState("");
  const ctl = useRef();
  useEffect(() => {
    set(null);
    report("");
    return () => ctl.current?.abort();
  }, [repo]);

  async function fetchIssues() {
    if (!repo || busy) return;
    const req = (ctl.current = new AbortController());
    load(true);
    report("");
    const timer = setTimeout(() => req.abort(), 15000);
    try {
      const res = await fetch(
        "https://api.github.com/repos/" + repo + "/issues?state=open&per_page=50",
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
      set(data.filter((r) => !r.pull_request));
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
  const imported = (r) => p.tasks.some((t) => t.source?.toLowerCase() === urlOf(r).toLowerCase());
  function importIssue(r) {
    patch({
      tasks: [
        ...p.tasks,
        {
          id: uid(),
          title: r.title,
          tag: part,
          status: 0,
          description: (r.body || "").slice(0, 12000),
          steps: [],
          source: urlOf(r),
          links: [{ id: uid(), title: repo + " #" + r.number, url: urlOf(r) }],
        },
      ],
      sections: parts.length ? parts : [part],
    });
    say("Imported #" + r.number + " into " + part);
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
        {!!rows?.length && parts.length > 1 && (
          <select aria-label="Import into part" title="Import into part" value={part} onChange={(e) => choose(e.target.value)}>
            {parts.map((name) => <option key={name}>{name}</option>)}
          </select>
        )}
        <button title="Load open issues" onClick={fetchIssues} disabled={busy}>
          <RefreshCw />
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      {!rows && !busy && !error && (
        <p className="muted">Load open issues, then add the ones you want.</p>
      )}
      <div className="rows">
        {(rows || []).map((r) => (
          <div key={r.number} className="row">
            <a href={urlOf(r)} target="_blank" rel="noreferrer">
              <span>
                <small>#{r.number}</small>
                {r.title}
              </span>
              <ArrowUpRight />
            </a>
            {imported(r) ? (
              <button disabled title="Already imported">
                <Check />
              </button>
            ) : (
              <button title={"Import #" + r.number} onClick={() => importIssue(r)}>
                <Plus />
              </button>
            )}
          </div>
        ))}
        {rows && !rows.length && <p className="muted">No open issues.</p>}
      </div>
    </div>
  );
}
