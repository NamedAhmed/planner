import React, { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  File,
  ImagePlus,
  Link2,
  Plus,
  Settings2,
  Trash2,
  X,
  UploadCloud,
  RefreshCw,
} from "lucide-react";
import { uid } from "./plan";
import { sectionsOf } from "./studioModel";
import { localFiles, reference } from "./localFiles";
import { safeURL, download, repoPath } from "./transfer";
import "./resources.css";

const imageType = /^image\/(jpeg|png|webp|gif|avif)$/;
function Preview({ file }) {
  const [url, point] = useState(""),
    [text, load] = useState("");
  const readable =
    file.type.startsWith("text/") ||
    /\.(js|json|md|csv|txt|tsx|jsx|py|css)$/i.test(file.name);
  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(file);
    point(url);
    if (readable)
      file
        .slice(0, 160000)
        .text()
        .then((s) => {
          if (active) load(s);
        });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  if (!url) return null;
  if (imageType.test(file.type)) return <img src={url} alt={file.name} />;
  if (file.type === "application/pdf")
    return <iframe title={file.name} src={url} />;
  if (file.type.startsWith("audio/")) return <audio controls src={url} />;
  if (file.type.startsWith("video/")) return <video controls src={url} />;
  if (readable)
    return (
      <pre>
        {text}
        {file.size > 160000 ? "\n… Preview truncated" : ""}
      </pre>
    );
  return <p>Download this file to open it in its own app.</p>;
}
function Thumbnail({ file }) {
  const [src, set] = useState("");
  useEffect(() => {
    if (!imageType.test(file.type)) return;
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img alt="" loading="lazy" src={src} /> : <File />;
}
function fileSize(n) {
  return n < 1024
    ? n + " B"
    : n < 1024 * 1024
      ? Math.ceil(n / 1024) + " KB"
      : (n / 1048576).toFixed(1) + " MB";
}
export function FilePanel({ p, say }) {
  const input = useRef();
  const [rows, set] = useState([]),
    [selected, select] = useState(""),
    [confirm, ask] = useState(""),
    [drag, hover] = useState(false),
    [q, type] = useState("");
  const current = rows.find((a) => a.id === selected);
  async function update(action, payload) {
    try {
      set(await localFiles(p.id, action, payload));
      select("");
      ask("");
      if (action === "add") type("");
    } catch {
      say("Couldn’t access file storage. Check browser space and permissions.");
    }
  }
  useEffect(() => {
    update("list");
  }, [p.id]);
  async function send() {
    try {
      await reference(p.id, current.file);
      window.dispatchEvent(
        new CustomEvent("planner-reference", { detail: p.id }),
      );
      say("Whiteboard reference updated.");
      ask("");
    } catch {
      say("Couldn’t save that reference.");
    }
  }
  const shown = rows.filter((a) =>
    a.file.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div
      className={"filebox " + (drag ? "dropover" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        hover(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) hover(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        if (e.dataTransfer.files.length)
          update("add", [...e.dataTransfer.files]);
      }}
    >
      {current ? (
        <>
          <div className="panelbar">
            <button
              title="Back to files"
              onClick={() => {
                select("");
                ask("");
              }}
            >
              <ArrowLeft />
            </button>
            <span className="filetitle">{current.file.name}</span>
            <div className="spacer" />
            {imageType.test(current.file.type) && (
              <button
                title="Use on whiteboard"
                onClick={() => ask("reference")}
              >
                <ImagePlus />
              </button>
            )}
            <button
              title="Download file"
              onClick={() => download(current.file.name, current.file)}
            >
              <Download />
            </button>
            <button title="Remove file" onClick={() => ask("delete")}>
              <Trash2 />
            </button>
          </div>
          {confirm && (
            <div className="switchline">
              <small>
                {confirm === "delete"
                  ? "Remove from this device?"
                  : "Replace the whiteboard image?"}
              </small>
              <button onClick={() => ask("")}>Cancel</button>
              <button
                onClick={
                  confirm === "delete"
                    ? () => update("remove", current.id)
                    : send
                }
              >
                {confirm === "delete" ? "Remove" : "Use image"}
              </button>
            </div>
          )}
          <div className="filepreview scrollpane">
            <Preview key={current.id} file={current.file} />
          </div>
        </>
      ) : (
        <>
          <input
            hidden
            type="file"
            multiple
            ref={input}
            aria-label="Add files"
            onChange={(e) => {
              if (e.target.files.length) update("add", [...e.target.files]);
              e.target.value = "";
            }}
          />
          {rows.length ? (
            <>
              <div className="panelbar">
                <input
                  type="search"
                  placeholder="Find a file"
                  aria-label="Find a file"
                  value={q}
                  onChange={(e) => type(e.target.value)}
                />
                <div className="spacer" />
                <button onClick={() => input.current.click()}>
                  <Plus />
                  Add files
                </button>
              </div>
              <div className="filelist scrollpane">
                {shown.map(({ id, file }) => (
                  <button key={id} onClick={() => select(id)}>
                    <Thumbnail file={file} />
                    <span>{file.name}</span>
                    <small>{fileSize(file.size)}</small>
                  </button>
                ))}
                {!shown.length && <p>No files match.</p>}
              </div>
            </>
          ) : (
            <button className="dropzone" onClick={() => input.current.click()}>
              <UploadCloud />
              Drop files here or browse
            </button>
          )}
          <small className="tracehint">
            Saved in this browser · excluded from shared copies
          </small>
        </>
      )}
    </div>
  );
}
export function LinkPanel({ p, patch, show }) {
  const [adding, add] = useState(false),
    [removing, ask] = useState("");
  const pinned = Object.entries(p.links || {})
    .filter(
      ([name, url]) => ["GitHub", "To-do list"].includes(name) && safeURL(url),
    )
    .map(([name, url]) => ({ name, url }));
  const bookmarks = p.bookmarks || [];
  const rows = [...pinned, ...bookmarks];
  return (
    <>
      <div className="panelbar">
        <button onClick={() => show("Connections")}>
          <Settings2 />
          Connections
        </button>
        <div className="spacer" />
        <button onClick={() => add(!adding)}>
          {adding ? <X /> : <Plus />}
          {adding ? "Cancel" : "Add link"}
        </button>
      </div>
      <div className="scrollpane resources">
        {adding && (
          <form
            className="bookmarkform"
            onSubmit={(e) => {
              e.preventDefault();
              const { title, address } = e.target.elements,
                url = safeURL(address.value);
              if (!url) {
                address.setCustomValidity("Enter a valid HTTPS link.");
                address.reportValidity();
                return;
              }
              patch({
                bookmarks: [
                  ...bookmarks,
                  {
                    id: uid(),
                    name: title.value.trim() || new URL(url).hostname,
                    url,
                  },
                ],
              });
              add(false);
            }}
          >
            <input
              placeholder="Label"
              aria-label="Link label"
              name="title"
              autoFocus
            />
            <input
              type="url"
              name="address"
              onChange={(e) => e.target.setCustomValidity("")}
              placeholder="https://…"
              aria-label="Link address"
              required
            />
            <button className="soft">Save</button>
          </form>
        )}
        {rows.map(
          ({ id, name, url }) =>
            safeURL(url) && (
              <div key={id || name} className="formline">
                <a
                  className="resourceurl"
                  href={safeURL(url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Link2 />
                  <span>
                    {name}
                    <small>{new URL(url).hostname}</small>
                  </span>
                  <ArrowUpRight />
                </a>
                {id &&
                  (removing === id ? (
                    <>
                      <button onClick={() => ask("")}>Cancel</button>
                      <button
                        onClick={() => {
                          patch({
                            bookmarks: bookmarks.filter((b) => b.id !== id),
                          });
                          ask("");
                        }}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <button title={"Remove " + name} onClick={() => ask(id)}>
                      <X />
                    </button>
                  ))}
              </div>
            ),
        )}
        {!adding && !rows.length && (
          <div className="resourceempty">
            <Link2 />
            <p>Keep research, designs and project links together.</p>
            <button onClick={() => add(true)}>Add your first link</button>
          </div>
        )}
      </div>
    </>
  );
}
export function RepoPanel({ p, patch, open, show }) {
  const repo = repoPath(p.links?.GitHub || "");
  const [rows, set] = useState(null),
    [page, number] = useState(1),
    [busy, load] = useState(false),
    [error, report] = useState(""),
    [q, type] = useState(""),
    [section, choose] = useState("");
  const controller = useRef();
  useEffect(() => {
    set(null);
    number(1);
    report("");
    load(false);
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
  }, [repo]);
  async function fetchPage(n) {
    if (!repo || busy) return;
    const req = new AbortController();
    controller.current = req;
    load(true);
    report("");
    const timeout = setTimeout(() => req.abort(), 15000);
    try {
      const res = await fetch(
        "https://api.github.com/repos/" +
          repo +
          "/issues?state=open&per_page=50&page=" +
          n,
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
            ? "Can’t find a public repository at that address."
            : res.status === 403 || res.status === 429
              ? "GitHub’s request limit was reached. Try later."
              : "GitHub couldn’t load this repository.",
        );
      const data = await res.json();
      if (!Array.isArray(data))
        throw new Error("Unexpected response from GitHub.");
      if (!req.signal.aborted) {
        set(data);
        number(n);
      }
    } catch (err) {
      if (controller.current === req)
        report(
          req.signal.aborted
            ? "The request timed out."
            : err instanceof TypeError
              ? "Couldn’t reach GitHub. Try again."
              : err.message,
        );
    } finally {
      clearTimeout(timeout);
      if (controller.current === req) load(false);
    }
  }
  const issues = (rows || []).filter(
    (r) => !r.pull_request && r.title.toLowerCase().includes(q.toLowerCase()),
  );
  if (!repo)
    return (
      <form
        className="resourceempty"
        onSubmit={(e) => {
          e.preventDefault();
          const path = repoPath(e.target.elements.path.value);
          if (!path) {
            report("Use owner/repository or a GitHub repository URL.");
            return;
          }
          patch({
            links: { ...p.links, GitHub: "https://github.com/" + path },
          });
        }}
      >
        <p>Import open issues from a public GitHub repository.</p>
        <input
          className="panelinput"
          name="path"
          placeholder="owner/repository"
          aria-label="GitHub repository"
          required
        />
        {error && <p role="alert">{error}</p>}
        <button className="soft">Save repository</button>
      </form>
    );
  return (
    <>
      <div className="panelbar">
        <button
          className="reponame"
          title="Change repository"
          onClick={() => show("Connections")}
        >
          {repo}
        </button>
        <div className="spacer" />
        {rows && (
          <select
            value={section}
            aria-label="Destination section"
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Issues</option>
            {sectionsOf(p)
              .filter((n) => n !== "Issues")
              .map((n) => (
                <option key={n}>{n}</option>
              ))}
          </select>
        )}
        <button
          title="Load issues from GitHub"
          onClick={() => fetchPage(1)}
          disabled={busy}
        >
          <RefreshCw />
          {busy ? "Loading…" : rows ? "Refresh" : "Load issues"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!rows && !busy && !error && (
        <p className="repohint">
          Load public issues to choose which ones to add. Your edits stay in
          Planner.
        </p>
      )}
      {rows && (
        <div className="scrollpane resources">
          <input
            type="search"
            className="panelinput"
            placeholder="Filter this page"
            value={q}
            onChange={(e) => type(e.target.value)}
          />
          {issues.map((r) => {
            const url = "https://github.com/" + repo + "/issues/" + r.number;
            const task = p.tasks.find(
              (t) => t.source?.toLowerCase() === url.toLowerCase(),
            );
            return (
              <div key={r.number} className="formline">
                <a
                  className="resourceurl"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    <small>#{r.number}</small>
                    {r.title}
                  </span>
                  <ArrowUpRight />
                </a>
                <button
                  title={
                    task ? "Open imported task" : "Import issue " + r.number
                  }
                  onClick={() =>
                    task
                      ? open(task)
                      : open(null, {
                          title: r.title,
                          description: (r.body || "").slice(0, 12000),
                          tag: section || "Issues",
                          source: url,
                        })
                  }
                >
                  {task ? <Check /> : <Plus />}
                </button>
              </div>
            );
          })}
          {!issues.length && <p>No matching issues on this page.</p>}
          <div className="switchline">
            {page > 1 && (
              <button disabled={busy} onClick={() => fetchPage(page - 1)}>
                Previous page
              </button>
            )}
            {rows.length === 50 && (
              <button disabled={busy} onClick={() => fetchPage(page + 1)}>
                Next page
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
