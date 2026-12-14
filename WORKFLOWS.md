# Choosing how to start a plan

Use the same project and the same real decision in each layout. The question is how much work you need to do before the plan tells you what to do next.

| Starting point | First action | Where detail belongs | What to watch for |
| --- | --- | --- | --- |
| Outline | Write the brief, select a few lines and make tasks | Keep the reasoning on the page. Group tasks by person, section or status. | Does typing feel faster than making separate cards? |
| Map | Place ideas, then link a prerequisite to its successor | Keep connections visible and open an item for dates, notes and ownership. | Can someone explain what blocks a task without clicking through the entire plan? |
| Timeline | Set a deadline, then schedule the work leading up to it | Put dates on the grid and unscheduled work beside it. Show workload by day. | Can you spot a double booking and move work without rewriting anything? |

A list, status board and grouped table all start by categorizing work. Outline covers those grouping decisions without needing separate cards. A spatial canvas and a flowchart both start with relationships, so Map supports free placement and automatic arrangement. An agenda and a calendar both require dates, so Timeline keeps undated work available without inventing deadlines.

## Try the same experiment three ways

Plan a Friday playtest. A friend needs to write dialogue before recording it. The tester is unavailable Thursday. Add a late idea for an alternate ending. Change the recording date, then decide what to cut. Note the first point where you need to leave the layout, and whether another person could understand the result from a snapshot.

## Verification

Run npm test for date, parsing, placement and cycle checks. Run npm run dev:start on the development Mac, then npm run test:ui with Chrome installed. Set PLANNER_URL to exercise another deployment. The tests use disposable browser contexts. Run node tests/look.mjs to capture all three layouts at two widths in the temporary directory.

A project is saved in this browser. Open tabs at the same origin receive changes, but simultaneous edits are last-write-wins. A shared link contains a copy, including names, notes and sketches. Keep sensitive data out of shared links. Each task currently has one direct prerequisite. Schedule conflicts are advisory and moving a bar does not automatically move dependent work.

The Dawn Ridge background comes from the to-do list's wallpaper collection, originally [Pexels photo 1809644](https://www.pexels.com/photo/silhouette-of-mountains-during-dawn-1809644/).

## Studio

Open `?layout=studio` to see the checklist beside the whiteboard and notes. Click the layers icon to reveal project names. The panel controls remember your choices separately for each project on this device. Drag the dividers to resize, use arrow keys while a divider has focus, or double-click to reset it.

Task sections use the same labels as Board and Outline. The total is the number of completed tasks divided by all tasks, including tasks outside the current search. Empty sections have zero progress and add no weight. The App, Game and School presets create empty sections in a fresh project.

Sketch strokes and notes are included in snapshots. Reference images are local to this browser. The sample station diagram can be hidden with the eye button. Snapshot links omit connections.

Open Next up to see unfinished work by date and dependency. Use Select to complete, move, assign, reschedule or delete multiple tasks. Studio keeps up to 50 task and section changes per project for undo and redo during this session. A reload or a project update from another tab clears that history.

Paste a checklist into a section to create one task per line. Shift+Enter adds another line before submitting. To keep meeting notes intact, highlight lines in Notes and choose a destination section from the menu below the note.

Run `npm run test:studio` and `npm run test:productivity` with Chrome for Studio desktop and mobile checks.
