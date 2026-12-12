// Bot AI for Blastopia. Runs inside Sim.step() for players flagged as bots.
// Danger map (projected blasts with chain reactions + live flames) -> timed BFS for
// escape / goal paths. Bombs are only placed when a safe escape exists afterwards.
import type { Dir } from './types.ts';
import type { Sim, SimPlayer } from './sim.ts';
import { BOMB_FUSE, FLAME_TIME, TICK_RATE } from './constants.ts';
import { Rng, mixSeed } from './rng.ts';
import { DIR_X, DIR_Y, T_BLOCK, T_CRATE, T_WALL } from './maps.ts';
// NOTE: only type imports from sim.ts (sim.ts imports this module at runtime).
// Values duplicated here to avoid a runtime import cycle:
const I_BOMB = 1, I_FIRE = 2, I_SPEED = 3, I_KICK = 4, I_NEEDLE = 5, I_SHIELD = 6, I_MAXFIRE = 7, I_CURSE = 8;
const BASE_SPEED_TPS = 3.6, SPEED_STEP_TPS = 0.55, TRAPPED_TPS = 0.55;

const INF = 30000;
const G_NONE = 0, G_FLEE = 1, G_BOMB = 2, G_ITEM = 3, G_TOUCH = 4, G_HUNT = 5, G_WANDER = 6;

export class BotBrain {
  rng: Rng;
  path: number[] = [];
  pathI = 0;
  goal = G_NONE;
  goalTile = -1;
  wantBomb = false;
  touchTarget = -1;          // player idx to touch (pop / rescue)
  nextThink = 0;
  dangerAt = -1;             // tick at which the bot will react to danger on its tile
  needleAt = -1;
  waitUntil = 0;
  bad: Int32Array | null = null;   // tile -> tick until which bombing there is avoided
  // personality (human-like variance)
  reactMin: number; reactMax: number;
  thinkMin: number; thinkMax: number;
  margin: number;
  aggression: number;
  lastX = 0; lastY = 0; stuck = 0;

  constructor(simRng: Rng, idx: number) {
    this.rng = new Rng(mixSeed(Math.floor(simRng.next() * 4294967296), idx, 0xb0b));
    this.reactMin = this.rng.range(2, 4);
    this.reactMax = this.reactMin + this.rng.range(3, 6);
    this.thinkMin = this.rng.range(3, 5);
    this.thinkMax = this.thinkMin + this.rng.range(3, 6);
    this.margin = this.rng.range(3, 5);
    this.aggression = 0.7 + this.rng.next() * 0.6;
  }
}

/** Per-sim scratch buffers shared by all bots; danger recomputed once per tick. */
class Shared {
  tick = -1;
  n: number;
  dStart: Int16Array; dEnd: Int16Array;      // live danger (ticks from now)
  hStart: Int16Array; hEnd: Int16Array;      // hypothetical danger (with an extra bomb)
  dist: Int16Array; parent: Int16Array; queue: Int16Array;
  bombIdx: Int16Array;
  stamp: Int32Array; stampN = 1;
  bx: Int16Array; by: Int16Array; br: Int16Array; be: Int32Array;
  constructor(n: number) {
    this.n = n;
    this.dStart = new Int16Array(n); this.dEnd = new Int16Array(n);
    this.hStart = new Int16Array(n); this.hEnd = new Int16Array(n);
    this.dist = new Int16Array(n); this.parent = new Int16Array(n); this.queue = new Int16Array(n);
    this.bombIdx = new Int16Array(n).fill(-1);
    this.stamp = new Int32Array(n);
    this.bx = new Int16Array(256); this.by = new Int16Array(256); this.br = new Int16Array(256); this.be = new Int32Array(256);
  }
}

function shared(sim: Sim): Shared {
  let s = sim.botShared as Shared | null;
  if (!s || s.n !== sim.w * sim.h) { s = new Shared(sim.w * sim.h); sim.botShared = s; }
  if (s.tick !== sim.tick) {
    computeDanger(sim, s, s.dStart, s.dEnd, -1, 0, 0);
    s.tick = sim.tick;
  }
  return s;
}

function isSolid(t: number): boolean { return t === T_WALL || t === T_CRATE || t === T_BLOCK; }

/**
 * Fill start/end with the danger window per tile (ticks from now). Includes live flames,
 * every bomb's blast with chain reactions, and optionally one extra hypothetical bomb.
 */
function computeDanger(sim: Sim, s: Shared, start: Int16Array, end: Int16Array, extraTile: number, extraRange: number, extraFuse: number): void {
  const w = sim.w, h = sim.h, grid = sim.grid;
  start.fill(INF); end.fill(-1);
  const ft = sim.flameT;
  for (let i = 0; i < ft.length; i++) if (ft[i] > 0) { start[i] = 0; end[i] = ft[i]; }
  let n = 0;
  for (const b of sim.bombs) {
    if (b.dead || n >= 255) continue;
    s.bx[n] = b.tx; s.by[n] = b.ty; s.br[n] = b.range; s.be[n] = Math.max(1, b.fuse);
    s.bombIdx[b.ty * w + b.tx] = n; n++;
  }
  if (extraTile >= 0 && n < 255) {
    s.bx[n] = extraTile % w; s.by[n] = (extraTile / w) | 0; s.br[n] = extraRange; s.be[n] = extraFuse;
    s.bombIdx[extraTile] = n; n++;
  }
  if (n) {
    // chain reactions: relax effective explode times
    let changed = true, iter = 0;
    while (changed && iter++ < n + 1) {
      changed = false;
      for (let i = 0; i < n; i++) {
        const e = s.be[i];
        for (let d = 0; d < 4; d++) {
          for (let k = 1; k <= s.br[i]; k++) {
            const x = s.bx[i] + DIR_X[d] * k, y = s.by[i] + DIR_Y[d] * k;
            if (x < 0 || y < 0 || x >= w || y >= h) break;
            const t = y * w + x;
            if (isSolid(grid[t])) break;
            const j = s.bombIdx[t];
            if (j >= 0) { if (s.be[j] > e) { s.be[j] = e; changed = true; } break; }
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const e = s.be[i], ee = e + FLAME_TIME;
      const c = s.by[i] * w + s.bx[i];
      if (start[c] > e) start[c] = e;
      if (end[c] < ee) end[c] = ee;
      for (let d = 0; d < 4; d++) {
        for (let k = 1; k <= s.br[i]; k++) {
          const x = s.bx[i] + DIR_X[d] * k, y = s.by[i] + DIR_Y[d] * k;
          if (x < 0 || y < 0 || x >= w || y >= h) break;
          const t = y * w + x;
          const g = grid[t];
          if (g === T_WALL || g === T_BLOCK) break;
          if (start[t] > e) start[t] = e;
          if (end[t] < ee) end[t] = ee;
          if (g === T_CRATE || s.bombIdx[t] >= 0) break;
        }
      }
    }
    for (let i = 0; i < n; i++) s.bombIdx[s.by[i] * w + s.bx[i]] = -1;
  }
}

function speedTps(p: SimPlayer): number {
  if (p.state === 'trapped') return TRAPPED_TPS;
  const v = BASE_SPEED_TPS + p.speed * SPEED_STEP_TPS;
  return p.curse === 1 ? v * 0.5 : v;
}

/**
 * Timed BFS from `src`. A tile can be traversed if it is free and the bot would not be on it
 * while it is in a blast window. Fills s.dist / s.parent (dist -1 = unreached).
 * Returns the number of visited tiles; visited tiles are in s.queue[0..count).
 */
function bfs(sim: Sim, s: Shared, src: number, t0: number, tpt: number, start: Int16Array, end: Int16Array, margin: number, avoidCurse: boolean, extraBombTile: number, timed = true): number {
  const w = sim.w, h = sim.h, grid = sim.grid;
  const dist = s.dist, parent = s.parent, q = s.queue;
  dist.fill(-1);
  let qh = 0, qt = 0;
  dist[src] = 0; parent[src] = -1; q[qt++] = src;
  const half = tpt * 0.6;
  while (qh < qt) {
    const cur = q[qh++];
    const cd = dist[cur];
    if (cd >= 40) continue;
    const cx = cur % w, cy = (cur / w) | 0;
    for (let d = 0; d < 4; d++) {
      const x = cx + DIR_X[d], y = cy + DIR_Y[d];
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const t = y * w + x;
      if (dist[t] >= 0) continue;
      if (isSolid(grid[t])) continue;
      if (sim.bombAt[t] || t === extraBombTile) continue;
      if (avoidCurse && sim.items[t] === I_CURSE) continue;
      if (timed && start[t] < INF) {
        const a = t0 + (cd + 1) * tpt;
        if (!(a + half < start[t] - margin || a - half > end[t] + margin)) continue;
      }
      dist[t] = cd + 1; parent[t] = cur; q[qt++] = t;
    }
  }
  return qt;
}

function buildPath(s: Shared, target: number): number[] {
  const out: number[] = [];
  let c = target;
  while (c >= 0 && s.parent[c] !== -1) { out.push(c); c = s.parent[c]; }
  out.reverse();
  return out;
}

/** Nearest fully safe tile in the BFS result, or -1. */
function nearestSafe(s: Shared, count: number, start: Int16Array, sim: Sim, avoid: number): number {
  for (let k = 0; k < count; k++) {
    const t = s.queue[k];
    if (t === avoid) continue;
    if (start[t] >= INF && sim.items[t] !== I_CURSE) return t;
  }
  return -1;
}

/** Can the bot (at tile `src`, arriving at time t0) drop a bomb there and still escape? Returns path or null. */
function escapeAfterBomb(sim: Sim, s: Shared, p: SimPlayer, src: number, t0: number, margin: number): number[] | null {
  computeDanger(sim, s, s.hStart, s.hEnd, src, p.range, t0 + BOMB_FUSE);
  const tpt = TICK_RATE / speedTps(p);
  if (s.hStart[src] < t0 + tpt + margin) return null;
  const cnt = bfs(sim, s, src, t0, tpt, s.hStart, s.hEnd, margin, true, src);
  const safe = nearestSafe(s, cnt, s.hStart, sim, src);
  if (safe < 0) return null;
  // time budget: must reach the safe tile well before the earliest blast on our route
  if (s.dist[safe] * tpt + t0 + margin + 4 >= t0 + BOMB_FUSE) return null;
  return buildPath(s, safe);
}

function dirTo(from: number, to: number, w: number): Dir | -1 {
  const fx = from % w, fy = (from / w) | 0, tx = to % w, ty = (to / w) | 0;
  if (tx === fx + 1 && ty === fy) return 1;
  if (tx === fx - 1 && ty === fy) return 3;
  if (ty === fy + 1 && tx === fx) return 2;
  if (ty === fy - 1 && tx === fx) return 0;
  return -1;
}

function steerToPoint(p: SimPlayer, x: number, y: number, tol: number): Dir | -1 {
  const dx = x - p.x, dy = y - p.y;
  if (Math.abs(dx) < tol && Math.abs(dy) < tol) return -1;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

function itemValue(p: SimPlayer, it: number): number {
  switch (it) {
    case I_BOMB: return p.bombs < 6 ? 45 : 10;
    case I_FIRE: return p.range < 6 ? 42 : 8;
    case I_SPEED: return p.speed < 4 ? 40 : p.speed < 7 ? 15 : 0;
    case I_KICK: return p.kick ? 5 : 30;
    case I_NEEDLE: return p.needles < 3 ? 32 : 3;
    case I_SHIELD: return p.shields < 3 ? 32 : 3;
    case I_MAXFIRE: return 55;
    case I_CURSE: return -100;
  }
  return 0;
}

function isEnemy(a: SimPlayer, b: SimPlayer): boolean { return a !== b && a.team !== b.team; }

/** Value of dropping a bomb at tile v (crates newly broken + enemies threatened). */
function bombValue(sim: Sim, s: Shared, p: SimPlayer, v: number): number {
  const w = sim.w, h = sim.h, grid = sim.grid;
  const vx = v % w, vy = (v / w) | 0;
  let val = 0;
  const st = ++s.stampN;
  s.stamp[v] = st;
  for (let d = 0; d < 4; d++) {
    for (let k = 1; k <= p.range; k++) {
      const x = vx + DIR_X[d] * k, y = vy + DIR_Y[d] * k;
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const t = y * w + x;
      const g = grid[t];
      if (g === T_WALL || g === T_BLOCK) break;
      if (g === T_CRATE) { if (s.dStart[t] >= INF) val += 12; break; }
      if (sim.bombAt[t]) break;
      s.stamp[t] = st;
      if (sim.items[t] && sim.items[t] !== I_CURSE) val -= 6;     // do not burn loot
    }
  }
  for (const q of sim.players) {
    if (!isEnemy(p, q) || q.state !== 'alive') continue;
    const t = Math.floor(q.y) * w + Math.floor(q.x);
    if (t < 0 || t >= s.n) continue;
    if (s.stamp[t] === st) val += q.invulnT > 0 || q.shieldT > 0 ? 6 : 34 * p.brain!.aggression;
    else {
      // near the cross: they may run into it
      const qx = Math.floor(q.x), qy = Math.floor(q.y);
      if ((Math.abs(qx - vx) <= 1 && Math.abs(qy - vy) <= p.range) || (Math.abs(qy - vy) <= 1 && Math.abs(qx - vx) <= p.range)) val += 7 * p.brain!.aggression;
    }
  }
  // avoid bombing next to teammates
  for (const q of sim.players) {
    if (q === p || q.team !== p.team || q.state === 'dead') continue;
    const t = Math.floor(q.y) * w + Math.floor(q.x);
    if (t >= 0 && t < s.n && s.stamp[t] === st) val -= 40;
  }
  return val;
}

function setPath(b: BotBrain, path: number[], goal: number, tile: number): void {
  b.path = path; b.pathI = 0; b.goal = goal; b.goalTile = tile;
}

// ---------------------------------------------------------------- main entry

export function botUpdate(sim: Sim, p: SimPlayer): void {
  const b = p.brain!;
  const now = sim.tick;
  const w = sim.w;
  p.inDir = -1; p.inBomb = false; p.inItem = false;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  const tile = ty * w + tx;
  if (!b.bad) b.bad = new Int32Array(w * sim.h);

  // ---- trapped: wait for a teammate, else use a needle after a human-ish pause
  if (p.state === 'trapped') {
    let mate: SimPlayer | null = null, md = Infinity;
    for (const q of sim.players) {
      if (q === p || q.team !== p.team || q.state !== 'alive') continue;
      const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      if (d < md) { md = d; mate = q; }
    }
    if (b.needleAt < 0) b.needleAt = now + b.rng.range(8, 24) + (mate && md < 5 ? 40 : 0);
    if (p.needles > 0 && now >= b.needleAt) p.inItem = true;
    let enemyNear = false;
    for (const q of sim.players) if (isEnemy(p, q) && q.state === 'alive' && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 3) enemyNear = true;
    if (enemyNear && p.needles > 0 && now >= b.needleAt - 30) p.inItem = true;
    if (mate) setDir(p, steerToPoint(p, mate.x, mate.y, 0.2));
    b.path = []; b.goal = G_NONE;
    return;
  }
  b.needleAt = -1;

  const s = shared(sim);
  const tpt = TICK_RATE / speedTps(p);
  const myStart = s.dStart[tile];
  const inDanger = myStart < INF;

  // stuck detection
  if (Math.abs(p.x - b.lastX) + Math.abs(p.y - b.lastY) < 1e-4 && b.path.length && b.pathI < b.path.length) {
    if (++b.stuck > 12) { b.path = []; b.goal = G_NONE; b.nextThink = now; b.stuck = 0; }
  } else b.stuck = 0;
  b.lastX = p.x; b.lastY = p.y;

  // ---- emergency shield
  if (inDanger && myStart <= 2 && p.shields > 0 && p.shieldT === 0 && p.invulnT <= 2) {
    const safeSoon = b.goal === G_FLEE && b.pathI >= b.path.length;
    if (!safeSoon) p.inItem = true;
  }

  // ---- danger on my tile: flee (after a short reaction delay)
  if (inDanger) {
    const fleeing = b.goal === G_FLEE && b.pathI < b.path.length && fleePathOk(sim, s, b, tpt);
    if (!fleeing) {
      if (b.dangerAt < 0) {
        const urgent = myStart < 24;
        b.dangerAt = now + (urgent ? b.rng.range(0, 2) : b.rng.range(b.reactMin, b.reactMax));
      }
      if (now >= b.dangerAt) {
        let cnt = bfs(sim, s, tile, 0, tpt, s.dStart, s.dEnd, b.margin, true, -1);
        let safe = nearestSafe(s, cnt, s.dStart, sim, -1);
        if (safe < 0) {
          cnt = bfs(sim, s, tile, 0, tpt, s.dStart, s.dEnd, 0, false, -1);
          safe = nearestSafe(s, cnt, s.dStart, sim, -1);
        }
        if (safe < 0) {
          // no safe tile reachable in time: go where the blast comes latest
          cnt = bfs(sim, s, tile, 0, tpt, s.dStart, s.dEnd, 0, false, -1, false);
          let best = tile, bs = myStart;
          for (let k = 0; k < cnt; k++) { const t = s.queue[k]; if (s.dStart[t] > bs + s.dist[t] * 2) { bs = s.dStart[t]; best = t; } }
          safe = best;
        }
        if (safe !== tile) setPath(b, buildPath(s, safe), G_FLEE, safe);
        else { b.path = []; b.goal = G_FLEE; }
      } else {
        // frozen for the reaction time: keep doing whatever we were doing
      }
    }
  } else {
    b.dangerAt = -1;
    if (b.goal === G_FLEE && b.pathI >= b.path.length) { b.goal = G_NONE; b.nextThink = Math.min(b.nextThink, now + b.rng.range(1, 4)); }
  }

  // ---- think: choose a goal
  if (!inDanger && b.goal !== G_FLEE && (now >= b.nextThink || (b.pathI >= b.path.length && b.goal !== G_BOMB && b.goal !== G_TOUCH))) {
    if (now >= b.waitUntil) think(sim, s, p, b, tile, tpt);
  }

  // ---- act: follow path
  follow(sim, s, p, b, tile, tpt, inDanger);
}

function fleePathOk(sim: Sim, s: Shared, b: BotBrain, tpt: number): boolean {
  // the remaining route must still be passable and end on a safe tile
  const end = b.path[b.path.length - 1];
  if (s.dStart[end] < INF) return false;
  for (let k = b.pathI; k < b.path.length; k++) {
    const t = b.path[k];
    if (sim.bombAt[t] || isSolid(sim.grid[t])) return false;
    const a = (k - b.pathI + 1) * tpt;
    if (s.dStart[t] < INF && !(a + tpt * 0.5 < s.dStart[t] - 1 || a - tpt * 0.5 > s.dEnd[t])) return false;
  }
  return true;
}

function setDir(p: SimPlayer, d: Dir | -1): void {
  if (d !== -1 && p.curse === 2) d = ((d + 2) & 3) as Dir;   // bots compensate reversed controls
  p.inDir = d;
}

function think(sim: Sim, s: Shared, p: SimPlayer, b: BotBrain, tile: number, tpt: number): void {
  const now = sim.tick;
  const w = sim.w;
  b.nextThink = now + b.rng.range(b.thinkMin, b.thinkMax);
  const cnt = bfs(sim, s, tile, 0, tpt, s.dStart, s.dEnd, b.margin, true, -1);
  const canBomb = p.active < p.bombs && p.curse !== 3;

  // trapped players worth touching (pop enemies / rescue mates)
  let touch = -1, touchScore = -Infinity, touchTile = -1;
  for (const q of sim.players) {
    if (q === p || q.state !== 'trapped') continue;
    const qt = Math.floor(q.y) * w + Math.floor(q.x);
    if (qt < 0 || qt >= s.n || s.dist[qt] < 0) continue;
    const mate = q.team === p.team;
    // an enemy bubble only pops if we get there in time; a mate needs us before it bursts
    const eta = s.dist[qt] * tpt;
    if (eta > q.trapT + 10) continue;
    const sc = (mate ? 260 : 200) - s.dist[qt] * 6;
    if (sc > touchScore) { touchScore = sc; touch = q.idx; touchTile = qt; }
  }

  // candidate scoring
  interface Cand { t: number; score: number; bomb: boolean }
  const cands: Cand[] = [];
  for (let k = 0; k < cnt; k++) {
    const v = s.queue[k];
    if (s.dStart[v] < INF) continue;
    const d = s.dist[v];
    let val = 0, bomb = false;
    const it = sim.items[v];
    if (it) val += itemValue(p, it);
    if (it === I_CURSE) continue;
    if (canBomb && b.bad![v] <= now) {
      const bv = bombValue(sim, s, p, v);
      if (bv > 0) { val += bv; bomb = true; }
    }
    if (val <= 0) continue;
    const score = val - d * 3.2 + b.rng.next() * 8;
    cands.push({ t: v, score, bomb });
  }
  if (touch >= 0 && touchScore > -Infinity) {
    b.touchTarget = touch;
    setPath(b, buildPath(s, touchTile), G_TOUCH, touchTile);
    b.nextThink = now + 3;
    return;
  }
  cands.sort((a, c) => c.score - a.score);
  for (let i = 0; i < cands.length && i < 4; i++) {
    const c = cands[i];
    if (c.bomb) {
      // verify escape is possible from there (time-shifted by arrival)
      const path = buildPath(s, c.t);
      const t0 = path.length * tpt;
      const ok = escapeAfterBomb(sim, s, p, c.t, t0, b.margin);
      // escapeAfterBomb clobbered the BFS buffers: redo ours for later candidates
      bfs(sim, s, tile, 0, tpt, s.dStart, s.dEnd, b.margin, true, -1);
      if (!ok) { b.bad![c.t] = now + 45; continue; }
      setPath(b, path, G_BOMB, c.t);
      b.wantBomb = true;
      return;
    }
    setPath(b, buildPath(s, c.t), G_ITEM, c.t);
    b.wantBomb = false;
    return;
  }

  // nothing interesting reachable: approach the nearest enemy, else wander
  b.wantBomb = false;
  let bestT = -1, bestD = Infinity;
  const enemies = sim.players.filter(q => isEnemy(p, q) && q.state !== 'dead');
  if (enemies.length) {
    for (let k = 0; k < cnt; k++) {
      const v = s.queue[k];
      if (s.dStart[v] < INF) continue;
      const vx = v % w, vy = (v / w) | 0;
      let md = Infinity;
      for (const q of enemies) md = Math.min(md, Math.abs(q.x - 0.5 - vx) + Math.abs(q.y - 0.5 - vy));
      const sc = md + s.dist[v] * 0.15 + b.rng.next() * 0.8;
      if (sc < bestD) { bestD = sc; bestT = v; }
    }
  }
  if (bestT >= 0 && bestT !== tile) { setPath(b, buildPath(s, bestT), G_HUNT, bestT); return; }
  if (cnt > 1 && b.rng.chance(0.5)) {
    const v = s.queue[1 + b.rng.int(cnt - 1)];
    if (s.dStart[v] >= INF) { setPath(b, buildPath(s, v), G_WANDER, v); return; }
  }
  b.path = []; b.goal = G_NONE;
  b.waitUntil = now + b.rng.range(4, 12);
}

function follow(sim: Sim, s: Shared, p: SimPlayer, b: BotBrain, tile: number, tpt: number, inDanger: boolean): void {
  const w = sim.w;
  while (b.pathI < b.path.length && b.path[b.pathI] === tile) b.pathI++;

  if (b.pathI < b.path.length) {
    const next = b.path[b.pathI];
    const d = dirTo(tile, next, w);
    if (d === -1) { b.path = []; b.goal = b.goal === G_FLEE ? G_NONE : b.goal; b.nextThink = sim.tick; b.dangerAt = -1; return; }
    if (sim.bombAt[next] || isSolid(sim.grid[next])) {
      b.path = []; b.nextThink = sim.tick; if (b.goal === G_FLEE) { b.goal = G_NONE; b.dangerAt = sim.tick; }
      return;
    }
    // don't step into a tile that is about to blow (unless our own tile is worse)
    const ns = s.dStart[next];
    if (ns < INF && ns <= tpt + 2 && s.dEnd[next] >= 0) {
      if (!inDanger || s.dStart[tile] > ns) { p.inDir = -1; b.nextThink = Math.min(b.nextThink, sim.tick + 2); return; }
    }
    setDir(p, d);
    return;
  }

  // at the end of the path
  const cx = tile % w + 0.5, cy = ((tile / w) | 0) + 0.5;
  if (b.goal === G_TOUCH) {
    const q = sim.players[b.touchTarget];
    if (q && q.state === 'trapped') {
      const qt = Math.floor(q.y) * w + Math.floor(q.x);
      if (qt !== tile) { b.nextThink = sim.tick; b.goal = G_NONE; return; }
      setDir(p, steerToPoint(p, q.x, q.y, 0.05));
      return;
    }
    b.goal = G_NONE; b.nextThink = sim.tick;
    return;
  }
  if (b.goal === G_BOMB && b.wantBomb && tile === b.goalTile && !inDanger) {
    if (p.active < p.bombs && !sim.bombAt[tile]) {
      const esc = escapeAfterBomb(sim, s, p, tile, 0, b.margin);
      if (esc && esc.length) {
        p.inBomb = true;
        b.wantBomb = false;
        setPath(b, esc, G_FLEE, esc[esc.length - 1]);
        // start moving right away
        const d = dirTo(tile, esc[0], w);
        setDir(p, d);
        return;
      }
      b.bad![tile] = sim.tick + 45;
    }
    b.wantBomb = false; b.goal = G_NONE; b.nextThink = sim.tick + 1;
    return;
  }
  // centre on the tile (looks deliberate, keeps lanes clean)
  setDir(p, steerToPoint(p, cx, cy, 0.08));
  if (b.goal !== G_FLEE && b.goal !== G_NONE) { b.goal = G_NONE; b.nextThink = Math.min(b.nextThink, sim.tick + 1); }
}
