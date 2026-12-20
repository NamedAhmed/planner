import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./app.css";
import "./reveal.js";
import { DEFAULT_FEATURES, load, newProject, normalize, storageKey } from "./model";
import { ConvexProviderWithAuth, useConvexAuth, useQuery } from "convex/react";
import { supabase, useSupabaseAuth } from "./auth";
import { api } from "../convex/_generated/api";
import { convex, syncEnabled } from "./sync/client";
import { Home, NewProjectDialog, ThemeContext, WelcomeDraft } from "./Shell";
import { applyAppearance, change, loadAppearance, projectLook, saveAppearance } from "./appearance";
import { canon, receiveProject, stampChanges } from "./sync/merge";
import { clampStamps, pruneDeleted } from "./sync/stamps";
import { applyChange } from "./sync/changes";
import { useProjectSync } from "./sync/useProjectSync";
import { fetchProject, claimFor, getGuest, guestMember, makeClaim, parseJoinId, setGuestName } from "./sync/join";

const readShared = (sharedKey) => {
  try {
    return new Set(JSON.parse(localStorage[sharedKey] || "[]"));
  } catch {
    return new Set();
  }
};
const clearJoinUrl = () => history.replaceState(null, "", location.pathname);
import Studio from "./Studio";

function AppearanceScope({ user, project, save, children }) {
  const userId = user?.id;
  const [base, setBase] = useState(() => loadAppearance(userId));
  // Inside a project its look is the project's own, shared with everyone in it.
  const appearance = React.useMemo(() => project ? projectLook(project, base, userId) : base,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project?.id, project?.appearance, project?.theme, base, userId]);
  const [system, setSystem] = useState(() => matchMedia("(prefers-color-scheme: light)").matches);
  useLayoutEffect(() => {
    const query = matchMedia("(prefers-color-scheme: light)");
    const sync = () => setSystem(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useLayoutEffect(() => applyAppearance(appearance, system), [appearance, system]);
  const value = React.useMemo(() => {
    function update(patch) {
      const next = change(appearance, patch);
      if (project) save(project.id, { appearance: next, theme: next.theme });
      else {
        saveAppearance(userId, next);
        setBase(next);
      }
    }
    return { appearance, update, choice: appearance.theme, select: (theme) => update({ theme }) };
  }, [appearance, project?.id]);
  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

function App({ user, directory }) {
  const suffix = user ? ":" + user.id : "";
  const key = storageKey + suffix;
  const sharedKey = "planner-shared" + suffix;
  const currentKey = "plannerProject" + suffix;
  const inviteKey = "planner-invitations" + suffix;
  const [draft, setDraft] = useState("");
  const [home, showHome] = useState(() => !!user || localStorage[currentKey] === "home");
  const [stored, set] = useState(() =>
    load(localStorage.getItem(key)),
  );
  // Keep the offline cache, but don't reclassify a withdrawn invitation as an owned project.
  const invites = useRef(null);
  if (!invites.current) invites.current = readShared(inviteKey);
  const listed = new Set(directory?.map(item => item.id));
  const projects = directory
    ? stored.filter(a => !invites.current.has(a.id) || listed.has(a.id))
    : stored;
  useEffect(() => {
    if (!directory) return;
    for (const item of directory) {
      if (item.shared) invites.current.add(item.id);
      else invites.current.delete(item.id);
    }
    localStorage[inviteKey] = JSON.stringify([...invites.current]);
  }, [directory, inviteKey]);
  const [currentId, select] = useState(() => localStorage[currentKey]);
  const [toast, setToast] = useState(null);
  // say(text, { label, run }) shows a short message, optionally with one action such as Undo.
  const say = React.useCallback((text, action) =>
    setToast(text ? { text, action, at: Date.now() } : null), []);
  const history = useRef(new Map()); // project id -> { past, future, key, at }
  const selected =
    projects.find((a) => a.id === currentId && !a.archived) ||
    projects.find((a) => !a.archived) ||
    null;
  const p = React.useMemo(() => selected && Object.values(selected.features || {}).includes(false)
    ? { ...selected, features: DEFAULT_FEATURES } : selected, [selected]);
  const current = useRef(p);
  current.current = p;
  const [shared, setShared] = useState(() => readShared(sharedKey));
  const [join, setJoin] = useState(() => (syncEnabled ? parseJoinId() : null));
  // Keep the setup intent after the join handler removes the URL parameters.
  const [setupId, setSetupId] = useState(() =>
    new URLSearchParams(location.search).get("setup") === "1" ? join : null);
  const markShared = (id) =>
    setShared((s) => {
      const next = new Set(s).add(id);
      localStorage[sharedKey] = JSON.stringify([...next]);
      return next;
    });
  const [guestName, setGuestNameState] = useState(() => getGuest().name);
  // Who "you" are in a shared project: the account when signed in, otherwise this browser.
  const self = React.useMemo(() => user
    ? { id: user.id, name: user.name, email: user.email, ...(user.image ? { image: user.image } : {}) }
    : { ...guestMember(guestName), name: guestName.trim() }, [user, guestName]);
  function rename(name) {
    setGuestName(name);
    setGuestNameState(name.trim());
    const now = current.current;
    if (!user && now?.members.some(m => m.id === self.id))
      update(now.id, { members: now.members.map(m => m.id === self.id ? { ...m, name: name.trim() || "Guest" } : m) });
  }
  /** Add yourself to the people list so others can assign you tasks. */
  function joinAsMember(project) {
    if (!project || project.members.some(m => m.id === self.id || (self.email && m.email === self.email))) return;
    const color = self.color || guestMember().color;
    update(project.id, { members: [...project.members, { ...self, name: self.name || "Guest", color }] });
  }
  const sync = useProjectSync(
    p,
    (remote, serverTime) => set(arr => {
      const local = arr.find(a => a.id === remote.id);
      if (!local) return arr;
      // Avoid publishing a fast device's rejected future timestamps again.
      const current = local.updatedAt > serverTime + 10000 ? clampStamps(local, serverTime) : local;
      const merged = normalize(pruneDeleted(receiveProject(current, remote), serverTime));
      return canon(merged) === canon(local) ? arr : arr.map(a => a === local ? merged : a);
    }),
    { active: !!p && (!!user || shared.has(p.id)), self: { id: self.id, name: self.name } },
  );

  function update(id, obj) {
    if (syncEnabled && obj.members?.some(m => m.email) && !shared.has(id)) markShared(id);
    const base = projects.find(a => a.id === id);
    set(arr => arr.map(a => {
      if (a.id !== id) return a;
      const next = { ...a, ...obj };
      // React may batch this event with a subscription update.
      if (base && a !== base) {
        for (const k of ["tasks", "members", "sections", "boards", "pages", "bookmarks", "diagramAssets"]) {
          if (obj[k] && a[k] !== base[k]) next[k] = applyChange(a[k] || [], base[k] || [], obj[k], true);
        }
      }
      return stampChanges(a, next);
    }));
  }
  async function share() {
    if (!p) return;
    joinAsMember(p);
    const url = await sync.share();
    if (current.current?.id !== p.id) return null;
    if (!url) {
      say("Couldn’t share this project. Try again.");
      return null;
    }
    markShared(p.id);
    return url;
  }
  async function open(id, settings = false) {
    if (!projects.some(a => a.id === id)) {
      const row = await fetchProject(id);
      const doc = row && normalize(row.data);
      if (!doc) {
        say("Could not open this project");
        return false;
      }
      set(arr => arr.some(a => a.id === id) ? arr : [...arr, doc]);
      markShared(id);
    }
    select(id);
    showHome(settings);
    return true;
  }
  // Opening a share link: a project we already have just opens; otherwise ask for a name.
  useEffect(() => {
    if (!join || !projects.some((a) => a.id === join)) return;
    select(join);
    showHome(false);
    markShared(join);
    setJoin(null);
    clearJoinUrl();
  }, []);
  // Your own project (or one you were invited to) opens straight away, e.g. from the To-do app.
  const listedJoin = !!join && !!user && !!directory?.some(item => item.id === join);
  useEffect(() => {
    if (!listedJoin) return;
    const id = join;
    setJoin(null);
    clearJoinUrl();
    open(id);
  }, [listedJoin]);
  async function accept(name) {
    if (!user) {
      setGuestName(name);
      setGuestNameState(name.trim());
    }
    const row = await fetchProject(join);
    setJoin(null);
    clearJoinUrl();
    if (!row) return say("Couldn’t open that link");
    const doc = normalize(row.data);
    const member = user ? { ...guestMember(user.name), id: user.id, email: user.email } : guestMember(name);
    const next = doc.members.some(m => m.id === member.id || (user && m.email === user.email))
      ? doc
      : normalize(stampChanges(doc, { ...doc, members: [...doc.members, member] }));
    add(next, true);
    markShared(next.id);
  }
  // Show which project the link opens before asking for a name.
  const [joinPreview, setJoinPreview] = useState(null);
  useEffect(() => {
    if (!join) return;
    let live = true;
    fetchProject(join).then(row => {
      if (live) setJoinPreview(row ? { name: row.data.name || "Untitled", missing: false } : { missing: true });
    });
    return () => { live = false; };
  }, [join]);
  function decline() {
    setJoin(null);
    clearJoinUrl();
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
        const before = { tasks: now.tasks, sections: now.sections };
        h.past.push({ before, after: before });
        if (h.past.length > 50) h.past.shift();
      }
      const entry = h.past.at(-1);
      for (const field of ["tasks", "sections"]) {
        if (obj[field]) {
          const value = fresh ? obj[field] : applyChange(entry.after[field], now[field], obj[field], true);
          entry.after = { ...entry.after, [field]: value };
        }
      }
      h.future = [];
      h.key = key;
      h.at = Date.now();
      history.current.set(now.id, h);
      // Deleting is one click, so make it one click to take back.
      const gone = obj.tasks ? now.tasks.filter(t => !obj.tasks.some(x => x.id === t.id)) : [];
      const lost = obj.sections ? now.sections.filter(x => !obj.sections.includes(x)) : [];
      const clip = text => text.length > 40 ? text.slice(0, 39) + "…" : text;
      const undoIt = { label: "Undo", run: () => undo() };
      if (gone.length === 1) say("Deleted “" + clip(gone[0].title) + "”", undoIt);
      else if (gone.length > 1) say(gone.length + " tasks deleted", undoIt);
      else if (lost.length === 1 && obj.sections.length < now.sections.length) say("Removed part “" + clip(String(lost[0])) + "”", undoIt);
    }
    update(now.id, obj);
  }
  function undo(redo = false) {
    const now = current.current;
    const h = now && history.current.get(now.id);
    if (!h) return;
    const [from, to] = redo ? [h.future, h.past] : [h.past, h.future];
    if (!from.length) return;
    const entry = from.pop();
    to.push(entry);
    const [before, after] = redo ? [entry.before, entry.after] : [entry.after, entry.before];
    h.key = null;
    update(now.id, {
      tasks: applyChange(now.tasks, before.tasks, after.tasks),
      sections: applyChange(now.sections, before.sections, after.sections),
    });
    say(redo ? "Redone" : "Undone", { label: redo ? "Undo" : "Redo", run: () => undo(!redo) });
  }
  function add(project, joined = false) {
    if (!joined) makeClaim(project.id);
    setDraft("");
    set((arr) => [...arr, project]);
    select(project.id);
    showHome(false);
  }

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(stored));
    } catch {
      say("Couldn’t save. Browser storage is full.");
    }
  }, [stored]);
  useEffect(() => {
    if (home) localStorage[currentKey] = "home";
    else if (p) localStorage[currentKey] = p.id;
  }, [p?.id, home]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    function sync(e) {
      if (e.key !== key || !e.newValue) return;
      const incoming = load(e.newValue);
      const old = load(e.oldValue);
      set(arr => {
        const docs = new Map(arr.map(a => [a.id, a]));
        const present = new Set(incoming.map(a => a.id));
        for (const a of old) {
          if (!present.has(a.id) && canon(docs.get(a.id)) === canon(a)) docs.delete(a.id);
        }
        for (const remote of incoming) {
          const a = docs.get(remote.id);
          docs.set(remote.id, a ? normalize(receiveProject(a, remote)) : remote);
        }
        const next = [...docs.values()];
        return canon(next) === canon(arr) ? arr : next;
      });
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

  const joinDialog = join && !listedJoin && !(user && !directory) && projects.every(a => a.id !== join)
    ? { name: user?.name || getGuest().name, accept, decline, project: joinPreview, signedIn: !!user } : null;
  const props = {
    p, projects, patch, say, select, add, sync, share, update, open, directory: directory || [],
    user, self, rename,
    goHome: () => showHome(true),
    join: joinDialog,
    create(opts) {
      const project = typeof opts === "string" ? newProject(opts) : newProject(opts.name, opts);
      if (syncEnabled && project.members.some(m => m.email)) markShared(project.id);
      add(project);
    },
    remove(id) {
      history.current.delete(id);
      set(arr => arr.filter(a => a.id !== id));
    },
  };
  const scoped = !home && p ? p : null;
  const setup = !home && !joinDialog && p?.linked === "todo" && (!p.setupComplete || setupId === p.id);
  return (
    <AppearanceScope user={user} project={scoped} save={update}>
      <WelcomeDraft.Provider value={[draft, setDraft]}>
        {setup ? (
          <NewProjectDialog key={p.id} existing={p} user={user}
            close={() => { setSetupId(null); props.goHome(); }}
            create={({ name, icon, tint, theme, bg, members }) => {
              setSetupId(null);
              update(p.id, { name, icon, tint, theme, bg, members, setupComplete: true });
            }} />
        ) : home && !joinDialog ? <Home {...props} /> : (
          <>
            <Studio {...props} />
          </>
        )}
        {toast && (
          <div className="toast" role="status" key={toast.at}>
            <span>{toast.text}</span>
            {toast.action && (
              <button onClick={() => { setToast(null); toast.action.run(); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </WelcomeDraft.Provider>
    </AppearanceScope>
  );
}

// Before the first sign-in on this browser, projects live under the guest key.
// Copy them into the account's key (never delete the guest copy) and upload
// them, so they show up on every device once signed in.
function adoptGuestProjects(user) {
  const mine = storageKey + ":" + user.id;
  const doneKey = "planner-adopted:" + user.id;
  if (localStorage[doneKey]) return [];
  const guest = load(localStorage.getItem(storageKey));
  const own = load(localStorage.getItem(mine));
  const have = new Set(own.map((a) => a.id));
  const added = guest.filter((a) => !have.has(a.id));
  if (added.length) localStorage.setItem(mine, JSON.stringify([...own, ...added]));
  const guestCurrent = localStorage.plannerProject;
  if (guestCurrent && !localStorage["plannerProject:" + user.id]) localStorage["plannerProject:" + user.id] = guestCurrent;
  localStorage[doneKey] = new Date().toISOString();
  return [...own, ...added];
}

function Connected() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  const [ready, setReady] = useState(null);
  useLayoutEffect(() => {
    if (!user) return setReady(null);
    const projects = adoptGuestProjects(user);
    setReady(user.id);
    for (const project of projects) {
      const claim = claimFor(project.id);
      convex.mutation(api.projects.save, { id: project.id, doc: project, ...(claim ? { claim } : {}) }).catch(() => {});
    }
  }, [user?.id]);
  // The Google photo comes with the Supabase session, so read it there too.
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!isAuthenticated) return setPhoto(null);
    let live = true;
    supabase().then(sb => sb?.auth.getUser()).then(res => {
      const meta = res?.data?.user?.user_metadata || {};
      const url = meta.avatar_url || meta.picture;
      if (live && typeof url === "string" && url.startsWith("https://")) setPhoto(url);
    }).catch(() => {});
    return () => { live = false; };
  }, [isAuthenticated, user?.id]);
  const signedIn = user && ready === user.id ? (user.image || !photo ? user : { ...user, image: photo }) : null;
  const directory = useQuery(api.directory.mine, signedIn ? {} : "skip");
  return <App key={signedIn?.id || "local"} {...{ user: signedIn, directory }} />;
}

document.body.style.removeProperty("background");
createRoot(document.getElementById("root")).render(
  convex ? (
    <ConvexProviderWithAuth client={convex} useAuth={useSupabaseAuth}>
      <Connected />
    </ConvexProviderWithAuth>
  ) : <App />,
);
