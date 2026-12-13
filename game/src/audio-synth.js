// Procedural WebAudio: every sound is synthesized, nothing is loaded.
// A soft marimba-ish blip for sailing, real bell partials for tide bells.

let ctx = null;
let master = null;
let muted = false;
let lastStepAt = 0;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, { type = 'sine', dur = 0.2, vol = 0.2, delay = 0, slideTo = null } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.25, vol = 0.15, delay = 0, lowpass = 900 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// Quiet watery tick as the boat crosses into a new cell, pitch wandering a pentatonic.
export function playSailTick(combo) {
  const now = performance.now();
  if (now - lastStepAt < 110) return;
  lastStepAt = now;
  const scale = [392, 440, 523.25, 587.33, 659.25, 783.99];
  tone(scale[Math.min(scale.length - 1, Math.floor(combo / 14))], { type: 'triangle', dur: 0.09, vol: 0.05 });
}

export function playBellChime(bellsRung) {
  const base = [523.25, 659.25, 783.99][Math.min(2, bellsRung - 1)];
  for (const [mult, vol] of [[1, 0.30], [2.02, 0.16], [2.74, 0.10], [3.76, 0.05]])
    tone(base * mult, { dur: 1.6, vol });
  tone(base * 2, { dur: 0.9, vol: 0.10, delay: 0.12 });
}

export function playGateOpen() {
  noiseBurst({ dur: 0.7, vol: 0.10, lowpass: 500 });
  [261.63, 329.63, 392, 523.25].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 0.8, vol: 0.16, delay: i * 0.11 }));
}

export function playKeyPickup() { tone(1318.5, { dur: 0.18, vol: 0.14 }); tone(1760, { dur: 0.3, vol: 0.12, delay: 0.08 }); }
export function playChestOpen() {
  [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.5, vol: 0.15, delay: i * 0.09 }));
}
export function playCrabSnap() {
  noiseBurst({ dur: 0.16, vol: 0.28, lowpass: 2400 });
  tone(196, { type: 'square', dur: 0.22, vol: 0.12, slideTo: 98 });
}
export function playSonarPing() { tone(1180, { dur: 0.7, vol: 0.13, slideTo: 880 }); }
export function playWhirlpool() { tone(300, { type: 'sine', dur: 0.55, vol: 0.18, slideTo: 1400 }); noiseBurst({ dur: 0.5, vol: 0.08, lowpass: 1400 }); }
export function playBump() { tone(140, { type: 'triangle', dur: 0.08, vol: 0.07 }); }
export function playLockedGate() { tone(220, { type: 'square', dur: 0.14, vol: 0.08 }); tone(185, { type: 'square', dur: 0.2, vol: 0.08, delay: 0.13 }); }
export function playTideWarning() { tone(440, { type: 'triangle', dur: 0.3, vol: 0.10 }); tone(440, { type: 'triangle', dur: 0.3, vol: 0.10, delay: 0.4 }); }

export function playDepthClear() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 0.7, vol: 0.17, delay: i * 0.13 }));
}

export function playVictoryFanfare() {
  [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 0.9, vol: 0.18, delay: i * 0.16 }));
  for (let i = 0; i < 3; i++) tone(1567.98, { dur: 1.4, vol: 0.08, delay: 0.5 + i * 0.22 });
}
