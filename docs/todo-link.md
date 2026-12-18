# To-do app link

A project in the To-do app can live in Planner. To-do shows live progress and an Open in Planner link beside the title. Add and edit tasks in Planner.

## How it works

- Making a project in the To-do app (signed in) asks: Just a list (default, Enter) or Planner project.
- A Planner project is a to-do task with `kind: 'project'` and `planner: <Planner project id>`. The To-do app calls `link:create` with its own id, so retries are safe.
- The To-do app talks to Planner's Convex with the same Supabase access token (both apps use one Supabase project). Code: `src/planner.js` in the To-do repo.
- `convex/link.ts`: `create`, `tasks` (live, compact), `setStatus`, `addTask`. Only the owner or an invited email gets in. Anonymous calls are refused. Writes go through `mergeProjects`, the same merge as `projects.save`, so open Planner tabs keep their edits. Pure logic lives in `src/sync/link.js` and is tested in `tests/link.test.mjs`.
- `?p=<id>` opens your own or shared project straight away. To-do adds `&setup=1` to show the setup dialog on every visit from the list. Start planning saves the choices on the same project. Opening it directly in Planner skips setup once configured.
- Move to Planner copies an existing to-do project's steps. It only links after Planner has the copy. Steps in the To-do app are never deleted; Unlink from Planner shows them again.

## Env vars (To-do app)

- `VITE_CONVEX_URL`: Planner's Convex URL. Production: `https://enchanted-goose-774.convex.cloud`.
- `VITE_PLANNER_URL`: where Planner is served. Production: `https://planner.ahmedzia.ca`. Dev: `http://localhost:3027`.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`: already needed for sign-in.

Without `VITE_CONVEX_URL` the choice is hidden and the app works as before.

## Deploy order

1. Planner: `npx convex deploy` (adds `link:*` to production), then deploy the Planner site.
2. To-do app: set the two env vars in Vercel, then deploy.

To-do first is harmless: Planner projects show "Couldn’t load from Planner" until step 1 is live.
