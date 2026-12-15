# Sync (Supabase, no accounts)

## Setup
1. Create a Supabase project. Run `supabase/migrations/0001_projects.sql` in the SQL editor.
2. Add to `.env.local` (and Vercel env vars):
   `VITE_SUPABASE_URL=https://xxxx.supabase.co`
   `VITE_SUPABASE_ANON_KEY=<anon key>`
3. Without these, `syncEnabled` is false and everything stays local.

The unguessable project uuid in `?p=<id>` is the capability. Never add a "list projects" UI.

## API (`src/sync/`)
- `client.js`: `syncEnabled`, `supabase`.
- `merge.js`: `mergeProjects(a, b)`, `stampChanges(prev, next)`.
- `join.js`: `parseJoinId()`, `joinFromUrl()` (async, returns doc or null), `getGuest()`, `setGuestName(name)`.
- `useProjectSync.js`: `useProjectSync(project, onRemote, { active })` returns `{ status, peers, share, setViewing }`.
- Security: anon has no table access. Reads/writes go through RPCs `get_project(id)` and `put_project(id, data, rev)` (migration 0002); live updates use broadcast channel `p:<id>`.

## Wiring
1. Every local edit to a project must go through `stampChanges(prev, next)` before saving. It sets `updatedAt` on changed tasks/members, writes tombstones in `deleted`, and bumps the doc `updatedAt`. Without it, last-writer-wins has nothing to compare.
2. On app start: `const doc = await joinFromUrl()`. If it returns a doc, merge it into local projects (`normalize` it), select it, and pass `{ active: true }` to the hook. If the user has no guest name, prompt once and `setGuestName`.
3. In the open-project component: `const sync = useProjectSync(project, (merged) => replaceProject(merged), { active: isJoined })`. `onRemote` must set state without calling `stampChanges` (remote data already has stamps).
4. Share button: `navigator.clipboard.writeText(sync.share())`. Calling `share()` starts publishing that project.
5. Presence avatars: render `sync.peers` (`{id,name,color,taskId}`) as small colored initials in the header. On a task row/detail, show the avatar of peers whose `taskId === task.id`. Call `sync.setViewing(taskId)` when a task opens, `setViewing("")` when it closes.
6. `sync.status`: off | local | connecting | live | offline | error. Show a dot only for live/offline/error.

## Notes
- `normalize` must keep unknown fields (`deleted`, `sectionStamps`, `updatedAt`, member/task `updatedAt`). Today it spreads `...rest` for tasks but copies `p` whole, so it does.
- Doc-level fields (name, note, sketch, panels) follow the most recently edited doc as a whole; lists merge per item.
- Broadcast sends the whole doc. Supabase limits broadcast payload size (default 256 KB); big sketches fall back to the row update path, which is slower.
- Tombstones are never pruned.
