import track from '../assets/music/the-vale-path.mp3?url';
import { context } from './audio.js';

// «The vale path», by Umbría. In the shop and the kiln it sounds from the next room, against a boss it hurries,
// and when a run is lost it winds down like a turntable
const MOODS = {
  title: { cutoff: 18000, resonance: 0.7, gain: 0.75, rate: 1 },
  play: { cutoff: 18000, resonance: 0.7, gain: 0.68, rate: 1 },
  boss: { cutoff: 18000, resonance: 0.7, gain: 0.78, rate: 1.1 },
  shop: { cutoff: 520, resonance: 1.35, gain: 1.05, rate: 1 },
};
const VOLUME = 'bescuit.music';

// Zero is off
let volume = Number(localStorage.getItem(VOLUME) ?? 0.6);
let mood = 'title';
let stopped = false;
let player = null;

export const musicVolume = () => volume;
export const musicState = () => ({ mood, playing: Boolean(player && !player.audio.paused), rate: player?.audio.playbackRate, time: player?.audio.currentTime });

// The file streams, and nothing is downloaded until it has to sound
function build() {
  const ctx = context();
  const audio = new Audio(track);
  audio.loop = true;
  // Two filters in a row: with one the shop would still sound too bright
  const filters = [MOODS[mood].resonance, 0.7].map((q) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = MOODS[mood].cutoff;
    filter.Q.value = q;
    return filter;
  });
  const colour = ctx.createGain();
  const master = ctx.createGain();
  master.gain.value = 0;
  ctx.createMediaElementSource(audio).connect(filters[0]).connect(filters[1]).connect(colour).connect(master).connect(ctx.destination);
  return { ctx, audio, filters, colour, master, turn: 0 };
}

function glide(param, to, seconds, curve = 'linear') {
  const now = param.context?.currentTime ?? player.ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(Math.max(curve === 'exponential' ? 20 : 0, param.value), now);
  param[`${curve}RampToValueAtTime`](to, now + seconds);
}

// Changes the speed little by little. A newer change replaces the one in progress
function spin(to, seconds, then) {
  const { audio } = player;
  const token = ++player.turn;
  const from = audio.playbackRate;
  const started = performance.now();
  const step = () => {
    if (token !== player.turn) return;
    const k = Math.min(1, (performance.now() - started) / (seconds * 1000));
    audio.playbackRate = from + (to - from) * k;
    if (k < 1) setTimeout(step, 40); else then?.();
  };
  step();
}

function tune(seconds) {
  const { cutoff, resonance, gain, rate } = MOODS[mood];
  for (const filter of player.filters) glide(filter.frequency, cutoff, seconds, 'exponential');
  glide(player.filters[0].Q, resonance, seconds);
  glide(player.colour.gain, gain, seconds);
  player.audio.preservesPitch = true;
  if (player.audio.playbackRate !== rate) spin(rate, seconds);
}

// Browsers only let music start after a touch, so this is called again on each one until it sounds
export function syncMusic() {
  if (!context()) return;
  if (!volume || stopped || document.hidden) {
    if (player && !player.audio.paused) {
      glide(player.master.gain, 0, 0.3);
      const token = ++player.turn;
      setTimeout(() => { if (token === player.turn) player.audio.pause(); }, 320);
    }
    return;
  }
  player ??= build();
  if (player.audio.paused) {
    player.turn++;
    player.audio.playbackRate = MOODS[mood].rate;
    player.audio.play().catch(() => {});
    tune(0.05);
    glide(player.master.gain, volume, 1.2);
  }
}

export function setMood(name) {
  const again = stopped;
  stopped = false;
  if (mood !== name) {
    mood = name;
    if (player && !player.audio.paused && !again) tune(name === 'shop' ? 0.9 : 1.15);
  }
  if (again && player) player.audio.currentTime = 0;
  syncMusic();
}

export function windDown(seconds = 1.9) {
  if (!player || player.audio.paused) return;
  stopped = true;
  player.audio.preservesPitch = false;
  for (const filter of player.filters) glide(filter.frequency, 280, seconds, 'exponential');
  glide(player.master.gain, 0, seconds);
  spin(0.25, seconds, () => player.audio.pause());
}

export function setMusicVolume(value) {
  volume = value;
  localStorage.setItem(VOLUME, String(value));
  if (value && player && !player.audio.paused && !stopped) glide(player.master.gain, value, 0.1);
  else syncMusic();
}

document.addEventListener('visibilitychange', syncMusic);
