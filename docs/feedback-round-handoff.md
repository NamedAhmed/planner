# Feedback round handoff

**Branch:** `feedback-round`. The work in progress was committed mid-edit and may not pass yet. `main` (fec99ca) is live at https://planner-ochre-three.vercel.app, and pushing `main` deploys it.

**Ahmed's complaints, all to fix**
1. Bare start, with nothing there already. Use a new storage key so old projects don't load; don't delete the old ones. No starter section chips and no example placeholders.
2. Remove the mountain background. Use a flat, plain, bare-bones look.
3. Bring back the earlier left side rail and the menus from commit 4db867b (`StudioShell.jsx`, `StudioDialogs.jsx`): the icon rail with project switching and settings at the bottom, the header "…" Tools menu, the Projects dialog and tabbed Settings. Leave out the layout switcher, panel chooser, Connections, Share and dates. Work in progress is in `src/Shell.jsx`.
4. Remove dates everywhere: target date, due dates and the Monday setting.
5. The ring shows only the percentage, not "8/9".
6. Task dragging is awful. Rebuild it with pointer events: touch long-press, a placeholder, moves across sections, no jumping.

**Scope:** fix these surface issues; don't take on the deeper problems. He's upset about wasted quota and said "be smarter". Don't add collaboration this round unless he asks.

**Keep:** the one-screen layout (plan on top, whiteboard and notes below), inline task details, type-anywhere quick add, notes lines → tasks.

**Checks:** `npm run build`, `npm test`, `node tests/studio.mjs` (needs `npm run dev` on port 3017 and Chrome). Screenshot at 1280px and 390px before calling it done.

**Design references:** the Inspicado MCP and skill are connected. Use them briefly for the rail, menus and drag patterns.
