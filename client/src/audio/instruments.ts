// Music instruments: one cohesive palette (FM bells, plucks, soft chip leads, marimba,
// breathy flute, warm pads, soft bass, light drums from noise and oscillators).
import { Voice, ahr, mtof, perc, sweep, type Synth } from './synth';

export type Inst = 'pluck' | 'chip' | 'bell' | 'glock' | 'toy' | 'marimba' | 'flute';

export function note(s: Synth, inst: Inst, t: number, midi: number, dur: number, vel: number, pan = 0, verb = 0.2): void {
  const f = mtof(midi);
  const v = new Voice(s, vel, pan, verb);
  switch (inst) {
    case 'pluck': {
      // brightness decays faster than the body: square partials on a shorter envelope
      // (static filter, no per-sample coefficient automation -> cheap)
      const lp = v.filter('lowpass', Math.min(9000, f * 6), 0.7);
      const amp = v.env(t, 1, 0.003, dur + 0.18, v.out);
      v.osc('triangle', f, t, t + dur + 0.22, amp);
      v.osc('square', f, t, t + 0.16, v.env(t, 0.3, 0.002, 0.12, lp), 6);
      break;
    }
    case 'chip': {
      const lp = v.filter('lowpass', Math.min(9000, f * 5), 0.7);
      const amp = v.gain(0, lp);
      ahr(amp.gain, t, 0.55, 0.006, Math.max(0.01, dur - 0.04), 0.09);
      const o = v.osc('square', f, t, t + dur + 0.12, amp);
      if (dur > 0.25) v.lfo(o.frequency, 5.5, f * 0.006, t + 0.15, t + dur + 0.12);
      v.osc('triangle', f, t, t + dur + 0.12, v.gain(0.6, amp));
      break;
    }
    case 'bell': {
      const d = Math.max(0.5, dur * 1.8);
      const amp = v.env(t, 0.8, 0.003, d);
      const c = v.osc('sine', f, t, t + d + 0.05, amp);
      const mg = v.gain(0, c.frequency);
      perc(mg.gain, t, f * 1.3, 0.002, d * 0.4);
      v.osc('sine', f * 3.5, t, t + d * 0.6, mg);
      break;
    }
    case 'glock': {
      const d = Math.max(0.9, dur * 2.2);
      const amp = v.env(t, 0.7, 0.002, d);
      v.osc('sine', f, t, t + d + 0.05, amp);
      const hi = v.env(t, 0.25, 0.001, d * 0.3);
      v.osc('sine', f * 2.76, t, t + d * 0.35, hi);
      v.osc('sine', f * 5.4, t, t + 0.12, v.env(t, 0.08, 0.001, 0.08));
      break;
    }
    case 'toy': {
      const d = Math.max(0.3, dur * 1.2);
      const amp = v.env(t, 0.75, 0.002, d);
      const c = v.osc('sine', f, t, t + d + 0.05, amp);
      const mg = v.gain(0, c.frequency);
      perc(mg.gain, t, f * 0.9, 0.001, 0.12);
      v.osc('sine', f * 7, t, t + 0.2, mg);
      v.osc('triangle', f, t, t + d + 0.05, v.gain(0.3, amp));
      break;
    }
    case 'marimba': {
      const d = Math.min(0.55, 0.25 + dur * 0.4);
      const amp = v.env(t, 0.9, 0.002, d);
      v.osc('sine', f, t, t + d + 0.05, amp);
      const ov = v.env(t, 0.35, 0.001, 0.07);
      v.osc('sine', f * 3.93, t, t + 0.1, ov);
      const ck = v.env(t, 0.12, 0.001, 0.012);
      v.noise(t, t + 0.03, v.filter('lowpass', 2500, 0.7, ck));
      break;
    }
    case 'flute': {
      const lp = v.filter('lowpass', Math.min(8000, f * 4), 0.6);
      const amp = v.gain(0, lp);
      ahr(amp.gain, t, 0.7, 0.05, Math.max(0.01, dur - 0.06), 0.14);
      const o = v.osc('sine', f, t, t + dur + 0.25, amp);
      v.osc('triangle', f, t, t + dur + 0.25, v.gain(0.35, amp));
      if (dur > 0.3) v.lfo(o.frequency, 5, f * 0.005, t + 0.2, t + dur + 0.2);
      const br = v.gain(0);
      ahr(br.gain, t, 0.06, 0.03, Math.max(0.01, dur - 0.1), 0.1);
      v.noise(t, t + dur + 0.2, v.filter('bandpass', f * 2, 2, br));
      break;
    }
  }
}

export function bassNote(s: Synth, kind: 'soft' | 'pluck', t: number, midi: number, dur: number, vel: number): void {
  const f = mtof(midi);
  const v = new Voice(s, vel, 0, 0);
  if (kind === 'soft') {
    const lp = v.filter('lowpass', 700, 0.7);
    const amp = v.gain(0, lp);
    ahr(amp.gain, t, 1, 0.008, Math.max(0.01, dur - 0.05), 0.08);
    v.osc('sine', f, t, t + dur + 0.1, amp);
    v.osc('triangle', f * 2, t, t + dur + 0.1, v.gain(0.3, amp));
  } else {
    const amp = v.gain(0);
    ahr(amp.gain, t, 1, 0.004, Math.max(0.01, dur - 0.05), 0.07);
    v.osc('triangle', f, t, t + dur + 0.1, amp);
    // short bright "pick" on top (static lowpass)
    const lp = v.filter('lowpass', 1200, 1.2, amp);
    v.osc('sawtooth', f, t, t + 0.14, v.env(t, 0.5, 0.002, 0.1, lp));
  }
}

/** Warm pad: two detuned saws per note through a soft lowpass, slow attack. */
export function pad(s: Synth, t: number, midis: number[], dur: number, vel: number, bright = 1400): void {
  const v = new Voice(s, vel, 0, 0.45);
  const lp = v.filter('lowpass', bright, 0.5);
  const amp = v.gain(0, lp);
  const a = Math.min(0.35, dur * 0.3);
  ahr(amp.gain, t, 1, a, Math.max(0.01, dur - a - 0.1), 0.45);
  for (const m of midis) {
    const f = mtof(m);
    v.osc('sawtooth', f, t, t + dur + 0.55, amp, -7);
    v.osc('sawtooth', f, t, t + dur + 0.55, amp, 7);
  }
}

export type DrumKind = 'kick' | 'snare' | 'clap' | 'rim' | 'hat' | 'shaker' | 'wood' | 'tom';

// Drums are synthesized once per context into small AudioBuffers with plain JS DSP
// (oscillators, noise and biquad filters computed sample by sample), then each hit is a
// single buffer source. Far cheaper than building a node graph for every hi-hat.
const drumCache = new WeakMap<BaseAudioContext, Map<DrumKind, AudioBuffer>>();

/** Tiny RBJ biquad, in place. */
function biquad(x: Float32Array, type: 'lp' | 'hp' | 'bp', f: number, q: number, sr: number): void {
  const w = (2 * Math.PI * f) / sr, cw = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    x[i] = y0;
  }
}

function makeDrum(ctx: BaseAudioContext, kind: DrumKind): AudioBuffer {
  const sr = ctx.sampleRate;
  const lenS = { kick: 0.32, snare: 0.26, clap: 0.26, rim: 0.08, hat: 0.07, shaker: 0.1, wood: 0.09, tom: 0.3 }[kind];
  const n = Math.ceil(lenS * sr);
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  let seed = 22222 + kind.length * 7919;
  const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
  const noise = (): Float32Array => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd(); return a; };
  const atk = (t: number, a: number): number => (t < a ? t / a : 1);
  // swept sine helper: f(t) = f1 + (f0 - f1) * exp(-t / tau)
  const sweepSine = (f0: number, f1: number, tau: number, ampTau: number, peak: number, wave: 'sin' | 'tri' = 'sin'): void => {
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (f1 + (f0 - f1) * Math.exp(-t / tau)) / sr;
      const p = ph - Math.floor(ph);
      const osc = wave === 'sin' ? Math.sin(2 * Math.PI * p) : 1 - 4 * Math.abs(p - 0.5);
      d[i] += osc * peak * Math.exp(-t / ampTau) * atk(t, 0.0015);
    }
  };
  const addNoise = (type: 'lp' | 'hp' | 'bp', f: number, q: number, env: (t: number) => number, peak: number): void => {
    const z = noise();
    biquad(z, type, f, q, sr);
    if (type === 'bp') biquad(z, type, f, q, sr);
    for (let i = 0; i < n; i++) d[i] += z[i] * peak * env(i / sr);
  };
  switch (kind) {
    case 'kick':
      sweepSine(165, 45, 0.03, 0.075, 1);
      addNoise('lp', 1500, 0.7, t => Math.exp(-t / 0.004), 0.3);
      break;
    case 'snare':
      addNoise('bp', 2200, 0.8, t => Math.exp(-t / 0.045) * atk(t, 0.002), 2.2);
      sweepSine(240, 160, 0.03, 0.03, 0.5, 'tri');
      break;
    case 'clap':
      addNoise('bp', 1500, 1.4, t => {
        const b = (t0: number, k: number, tau: number): number => (t >= t0 ? k * Math.exp(-(t - t0) / tau) : 0);
        return b(0, 0.6, 0.004) + b(0.011, 0.6, 0.004) + b(0.022, 1, 0.04);
      }, 2.6);
      break;
    case 'rim':
      sweepSine(820, 820, 1, 0.012, 0.8, 'tri');
      addNoise('hp', 3000, 0.7, t => Math.exp(-t / 0.003), 0.4);
      break;
    case 'hat':
      addNoise('hp', 7500, 0.7, t => Math.exp(-t / 0.011), 1);
      break;
    case 'shaker':
      addNoise('bp', 5200, 1.2, t => atk(t, 0.012) * Math.exp(-Math.max(0, t - 0.012) / 0.016), 2.2);
      break;
    case 'wood':
      sweepSine(1150, 950, 0.012, 0.016, 0.9);
      break;
    case 'tom':
      sweepSine(230, 120, 0.06, 0.065, 1);
      break;
  }
  // fade the last 5 ms to avoid a click
  const f = Math.floor(sr * 0.005);
  for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
  return buf;
}

export function drumBuffer(ctx: BaseAudioContext, kind: DrumKind): AudioBuffer {
  let m = drumCache.get(ctx);
  if (!m) drumCache.set(ctx, (m = new Map()));
  let b = m.get(kind);
  if (!b) m.set(kind, (b = makeDrum(ctx, kind)));
  return b;
}

export function drum(s: Synth, kind: DrumKind, t: number, vel: number, pan = 0): void {
  const v = new Voice(s, vel, pan, kind === 'kick' ? 0 : 0.12);
  v.buffer(drumBuffer(s.ctx, kind), t);
}
