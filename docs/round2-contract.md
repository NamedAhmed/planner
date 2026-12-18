# Round 2 contract (shared by all workers)

Goal: Planner goes from bare base to production. One screen: plan on top, two panel slots below. Pure black theme, flat, no glows/gradients/outlines. No dates anywhere. No sample data.

## Project shape (src/model.js `normalize` must keep old data loading)
- `p.icon`: lucide icon name string (default "Folder").
- `p.tint`: accent hex (exists).
- `p.bg`: background hex for the project canvas (default "#000000").
- `p.panels`: `[leftId, rightId]` panel ids for the bottom slots (default `["sketch","doc"]`).
- `p.enabled`: array of panel ids available to switch to in this project.
- `p.features`: `{ steps: true, assignees: true, ring: true, typeAnywhere: true }` booleans.
- `p.members`: `[{ id, name, color }]` people on the project (assignable).
- Task: `{ id, title, tag, status (0|2), description, steps:[{id,title,done}], assignee (member id|""), priority (0..3), links:[{id,url,title}] }`.
- Task progress: a task with steps counts as steps done/total (fraction); without steps it is 0 or 1. Section and overall % use these fractions.

## Panels (owned by src/panels/)
- `src/panels/registry.js` exports `panels = { id: { name, icon (lucide component), blurb, Component } }` and `defaultPanels = ["sketch","doc"]`.
- Each Component gets `{ p, patch, say }`; `patch(obj)` merges into the project.
- Ids: sketch, doc, files, links, team, diagram, repo, board(optional). No calendar/roadmap (dates are banned).

## Styling
- Each worker puts new CSS in its own file (src/tasks.css, src/panels/panels.css, src/shell.css) imported from its own JSX. Use existing vars in app.css (--accent, --faint, etc.).

## Rules
- Commit to your worktree branch; never push. `npm run build` and `npm test` must pass.
- Don't redesign things outside your scope.

# Round 3 additions (overrides above where different)

Ahmed's verdict: "first time it feels usable", but cluttered and unclear. Every change must REDUCE what's visible: controls appear on hover/focus, icons with tooltips, one obvious action per area. No feature toggles: steps, people, ring, type-anywhere are always on (drop `p.features` from UI).

- Task `status`: 0 todo, 1 in progress, 2 done. Progress math unchanged (steps fractions; in progress counts as 0 unless steps).
- Members: `{ id, email, name, color }`, identified by email. Google sign-in (Convex Auth) will map email to account.
- Cross-panel drag bus (no shared module needed): a source dispatches `window` CustomEvents `planner:dragmove` and `planner:drop` with `detail: { payload, x, y }`, and `planner:dragend`. Payload `{ kind: "task"|"image"|"file"|"text"|"link", id?, title?, src?, name?, url? }`. Targets are elements with `data-drop="<panelId>"`; each panel listens and hit-tests its own rect. Panel switcher tabs also carry `data-drop` so dropping on a hidden panel's tab delivers to it. Native drags (OS files, images) use HTML5 DnD with mime `application/x-planner+json` carrying the same payload.

# Round 4 additions

Ahmed: "we're cooking". Now polish to world-class, still decluttered.
- Status colours everywhere (bars, ring, circles, diagram, whiteboard task cards): done = green `var(--done)`, in progress = blue `var(--doing)`, not started = empty track. Theme worker defines both vars in every theme.
- Task circle: click cycles empty → half (in progress) → full (done) → empty. No separate status menus.
- Members may carry `image` (Google profile photo URL). Avatar component: `src/Avatar.jsx` `<Avatar member size />` (photo, else initial on member colour); `<Avatars members max />` stacks. Plan worker owns it; others import it.
- Themes: personal UI theme on `document.documentElement.dataset.theme`, stored per user; project theme = `p.bg` plus optional `p.backdrop` (subtle pattern/image) applied to the project canvas only. All CSS must use theme vars, no hardcoded colours.
- Live task references: anywhere a task appears outside the plan (doc, whiteboard, diagram), render it from `p.tasks` by id so title/status/assignee stay in sync; clicking it opens the task in the plan (dispatch `window` CustomEvent `planner:opentask` {id}).

## Round 5 additions
- Status colours: never hard-code green/blue. Use `var(--done)` and `var(--doing)` only. Appearance owns their values (user-chosen presets, stored per user with the theme).
- Appearance settings live in `src/appearance.js` (new, owned by the appearance worker): one stored object `planner-appearance[:userId]` applied as `data-*` attributes and CSS vars on `<html>`. Other workers only read CSS vars.
- Task details: no description field, no link button. Assignee is one button that opens a people menu (members + presence avatars). Old `description`/`links` data stays in storage (never delete user data); it is just not shown, except links migrate into Files.
- Links panel is retired: existing link items show in Files (Files = files + links). Pasting a URL in Doc makes a link chip.
- Panels: user can add, remove and move panels. Layout is per project (`p.layout`), kept by `normalize`. Controls stay hidden until hover; no permanent chrome.
- Whiteboard: wheel zooms toward the pointer; trackpad pinch zooms; two-finger pan / space-drag / middle-drag pans.
- Diagram: free placement. Nodes keep `x,y` once moved; lanes are an optional auto-arrange, not a cage.
- GitHub: an issue can be added to a part as a task; the task keeps `issue: {repo, number, url, state}` and shows a small issue chip.
- Each worker writes its own CSS file or the section of CSS it owns; don't restyle other workers' areas.

## Round 6 additions
- Layout (`p.layout`) is three tab groups: `{ top: {tabs,on}, left: {tabs,on,w}, right: {tabs,on,w} }`. Top sits under the ring + project name and holds `["parts","status"]` by default. Parts and Status are ordinary panel ids (registry entries rendering `Plan` with `view`). Old `cols` layouts and `p.panels` slots migrate in `normalize`; nothing is dropped.
- Drag a tab (or the grip at the start of a tab row) to reorder it or move it to another group. "+" after the last tab adds a panel; right-click a tab to move or close it. The top group keeps one tab; one bottom group may empty (the other spans the row); Parts or Status always stays somewhere.
- Panel chrome never shows or hides on hover. Every card (top and bottom) uses `--card-fill`, `--card-line`, one radius; no per-panel tints.
- Task row details: steps are a 32px bar (count in the tooltip), priority is a coloured flag with no text, issue chip is icon + #number.

## Round 7: tasks as cards
- Every part (Parts) and status (Status) is a lane: `--lane` fill, 8px padding, header inside. Every task is a card (`--task-card`, `--card-r`, 6px gap). No hairlines between tasks. Light schemes get panel-coloured cards with a 1px shadow (`light-dark()`), dark schemes a 7% text tint. Tokens live at the top of the Round 7 block in `src/tasks.css`.
- Click anywhere on a card to open its details (steps, flag, people, delete); click elsewhere or press Escape to close. When open, clicking the title renames it; double-click renames directly. No chevron. Buttons inside a card (circle, flag, people, delete, issue link) only do their own job.
- Card layout: circle and title on top; one meta row below only when there is data (set priority flag, issue #, step bar, watchers, assignee avatars). No priority text, no part label in Status.
- Unset controls (flag, assign, delete) sit in a small tool pill at the card's top right, shown on hover, keyboard focus, or while Ctrl is held. Touch devices hide the pill; the open card has the same tools at 36px.
- Ctrl reveal is global: `src/reveal.js` sets `html.ctrl-held` after a 120ms hold; `src/reveal.css` lists every hover-only control in the app. Add new hover-only controls there.
- Motion uses `motion` (motion.dev) only, with one spring (`visualDuration 0.3, bounce 0.1`). Cards use `layout="position"` + `layoutId` inside a per-view `LayoutGroup`; new cards scale and fade in, deleted ones fade out (`AnimatePresence mode="popLayout"`); details animate height; the circle pops its check. The drag ghost lifts (scale 1.02 + shadow) and settles onto the card's new spot. `MotionConfig reducedMotion="user"`.

## Round 7 panels
- Every panel is always a tab in one group (`top`, `left`, `right`). No "+", no close, no panel switches in settings. `normalize` and `layoutOf` call `complete()` in `layoutModel.js`: a panel missing from a saved layout joins its home group (`HOME`: parts/status top, sketch/diagram left, doc/files/repo right), or the other bottom group if its home row was emptied on purpose. The shown tab and widths stay. Panel data never lived in the layout, so nothing is dropped.
- Pop-out: right-click a tab ("Open in window" / "Put back") or the pop-out button at the end of each tab row (desktop only). Chrome/Edge use Document Picture-in-Picture (`popout.js` copies stylesheets and `<html>` attributes and keeps them in step); elsewhere an in-app window (`PopOut.jsx`, drag the header, resize the corner, z-index 25: above the dock, below dialogs and menus). Both render the same React panel through a portal. Pop-outs are per session; closing one returns the panel to its group. The group shows its next tab meanwhile.
- Drag bus: `useDropBus.js` serves slots and pop-out windows. While a pointer is down in a PiP window, main-window targets ignore bus events (its coordinates belong to the PiP document).
- Ctrl reveal: `html.ctrl-held` (`ctrlHeld.js`, guarded by `window.__plannerCtrlHeld`). The pop-out button fades in on card hover or Ctrl in a reserved spot; it never shifts the tabs. On touch it is always visible.
- Dismissal: menus and inline prompts use `useDismiss` (outside press, Escape, resize, scroll, blur, hidden tab). Tab drags end on pointerup, pointercancel, Escape, blur or unmount, and always remove the ghost, caret and drop strip.
- Doc task chips are text for the mouse: a click places the caret. Ctrl/Cmd+click opens the task. Backspace or Delete at a chip removes the whole chip; undo restores it as a chip.
- Motion (`motion` package only): tabs slide on reorder and between groups (`layoutId`, measured only when tab order changes), the active pill slides, panel content fades in, menus and the in-app window scale in with a spring from their origin. Reduced motion turns layout and scale animation off.

## Round 8: Docs
- The Doc panel is a ProseMirror editor (Tiptap 3: `@tiptap/react`, `starter-kit`, `extension-list`, `extensions`). Files: `DocPanel.jsx` (pages bar, attachments, one `DocEditor` keyed by page id), `DocEditor.jsx` (editor, `/` menu, `[[` menu, selection bubble, paste, drops), `docSchema.js` (extensions: task chip, image, bullet-to-task, Ctrl+Enter tick), `docModel.js` (pure data + migration), `doc.css` (all doc styling).
- Storage: `page.doc` is ProseMirror JSON. Old `page.text` + `page.refs` are never rewritten or deleted; `pageDoc(page)` converts them on read (`textToDoc`), and the first edit adds `doc` beside them. `docToText` turns a doc back into the old format; `tests/doc.test.mjs` round-trips data written by the previous editor (`tests/fixtures/doc-v1.json`) to prove the migration loses nothing (italic `_x_` and `* ` bullets normalise to `*x*` and `- `).
- Sync: `pages` merge by id like tasks (`src/sync/merge.js` LISTS, per-page `updatedAt`, `page:<id>` tombstones). Two people editing different pages both keep their work; the same page is last-writer-wins. A remote change to the open page replaces the editor content without adding an undo step.
- Writing: one spacing system (`--doc-gap` between blocks, headings get more space above than below); no per-paragraph spacing controls. Markdown shortcuts (`#`, `-`, `1.`, `[ ]`, `>`, ``` ``` ```, `---`, `**`), `/` at the start of a block opens the block menu, a text selection shows the bubble (bold, italic, strike, code, link, H1, H2, bullets, checklist), Ctrl+K links. Keyboard-opened menus appear without animation; the bubble fades in (140ms).
- Task chips: `taskRef` inline atom `{ id, label, converted }`. Title and status render live from `p.tasks`; a deleted task shows its saved label struck through. `[[` or `@` searches tasks. Click opens the task (`planner:opentask`). Backspace/Delete removes the whole chip as its own undo step. Dropping a task from the plan inserts a chip at the pointer (drag bus or native drop). "Task" on a bullet turns it into a task and the bullet into its chip.
- Images: pasted, dropped or `/image` files are stored with the existing local file store (`prepareDrop`, `fileKey`) and referenced by `ref`; other devices show "is on another device". Non-image files still go to the page's attachments row.
- Pop-out: node views and menus use the editor's own document; Tiptap's injected stylesheet is off so PiP windows get the same CSS through `popout.js`.
