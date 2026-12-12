// Small step sequencer. A SongPlayer schedules sixteenth-note steps into any context
// (realtime with a lookahead timer, or an OfflineAudioContext for QA rendering).
import { bassNote, drum, note, pad, type DrumKind } from './instruments';
import type { Section, Song } from './songs';
import type { Synth } from './synth';

interface MelNote { step: number; deg: number; len: number }
interface Bar {
  chord: number;
  notes: MelNote[];
  sec: Section;
  last: boolean;   // last bar of its section (drum fill)
  final: boolean;  // last bar of a non-looping song
}

function parseBar(s: string): MelNote[] {
  const toks = s.trim().split(/\s+/);
  const unit = toks.length >= 16 ? 1 : 2;
  const out: MelNote[] = [];
  let cur: MelNote | null = null;
  toks.forEach((tok, i) => {
    if (tok === '-') { if (cur) cur.len += unit; return; }
    cur = null;
    if (tok === '.') return;
    const deg = Number(tok);
    if (!Number.isFinite(deg)) return;
    cur = { step: i * unit, deg, len: unit };
    out.push(cur);
  });
  return out;
}

function flatten(song: Song): Bar[] {
  const bars: Bar[] = [];
  for (const name of song.order) {
    const sec = song.sections[name];
    if (!sec) continue;
    sec.chords.forEach((chord, i) => {
      bars.push({ chord, notes: parseBar(sec.mel[i] ?? ''), sec, last: i === sec.chords.length - 1, final: false });
    });
  }
  if (!song.loop && bars.length) bars[bars.length - 1].final = true;
  return bars;
}

const lvl = (c: string | undefined): number => (c === 'x' ? 1 : c === 'o' ? 0.5 : 0);

export class SongPlayer {
  readonly song: Song;
  private bars: Bar[];
  private stepDur: number;
  private t0 = 0;
  private n = 0;            // next step index to schedule
  private totalSteps: number;
  done = false;

  constructor(private s: Synth, song: Song) {
    this.song = song;
    this.bars = flatten(song);
    this.stepDur = 60 / song.bpm / 4;
    this.totalSteps = this.bars.length * 16;
  }

  /** Song length in seconds for one pass (plus tail for stingers). */
  get length(): number { return this.totalSteps * this.stepDur + (this.song.tail ?? 0); }

  start(t: number): void { this.t0 = t; this.n = 0; this.done = false; }

  /** Schedule every step whose start time is before `until`. */
  scheduleUntil(until: number): void {
    while (!this.done) {
      const t = this.t0 + this.n * this.stepDur;
      if (t >= until) break;
      if (!this.song.loop && this.n >= this.totalSteps) { this.done = true; break; }
      this.step(this.n, t);
      this.n++;
    }
  }

  private deg(d: number): number {
    const sc = this.song.scale;
    const o = Math.floor(d / 7);
    const i = ((d % 7) + 7) % 7;
    return this.song.root + o * 12 + sc[i];
  }

  private step(n: number, tBase: number): void {
    const song = this.song;
    const s = this.s;
    const sd = this.stepDur;
    const bar = this.bars[Math.floor(n / 16) % this.bars.length];
    const st = n % 16;
    const t = tBase + (st % 2 === 1 ? (song.swing ?? 0) * sd : 0);
    const sec = bar.sec;
    const c = bar.chord;
    const barDur = 16 * sd;

    // pad: one chord per bar, close voicing folded around the root
    if (st === 0 && (sec.pad ?? true) && song.padVel > 0) {
      const degs = [c, c + 2, c + 4];
      if (song.padSeventh) degs.push(c + 6);
      const lo = song.root - 10;
      const midis = degs.map(d => {
        let m = this.deg(d) - 12;
        while (m < lo) m += 12;
        while (m >= lo + 12) m -= 12;
        return m;
      });
      pad(s, t, midis, bar.final ? barDur + (song.tail ?? 0) * 0.6 : barDur, song.padVel, song.padBright ?? 1400);
    }

    // bass
    if (sec.bass ?? true) {
      const ch = song.bassPat[st];
      const off = ch === 'r' ? 0 : ch === 'f' ? 4 : ch === 't' ? 2 : ch === 'o' ? 7 : -1;
      if (off >= 0 && !(bar.final && st > 0)) {
        let len = 1;
        while (st + len < 16 && song.bassPat[st + len] === '-') len++;
        // fold the chord root low, then add the interval to the requested chord tone
        const rootM = normBass(this.deg(c) + song.bassOct, song.root + song.bassOct);
        const m = rootM + (this.deg(c + off) - this.deg(c));
        bassNote(s, song.bass, t, m, bar.final ? barDur * 0.9 : len * sd * 0.92, song.bassVel);
      }
    }

    // melody (+ optional doubling)
    for (const nt of bar.notes) {
      if (nt.step !== st) continue;
      const m = this.deg(nt.deg);
      const dur = bar.final && nt.step === 0 ? barDur * 0.8 : nt.len * sd * 0.92;
      note(s, song.lead, t, m, dur, song.leadVel, -0.08, 0.22);
      if (sec.dbl && song.counter) {
        // double an octave up, but never into the shrill top register
        const cm = m + 12 <= 93 ? m + 12 : m;
        note(s, song.counter, t + 0.004, cm, dur, song.counterVel ?? 0.07, 0.25, 0.3);
      }
    }

    // arpeggio
    if (sec.arp && !bar.final) {
      const idx = song.arpPat[st];
      if (idx >= 0) {
        const tones = [c, c + 2, c + 4, c + 7, c + 9];
        const m = this.deg(tones[idx % tones.length]) + song.arpOct;
        note(s, song.arpInst, t, m, sd * 1.5, song.arpVel, st % 4 < 2 ? 0.35 : -0.35, 0.3);
      }
    }

    // drums
    const level = sec.drums ?? 2;
    if (level > 0 && !(bar.final && st > 0)) {
      const kit = song.kit;
      const kv = kit.vol ?? 1;
      const fill = level === 2 && bar.last && st >= 12;
      const k = lvl(kit.k[st]);
      if (k && (level === 2 || st % 4 === 0)) drum(s, 'kick', t, 0.5 * k * kv);
      if (level === 2) {
        const sn = fill ? (st % 2 === 0 || st === 15 ? 0.5 + (st - 12) * 0.12 : 0) : lvl(kit.s[st]);
        if (sn) drum(s, kit.sKind ?? 'snare', t, 0.26 * sn * kv, 0.05);
      }
      const h = lvl(kit.h[st]);
      if (h) drum(s, kit.hKind ?? 'hat', t, (level === 2 ? 0.1 : 0.07) * h * kv, 0.25);
      if (kit.p) {
        const p = lvl(kit.p[st]);
        if (p) drum(s, kit.pKind ?? ('shaker' as DrumKind), t, (kit.pKind === 'tom' ? 0.18 : kit.pKind === 'wood' ? 0.09 : 0.07) * p * kv, -0.3);
      }
    }
  }
}

/** Fold a bass note into [base-2, base+10) so the line stays low and smooth. */
function normBass(m: number, base: number): number {
  while (m < base - 2) m += 12;
  while (m >= base + 10) m -= 12;
  return m;
}
