// Low-level WebAudio building blocks shared by sfx and music.
// Everything takes a `Synth` (context + destinations) so the exact same code can
// render into a realtime AudioContext or an OfflineAudioContext (used by the QA page).

export interface Synth {
  ctx: BaseAudioContext;
  /** Dry destination (a bus). */
  dest: AudioNode;
  /** Reverb send input. */
  send: AudioNode;
}

type Dest = AudioNode | AudioParam;
/** connect() with a node-or-param destination. */
export function link(a: AudioNode, b: Dest): void {
  if (b instanceof AudioParam) a.connect(b);
  else a.connect(b);
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
export const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
/** 2 s of mono white noise, cached per context. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = (seed / 4294967296) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

/** Generated stereo reverb impulse: decaying, slightly darkened noise with a short pre-delay. */
export function makeImpulse(ctx: BaseAudioContext, seconds = 2.2, decay = 3.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  const pre = Math.floor(rate * 0.012);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let seed = ch ? 987654321 : 192837465;
    let lp = 0;
    for (let i = pre; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (seed / 4294967296) * 2 - 1;
      const k = (i - pre) / (len - pre);
      // the tail gets darker over time (one-pole lowpass with closing coefficient)
      const c = 0.55 + 0.4 * k;
      lp = lp * c + n * (1 - c);
      d[i] = lp * Math.pow(1 - k, decay) * 1.6;
    }
  }
  return buf;
}

/** Perc envelope on a param: silent -> peak in `a` s -> exponential decay over `d` s. */
export function perc(p: AudioParam, t: number, peak: number, a: number, d: number): void {
  p.cancelScheduledValues(t);
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.exponentialRampToValueAtTime(0.0001, t + a + d);
}

/** Attack / hold / release envelope (for sustained notes). */
export function ahr(p: AudioParam, t: number, peak: number, a: number, hold: number, r: number): void {
  p.cancelScheduledValues(t);
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setValueAtTime(peak, t + a + hold);
  p.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
}

/** Exponential sweep of a param (frequency etc). */
export function sweep(p: AudioParam, t: number, from: number, to: number, d: number): void {
  p.setValueAtTime(from, t);
  p.exponentialRampToValueAtTime(Math.max(1e-4, to), t + d);
}

/**
 * A disposable voice: an output gain (with optional pan and reverb send) plus helpers
 * that create sources/filters/gains wired toward it. When every source has ended the
 * whole sub-graph is disconnected so nothing lingers in the graph.
 */
export class Voice {
  readonly ctx: BaseAudioContext;
  readonly out: GainNode;
  private nodes: AudioNode[] = [];
  private live = 0;

  constructor(s: Synth, gain: number, pan = 0, verb = 0) {
    const ctx = (this.ctx = s.ctx);
    this.out = ctx.createGain();
    this.out.gain.value = gain;
    this.nodes.push(this.out);
    let last: AudioNode = this.out;
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      this.out.connect(p);
      this.nodes.push(p);
      last = p;
    }
    last.connect(s.dest);
    if (verb > 0) {
      const sg = ctx.createGain();
      sg.gain.value = verb;
      last.connect(sg);
      sg.connect(s.send);
      this.nodes.push(sg);
    }
  }

  private track<T extends AudioScheduledSourceNode>(src: T): T {
    this.nodes.push(src);
    this.live++;
    src.onended = () => {
      if (--this.live <= 0) {
        for (const n of this.nodes) {
          try { n.disconnect(); } catch { /* already gone */ }
        }
        this.nodes.length = 0;
      }
    };
    return src;
  }

  gain(v: number, dest: Dest = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    link(g, dest);
    this.nodes.push(g);
    return g;
  }

  filter(type: BiquadFilterType, freq: number, q = 0.7, dest: Dest = this.out): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    link(f, dest);
    this.nodes.push(f);
    return f;
  }

  osc(type: OscillatorType, freq: number, t0: number, t1: number, dest: Dest = this.out, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (detune) o.detune.value = detune;
    link(o, dest);
    o.start(t0);
    o.stop(t1);
    return this.track(o);
  }

  noise(t0: number, t1: number, dest: Dest = this.out, rate = 1): AudioBufferSourceNode {
    const b = this.ctx.createBufferSource();
    b.buffer = noiseBuffer(this.ctx);
    b.loop = true;
    b.playbackRate.value = rate;
    link(b, dest);
    b.start(t0, Math.random() * 1.5);
    b.stop(t1);
    return this.track(b);
  }

  /** Play a buffer once. */
  buffer(buf: AudioBuffer, t: number, dest: Dest = this.out, rate = 1): AudioBufferSourceNode {
    const b = this.ctx.createBufferSource();
    b.buffer = buf;
    b.playbackRate.value = rate;
    link(b, dest);
    b.start(t);
    return this.track(b);
  }

  /** Gain node with a perc envelope, connected to dest. */
  env(t: number, peak: number, a: number, d: number, dest: Dest = this.out): GainNode {
    const g = this.gain(0, dest);
    perc(g.gain, t, peak, a, d);
    return g;
  }

  /** Sine LFO added onto a param (vibrato / tremolo). */
  lfo(param: AudioParam, rate: number, depth: number, t0: number, t1: number, type: OscillatorType = 'sine'): OscillatorNode {
    const g = this.ctx.createGain();
    g.gain.value = depth;
    g.connect(param);
    this.nodes.push(g);
    return this.osc(type, rate, t0, t1, g);
  }
}

/** Builds the master chain for any context: buses -> glue compressor -> limiter -> destination. */
export interface Graph {
  ctx: BaseAudioContext;
  master: GainNode;
  musicBus: GainNode;
  sfxBus: GainNode;
  musicSend: GainNode;
  sfxSend: GainNode;
  music: Synth;
  sfx: Synth;
}

/** `raw` bypasses the compressor/limiter (QA: measure headroom before dynamics). */
export function buildGraph(ctx: BaseAudioContext, musicVol: number, sfxVol: number, raw = false): Graph {
  const master = ctx.createGain();
  master.gain.value = 0.9;
  // Music gets a gentle glue compressor of its own (before its volume), so the sfx keep
  // their transients; everything then goes through one fast brick-wall-ish limiter.
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -14;
  glue.knee.value = 12;
  glue.ratio.value = 3;
  glue.attack.value = 0.01;
  glue.release.value = 0.25;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.12;
  const post = ctx.createGain();
  post.gain.value = 0.88;
  if (raw) master.connect(post);
  else {
    master.connect(limiter);
    limiter.connect(post);
  }
  post.connect(ctx.destination);

  const verb = ctx.createConvolver();
  verb.buffer = makeImpulse(ctx);
  const verbIn = ctx.createBiquadFilter();
  verbIn.type = 'highpass';
  verbIn.frequency.value = 220;
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.55;
  verbIn.connect(verb);
  verb.connect(verbOut);
  verbOut.connect(master);

  const musicIn = ctx.createGain();
  const musicBus = ctx.createGain();
  const sfxBus = ctx.createGain();
  const musicSend = ctx.createGain();
  const sfxSend = ctx.createGain();
  if (raw) musicIn.connect(musicBus);
  else {
    musicIn.connect(glue);
    glue.connect(musicBus);
  }
  musicBus.connect(master);
  sfxBus.connect(master);
  musicSend.connect(verbIn);
  sfxSend.connect(verbIn);
  const g: Graph = {
    ctx, master, musicBus, sfxBus, musicSend, sfxSend,
    music: { ctx, dest: musicIn, send: musicSend },
    sfx: { ctx, dest: sfxBus, send: sfxSend },
  };
  setBusVolumes(g, musicVol, sfxVol, 0);
  return g;
}

/** Perceptual-ish volume curve. */
export const volCurve = (v: number): number => {
  const c = clamp(v, 0, 1);
  return c * c;
};

export function setBusVolumes(g: Graph, musicVol: number, sfxVol: number, ramp = 0.05): void {
  const t = g.ctx.currentTime;
  const m = volCurve(musicVol) * 0.6;
  const s = volCurve(sfxVol);
  for (const [node, v] of [[g.musicBus, m], [g.musicSend, m], [g.sfxBus, s], [g.sfxSend, s]] as const) {
    node.gain.cancelScheduledValues(t);
    if (ramp > 0) {
      node.gain.setValueAtTime(node.gain.value, t);
      node.gain.linearRampToValueAtTime(v, t + ramp);
    } else node.gain.setValueAtTime(v, t);
  }
}
