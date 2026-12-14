import React, { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Check,
  Copy,
  Download,
  Layers,
  Link2,
  PanelsTopLeft,
  Pin,
  Plus,
  Settings2,
  Upload,
  UserPlus,
  ClipboardList,
  Search,
  X,
  Pencil,
  FilePlus2,
} from "lucide-react";
import { newProject, pretty } from "./plan";
import { progress, sectionOf, sectionsOf } from "./studioModel";
import { Picker } from "./Workspaces";
import { Dialog, projectIcon, colors, defaultSlots } from "./StudioShell";
import { exportProject, importProject, projectLink } from "./transfer";
import TaskEditor from "./TaskEditor";
import "./options.css";

function Projects({ projects, allProjects, setProjects, p, go, show, close }) {
  const [q, filter] = useState(""),
    [archived, view] = useState(false);
  const archive = allProjects.filter((a) => a.archived);
  const rows = (archived ? archive : projects).filter((a) =>
    a.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  function update(a, fields) {
    setProjects((arr) =>
      arr.map((item) => (a.id === item.id ? { ...item, ...fields } : item)),
    );
  }
  return (
    <Dialog
      label="Projects"
      heading={archived ? "Archived" : "Projects"}
      close={close}
    >
      {(projects.length > 4 || q) && (
        <input
          data-focus
          type="search"
          aria-label="Find a project"
          placeholder="Find a project…"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
      )}
      <div className="optionslist">
        {rows.map((a, i) => {
          const Icon = projectIcon(a.name);
          return (
            <div className="projectentry" key={a.id}>
              <button
                onClick={() => {
                  if (archived) update(a, { archived: false });
                  go(a.id);
                }}
                aria-current={a.id === p.id}
              >
                <Icon style={{ color: a.tint || colors[i % colors.length] }} />
                <span>{a.name}</span>
                <small>{progress(a.tasks).percent}%</small>
              </button>
              {archived ? (
                <button
                  title={"Restore " + a.name}
                  onClick={() => {
                    update(a, { archived: false });
                    if (archive.length === 1) view(false);
                  }}
                >
                  <ArchiveRestore />
                </button>
              ) : (
                <button
                  title={(a.pinned ? "Unpin " : "Pin ") + a.name}
                  aria-pressed={!!a.pinned}
                  onClick={() => update(a, { pinned: !a.pinned })}
                >
                  <Pin />
                </button>
              )}
            </div>
          );
        })}
        {!rows.length && <p>No matching projects.</p>}
      </div>
      <div className="switchline">
        {archive.length > 0 || archived ? (
          <button
            onClick={() => {
              filter("");
              view(!archived);
            }}
          >
            {archived ? <Layers /> : <Archive />}
            {archived ? "Active" : "Archived"}
          </button>
        ) : (
          <button onClick={() => show("Workspace")}>
            <Settings2 />
            Settings
          </button>
        )}
        <button className="primary" onClick={() => show("New project")}>
          <Plus />
          New project
        </button>
      </div>
    </Dialog>
  );
}
function People({ p, patch, say }) {
  const [rename, start] = useState(""),
    [remove, ask] = useState("");
  function change(before, after) {
    if (
      after &&
      p.people.some(
        (n) => n !== before && n.toLowerCase() === after.toLowerCase(),
      )
    )
      return say("That name is already here.");
    const people = before
      ? p.people.map((n) => (n === before ? after : n)).filter(Boolean)
      : [...p.people, after];
    const fields = { people };
    if (before && p.tasks.some((t) => t.who === before))
      fields.tasks = p.tasks.map((t) =>
        t.who === before ? { ...t, who: after } : t,
      );
    patch(fields);
    start("");
    ask("");
  }
  return (
    <div className="prefgroup">
      <form
        className="formline"
        onSubmit={(e) => {
          e.preventDefault();
          const name = e.target.elements.person.value.trim();
          if (name) {
            change("", name);
            e.target.reset();
          }
        }}
      >
        <input
          placeholder="Add a name"
          name="person"
          aria-label="Name"
          required
        />
        <button title="Add person">
          <UserPlus />
        </button>
      </form>
      {p.people.map((n) =>
        rename === n ? (
          <form
            key={n}
            className="formline"
            onSubmit={(e) => {
              e.preventDefault();
              const next = e.target.elements.newname.value.trim();
              if (next) change(n, next);
            }}
          >
            <input
              aria-label="Rename person"
              name="newname"
              defaultValue={n}
              autoFocus
              required
            />
            <button title="Confirm name">
              <Check />
            </button>
            <button
              type="button"
              title="Cancel rename"
              onClick={() => start("")}
            >
              <X />
            </button>
          </form>
        ) : (
          <div key={n} className="formline peopleline">
            {remove === n ? (
              <>
                <span>Unassign {n}’s tasks?</span>
                <div className="spacer" />
                <button onClick={() => ask("")}>Cancel</button>
                <button className="danger" onClick={() => change(n, "")}>
                  Remove
                </button>
              </>
            ) : (
              <>
                <span>{n}</span>
                <div className="spacer" />
                <small>
                  {p.tasks.filter((t) => t.who === n && t.status !== 2).length}{" "}
                  open
                </small>
                <button title={"Rename " + n} onClick={() => start(n)}>
                  <Pencil />
                </button>
                <button title={"Remove " + n} onClick={() => ask(n)}>
                  <X />
                </button>
              </>
            )}
          </div>
        ),
      )}
      <p>
        These names are for assigning work. Adding someone won’t send an
        invitation.
      </p>
    </div>
  );
}
function ProjectSettings(props) {
  const {
    p,
    patch,
    close,
    projects,
    prefs,
    update,
    show,
    go,
    addProject,
    accent,
    mode,
    switchLayout,
    tab,
  } = props;
  const [group, choose] = useState(
      props.modal === "People" ? "People" : "Project",
    ),
    [archive, confirm] = useState(false);
  const [name, type] = useState(p.name),
    [deadline, due] = useState(p.deadline || "");
  const next = projects.find((a) => a.id !== p.id && !a.archived);
  function copy(template) {
    const a = template
      ? {
          ...newProject(p.name + " template"),
          sections: sectionsOf(p),
          tint: p.tint,
          people: [...p.people],
        }
      : {
          ...structuredClone(p),
          id: uid(),
          name: p.name + " copy",
          pinned: false,
          archived: false,
        };
    try {
      localStorage.setItem(
        "studio-" + a.id,
        JSON.stringify({ ...prefs, folded: [], hide: false }),
      );
    } catch {}
    addProject(a);
  }
  return (
    <Dialog label="Settings" close={close} className="preferences">
      <div className="segments">
        {["Project", "People", "Display", "Data"].map((g) => (
          <button key={g} aria-pressed={group === g} onClick={() => choose(g)}>
            {g}
          </button>
        ))}
      </div>
      {group === "Project" && (
        <form
          className="stackform"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            patch({ name: name.trim(), deadline });
            close();
          }}
        >
          <label>
            Project name
            <input
              name="name"
              value={name}
              required
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <label>
            Target date
            <input
              type="date"
              name="deadline"
              value={deadline}
              onChange={(e) => due(e.target.value)}
            />
          </label>
          <div className="switchline">
            <button type="button" onClick={() => show("Connections")}>
              <Link2 />
              Connections
            </button>
            <button className="primary">Save</button>
          </div>
        </form>
      )}
      {group === "People" && <People {...props} />}
      {group === "Display" && (
        <>
          <div className="switchline">
            <span>Accent</span>
            <div className="swatches">
              {[accent, ...colors.slice(1)].map((c, i) => (
                <button
                  key={i}
                  style={{ background: c }}
                  title={"Use " + c}
                  onClick={() => patch({ tint: c })}
                >
                  {(p.tint || accent) === c && <Check />}
                </button>
              ))}
              <input
                type="color"
                aria-label="Custom accent"
                value={p.tint || accent}
                onChange={(e) => patch({ tint: e.target.value })}
              />
            </div>
          </div>
          <label className="prefline">
            Glass opacity
            <input
              aria-label="Glass opacity"
              type="range"
              min="35"
              max="95"
              step="5"
              value={prefs.shade ?? 50}
              onChange={(e) => update({ shade: +e.target.value })}
            />
          </label>
          <div className="prefslist">
            {[
              ["compact", "Compact tasks", false],
              ["list", "Stack sections vertically", false],
              ["owners", "Show owners", true],
              ["dates", "Show dates", true],
              ["rail", "Project bar", true],
              ["monday", "Start weeks on Monday", true],
            ].map(([key, label, fallback]) => (
              <label className="prefline" key={key}>
                {label}
                <input
                  type="checkbox"
                  checked={prefs[key] ?? fallback}
                  onChange={(e) => update({ [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <div className="switchline">
            <Picker {...{ mode, switchLayout }} />
            <button
              onClick={() => {
                update({
                  slots: defaultSlots,
                  split: 50,
                  top: 52,
                  folded: [],
                  compact: false,
                  list: false,
                  rail: true,
                  expanded: false,
                  owners: true,
                  dates: true,
                  shade: 50,
                  hide: false,
                  monday: true,
                });
                patch({ tint: accent });
                tab("plan");
                close();
              }}
            >
              Reset display
            </button>
          </div>
        </>
      )}
      {group === "Data" && (
        <>
          <div className="optionslist">
            <button onClick={() => exportProject(p)}>
              <Download />
              Export project file
            </button>
            <button onClick={() => show("Import project")}>
              <Upload />
              Import a project
            </button>
            <button onClick={() => copy(false)}>
              <Copy />
              Duplicate project
            </button>
            <button onClick={() => copy(true)}>
              <FilePlus2 />
              Reuse sections and people
            </button>
          </div>
          <p>
            Copies and exports include notes, tasks, pages, drawings and links.
            Uploaded files and reference images stay in their original project
            on this device.
          </p>
          {archive ? (
            <div className="switchline">
              Archive project?
              <button onClick={() => confirm(false)}>Cancel</button>
              <button
                onClick={() => {
                  patch({ archived: true });
                  go(next.id);
                }}
              >
                Archive
              </button>
            </div>
          ) : (
            <button
              className="archivebutton"
              disabled={!next}
              onClick={() => confirm(true)}
            >
              <Archive />
              {next ? "Archive project" : "Keep one active project"}
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
function SearchTasks({ p, open, query, q, close }) {
  const [text, type] = useState(q);
  const list = p.tasks.filter((t) =>
    [t.title, t.description, t.who, t.tag, t.priority]
      .join(" ")
      .toLowerCase()
      .includes(text.trim().toLowerCase()),
  );
  return (
    <Dialog label="Find a task" close={close}>
      <form
        className="formline"
        onSubmit={(e) => {
          e.preventDefault();
          query(text.trim());
          close();
        }}
      >
        <input
          type="search"
          data-focus
          aria-label="Search tasks"
          placeholder="Task, person or section"
          value={text}
          onChange={(e) => type(e.target.value)}
        />
        <button title="Filter tasks">
          <ArrowRight />
        </button>
      </form>
      <div className="optionslist resultlist">
        {list.slice(0, 40).map((t) => (
          <button key={t.id} onClick={() => open(t)}>
            <i className={"statusdot s" + t.status} />
            <span>
              {t.title}
              <small>
                {[sectionOf(t), t.who, t.end && pretty(t.end)]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
          </button>
        ))}
        {!list.length && <p>No matching tasks.</p>}
      </div>
    </Dialog>
  );
}
export default function StudioDialogs(props) {
  const { p, modal, show, patch, create, open, mode, say, addProject, pick } =
    props;
  const close = () => show("");
  const [error, report] = useState("");

  const common = { ...props, close, addProject };
  if (modal === "Projects") return <Projects {...common} />;
  if (modal === "Workspace" || modal === "People")
    return <ProjectSettings {...common} />;
  if (modal === "Search") return <SearchTasks {...common} />;
  if (modal.endsWith("task")) return <TaskEditor {...common} />;
  return (
    <Dialog label={modal} close={close}>
      {modal === "New project" && (
        <form
          className="stackform"
          onSubmit={(e) => {
            e.preventDefault();
            const name = e.target.elements.name.value.trim();
            if (name) addProject(newProject(name));
          }}
        >
          <input
            data-focus
            aria-label="Project name"
            name="name"
            placeholder="Project name"
            required
          />
          <div className="switchline">
            <button type="button" onClick={() => show("Import project")}>
              <Upload />
              Import
            </button>
            <button className="primary">Create project</button>
          </div>
        </form>
      )}
      {modal === "Import project" && (
        <>
          <p>Open a Planner JSON file as a separate project.</p>
          <input
            type="file"
            accept=".json"
            aria-label="Project file"
            onChange={async (e) => {
              const f = e.target.files[0];
              if (!f) return;
              try {
                if (f.size > 5000000)
                  throw new Error(
                    "This file is too large for browser storage.",
                  );
                const a = importProject(JSON.parse(await f.text()));
                addProject(a);
              } catch {
                report(
                  "Couldn’t read that file. Choose a valid Planner project under 5 MB.",
                );
              }
            }}
          />
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {modal === "Tools" && (
        <div className="optionslist">
          <button onClick={() => open(null)}>
            <Plus />
            New task<kbd>N</kbd>
          </button>
          <button onClick={() => show("Search")}>
            <Search />
            Search tasks<kbd>/</kbd>
          </button>
          <button onClick={() => show("Paste tasks")}>
            <ClipboardList />
            Paste tasks
          </button>
          <button
            onClick={() => {
              close();
              pick(0);
            }}
          >
            <PanelsTopLeft />
            Choose panels
          </button>
          <button onClick={() => show("Workspace")}>
            <Settings2 />
            Project settings
          </button>
        </div>
      )}
      {modal === "Paste tasks" && (
        <form
          className="stackform"
          onSubmit={(e) => {
            e.preventDefault();
            create(e.target.elements.batch.value);
          }}
        >
          <textarea
            data-focus
            name="batch"
            rows="7"
            required
            placeholder={"One task per line\nTry @name or #section"}
          />
          <button className="primary">Add tasks</button>
        </form>
      )}
      {modal === "Connections" && (
        <form
          className="stackform"
          onSubmit={(e) => {
            e.preventDefault();
            patch({ links: Object.fromEntries(new FormData(e.target)) });
            close();
          }}
        >
          {["GitHub", "To-do list"].map((n) => (
            <label key={n}>
              {n}
              <input
                type="url"
                name={n}
                pattern="https://.+"
                defaultValue={p.links?.[n] || ""}
                placeholder="https://…"
              />
            </label>
          ))}
          <button className="primary">Save</button>
        </form>
      )}
      {modal === "Share" && (
        <>
          <p>
            Anyone with the link gets an independent copy. It includes names,
            tasks, notes, pages and sketches. Files, reference images and saved
            connections stay here.
          </p>
          <button
            className="primary"
            onClick={async () => {
              const url = projectLink(p, mode);
              try {
                await navigator.clipboard.writeText(url);
                say("Project link copied");
                close();
              } catch {
                report(url);
              }
            }}
          >
            <Link2 />
            Copy project link
          </button>
          {error && (
            <textarea
              aria-label="Project link"
              readOnly
              value={error}
              onFocus={(e) => e.target.select()}
            />
          )}
        </>
      )}
    </Dialog>
  );
}
