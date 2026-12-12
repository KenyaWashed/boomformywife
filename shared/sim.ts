// Blastopia authoritative deterministic simulation. Runs on the server (GameRoom DO, 30 Hz)
// and on the client for local/practice matches. Pure TS: no DOM, no Node APIs.
//
// Only `import type` from types.ts: that file declares enums, which node's strip-only
// TypeScript mode cannot load. Tile / item codes are therefore plain numbers here.
import type {
  BombView, Dir, FlameView, GameEvent, GameView, Input, ItemType, ItemView, Look,
  MatchConfig, MatchResult, Phase, PlayerState, PlayerView,
} from './types.ts';
import {
  BASE_SPEED, BOMB_FUSE, BOMB_SLIDE_SPEED, COUNTDOWN, DT, FLAME_TIME, ITEM_DROP_CHANCE,
  MATCH_TIME, MAX_BOMBS, MAX_RANGE, MAX_SPEED_LEVEL, RESCUE_INVULN, SHIELD_TIME, SPAWN_INVULN,
  SPEED_STEP, START_BOMBS, START_RANGE, SUDDEN_DEATH_AT, SUDDEN_DEATH_END, TOUCH_DIST,
  TRAP_TIME, TRAPPED_SPEED,
} from './constants.ts';
import { Rng, mixSeed } from './rng.ts';
import { buildArena, spiralOrder, DIR_X, DIR_Y, T_BLOCK, T_BUSH, T_CRATE, T_EMPTY, T_WALL } from './maps.ts';
import { BotBrain, botUpdate } from './bot.ts';

// Item codes (mirror ItemType enum)
export const I_BOMB = 1, I_FIRE = 2, I_SPEED = 3, I_KICK = 4, I_NEEDLE = 5, I_SHIELD = 6, I_MAXFIRE = 7, I_CURSE = 8;
/** drop weights indexed by item code (index 0 unused) */
const DROP_WEIGHTS = [0, 30, 30, 22, 6, 5, 4, 2, 1];
export const MAX_CONSUMABLES = 3;
export const CURSE_TIME = 8 * 30;
export const CORNER_ASSIST = 0.2;

// Flame kind codes
const FK_CENTER = 1, FK_H = 2, FK_V = 3, FK_END = 4; // FK_END + dir
const FLAME_KIND_NAMES: FlameView['kind'][] = ['center', 'center', 'h', 'v', 'end-0', 'end-1', 'end-2', 'end-3'];

// ------------------------------------------------------------------ movement (shared with client prediction)

export interface Body { x: number; y: number }
export type BlockedFn = (tx: number, ty: number) => boolean;
/** Filled by moveBody: the tile that stopped forward movement (when `hit` is true). */
export const moveHit = { hit: false, x: 0, y: 0 };

function blk(horiz: boolean, fa: number, fp: number, blocked: BlockedFn): boolean {
  return horiz ? blocked(fa, fp) : blocked(fp, fa);
}

/**
 * Move a body (centre position in tile units) `dist` tiles in `dir` with grid-locked,
 * lane-centring movement and corner forgiveness. Never moves the body into a blocked tile.
 * Pure function of its inputs: used by the sim and by client-side prediction.
 * Returns true if the body moved.
 */
export function moveBody(b: Body, dir: Dir, dist: number, blocked: BlockedFn): boolean {
  moveHit.hit = false;
  const horiz = dir === 1 || dir === 3;
  const s = horiz ? DIR_X[dir] : DIR_Y[dir];
  let a = horiz ? b.x : b.y;      // forward axis
  let p = horiz ? b.y : b.x;      // perpendicular axis
  const a0 = a, p0 = p;
  let rem = dist;

  // 1) perpendicular alignment (lane centring / corner slide)
  const cp = Math.floor(p);
  const lp = cp + 0.5;
  const o = p - lp;
  let lane = cp;
  if (Math.abs(o) > 1e-6) {
    const ca = Math.floor(a);
    let target = lp;
    if (blk(horiz, ca + s, cp, blocked)) {
      const side = o > 0 ? 1 : -1;
      if (Math.abs(o) >= CORNER_ASSIST && !blk(horiz, ca + s, cp + side, blocked) && !blk(horiz, ca, cp + side, blocked)) {
        target = lp + side;
      }
    }
    const need = Math.abs(target - p);
    const mv = Math.min(rem, need);
    if (mv >= need - 1e-9) { p = target; rem -= need; lane = Math.floor(target); }
    else { p += (target > p ? 1 : -1) * mv; rem = 0; }
  }

  // 2) forward movement along the lane
  let guard = 4;
  while (rem > 1e-9 && guard-- > 0) {
    const ca = Math.floor(a);
    const center = ca + 0.5;
    const rel = (a - center) * s;          // > 0: past the centre toward the tile ahead
    if (rel < -1e-9) {
      const mv = Math.min(rem, -rel);
      if (mv >= -rel - 1e-9) { a = center; rem -= -rel; } else { a += s * mv; rem = 0; }
      continue;
    }
    if (blk(horiz, ca + s, lane, blocked)) {
      moveHit.hit = true;
      if (horiz) { moveHit.x = ca + s; moveHit.y = lane; } else { moveHit.x = lane; moveHit.y = ca + s; }
      break;
    }
    const toNext = 1 - rel;
    if (rem >= toNext - 1e-9) { a = center + s; rem -= toNext; }
    else { a += s * rem; rem = 0; }
  }

  if (horiz) { b.x = a; b.y = p; } else { b.y = a; b.x = p; }
  return a !== a0 || p !== p0;
}

/** Movement speed in tiles per second. */
export function speedOf(level: number, curse: number, trapped: boolean): number {
  if (trapped) return TRAPPED_SPEED;
  const v = BASE_SPEED + Math.min(level, MAX_SPEED_LEVEL) * SPEED_STEP;
  return curse === 1 ? v * 0.5 : v;
}

// ------------------------------------------------------------------ cosmetics

/**
 * Give every player of a match a distinguishable body tint (Look.color is purely cosmetic).
 * Humans keep their own look and only get another colour when someone listed before them has
 * the same character + colour; bots get the least-used colour that is free for their character.
 * Returns copies (looks are cloned); input order is kept.
 */
export function distinctColors<P extends { look: Look; bot: boolean }>(players: P[]): P[] {
  const out = players.map(p => ({ ...p, look: { ...p.look } }));
  const used = new Set<string>();
  const count = new Array(8).fill(0);
  const key = (l: Look) => l.char + '|' + l.color;
  const pickColor = (l: Look, start: number): number => {
    let best = -1;
    for (let k = 0; k < 8; k++) {
      const c = (start + k) & 7;
      if (used.has(l.char + '|' + c)) continue;
      if (best < 0 || count[c] < count[best]) best = c;
    }
    return best < 0 ? (l.color & 7) : best;
  };
  const order = [...out.filter(p => !p.bot), ...out.filter(p => p.bot)];
  for (const p of order) {
    const l = p.look;
    const c0 = Number.isInteger(l.color) ? (l.color & 7) : 0;
    l.color = c0;
    if (p.bot ? (count[c0] > 0 || used.has(key(l))) : used.has(key(l))) l.color = pickColor(l, c0 + 1);
    used.add(key(l));
    count[l.color]++;
  }
  return out;
}

// ------------------------------------------------------------------ internal state

export interface SimPlayer {
  idx: number;
  id: string;
  name: string;
  team: number;
  look: Look;
  bot: boolean;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  state: PlayerState;
  trapT: number;
  trappedBy: number;     // player idx whose flame trapped us, -1 none
  invulnT: number;
  shieldT: number;
  speed: number;
  bombs: number;
  range: number;
  kick: boolean;
  needles: number;
  shields: number;
  curse: number;
  curseT: number;
  kills: number;
  rescues: number;
  active: number;        // bombs currently on the field
  pass: number[];        // bomb ids this player may overlap (walk-off)
  inDir: Dir | -1;
  inBomb: boolean;
  inItem: boolean;
  deathTick: number;
  /** -1 alive; else idx of player credited / responsible; -2 environment (sudden death) */
  deathBy: number;
  /** state the player was in when eliminated ('alive' when crushed while free) */
  diedAs: PlayerState;
  selfKill: boolean;
  brain: BotBrain | null;
}

export interface SimBomb {
  id: number;
  owner: number;
  x: number;             // centre (tile units)
  y: number;
  tx: number;            // occupied/reserved tile
  ty: number;
  fuse: number;
  range: number;
  slide: Dir | -1;
  skin?: string;
  dead: boolean;
}

export class Sim {
  readonly config: MatchConfig;
  readonly w: number;
  readonly h: number;
  readonly theme: string;
  readonly mapId: string;
  readonly mode: MatchConfig['mode'];
  /** @internal tile grid */ grid: Uint8Array;
  /** @internal */ items: Uint8Array;
  /** @internal */ flameT: Int16Array;
  /** @internal */ flameKind: Uint8Array;
  /** @internal */ flameOwner: Int16Array;
  /** @internal */ bombAt: (SimBomb | null)[];
  /** @internal */ bombs: SimBomb[] = [];
  /** @internal */ players: SimPlayer[] = [];
  /** @internal */ rng: Rng;
  /** @internal */ botRng: Rng;
  /** @internal ticks since 'go' */ playTick = 0;
  /** @internal */ suddenDeath = false;
  /** @internal shared per-tick bot scratch (danger maps etc.), owned by bot.ts */ botShared: unknown = null;
  private _tick = 0;
  private _phase: Phase = 'countdown';
  private _result: MatchResult | undefined;
  private nextBombId = 1;
  private spiral: number[];
  private spiralI = 0;
  /** sudden death: tiles closed so far / closable tiles counted when it started */
  private sdDone = 0;
  private sdTotal = 0;
  private crateHit: Uint8Array;
  private crateList: number[] = [];
  private curP: SimPlayer | null = null;
  private events: GameEvent[] = [];
  private readonly blockedForCur: BlockedFn;

  get tick(): number { return this._tick; }
  get phase(): Phase { return this._phase; }
  get result(): MatchResult | undefined { return this._result; }

  constructor(config: MatchConfig) {
    this.config = config;
    this.mode = config.mode;
    this.rng = new Rng(mixSeed(config.seed, 0x51a7));
    this.botRng = new Rng(mixSeed(config.seed, 0xb07));
    const ffa = config.mode !== 'team';
    const teams = config.players.map((p, i) => (ffa ? i : (p.team | 0)));
    const arena = buildArena(config.mapId, teams.map(t => ({ team: t })), config.mode, this.rng);
    this.w = arena.w; this.h = arena.h;
    this.mapId = arena.map.id;
    this.theme = arena.map.theme;
    this.grid = arena.grid;
    const n = this.w * this.h;
    this.items = new Uint8Array(n);
    this.flameT = new Int16Array(n);
    this.flameKind = new Uint8Array(n);
    this.flameOwner = new Int16Array(n).fill(-1);
    this.crateHit = new Uint8Array(n);
    this.bombAt = new Array(n).fill(null);
    this.spiral = spiralOrder(this.w, this.h);
    config.players.forEach((cp, i) => {
      const s = arena.spawns[i];
      this.players.push({
        idx: i, id: cp.id, name: cp.name, team: teams[i], look: cp.look, bot: !!cp.bot,
        x: s.x + 0.5, y: s.y + 0.5, dir: 2, moving: false, state: 'alive',
        trapT: 0, trappedBy: -1, invulnT: SPAWN_INVULN, shieldT: 0,
        speed: 0, bombs: START_BOMBS, range: START_RANGE, kick: false, needles: 0, shields: 0,
        curse: 0, curseT: 0, kills: 0, rescues: 0, active: 0, pass: [],
        inDir: -1, inBomb: false, inItem: false, deathTick: -1, deathBy: -1, diedAs: 'alive', selfKill: false,
        brain: cp.bot ? new BotBrain(this.botRng, i) : null,
      });
    });
    this.blockedForCur = (tx, ty) => this.blockedFor(this.curP, tx, ty);
  }

  // ---------------------------------------------------------------- public API

  setInput(playerId: string, input: Input): void {
    const p = this.players.find(q => q.id === playerId);
    if (!p || p.bot) return;
    const d = input.dir;
    p.inDir = d === 0 || d === 1 || d === 2 || d === 3 ? d : -1;
    if (input.bomb) p.inBomb = true;
    if (input.item) p.inItem = true;
  }

  setBot(playerId: string, isBot: boolean): void {
    const p = this.players.find(q => q.id === playerId);
    if (!p) return;
    p.bot = isBot;
    p.inDir = -1; p.inBomb = false; p.inItem = false;
    p.brain = isBot ? new BotBrain(this.botRng, p.idx) : null;
  }

  step(): GameEvent[] {
    const ev: GameEvent[] = (this.events = []);
    this._tick++;
    this.decayFlames();
    if (this._phase === 'countdown') {
      if (this._tick >= COUNTDOWN) { this._phase = 'playing'; ev.push({ t: 'go' }); }
      return ev;
    }
    if (this._phase === 'ended') return ev;

    this.playTick++;
    if (this.playTick === SUDDEN_DEATH_AT) { this.startSuddenDeath(); ev.push({ t: 'hurry' }); }

    // bots decide
    for (const p of this.players) if (p.bot && p.state !== 'dead' && p.brain) botUpdate(this, p);

    // players act and move
    for (const p of this.players) this.updatePlayer(p);
    this.updatePass();
    this.updateBombs();
    this.explode();
    this.checkTraps();
    this.updateTrapped();
    this.pickups();
    if (this.suddenDeath) this.updateSuddenDeath();
    this.checkEnd();
    return ev;
  }

  view(): GameView {
    const players: PlayerView[] = this.players.map(p => ({
      id: p.id, name: p.name, team: p.team, x: round3(p.x), y: round3(p.y), dir: p.dir, moving: p.moving,
      state: p.state, trapT: p.trapT, invulnT: p.invulnT, shieldT: p.shieldT, speed: p.speed,
      bombs: p.bombs, range: p.range, kick: p.kick, needles: p.needles, shields: p.shields,
      curse: p.curse, curseT: p.curseT, look: p.look, bot: p.bot, kills: p.kills, rescues: p.rescues,
    }));
    const bombs: BombView[] = [];
    for (const b of this.bombs) {
      if (b.dead) continue;
      const bv: BombView = { id: b.id, owner: this.players[b.owner]?.id ?? '', x: round3(b.x), y: round3(b.y), fuse: b.fuse, range: b.range, sliding: b.slide };
      if (b.skin) bv.skin = b.skin;
      bombs.push(bv);
    }
    const flames: FlameView[] = [];
    const items: ItemView[] = [];
    const w = this.w, n = w * this.h;
    for (let i = 0; i < n; i++) {
      if (this.flameT[i] > 0) flames.push({ x: i % w, y: (i / w) | 0, t: this.flameT[i], kind: FLAME_KIND_NAMES[this.flameKind[i]] ?? 'center' });
      if (this.items[i]) items.push({ x: i % w, y: (i / w) | 0, type: this.items[i] as ItemType });
    }
    const v: GameView = {
      tick: this._tick, phase: this._phase,
      timeLeft: Math.max(0, MATCH_TIME - this.playTick),
      mapId: this.mapId, theme: this.theme, w: this.w, h: this.h,
      grid: Array.from(this.grid), players, bombs, flames, items, suddenDeath: this.suddenDeath,
    };
    if (this._result) v.result = this._result;
    return v;
  }

  // ---------------------------------------------------------------- helpers

  /** @internal */
  inside(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  /** @internal Static + bomb blocking for a specific player (honours walk-off pass set). */
  blockedFor(p: SimPlayer | null, tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return true;
    const i = ty * this.w + tx;
    const t = this.grid[i];
    if (t === T_WALL || t === T_CRATE || t === T_BLOCK) return true;
    const b = this.bombAt[i];
    if (b && !(p && p.pass.indexOf(b.id) >= 0)) return true;
    return false;
  }

  private emit(e: GameEvent): void { this.events.push(e); }

  private decayFlames(): void {
    const f = this.flameT;
    for (let i = 0; i < f.length; i++) if (f[i] > 0 && --f[i] === 0) { this.flameKind[i] = 0; this.flameOwner[i] = -1; }
  }

  private updatePlayer(p: SimPlayer): void {
    p.moving = false;
    if (p.state === 'dead') { p.inBomb = p.inItem = false; return; }
    if (p.invulnT > 0) p.invulnT--;
    if (p.shieldT > 0) p.shieldT--;
    if (p.curseT > 0 && --p.curseT === 0) p.curse = 0;

    // consumables
    if (p.inItem) {
      if (p.state === 'trapped') {
        if (p.needles > 0) {
          p.needles--; p.state = 'alive'; p.trapT = 0; p.trappedBy = -1; p.invulnT = RESCUE_INVULN;
          this.emit({ t: 'needle', id: p.id });
        }
      } else if (p.shields > 0 && p.shieldT === 0) {
        p.shields--; p.shieldT = SHIELD_TIME;
        this.emit({ t: 'shield', id: p.id });
      }
    }

    // bombs (placed at the tile the player is on at the start of the tick)
    if (p.state === 'alive' && (p.inBomb || p.curse === 3)) this.placeBomb(p);

    // movement
    let d = p.inDir;
    if (d !== -1 && p.curse === 2) d = ((d + 2) & 3) as Dir;
    if (d !== -1) {
      p.dir = d;
      const dist = speedOf(p.speed, p.curse, p.state === 'trapped') * DT;
      this.curP = p;
      p.moving = moveBody(p, d, dist, this.blockedForCur);
      this.curP = null;
      if (moveHit.hit && p.kick && p.state === 'alive') this.tryKick(p, d, moveHit.x, moveHit.y);
    }

    p.inBomb = false; p.inItem = false;
  }

  private tryKick(p: SimPlayer, d: Dir, tx: number, ty: number): void {
    if (!this.inside(tx, ty)) return;
    const b = this.bombAt[ty * this.w + tx];
    if (!b || b.slide !== -1 || p.pass.indexOf(b.id) >= 0) return;
    if (this.bombSlideBlocked(b, tx + DIR_X[d], ty + DIR_Y[d])) return;
    b.slide = d;
    this.emit({ t: 'kick', x: tx, y: ty, id: p.id });
  }

  /** @internal can a bomb in `b` enter tile (tx,ty)? */
  bombSlideBlocked(b: SimBomb, tx: number, ty: number): boolean {
    if (!this.inside(tx, ty)) return true;
    const i = ty * this.w + tx;
    const t = this.grid[i];
    if (t === T_WALL || t === T_CRATE || t === T_BLOCK) return true;
    const o = this.bombAt[i];
    if (o && o !== b) return true;
    if (this.items[i]) return true;
    for (const q of this.players) {
      if (q.state === 'dead') continue;
      if (Math.abs(q.x - (tx + 0.5)) < 0.95 && Math.abs(q.y - (ty + 0.5)) < 0.95) return true;
    }
    return false;
  }

  private placeBomb(p: SimPlayer): void {
    if (p.active >= p.bombs) return;
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    if (!this.inside(tx, ty)) return;
    const i = ty * this.w + tx;
    if (this.bombAt[i]) return;
    const t = this.grid[i];
    if (t === T_WALL || t === T_CRATE || t === T_BLOCK) return;
    const b: SimBomb = {
      id: this.nextBombId++, owner: p.idx, x: tx + 0.5, y: ty + 0.5, tx, ty,
      fuse: BOMB_FUSE, range: p.range, slide: -1, skin: p.look.bombSkin, dead: false,
    };
    this.bombs.push(b);
    this.bombAt[i] = b;
    p.active++;
    // everyone standing on it may walk off
    for (const q of this.players) {
      if (q.state === 'dead') continue;
      if (Math.abs(q.x - b.x) < 1 - 1e-6 && Math.abs(q.y - b.y) < 1 - 1e-6) q.pass.push(b.id);
    }
    this.emit({ t: 'bomb', x: tx, y: ty, owner: p.id });
  }

  private updatePass(): void {
    for (const p of this.players) {
      if (!p.pass.length) continue;
      for (let k = p.pass.length - 1; k >= 0; k--) {
        const id = p.pass[k];
        let keep = false;
        if (p.state !== 'dead') {
          for (const b of this.bombs) {
            if (b.id === id && !b.dead) {
              keep = Math.abs(p.x - (b.tx + 0.5)) < 1 - 1e-6 && Math.abs(p.y - (b.ty + 0.5)) < 1 - 1e-6;
              break;
            }
          }
        }
        if (!keep) p.pass.splice(k, 1);
      }
    }
  }

  private updateBombs(): void {
    const w = this.w;
    const stepLen = BOMB_SLIDE_SPEED * DT;
    for (const b of this.bombs) {
      if (b.dead) continue;
      b.fuse--;
      if (b.slide === -1) continue;
      const d = b.slide;
      let rem = stepLen;
      let guard = 4;
      while (rem > 1e-9 && guard-- > 0) {
        const cx = b.tx + 0.5, cy = b.ty + 0.5;
        const dist = Math.abs(cx - b.x) + Math.abs(cy - b.y); // distance to reserved tile centre
        if (dist > 1e-9) {
          const mv = Math.min(rem, dist);
          if (mv >= dist - 1e-9) { b.x = cx; b.y = cy; } else { b.x += DIR_X[d] * mv; b.y += DIR_Y[d] * mv; }
          rem -= mv;
          continue;
        }
        // at a tile centre: lit by a flame? stop and detonate later this tick
        if (this.flameT[b.ty * w + b.tx] > 0) { b.slide = -1; break; }
        const nx = b.tx + DIR_X[d], ny = b.ty + DIR_Y[d];
        if (this.bombSlideBlocked(b, nx, ny)) { b.slide = -1; break; }
        this.bombAt[b.ty * w + b.tx] = null;
        b.tx = nx; b.ty = ny;
        this.bombAt[ny * w + nx] = b;
      }
    }
  }

  private setFlame(i: number, kind: number, owner: number): void {
    const cur = this.flameKind[i];
    let k = kind;
    if (this.flameT[i] > 0 && cur) {
      if (cur === FK_CENTER || kind === FK_CENTER) k = FK_CENTER;
      else {
        const curH = cur === FK_H || cur === FK_END + 1 || cur === FK_END + 3;
        const newH = kind === FK_H || kind === FK_END + 1 || kind === FK_END + 3;
        if (curH !== newH) k = FK_CENTER;
        else if (cur === FK_H || cur === FK_V) k = cur;           // keep the through-piece
        else if (kind >= FK_END && cur >= FK_END && kind !== cur) k = newH ? FK_H : FK_V; // two tips meeting
      }
    }
    this.flameKind[i] = k;
    this.flameT[i] = FLAME_TIME;
    this.flameOwner[i] = owner;
  }

  private explode(): void {
    const w = this.w;
    const queue: SimBomb[] = [];
    for (const b of this.bombs) {
      if (b.dead) continue;
      if (b.fuse <= 0 || this.flameT[b.ty * w + b.tx] > 0) queue.push(b);
    }
    if (!queue.length) return;
    while (queue.length) {
      const b = queue.shift()!;
      if (b.dead) continue;
      b.dead = true;
      const owner = this.players[b.owner];
      if (owner) owner.active = Math.max(0, owner.active - 1);
      const ci = b.ty * w + b.tx;
      if (this.bombAt[ci] === b) this.bombAt[ci] = null;
      const tiles: [number, number][] = [[b.tx, b.ty]];
      this.setFlame(ci, FK_CENTER, b.owner);
      for (let d = 0; d < 4; d++) {
        const dx = DIR_X[d], dy = DIR_Y[d];
        for (let k = 1; k <= b.range; k++) {
          const x = b.tx + dx * k, y = b.ty + dy * k;
          if (!this.inside(x, y)) break;
          const i = y * w + x;
          const t = this.grid[i];
          if (t === T_WALL || t === T_BLOCK) break;
          const through = dx !== 0 ? FK_H : FK_V;
          if (t === T_CRATE) {
            this.setFlame(i, FK_END + d, b.owner);
            tiles.push([x, y]);
            if (!this.crateHit[i]) { this.crateHit[i] = 1; this.crateList.push(i); }
            break;
          }
          const ob = this.bombAt[i];
          if (ob && !ob.dead) {
            this.setFlame(i, through, b.owner);
            tiles.push([x, y]);
            queue.push(ob);
            break;
          }
          if (t === T_BUSH) { this.grid[i] = T_EMPTY; this.emit({ t: 'bush', x, y }); }
          if (this.items[i]) { this.items[i] = 0; this.emit({ t: 'itemBurn', x, y }); }
          // tip if this is the last tile of the arm
          const nx = x + dx, ny = y + dy;
          const last = k === b.range || !this.inside(nx, ny) || this.grid[ny * w + nx] === T_WALL || this.grid[ny * w + nx] === T_BLOCK;
          this.setFlame(i, last ? FK_END + d : through, b.owner);
          tiles.push([x, y]);
        }
      }
      this.emit({ t: 'boom', x: b.tx, y: b.ty, range: b.range, tiles });
    }
    // purge dead bombs
    let j = 0;
    for (const b of this.bombs) if (!b.dead) this.bombs[j++] = b;
    this.bombs.length = j;
    // crates break and may drop items (after all blasts, so new items are not burned this tick)
    for (const i of this.crateList) {
      this.crateHit[i] = 0;
      if (this.grid[i] !== T_CRATE) continue;
      this.grid[i] = T_EMPTY;
      const x = i % w, y = (i / w) | 0;
      this.emit({ t: 'crate', x, y });
      if (this.rng.chance(ITEM_DROP_CHANCE)) this.items[i] = this.rng.weighted(DROP_WEIGHTS);
    }
    this.crateList.length = 0;
  }

  private checkTraps(): void {
    const w = this.w;
    for (const p of this.players) {
      if (p.state !== 'alive' || p.invulnT > 0 || p.shieldT > 0) continue;
      const tx = Math.floor(p.x), ty = Math.floor(p.y);
      if (!this.inside(tx, ty)) continue;
      const i = ty * w + tx;
      if (this.flameT[i] > 0) {
        p.state = 'trapped';
        p.trapT = TRAP_TIME;
        p.trappedBy = this.flameOwner[i];
        p.curse = 0; p.curseT = 0;
        const by = this.players[p.trappedBy];
        this.emit({ t: 'trap', id: p.id, by: by ? by.id : '' });
      }
    }
  }

  private kill(p: SimPlayer, by: number, env = false): void {
    p.diedAs = p.state;
    p.state = 'dead';
    p.trapT = 0;
    p.deathTick = this._tick;
    p.deathBy = env ? -2 : by;
    p.selfKill = !env && (by === p.idx || by < 0);
    p.pass.length = 0;
    const killer = by >= 0 ? this.players[by] : undefined;
    const credit = killer && killer !== p && killer.team !== p.team ? killer : undefined;
    if (credit) credit.kills++;
    this.emit({ t: 'pop', id: p.id, by: credit ? credit.id : null });
  }

  private updateTrapped(): void {
    const ps = this.players;
    for (const t of ps) {
      if (t.state !== 'trapped') continue;
      // touch by another live player
      let best: SimPlayer | null = null, bd = TOUCH_DIST;
      for (const q of ps) {
        if (q === t || q.state !== 'alive') continue;
        const d = Math.hypot(q.x - t.x, q.y - t.y);
        if (d < bd) { bd = d; best = q; }
      }
      if (best) {
        if (best.team === t.team) {
          t.state = 'alive'; t.trapT = 0; t.trappedBy = -1; t.invulnT = RESCUE_INVULN;
          best.rescues++;
          this.emit({ t: 'rescue', id: t.id, by: best.id });
        } else {
          this.kill(t, best.idx);
        }
        continue;
      }
      if (--t.trapT <= 0) this.kill(t, t.trappedBy);
    }
  }

  private pickups(): void {
    const w = this.w;
    for (const p of this.players) {
      if (p.state !== 'alive') continue;
      const tx = Math.floor(p.x), ty = Math.floor(p.y);
      if (!this.inside(tx, ty)) continue;
      const i = ty * w + tx;
      const it = this.items[i];
      if (!it) continue;
      this.items[i] = 0;
      switch (it) {
        case I_BOMB: p.bombs = Math.min(MAX_BOMBS, p.bombs + 1); break;
        case I_FIRE: p.range = Math.min(MAX_RANGE, p.range + 1); break;
        case I_SPEED: p.speed = Math.min(MAX_SPEED_LEVEL, p.speed + 1); break;
        case I_KICK: p.kick = true; break;
        case I_NEEDLE: p.needles = Math.min(MAX_CONSUMABLES, p.needles + 1); break;
        case I_SHIELD: p.shields = Math.min(MAX_CONSUMABLES, p.shields + 1); break;
        case I_MAXFIRE: p.range = MAX_RANGE; break;
        case I_CURSE: break;
      }
      this.emit({ t: 'item', x: tx, y: ty, type: it as ItemType, id: p.id });
      if (it === I_CURSE) {
        p.curse = 1 + this.rng.int(3);
        p.curseT = CURSE_TIME;
        this.emit({ t: 'curse', id: p.id, kind: p.curse });
      }
    }
  }

  private startSuddenDeath(): void {
    this.suddenDeath = true;
    this.spiralI = 0;
    this.sdDone = 0;
    let n = 0;
    for (const i of this.spiral) { const t = this.grid[i]; if (t !== T_WALL && t !== T_BLOCK) n++; }
    this.sdTotal = n;
  }

  /** Play tick at which the k-th (0-based) closable tile closes: evenly spread so that the whole
   *  arena is closed by SUDDEN_DEATH_END. */
  private sdCloseAt(k: number): number {
    const window = Math.max(1, SUDDEN_DEATH_END - SUDDEN_DEATH_AT);
    return SUDDEN_DEATH_AT + Math.floor(k * window / Math.max(1, this.sdTotal - 1));
  }

  private updateSuddenDeath(): void {
    while (this.sdDone < this.sdTotal && this.playTick >= this.sdCloseAt(this.sdDone)) {
      if (!this.closeNextTile()) { this.sdDone = this.sdTotal; break; }
      this.sdDone++;
    }
  }

  /** Close the next open tile of the spiral. Returns false when nothing is left to close. */
  private closeNextTile(): boolean {
    const w = this.w;
    while (this.spiralI < this.spiral.length) {
      const i = this.spiral[this.spiralI++];
      const t = this.grid[i];
      if (t === T_WALL || t === T_BLOCK) continue;
      this.grid[i] = T_BLOCK;
      this.items[i] = 0;
      this.flameT[i] = 0; this.flameKind[i] = 0; this.flameOwner[i] = -1;
      const b = this.bombAt[i];
      if (b) {
        b.dead = true; this.bombAt[i] = null;
        const o = this.players[b.owner]; if (o) o.active = Math.max(0, o.active - 1);
        this.bombs = this.bombs.filter(q => !q.dead);
      }
      const x = i % w, y = (i / w) | 0;
      this.emit({ t: 'block', x, y });
      for (const p of this.players) {
        if (p.state === 'dead') continue;
        const ptx = Math.floor(p.x), pty = Math.floor(p.y);
        if (ptx === x && pty === y) { this.kill(p, -1, true); continue; }
        // partially overlapping: push back to own tile centre
        if (Math.abs(p.x - (x + 0.5)) < 1 && Math.abs(p.y - (y + 0.5)) < 1) { p.x = ptx + 0.5; p.y = pty + 0.5; }
      }
      return true;
    }
    return false;
  }

  private checkEnd(): void {
    if (this._phase !== 'playing') return;
    const teams = new Set<number>();
    for (const p of this.players) if (p.state !== 'dead') teams.add(p.team);
    let winner: number | -1 | null = null;
    if (teams.size === 0) winner = this.wipeoutWinner();
    else if (teams.size === 1) {
      const t = teams.values().next().value as number;
      if (this.players.some(p => p.team === t && p.state === 'alive')) winner = t;
    }
    if (winner === null && this.playTick >= MATCH_TIME) winner = this.timeoutWinner();
    if (winner === null) return;
    // single-player practice: nobody to beat -> do not end until time runs out
    if (this.players.length === 1 && winner !== -1 && this.playTick < MATCH_TIME) return;
    this.finish(winner);
  }

  /**
   * Everyone still standing was eliminated on this same tick (e.g. crushed together by sudden
   * death, or one blast trapping the last players): rank those players as if time had run out
   * an instant earlier.
   */
  private wipeoutWinner(): number | -1 {
    const last = this.players.filter(p => p.deathTick === this._tick);
    if (!last.length) return -1;
    // crushed together is common in the final squeeze: after kills, the stronger loadout wins
    return this.rankTeams(last, p => (p.diedAs === 'alive' ? 2 : 1), p => p.bombs + p.range + p.speed);
  }

  /**
   * Time ran out with several teams standing: the team with the most survivors wins (a free
   * player counts 2, a trapped one 1); ties go to the most kills; otherwise a draw.
   */
  private timeoutWinner(): number | -1 {
    return this.rankTeams(this.players.filter(p => p.state !== 'dead'), p => (p.state === 'alive' ? 2 : 1));
  }

  /** Best team among `standing` by summed `worth`, then by the team's total kills, then (if given)
   *  by summed `extra` of the standing players; -1 if still tied. */
  private rankTeams(standing: SimPlayer[], worth: (p: SimPlayer) => number, extra?: (p: SimPlayer) => number): number | -1 {
    const score = new Map<number, number>(), kills = new Map<number, number>();
    for (const p of this.players) kills.set(p.team, (kills.get(p.team) ?? 0) + p.kills);
    for (const p of standing) score.set(p.team, (score.get(p.team) ?? 0) + worth(p));
    let best: number[] = [], bs = -1;
    for (const [t, s] of score) {
      if (s > bs) { bs = s; best = [t]; } else if (s === bs) best.push(t);
    }
    if (best.length === 1) return best[0];
    let bk = -1, kb: number[] = [];
    for (const t of best) {
      const k = kills.get(t) ?? 0;
      if (k > bk) { bk = k; kb = [t]; } else if (k === bk) kb.push(t);
    }
    if (kb.length === 1) return kb[0];
    if (!extra) return -1;
    let be = -1, eb: number[] = [];
    for (const t of kb) {
      let e = 0;
      for (const p of standing) if (p.team === t) e += extra(p);
      if (e > be) { be = e; eb = [t]; } else if (e === be) eb.push(t);
    }
    return eb.length === 1 ? eb[0] : -1;
  }

  /** Placements best-first: winning team, then by survival (free > trapped > eliminated later >
   *  eliminated earlier), then kills, then rescues. */
  private finish(winner: number | -1): void {
    const rank = (s: PlayerState) => (s === 'alive' ? 2 : s === 'trapped' ? 1 : 0);
    const pl = this.players.map(p => ({ id: p.id, team: p.team, kills: p.kills, rescues: p.rescues, alive: p.state !== 'dead', _s: rank(p.state), _d: p.deathTick }));
    pl.sort((a, b) => {
      const wa = a.team === winner ? 1 : 0, wb = b.team === winner ? 1 : 0;
      if (wa !== wb) return wb - wa;
      if (a._s !== b._s) return b._s - a._s;
      if (a._d !== b._d) return b._d - a._d;          // died later ranks higher
      if (a.kills !== b.kills) return b.kills - a.kills;
      return b.rescues - a.rescues;
    });
    this._result = { winnerTeam: winner, placements: pl.map(({ _d, _s, ...r }) => r) };
    this._phase = 'ended';
    this.emit({ t: 'end', result: this._result });
  }
}

function round3(v: number): number { return Math.round(v * 1000) / 1000; }

export { T_EMPTY, T_WALL, T_CRATE, T_BUSH, T_BLOCK };
