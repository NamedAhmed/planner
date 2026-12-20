// sound.js = small UI sounds, made with Web Audio so nothing downloads.
// Each one is a short, quiet envelope: a tap, a rise, a fall. Off by setting.

const key = "planner-sound";
let ctx = null;
let master = null;

export function soundSettings() {
  try {
    return { on: true, volume: 0.5, ...JSON.parse(localStorage[key] || "{}") };
  } catch {
    return { on: true, volume: 0.5 };
  }
}

export function setSoundSettings(next) {
  const merged = { ...soundSettings(), ...next };
  localStorage[key] = JSON.stringify(merged);
  if (master) master.gain.value = merged.volume;
  return merged;
}

function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = soundSettings().volume;
  master.connect(ctx.destination);
  return ctx;
}

function tone(c, { freq, to, type = "sine", start = 0, length = 0.08, peak = 0.18, attack = 0.004 }) {
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(peak, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

// A soft noise click, like a fingertip on glass.
function tick(c, { start = 0, length = 0.03, peak = 0.12, cutoff = 4200 }) {
  const t = c.currentTime + start;
  const frames = Math.ceil(c.sampleRate * length);
  const buffer = c.createBuffer(1, frames, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 3;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = cutoff;
  filter.Q.value = 1.2;
  const env = c.createGain();
  env.gain.value = peak;
  src.connect(filter).connect(env).connect(master);
  src.start(t);
}

const sounds = {
  tap: c => tick(c, { peak: 0.1 }),
  select: c => { tick(c, { peak: 0.08, cutoff: 5200 }); tone(c, { freq: 880, to: 1320, length: 0.09, peak: 0.07, type: "triangle" }); },
  open: c => { tick(c, { peak: 0.06, cutoff: 2600 }); tone(c, { freq: 420, to: 640, length: 0.16, peak: 0.08 }); },
  close: c => tone(c, { freq: 560, to: 360, length: 0.12, peak: 0.06 }),
  tab: c => tick(c, { peak: 0.07, cutoff: 6000, length: 0.02 }),
  toggle: c => { tick(c, { peak: 0.08 }); tone(c, { freq: 1200, length: 0.05, peak: 0.04, type: "triangle" }); },
  create: c => {
    tone(c, { freq: 660, length: 0.12, peak: 0.08, type: "triangle" });
    tone(c, { freq: 990, start: 0.07, length: 0.16, peak: 0.07, type: "triangle" });
  },
  remove: c => { tone(c, { freq: 300, to: 160, length: 0.18, peak: 0.09 }); tick(c, { peak: 0.06, cutoff: 1800 }); },
  pop: c => tone(c, { freq: 520, to: 980, length: 0.07, peak: 0.07 }),
};

/** Play a UI sound by name. Quietly does nothing when sound is off or unsupported. */
export function play(name) {
  const s = soundSettings();
  if (!s.on || s.volume <= 0 || !sounds[name]) return;
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") c.resume();
  try {
    sounds[name](c);
  } catch {
    /* A browser that refuses audio keeps working silently. */
  }
}
