// Synthesized sound effects. Each function schedules one sound at time `t`.
// Gain staging: a single sfx peaks around 0.3-0.6 before the master compressor.
import { ItemType } from '../../../shared/types';
import { Voice, mtof, perc, rand, sweep, type Synth } from './synth';

export interface SfxOpts {
  vol: number;   // 0..1+ multiplier
  pan: number;   // -1..1
  pitch: number; // frequency multiplier (random variation etc.)
}
export type SfxFn = (s: Synth, t: number, o: SfxOpts) => void;

// ------------------------------------------------------------ small instruments

/** Soft FM bell / glockenspiel ping. */
function bell(v: Voice, t: number, f: number, dur: number, peak: number, ratio = 3.5, index = 1.6): void {
  const amp = v.env(t, peak, 0.004, dur);
  const car = v.osc('sine', f, t, t + dur + 0.05, amp);
  const mg = v.gain(0, car.frequency);
  perc(mg.gain, t, f * index, 0.002, dur * 0.5);
  v.osc('sine', f * ratio, t, t + dur + 0.05, mg);
}

/** Bright cute blip with a tiny upward chirp. */
function blip(v: Voice, t: number, f: number, dur: number, peak: number, type: OscillatorType = 'triangle'): void {
  const amp = v.env(t, peak, 0.003, dur);
  const o = v.osc(type, f * 0.94, t, t + dur + 0.03, amp);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
}

/** Soft square "chip" note through a lowpass. */
function chip(v: Voice, t: number, f: number, dur: number, peak: number, cutoff = 3200): void {
  const lp = v.filter('lowpass', cutoff, 0.8);
  const amp = v.env(t, peak, 0.004, dur, lp);
  v.osc('square', f, t, t + dur + 0.03, amp);
}

/** Water drop: short sine chirp upward. */
function drop(v: Voice, t: number, f: number, peak: number): void {
  const amp = v.env(t, peak, 0.002, 0.07);
  const o = v.osc('sine', f, t, t + 0.1, amp);
  sweep(o.frequency, t, f, f * 2.1, 0.06);
}

/** Bubble "bloop": sine whose pitch rises quickly (like an air bubble). */
function bloop(v: Voice, t: number, f: number, dur: number, peak: number): void {
  const amp = v.env(t, peak, 0.006, dur);
  const o = v.osc('sine', f, t, t + dur + 0.05, amp);
  sweep(o.frequency, t, f, f * 2.6, dur * 0.8);
}

function noiseHit(v: Voice, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, d: number, a = 0.002): BiquadFilterNode {
  const amp = v.env(t, peak, a, d);
  const f = v.filter(type, freq, q, amp);
  v.noise(t, t + a + d + 0.05, f);
  return f;
}

const N = (midi: number, o: SfxOpts): number => mtof(midi) * o.pitch;

// ------------------------------------------------------------ UI

const click: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.05);
  const amp = v.env(t, 1, 0.002, 0.06);
  const osc = v.osc('sine', 1100 * o.pitch, t, t + 0.09, amp);
  sweep(osc.frequency, t, 1100 * o.pitch, 620 * o.pitch, 0.05);
  noiseHit(v, t, 'bandpass', 4200, 1.2, 0.25, 0.015);
};

const hover: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.22 * o.vol, o.pan, 0.08);
  blip(v, t, 1560 * o.pitch, 0.05, 1, 'sine');
};

const back: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.08);
  blip(v, t, N(79, o), 0.07, 1);
  blip(v, t + 0.06, N(72, o), 0.1, 0.9);
};

const buy: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.2);
  noiseHit(v, t, 'highpass', 5000, 0.7, 0.18, 0.05);
  bell(v, t, N(83, o), 0.25, 0.8, 4.1, 1.2);
  bell(v, t + 0.08, N(88, o), 0.6, 0.9, 4.1, 1.2);
  for (let i = 0; i < 4; i++) bell(v, t + 0.16 + i * 0.05, N(95 + i * 2, o), 0.18, 0.25, 3, 0.8);
};

const coins: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.32 * o.vol, o.pan, 0.18);
  const notes = [88, 91, 86, 93, 90, 95];
  for (let i = 0; i < notes.length; i++) {
    const tt = t + i * 0.055 + rand(0, 0.015);
    bell(v, tt, N(notes[i], o) * rand(0.99, 1.01), 0.22, 0.7, 4.2, 1.1);
  }
};

const levelup: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.26 * o.vol, o.pan, 0.25);
  const arp = [72, 76, 79, 84, 88, 91];
  arp.forEach((m, i) => {
    chip(v, t + i * 0.07, N(m, o), 0.14, 0.45);
    bell(v, t + i * 0.07, N(m + 12, o), 0.3, 0.35);
  });
  const tt = t + arp.length * 0.07;
  for (const m of [84, 88, 91, 96]) bell(v, tt, N(m, o), 0.9, 0.35, 3.5, 1.3);
  noiseHit(v, tt, 'highpass', 7000, 0.7, 0.12, 0.5, 0.05);
};

const error: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.22 * o.vol, o.pan, 0.04);
  for (let i = 0; i < 2; i++) {
    const tt = t + i * 0.12;
    const lp = v.filter('lowpass', 900, 2);
    const amp = v.env(tt, 1, 0.004, 0.1, lp);
    const a = v.osc('square', 196 * o.pitch, tt, tt + 0.14, amp);
    sweep(a.frequency, tt, 210 * o.pitch, 170 * o.pitch, 0.1);
  }
};

const ready: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.18);
  bell(v, t, N(79, o), 0.25, 0.8, 2, 1.2);
  bell(v, t + 0.09, N(84, o), 0.5, 0.9, 2, 1.2);
  blip(v, t + 0.09, N(84, o), 0.2, 0.3);
};

const join: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.12);
  bloop(v, t, 320 * o.pitch, 0.09, 0.9);
  blip(v, t + 0.07, N(76, o), 0.1, 0.6);
  blip(v, t + 0.13, N(81, o), 0.16, 0.6);
};

const leave: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.26 * o.vol, o.pan, 0.12);
  blip(v, t, N(81, o), 0.09, 0.6);
  const amp = v.env(t + 0.07, 0.7, 0.005, 0.22);
  const a = v.osc('triangle', N(76, o), t + 0.07, t + 0.35, amp);
  sweep(a.frequency, t + 0.07, N(76, o), N(64, o), 0.2);
};

const chat: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.22 * o.vol, o.pan, 0.1);
  bloop(v, t, 700 * o.pitch, 0.06, 0.8);
  bloop(v, t + 0.07, 950 * o.pitch, 0.07, 0.7);
};

const countdown: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.12);
  bell(v, t, 880 * o.pitch, 0.25, 0.7, 2, 0.6);
  blip(v, t, 880 * o.pitch, 0.14, 0.4, 'square');
};

const go: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.25);
  const chord = [72, 76, 79, 84];
  chord.forEach((m, i) => chip(v, t + i * 0.045, N(m, o), 0.12, 0.35));
  const tt = t + 0.2;
  for (const m of [72, 79, 84, 88]) chip(v, tt, N(m, o), 0.55, 0.3, 2600);
  bell(v, tt, N(96, o), 0.8, 0.6, 3.5, 1.4);
  noiseHit(v, tt, 'highpass', 3000, 0.7, 0.35, 0.35, 0.005); // splash cymbal-ish
  const k = v.env(tt, 0.9, 0.002, 0.25);
  const ko = v.osc('sine', 140, tt, tt + 0.3, k);
  sweep(ko.frequency, tt, 140, 50, 0.2);
};

const win: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.28 * o.vol, o.pan, 0.28);
  const mel = [72, 76, 79, 84, 79, 84, 88];
  const times = [0, 0.09, 0.18, 0.27, 0.42, 0.5, 0.62];
  mel.forEach((m, i) => { chip(v, t + times[i], N(m, o), 0.12, 0.42); bell(v, t + times[i], N(m + 12, o), 0.25, 0.25); });
  const tt = t + 0.78;
  for (const m of [72, 76, 79, 84, 91]) bell(v, tt, N(m, o), 1.4, 0.3, 2, 1.0);
  chip(v, tt, N(88, o), 0.9, 0.35, 2800);
  noiseHit(v, tt, 'highpass', 6000, 0.7, 0.15, 0.8, 0.02);
};

const lose: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.2);
  const mel = [67, 66, 65];
  mel.forEach((m, i) => {
    const tt = t + i * 0.28;
    const lp = v.filter('lowpass', 1400, 1);
    const amp = v.env(tt, 0.6, 0.01, 0.26, lp);
    v.osc('triangle', N(m, o), tt, tt + 0.3, amp);
    v.osc('square', N(m, o), tt, tt + 0.3, v.gain(0.25, amp));
  });
  const tt = t + 0.84;
  const lp = v.filter('lowpass', 1200, 1);
  const amp = v.gain(0, lp);
  perc(amp.gain, tt, 0.6, 0.02, 0.9);
  const a = v.osc('triangle', N(64, o), tt, tt + 1, amp);
  sweep(a.frequency, tt + 0.15, N(64, o), N(57, o), 0.7);
  v.lfo(a.frequency, 6, 6, tt, tt + 1);
};

const draw: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.28 * o.vol, o.pan, 0.22);
  bell(v, t, N(76, o), 0.4, 0.7, 2, 1);
  bell(v, t + 0.2, N(74, o), 0.4, 0.7, 2, 1);
  bell(v, t + 0.4, N(79, o), 0.9, 0.7, 2, 1);
  blip(v, t + 0.4, N(71, o), 0.5, 0.35);
};

export const UI_SFX = { click, hover, back, buy, coins, levelup, error, ready, join, leave, chat, countdown, go, win, lose, draw };

// ------------------------------------------------------------ game

/** Jelly water-balloon plop. */
export const plop: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.06);
  const amp = v.env(t, 1, 0.004, 0.16);
  const a = v.osc('sine', 340 * o.pitch, t, t + 0.22, amp);
  sweep(a.frequency, t, 340 * o.pitch, 120 * o.pitch, 0.12);
  v.lfo(amp.gain, 28, 0.25, t, t + 0.2); // jelly wobble
  noiseHit(v, t, 'lowpass', 700, 1, 0.35, 0.05);
  bloop(v, t + 0.05, 420 * o.pitch, 0.05, 0.25);
};

/** Short fizzy fuse tick (optional; triggered with the plop at low level). */
export const fuse: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.06 * o.vol, o.pan, 0);
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + 0.05);
  amp.gain.setValueAtTime(1, t + 0.35);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  const f = v.filter('bandpass', 6500, 1.5, amp);
  v.noise(t, t + 0.65, f);
  v.lfo(amp.gain, 17, 0.6, t, t + 0.6, 'square');
};

/** Watery explosion: low thump + swept-filter whoosh + foam + droplets. `size` 0..1. */
export function boom(s: Synth, t: number, o: SfxOpts, size: number): void {
  const p = o.pitch;
  const len = 0.45 + 0.45 * size;
  const v = new Voice(s, (0.46 + 0.2 * size) * o.vol, o.pan, 0.14 + 0.08 * size);
  // thump
  const th = v.env(t, 0.85, 0.003, 0.28 + 0.15 * size);
  const tho = v.osc('sine', 120 * p, t, t + 0.5 + 0.2 * size, th);
  sweep(tho.frequency, t, 125 * p, 38 * p, 0.3);
  // impact click
  noiseHit(v, t, 'lowpass', 1500, 0.8, 0.5, 0.03);
  // watery whoosh: lowpassed noise sweeping down
  const wAmp = v.env(t, 0.55, 0.012, len);
  const wLp = v.filter('lowpass', 2600, 1.2, wAmp);
  sweep(wLp.frequency, t, (2800 + 1400 * size) * p, 260, len * 0.9);
  v.noise(t, t + len + 0.1, wLp);
  // resonant "slosh" (wah) layer
  const rAmp = v.env(t + 0.01, 0.3, 0.02, len * 0.8);
  const rBp = v.filter('bandpass', 1400, 5, rAmp);
  sweep(rBp.frequency, t + 0.01, 1500 * p, 240 * p, len * 0.75);
  v.noise(t, t + len + 0.1, rBp);
  // foam / spray
  noiseHit(v, t + 0.015, 'highpass', 3800, 0.7, 0.13 + 0.06 * size, 0.18 + 0.15 * size, 0.01);
  // droplets
  const nd = 3 + Math.round(3 * size);
  for (let i = 0; i < nd; i++) drop(v, t + rand(0.08, 0.2 + 0.25 * size), rand(600, 1500) * p, rand(0.06, 0.14));
}

/** Wood crack + scattered debris. */
export const crate: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.6 * o.vol, o.pan, 0.08);
  noiseHit(v, t, 'bandpass', 1900 * o.pitch, 1.4, 0.9, 0.05);
  noiseHit(v, t, 'lowpass', 500, 1, 0.5, 0.08);
  const k = v.env(t, 0.5, 0.002, 0.09);
  const ko = v.osc('triangle', 260 * o.pitch, t, t + 0.12, k);
  sweep(ko.frequency, t, 290 * o.pitch, 150 * o.pitch, 0.08);
  for (let i = 0; i < 5; i++) {
    const tt = t + rand(0.04, 0.22);
    noiseHit(v, tt, 'bandpass', rand(1500, 4200), 3, rand(0.12, 0.28), rand(0.015, 0.035));
  }
};

/** Leafy rustle. */
export const bush: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.5 * o.vol, o.pan, 0.06);
  const amp = v.env(t, 0.6, 0.03, 0.25);
  const f = v.filter('bandpass', 4200 * o.pitch, 0.9, amp);
  v.noise(t, t + 0.35, f);
  v.lfo(amp.gain, 23, 0.4, t, t + 0.3, 'triangle');
  for (let i = 0; i < 4; i++) noiseHit(v, t + rand(0, 0.2), 'highpass', 5500, 0.8, rand(0.1, 0.22), 0.025);
};

/** Bright item pickup arpeggio, different per item type. */
export function pickup(s: Synth, t: number, o: SfxOpts, type: ItemType): void {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.16);
  const step = 0.055;
  const arp = (notes: number[], inst: 'chip' | 'bell' | 'blip', d = 0.13, pk = 0.55) => notes.forEach((m, i) => {
    const tt = t + i * step;
    if (inst === 'chip') chip(v, tt, N(m, o), d, pk);
    else if (inst === 'bell') bell(v, tt, N(m, o), d * 2, pk);
    else blip(v, tt, N(m, o), d, pk);
  });
  switch (type) {
    case ItemType.Bomb: arp([76, 79, 84], 'blip'); bell(v, t + 3 * step, N(88, o), 0.3, 0.4); break;
    case ItemType.Fire: arp([79, 83, 86, 91], 'chip', 0.1, 0.45); noiseHit(v, t, 'highpass', 4000, 0.7, 0.1, 0.12); break;
    case ItemType.Speed: {
      const amp = v.env(t, 0.5, 0.005, 0.2);
      const a = v.osc('triangle', N(72, o), t, t + 0.25, amp);
      sweep(a.frequency, t, N(72, o), N(96, o), 0.16);
      bell(v, t + 0.16, N(96, o), 0.3, 0.4);
      break;
    }
    case ItemType.Kick: arp([72, 79], 'chip', 0.1, 0.5); blip(v, t + 0.12, N(84, o), 0.14, 0.5); break;
    case ItemType.Needle: arp([91, 96, 103], 'bell', 0.1, 0.45); break;
    case ItemType.Shield: arp([76, 81, 84, 88], 'bell', 0.14, 0.4); shimmerInto(v, t + 0.1, o, 0.15); break;
    case ItemType.MaxFire:
      arp([72, 76, 79, 84, 88, 91, 96], 'chip', 0.09, 0.45);
      bell(v, t + 7 * step, N(96, o), 0.6, 0.5);
      noiseHit(v, t + 7 * step, 'highpass', 5000, 0.7, 0.14, 0.4);
      break;
    case ItemType.Curse: {
      notes3(v, t, o);
      break;
    }
    default: arp([79, 84], 'blip');
  }
}

function notes3(v: Voice, t: number, o: SfxOpts): void {
  [75, 71, 66].forEach((m, i) => {
    const tt = t + i * 0.09;
    const amp = v.env(tt, 0.45, 0.005, 0.16);
    const a = v.osc('triangle', N(m, o), tt, tt + 0.2, amp);
    v.lfo(a.frequency, 11, 18, tt, tt + 0.2);
  });
}

function shimmerInto(v: Voice, t: number, o: SfxOpts, peak: number): void {
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.12);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  v.lfo(amp.gain, 13, peak * 0.5, t, t + 0.7);
  for (const [m, d] of [[96, -6], [100, 5], [103, -3], [108, 7]] as const) {
    const o2 = v.osc('sine', N(m, o), t, t + 0.72, amp, d);
    o2.frequency.exponentialRampToValueAtTime(N(m, o) * 1.06, t + 0.7);
  }
}

/** Item burned by a blast: sizzle. */
export const itemBurn: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.22 * o.vol, o.pan, 0.05);
  const amp = v.env(t, 0.7, 0.01, 0.35);
  const f = v.filter('highpass', 3200, 0.7, amp);
  v.noise(t, t + 0.4, f);
  v.lfo(amp.gain, 31, 0.5, t, t + 0.4, 'square');
  const a2 = v.env(t, 0.3, 0.005, 0.2);
  const so = v.osc('sine', 1300 * o.pitch, t, t + 0.25, a2);
  sweep(so.frequency, t, 1300 * o.pitch, 300 * o.pitch, 0.2);
};

/** Trapped in a jelly bubble: gloopy bubbles. */
export const trap: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.14);
  const lp = v.env(t, 0.35, 0.02, 0.4);
  const f = v.filter('lowpass', 500, 2, lp);
  v.noise(t, t + 0.45, f);
  bloop(v, t, 180 * o.pitch, 0.18, 0.9);
  bloop(v, t + 0.12, 260 * o.pitch, 0.14, 0.7);
  bloop(v, t + 0.22, 220 * o.pitch, 0.2, 0.6);
  const amp = v.env(t + 0.05, 0.5, 0.02, 0.5);
  const w = v.osc('sine', 300 * o.pitch, t, t + 0.6, amp);
  v.lfo(w.frequency, 9, 40 * o.pitch, t, t + 0.6);
};

/** Rescue: happy chime. */
export const rescue: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.22);
  bloop(v, t, 500 * o.pitch, 0.05, 0.6);
  [84, 88, 91, 96].forEach((m, i) => bell(v, t + 0.04 + i * 0.06, N(m, o), 0.45, 0.6, 2, 1.1));
  shimmerInto(v, t + 0.2, o, 0.15);
};

/** Bubble pop + sad slide. */
export const popOut: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.14);
  const amp = v.env(t, 1, 0.001, 0.04);
  const a = v.osc('sine', 420 * o.pitch, t, t + 0.06, amp);
  sweep(a.frequency, t, 420 * o.pitch, 1700 * o.pitch, 0.03);
  noiseHit(v, t, 'bandpass', 2500, 1, 0.7, 0.03, 0.001);
  for (let i = 0; i < 3; i++) drop(v, t + rand(0.03, 0.12), rand(900, 1600), 0.1);
  const tt = t + 0.12;
  const sa = v.gain(0);
  perc(sa.gain, tt, 0.45, 0.02, 0.65);
  const lp = v.filter('lowpass', 1800, 0.8, sa);
  const sl = v.osc('triangle', 660 * o.pitch, tt, tt + 0.75, lp);
  sweep(sl.frequency, tt, 660 * o.pitch, 190 * o.pitch, 0.6);
  v.lfo(sl.frequency, 7, 14, tt, tt + 0.75);
};

/** Bomb kick: thwack + sliding swish. */
export const kick: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.5 * o.vol, o.pan, 0.06);
  noiseHit(v, t, 'lowpass', 1800, 1, 0.8, 0.04);
  const k = v.env(t, 0.8, 0.002, 0.1);
  const ko = v.osc('sine', 220 * o.pitch, t, t + 0.14, k);
  sweep(ko.frequency, t, 220 * o.pitch, 80 * o.pitch, 0.08);
  const amp = v.gain(0);
  amp.gain.setValueAtTime(0.0001, t + 0.03);
  amp.gain.linearRampToValueAtTime(0.35, t + 0.08);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  const bp = v.filter('bandpass', 800, 2, amp);
  sweep(bp.frequency, t + 0.03, 1400, 500, 0.35);
  v.noise(t + 0.03, t + 0.42, bp);
};

/** Needle: pin pop + little rising sparkle. */
export const needle: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.36 * o.vol, o.pan, 0.14);
  noiseHit(v, t, 'highpass', 6000, 0.8, 0.6, 0.012, 0.0005);
  const amp = v.env(t, 0.8, 0.001, 0.05);
  const a = v.osc('sine', 600 * o.pitch, t, t + 0.07, amp);
  sweep(a.frequency, t, 600 * o.pitch, 2200 * o.pitch, 0.04);
  [91, 96].forEach((m, i) => bell(v, t + 0.06 + i * 0.06, N(m, o), 0.25, 0.4));
};

/** Shield: shimmer. */
export const shield: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.25);
  shimmerInto(v, t, o, 0.32);
  const amp = v.env(t, 0.3, 0.08, 0.5);
  const a = v.osc('triangle', N(72, o), t, t + 0.65, amp);
  sweep(a.frequency, t, N(72, o), N(84, o), 0.3);
};

/** Curse: wobbly descending warble. */
export const curse: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.3 * o.vol, o.pan, 0.18);
  const amp = v.gain(0);
  perc(amp.gain, t, 0.55, 0.03, 0.7);
  const lp = v.filter('lowpass', 1600, 3, amp);
  const a = v.osc('sawtooth', N(70, o), t, t + 0.8, lp);
  sweep(a.frequency, t, N(70, o), N(58, o), 0.7);
  v.lfo(a.frequency, 7, 25, t, t + 0.8);
  const b = v.osc('triangle', N(63, o), t, t + 0.8, amp);
  sweep(b.frequency, t, N(63, o), N(51, o), 0.7);
  v.lfo(b.frequency, 5, 12, t, t + 0.8);
};

/** Sudden-death stone block landing: heavy thud + gravel. */
export const block: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.42 * o.vol, o.pan, 0.1);
  const th = v.env(t, 1, 0.002, 0.3);
  const a = v.osc('sine', 90 * o.pitch, t, t + 0.4, th);
  sweep(a.frequency, t, 95 * o.pitch, 42 * o.pitch, 0.22);
  noiseHit(v, t, 'lowpass', 900, 1, 0.6, 0.12);
  for (let i = 0; i < 4; i++) noiseHit(v, t + rand(0.03, 0.18), 'bandpass', rand(1200, 2600), 2.5, rand(0.08, 0.18), 0.03);
};

/** Hurry-up alarm: alternating two-tone siren, three cycles. */
export const hurry: SfxFn = (s, t, o) => {
  const v = new Voice(s, 0.38 * o.vol, o.pan, 0.15);
  for (let i = 0; i < 6; i++) {
    const tt = t + i * 0.16;
    const m = i % 2 ? 81 : 86;
    chip(v, tt, N(m, o), 0.13, 0.6, 2400);
  }
  bell(v, t + 0.96, N(93, o), 0.5, 0.4);
};
