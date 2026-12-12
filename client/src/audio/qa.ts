// Offline QA: render music and sfx through the real master chain in an OfflineAudioContext
// and measure peak / RMS, so levels can be verified without listening.
import { ItemType } from '../../../shared/types';
import type { SfxName } from '../contracts';
import { SongPlayer } from './music';
import { SONGS, type SongName } from './songs';
import { buildGraph, type Graph } from './synth';
import * as fx from './sfx';

export interface Level {
  name: string;
  seconds: number;
  peak: number;     // after compressor + limiter (what the speakers get)
  rms: number;
  rawPeak: number;  // before dynamics (headroom indicator)
  ms: number;       // render time
}

const SR = 44100;

async function render(seconds: number, raw: boolean, build: (g: Graph) => void): Promise<{ peak: number; rms: number }> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const g = buildGraph(ctx, 1, 1, raw); // worst case: both sliders at max
  build(g);
  const buf = await ctx.startRendering();
  let peak = 0, sum = 0, n = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > peak) peak = a;
      sum += d[i] * d[i];
    }
    n += d.length;
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)) };
}

async function measure(name: string, seconds: number, build: (g: Graph) => void): Promise<Level> {
  const t = performance.now();
  const a = await render(seconds, false, build);
  const ms = performance.now() - t;
  const b = await render(seconds, true, build);
  return { name, seconds, peak: a.peak, rms: a.rms, rawPeak: b.peak, ms };
}

export function measureTrack(name: SongName, seconds = 8): Promise<Level> {
  return measure('music:' + name, seconds, g => {
    const p = new SongPlayer(g.music, SONGS[name]);
    p.start(0.05);
    p.scheduleUntil(seconds);
  });
}

const O = { vol: 1, pan: 0, pitch: 1 };
/** Sfx start 0.6 s into the render: Chrome's compressor/limiter starts in a gain-reduced state
 *  and needs a moment to settle, which a realtime context (running for a while) never shows. */
const T = 0.6;

/** Every sound effect as a named offline builder. */
export const SFX_CASES: Record<string, { seconds: number; build: (g: Graph) => void }> = {};
for (const n of Object.keys(fx.UI_SFX) as SfxName[]) {
  SFX_CASES['ui:' + n] = { seconds: 2.2, build: g => fx.UI_SFX[n](g.sfx, T, O) };
}
Object.assign(SFX_CASES, {
  'game:bomb': { seconds: 1, build: (g: Graph) => { fx.plop(g.sfx, T, O); fx.fuse(g.sfx, T + 0.08, O); } },
  'game:boom r1': { seconds: 1.6, build: (g: Graph) => fx.boom(g.sfx, T, O, 0) },
  'game:boom r8': { seconds: 1.8, build: (g: Graph) => fx.boom(g.sfx, T, O, 1) },
  'game:boom chain x3 (engine gain share)': {
    seconds: 1.8,
    build: (g: Graph) => {
      const share = 1 / Math.sqrt(3);
      fx.boom(g.sfx, T, { vol: 0.95 * share, pan: -0.5, pitch: 1.05 }, 1);
      fx.boom(g.sfx, T + 0.02, { vol: 0.95 * share, pan: 0, pitch: 0.95 }, 0.7);
      fx.boom(g.sfx, T + 0.045, { vol: 0.95 * share, pan: 0.5, pitch: 1 }, 0.5);
    },
  },
  'game:boom worst (3 max, same instant, no share)': {
    seconds: 1.8,
    build: (g: Graph) => { for (let i = 0; i < 3; i++) fx.boom(g.sfx, T, O, 1); },
  },
  'mix: menu music + boom chain + crates + pickup': {
    seconds: 2.4,
    build: (g: Graph) => {
      const p = new SongPlayer(g.music, SONGS.menu);
      p.start(0.05);
      p.scheduleUntil(3);
      const share = 1 / Math.sqrt(3);
      for (let i = 0; i < 3; i++) fx.boom(g.sfx, T + i * 0.02, { vol: 0.95 * share, pan: i - 1, pitch: 1 }, 1);
      for (let i = 0; i < 3; i++) fx.crate(g.sfx, T + 0.02 + i * 0.025, { vol: 0.75, pan: 0, pitch: 1 });
      fx.pickup(g.sfx, T + 0.1, O, ItemType.MaxFire);
      fx.plop(g.sfx, T + 0.3, O);
    },
  },
  'game:crate': { seconds: 1, build: (g: Graph) => fx.crate(g.sfx, T, O) },
  'game:bush': { seconds: 1, build: (g: Graph) => fx.bush(g.sfx, T, O) },
  'game:itemBurn': { seconds: 1, build: (g: Graph) => fx.itemBurn(g.sfx, T, O) },
  'game:trap': { seconds: 1.4, build: (g: Graph) => fx.trap(g.sfx, T, O) },
  'game:rescue': { seconds: 1.6, build: (g: Graph) => fx.rescue(g.sfx, T, O) },
  'game:pop': { seconds: 1.6, build: (g: Graph) => fx.popOut(g.sfx, T, O) },
  'game:kick': { seconds: 1, build: (g: Graph) => fx.kick(g.sfx, T, O) },
  'game:needle': { seconds: 1.2, build: (g: Graph) => fx.needle(g.sfx, T, O) },
  'game:shield': { seconds: 1.4, build: (g: Graph) => fx.shield(g.sfx, T, O) },
  'game:curse': { seconds: 1.4, build: (g: Graph) => fx.curse(g.sfx, T, O) },
  'game:block': { seconds: 1.2, build: (g: Graph) => fx.block(g.sfx, T, O) },
  'game:hurry': { seconds: 2, build: (g: Graph) => fx.hurry(g.sfx, T, O) },
});
for (const [k, v] of Object.entries(ItemType)) {
  if (typeof v !== 'number') continue;
  SFX_CASES['item:' + k] = { seconds: 1.4, build: (g: Graph) => fx.pickup(g.sfx, T, O, v as ItemType) };
}

export function measureSfx(name: string): Promise<Level> {
  const c = SFX_CASES[name];
  return measure(name, c.seconds + T, c.build);
}

export const fmt = (l: Level): string =>
  `${l.name.padEnd(46)} peak ${l.peak.toFixed(3)}  rms ${l.rms.toFixed(4)}  (${(20 * Math.log10(l.rms || 1e-9)).toFixed(1)} dBFS)  rawPeak ${l.rawPeak.toFixed(3)}  render ${l.ms.toFixed(0)} ms`;

/** Pass = audible and never near clipping. */
export const ok = (l: Level): boolean => l.peak < 0.95 && l.peak > 0.02 && l.rms > 0.002;
