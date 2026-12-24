// All sounds are synthesised: ceramic, stone and fire need no samples
let ctx;
let out;
let muted = localStorage.getItem('biscuit.muted') === '1';

export const isMuted = () => muted;
export const audioState = () => ctx?.state;
export function setMuted(value) {
  muted = value;
  localStorage.setItem('biscuit.muted', value ? '1' : '0');
  if (out) out.gain.setTargetAtTime(value ? 0 : 0.7, ctx.currentTime, 0.05);
}

let noise;
export function unlock() {
  if (ctx) return ctx.state === 'running' ? undefined : ctx.resume();
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.7;
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  sea();
  return undefined;
}

function envelope(volume, length, attack = 0.002) {
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(out);
  return gain;
}

function tone(freq, volume, length, type = 'sine', attack) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(envelope(volume, length, attack));
  osc.start();
  osc.stop(ctx.currentTime + length);
}

function hiss(freq, q, volume, length, type = 'bandpass', attack) {
  if (!ctx) return null;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  Object.assign(filter, { type });
  filter.frequency.value = freq;
  filter.Q.value = q;
  source.connect(filter).connect(envelope(volume, length, attack));
  source.start(0, Math.random());
  source.stop(ctx.currentTime + length);
  return filter;
}

function sea() {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.022;
  const swell = ctx.createOscillator();
  const depth = ctx.createGain();
  swell.frequency.value = 0.11;
  depth.gain.value = 0.016;
  swell.connect(depth).connect(gain.gain);
  source.connect(filter).connect(gain).connect(out);
  source.start();
  swell.start();
}

export const sound = {
  clack: (speed = 4) => {
    const v = Math.min(0.3, speed * 0.028);
    const f = 1500 + Math.random() * 900;
    tone(f, v * 0.5, 0.07, 'triangle');
    tone(f * 2.71, v * 0.25, 0.04);
    hiss(2600, 2, v * 0.7, 0.035);
  },
  lift: () => tone(620, 0.05, 0.06, 'triangle'),
  place: () => { tone(980, 0.13, 0.09, 'triangle'); tone(2650, 0.05, 0.05); hiss(900, 1, 0.12, 0.05); },
  crack: () => { hiss(1800, 0.7, 0.5, 0.16, 'highpass'); tone(190, 0.25, 0.12, 'triangle'); tone(3100, 0.1, 0.09); },
  // Rising notes of a Phrygian dominant scale, one per combo
  combo: (step) => {
    const scale = [0, 1, 4, 5, 7, 8, 10];
    const f = 293.7 * 2 ** ((scale[step % 7] + 12 * Math.floor(step / 7)) / 12);
    tone(f, 0.2, 0.55, 'triangle');
    tone(f * 2, 0.07, 0.35);
    tone(f * 3.01, 0.03, 0.2);
  },
  coin: () => { tone(2350, 0.09, 0.22); setTimeout(() => tone(3130, 0.08, 0.3), 60); },
  chime: () => { tone(1174, 0.13, 1.1); tone(1760, 0.07, 0.9); tone(2349, 0.05, 0.7); },
  fire: () => { const f = hiss(300, 0.6, 0.5, 1.6, 'lowpass', 0.5); f?.frequency.linearRampToValueAtTime(1100, ctx.currentTime + 0.9); },
  win: () => [0, 4, 7, 12].forEach((n, i) => setTimeout(() => tone(293.7 * 2 ** (n / 12), 0.17, 0.9, 'triangle'), i * 95)),
  lose: () => [7, 5, 1, 0].forEach((n, i) => setTimeout(() => tone(196 * 2 ** (n / 12), 0.17, 0.8, 'triangle'), i * 170)),
  no: () => tone(150, 0.13, 0.12, 'triangle'),
};
