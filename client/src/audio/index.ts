// Blastopia audio: everything is synthesized at runtime with the WebAudio API.
// No audio files. See sfx.ts (effects), instruments.ts + songs.ts + music.ts (music).
import type { AudioAPI, MusicTrack, SfxName } from '../contracts';
import type { GameEvent, GameView } from '../../../shared/types';
import { buildGraph, clamp, rand, setBusVolumes, type Graph, type Synth } from './synth';
import * as fx from './sfx';
import { SongPlayer } from './music';
import { SONGS, type SongName } from './songs';

const LS_MUSIC = 'bl_vol_music';
const LS_SFX = 'bl_vol_sfx';
const THEME_TRACKS: ReadonlySet<string> = new Set(['meadow', 'candy', 'frost', 'temple']);

function loadVol(key: string, def: number): number {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw == null) return def;
    const v = parseFloat(raw);
    return Number.isFinite(v) ? clamp(v, 0, 1) : def;
  } catch { return def; }
}
function saveVol(key: string, v: number): void {
  try { globalThis.localStorage?.setItem(key, String(Math.round(v * 1000) / 1000)); } catch { /* private mode */ }
}

interface Playing {
  name: SongName;
  player: SongPlayer;
  synth: Synth;
  out: GainNode;
  send: GainNode;
  stopAt: number;   // Infinity while active
}

class Engine implements AudioAPI {
  private ctx: AudioContext | null = null;
  private g: Graph | null = null;
  private musicVol = loadVol(LS_MUSIC, 0.6);
  private sfxVol = loadVol(LS_SFX, 0.8);
  private requested: MusicTrack = null;
  private playing: Playing[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = new Map<string, number>();
  private boomTimes: number[] = [];

  // ---------------------------------------------------------- lifecycle
  unlock(): void {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined = globalThis.AudioContext
        ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
      } catch { return; }
      this.g = buildGraph(this.ctx, this.musicVol, this.sfxVol);
      // iOS: play one silent sample inside the gesture
      try {
        const b = this.ctx.createBufferSource();
        b.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        b.connect(this.ctx.destination);
        b.start();
      } catch { /* ignore */ }
      this.timer = setInterval(() => this.tick(), 25);
      const want = this.requested;
      this.requested = null;
      if (want) this.music(want);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  private get ready(): boolean { return !!this.ctx && !!this.g; }
  private now(): number { return this.ctx ? this.ctx.currentTime : 0; }

  /** Simple per-key rate limit (seconds). */
  private allow(key: string, gap: number): boolean {
    const t = performance.now() / 1000;
    const prev = this.last.get(key) ?? -1;
    if (t - prev < gap) return false;
    this.last.set(key, t);
    return true;
  }

  // ---------------------------------------------------------- volume
  setMusicVolume(v: number): void {
    this.musicVol = clamp(Number.isFinite(v) ? v : 0, 0, 1);
    saveVol(LS_MUSIC, this.musicVol);
    if (this.g) setBusVolumes(this.g, this.musicVol, this.sfxVol);
  }
  setSfxVolume(v: number): void {
    this.sfxVol = clamp(Number.isFinite(v) ? v : 0, 0, 1);
    saveVol(LS_SFX, this.sfxVol);
    if (this.g) setBusVolumes(this.g, this.musicVol, this.sfxVol);
  }
  getMusicVolume(): number { return this.musicVol; }
  getSfxVolume(): number { return this.sfxVol; }

  // ---------------------------------------------------------- UI sfx
  sfx(name: SfxName): void {
    if (!this.ready || this.sfxVol <= 0) return;
    const fn = fx.UI_SFX[name];
    if (!fn) return;
    if (!this.allow('ui:' + name, name === 'hover' ? 0.045 : name === 'countdown' ? 0.25 : 0.035)) return;
    fn(this.g!.sfx, this.now() + 0.005, { vol: 1, pan: 0, pitch: 1 });
  }

  // ---------------------------------------------------------- game events
  gameEvents(events: GameEvent[], myId: string | null, view: GameView): void {
    if (!this.ready || this.sfxVol <= 0 || !events.length) return;
    const s = this.g!.sfx;
    const t0 = this.now() + 0.01;
    const w = Math.max(1, view.w || 15);
    const panX = (x: number): number => clamp(((x + 0.5) / w) * 2 - 1, -1, 1) * 0.7;
    const panOf = (id: string): number => {
      const p = view.players.find(pl => pl.id === id);
      return p ? panX(p.x - 0.5) : 0;
    };
    const mine = (...ids: (string | null | undefined)[]): boolean => !!myId && ids.includes(myId);
    const opts = (vol: number, pan: number, me: boolean, pitchVar = 0.03) =>
      ({ vol, pan: me ? pan * 0.4 : pan, pitch: 1 + rand(-pitchVar, pitchVar) });
    const counts: Record<string, number> = {};
    const take = (k: string, max: number): number | null => {
      const c = counts[k] ?? 0;
      if (c >= max) return null;
      counts[k] = c + 1;
      return c;
    };

    // explosions first: voice-limited and gain-shared
    const booms = events.filter((e): e is Extract<GameEvent, { t: 'boom' }> => e.t === 'boom');
    if (booms.length) {
      const nowS = performance.now() / 1000;
      this.boomTimes = this.boomTimes.filter(x => nowS - x < 0.15);
      const budget = Math.max(0, Math.min(3, 5 - this.boomTimes.length));
      booms.sort((a, b) => b.range - a.range);
      const n = Math.min(budget, booms.length);
      const share = 1 / Math.sqrt(Math.max(1, n));
      const extra = Math.min(0.35, (booms.length - n) * 0.08); // big chain -> a bit bigger
      for (let i = 0; i < n; i++) {
        const b = booms[i];
        const size = clamp((b.range - 1) / 7 + extra, 0, 1);
        fx.boom(s, t0 + i * rand(0.012, 0.03), { vol: 0.95 * share, pan: panX(b.x), pitch: rand(0.9, 1.1) }, size);
        this.boomTimes.push(nowS);
      }
    }

    for (const e of events) {
      switch (e.t) {
        case 'bomb': {
          const me = mine(e.owner);
          if (take('bomb', 3) === null || !this.allow('bomb:' + e.owner, 0.03)) break;
          fx.plop(s, t0, opts(me ? 1 : 0.55, panX(e.x), me, 0.06));
          if (me) fx.fuse(s, t0 + 0.08, opts(1, panX(e.x), me));
          break;
        }
        case 'crate': {
          const i = take('crate', 3);
          if (i === null) break;
          fx.crate(s, t0 + 0.02 + i * 0.025, opts(0.75, panX(e.x), false, 0.08));
          break;
        }
        case 'bush': {
          const i = take('bush', 2);
          if (i === null) break;
          fx.bush(s, t0 + 0.02 + i * 0.03, opts(0.7, panX(e.x), false, 0.08));
          break;
        }
        case 'item': {
          const me = mine(e.id);
          if (take('item', 2) === null) break;
          fx.pickup(s, t0, opts(me ? 1 : 0.35, panX(e.x), me, 0), e.type);
          break;
        }
        case 'itemBurn': {
          const i = take('itemBurn', 2);
          if (i === null) break;
          fx.itemBurn(s, t0 + 0.03 + i * 0.03, opts(0.7, panX(e.x), false, 0.08));
          break;
        }
        case 'trap': {
          const me = mine(e.id);
          if (take('trap', 2) === null) break;
          fx.trap(s, t0 + 0.02, opts(me ? 1 : 0.6, panOf(e.id), me, 0.05));
          break;
        }
        case 'rescue': {
          const me = mine(e.id, e.by);
          if (take('rescue', 2) === null) break;
          fx.rescue(s, t0, opts(me ? 1 : 0.6, panOf(e.id), me, 0));
          break;
        }
        case 'pop': {
          const me = mine(e.id, e.by);
          if (take('pop', 2) === null) break;
          fx.popOut(s, t0, opts(me ? 1 : 0.7, panOf(e.id), me, 0.04));
          break;
        }
        case 'kick': {
          const me = mine(e.id);
          if (take('kick', 2) === null) break;
          fx.kick(s, t0, opts(me ? 1 : 0.6, panX(e.x), me, 0.05));
          break;
        }
        case 'needle': {
          const me = mine(e.id);
          fx.needle(s, t0, opts(me ? 1 : 0.6, panOf(e.id), me, 0));
          break;
        }
        case 'shield': {
          const me = mine(e.id);
          fx.shield(s, t0, opts(me ? 1 : 0.55, panOf(e.id), me, 0));
          break;
        }
        case 'curse': {
          const me = mine(e.id);
          fx.curse(s, t0, opts(me ? 1 : 0.5, panOf(e.id), me, 0.03));
          break;
        }
        case 'block': {
          if (!this.allow('block', 0.06)) break;
          fx.block(s, t0, opts(0.75, panX(e.x), false, 0.06));
          break;
        }
        case 'go':
          if (this.allow('ui:go', 0.5)) fx.UI_SFX.go(s, t0, { vol: 1, pan: 0, pitch: 1 });
          break;
        case 'hurry':
          if (this.allow('hurry', 1)) fx.hurry(s, t0, { vol: 1, pan: 0, pitch: 1 });
          if (this.requested && THEME_TRACKS.has(this.requested)) this.music('hurry');
          break;
        case 'end': {
          if (!this.allow('end', 1)) break;
          const wt = e.result.winnerTeam;
          const meP = myId ? view.players.find(p => p.id === myId) : undefined;
          const name: SfxName = wt === -1 ? 'draw' : !meP || meP.team === wt ? 'win' : 'lose';
          // duck the in-game music; the result screen chooses what plays next
          if (this.requested && (THEME_TRACKS.has(this.requested) || this.requested === 'hurry')) this.music(null);
          fx.UI_SFX[name](s, t0 + 0.05, { vol: 1, pan: 0, pitch: 1 });
          break;
        }
        default: break;
      }
    }
  }

  // ---------------------------------------------------------- music
  music(track: MusicTrack): void {
    let name: SongName | null = track;
    if (name !== null && !(name in SONGS)) name = 'meadow';
    if (name === this.requested) return;
    this.requested = name;
    if (!this.ready) return; // queued until unlock()
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    // fade out whatever is playing
    for (const p of this.playing) {
      if (p.stopAt !== Infinity) continue;
      const fade = name === 'victory' || name === 'defeat' ? 0.35 : 0.9;
      for (const gn of [p.out, p.send]) {
        gn.gain.cancelScheduledValues(now);
        gn.gain.setValueAtTime(gn.gain.value, now);
        gn.gain.linearRampToValueAtTime(0, now + fade);
      }
      p.stopAt = now + fade + 0.05;
    }
    if (name === null) return;
    const song = SONGS[name];
    const out = ctx.createGain();
    const send = ctx.createGain();
    out.connect(this.g!.music.dest);
    send.connect(this.g!.musicSend);
    const stinger = !song.loop;
    const start = now + (stinger ? 0.05 : 0.25);
    for (const gn of [out, send]) {
      gn.gain.setValueAtTime(stinger ? 1 : 0, now);
      if (!stinger) gn.gain.linearRampToValueAtTime(1, start + 0.6);
    }
    const synth: Synth = { ctx, dest: out, send };
    const player = new SongPlayer(synth, song);
    player.start(start);
    this.playing.push({ name, player, synth, out, send, stopAt: Infinity });
    this.tick();
  }

  private tick(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const hidden = typeof document !== 'undefined' && document.hidden;
    const ahead = now + (hidden ? 1.3 : 0.2);
    this.playing = this.playing.filter(p => {
      if (now >= p.stopAt + 0.6) {
        try { p.out.disconnect(); p.send.disconnect(); } catch { /* ignore */ }
        return false;
      }
      p.player.scheduleUntil(Math.min(ahead, p.stopAt));
      if (p.player.done && p.stopAt === Infinity) p.stopAt = now + 6; // let a stinger ring out, then clean up
      return true;
    });
  }
}

export const audio: AudioAPI = new Engine();

// Unlock automatically on the first user gesture as well (callers may still call unlock()).
if (typeof window !== 'undefined') {
  const once = (): void => {
    audio.unlock();
    window.removeEventListener('pointerdown', once, true);
    window.removeEventListener('keydown', once, true);
    window.removeEventListener('touchend', once, true);
  };
  window.addEventListener('pointerdown', once, true);
  window.addEventListener('keydown', once, true);
  window.addEventListener('touchend', once, true);
}

