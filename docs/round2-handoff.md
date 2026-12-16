# Round 2 handoff

**Branch:** `round2`, not merged or pushed. `main` is still the bare base that's live on Vercel.

**Done:** pure black theme, new-project sheet (icon, accent, background, panels, features, people), six-tab settings, switchable panels (whiteboard, document replacing notes, files, links, team, dependencies, GitHub), one add flow, real subtasks with partial meters and fractional progress, bigger task details (description, steps, assignee, priority, links), grid sections that fill the width, no completion highlight. Live sync runs on Convex (team ahmed-zia, project planner, dev deployment avid-shepherd-229) with share links, a guest name sheet and presence.

**Checks:** `npm run build`, `npm test` (30), `tests/studio.mjs` and `tests/collab.mjs` all pass against `npx vite --port 3027`. Port 3017 belongs to T3 Code, so `npm run dev` fails there.

**Round 3 (merged on round2):** calmer create sheet and settings, email people, Google sign-in code (Convex Auth; dev env has placeholder AUTH_GOOGLE_ID/SECRET), home screen, rail that expands on hover, Share popover, panel tabs, whiteboard pages, drag between panels, diagram connections, Parts/Status toggle. All tests pass.

**To deploy (only when Ahmed says "deploy"):**
1. Run `npx convex deploy` to create the prod deployment.
2. Set Vercel env `VITE_CONVEX_URL` (prod) and `CONVEX_DEPLOY_KEY`, and set the build to `npx convex deploy --cmd "npm run build"`.
3. Merge round2 into main and push.
4. Rerun the tests with PLANNER_URL set to the live URL.

**Unverified:** large sketch images uploaded to Convex storage, and real iPhone touch.
