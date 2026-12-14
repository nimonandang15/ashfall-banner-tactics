// audio.js — procedural WebAudio: every sound is synthesized, no files.
// A low ash-wind drone underpins short synthesized strikes, bows and bells.
// Browsers require a gesture first, so the context wakes on first input.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function audioMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function wakeAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startDrone();
}

// Two detuned low oscillators through a slow-breathing filter: the wind
// moving over a burned valley, quiet enough to think over.
function startDrone() {
  if (!ctx || droneNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220;
  const oscA = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.value = 55;
  const oscB = ctx.createOscillator();
  oscB.type = 'triangle';
  oscB.frequency.value = 82.5;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 90;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  oscA.start();
  oscB.start();
  lfo.start();
  droneNodes = { oscA, oscB, lfo, gain };
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol || 0.15, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq || 900;
  const gain = ctx.createGain();
  gain.gain.value = vol || 0.2;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t);
}

// Named cues the engine fires; each is a small synthesized gesture.
export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { noiseBurst(0.12, 0.05, 500); },
  step() { noiseBurst(0.05, 0.03, 400); },
  bow() { tone(900, 0.16, 'sawtooth', 0.05, 300); noiseBurst(0.1, 0.06, 2400); },
  blade() { noiseBurst(0.14, 0.16, 3200); tone(180, 0.1, 'square', 0.05, 90); },
  fire() { noiseBurst(0.4, 0.22, 700); tone(120, 0.35, 'sawtooth', 0.08, 45); },
  heal() { tone(523, 0.25, 'sine', 0.1); setTimeout(() => tone(784, 0.3, 'sine', 0.1), 90); },
  shield() { tone(392, 0.2, 'triangle', 0.12); tone(587, 0.25, 'triangle', 0.08); },
  hurt() { tone(160, 0.14, 'square', 0.1, 80); },
  miss() { noiseBurst(0.12, 0.07, 1800); },
  crit() { noiseBurst(0.2, 0.25, 4200); tone(1200, 0.18, 'square', 0.07, 500); },
  death() { tone(220, 0.5, 'triangle', 0.14, 55); noiseBurst(0.4, 0.1, 350); },
  levelup() {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => tone(f, 0.28, 'triangle', 0.12), i * 110));
  },
  relic() {
    [392, 523, 659].forEach((f, i) =>
      setTimeout(() => tone(f, 0.4, 'sine', 0.12), i * 140));
  },
  coin() { tone(1568, 0.09, 'square', 0.05); setTimeout(() => tone(2093, 0.14, 'square', 0.05), 60); },
  turn() { tone(440, 0.1, 'triangle', 0.07); },
  enemyTurn() { tone(196, 0.16, 'triangle', 0.09, 147); },
  victory() {
    [392, 523, 659, 784].forEach((f, i) =>
      setTimeout(() => tone(f, 0.5, 'triangle', 0.13), i * 160));
  },
  defeat() {
    [330, 262, 196, 131].forEach((f, i) =>
      setTimeout(() => tone(f, 0.55, 'triangle', 0.12), i * 200));
  },
  denied() { tone(140, 0.12, 'square', 0.07); },
};
