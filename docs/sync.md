# Planner sync

Planner saves projects in browser storage. Without `VITE_CONVEX_URL`, edits stay on the device. With Convex configured, signed-in projects and shared guest projects sync while open.

## Access

A share link contains the project UUID in `?p=<id>`. Anyone with the link can read and edit the plan. Keep links private. Supabase signs users in through Google. The project requires email confirmation. Leave automatic email confirmation off because the directory and To-do integration rely on verified addresses.

A signed-in creator owns the project. Saving an existing guest project leaves it unowned. Only owners and signed-in members can add email invitations to an existing project. Guests can join by name. The directory lists owned and invited projects for the signed-in user.

## Edits and live drawing

The client batches pending changes every 65 ms and flushes on project changes and page hide. Convex subscriptions return the latest saved document. The server merges tasks, pages, boards and board items by ID. When two people change the same item, its latest timestamp wins. The server caps future timestamps at its own clock. Tabs, panel layout, selected pages and diagram focus stay local.

While peers are present, drawing sends a preview to `ink` at most once every 120 ms. Only viewers of that board subscribe. Releasing the pointer commits one stroke to the project. Cancelling clears the preview. Presence updates every eight seconds. Clients hide peers after 25 seconds without a heartbeat.

Saves remove deletion records older than 30 days and markers superseded by a newer restoration. Fresh records keep offline copies from restoring erased items. A copy offline longer than the retention window can bring old items back.

## Images and limits

Above 800,000 serialized characters the client moves large inline images to Convex storage. The upload action checks the project ID, declared image type and 4 MiB limit before storage. The saved document uses `cvx:` references. Reads resolve them to URLs. The save handler rejects documents over 900,000 serialized characters. Convex also applies its own byte limits.

## Local checks

Use an isolated Convex deployment with the current schema and functions. Point Vite at that deployment. Run `npm test`, then `node tests/collab.mjs` with Chrome installed. The browser test defaults to `http://localhost:3027`. Set `$env:PLANNER_URL` in PowerShell to test another preview. The test creates a shared project.
