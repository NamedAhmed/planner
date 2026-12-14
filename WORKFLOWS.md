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

Open `?layout=studio`. The plan fills the top of the workspace. The circle shows completion across the whole project, even during a search. Select the circle for unfinished work or choose a status below it. Each task counts once. Steps within a task and empty sections carry no extra weight.

The lower panels start with Whiteboard and Notes. Select a panel title to change that side. Open **Panels → Layouts** to save a pairing, divider positions, density and section arrangement for this project. Drag a divider, focus it and press an arrow key, or double-click to reset it. On phones the bottom bar switches between the plan and selected panels.

- Use **Board** to change task status or **Team** to reassign work. Drag a task from the plan onto a column or edit it directly.
- **Calendar** groups work by due date. Dropping a task on a date moves its whole date range. **Roadmap** sets the start date. Drag a bar to move it, drag its right edge to resize it or click a grid cell to schedule the task.
- In **Dependencies**, drop the prerequisite onto the task that needs it. Select a task to see its chain. Change or remove its prerequisite under **Schedule**.
- Highlight lines in **Notes** to copy them into a section as tasks. Markdown preview follows double-bracket links. **Documents** edits the pages also available in the Pages layout.
- **Files** keeps attachments in this browser. Open an image there to use it on the whiteboard. The whiteboard exports a PNG with its visible reference and annotations.
- **Links** collects resources. **GitHub** retrieves public issues on request. Importing creates a local task with a source link. It never updates GitHub.

Open Settings to rename a project, set a target date, edit the roster, change display preferences or export a Planner JSON file. Importing creates a separate copy. Exported project files include saved links. Share links omit connections and bookmarks. Both include task details, names, notes, documents and drawings. Neither includes local file bytes or reference images.

Press N for a task, / or Cmd/Ctrl+K to search, and Cmd/Ctrl+Enter to save a task edit. Enter submits a section checklist. Shift+Enter adds another line. Select handles bulk edits. Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z undo or redo up to 50 recent plan changes in the current session. Reloading or receiving an update from a different tab clears history. Sketch undo is separate.

Run `npm run test:studio`, `npm run test:productivity` and `npm run test:panels` for desktop and phone checks. The GitHub import test uses a fixture, so the test does not depend on a live repository.
