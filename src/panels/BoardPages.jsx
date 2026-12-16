import React, { useMemo, useState } from "react";
import { ArrowUpRight, CheckCheck, Circle, CopyPlus, Diamond, Eraser, Frame, Group, Hand,
  ImagePlus, LayoutTemplate, ListChecks, Minus, MousePointer2, Pencil, PenLine, Plus,
  Shapes, BringToFront, SendToBack, Square, StickyNote, Trash2, Type, Ungroup, X } from "lucide-react";
import { MEMBER_COLORS, sectionsOf } from "../model.js";
import { blankBoard, boardsOf, changeBoard, layout, template, templates } from "./boardModel.js";
import BoardItems from "./BoardItems.jsx";

export default function BoardPages({ p, patch, board }) {
  const [editing, edit] = useState(false);
  const [removing, ask] = useState(false);
  const boards = boardsOf(p);
  function add() {
    const next = blankBoard("Page " + (boards.length + 1));
    patch({ boards: [...boards, next], activeBoard: next.id });
  }
  function remove() {
    const next = boards.filter((b) => b.id !== board.id);
    if (!next.length) next.push(blankBoard("Page 1"));
    patch({ boards: next, activeBoard: next[0].id });
  }
  return (
    <div className="pagebar boardpages">
      {boards.map((b) => b.id === board.id && editing ?
        <input key={b.id} aria-label="Whiteboard page title" autoFocus defaultValue={b.name}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== b.name) patch(changeBoard(p, { name }));
            edit(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.target.value = b.name;
            if (e.key === "Escape" || e.key === "Enter") e.target.blur();
          }} /> :
        <button key={b.id} title={b.name} className={b.id === board.id ? "on" : ""}
          ref={(el) => { if (el && b.id === board.id && el.offsetParent) {
            const bar = el.parentElement;
            if (el.offsetLeft < bar.scrollLeft || el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth)
              bar.scrollLeft = el.offsetLeft;
          } }}
          onClick={() => patch({ activeBoard: b.id })} onDoubleClick={() => edit(true)}>{b.name}</button>
      )}
      <button title="New whiteboard page" onClick={add}><Plus /></button>
      <div className="spacer" />
      {removing ? <>
        <small>Delete page?</small>
        <button onClick={() => ask(false)}>Cancel</button>
        <button onClick={remove}>Delete</button>
      </> : <>
        <button className="quiet" title="Rename whiteboard page" onClick={() => edit(true)}><Pencil /></button>
        <button className="quiet" title="Delete whiteboard page" onClick={() => ask(true)}><Trash2 /></button>
      </>}
    </div>
  );
}

export function Button({ title, icon: Icon, children, shortcut, ...props }) {
  return <button type="button" title={title} aria-label={title} aria-keyshortcuts={shortcut} {...props}>
    {Icon && <Icon aria-hidden="true" />}{children}
  </button>;
}

const shapes = [
  ["box", Square, "Rectangle", "R"], ["ellipse", Circle, "Ellipse", "O"],
  ["diamond", Diamond, "Diamond"], ["frame", Frame, "Frame", "F"], ["line", Minus, "Straight line", "L"],
];
const tools = [
  ["select", MousePointer2, "Select and resize", "V"], ["pan", Hand, "Pan", "H"],
  ["sticky", StickyNote, "Sticky note", "N"], ["text", Type, "Text label", "T"],
  ["shapes", Shapes, "Shapes"], ["arrow", ArrowUpRight, "Arrow", "A"],
  ["pen", PenLine, "Draw", "P"], ["erase", Eraser, "Erase object", "E"],
];

function TemplateMenu({ p, insert }) {
  const options = useMemo(() => templates.map(name => {
    const items = template(name);
    const { x, y, width, height } = layout(items).area;
    return { name, items, box: [x - 8, y - 35, width + 16, height + 45].join(" ") };
  }), []);
  return <div className="wb-pop wb-templates">
    {options.map(({ name, items, box }) => <button key={name} onClick={() => insert(items)}>
      <svg viewBox={box} aria-hidden="true"><BoardItems board={{ items }} p={p} /></svg>{name}
    </button>)}
  </div>;
}

export function Dock({ p, tool, choose, menu, toggle, selected, clear, edit, erase, group, layer,
  duplicate, convert, insert, upload, color, paint, addTask, editable }) {
  const single = selected.length === 1 && selected[0];
  const grouped = selected.some(a => a.group);
  const sticky = selected.filter(a => a.kind === "sticky" && a.text?.trim());
  const swatch = <Button title="Colour" aria-expanded={menu === "color"} onClick={() => toggle("color")}>
    <i style={{ background: single?.color || color }} />
  </Button>;
  const shape = shapes.find(([id]) => id === tool);
  function toolButton([id, Icon, title, shortcut]) {
    const open = id === "shapes";
    return <Button key={id} title={title} icon={open && shape ? shape[1] : Icon} shortcut={shortcut}
      aria-pressed={open ? !!shape || menu === id : tool === id}
      onClick={() => open ? toggle(id) : choose(id)}>
      {shapes.some(([key]) => key === id) && <>{title}<kbd>{shortcut}</kbd></>}
    </Button>;
  }
  return <>
    {menu === "templates" && <TemplateMenu p={p} insert={insert} />}
    {menu === "shapes" && <div className="wb-pop wb-list">{shapes.map(toolButton)}</div>}
    {menu === "parts" && <div className="wb-pop wb-list">
      <small>Create in</small>
      {[...new Set([...sectionsOf(p), "General"])].map(s =>
        <button key={s} onClick={() => convert(s)}><CheckCheck />{s}</button>)}
    </div>}
    {menu === "tasks" && <div className="wb-pop wb-list">
      {p.tasks.length ? p.tasks.map(t => <button key={t.id} onClick={() => addTask(t)}>
        <ListChecks />{t.title}</button>) : <small>Add a task in the plan first</small>}
    </div>}
    {menu === "color" && <div className="wb-pop wb-colors">
      {["currentColor", "var(--accent)", ...MEMBER_COLORS].map((c, i) =>
        <Button key={c} title={["Ink", "Accent", "Blue", "Peach", "Mint", "Lilac", "Pink"][i]}
          onClick={() => paint(c)}><i style={{ background: c }} /></Button>)}
      <label title="Custom colour"><Plus /><input type="color" aria-label="Ink colour"
        defaultValue={color.startsWith("#") ? color : MEMBER_COLORS[0]} onBlur={e => {
          if (e.target.dataset.changed) paint(e.target.value);
        }} onChange={e => { e.target.dataset.changed = "yes"; }} /></label>
    </div>}
    <div className="wb-dock" role="toolbar" aria-label={selected.length ? "Selection" : "Drawing tools"}>
      {selected.length ? <>
        <Button title="Deselect" icon={X} onClick={clear} />
        {single && editable(single) && <Button title="Edit text" icon={Pencil} onClick={() => edit(single)} />}
        {selected.some(a => a.color) && swatch}
        {!!sticky.length && <Button title="Make tasks" icon={ListChecks} className="wb-action"
          onClick={() => toggle("parts")}>Make tasks</Button>}
        {(grouped || selected.length > 1) && <Button title={grouped ? "Ungroup" : "Group"}
          icon={grouped ? Ungroup : Group} onClick={() => group(!grouped)} />}
        <Button title="Duplicate" icon={CopyPlus} onClick={duplicate} />
        <Button title="Bring to front" icon={BringToFront} onClick={() => layer(true)} />
        <Button title="Send to back" icon={SendToBack} onClick={() => layer(false)} />
        <Button title="Delete selection" icon={Trash2} onClick={erase} />
      </> : <>
        {tools.map(toolButton)}
        {["pen", "line", "arrow", "box", "ellipse", "diamond", "sticky", "text", "frame"].includes(tool) && swatch}
        <Button title="Upload reference" icon={ImagePlus} onClick={upload} />
        <Button title="Insert task" icon={ListChecks} onClick={() => toggle("tasks")} />
        <Button title="Templates" icon={LayoutTemplate} onClick={() => toggle("templates")} />
      </>}
    </div>
  </>;
}
