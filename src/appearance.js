// Appearance: one stored object per user, applied to <html> as data-* attributes and CSS vars.
// Other code only reads the vars (--done, --doing, --accent, --glass-*, --rs, --fs).

export const themes = {
  black: "Black", liquid: "Liquid", graphite: "Graphite",
  paper: "Paper", midnight: "Midnight blue", t3: "T3", system: "System",
};

// Each theme sets these together, so picking one never keeps the last theme's look.
const themeLook = {
  black: { glass: 0, density: "comfortable", radius: "soft", size: "M" },
  liquid: { glass: 70, density: "comfortable", radius: "round", size: "M" },
  graphite: { glass: 0, density: "comfortable", radius: "soft", size: "M" },
  paper: { glass: 0, density: "comfortable", radius: "soft", size: "M" },
  midnight: { glass: 0, density: "comfortable", radius: "soft", size: "M" },
  t3: { glass: 0, density: "compact", radius: "sharp", size: "S" },
  system: { glass: 0, density: "comfortable", radius: "soft", size: "M" },
};

// dark and light pairs: [done, doing]. "auto" follows the theme text and accent.
export const statusPresets = {
  auto: { name: "Theme", dark: ["color-mix(in srgb, var(--text) 84%, var(--bg))", "var(--accent)"], light: null },
  mono: { name: "Mono", dark: ["#f2f2f2", "#8c8c92"], light: ["#1f1f1c", "#8a877d"] },
  coral: { name: "Coral and amber", dark: ["#ff8f7a", "#f0b650"], light: ["#b4402c", "#8f5e00"] },
  mint: { name: "Mint and violet", dark: ["#7be0c0", "#a995ff"], light: ["#0f7a58", "#5b43c7"] },
  ivory: { name: "Ivory and ember", dark: ["#efe6d0", "#f08a4b"], light: ["#5c5238", "#b4501a"] },
  sky: { name: "Sky and lime", dark: ["#7cc4ff", "#b6e35a"], light: ["#1768a8", "#4f7a0a"] },
};

export const accents = ["#5eb8ff", "#8b9cf7", "#c18bff", "#ff8f7a", "#f0c05a", "#6ee0a8"];

export const defaults = {
  theme: "black", glass: 0, status: "auto", doneColor: "#f2f2f2", doingColor: "#8c8c92",
  accent: null, density: "comfortable", radius: "soft", size: "M", font: "inter",
  motion: false, transparency: false,
};

const radii = { sharp: 0.45, soft: 1, round: 1.5 };
const sizes = { S: 0.9, M: 1, L: 1.14 };
const gaps = { compact: "9px", comfortable: "14px" };
const fonts = {
  inter: null,
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: 'ui-monospace, "JetBrains Mono", "SF Mono", Consolas, monospace',
  serif: null,
};

const pick = (value, list, fallback) => (Object.hasOwn(list, value) ? value : fallback);
const hex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export function clean(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    theme: pick(o.theme, themes, defaults.theme),
    glass: Math.min(100, Math.max(0, Math.round(Number(o.glass ?? defaults.glass)) || 0)),
    status: o.status === "custom" ? "custom" : pick(o.status, statusPresets, defaults.status),
    doneColor: hex(o.doneColor) ? o.doneColor : defaults.doneColor,
    doingColor: hex(o.doingColor) ? o.doingColor : defaults.doingColor,
    accent: hex(o.accent) ? o.accent : null,
    density: pick(o.density, gaps, defaults.density),
    radius: pick(o.radius, radii, defaults.radius),
    size: pick(o.size, sizes, defaults.size),
    font: pick(o.font, fonts, defaults.font),
    motion: o.motion === true,
    transparency: o.transparency === true,
  };
}

const keyFor = (userId) => "planner-appearance" + (userId ? ":" + userId : "");
const oldKeyFor = (userId) => "planner-theme" + (userId ? ":" + userId : "");

export function loadAppearance(userId) {
  try {
    const stored = localStorage.getItem(keyFor(userId));
    if (stored) return clean(JSON.parse(stored));
  } catch { /* fall through to the old key */ }
  const old = localStorage.getItem(oldKeyFor(userId));
  const theme = pick(old, themes, defaults.theme);
  return clean({ ...defaults, ...themeLook[theme], theme });
}

export function saveAppearance(userId, value) {
  try { localStorage.setItem(keyFor(userId), JSON.stringify(value)); } catch { /* storage full */ }
}

// Picking a theme sets its whole look; any other change is a single field.
export function change(current, patch) {
  if (patch.theme && patch.theme !== current.theme) {
    return clean({ ...current, ...themeLook[patch.theme], ...patch, accent: null });
  }
  return clean({ ...current, ...patch });
}

export function luminance(color) {
  const n = parseInt(color.slice(1), 16);
  const ch = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(n >> 16) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

export function statusColors(a, resolvedTheme) {
  if (a.status === "custom") return [a.doneColor, a.doingColor];
  const p = statusPresets[a.status];
  return resolvedTheme === "paper" && p.light ? p.light : p.dark;
}

export function applyAppearance(a, system) {
  const root = document.documentElement;
  const theme = a.theme === "system" ? (system ? "paper" : "black") : a.theme;
  root.dataset.theme = theme;
  root.dataset.density = a.density;
  root.dataset.radius = a.radius;
  root.dataset.font = a.font;
  root.dataset.size = a.size;
  const reduce = a.transparency || matchMedia("(prefers-reduced-transparency: reduce)").matches;
  const glass = reduce ? 0 : a.glass / 100;
  root.dataset.glass = glass > 0 ? "on" : "off";
  root.dataset.motion = a.motion ? "reduce" : "full";
  const set = (name, value) => (value == null ? root.style.removeProperty(name) : root.style.setProperty(name, value));
  set("--glass-mix", Math.round(100 - glass * 48) + "%");
  set("--glass-blur", "blur(" + Math.round(glass * 26) + "px) saturate(" + (1 + glass * 0.35).toFixed(2) + ")");
  set("--rs", radii[a.radius]);
  set("--fs", sizes[a.size]);
  set("--gap", gaps[a.density]);
  set("--font-body", fonts[a.font]);
  const [done, doing] = statusColors(a, theme);
  set("--done", done);
  set("--doing", doing);
  set("--accent", a.accent);
  set("--on-accent", a.accent ? (luminance(a.accent) > 0.35 ? "#111318" : "#ffffff") : null);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",
    getComputedStyle(root).getPropertyValue("--bg").trim());
}
