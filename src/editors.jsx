import React, { useEffect, useRef, useState } from "react";
import { Check, Pipette, Plus, X } from "lucide-react";
import { iconNames, ProjectIcon } from "./icons";
import { panels, layoutOf } from "./panels/registry";
import { addPanel, canRemove, idsOf, removePanel } from "./panels/layoutModel";
import { MEMBER_COLORS, uid } from "./model";

export const colors = MEMBER_COLORS;
const backgrounds = ["#000000", "#161616", "#101823", "#0b0810", "#14201a"];

function IconPicker({ value, onChange }) {
  const [open, toggle] = useState(false);
  const [search, filter] = useState("");
  const button = useRef(null);
  const results = iconNames.filter(name => name.toLowerCase().includes(search.toLowerCase().replace(/\s/g, "")));
  function close() {
    toggle(false);
    button.current.focus();
  }
  function pick(name) {
    onChange(name);
    close();
  }
  return (
    <div className="iconpicker" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
    }}>
      <button type="button" className="iconchoice" title="Choose icon" ref={button}
        aria-expanded={open} onClick={() => { filter(""); toggle(!open); }}>
        <ProjectIcon name={value} />
      </button>
      {open && (
        <div className="iconmenu" onKeyDownCapture={e => {
          if (e.key === "Escape") {
            e.stopPropagation();
            e.preventDefault();
            close();
          }
        }}>
          <input autoFocus type="search" className="field" aria-label="Find an icon" placeholder="Find an icon"
            value={search} onChange={e => filter(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (results.length) pick(results[0]);
            }} />
          <div className="icongrid">
            {results.map(name => (
              <button key={name} type="button" title={name} aria-pressed={name === value} onClick={() => pick(name)}>
                <ProjectIcon name={name} />
              </button>
            ))}
          </div>
          {!results.length && <small>No matching icons</small>}
        </div>
      )}
    </div>
  );
}

function Swatches({ label, list, value = list[0], onChange }) {
  const custom = !list.includes(value.toLowerCase());
  return (
    <div className="swatchrow" role="group" aria-label={label}>
      <span>{label}</span>
      {list.map(c => (
        <button key={c} type="button" title={label + " " + c}
          aria-pressed={value.toLowerCase() === c} onClick={() => onChange(c)}>
          <i style={{ background: c }}>{value.toLowerCase() === c && <Check />}</i>
        </button>
      ))}
      <label title={"Custom " + label.toLowerCase()} className="customswatch">
        <Pipette style={{ color: custom ? value : undefined }} />
        <input type="color" aria-label={"Custom " + label.toLowerCase()}
          value={value} onChange={e => onChange(e.target.value)} />
      </label>
    </div>
  );
}

function PanelsEditor({ p, patch }) {
  const layout = layoutOf(p);
  const enabled = idsOf(layout);
  function toggle(id) {
    const next = enabled.includes(id) ? removePanel(layout, id) : addPanel(layout, id, panels[id].plan ? "top" : undefined);
    patch({ layout: next, enabled: idsOf(next), panels: [next.left.on, next.right.on] });
  }
  return (
    <div role="group" aria-label="Panels" className="panelchoices">
      {Object.entries(panels).map(([id, { name, icon: Icon, blurb }]) => {
        const on = enabled.includes(id);
        const locked = on && !canRemove(layout, id);
        return <button key={id} type="button" role="switch" aria-checked={on}
          disabled={locked} title={locked ? "Each area keeps one panel" : blurb} onClick={() => toggle(id)}>
          <Icon />{name}<i />
        </button>;
      })}
    </div>
  );
}

export function withEmails(members, text) {
  const next = [...members];
  for (const part of text.split(",")) {
    const email = part.trim().toLowerCase();
    if (!email || next.some(m => m.email === email)) continue;
    next.push({ id: uid(), email, name: email.split("@")[0], color: colors[next.length % colors.length] });
  }
  return next;
}

export function People({ p, patch, pending, changePending, compact = false }) {
  const [draft, type] = useState("");
  const input = useRef(null);
  const value = pending ?? draft;
  const change = changePending || type;
  const members = p.members || [];
  function add() {
    if (!value.trim() || !input.current.reportValidity()) return;
    patch({ members: withEmails(members, value) });
    change("");
    input.current.focus();
  }
  function edit(id, obj) {
    patch({ members: members.map(m => m.id === id ? { ...m, ...obj } : m) });
  }
  function remove(id) {
    const update = { members: members.filter(m => m.id !== id) };
    if (p.tasks?.some(t => t.assignee === id))
      update.tasks = p.tasks.map(t => t.assignee === id ? { ...t, assignee: "" } : t);
    patch(update);
  }
  return (
    <div className="people">
      <div className="addperson">
        <input ref={input} className="field" type="email" name="people" multiple
          autoComplete="off" aria-label="Add by email" placeholder="Add by email"
          value={value} onChange={e => change(e.target.value)}
          onKeyDown={e => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }} />
        <button type="button" title="Add people" disabled={!value.trim()} onClick={add}><Plus /></button>
      </div>
      {members.map(m => (
        <div className="person" key={m.id}>
          <label className="dot" style={{ background: m.color }} title={"Color for " + m.name}>
            {!compact && <input type="color" aria-label={"Color for " + m.name} value={m.color}
              onChange={e => edit(m.id, { color: e.target.value })} />}
          </label>
          {compact ? <span>{m.email || m.name}</span> : (
            <div>
              <input aria-label={"Name of " + m.name} defaultValue={m.name} maxLength={40}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
                onBlur={e => {
                  const name = e.target.value.trim();
                  if (name && name !== m.name) edit(m.id, { name });
                  e.target.value = name || m.name;
                }} />
              {m.email && <small>{m.email}</small>}
            </div>
          )}
          <button type="button" title={"Remove " + (m.email || m.name)} onClick={() => remove(m.id)}><X /></button>
        </div>
      ))}
    </div>
  );
}

export function BackgroundSwatches({ p, patch }) {
  return <Swatches label="Background" list={backgrounds} value={p.bg} onChange={bg => patch({ bg })} />;
}

export function ProjectFields({ p, patch, pending, changePending }) {
  const [name, type] = useState(p.name);
  return (
    <div className="projectfields" style={{ "--tint": p.tint || colors[0] }}>
      <div className="identityrow">
        <IconPicker value={p.icon} onChange={icon => patch({ icon })} />
        <input data-focus className="field" name="name" aria-label="Project name"
          placeholder="Project name" value={name} required maxLength={80}
          onChange={e => {
            type(e.target.value);
            if (!p.id || e.target.value.trim()) patch({ name: e.target.value.trim() });
          }}
          onBlur={() => type(p.name)} />
      </div>
      <div>
        <Swatches label="Accent" list={colors} value={p.tint} onChange={tint => patch({ tint })} />
        {!p.id && <BackgroundSwatches p={p} patch={patch} />}
      </div>
      <div>
        <h3>Panels</h3>
        <PanelsEditor p={p} patch={patch} />
      </div>
      <div>
        <h3>People</h3>
        <People {...{ p, patch, pending, changePending }} />
      </div>
    </div>
  );
}
