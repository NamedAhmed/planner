import React, { useEffect, useRef, useState } from "react";
import { Check, Pipette, Plus, X } from "lucide-react";
import { iconNames, ProjectIcon } from "./icons";
import { MEMBER_COLORS, uid } from "./model";

export const colors = MEMBER_COLORS;
const backgrounds = ["#000000", "#161616", "#101823", "#0b0810", "#14201a"];
const NAMES = {
  "#5eb8ff": "Blue", "#f8be7e": "Peach", "#a5dfcd": "Mint", "#c3a8ff": "Lilac", "#ffabbc": "Pink",
  "#000000": "Black", "#161616": "Graphite", "#101823": "Navy", "#0b0810": "Plum", "#14201a": "Forest",
};

export function IconPicker({ value, onChange }) {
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

export function Swatches({ label, list, value = list[0], onChange }) {
  const custom = !list.includes(value.toLowerCase());
  return (
    <div className="swatchrow" role="group" aria-label={label}>
      <span>{label}</span>
      {list.map(c => (
        <button key={c} type="button" title={NAMES[c] || c} aria-label={label + ": " + (NAMES[c] || c)}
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

export function withEmails(members, text) {
  const next = [...members];
  for (const part of text.split(",")) {
    const email = part.trim().toLowerCase();
    if (!email || next.some(m => m.email === email)) continue;
    next.push({ id: uid(), email, name: email.split("@")[0], color: colors[next.length % colors.length] });
  }
  return next;
}

export function People({ p, patch, pending, changePending, inviteOnly = false, canInvite = true }) {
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
  const invite = canInvite ? (
    <div className="addperson">
      <input ref={input} className="field" type="email" name="people" multiple
        autoComplete="off" aria-label="Invite by email" placeholder="Invite by email"
        value={value} onChange={e => change(e.target.value)}
        onKeyDown={e => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          add();
        }} />
      <button type="button" title="Invite" aria-label="Invite" disabled={!value.trim()} onClick={add}><Plus /></button>
    </div>
  ) : <small className="hint">Sign in to invite people by email.</small>;
  if (inviteOnly) return <div className="people">{invite}</div>;
  return (
    <div className="people">
      {invite}
      {members.map(m => (
        <div className="person" key={m.id}>
          <label className="dot" style={{ background: m.color }} title={"Colour for " + (m.name || m.email)}>
            <input type="color" aria-label={"Colour for " + (m.name || m.email)} value={m.color || "#888888"}
              onChange={e => edit(m.id, { color: e.target.value })} />
          </label>
          <div>
            <input aria-label={"Name of " + (m.name || m.email)} defaultValue={m.name} maxLength={40}
              placeholder={m.email ? m.email.split("@")[0] : "Name"}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
              onBlur={e => {
                const name = e.target.value.trim();
                if (name && name !== m.name) edit(m.id, { name });
                e.target.value = name || m.name || "";
              }} />
            {m.email && <small>{m.email}</small>}
          </div>
          <button type="button" title={"Remove " + (m.name || m.email)} aria-label={"Remove " + (m.name || m.email)}
            onClick={() => remove(m.id)}><X /></button>
        </div>
      ))}
      {!members.length && <small className="hint">No one yet. Share the link or invite by email.</small>}
    </div>
  );
}

export function BackgroundSwatches({ p, patch }) {
  return <Swatches label="Background" list={backgrounds} value={p.bg} onChange={bg => patch({ bg })} />;
}

export function ProjectFields({ p, patch, pending, changePending, children, people = true, canInvite = true }) {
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
      </div>
      {children ? <>
        <div><h3>Theme</h3>{children}</div>
        <details className="customize">
          <summary>Customize</summary>
          <BackgroundSwatches p={p} patch={patch} />
          {canInvite && <><h3>People</h3><People {...{ p, patch, pending, changePending, canInvite }} /></>}
        </details>
      </> : people && <div><h3>People</h3><People {...{ p, patch, pending, changePending, canInvite }} /></div>}
    </div>
  );
}
