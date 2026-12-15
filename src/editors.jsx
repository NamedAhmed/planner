import React from "react";
import { Check, ArrowLeftRight } from "lucide-react";
import { iconNames, ProjectIcon } from "./icons";
import { panels, enabledOf, setSlot, slotsOf } from "./panels/registry";

export const colors = ["#5eb8ff", "#f8be7e", "#a5dfcd", "#c3a8ff", "#ffabbc"];
export const backgrounds = ["#000000", "#050505", "#0a0a0a", "#08090d", "#0b0810", "#07100c"];
export const featureList = [
  ["steps", "Steps", "Break a task into checkable steps"],
  ["assignees", "Assignees", "Give tasks to people"],
  ["ring", "Progress ring", "Show overall progress in the header"],
  ["typeAnywhere", "Type anywhere", "Typing outside a field starts a new task"],
];
export const defaultFeatures = { steps: true, assignees: true, ring: true, typeAnywhere: true };

export function IconGrid({ value, onChange }) {
  return (
    <div className="icongrid" role="radiogroup" aria-label="Icon">
      {iconNames.map((n) => (
        <button
          type="button"
          key={n}
          role="radio"
          aria-checked={(value || "Folder") === n}
          title={n}
          onClick={() => onChange(n)}
        >
          <ProjectIcon name={n} />
        </button>
      ))}
    </div>
  );
}

function Swatches({ list, value, onChange, label }) {
  const v = (value || "").toLowerCase();
  return (
    <div className="swatchrow" role="radiogroup" aria-label={label}>
      {list.map((c) => (
        <button
          type="button"
          key={c}
          role="radio"
          aria-checked={v === c}
          title={label + " " + c}
          style={{ background: c }}
          onClick={() => onChange(c)}
        >
          {v === c && <Check />}
        </button>
      ))}
      <label title={"Custom " + label.toLowerCase()} className="customswatch">
        <input
          type="color"
          aria-label={"Custom " + label.toLowerCase()}
          value={value || list[0]}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
export const AccentPicker = (props) => <Swatches list={colors} label="Accent" {...props} />;
export const BackgroundPicker = (props) => (
  <Swatches list={backgrounds} label="Background" value={props.value || "#000000"} onChange={props.onChange} />
);

export function FeatureToggles({ value, onChange }) {
  return (
    <div className="toggles">
      {featureList.map(([key, name, blurb]) => (
        <button
          type="button"
          key={key}
          role="switch"
          aria-checked={value[key] !== false}
          onClick={() => onChange({ ...value, [key]: value[key] === false })}
        >
          <span>
            {name}
            <small>{blurb}</small>
          </span>
          <i />
        </button>
      ))}
    </div>
  );
}

/** Pick the two slot panels and which panels can be switched to. `value` is a project-like object. */
export function PanelsEditor({ value, onChange }) {
  const slots = slotsOf(value),
    enabled = enabledOf(value);
  const pick = (i, id) => onChange(setSlot({ ...value, panels: slots }, i, id));
  return (
    <div className="paneled">
      <div className="slotpick">
        {slots.map((id, i) => (
          <label key={i}>
            {i ? "Right slot" : "Left slot"}
            <select
              className="field"
              aria-label={i ? "Right slot" : "Left slot"}
              value={id}
              onChange={(e) => pick(i, e.target.value)}
            >
              {Object.entries(panels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="button"
          title="Swap slots"
          onClick={() => onChange({ panels: [slots[1], slots[0]] })}
        >
          <ArrowLeftRight />
        </button>
      </div>
      <div className="chipgrid">
        {Object.entries(panels).map(([k, v]) => {
          const I = v.icon,
            locked = slots.includes(k),
            on = enabled.includes(k);
          return (
            <button
              type="button"
              key={k}
              role="switch"
              aria-checked={on}
              title={locked ? "Shown in a slot" : v.blurb}
              disabled={locked}
              onClick={() =>
                onChange({ enabled: on ? enabled.filter((x) => x !== k) : [...enabled, k] })
              }
            >
              <I />
              {v.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Small live picture of what the project will look like. */
export function Preview({ p }) {
  const [a, b] = slotsOf(p);
  const A = panels[a].icon,
    B = panels[b].icon;
  return (
    <div className="preview" style={{ background: p.bg || "#000", "--accent": p.tint }}>
      <div className="pv pvplan">
        <ProjectIcon name={p.icon} />
        <b>{p.name.trim() || "Project name"}</b>
        {p.features.ring !== false && <i className="pvring" />}
      </div>
      <div className="pvdock">
        <div className="pv">
          <A />
        </div>
        <div className="pv">
          <B />
        </div>
      </div>
    </div>
  );
}
