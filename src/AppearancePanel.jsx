import React, { useContext } from "react";
import { ThemeContext } from "./Shell";
import { accents, fonts, phosphors, resolveTheme, statusPresets, statusColors, textColors } from "./appearance";

function Seg({ label, value, options, onChange }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  );
}

function Colour({ label, value, onChange, on }) {
  return (
    <label className={"picker" + (on ? " on" : "")} style={{ "--sw": value }} title={label}>
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Switch({ label, value, onChange }) {
  return <button className="switch" role="switch" aria-label={label} aria-checked={value}
    aria-pressed={value} onClick={() => onChange(!value)} />;
}

const Row = ({ label, children }) => (
  <div className="apr-row"><span className="apr-label">{label}</span>{children}</div>
);

export function AppearancePanel({ picker }) {
  const { appearance: a, update } = useContext(ThemeContext);
  const resolved = resolveTheme(a.theme, matchMedia("(prefers-color-scheme: light)").matches);
  const custom = a.status === "custom";
  return (
    <div className="appearance">
      <div className="apr-themes">{picker}</div>
      <details className="customize">
        <summary>Customize</summary>
        {resolved === "terminal" && (
          <Row label="Phosphor">
            <div className="swatches" role="group" aria-label="Phosphor">
              {Object.entries(phosphors).map(([id, [name, c]]) => (
                <button key={id} aria-label={name + " phosphor"} title={name} aria-pressed={a.phosphor === id}
                  style={{ "--sw": c }} onClick={() => update({ phosphor: id })} />
              ))}
            </div>
          </Row>
        )}
        <Row label="Glass">
          <div className="apr-slider">
            <input type="range" min="0" max="100" value={a.glass} aria-label="Glass"
              onChange={(e) => update({ glass: +e.target.value })} />
            <output>{a.glass}</output>
          </div>
        </Row>
        <div className="apr-group" role="group" aria-label="Status colours">
          <div className="statuspresets">
            {Object.entries(statusPresets).map(([id, p]) => {
              const [d, g] = statusColors({ status: id }, resolved);
              return (
                <button key={id} aria-pressed={a.status === id} onClick={() => update({ status: id })}>
                  <i><b style={{ "--a": d }} /><b style={{ "--b": g }} /></i>{p.name}
                </button>
              );
            })}
          </div>
          <div className="customstatus">
            <Row label="Done">
              <div className="swatches">
                <Colour label="Done colour" value={custom ? a.doneColor : toHex(statusColors(a, resolved)[0], a.doneColor)}
                  on={custom} onChange={(v) => update({ status: "custom", doneColor: v })} />
              </div>
            </Row>
            <Row label="In progress">
              <div className="swatches">
                <Colour label="In progress colour" value={custom ? a.doingColor : toHex(statusColors(a, resolved)[1], a.doingColor)}
                  on={custom} onChange={(v) => update({ status: "custom", doingColor: v })} />
              </div>
            </Row>
          </div>
        </div>
        <div className="apr-group">
          <Row label="Accent">
            <div className="swatches" role="group" aria-label="Accent">
              <button className="none" aria-label="Theme accent" title="Theme accent" aria-pressed={!a.accent}
                style={{ "--sw": "var(--panel)" }} onClick={() => update({ accent: null })} />
              {accents.map((c) => (
                <button key={c} aria-label={"Accent " + c} aria-pressed={a.accent === c}
                  style={{ "--sw": c }} onClick={() => update({ accent: c })} />
              ))}
              <Colour label="Custom accent" value={a.accent || "#5eb8ff"} on={a.accent && !accents.includes(a.accent)}
                onChange={(v) => update({ accent: v })} />
            </div>
          </Row>
          <Row label="Text">
            <div className="swatches" role="group" aria-label="Text colour">
              <button className="none" aria-label="Theme text colour" title="Theme text colour" aria-pressed={!a.text}
                style={{ "--sw": "var(--panel)" }} onClick={() => update({ text: null })} />
              {textColors.map((c) => (
                <button key={c} aria-label={"Text " + c} aria-pressed={a.text === c}
                  style={{ "--sw": c }} onClick={() => update({ text: c })} />
              ))}
              <Colour label="Custom text colour" value={a.text || "#ffffff"} on={a.text && !textColors.includes(a.text)}
                onChange={(v) => update({ text: v })} />
            </div>
          </Row>
          <Row label="Density">
            <Seg label="Density" value={a.density} onChange={(v) => update({ density: v })}
              options={[["compact", "Compact"], ["normal", "Normal"], ["roomy", "Roomy"]]} />
          </Row>
          <Row label="Corners">
            <Seg label="Corner radius" value={a.radius} onChange={(v) => update({ radius: v })}
              options={[["square", "Square"], ["sharp", "Sharp"], ["soft", "Soft"], ["round", "Round"]]} />
          </Row>
          <Row label="Text size">
            <Seg label="Font size" value={a.size} onChange={(v) => update({ size: v })}
              options={[["s", "Small"], ["m", "Normal"], ["l", "Large"]]} />
          </Row>
          <Row label="Font">
            <Seg label="Font" value={a.font} onChange={(v) => update({ font: v })}
              options={Object.entries(fonts).map(([id, f]) => [id, f.name])} />
          </Row>
        </div>
        <div className="apr-group">
          <Row label="Reduce motion"><Switch label="Reduce motion" value={a.motion} onChange={(v) => update({ motion: v })} /></Row>
          <Row label="Reduce transparency"><Switch label="Reduce transparency" value={a.transparency} onChange={(v) => update({ transparency: v })} /></Row>
        </div>
      </details>
    </div>
  );
}

// Presets can be CSS expressions (the theme default). The colour input needs a hex, so resolve it.
function toHex(value, fallback) {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  const probe = document.createElement("i");
  probe.style.color = value;
  document.body.append(probe);
  const css = getComputedStyle(probe).color;
  probe.remove();
  const m = css.match(/[\d.]+/g);
  if (!m) return fallback;
  const scale = css.startsWith("color(") ? 255 : 1;
  return "#" + m.slice(0, 3).map((n) => Math.round(+n * scale).toString(16).padStart(2, "0")).join("");
}
