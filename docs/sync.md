# Sync (Convex, no accounts)

## Setup
1. `npx convex dev --once` pushes `convex/` to your dev deployment and writes `VITE_CONVEX_URL` to `.env.local`.
2. Set `VITE_CONVEX_URL` in Vercel env vars for the prod deployment (`npx convex deploy`).
3. Without the URL, `syncEnabled` is false and everything stays local.

The unguessable project uuid in `?p=<id>` is the capability. There is no "list projects" query.

## Pieces
- `convex/projects.ts`: `get(id)` (reactive), `save(id, doc)` merges server-side with `src/sync/merge.js`, so concurrent saves never clobber. `generateUploadUrl` for file storage.
- `convex/presence.ts`: heartbeat table (`heartbeat`, `leave`, `list`). Clients hide peers after 25s without a beat.
- `src/sync/client.js`: `syncEnabled`, `convex` (null when off).
- `src/sync/join.js`: `parseJoinId`, `fetchProject`, `getGuest`, `setGuestName`, `guestMember`.
- `src/sync/useProjectSync.js`: `useProjectSync(project, onRemote, { active })` returns `{ status, peers, share, setViewing }`. Saves are debounced 600ms; remote docs are applied with `mergeProjects`, so unsaved local edits win per item.
- `src/sync/merge.js`: `mergeProjects`, `stampChanges`. Every local edit must go through `stampChanges`.

## Notes
- Convex rows max 1 MiB. Above ~800KB the client uploads inline `data:` images to file storage and saves `cvx:<id>` refs; `get` swaps them for URLs.
- Tombstones are never pruned.
- Test: `npx vite --port 3027`, then `node tests/collab.mjs`.
