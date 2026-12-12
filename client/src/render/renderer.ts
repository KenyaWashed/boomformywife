// The in-game renderer: draws GameView frames with depth sorting, effects and overlays.
import type { BombView, Dir, GameEvent, GameView, PlayerView } from '../../../shared/types';
import { ItemType, Tile } from '../../../shared/types';
import { BOMB_FUSE, COUNTDOWN, FLAME_TIME, TICK_RATE, TRAP_TIME } from '../../../shared/constants';
import { TEAM_COLORS, TEAM_NAMES } from '../../../shared/catalog';
import type { RendererAPI } from '../contracts';
import { charSprite, SPR_OX, SPR_OY, sparkle } from './characters';
import { drawFlames, type FlameDraw, Particles, splashBurst } from './fx';
import { BOMB_OY, BOMB_SPR, bombSprite, drawDangerHalo, drawDangerRing, drawFuse, ITEM_COLORS, powerupSprite } from './props';
import { CLIFF, FRAME, PAD, TOP, blockSprite, bushSprite, castShadow, crateSprite, drawBackdrop, drawFloor, themeOf, wallSprite, type Theme } from './tiles';
import { PLUM, SUN, FONT, type Ctx, bubbleText, clamp, ctx2d, easeInCubic, easeOutBack, easeOutCubic, lerp, mkCanvas, mulberry, rgba, rrPath, ellPath, circPath, darken, lighten, mix, part } from './util';

const FEET = 0.33;
const outlineCache = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
/** Team-tinted silhouette rim for a cached character sprite (drawn just behind it). */
function outlineOf(spr: HTMLCanvasElement, col: string, px: number): HTMLCanvasElement {
  let m = outlineCache.get(spr);
  if (!m) { m = new Map(); outlineCache.set(spr, m); }
  let o = m.get(col);
  if (o) return o;
  o = mkCanvas(spr.width, spr.height);
  const x = ctx2d(o);
  const d = Math.max(1.5, px * 0.035);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; x.drawImage(spr, Math.cos(a) * d, Math.sin(a) * d); }
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col; x.fillRect(0, 0, o.width, o.height);
  m.set(col, o);
  return o;
}         // feet offset below a player's tile-centre
const CS = 1.2;            // character draw scale (tiles)
const M_LEFT = 0.78, M_TOP = 1.3, M_BOTTOM = FRAME + CLIFF + 0.45;

interface PAnim { phase: number; lx: number; ly: number; blinkSeed: number; trapStart: number; lastTrail: number; facing: Dir; idleSince: number }
interface PopAnim { p: PlayerView; x: number; y: number; start: number }
interface FlyIcon { type: ItemType; x: number; y: number; start: number }

export class Renderer implements RendererAPI {
  private c: Ctx;
  private W = 0; private H = 0; private dpr = 1;
  private T = 32; private ox = 0; private oy = 0;
  private gw = 15; private gh = 13;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private bgM = 0;
  private myId: string | null = null;
  private ps = new Particles();
  private last: GameView | null = null;
  private lastNow = 0;
  private anim = new Map<string, PAnim>();
  private rustle = new Map<number, number>();
  private blockAnim = new Map<number, number>();
  private flameSeen = new Map<number, number>();
  private pops: PopAnim[] = [];
  private flies: FlyIcon[] = [];
  private shakeAmt = 0;
  private goAt = -1e9; private hurryAt = -1e9; private endAt = -1e9;
  private countdownSeenAt = -1; private countdownTick0 = 0;
  private rnd = mulberry(4242);
  private tagCache = new Map<string, HTMLCanvasElement>();
  private rowCache: ({ key: string; c: HTMLCanvasElement | null } | undefined)[] = [];
  private destroyed = false;
  private fronts: { x: number; y: number; s: number; frac: number }[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.c = ctx2d(canvas);
  }

  setMyId(id: string | null): void { this.myId = id; }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.dpr = dpr || 1;
    const W = Math.max(1, Math.round(cssW * this.dpr)), H = Math.max(1, Math.round(cssH * this.dpr));
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.W = W; this.H = H;
    this.layout();
  }

  destroy(): void {
    this.destroyed = true;
    this.bg = null;
    this.tagCache.clear();
    this.ps.clear();
  }

  private layout(): void {
    const tw = this.gw + M_LEFT * 2, th = this.gh + M_TOP + M_BOTTOM;
    this.T = Math.max(8, Math.floor(Math.min(this.W / tw, this.H / th)));
    const T = this.T;
    this.ox = Math.round((this.W - this.gw * T) / 2);
    this.oy = Math.round((this.H - th * T) / 2 + M_TOP * T);
    this.bgKey = '';
  }

  // ---------------------------------------------------------------- background cache
  private ensureBg(v: GameView, th: Theme): void {
    let walls = '';
    for (let i = 0; i < v.grid.length; i++) if (v.grid[i] === Tile.Wall) walls += i.toString(36) + ',';
    const key = `${th.id}|${this.T}|${this.W}x${this.H}|${v.w}x${v.h}|${walls}`;
    if (key === this.bgKey && this.bg) return;
    this.bgKey = key;
    const T = this.T;
    const m = Math.ceil(T * 0.35);
    this.bgM = m;
    const bg = mkCanvas(this.W + m * 2, this.H + m * 2);
    const c = ctx2d(bg);
    c.translate(this.ox + m, this.oy + m);
    c.scale(T, T);
    const x0 = -(this.ox + m) / T, y0 = -(this.oy + m) / T;
    drawBackdrop(c, th, x0, y0, x0 + bg.width / T, y0 + bg.height / T, v.w, v.h, v.mapId.length + 3);
    c.save();
    c.beginPath(); c.rect(0, 0, v.w, v.h); c.clip();
    drawFloor(c, th, v.w, v.h, v.grid);
    c.restore();
    this.bg = bg;
  }

  // ---------------------------------------------------------------- main
  render(prev: GameView | null, cur: GameView, alpha: number, events: GameEvent[], nowMs: number): void {
    if (this.destroyed) return;
    if (!this.W) this.resize(this.canvas.clientWidth || this.canvas.width, this.canvas.clientHeight || this.canvas.height, 1);
    if (cur.w !== this.gw || cur.h !== this.gh) { this.gw = cur.w; this.gh = cur.h; this.layout(); }
    const dt = this.lastNow ? clamp((nowMs - this.lastNow) / 1000, 0, 0.05) : 0;
    this.lastNow = nowMs;
    const th = themeOf(cur.theme);
    const P = (globalThis as { __artProf?: (k: string) => void }).__artProf;
    P?.('start');
    this.ensureBg(cur, th);
    if (cur !== this.last) { this.diff(this.last, cur, nowMs, th); this.last = cur; }
    this.handleEvents(events, cur, nowMs);
    this.ps.update(dt);
    this.shakeAmt *= Math.exp(-dt * 7);
    if (this.shakeAmt < 0.003) this.shakeAmt = 0;

    const c = this.c, T = this.T;
    const sk = this.shakeAmt * T;
    const sx = sk ? (Math.sin(nowMs * 0.09) + Math.sin(nowMs * 0.23)) * 0.5 * sk : 0;
    const sy = sk ? (Math.cos(nowMs * 0.11) + Math.sin(nowMs * 0.19)) * 0.5 * sk : 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    if (this.bg) c.drawImage(this.bg, -this.bgM + Math.round(sx), -this.bgM + Math.round(sy));
    P?.('bg');
    c.setTransform(T, 0, 0, T, this.ox + Math.round(sx), this.oy + Math.round(sy));

    const tickDelta = prev ? Math.max(1, cur.tick - prev.tick) : 1;
    const players = this.interpPlayers(prev, cur, alpha);
    const bombs = this.interpBombs(prev, cur, alpha);

    this.drawShadows(cur, players, bombs, nowMs, th, alpha, tickDelta);
    P?.('shadows');
    // water blasts
    const fl: FlameDraw[] = cur.flames.map(f => ({ f, age: FLAME_TIME - f.t + alpha * tickDelta }));
    drawFlames(c, fl, FLAME_TIME, nowMs);
    P?.('flames');
    for (const { f, age } of fl) {
      if (age > FLAME_TIME * 0.7) continue;
      const tip = f.kind.startsWith('end');
      if (this.rnd() > (tip ? 0.45 : f.kind === 'center' ? 0.5 : 0.08)) continue;
      const d = tip ? +f.kind.slice(4) : Math.floor(this.rnd() * 4);
      const dx = [0, 1, 0, -1][d], dy = [-1, 0, 1, 0][d];
      const sp = 1.2 + this.rnd() * 2.2;
      this.ps.spawn('drop', f.x + 0.5 + dx * 0.3, f.y + 0.46 + dy * 0.3, 0.1, { vx: dx * sp + (this.rnd() - 0.5) * 1.6, vy: dy * sp + (this.rnd() - 0.5) * 1.2, vz: 1.5 + this.rnd() * 2.5, grav: 13, size: 0.03 + this.rnd() * 0.04, max: 0.45 + this.rnd() * 0.25, color: this.rnd() > 0.5 ? '#bff6ff' : '#5fd8f5' });
    }
    this.ps.drawGround(c);
    P?.('ground');
    this.fronts.length = 0;
    this.drawWorld(cur, players, bombs, nowMs, th, alpha, tickDelta);
    P?.('world');
    this.ps.draw(c);
    // trapped-bubble rims + countdowns sit above blasts and particles so they never get lost
    for (const b of this.fronts) this.bubbleFront(b.x, b.y, b.s, nowMs, b.frac);
    this.fronts.length = 0;
    this.drawFlies(nowMs);
    P?.('particles');
    // HUD layer in device pixels
    c.setTransform(1, 0, 0, 1, Math.round(sx), Math.round(sy));
    this.drawTags(cur, players, nowMs);
    P?.('tags');
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.drawOverlays(cur, nowMs, alpha);
    P?.('overlays');
  }

  // ---------------------------------------------------------------- interpolation
  private interpPlayers(prev: GameView | null, cur: GameView, a: number): { p: PlayerView; x: number; y: number }[] {
    const out: { p: PlayerView; x: number; y: number }[] = [];
    for (const p of cur.players) {
      const q = prev?.players.find(o => o.id === p.id);
      let x = p.x, y = p.y;
      if (q && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 2) { x = lerp(q.x, p.x, a); y = lerp(q.y, p.y, a); }
      out.push({ p, x, y });
    }
    return out;
  }
  private interpBombs(prev: GameView | null, cur: GameView, a: number): { b: BombView; x: number; y: number }[] {
    return cur.bombs.map(b => {
      const q = prev?.bombs.find(o => o.id === b.id);
      return q ? { b, x: lerp(q.x, b.x, a), y: lerp(q.y, b.y, a) } : { b, x: b.x, y: b.y };
    });
  }

  // ---------------------------------------------------------------- state diffs → effects
  private diff(prev: GameView | null, cur: GameView, now: number, th: Theme): void {
    const w = cur.w;
    // flames: new explosion centres
    const seen = new Map<number, number>();
    for (const f of cur.flames) {
      const k = f.y * 1000 + f.x;
      seen.set(k, 1);
      if (f.kind === 'center' && prev && !this.flameSeen.has(k)) {
        let range = 0;
        for (const g of cur.flames) if (g.x === f.x || g.y === f.y) range = Math.max(range, Math.abs(g.x - f.x) + Math.abs(g.y - f.y));
        splashBurst(this.ps, f.x + 0.5, f.y + 0.5, range, this.rnd);
        this.shakeAmt = Math.min(0.28, this.shakeAmt + (range >= 4 ? 0.13 : 0.06));
      }
      // spray from the tips
      if (prev && !this.flameSeen.has(k) && f.kind.startsWith('end')) {
        for (let i = 0; i < 4; i++) {
          const d = +f.kind.slice(4), dx = [0, 1, 0, -1][d], dy = [-1, 0, 1, 0][d];
          this.ps.spawn('drop', f.x + 0.5 + dx * 0.3, f.y + 0.5 + dy * 0.3, 0.15, { vx: dx * (1.5 + this.rnd() * 2) + (this.rnd() - 0.5) * 1.5, vy: dy * (1.5 + this.rnd() * 2) + (this.rnd() - 0.5) * 1.2, vz: 2 + this.rnd() * 3, grav: 14, size: 0.04 + this.rnd() * 0.04, max: 0.5 + this.rnd() * 0.3, color: '#9ff0ff' });
        }
      }
    }
    this.flameSeen = seen;
    if (!prev) {
      for (const p of cur.players) this.animOf(p, now);
      return;
    }
    // grid changes
    for (let i = 0; i < cur.grid.length; i++) {
      const a = prev.grid[i], b = cur.grid[i];
      if (a === b) continue;
      const x = (i % w) + 0.5, y = Math.floor(i / w) + 0.5;
      if (a === Tile.Crate) this.crateBurst(x, y, th);
      else if (a === Tile.Bush) this.leafBurst(x, y, th);
      if (b === Tile.Block) this.blockAnim.set(i, now);
    }
    // items picked / burned
    for (const it of prev.items) {
      if (cur.items.some(o => o.x === it.x && o.y === it.y)) continue;
      const burned = cur.flames.some(f => f.x === Math.floor(it.x) && f.y === Math.floor(it.y));
      const x = Math.floor(it.x) + 0.5, y = Math.floor(it.y) + 0.5;
      if (burned) { for (let k = 0; k < 6; k++) this.ps.spawn('dust', x, y, 0.2, { vx: (this.rnd() - 0.5) * 2, vy: (this.rnd() - 0.5) * 2, vz: 0.6, size: 0.12, max: 0.5, color: '#d7e6f0' }); }
      else {
        this.flies.push({ type: it.type, x, y, start: now });
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; this.ps.spawn('star', x, y, 0.35, { vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.2, vz: 1.2, size: 0.09, max: 0.55, color: ITEM_COLORS[it.type] ?? SUN, color2: '#ffffff', vr: 4 }); }
      }
    }
    // player state transitions
    for (const p of cur.players) {
      const q = prev.players.find(o => o.id === p.id);
      const an = this.animOf(p, now);
      if (!q) continue;
      if (q.state === 'alive' && p.state === 'trapped') {
        an.trapStart = now;
        for (let k = 0; k < 10; k++) { const a = this.rnd() * Math.PI * 2; this.ps.spawn('drop', p.x, p.y + 0.1, 0.4, { vx: Math.cos(a) * 1.5, vy: Math.sin(a), vz: 2.5, grav: 12, size: 0.05, max: 0.5, color: '#bff4ff' }); }
      }
      if (q.state === 'trapped' && p.state === 'alive') this.rescueBurst(p.x, p.y);
      if (q.state !== 'dead' && p.state === 'dead') this.popBurst(q, now);
    }
  }
  private animOf(p: PlayerView, now: number): PAnim {
    let a = this.anim.get(p.id);
    if (!a) {
      let h = 0; for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) | 0;
      a = { phase: 0, lx: p.x, ly: p.y, blinkSeed: Math.abs(h % 3000), trapStart: p.state === 'trapped' ? now - 400 : -1e9, lastTrail: 0, facing: p.dir, idleSince: now };
      this.anim.set(p.id, a);
    }
    return a;
  }
  private crateBurst(x: number, y: number, th: Theme): void {
    const cols: Record<string, [string, string]> = { meadow: ['#d98a45', '#f5b06a'], candy: ['#ff8fc0', '#fff4fa'], frost: ['#c98a4f', '#ffffff'], temple: ['#c9a463', '#ecd59a'] };
    const [a, b] = cols[th.id] ?? cols.meadow;
    for (let k = 0; k < 11; k++) {
      const an = this.rnd() * Math.PI * 2, sp = 1 + this.rnd() * 2.4;
      this.ps.spawn('chip', x + (this.rnd() - 0.5) * 0.4, y + (this.rnd() - 0.5) * 0.3, 0.3 + this.rnd() * 0.3, { vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.6, vz: 2.5 + this.rnd() * 3, grav: 13, bounce: 0.35, size: 0.08 + this.rnd() * 0.08, rot: this.rnd() * 6, vr: (this.rnd() - 0.5) * 16, max: 0.9 + this.rnd() * 0.4, color: a, color2: b });
    }
    for (let k = 0; k < 6; k++) this.ps.spawn('dust', x + (this.rnd() - 0.5) * 0.6, y + (this.rnd() - 0.5) * 0.4, 0.15, { vx: (this.rnd() - 0.5) * 1.4, vy: (this.rnd() - 0.5) * 1, vz: 0.5, size: 0.14 + this.rnd() * 0.08, max: 0.6, color: th.id === 'frost' ? '#ffffff' : '#f3e6d0' });
    if (th.id === 'candy') for (let k = 0; k < 6; k++) this.ps.spawn('confetti', x, y, 0.4, { vx: (this.rnd() - 0.5) * 3, vy: (this.rnd() - 0.5) * 2, vz: 3, grav: 9, size: 0.035, rot: this.rnd() * 6, max: 0.9, color: ['#ff5d8f', '#ffd23f', '#5fd2ff', '#8be36b'][k % 4] });
  }
  private leafBurst(x: number, y: number, th: Theme): void {
    const cols = th.id === 'candy' ? ['#ffb3d9', '#c9b3ff'] : th.id === 'frost' ? ['#2f9c8a', '#ffffff'] : ['#3fae4f', '#7cd36a'];
    for (let k = 0; k < 10; k++) this.ps.spawn(th.id === 'candy' ? 'dust' : 'leaf', x + (this.rnd() - 0.5) * 0.5, y, 0.4, { vx: (this.rnd() - 0.5) * 2.5, vy: (this.rnd() - 0.5) * 1.5, vz: 2 + this.rnd() * 2, grav: 5, size: 0.07 + this.rnd() * 0.04, rot: this.rnd() * 6, vr: (this.rnd() - 0.5) * 8, max: 1.0, color: cols[k % 2] });
  }
  private rescueBurst(x: number, y: number): void {
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; this.ps.spawn('star', x, y + FEET - 0.5 * CS, 0, { screen: true, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2, size: 0.1 + this.rnd() * 0.05, max: 0.7, vr: 5, color: '#ffe36b', color2: '#ffffff' }); }
    this.ps.spawn('ring', x, y + FEET, 0, { size: 0.9, max: 0.5, color: '#ffe36b' });
    for (let k = 0; k < 8; k++) { const a = this.rnd() * Math.PI * 2; this.ps.spawn('shard', x + Math.cos(a) * 0.6 * CS, y + FEET - 0.5 * CS + Math.sin(a) * 0.6 * CS, 0, { screen: true, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, rot: a, size: 0.18, max: 0.35, color: '#ffffff' }); }
  }
  private popBurst(p: PlayerView, now: number): void {
    const x = p.x, y = p.y;
    this.pops.push({ p, x, y, start: now });
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; this.ps.spawn('shard', x + Math.cos(a) * 0.6 * CS, y + FEET - 0.5 * CS + Math.sin(a) * 0.6 * CS, 0, { screen: true, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, rot: a, size: 0.2, max: 0.4, color: '#e6fbff' }); }
    for (let k = 0; k < 16; k++) { const a = this.rnd() * Math.PI * 2, sp = 1.5 + this.rnd() * 2.5; this.ps.spawn('drop', x, y + 0.1, 0.5, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, vz: 2 + this.rnd() * 3, grav: 13, size: 0.05 + this.rnd() * 0.04, max: 0.7, color: '#bff4ff' }); }
    this.ps.spawn('ring', x, y + FEET, 0, { size: 1.1, max: 0.5, color: '#ffffff' });
    this.shakeAmt = Math.min(0.28, this.shakeAmt + 0.07);
  }

  private handleEvents(events: GameEvent[], cur: GameView, now: number): void {
    for (const e of events) {
      switch (e.t) {
        case 'go': this.goAt = now; break;
        case 'hurry': if (now - this.hurryAt > 3000) this.hurryAt = now; break;
        case 'end': if (this.endAt < 0 || now - this.endAt > 10000) this.endAt = now; break;
        case 'kick': for (let k = 0; k < 5; k++) this.ps.spawn('dust', e.x + 0.5, e.y + 0.8, 0.1, { vx: (this.rnd() - 0.5) * 2, vy: (this.rnd() - 0.5), vz: 0.4, size: 0.1, max: 0.45, color: '#ffffff' }); break;
        case 'shield': {
          const p = cur.players.find(o => o.id === e.id);
          if (p) this.ps.spawn('ring', p.x, p.y + FEET, 0, { size: 1.0, max: 0.5, color: '#ffd84a' });
          break;
        }
        case 'curse': {
          const p = cur.players.find(o => o.id === e.id);
          if (p) for (let k = 0; k < 8; k++) this.ps.spawn('dust', p.x, p.y, 0.6, { vx: (this.rnd() - 0.5) * 2, vy: (this.rnd() - 0.5) * 1.5, vz: 0.8, size: 0.14, max: 0.7, color: '#8a5ad6' });
          break;
        }
      }
    }
    // phase-driven fallbacks
    const last = this.lastPhase;
    if (last === 'countdown' && cur.phase === 'playing' && now - this.goAt > 1500) this.goAt = now;
    if (!this.lastSudden && cur.suddenDeath && now - this.hurryAt > 3000) this.hurryAt = now;
    if ((cur.phase === 'ended' || cur.result) && this.endAt < 0) this.endAt = now;
    if (cur.phase === 'countdown' && last !== 'countdown') { this.countdownSeenAt = now; this.countdownTick0 = cur.tick; this.endAt = -1e9; this.pops = []; }
    if (cur.phase === 'countdown' && !cur.result) this.endAt = -1e9;
    this.lastPhase = cur.phase;
    this.lastSudden = cur.suddenDeath;
  }
  private lastPhase: string = '';
  private lastSudden = false;

  // ---------------------------------------------------------------- shadows (ground layer)
  private drawShadows(v: GameView, players: { p: PlayerView; x: number; y: number }[], bombs: { b: BombView; x: number; y: number }[], now: number, th: Theme, alpha = 0, tickDelta = 1): void {
    const c = this.c;
    for (let j = 0; j < v.h; j++) for (let i = 0; i < v.w; i++) {
      const t = v.grid[j * v.w + i];
      if (t === Tile.Crate) castShadow(c, th, i + 0.06, j + 0.02, 0.22);
      else if (t === Tile.Block) {
        const at = this.blockAnim.get(j * v.w + i);
        const k = at !== undefined ? clamp((now - at) / 260, 0, 1) : 1;
        c.globalAlpha = 0.3 + 0.7 * k;
        castShadow(c, th, i, j, 0.3);
        c.globalAlpha = 1;
      }
    }
    for (const it of v.items) {
      if (v.grid[Math.floor(it.y) * v.w + Math.floor(it.x)] === Tile.Bush) continue;
      this.drawPedestal(it, now, th);
    }
    for (const { b, x, y } of bombs) {
      c.fillStyle = rgba(th.shadow, 0.32);
      c.fill(ellPath(x + 0.03, y + 0.38, 0.32, 0.11));
      this.dangerRing(b, x, y + 0.22, alpha, tickDelta);
    }
    for (const { p, x, y } of players) {
      if (p.state === 'dead') continue;
      if (this.hiddenInBush(v, p, x, y)) continue;
      const fy = y + FEET;
      const z = p.state === 'trapped' ? 0.2 : 0;
      const team = TEAM_COLORS[((p.team % TEAM_COLORS.length) + TEAM_COLORS.length) % TEAM_COLORS.length];
      const rx = 0.36, ry = 0.15;
      if (p.id === this.myId) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
        const g = c.createRadialGradient(x, fy, 0.05, x, fy, 0.6);
        g.addColorStop(0, rgba(SUN, 0.0)); g.addColorStop(0.6, rgba(SUN, 0.3 + 0.2 * pulse)); g.addColorStop(1, rgba(SUN, 0));
        c.save(); c.translate(x, fy); c.scale(1, 0.42); c.translate(-x, -fy); c.fillStyle = g; c.fill(circPath(x, fy, 0.6)); c.restore();
        c.strokeStyle = rgba('#fff3b0', 0.9); c.lineWidth = 0.035;
        c.beginPath(); c.ellipse(x, fy, rx + 0.08 + pulse * 0.03, ry + 0.035 + pulse * 0.012, 0, 0, Math.PI * 2); c.stroke();
      }
      // team / seat ring under the feet
      c.fillStyle = rgba(team, 0.3); c.fill(ellPath(x, fy, rx, ry));
      c.strokeStyle = rgba(PLUM, 0.6); c.lineWidth = 0.075; c.stroke(ellPath(x, fy, rx, ry));
      c.strokeStyle = team; c.lineWidth = 0.05; c.stroke(ellPath(x, fy, rx, ry));
      c.strokeStyle = rgba('#ffffff', 0.55); c.lineWidth = 0.016;
      c.beginPath(); c.ellipse(x, fy, rx - 0.005, ry - 0.005, 0, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
      c.fillStyle = rgba(th.shadow, 0.3 - z * 0.4);
      c.fill(ellPath(x + 0.02, fy, 0.25 * (1 - z * 0.5), 0.09 * (1 - z * 0.5)));
    }
  }
  private hiddenInBush(v: GameView, p: PlayerView, x: number, y: number): boolean {
    if (p.id === this.myId) return false;
    return v.grid[Math.floor(y) * v.w + Math.floor(x)] === Tile.Bush;
  }
  private itemZ(x: number, y: number, now: number): number {
    return 0.14 + 0.06 * Math.sin(now * 0.004 + x * 1.7 + y * 2.3);
  }

  // ---------------------------------------------------------------- world (depth sorted by rows)
  private drawWorld(v: GameView, players: { p: PlayerView; x: number; y: number }[], bombs: { b: BombView; x: number; y: number }[], now: number, th: Theme, alpha: number, tickDelta: number): void {
    const c = this.c, T = this.T;
    const rows: { y: number; k: number; i: number }[][] = [];
    for (let j = 0; j <= v.h; j++) rows.push([]);
    const rowOf = (fy: number) => clamp(Math.floor(fy), 0, v.h);
    v.items.forEach((it, i) => rows[rowOf(it.y)].push({ y: Math.floor(it.y) + 0.5, k: 0, i }));
    bombs.forEach((b, i) => rows[rowOf(b.y + 0.3)].push({ y: b.y + 0.3, k: 1, i }));
    players.forEach((p, i) => rows[rowOf(p.y + FEET)].push({ y: p.y + FEET, k: 2, i }));
    // bushes rustle when someone walks through
    for (const { p, x, y } of players) {
      if (p.state !== 'alive') continue;
      const idx = Math.floor(y) * v.w + Math.floor(x);
      if (v.grid[idx] === Tile.Bush && p.moving) { const t0 = this.rustle.get(idx); if (t0 === undefined || now - t0 > 220) this.rustle.set(idx, now); }
    }
    const wscale = (1 + PAD * 2), hscale = (1 + TOP + PAD);
    for (let j = 0; j < v.h; j++) {
      // static tiles of this row come from one cached strip; animating ones are drawn live
      const live: number[] = [];
      let key = '';
      for (let i = 0; i < v.w; i++) {
        const idx = j * v.w + i;
        const t = v.grid[idx];
        let dyn = false;
        if (t === Tile.Block && this.blockAnim.has(idx)) dyn = true;
        else if (t === Tile.Bush) { const t0 = this.rustle.get(idx); if (t0 !== undefined && now - t0 < 900) dyn = true; }
        if (dyn) live.push(i);
        key += dyn ? 'x' : String(t);
      }
      const strip = this.rowStrip(v, th, j, key);
      if (strip) c.drawImage(strip, -PAD, j - TOP, strip.width / T, strip.height / T);
      for (const i of live) {
        const idx = j * v.w + i;
        const t = v.grid[idx];
        const vv = (i * 7 + j * 13) % 4;
        if (t === Tile.Block) {
          const at = this.blockAnim.get(idx)!;
          const k = clamp((now - at) / 260, 0, 1);
          const z = (1 - easeInCubic(k)) * 8;
          if (k >= 1) {
            this.blockAnim.delete(idx);
            for (let q = 0; q < 8; q++) { const a = (q / 8) * Math.PI * 2; this.ps.spawn('dust', i + 0.5 + Math.cos(a) * 0.45, j + 0.85 + Math.sin(a) * 0.2, 0.05, { vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 0.8, vz: 0.4, size: 0.16, max: 0.55, color: '#e9e2f5' }); }
            this.shakeAmt = Math.min(0.28, this.shakeAmt + 0.05);
          }
          c.drawImage(blockSprite(T, th), i - PAD, j - TOP - z, wscale, hscale);
        } else if (t === Tile.Bush) {
          const e = now - this.rustle.get(idx)!;
          const sw = Math.sin(e / 45) * Math.exp(-e / 260) * 0.16;
          c.save();
          c.translate(i + 0.5, j + 0.95);
          c.transform(1, 0, sw, 1 - Math.abs(sw) * 0.3, 0, 0);
          c.drawImage(bushSprite(th, T, vv % 3), -0.5 - PAD, -0.95 - TOP, wscale, hscale);
          c.restore();
        }
      }
      const row = rows[j];
      if (!row.length) continue;
      row.sort((a, b) => a.y - b.y || a.k - b.k);
      for (const o of row) {
        if (o.k === 0) this.drawItem(v, v.items[o.i], now);
        else if (o.k === 1) this.drawBomb(bombs[o.i], now, alpha, tickDelta);
        else this.drawPlayer(v, players[o.i], now);
      }
    }
    // pop animations
    this.pops = this.pops.filter(p => now - p.start < 900);
    for (const pp of this.pops) {
      const t = (now - pp.start) / 900;
      const spr = charSprite(pp.p.look, { dir: 2, walk: -1, mood: 2 }, Math.round(T * CS));
      c.save();
      c.globalAlpha = 1 - easeInCubic(t);
      c.translate(pp.x, pp.y + FEET - 0.2 - easeOutCubic(t) * 1.4);
      c.rotate(t * 6);
      c.scale(1 - t * 0.5, 1 - t * 0.5);
      c.drawImage(spr, -SPR_OX * CS, (-SPR_OY + 0.45) * CS, spr.width / T, spr.height / T);
      c.restore();
    }
  }

  private rowStrip(v: GameView, th: Theme, j: number, key: string): HTMLCanvasElement | null {
    const T = this.T;
    const full = `${th.id}|${T}|${key}`;
    const hit = this.rowCache[j];
    if (hit && hit.key === full) return hit.c;
    if (!/[1-9]/.test(key)) { this.rowCache[j] = { key: full, c: null }; return null; }
    const cv = hit?.c && hit.c.width === Math.round((v.w + PAD * 2) * T) ? hit.c : mkCanvas((v.w + PAD * 2) * T, (1 + TOP + PAD) * T);
    const x = ctx2d(cv);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < v.w; i++) {
      const ch = key[i];
      if (ch === 'x' || ch === '0') continue;
      const t = +ch as Tile;
      const vv = (i * 7 + j * 13) % 4;
      const spr = t === Tile.Wall ? wallSprite(th, T, vv % 3) : t === Tile.Crate ? crateSprite(th, T, vv) : t === Tile.Bush ? bushSprite(th, T, vv % 3) : t === Tile.Block ? blockSprite(T, th) : null;
      if (spr) x.drawImage(spr, i * T, 0);
    }
    this.rowCache[j] = { key: full, c: cv };
    return cv;
  }

  /** Glowing ground pedestal under a power-up (ground layer). */
  private drawPedestal(it: { x: number; y: number; type: ItemType }, now: number, th: Theme): void {
    const c = this.c;
    const i = Math.floor(it.x), j = Math.floor(it.y);
    const cx = i + 0.5, cy = j + 0.64;
    const col = ITEM_COLORS[it.type] ?? '#ffffff';
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.005 + i * 1.3 + j);
    const z = this.itemZ(it.x, it.y, now);
    // soft coloured light pool
    c.save(); c.translate(cx, cy); c.scale(1, 0.4);
    const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.62);
    g.addColorStop(0, rgba(lighten(col, 0.5), 0.75)); g.addColorStop(0.55, rgba(col, 0.35 + 0.15 * pulse)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fill(circPath(0, 0, 0.62));
    c.restore();
    // pedestal disc: plum rim, white top, coloured ring
    c.fillStyle = rgba(th.shadow, 0.35); c.fill(ellPath(cx + 0.02, cy + 0.05, 0.33, 0.12));
    c.fillStyle = darken(col, 0.35); c.fill(ellPath(cx, cy + 0.03, 0.3, 0.11));
    c.fillStyle = '#ffffff'; c.fill(ellPath(cx, cy, 0.3, 0.105));
    c.strokeStyle = PLUM; c.lineWidth = 0.025; c.stroke(ellPath(cx, cy + 0.015, 0.3, 0.115));
    c.strokeStyle = col; c.lineWidth = 0.045; c.stroke(ellPath(cx, cy, 0.22 + pulse * 0.02, 0.075 + pulse * 0.007));
    // contact shadow of the floating token on the disc
    c.fillStyle = rgba(PLUM, 0.22 - z * 0.5); c.fill(ellPath(cx, cy, 0.17 - z * 0.3, 0.05 - z * 0.08));
  }

  private drawItem(v: GameView, it: { x: number; y: number; type: ItemType }, now: number): void {
    const c = this.c;
    const i = Math.floor(it.x), j = Math.floor(it.y);
    if (v.grid[j * v.w + i] === Tile.Bush) return;
    const z = this.itemZ(it.x, it.y, now);
    const cx = i + 0.5, cy = j + 0.26 - z;
    const col = ITEM_COLORS[it.type] ?? '#ffffff';
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.005 + i * 1.3 + j);
    // light shaft rising from the pedestal
    const sh = c.createLinearGradient(0, j + 0.64, 0, cy - 0.45);
    sh.addColorStop(0, rgba(lighten(col, 0.6), 0.45 + 0.2 * pulse)); sh.addColorStop(1, rgba(lighten(col, 0.6), 0));
    c.fillStyle = sh;
    c.beginPath(); c.moveTo(cx - 0.24, j + 0.64); c.lineTo(cx - 0.16, cy - 0.45); c.lineTo(cx + 0.16, cy - 0.45); c.lineTo(cx + 0.24, j + 0.64); c.closePath(); c.fill();
    const spr = powerupSprite(it.type, this.T * 0.82);
    const tilt = Math.sin(now * 0.003 + i * 0.7 + j) * 0.08;
    c.save(); c.translate(cx, cy); c.rotate(tilt);
    c.drawImage(spr, -0.41, -0.41, 0.82, 0.82);
    c.restore();
    const ph = (now / 1000 + i * 0.37 + j * 0.61) % 1.6;
    if (ph < 0.4) sparkle(c, cx + 0.27, cy - 0.3, 0.12 * Math.sin((ph / 0.4) * Math.PI));
    const ph2 = (now / 1000 + i * 0.53 + j * 0.29 + 0.8) % 1.6;
    if (ph2 < 0.35) sparkle(c, cx - 0.3, cy + 0.12, 0.08 * Math.sin((ph2 / 0.35) * Math.PI));
  }

  /** Fuse progress shared by the bomb sprite and its ground danger ring. */
  private bombPhase(b: BombView, alpha: number, tickDelta: number): { u: number; ph: number } {
    const fuse = Math.max(0, b.fuse - alpha * tickDelta);
    const el = Math.max(0, (BOMB_FUSE - fuse) / TICK_RATE);
    return { u: clamp(1 - fuse / BOMB_FUSE, 0, 1), ph: Math.PI * 2 * (1.5 * el + 1.05 * el * el) };
  }
  private dangerRing(b: BombView, gx: number, gy: number, alpha: number, tickDelta: number): void {
    const { u, ph } = this.bombPhase(b, alpha, tickDelta);
    drawDangerRing(this.c, gx, gy, u, ph);
  }

  private drawBomb(o: { b: BombView; x: number; y: number }, now: number, alpha: number, tickDelta: number): void {
    const c = this.c, T = this.T;
    const b = o.b;
    const skin = b.skin ?? 'b_classic';
    const { u, ph } = this.bombPhase(b, alpha, tickDelta);
    const pulse = Math.sin(ph);
    const amp = 0.05 + u * 0.07;
    const sx = 1 + pulse * amp, sy = 1 - pulse * amp;
    const gx = o.x, gy = o.y + 0.36;
    const slide = b.sliding !== -1 ? Math.sin(now * 0.03) * 0.06 : 0;
    const spr = bombSprite(skin, T);
    drawDangerHalo(c, gx, gy, u, ph);
    c.save();
    c.translate(gx, gy);
    if (slide) c.rotate(slide);
    c.scale(sx, sy);
    c.drawImage(spr, -BOMB_SPR / 2, -BOMB_OY, spr.width / T, spr.height / T);
    // warning flash in the last moments
    if (u > 0.72) {
      const f = (Math.sin(ph * 2) * 0.5 + 0.5) * (u - 0.72) / 0.28;
      if (f > 0.05) { c.globalAlpha = f * 0.75; const w = bombSprite(skin, T, true); c.drawImage(w, -BOMB_SPR / 2, -BOMB_OY, w.width / T, w.height / T); c.globalAlpha = 1; }
    }
    c.restore();
    c.save(); c.translate(gx, gy); c.scale(1, sy);
    drawFuse(c, skin, u, now);
    c.restore();
    if (this.rnd() < 0.25) {
      const fx = gx + 0.165 * (1 - u * 0.65), fy = gy - 0.755 - 0.165 * (1 - u * 0.65);
      this.ps.spawn('spark', fx, fy, 0, { screen: true, vx: (this.rnd() - 0.5) * 1.5, vy: -0.5 - this.rnd(), size: 0.04, max: 0.35, color: '#ffb23f', color2: '#fff6c0' });
    }
  }

  private drawPlayer(v: GameView, o: { p: PlayerView; x: number; y: number }, now: number): void {
    const { p, x, y } = o;
    if (p.state === 'dead') return;
    const c = this.c, T = this.T;
    const me = p.id === this.myId;
    const inBush = v.grid[Math.floor(y) * v.w + Math.floor(x)] === Tile.Bush;
    if (inBush && !me) return;
    const an = this.animOf(p, now);
    const dist = Math.hypot(x - an.lx, y - an.ly);
    an.lx = x; an.ly = y;
    const moving = p.moving && p.state === 'alive';
    if (moving && dist < 1) an.phase += dist * (Math.PI * 2 / 1.05);
    if (!moving) an.idleSince = an.idleSince > 0 ? an.idleSince : now; else an.idleSince = 0;
    // trail
    const trail = p.look.trail ?? 't_none';
    if (moving && trail !== 't_none' && now - an.lastTrail > 70) {
      an.lastTrail = now;
      const fx = x + (this.rnd() - 0.5) * 0.2, fy = y + FEET;
      if (trail === 't_dust') this.ps.spawn('dust', fx, fy, 0.05, { vx: (this.rnd() - 0.5) * 0.5, vy: (this.rnd() - 0.5) * 0.3, vz: 0.4, size: 0.09, max: 0.45, color: '#ffffff' });
      else if (trail === 't_spark') this.ps.spawn('star', fx, fy, 0.15, { vx: (this.rnd() - 0.5) * 0.6, vz: 0.6, size: 0.07, max: 0.5, vr: 4, color: ['#ffd84a', '#ff8fd0', '#8ff0ff'][Math.floor(this.rnd() * 3)], color2: '#ffffff' });
      else if (trail === 't_petal') this.ps.spawn('petal', fx, fy, 0.5, { vx: (this.rnd() - 0.5) * 0.6, vz: 0.3, grav: 0.8, size: 0.06, rot: this.rnd() * 6, vr: 3, max: 0.9, color: '#ffb7d0' });
    }
    let alpha = inBush ? 0.5 : 1;
    if (p.invulnT > 0 && p.state === 'alive') alpha *= Math.floor(now / 85) % 2 ? 0.35 : 1;
    const trapped = p.state === 'trapped';
    const walk = moving ? Math.floor(((an.phase / (Math.PI * 2)) * 4) % 4 + 4) % 4 : -1;
    const blink = !moving && !trapped && ((now + an.blinkSeed) % 3400) < 130;
    const mood: 0 | 1 | 2 = trapped ? 2 : 0;
    const spr = charSprite(p.look, { dir: p.dir as Dir, walk, blink, mood }, Math.round(T * CS));
    let sx = 1, sy = 1, z = 0, rot = 0;
    if (moving) {
      const s = Math.sin(an.phase);
      // hop-y walk: clear bob + squash on contact, readable at play size
      const hop = Math.abs(s);
      z = hop * 0.11;
      sy = 1 + (hop - 0.35) * 0.09; sx = 1 / Math.sqrt(sy);
      rot = p.dir === 1 ? 0.09 : p.dir === 3 ? -0.09 : 0.05;
    } else if (!trapped) {
      const b = Math.sin((now + an.blinkSeed) * 0.004);
      sy = 1 + b * 0.018; sx = 1 - b * 0.012;
    }
    const fx = x, fy = y + FEET;
    if (trapped) {
      const tk = clamp((now - an.trapStart) / 300, 0, 1);
      const frac = clamp(p.trapT / TRAP_TIME, 0, 1);
      const fl = Math.sin(now * 0.004 + an.blinkSeed) * 0.04;
      z = 0.16 + fl;
      const bcx = fx, bcy = fy - 0.5 * CS - z;
      const sc = easeOutBack(tk);
      this.bubbleBack(bcx, bcy, sc, now, frac);
      c.save(); c.globalAlpha = alpha;
      c.translate(fx, fy - z);
      const wob = Math.sin(now * 0.005) * 0.08;
      c.rotate(wob);
      c.scale(0.88, 0.88);
      c.drawImage(spr, -SPR_OX * CS, -SPR_OY * CS, spr.width / T, spr.height / T);
      c.restore();
      this.fronts.push({ x: bcx, y: bcy, s: sc, frac });
      return;
    }
    const teamCol = TEAM_COLORS[((p.team % TEAM_COLORS.length) + TEAM_COLORS.length) % TEAM_COLORS.length];
    c.save();
    c.globalAlpha = alpha;
    c.translate(fx, fy - z);
    if (rot) c.rotate(rot * Math.sin(an.phase * 2) * 0.5);
    c.scale(sx, sy);
    c.globalAlpha = alpha * 0.85;
    c.drawImage(outlineOf(spr, teamCol, T * CS), -SPR_OX * CS, -SPR_OY * CS, spr.width / T, spr.height / T);
    c.globalAlpha = alpha;
    c.drawImage(spr, -SPR_OX * CS, -SPR_OY * CS, spr.width / T, spr.height / T);
    c.restore();
    if (p.shieldT > 0) this.shieldAura(fx, fy - 0.5 * CS, now, p.shieldT);
    if (p.curse > 0) this.curseCloud(fx, fy - 1.35 * CS, now);
  }

  private bubbleBack(x: number, y: number, s: number, now: number, frac: number): void {
    const c = this.c;
    const r = 0.64 * CS * s;
    if (r <= 0.01) return;
    const w = Math.sin(now * 0.007) * 0.05;
    c.save(); c.translate(x, y); c.scale(1 + w, 1 - w);
    const g = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
    g.addColorStop(0, 'rgba(210,248,255,0.2)'); g.addColorStop(0.7, 'rgba(160,225,255,0.3)'); g.addColorStop(1, 'rgba(110,190,255,0.6)');
    c.fillStyle = g; c.fill(circPath(0, 0, r));
    void frac;
    c.restore();
  }
  private bubbleFront(x: number, y: number, s: number, now: number, frac: number): void {
    const c = this.c;
    const r = 0.64 * CS * s;
    if (r <= 0.01) return;
    const danger = frac < 0.32;
    const flash = danger ? (Math.sin(now * (0.012 + (0.32 - frac) * 0.06)) > 0 ? 1 : 0) : 0;
    const jit = danger ? (0.32 - frac) * 0.06 : 0;
    const w = Math.sin(now * 0.007) * 0.05 + (danger ? Math.sin(now * 0.05) * jit : 0);
    c.save(); c.translate(x, y); c.scale(1 + w, 1 - w);
    const th = 0.06 + 0.03 * frac;
    // strong rim: plum outline, iridescent band, white inner line
    const cg = c.createConicGradient(now * 0.0015, 0, 0);
    const stops = ['#7fe7ff', '#b38cff', '#ff8fd0', '#ffe36b', '#8bffc1', '#7fe7ff'];
    stops.forEach((col, i) => cg.addColorStop(i / (stops.length - 1), col));
    c.strokeStyle = rgba(PLUM, 0.75); c.lineWidth = th + 0.05; c.stroke(circPath(0, 0, r));
    c.strokeStyle = flash ? '#ff6b7a' : cg; c.lineWidth = th; c.stroke(circPath(0, 0, r));
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = th * 0.3; c.stroke(circPath(0, 0, r - th * 0.65));
    // highlights
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 0.06; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, r * 0.76, Math.PI * 1.08, Math.PI * 1.38); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.fill(ellPath(-r * 0.32, -r * 0.62, r * 0.1, r * 0.065, -0.6));
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(circPath(r * 0.45, r * 0.45, r * 0.065));
    // countdown: dark track + coloured arc that drains clockwise, green → amber → red
    const ar = r + 0.13;
    c.lineCap = 'round';
    c.strokeStyle = rgba(PLUM, 0.8); c.lineWidth = 0.13; c.stroke(circPath(0, 0, ar));
    c.strokeStyle = danger && flash ? 'rgba(255,90,110,0.55)' : 'rgba(120,100,160,0.55)'; c.lineWidth = 0.07; c.stroke(circPath(0, 0, ar));
    const col = frac > 0.6 ? mix('#ffcf3a', '#3fd27a', (frac - 0.6) / 0.4) : frac > 0.32 ? mix('#ff7a3d', '#ffcf3a', (frac - 0.32) / 0.28) : '#ff3b4f';
    const a1 = -Math.PI / 2 + Math.PI * 2 * frac;
    c.strokeStyle = col; c.lineWidth = 0.08;
    c.beginPath(); c.arc(0, 0, ar, -Math.PI / 2, a1); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.022;
    c.beginPath(); c.arc(0, 0, ar - 0.018, -Math.PI / 2, a1); c.stroke();
    // arc head bead
    part(c, circPath(Math.cos(a1) * ar, Math.sin(a1) * ar, 0.065), danger && flash ? '#ffffff' : col, 0.025);
    if (danger) {
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 0.025; c.lineCap = 'round';
      const k = (0.32 - frac) / 0.32;
      c.beginPath(); c.moveTo(r * 0.3, -r * 0.85); c.lineTo(r * 0.22 + k * 0.05, -r * 0.6); c.lineTo(r * 0.38, -r * 0.45 + k * 0.1); c.stroke();
      c.beginPath(); c.moveTo(-r * 0.85, r * 0.2); c.lineTo(-r * 0.6, r * 0.28); c.lineTo(-r * 0.5 - k * 0.1, r * 0.15); c.stroke();
    }
    c.restore();
  }
  private shieldAura(x: number, y: number, now: number, t: number): void {
    const c = this.c;
    const fade = clamp(t / 20, 0, 1);
    c.save(); c.translate(x, y);
    c.globalAlpha = 0.5 + 0.5 * fade;
    const g = c.createRadialGradient(0, 0, 0.3, 0, 0, 0.62 * CS);
    g.addColorStop(0, 'rgba(255,230,120,0)'); g.addColorStop(0.8, 'rgba(255,215,90,0.28)'); g.addColorStop(1, 'rgba(255,215,90,0)');
    c.fillStyle = g; c.fill(circPath(0, 0, 0.62 * CS));
    c.rotate(now * 0.002);
    c.strokeStyle = '#ffe36b'; c.lineWidth = 0.04; c.setLineDash([0.16, 0.1]);
    c.beginPath(); c.ellipse(0, 0, 0.56 * CS, 0.6 * CS, 0, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; sparkle(c, Math.cos(a) * 0.56 * CS, Math.sin(a) * 0.6 * CS, 0.08, '#fffbe0'); }
    c.restore();
  }
  private curseCloud(x: number, y: number, now: number): void {
    const c = this.c;
    c.save(); c.translate(x, y + Math.sin(now * 0.005) * 0.03);
    const p = new Path2D();
    for (const [cx, cy, r] of [[-0.12, 0, 0.1], [0, -0.05, 0.12], [0.13, 0, 0.1], [0, 0.04, 0.1]] as [number, number, number][]) { p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, Math.PI * 2); }
    c.lineWidth = 0.05; c.strokeStyle = PLUM; c.stroke(p);
    c.fillStyle = '#6a4f99'; c.fill(p);
    c.strokeStyle = '#d9c2ff'; c.lineWidth = 0.025; c.lineCap = 'round';
    c.beginPath(); c.arc(0, -0.01, 0.05, now * 0.01, now * 0.01 + Math.PI * 1.5); c.stroke();
    c.restore();
  }

  private drawFlies(now: number): void {
    const c = this.c;
    this.flies = this.flies.filter(f => now - f.start < 650);
    for (const f of this.flies) {
      const t = (now - f.start) / 650;
      const spr = powerupSprite(f.type, this.T * 0.8);
      const s = 0.8 * (1 + easeOutBack(Math.min(1, t * 3)) * 0.3) * (1 - t * 0.3);
      c.save(); c.globalAlpha = 1 - easeInCubic(t);
      c.drawImage(spr, f.x - s / 2, f.y - 0.4 - t * 1.1 - s / 2, s, s);
      c.restore();
    }
  }

  // ---------------------------------------------------------------- name tags + local marker (device px)
  private tagSprite(name: string, team: number, me: boolean): HTMLCanvasElement {
    const fs = Math.max(10, Math.round(this.T * 0.27));
    const key = `${name}|${team}|${me}|${fs}`;
    let s = this.tagCache.get(key);
    if (s) return s;
    const m = ctx2d(mkCanvas(4, 4));
    const font = `800 ${fs}px ${FONT}`;
    m.font = font;
    const label = name.length > 12 ? name.slice(0, 11) + '…' : name;
    const tw = Math.ceil(m.measureText(label).width);
    const ph = Math.round(fs * 1.45), pw = tw + Math.round(fs * 1.1);
    const pad = 3;
    s = mkCanvas(pw + pad * 2, ph + pad * 2 + Math.round(fs * 0.3));
    const c = ctx2d(s);
    const col = TEAM_COLORS[team % TEAM_COLORS.length];
    const lw = Math.max(1.5, fs * 0.14);
    const p = rrPath(pad, pad, pw, ph, ph / 2);
    c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.lineJoin = 'round'; c.stroke(p);
    const g = c.createLinearGradient(0, pad, 0, pad + ph);
    g.addColorStop(0, lighten(col, 0.25)); g.addColorStop(1, darken(col, 0.12));
    c.fillStyle = g; c.fill(p);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fill(rrPath(pad + ph * 0.25, pad + ph * 0.12, pw - ph * 0.5, ph * 0.28, ph * 0.14));
    // little pointer
    const tp = new Path2D(); const cx = pad + pw / 2;
    tp.moveTo(cx - fs * 0.25, pad + ph - 1); tp.lineTo(cx, pad + ph + fs * 0.28); tp.lineTo(cx + fs * 0.25, pad + ph - 1); tp.closePath();
    c.fillStyle = PLUM; c.fill(tp);
    c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = Math.max(2, fs * 0.22); c.strokeStyle = rgba(darken(col, 0.55), 0.9); c.strokeText(label, cx, pad + ph / 2 + 1);
    c.fillStyle = '#ffffff'; c.fillText(label, cx, pad + ph / 2 + 1);
    if (me) { c.strokeStyle = SUN; c.lineWidth = Math.max(1.5, fs * 0.12); c.stroke(rrPath(pad + lw * 0.2, pad + lw * 0.2, pw - lw * 0.4, ph - lw * 0.4, ph / 2)); }
    if (this.tagCache.size > 80) this.tagCache.clear();
    this.tagCache.set(key, s);
    return s;
  }
  private drawTags(v: GameView, players: { p: PlayerView; x: number; y: number }[], now: number): void {
    const c = this.c, T = this.T;
    for (const { p, x, y } of players) {
      if (p.state === 'dead' || (!p.name && p.id !== this.myId)) continue;
      if (this.hiddenInBush(v, p, x, y)) continue;
      const me = p.id === this.myId;
      const trapped = p.state === 'trapped';
      const top = y + FEET - (trapped ? 1.38 : 1.18) * CS;
      const sx = this.ox + x * T, sy = Math.max(this.oy + top * T, (me ? T * 0.42 : 0) + this.tagSprite(p.name, p.team, me).height + 2);
      const tag = this.tagSprite(p.name, p.team, me);
      c.globalAlpha = me ? 1 : 0.92;
      c.drawImage(tag, Math.round(sx - tag.width / 2), Math.round(sy - tag.height));
      c.globalAlpha = 1;
      if (me) {
        const b = Math.abs(Math.sin(now * 0.006)) * T * 0.1;
        const ay = sy - tag.height - T * 0.08 - b;
        const s = T * 0.17;
        const ap = new Path2D(); ap.moveTo(sx - s, ay - s * 1.1); ap.lineTo(sx + s, ay - s * 1.1); ap.lineTo(sx, ay); ap.closePath();
        c.lineJoin = 'round'; c.lineWidth = Math.max(3, T * 0.07); c.strokeStyle = PLUM; c.stroke(ap);
        c.fillStyle = SUN; c.fill(ap);
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(sx - s * 0.55, ay - s * 0.95, s * 0.6, s * 0.2);
      }
    }
  }

  // ---------------------------------------------------------------- overlays (device px)
  private drawOverlays(v: GameView, now: number, alpha: number): void {
    const c = this.c, W = this.W, H = this.H, T = this.T;
    const cx = W / 2, cy = this.oy + (v.h / 2) * T;
    const big = Math.min(W, H);
    if (v.phase === 'countdown') {
      let rem: number;
      if (v.tick <= COUNTDOWN) rem = (COUNTDOWN - v.tick - alpha) / TICK_RATE;
      else rem = 3 - (now - (this.countdownSeenAt > 0 ? this.countdownSeenAt : now)) / 1000;
      rem = Math.max(0.001, rem);
      const n = Math.min(3, Math.ceil(rem));
      const f = n - rem; // 0 → 1 within this second
      c.fillStyle = rgba(PLUM, 0.22); c.fillRect(0, 0, W, H);
      const sc = f < 0.25 ? 0.4 + easeOutBack(f / 0.25) * 0.6 : 1 - (f - 0.25) * 0.08;
      const a = f > 0.85 ? 1 - (f - 0.85) / 0.15 : 1;
      c.save(); c.globalAlpha = a;
      // burst ring
      c.strokeStyle = rgba('#ffffff', 0.6 * (1 - f)); c.lineWidth = big * 0.012;
      c.beginPath(); c.arc(cx, cy, big * (0.1 + f * 0.2), 0, Math.PI * 2); c.stroke();
      bubbleText(c, String(n), cx, cy, big * 0.22, { top: ['#bff6ff', '#ffe0f0', '#fff3b0'][n - 1], bottom: ['#29c7d8', '#ff6b9a', '#ffc93c'][n - 1], ow: big * 0.22 * 0.085, depth: big * 0.22 * 0.055 }, sc);
      c.restore();
    }
    const goT = now - this.goAt;
    if (goT >= 0 && goT < 1100 && v.phase !== 'ended') {
      const t = goT / 1100;
      const sc = t < 0.2 ? easeOutBack(t / 0.2) : 1 + (t - 0.2) * 0.25;
      c.save(); c.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      this.rays(cx, cy, big * 0.5, now, '#fff3b0', 0.25);
      bubbleText(c, 'Bắt đầu!', cx, cy, big * 0.13, { top: '#fffbe0', bottom: '#ffb52e', ow: big * 0.13 * 0.11, depth: big * 0.13 * 0.07 }, sc, -0.05);
      c.restore();
    }
    const hT = now - this.hurryAt;
    const HD = 1200;
    if (hT >= 0 && hT < HD) {
      // compact ribbon docked on the board's top edge: slides down, holds, slides back up (never covers the centre)
      const t = hT / HD;
      const bh = T * 0.95, bw = Math.min(W * 0.8, T * 7.5);
      const dockY = Math.max(bh * 0.6, this.oy - T * 0.15);
      const k = t < 0.18 ? easeOutBack(t / 0.18) : t > 0.82 ? 1 - easeInCubic((t - 0.82) / 0.18) : 1;
      const yy = lerp(-bh, dockY, k);
      c.save();
      c.globalAlpha = clamp(k * 1.5, 0, 1);
      this.ribbon(cx, yy, bw, bh, '#ff5a5f', '#ffb347', now);
      const wob = Math.sin(now * 0.02) * 0.03;
      bubbleText(c, 'Nhanh lên!', cx, yy - bh * 0.02, bh * 0.62, { top: '#ffffff', bottom: '#ffe36b' }, 1 + wob, -0.02);
      c.restore();
    }
    if ((v.phase === 'ended' || v.result) && this.endAt > 0) {
      const t = clamp((now - this.endAt) / 600, 0, 1);
      const res = v.result;
      let kind: 'win' | 'lose' | 'draw' = 'draw';
      let sub = '';
      if (res) {
        if (res.winnerTeam === -1) kind = 'draw';
        else {
          const me = this.myId ? v.players.find(p => p.id === this.myId) : undefined;
          if (me) kind = me.team === res.winnerTeam ? 'win' : 'lose';
          else {
            kind = 'win';
            const wp = v.players.filter(p => p.team === res.winnerTeam);
            sub = wp.length === 1 ? wp[0].name : 'Đội ' + (TEAM_NAMES[res.winnerTeam] ?? '');
          }
        }
      }
      c.fillStyle = rgba(PLUM, 0.38 * t); c.fillRect(0, 0, W, H);
      const text = kind === 'win' ? 'Chiến thắng!' : kind === 'lose' ? 'Thất bại' : 'Hòa';
      const sc = easeOutBack(t);
      if (kind === 'win') {
        this.rays(cx, cy, big * 0.6, now, '#fff3b0', 0.3 * t);
        if (this.rnd() < 0.6) this.ps.spawn('confetti', this.rnd() * v.w, -1, 0, { vy: 2 + this.rnd() * 2, vx: (this.rnd() - 0.5), screen: true, size: 0.08, rot: this.rnd() * 6, vr: 5, max: 3.5, color: ['#ff5d8f', '#ffd23f', '#5fd2ff', '#8be36b', '#b28dff'][Math.floor(this.rnd() * 5)] });
      }
      const ribbonCol: [string, string] = kind === 'win' ? ['#ffb52e', '#ffe36b'] : kind === 'lose' ? ['#6c7bb8', '#9aa8e0'] : ['#a46bff', '#d1b3ff'];
      c.save(); c.translate(cx, cy); c.scale(sc, sc); c.translate(-cx, -cy);
      this.ribbon(cx, cy + T * 0.2, Math.min(W * 0.92, T * 14), T * 2.1, ribbonCol[0], ribbonCol[1], now);
      const txtCol = kind === 'win' ? { top: '#fffef0', bottom: '#ffd84a' } : kind === 'lose' ? { top: '#ffffff', bottom: '#cfe0ff' } : { top: '#ffffff', bottom: '#f0d9ff' };
      bubbleText(c, text, cx, cy - T * 0.05, T * 1.35, txtCol);
      if (sub) bubbleText(c, sub, cx, cy + T * 1.25, T * 0.5, { top: '#ffffff', bottom: '#ffe9b0', depth: T * 0.03 });
      c.restore();
    }
  }
  private rays(x: number, y: number, r: number, now: number, col: string, a: number): void {
    const c = this.c;
    c.save(); c.translate(x, y); c.rotate(now * 0.0004);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    for (let k = 0; k < 12; k++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(r * 0.14, -r); c.lineTo(-r * 0.14, -r); c.closePath(); c.fill(); }
    c.restore();
  }
  private ribbon(x: number, y: number, w: number, h: number, c0: string, c1: string, now: number): void {
    const c = this.c;
    const lw = Math.max(3, h * 0.07);
    const tail = h * 0.55;
    // folded tails
    for (const s of [-1, 1]) {
      const p = new Path2D();
      const ex = x + s * (w / 2 - tail * 0.3);
      p.moveTo(ex, y - h * 0.32); p.lineTo(ex + s * tail * 1.3, y - h * 0.32); p.lineTo(ex + s * tail * 0.85, y + h * 0.1); p.lineTo(ex + s * tail * 1.3, y + h * 0.55); p.lineTo(ex, y + h * 0.55); p.closePath();
      c.lineJoin = 'round'; c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke(p);
      c.fillStyle = darken(c0, 0.25); c.fill(p);
    }
    const body = rrPath(x - w / 2, y - h / 2, w, h, h * 0.22);
    c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke(body);
    const g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, c1); g.addColorStop(0.55, c0); g.addColorStop(1, darken(c0, 0.18));
    c.fillStyle = g; c.fill(body);
    c.save(); c.clip(body);
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(x - w / 2, y - h / 2, w, h * 0.3);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    const off = (now * 0.05) % (h * 0.8);
    for (let k = -2; k < w / (h * 0.8) + 2; k++) { const sx = x - w / 2 + k * h * 0.8 + off; c.beginPath(); c.moveTo(sx, y - h / 2); c.lineTo(sx + h * 0.35, y - h / 2); c.lineTo(sx - h * 0.15, y + h / 2); c.lineTo(sx - h * 0.5, y + h / 2); c.closePath(); c.fill(); }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = Math.max(1.5, h * 0.035); c.setLineDash([h * 0.12, h * 0.09]);
    c.stroke(rrPath(x - w / 2 + h * 0.12, y - h / 2 + h * 0.12, w - h * 0.24, h - h * 0.24, h * 0.14));
    c.setLineDash([]);
  }
}

export function createRendererImpl(canvas: HTMLCanvasElement): RendererAPI { return new Renderer(canvas); }
