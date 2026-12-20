// Sheets.jsx = the two big settings sheets: the open project's (gear by the
// title) and yours (avatar at the bottom of the rail). Both rise from the
// bottom to 80% of the screen, with tabs, like the To-do List's settings.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useDragControls, useReducedMotion } from "motion/react";
import {
  Archive, ClipboardList, Copy, Download, FilePlus2, Keyboard, LogOut, Palette,
  SlidersHorizontal, Trash2, Upload, UserRound, Users, Volume2, X,
} from "lucide-react";
import { syncEnabled } from "./sync/client";
import { authEnabled, GoogleButton, signOut } from "./auth";
import { newProject, progress, sectionsOf, uid } from "./model";
import { exportProject, importProject } from "./transfer";
import { IconPicker, People, Swatches, colors } from "./editors";
import { AppearancePanel } from "./AppearancePanel";
import { Avatar } from "./Avatar";
import { Look, ThemePicker, ThemeContext, SHORTCUTS } from "./Shell";
import { change, loadAppearance, projectLook } from "./appearance";
import { play, setSoundSettings, soundSettings } from "./sound";

const spring = { type: "spring", stiffness: 420, damping: 38, mass: 0.9 };

/** A big sheet with tabs. Escape, the X, a click on the dim page or a drag down closes it. */
export function BigSheet({ label, tabs, tab, setTab, close, children }) {
  const box = useRef(null);
  const drag = useDragControls();
  const still = useReducedMotion();
  const [leaving, leave] = useState(false);
  const onClose = useRef(close);
  onClose.current = close;
  const dismiss = () => {
    if (leaving) return;
    play("close");
    leave(true);
  };
  useEffect(() => {
    play("open");
    const el = box.current;
    const before = document.activeElement;
    const focusable = () => [...el.querySelectorAll("input,button,textarea,select,a[href]")]
      .filter(n => !n.disabled && n.getClientRects().length);
    (el.querySelector("[data-focus]") || el).focus({ preventScroll: true });
    function trap(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = focusable();
      const i = nodes.indexOf(document.activeElement);
      if (i < 0 || (!e.shiftKey && i === nodes.length - 1) || (e.shiftKey && i === 0)) {
        e.preventDefault();
        nodes[e.shiftKey ? nodes.length - 1 : 0]?.focus();
      }
    }
    el.addEventListener("keydown", trap);
    return () => {
      el.removeEventListener("keydown", trap);
      before?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const motionOff = still ? { duration: 0 } : spring;
  return createPortal(
    <motion.div className="bigveil" initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: still ? 0 : 0.2 }}
      onMouseDown={e => e.currentTarget === e.target && dismiss()}>
      <motion.section role="dialog" aria-modal="true" aria-label={label} className="bigsheet" ref={box} tabIndex={-1}
        initial={{ y: "100%" }} animate={{ y: leaving ? "105%" : 0 }} transition={motionOff}
        onAnimationComplete={() => leaving && onClose.current()}
        drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 700) dismiss(); }}>
        <div className="bighandle" onPointerDown={e => drag.start(e)} aria-hidden="true"><span /></div>
        <header className="bighead">
          <h2>{label}</h2>
          <div className="bigtabs" role="tablist" aria-label={label + " sections"}>
            {tabs.map(([id, Icon]) => (
              <button key={id} role="tab" aria-selected={tab === id} data-tab={id} tabIndex={tab === id ? 0 : -1}
                onClick={() => { if (tab !== id) { play("tab"); setTab(id); } }}
                onKeyDown={e => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  const i = tabs.findIndex(t => t[0] === id);
                  const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length][0];
                  setTab(next);
                  e.currentTarget.parentElement.querySelector(`[data-tab="${next}"]`)?.focus();
                }}>
                {tab === id && <motion.i className="bigtabpill" layoutId={"pill-" + label} transition={motionOff} />}
                <Icon aria-hidden="true" /><span>{id}</span>
              </button>
            ))}
          </div>
          <button className="bigclose" title="Close" aria-label="Close" onClick={dismiss}><X /></button>
        </header>
        <div className="bigbody">
          <motion.div key={tab} className="bigcontent" initial={still ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
            {children}
          </motion.div>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

/** One settings line: what it is on the left, the control on the right. */
export function Row({ label, hint, children, wide, danger }) {
  return (
    <div className={"srow" + (wide ? " wide" : "") + (danger ? " danger" : "")}>
      <div className="srowtext">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="srowcontrol">{children}</div>
    </div>
  );
}

function Group({ title, children }) {
  return (
    <section className="sgroup">
      {title && <h3>{title}</h3>}
      <div className="sgrouprows">{children}</div>
    </section>
  );
}

function copyOf(p, template) {
  return template
    ? { ...newProject(p.name + " template", p), sections: sectionsOf(p) }
    : { ...structuredClone(p), id: uid(), name: p.name + " copy" };
}

function General({ p, set }) {
  const [name, type] = useState(p.name);
  const stats = progress(p.tasks);
  const parts = sectionsOf(p);
  return (
    <>
      <Group>
        <Row label="Name">
          <input className="field" aria-label="Project name" value={name} maxLength={80} data-focus
            onChange={e => { type(e.target.value); if (e.target.value.trim()) set({ name: e.target.value.trim() }); }}
            onBlur={() => type(p.name)} />
        </Row>
        <Row label="Icon"><IconPicker value={p.icon} onChange={icon => { play("tap"); set({ icon }); }} /></Row>
        <Row label="Accent" hint="Tints the rail, rings and highlights">
          <Swatches label="Accent" list={colors} value={p.tint || colors[0]} onChange={tint => set({ tint })} />
        </Row>
      </Group>
      <Group title="Overview">
        <Row label="Progress" hint={stats.done + " of " + stats.total + (stats.total === 1 ? " task" : " tasks") + " done"}>
          <span className="statnum">{stats.percent}%</span>
        </Row>
        <Row label={parts.length + (parts.length === 1 ? " part" : " parts")} hint={parts.join(", ") || "Add parts from the plan"} />
      </Group>
    </>
  );
}

/** The project's theme. Everyone in the project sees the same one. */
function ProjectTheme({ p, update, user }) {
  const look = projectLook(p, loadAppearance(user?.id), user?.id);
  const save = patch => {
    const next = change(look, patch);
    update(p.id, { appearance: next, theme: next.theme });
  };
  const value = { appearance: look, update: save, choice: look.theme, select: theme => { play("tap"); save({ theme }); } };
  return (
    <Group title="Theme">
      <ThemeContext.Provider value={value}>
        <AppearancePanel picker={<ThemePicker />} />
      </ThemeContext.Provider>
    </Group>
  );
}

const projectTabs = [["General", SlidersHorizontal], ["People", Users], ["Look", Palette], ["Data", Archive]];

export function ProjectSettings({ p, update, add, remove, say, close, user, sync, paste, resetLayout, tab: initial }) {
  const [tab, setTab] = useState(projectTabs.some(t => t[0] === initial) ? initial : "General");
  const [confirm, ask] = useState("");
  const [batch, type] = useState("");
  const [importError, fail] = useState("");
  const set = obj => update(p.id, obj);
  const online = sync && !["off", "local"].includes(sync.status);
  const count = sectionsOf(p).length;
  return (
    <BigSheet label="Project settings" tabs={projectTabs} tab={tab} setTab={setTab} close={close}>
      {tab === "General" && <General p={p} set={set} />}
      {tab === "People" && (
        <Group title={(p.members?.length || 0) + ((p.members?.length || 0) === 1 ? " person" : " people")}>
          <People p={p} patch={set} canInvite={!syncEnabled || !!user} />
        </Group>
      )}
      {tab === "Look" && (
        <>
          <ProjectTheme p={p} update={update} user={user} />
          <Group><Look p={p} patch={set} /></Group>
          <Group>
            <Row label="Reset look and layout" hint="Default colours, no backdrop, panels back where they started">
              <button className="pill" onClick={() => {
                set({ tint: colors[0], bg: "#000000", backdrop: null });
                resetLayout?.();
                play("toggle");
                say("Look and layout reset");
              }}>Reset</button>
            </Row>
          </Group>
        </>
      )}
      {tab === "Data" && (
        <>
          {paste && (
            <Group title="Paste tasks">
              <form className="pastebox" onSubmit={e => {
                e.preventDefault();
                if (!batch.trim()) return;
                paste(batch);
                type("");
                play("create");
              }}>
                <textarea className="field" rows="4" value={batch} onChange={e => type(e.target.value)}
                  aria-label="Tasks, one per line" placeholder={"One task per line\nResearch: find three sources"} />
                <button className="pill primary" disabled={!batch.trim()}><ClipboardList />Add tasks</button>
              </form>
            </Group>
          )}
          <Group title="Copies and files">
            <Row label="Duplicate" hint="Everything, including tasks and notes">
              <button className="pill" onClick={() => { add(copyOf(p, false)); play("create"); say("Duplicated"); close(); }}><Copy />Duplicate</button>
            </Row>
            <Row label="New project from these parts" hint={count + (count === 1 ? " part" : " parts") + ", no tasks"}>
              <button className="pill" onClick={() => { add(copyOf(p, true)); play("create"); say("New project with the same parts"); close(); }}><FilePlus2 />Create</button>
            </Row>
            <Row label="Export" hint="A .json file you can import anywhere">
              <button className="pill" onClick={() => exportProject(p)}><Download />Export</button>
            </Row>
            <Row label="Import a project" hint={importError || "Opens as a new project"}>
              <label className="pill">
                <Upload />Choose file
                <input type="file" hidden accept=".json,application/json" onChange={async e => {
                  const f = e.target.files[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (f.size > 5000000) throw new Error("too large");
                    add(importProject(JSON.parse(await f.text())));
                    play("create");
                    say("Project imported");
                    close();
                  } catch {
                    fail("Couldn’t read that file. Choose a Planner .json under 5 MB.");
                  }
                }} />
              </label>
            </Row>
          </Group>
          <Group title="Archive or delete">
            {confirm ? (
              <Row danger label={confirm === "delete"
                ? online ? "Remove from this device? Others keep it." : "Delete “" + p.name + "” for good?"
                : "Archive “" + p.name + "”?"}>
                <button className="pill" onClick={() => ask("")}>Cancel</button>
                <button className="pill dangerpill" autoFocus onClick={() => {
                  if (confirm === "delete") remove(p.id);
                  else update(p.id, { archived: true });
                  play(confirm === "delete" ? "remove" : "toggle");
                  say(confirm === "delete" ? (online ? "Removed from this device" : "Project deleted") : "Archived");
                  close();
                }}>{confirm === "delete" ? (online ? "Remove" : "Delete") : "Archive"}</button>
              </Row>
            ) : (
              <>
                <Row label="Archive" hint="Hidden from the rail. Restore it from Home.">
                  <button className="pill" onClick={() => ask("archive")}><Archive />Archive</button>
                </Row>
                <Row danger label={online ? "Remove from this device" : "Delete project"}
                  hint={online ? "Others in the project keep it" : "Can’t be undone"}>
                  <button className="pill dangerpill" onClick={() => ask("delete")}><Trash2 />{online ? "Remove" : "Delete"}</button>
                </Row>
              </>
            )}
          </Group>
        </>
      )}
    </BigSheet>
  );
}

const youTabs = [["Account", UserRound], ["Sound", Volume2], ["Shortcuts", Keyboard]];

export function YouSettings({ user, self, rename, close, tab: initial }) {
  const [tab, setTab] = useState(youTabs.some(t => t[0] === initial) ? initial : "Account");
  const [sound, setSound] = useState(soundSettings);
  const auth = syncEnabled && authEnabled;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  return (
    <BigSheet label="Your settings" tabs={youTabs} tab={tab} setTab={setTab} close={close}>
      {tab === "Account" && (
        user ? (
          <Group>
            <div className="youcard">
              <Avatar member={self} size={48} />
              <div><b>{user.name}</b><small>{user.email}</small></div>
            </div>
            <Row label="Sync" hint="Your projects follow you to every device you sign in on"><span className="ok">On</span></Row>
            <Row label="Sign out" hint="Projects stay in your account">
              <button className="pill" onClick={() => { play("close"); signOut(); close(); }}><LogOut />Sign out</button>
            </Row>
          </Group>
        ) : (
          <>
            {auth && (
              <Group title="Sign in">
                <div className="signinbox">
                  <p>Keep projects on every device and invite people by email. What you made as a guest comes with you.</p>
                  <GoogleButton width={280} />
                  {local && <small>Google only accepts sign-ins from addresses listed on its client. Add this one there to test here.</small>}
                </div>
              </Group>
            )}
            <Group title="As a guest">
              <Row label="Your name" hint="What others see in shared projects">
                <input className="field" placeholder="Your name" maxLength={40} defaultValue={self?.name || ""} data-focus
                  onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  onBlur={e => { if (e.target.value.trim() !== (self?.name || "")) rename(e.target.value); }} />
              </Row>
            </Group>
          </>
        )
      )}
      {tab === "Sound" && (
        <Group>
          <Row label="Interface sounds" hint="Soft clicks when you open, switch and create">
            <button role="switch" aria-checked={sound.on} className="toggle" aria-label="Interface sounds"
              onClick={() => { const next = setSoundSettings({ on: !sound.on }); setSound(next); if (next.on) play("toggle"); }}>
              <motion.i layout transition={spring} />
            </button>
          </Row>
          <Row label="Volume">
            <input type="range" min="0" max="1" step="0.05" value={sound.volume} disabled={!sound.on} aria-label="Volume"
              style={{ "--v": sound.volume }}
              onChange={e => setSound(setSoundSettings({ volume: Number(e.target.value) }))}
              onPointerUp={() => play("pop")} />
          </Row>
        </Group>
      )}
      {tab === "Shortcuts" && (
        <Group>
          {SHORTCUTS.map(([keys, what]) => (
            <Row key={keys} label={what}><kbd>{keys}</kbd></Row>
          ))}
        </Group>
      )}
    </BigSheet>
  );
}
