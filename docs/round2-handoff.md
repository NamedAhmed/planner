# Round 2 handoff

**Branch:** `round2`, not merged or pushed. `main` is still the bare base that's live on Vercel.

**Done:** pure black theme, new-project sheet (icon, accent, background, panels, features, people), six-tab settings, switchable panels (whiteboard, document replacing notes, files, links, team, dependencies, GitHub), one add flow, real subtasks with partial meters and fractional progress, bigger task details (description, steps, assignee, priority, links), grid sections that fill the width, no completion highlight. Live sync runs on Convex (team ahmed-zia, project planner, dev deployment avid-shepherd-229) with share links, a guest name sheet and presence.

**Checks:** `npm run build`, `npm test` (30), `tests/studio.mjs` and `tests/collab.mjs` all pass against `npx vite --port 3027`. Port 3017 belongs to T3 Code, so `npm run dev` fails there.

**Round 3 (merged on round2):** calmer create sheet and settings, email people, Google sign-in code (Convex Auth; dev env has placeholder AUTH_GOOGLE_ID/SECRET), home screen, rail that expands on hover, Share popover, panel tabs, whiteboard pages, drag between panels, diagram connections, Parts/Status toggle. All tests pass.

**Round 4 (merged on round2):** whiteboard (sticky notes, shapes, frames, attached arrows, templates, sticky notes to tasks), diagram as a flow of work in lanes by part, `[[` task references in docs, condensed task rows, three-state circles and bars, avatars, personal themes (Black, Liquid, Graphite, Paper, Midnight, System) and per-project backdrops. 34 unit tests plus the studio and collab tests pass. Codex 2 ran out of credits partway through, and a Sonnet worker finished it.

**To deploy (only when Ahmed says "deploy"):**
1. Run `npx convex deploy` to create the prod deployment.
2. Set Vercel env `VITE_CONVEX_URL` (prod) and `CONVEX_DEPLOY_KEY`, and set the build to `npx convex deploy --cmd "npm run build"`.
3. Merge round2 into main and push.
4. Rerun the tests with PLANNER_URL set to the live URL.

**Unverified:** large sketch images uploaded to Convex storage, and real iPhone touch.

## Round 5 (merged on round2)
Tasks: no description/link UI, assignee menu, calmer Status columns. Appearance panel (palette icon): T3 theme, Glass slider, status colour presets (no green/blue default), accent, density, corners, text size, font, reduce motion/transparency. Panels: add/remove/move columns on hover, Links folded into Files, no duplicate drag in Files. Whiteboard + Diagram: wheel zooms to pointer, diagram is a free canvas with Arrange. Doc: selection toolbar, slash menu, markdown keys, undo. GitHub: issues to parts with #chip.
Unverified: real trackpad/touch gestures, iPhone, real GitHub API, collab test (needs Convex URL on dev server).
