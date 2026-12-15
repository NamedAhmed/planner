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
