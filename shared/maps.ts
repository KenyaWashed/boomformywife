// Arena construction from MAPS layouts: tile grid, spawn selection and spawn clearing.
// Tile codes mirror the `Tile` enum in types.ts (kept as plain numbers so this file
// runs under node's strip-only TypeScript mode, which does not support enums).
import { MAPS, type MapDef } from './catalog.ts';
import type { GameMode } from './types.ts';
import { Rng } from './rng.ts';

export const T_EMPTY = 0;
export const T_WALL = 1;
export const T_CRATE = 2;
export const T_BUSH = 3;
export const T_BLOCK = 4;

export const DIR_X = [0, 1, 0, -1] as const;
export const DIR_Y = [-1, 0, 1, 0] as const;

export interface Arena {
  map: MapDef;
  w: number;
  h: number;
  grid: Uint8Array;
  /** spawn tile for each player (same order as the players passed in) */
  spawns: { x: number; y: number }[];
}

export function getMap(mapId: string): MapDef {
  return MAPS.find(m => m.id === mapId) ?? MAPS[0];
}

interface Slot { n: number; x: number; y: number }

/** Order spawn slots so that taking a prefix spreads players out (corners first). */
export function spreadOrder(slots: Slot[], w: number, h: number): Slot[] {
  if (!slots.length) return [];
  const rest = slots.slice().sort((a, b) => a.n - b.n);
  // Start with the slot farthest from the centre (a corner), preferring slot 1.
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  let first = 0, best = -1;
  for (let i = 0; i < rest.length; i++) {
    const d = Math.hypot(rest[i].x - cx, rest[i].y - cy);
    if (d > best + 1e-6) { best = d; first = i; }
  }
  const out: Slot[] = [rest.splice(first, 1)[0]];
  while (rest.length) {
    let bi = 0, bd = -1;
    for (let i = 0; i < rest.length; i++) {
      let md = Infinity;
      for (const o of out) md = Math.min(md, Math.hypot(rest[i].x - o.x, rest[i].y - o.y));
      // corners (far from centre) win ties
      const score = md + Math.hypot(rest[i].x - cx, rest[i].y - cy) * 0.01;
      if (score > bd + 1e-9) { bd = score; bi = i; }
    }
    out.push(rest.splice(bi, 1)[0]);
  }
  return out;
}

export function buildArena(mapId: string, players: { team: number }[], mode: GameMode, rng: Rng): Arena {
  const map = getMap(mapId);
  const h = map.layout.length;
  const w = map.layout[0].length;
  const grid = new Uint8Array(w * h);
  const slots: Slot[] = [];
  for (let y = 0; y < h; y++) {
    const row = map.layout[y];
    for (let x = 0; x < w; x++) {
      const c = row[x] ?? '#';
      let t = T_EMPTY;
      if (c === '#') t = T_WALL;
      else if (c === 'x') t = T_CRATE;
      else if (c === '*') t = T_BUSH;
      else if (c >= '1' && c <= '9') slots.push({ n: c.charCodeAt(0) - 48, x, y });
      grid[y * w + x] = t;
    }
  }
  if (!slots.length) slots.push({ n: 1, x: 0, y: 0 });

  const n = players.length;
  const order = spreadOrder(slots, w, h);
  const chosen: Slot[] = [];
  for (let i = 0; i < n; i++) chosen.push(order[i % order.length]);

  const spawns: { x: number; y: number }[] = new Array(n);
  if (mode === 'team') {
    // Sort chosen slots by angle around the centre so each team gets a contiguous arc (same side).
    const cx = (w - 1) / 2, cy = (h - 1) / 2;
    const ang = (s: Slot) => Math.atan2(s.y - cy, s.x - cx);
    const arc = chosen.slice().sort((a, b) => ang(a) - ang(b) || a.n - b.n);
    const rot = rng.int(arc.length);
    const ring = arc.slice(rot).concat(arc.slice(0, rot));
    const teams = Array.from(new Set(players.map(p => p.team))).sort((a, b) => a - b);
    rng.shuffle(teams);
    let k = 0;
    for (const t of teams) {
      const members = players.map((p, i) => ({ p, i })).filter(e => e.p.team === t);
      for (const m of members) { const s = ring[k++ % ring.length]; spawns[m.i] = { x: s.x, y: s.y }; }
    }
  } else {
    const perm = rng.shuffle(chosen.slice());
    for (let i = 0; i < n; i++) spawns[i] = { x: perm[i].x, y: perm[i].y };
  }

  // Clear spawn tiles and crates orthogonally next to every used spawn.
  for (const s of spawns) {
    grid[s.y * w + s.x] = T_EMPTY;
    for (let d = 0; d < 4; d++) {
      const x = s.x + DIR_X[d], y = s.y + DIR_Y[d];
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (grid[y * w + x] === T_CRATE) grid[y * w + x] = T_EMPTY;
    }
  }
  return { map, w, h, grid, spawns };
}

/** Tile indices from the outer ring spiralling inward (clockwise), for sudden death. */
export function spiralOrder(w: number, h: number): number[] {
  const out: number[] = [];
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) out.push(y0 * w + x);
    for (let y = y0 + 1; y <= y1; y++) out.push(y * w + x1);
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) out.push(y1 * w + x);
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) out.push(y * w + x0);
    x0++; y0++; x1--; y1--;
  }
  return out;
}
