// Original chibi characters for Blastopia, drawn entirely with Canvas paths.
// Unit space: 1 unit = 1 tile. Feet rest at (0, 0); the head top is near y = -1.05.
import type { Look } from '../../../shared/types';
import { PLUM, type Ctx, ballGrad, circPath, darken, ellPath, lighten, linGrad, mix, mkCanvas, ctx2d, part, rgba, starPath, blobPath } from './util';

export type Facing = 0 | 1 | 2 | 3;
export interface CharPose { dir: Facing; walk: number; blink?: boolean; mood?: 0 | 1 | 2 } // walk -1 = idle; mood 0 normal 1 happy 2 sad

/** Candy body tints, index = Look.color */
export const TINTS = ['#ff6b6b', '#4f8cff', '#43c96b', '#ffbe2e', '#a46bff', '#ff6fb5', '#22c3b5', '#ff8a3d'];
export const tintOf = (i: number) => TINTS[((i % 8) + 8) % 8];

interface CharDef {
  skin: string; hair: string; iris: string; lashes: boolean;
  hb: number;          // hair bottom at the sides (y)
  fringeY: number;     // fringe centre y
  fringeTilt: number;  // fringe asymmetric sweep (+ = lower on the right)
  scallops: number;
  lockX: number;       // where the face patch ends and side locks start (down view)
  hatLift: number;
  sideY?: number;      // fringe height where it meets the side locks
}
export const CHAR_DEFS: Record<string, CharDef> = {
  kiko: { skin: '#ffd8b8', hair: '#ff8a3d', iris: '#c8662a', lashes: true, hb: -0.5, fringeY: -0.775, fringeTilt: 0, scallops: 3, lockX: 0.285, hatLift: 0 },
  bao: { skin: '#eeb98c', hair: '#5e3d30', iris: '#5a3a26', lashes: false, hb: -0.62, fringeY: -0.742, fringeTilt: 0, scallops: 5, lockX: 0.3, hatLift: -0.07, sideY: -0.68 },
  mint: { skin: '#ffe2cc', hair: '#5fd2b0', iris: '#1f9c86', lashes: true, hb: -0.47, fringeY: -0.77, fringeTilt: 0.07, scallops: 3, lockX: 0.28, hatLift: 0 },
  tofu: { skin: '#fff8ef', hair: '#ffc1d4', iris: '#2a1b3d', lashes: false, hb: -0.5, fringeY: -0.8, fringeTilt: 0, scallops: 0, lockX: 0.3, hatLift: 0.01 },
  rex: { skin: '#ffd3ab', hair: '#5cc46a', iris: '#3a5a1f', lashes: false, hb: -0.45, fringeY: -0.74, fringeTilt: 0, scallops: 0, lockX: 0.3, hatLift: -0.06 },
  luna: { skin: '#ffe3d2', hair: '#9b6bff', iris: '#8a4fff', lashes: true, hb: -0.42, fringeY: -0.775, fringeTilt: 0, scallops: 2, lockX: 0.275, hatLift: 0 },
};
export const CHAR_IDS = Object.keys(CHAR_DEFS);

const OW = 0.034; // outline half-width in tile units
const HEAD_CY = -0.665, HEAD_RX = 0.335, HEAD_RY = 0.305;

interface OutfitColors { shirt: string; pants: string; shoe: string; sleeve: string }
function outfitColors(look: Look): OutfitColors {
  const t = tintOf(look.color);
  switch (look.outfit) {
    case 'o_sailor': return { shirt: '#f6f8ff', pants: '#2f4e9b', shoe: '#8a5a3c', sleeve: '#f6f8ff' };
    case 'o_hoodie': return { shirt: t, pants: '#5b5f9e', shoe: '#f4f1ff', sleeve: t };
    case 'o_aodai': return { shirt: '#e8343f', pants: '#fff6ec', shoe: '#c0283a', sleeve: '#e8343f' };
    case 'o_astro': return { shirt: '#f2f4fb', pants: '#f2f4fb', shoe: '#7d86a8', sleeve: '#f2f4fb' };
    default: return { shirt: t, pants: '#5a5f9c', shoe: '#ffffff', sleeve: t };
  }
}

// ------------------------------------------------------------------ body parts
function torsoPath(side: boolean, long = false): Path2D {
  const p = new Path2D();
  const by = long ? -0.06 : -0.12;
  if (!side) {
    p.moveTo(-0.155, -0.42);
    p.quadraticCurveTo(0, -0.455, 0.155, -0.42);
    p.quadraticCurveTo(0.205, -0.28, 0.198, by - 0.04);
    p.quadraticCurveTo(0.192, by, 0.15, by);
    p.lineTo(-0.15, by);
    p.quadraticCurveTo(-0.192, by, -0.198, by - 0.04);
    p.quadraticCurveTo(-0.205, -0.28, -0.155, -0.42);
  } else {
    p.moveTo(-0.12, -0.42);
    p.quadraticCurveTo(0.02, -0.455, 0.12, -0.415);
    p.quadraticCurveTo(0.175, -0.27, 0.162, by - 0.04);
    p.quadraticCurveTo(0.155, by, 0.115, by);
    p.lineTo(-0.11, by);
    p.quadraticCurveTo(-0.15, by, -0.152, by - 0.045);
    p.quadraticCurveTo(-0.165, -0.3, -0.12, -0.42);
  }
  p.closePath();
  return p;
}

function limb(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, col: string): void {
  c.lineCap = 'round';
  c.strokeStyle = PLUM; c.lineWidth = w + OW * 2;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  // soft shade on the lower side
  c.strokeStyle = rgba(darken(col, 0.5), 0.18); c.lineWidth = w * 0.4;
  c.beginPath(); c.moveTo(x0 + w * 0.18, y0 + w * 0.1); c.lineTo(x1 + w * 0.18, y1 + w * 0.1); c.stroke();
}

function shoe(c: Ctx, x: number, y: number, rx: number, ry: number, col: string): void {
  const p = ellPath(x, y, rx, ry);
  part(c, p, linGrad(c, x - rx, y - ry, x + rx, y + ry, col, 0.3, 0.25), OW);
  c.fillStyle = rgba('#ffffff', 0.5);
  c.fill(ellPath(x - rx * 0.3, y - ry * 0.4, rx * 0.4, ry * 0.25));
}

function hand(c: Ctx, x: number, y: number, skin: string): void {
  part(c, circPath(x, y, 0.05), ballGrad(c, x, y, 0.05, skin), OW);
}

// ------------------------------------------------------------------ face
function eye(c: Ctx, x: number, y: number, rx: number, ry: number, def: CharDef, pose: CharPose, outer: number, star = false): void {
  const mood = pose.mood ?? 0;
  c.lineCap = 'round';
  if (pose.blink || mood === 1) {
    c.strokeStyle = PLUM; c.lineWidth = 0.032;
    c.beginPath();
    if (mood === 1) { c.moveTo(x - rx, y + ry * 0.25); c.quadraticCurveTo(x, y - ry * 1.05, x + rx, y + ry * 0.25); }
    else { c.moveTo(x - rx, y); c.quadraticCurveTo(x, y + ry * 0.55, x + rx, y); }
    c.stroke();
    return;
  }
  const p = ellPath(x, y, rx, ry);
  c.fillStyle = PLUM; c.fill(p);
  c.save(); c.clip(p);
  const g = c.createLinearGradient(0, y - ry, 0, y + ry);
  g.addColorStop(0, rgba(def.iris, 0)); g.addColorStop(0.45, rgba(def.iris, 0.35)); g.addColorStop(1, lighten(def.iris, 0.35));
  c.fillStyle = g; c.fill(ellPath(x, y + ry * 0.25, rx * 0.86, ry * 0.8));
  c.restore();
  // highlights
  c.fillStyle = '#ffffff';
  if (star) c.fill(starPath(x - rx * 0.28, y - ry * 0.32, rx * 0.5, rx * 0.2, 4, 0));
  else c.fill(ellPath(x - rx * 0.3, y - ry * 0.34, rx * 0.4, ry * 0.32, -0.3));
  c.fill(circPath(x + rx * 0.35, y + ry * 0.42, rx * 0.17));
  if (def.lashes) {
    c.strokeStyle = PLUM; c.lineWidth = 0.022;
    c.beginPath(); c.moveTo(x + outer * rx * 0.85, y - ry * 0.55); c.quadraticCurveTo(x + outer * rx * 1.25, y - ry * 0.75, x + outer * rx * 1.4, y - ry * 0.98); c.stroke();
  }
  if (mood === 2) {
    // worried brow
    c.strokeStyle = darken(def.hair, 0.3); c.lineWidth = 0.022;
    c.beginPath(); c.moveTo(x - outer * rx * 0.9, y - ry * 1.15); c.lineTo(x + outer * rx * 0.9, y - ry * 1.55); c.stroke();
  }
}

function face(c: Ctx, def: CharDef, id: string, pose: CharPose, side: boolean): void {
  const mood = pose.mood ?? 0;
  const ey = -0.637;
  const star = id === 'luna';
  const tofu = id === 'tofu';
  const ry = tofu ? 0.068 : 0.083, rx = tofu ? 0.055 : 0.06;
  let mx: number;
  if (!side) {
    eye(c, -0.125, ey, rx, ry, def, pose, -1, star);
    eye(c, 0.125, ey, rx, ry, def, pose, 1, star);
    mx = 0;
    blush(c, -0.215, -0.553, 0.058); blush(c, 0.215, -0.553, 0.058);
  } else {
    eye(c, 0.025, ey, rx * 0.72, ry * 0.95, def, pose, -1, star);
    eye(c, 0.185, ey, rx * 0.95, ry, def, pose, 1, star);
    mx = 0.13;
    blush(c, -0.035, -0.556, 0.04); blush(c, 0.265, -0.553, 0.05);
  }
  if (id === 'kiko') {
    c.fillStyle = rgba('#d9784a', 0.7);
    const fx = side ? [0.24, 0.28, 0.26] : [-0.235, -0.205, -0.19, 0.19, 0.205, 0.235];
    const fy = side ? [-0.585, -0.575, -0.6] : [-0.585, -0.6, -0.575, -0.575, -0.6, -0.585];
    for (let i = 0; i < fx.length; i++) c.fill(circPath(fx[i], fy[i], 0.009));
  }
  // mouth
  c.lineCap = 'round'; c.lineJoin = 'round';
  const my = -0.535;
  if (mood === 1) {
    const p = new Path2D();
    p.moveTo(mx - 0.06, my - 0.01); p.quadraticCurveTo(mx, my + 0.085, mx + 0.06, my - 0.01); p.closePath();
    c.fillStyle = '#8c2a4a'; c.fill(p);
    c.save(); c.clip(p); c.fillStyle = '#ff7f9a'; c.fill(ellPath(mx, my + 0.05, 0.035, 0.025)); c.restore();
    c.strokeStyle = PLUM; c.lineWidth = 0.018; c.stroke(p);
  } else if (mood === 2) {
    c.strokeStyle = PLUM; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(mx - 0.04, my + 0.012); c.quadraticCurveTo(mx - 0.02, my - 0.012, mx, my + 0.004); c.quadraticCurveTo(mx + 0.02, my - 0.012, mx + 0.04, my + 0.012); c.stroke();
    // tear
    c.fillStyle = '#7fe3ff';
    const tx = side ? 0.24 : 0.2;
    const tp = new Path2D(); tp.moveTo(tx, -0.6); tp.quadraticCurveTo(tx + 0.03, -0.55, tx, -0.53); tp.quadraticCurveTo(tx - 0.03, -0.55, tx, -0.6);
    c.fill(tp); c.strokeStyle = rgba('#1d7fb0', 0.7); c.lineWidth = 0.01; c.stroke(tp);
  } else if (tofu) {
    c.strokeStyle = PLUM; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(mx - 0.045, my - 0.008); c.quadraticCurveTo(mx - 0.022, my + 0.03, mx, my - 0.002); c.quadraticCurveTo(mx + 0.022, my + 0.03, mx + 0.045, my - 0.008); c.stroke();
  } else {
    const p = new Path2D();
    p.moveTo(mx - 0.042, my - 0.008); p.quadraticCurveTo(mx, my + 0.05, mx + 0.042, my - 0.008); p.quadraticCurveTo(mx, my + 0.012, mx - 0.042, my - 0.008);
    c.fillStyle = '#9b3150'; c.fill(p);
    c.strokeStyle = PLUM; c.lineWidth = 0.016; c.stroke(p);
  }
}
function blush(c: Ctx, x: number, y: number, r: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,110,140,0.55)'); g.addColorStop(1, 'rgba(255,110,140,0)');
  c.fillStyle = g; c.fill(ellPath(x, y, r, r * 0.62));
}

// ------------------------------------------------------------------ hair system
function capPath(def: CharDef, view: 'down' | 'side' | 'up', w = 0.38, top = -1.015): Path2D {
  const p = new Path2D();
  const hb = def.hb;
  if (view === 'down') {
    p.moveTo(-w, hb);
    p.bezierCurveTo(-w - 0.035, -0.87, -0.22, top, 0, top);
    p.bezierCurveTo(0.22, top, w + 0.035, -0.87, w, hb);
    p.quadraticCurveTo(w - 0.04, hb + 0.045, w - 0.1, hb + 0.005);
    p.lineTo(-w + 0.1, hb + 0.005);
    p.quadraticCurveTo(-w + 0.04, hb + 0.045, -w, hb);
  } else if (view === 'side') {
    const bx = -w - 0.02;
    p.moveTo(bx + 0.05, hb + 0.06);
    p.bezierCurveTo(bx - 0.03, -0.8, -0.2, top, 0.03, top);
    p.bezierCurveTo(0.25, top, w + 0.04, -0.88, w + 0.02, -0.68);
    p.lineTo(0.0, -0.6);
    p.quadraticCurveTo(-0.02, hb + 0.02, -0.08, hb + 0.04);
    p.quadraticCurveTo(-0.2, hb + 0.1, bx + 0.05, hb + 0.06);
  } else {
    p.moveTo(-w, hb);
    p.bezierCurveTo(-w - 0.035, -0.87, -0.22, top, 0, top);
    p.bezierCurveTo(0.22, top, w + 0.035, -0.87, w, hb);
    p.quadraticCurveTo(0, hb + 0.12, -w, hb);
  }
  p.closePath();
  return p;
}

/** The face window drawn back over the hair cap; returns {patch, edge}. */
function facePatch(def: CharDef, side: boolean, flat = false): { patch: Path2D; edge: Path2D } {
  const patch = new Path2D(), edge = new Path2D();
  const n = Math.max(1, def.scallops);
  const dip = flat ? 0.012 : def.scallops > 4 ? 0.04 : 0.058;
  if (!side) {
    const lx = def.lockX, sideY = def.sideY ?? -0.6;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = -lx + 2 * lx * u;
      const k = Math.pow(Math.abs(x) / lx, 2);
      pts.push([x, def.fringeY + (sideY - def.fringeY) * k + def.fringeTilt * (u - 0.5)]);
    }
    patch.moveTo(-lx, 0.1); patch.lineTo(-lx, sideY);
    edge.moveTo(-lx, def.hb + 0.02); edge.lineTo(-lx, sideY);
    let prev = pts[0];
    patch.lineTo(prev[0], prev[1]); edge.lineTo(prev[0], prev[1]);
    for (let i = 1; i < pts.length; i++) {
      const q = pts[i];
      const cx = (prev[0] + q[0]) / 2, cy = Math.max(prev[1], q[1]) + dip;
      patch.quadraticCurveTo(cx, cy, q[0], q[1]); edge.quadraticCurveTo(cx, cy, q[0], q[1]);
      prev = q;
    }
    patch.lineTo(lx, 0.1); edge.lineTo(lx, def.hb + 0.02);
  } else {
    const x0 = -0.045, x1 = 0.42, sideY = def.sideY ?? -0.6;
    const pts: [number, number][] = [];
    const m = Math.max(1, n - 1);
    for (let i = 0; i <= m; i++) {
      const u = i / m, x = x0 + 0.06 + (x1 - x0 - 0.06) * u;
      pts.push([x, lerp2(def.fringeY - 0.01, def.fringeY + 0.075, u) + def.fringeTilt * 0.5 * u]);
    }
    patch.moveTo(x0, 0.1); patch.lineTo(x0, sideY);
    edge.moveTo(x0 - 0.02, def.hb + 0.03); edge.quadraticCurveTo(x0, -0.55, x0, sideY);
    patch.quadraticCurveTo(x0, pts[0][1] + 0.02, pts[0][0], pts[0][1]); edge.quadraticCurveTo(x0, pts[0][1] + 0.02, pts[0][0], pts[0][1]);
    let prev = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const q = pts[i];
      const cx = (prev[0] + q[0]) / 2, cy = Math.max(prev[1], q[1]) + dip;
      patch.quadraticCurveTo(cx, cy, q[0], q[1]); edge.quadraticCurveTo(cx, cy, q[0], q[1]);
      prev = q;
    }
    patch.lineTo(0.6, prev[1]); patch.lineTo(0.6, 0.1);
  }
  patch.closePath();
  return { patch, edge };
}
const lerp2 = (a: number, b: number, t: number) => a + (b - a) * t;

function hairShine(c: Ctx, clip: Path2D, cx: number, cy: number, r: number): void {
  c.save(); c.clip(clip);
  c.strokeStyle = 'rgba(255,255,255,0.42)'; c.lineWidth = 0.045; c.lineCap = 'round';
  c.beginPath(); c.arc(cx, cy, r, Math.PI * 1.12, Math.PI * 1.42); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 0.03;
  c.beginPath(); c.arc(cx, cy, r, Math.PI * 1.5, Math.PI * 1.58); c.stroke();
  c.restore();
}

function hairStrands(c: Ctx, cap: Path2D, col: string, view: string): void {
  c.save(); c.clip(cap);
  c.strokeStyle = rgba(darken(col, 0.45), 0.35); c.lineWidth = 0.016; c.lineCap = 'round';
  const top = view === 'side' ? 0.05 : 0;
  const lines: [number, number, number, number, number, number][] = view === 'up'
    ? [[-0.05, -0.98, -0.2, -0.8, -0.27, -0.55], [0.05, -0.98, 0.18, -0.8, 0.24, -0.55], [0, -0.95, 0.0, -0.75, -0.02, -0.52]]
    : view === 'side'
      ? [[top, -1.0, -0.2, -0.9, -0.3, -0.6], [top + 0.08, -0.99, -0.05, -0.85, -0.17, -0.58]]
      : [[-0.04, -1.0, -0.22, -0.92, -0.3, -0.62], [0.06, -1.0, 0.24, -0.92, 0.31, -0.62]];
  for (const [x0, y0, x1, y1, x2, y2] of lines) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke(); }
  c.restore();
}

function hairGrad(c: Ctx, col: string): CanvasGradient {
  const g = c.createRadialGradient(-0.12, -0.95, 0.02, 0, -0.72, 0.48);
  g.addColorStop(0, lighten(col, 0.28)); g.addColorStop(0.55, col); g.addColorStop(1, darken(col, 0.28));
  return g;
}

// ------------------------------------------------------------------ main
/** Draw a chibi in unit space (feet at origin). Caller sets the transform (scale = tile px). */
export function drawChibi(c: Ctx, look: Look, pose: CharPose): void {
  const id = CHAR_DEFS[look.char] ? look.char : 'kiko';
  const def = CHAR_DEFS[id];
  let dir = pose.dir;
  c.save();
  if (dir === 3) { c.scale(-1, 1); dir = 1; }
  const view: 'down' | 'side' | 'up' = dir === 2 ? 'down' : dir === 1 ? 'side' : 'up';
  const side = view === 'side';
  const oc = outfitColors(look);
  const tint = tintOf(look.color);
  const w = pose.walk;
  const ph = w < 0 ? 0 : (w * Math.PI) / 2;
  const s = w < 0 ? 0 : Math.sin(ph), co = w < 0 ? 0 : Math.cos(ph);
  const outfit = look.outfit ?? 'o_basic';
  const long = outfit === 'o_aodai';

  if (id === 'luna') {
    const g = c.createRadialGradient(0, -0.6, 0.05, 0, -0.6, 0.62);
    g.addColorStop(0, 'rgba(190,150,255,0.35)'); g.addColorStop(1, 'rgba(190,150,255,0)');
    c.fillStyle = g; c.fill(circPath(0, -0.6, 0.62));
  }

  // ---- far / back layers
  if (view === 'down') {
    if (id === 'luna') lunaBackHair(c, def, view);
    if (id === 'rex') rexTail(c, view, s);
    if (outfit === 'o_hoodie') hoodBack(c, oc.shirt, view);
  } else if (side) {
    if (id === 'luna') lunaBackHair(c, def, view);
    if (id === 'rex') rexTail(c, view, s);
    if (outfit === 'o_astro') astroPack(c, view, tint);
    // far arm
    limb(c, -0.01, -0.375, -0.02 - co * 0.1, -0.225, 0.082, darken(oc.sleeve, 0.12));
    hand(c, -0.02 - co * 0.1, -0.225, darken(def.skin, 0.08));
  }

  // ---- legs & feet
  if (!side) {
    const lyL = -Math.max(0, s) * 0.055, lyR = -Math.max(0, -s) * 0.055;
    const fyL = view === 'down' ? co * 0.012 : -co * 0.012;
    limb(c, -0.085, -0.16, -0.092, -0.06 + lyL, 0.09, oc.pants);
    limb(c, 0.085, -0.16, 0.092, -0.06 + lyR, 0.09, oc.pants);
    shoe(c, -0.095, -0.035 + lyL + fyL, 0.078, 0.052, oc.shoe);
    shoe(c, 0.095, -0.035 + lyR - fyL, 0.078, 0.052, oc.shoe);
  } else {
    const fx1 = 0.0 + co * 0.095, fx2 = 0.0 - co * 0.095;
    const l1 = -Math.max(0, s) * 0.05, l2 = -Math.max(0, -s) * 0.05;
    limb(c, -0.01, -0.16, fx2, -0.06 + l2, 0.09, darken(oc.pants, 0.12));
    shoe(c, fx2 + 0.025, -0.038 + l2, 0.085, 0.048, darken(oc.shoe, 0.1));
    limb(c, 0.01, -0.16, fx1, -0.06 + l1, 0.09, oc.pants);
    shoe(c, fx1 + 0.025, -0.038 + l1, 0.085, 0.048, oc.shoe);
  }

  // ---- torso
  const tp = torsoPath(side, long);
  part(c, tp, linGrad(c, -0.2, -0.45, 0.2, -0.1, oc.shirt, 0.22, 0.2), OW);
  c.save(); c.clip(tp);
  outfitDetails(c, outfit, view, oc, tint);
  // ambient occlusion under the head
  const ao = c.createLinearGradient(0, -0.44, 0, -0.33);
  ao.addColorStop(0, rgba(PLUM, 0.28)); ao.addColorStop(1, rgba(PLUM, 0));
  c.fillStyle = ao; c.fillRect(-0.3, -0.46, 0.6, 0.14);
  c.restore();
  if (long && !side) {
    // ao dai front flap
    const fp = new Path2D();
    fp.moveTo(-0.11, -0.2); fp.lineTo(0.11, -0.2); fp.quadraticCurveTo(0.13, -0.06, 0.1, 0.0); fp.lineTo(-0.1, 0.0); fp.quadraticCurveTo(-0.13, -0.06, -0.11, -0.2);
    part(c, fp, linGrad(c, -0.1, -0.2, 0.1, 0, '#e8343f', 0.2, 0.25), OW * 0.8);
    flower5(c, 0.0, -0.08, 0.03, '#ffd23f');
  }

  if (view === 'up') {
    if (outfit === 'o_sailor') sailorFlap(c);
    if (outfit === 'o_astro') astroPack(c, view, tint);
    if (outfit === 'o_hoodie') hoodBack(c, oc.shirt, view);
    if (id === 'rex') rexTail(c, view, s);
  }

  // ---- arms
  if (!side) {
    const sw = co * 0.03;
    const sgn = view === 'down' ? 1 : -1;
    limb(c, -0.155, -0.37, -0.238, -0.225 + sw * sgn, 0.082, oc.sleeve);
    hand(c, -0.24, -0.215 + sw * sgn, def.skin === '#fff8ef' ? '#fff3e6' : def.skin);
    limb(c, 0.155, -0.37, 0.238, -0.225 - sw * sgn, 0.082, oc.sleeve);
    hand(c, 0.24, -0.215 - sw * sgn, def.skin);
  }

  // ---- head
  drawHead(c, look, id, def, pose, view);

  // ---- near arm (side view) drawn over body
  if (side) {
    limb(c, 0.0, -0.37, 0.05 + co * 0.11, -0.235, 0.084, oc.sleeve);
    hand(c, 0.055 + co * 0.11, -0.225, def.skin);
  }
  if (view === 'up' && id === 'luna') lunaBackHair(c, def, view);

  // ---- hat
  drawHat(c, look.hat ?? 'h_none', view, def.hatLift, tint);
  c.restore();
}

function drawHead(c: Ctx, look: Look, id: string, def: CharDef, pose: CharPose, view: 'down' | 'side' | 'up'): void {
  const side = view === 'side';
  const hx = side ? 0.015 : 0;
  if (id === 'tofu') { tofuHead(c, def, pose, view); return; }
  // behind-head hair parts
  if (id === 'kiko') kikoBuns(c, def, view, false);

  const head = ellPath(hx, HEAD_CY, HEAD_RX, HEAD_RY);
  const skinG = ballGrad(c, hx, HEAD_CY, 0.36, def.skin, 0.25, 0.16);
  part(c, head, skinG, OW);

  if (id === 'rex') { rexHood(c, def, pose, view); return; }

  // hair cap
  const cap = capPath(def, view, id === 'bao' ? 0.37 : 0.38);
  part(c, cap, hairGrad(c, def.hair), OW);
  if (view !== 'up') {
    const fp = facePatch(def, side, false);
    c.save(); c.clip(head);
    c.fillStyle = skinG; c.fill(fp.patch);
    // soft hair shadow on forehead
    c.save(); c.clip(fp.patch);
    c.strokeStyle = rgba(darken(def.skin, 0.4), 0.22); c.lineWidth = 0.06; c.stroke(fp.edge);
    c.restore();
    c.strokeStyle = PLUM; c.lineWidth = OW * 1.25; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(fp.edge);
    c.restore();
    face(c, def, id, pose, side);
  }
  hairStrands(c, cap, def.hair, view);
  if (id !== 'bao') hairShine(c, cap, side ? -0.04 : -0.02, -0.76, 0.2);

    if (id === 'bao') baoBeanie(c, view);
  if (id === 'mint') mintClip(c, view);
  if (id === 'luna') lunaClip(c, view);
}

// ------------------------------------------------------------------ character specifics
function kikoBuns(c: Ctx, def: CharDef, view: string, front: boolean): void {
  const pts: [number, number][] = view === 'side' ? [[-0.2, -0.95], [0.12, -1.0]] : [[-0.27, -0.95], [0.27, -0.95]];
  for (const [x, y] of pts) {
    if (!front) {
      part(c, circPath(x, y, 0.135), ballGrad(c, x, y, 0.135, def.hair, 0.3, 0.25), OW);
      c.strokeStyle = rgba(darken(def.hair, 0.4), 0.5); c.lineWidth = 0.014; c.lineCap = 'round';
      c.beginPath(); c.arc(x + 0.01, y + 0.01, 0.07, Math.PI * 1.1, Math.PI * 1.8); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill(ellPath(x - 0.05, y - 0.05, 0.035, 0.022, -0.6));
      // scrunchie at the bun base (half hidden by the hair cap)
      const tx = x * 0.82, ty = y + 0.09;
      part(c, ellPath(tx, ty, 0.075, 0.042, x < 0 ? 0.75 : -0.75), '#ff5d8f', OW * 0.8);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(circPath(tx - 0.02, ty - 0.012, 0.012));
    }
  }
}

function baoBeanie(c: Ctx, view: string): void {
  const blue = '#3f7fe6';
  const side = view === 'side';
  const ox = side ? -0.01 : 0;
  // pom pom
  const pomX = side ? -0.06 : 0;
  const pom = blobPath([[pomX - 0.08, -1.08], [pomX - 0.05, -1.15], [pomX, -1.17], [pomX + 0.06, -1.15], [pomX + 0.085, -1.09], [pomX + 0.05, -1.03], [pomX - 0.05, -1.03]]);
  part(c, pom, ballGrad(c, pomX, -1.1, 0.09, '#fff4e0', 0.3, 0.2), OW);
  const dome = new Path2D();
  dome.moveTo(ox - 0.37, -0.76);
  dome.bezierCurveTo(ox - 0.39, -0.99, ox - 0.2, -1.07, ox, -1.07);
  dome.bezierCurveTo(ox + 0.2, -1.07, ox + 0.39, -0.99, ox + 0.37, -0.76);
  dome.closePath();
  part(c, dome, ballGrad(c, ox - 0.05, -0.92, 0.4, blue, 0.25, 0.25), OW);
  c.save(); c.clip(dome);
  c.strokeStyle = rgba(darken(blue, 0.4), 0.35); c.lineWidth = 0.014;
  for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(ox + i * 0.1, -0.78); c.quadraticCurveTo(ox + i * 0.06, -0.98, ox + i * 0.02, -1.08); c.stroke(); }
  c.restore();
  const cuff = new Path2D();
  cuff.moveTo(ox - 0.385, -0.83); cuff.quadraticCurveTo(ox, -0.88, ox + 0.385, -0.83);
  cuff.lineTo(ox + 0.375, -0.72); cuff.quadraticCurveTo(ox, -0.765, ox - 0.375, -0.72); cuff.closePath();
  part(c, cuff, linGrad(c, 0, -0.86, 0, -0.72, '#2f63c4', 0.15, 0.25), OW);
  c.save(); c.clip(cuff); c.strokeStyle = rgba('#1c3f88', 0.6); c.lineWidth = 0.012;
  for (let i = -9; i <= 9; i++) { c.beginPath(); c.moveTo(ox + i * 0.04, -0.9); c.lineTo(ox + i * 0.04, -0.7); c.stroke(); }
  c.restore();
  // goggles
  if (view === 'down') { goggle(c, -0.125, -0.86); goggle(c, 0.125, -0.86); part(c, ellPath(0, -0.86, 0.03, 0.02), '#6b5a52', OW * 0.6); }
  else if (side) goggle(c, 0.2, -0.86);
  else { c.fillStyle = '#6b5a52'; c.fillRect(-0.38, -0.81, 0.76, 0.045); c.strokeStyle = PLUM; c.lineWidth = 0.012; c.strokeRect(-0.38, -0.81, 0.76, 0.045); }
}
function goggle(c: Ctx, x: number, y: number): void {
  part(c, circPath(x, y, 0.085), linGrad(c, x - 0.08, y - 0.08, x + 0.08, y + 0.08, '#a3a7b8', 0.4, 0.3), OW);
  const g = c.createRadialGradient(x - 0.02, y - 0.02, 0, x, y, 0.065);
  g.addColorStop(0, '#ffe7a3'); g.addColorStop(0.6, '#ffb23f'); g.addColorStop(1, '#d9772b');
  c.fillStyle = g; c.fill(circPath(x, y, 0.06));
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill(ellPath(x - 0.022, y - 0.022, 0.022, 0.014, -0.7));
}

function mintClip(c: Ctx, view: string): void {
  if (view === 'up') { leaf(c, 0.25, -0.86, 0.6); return; }
  if (view === 'side') { leaf(c, 0.1, -0.92, -0.3); return; }
  leaf(c, 0.26, -0.86, 0.5);
}
function leaf(c: Ctx, x: number, y: number, rot: number): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  const p = new Path2D(); p.moveTo(-0.09, 0); p.quadraticCurveTo(0, -0.08, 0.09, 0); p.quadraticCurveTo(0, 0.08, -0.09, 0); p.closePath();
  part(c, p, linGrad(c, -0.09, -0.05, 0.09, 0.05, '#4cc35a', 0.3, 0.25), OW * 0.8);
  c.strokeStyle = rgba('#1f7a2d', 0.8); c.lineWidth = 0.012; c.beginPath(); c.moveTo(-0.07, 0); c.lineTo(0.07, 0); c.stroke();
  c.restore();
}

function lunaBackHair(c: Ctx, def: CharDef, view: string): void {
  const col = darken(def.hair, 0.08);
  const p = new Path2D();
  if (view === 'down') {
    p.moveTo(-0.33, -0.75);
    p.bezierCurveTo(-0.42, -0.5, -0.4, -0.3, -0.37, -0.2);
    p.quadraticCurveTo(-0.3, -0.15, -0.25, -0.21); p.quadraticCurveTo(-0.2, -0.16, -0.15, -0.22);
    p.lineTo(0.15, -0.22); p.quadraticCurveTo(0.2, -0.16, 0.25, -0.21); p.quadraticCurveTo(0.3, -0.15, 0.37, -0.2);
    p.bezierCurveTo(0.4, -0.3, 0.42, -0.5, 0.33, -0.75);
    p.closePath();
  } else if (view === 'side') {
    p.moveTo(-0.05, -0.85);
    p.bezierCurveTo(-0.45, -0.8, -0.38, -0.35, -0.36, -0.2);
    p.quadraticCurveTo(-0.3, -0.15, -0.24, -0.2); p.quadraticCurveTo(-0.18, -0.15, -0.12, -0.22);
    p.lineTo(-0.05, -0.5); p.closePath();
  } else {
    p.moveTo(-0.36, -0.72);
    p.bezierCurveTo(-0.41, -0.55, -0.39, -0.4, -0.35, -0.3);
    p.quadraticCurveTo(-0.27, -0.24, -0.2, -0.3); p.quadraticCurveTo(-0.12, -0.23, -0.05, -0.29);
    p.quadraticCurveTo(0.02, -0.23, 0.09, -0.29); p.quadraticCurveTo(0.17, -0.23, 0.24, -0.3); p.quadraticCurveTo(0.3, -0.25, 0.35, -0.3);
    p.bezierCurveTo(0.38, -0.4, 0.41, -0.55, 0.36, -0.72);
    p.closePath();
  }
  const g = c.createLinearGradient(0, -0.8, 0, -0.15);
  g.addColorStop(0, col); g.addColorStop(1, darken(col, 0.3));
  part(c, p, g, OW);
  if (view === 'up') {
    c.save(); c.clip(p); c.strokeStyle = rgba(darken(col, 0.45), 0.4); c.lineWidth = 0.014;
    for (const x of [-0.2, -0.05, 0.1, 0.24]) { c.beginPath(); c.moveTo(x * 0.6, -0.7); c.quadraticCurveTo(x * 1.1, -0.5, x, -0.31); c.stroke(); }
    c.restore();
  }
}
function lunaClip(c: Ctx, view: string): void {
  const [x, y] = view === 'side' ? [0.02, -0.95] : view === 'up' ? [0.24, -0.9] : [-0.25, -0.89];
  part(c, starPath(x, y, 0.095, 0.045, 5, -Math.PI / 2 + 0.2), ballGrad(c, x, y, 0.09, '#ffd84a', 0.4, 0.2), OW * 0.9);
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill(circPath(x - 0.02, y - 0.025, 0.015));
  // sparkles
  if (view !== 'up') { sparkle(c, x + 0.15, y - 0.08, 0.03); sparkle(c, x + 0.42, y + 0.12, 0.022); }
}
export function sparkle(c: Ctx, x: number, y: number, r: number, col = '#ffffff'): void {
  const p = new Path2D();
  p.moveTo(x, y - r); p.quadraticCurveTo(x, y, x + r, y); p.quadraticCurveTo(x, y, x, y + r); p.quadraticCurveTo(x, y, x - r, y); p.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = col; c.fill(p);
}

function tofuHead(c: Ctx, def: CharDef, pose: CharPose, view: string): void {
  const side = view === 'side';
  const hx = side ? 0.02 : 0;
  const head = new Path2D();
  // squircle marshmallow
  const x0 = hx - 0.355, x1 = hx + 0.355, y0 = -1.0, y1 = -0.37;
  head.moveTo(hx, y0);
  head.bezierCurveTo(x1 - 0.02, y0, x1 + 0.01, y0 + 0.03, x1, (y0 + y1) / 2);
  head.bezierCurveTo(x1 + 0.01, y1 - 0.03, x1 - 0.02, y1, hx, y1);
  head.bezierCurveTo(x0 + 0.02, y1, x0 - 0.01, y1 - 0.03, x0, (y0 + y1) / 2);
  head.bezierCurveTo(x0 - 0.01, y0 + 0.03, x0 + 0.02, y0, hx, y0);
  head.closePath();
  // curl on top
  const cx = hx + 0.04;
  const curl = new Path2D();
  curl.moveTo(cx - 0.04, -0.98); curl.bezierCurveTo(cx - 0.07, -1.1, cx + 0.08, -1.14, cx + 0.07, -1.06); curl.bezierCurveTo(cx + 0.06, -1.02, cx + 0.0, -1.03, cx + 0.01, -1.07);
  c.lineCap = 'round';
  c.strokeStyle = PLUM; c.lineWidth = 0.075; c.stroke(curl);
  c.strokeStyle = '#ffb0c8'; c.lineWidth = 0.045; c.stroke(curl);
  part(c, head, ballGrad(c, hx, -0.7, 0.42, def.skin, 0.3, 0.12), OW);
  c.save(); c.clip(head);
  // pink twist bands
  c.fillStyle = rgba('#ffb6cc', 0.75);
  for (const k of [-0.42, 0.05, 0.52]) {
    const p = new Path2D(); const o = k + (side ? 0.1 : 0);
    p.moveTo(hx - 0.5 + o, -0.35); p.quadraticCurveTo(hx - 0.3 + o, -0.62, hx - 0.15 + o, -1.05); p.lineTo(hx - 0.02 + o, -1.05); p.quadraticCurveTo(hx - 0.18 + o, -0.62, hx - 0.36 + o, -0.35); p.closePath();
    c.fill(p);
  }
  // soft bottom shading
  const sh = c.createLinearGradient(0, -0.6, 0, -0.36);
  sh.addColorStop(0, 'rgba(180,120,150,0)'); sh.addColorStop(1, 'rgba(180,120,150,0.25)');
  c.fillStyle = sh; c.fillRect(-0.5, -0.6, 1, 0.3);
  c.restore();
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill(ellPath(hx - 0.17, -0.88, 0.09, 0.045, -0.4));
  if (view !== 'up') face(c, def, 'tofu', pose, side);
}

function rexHood(c: Ctx, def: CharDef, pose: CharPose, view: string): void {
  const green = def.hair;
  const side = view === 'side';
  const hood = capPath(def, view === 'up' ? 'up' : view === 'side' ? 'side' : 'down', 0.395, -1.04);
  // spikes behind the hood silhouette
  const spikes: [number, number, number, number][] = view === 'down'
    ? [[-0.15, -0.98, 0.075, -0.55], [0.15, -0.98, 0.075, 0.55], [0, -1.03, 0.095, 0]]
    : view === 'side'
      ? [[0.2, -1.01, 0.07, 0.5], [0.0, -1.04, 0.085, 0.05], [-0.2, -0.99, 0.08, -0.5], [-0.35, -0.86, 0.07, -1.05]]
      : [[0, -1.03, 0.09, 0], [0, -0.92, 0.0, 0]];
  for (const [x, y, r, rot] of spikes) if (r > 0) spike(c, x, y, r, rot);
  part(c, hood, ballGrad(c, side ? -0.03 : 0, -0.8, 0.45, green, 0.25, 0.25), OW);
  if (view === 'up') {
    // spike ridge down the back
    for (let i = 0; i < 4; i++) spike(c, 0, -0.98 + i * 0.12, 0.07 - i * 0.008, 0, true);
    c.save(); c.clip(hood); c.fillStyle = rgba(lighten(green, 0.4), 0.35);
    c.fill(ellPath(0.0, -0.58, 0.2, 0.1)); c.restore();
    return;
  }
  const fp = new Path2D();
  const fx = side ? 0.13 : 0, frx = side ? 0.235 : 0.265, fy = -0.6, fry = 0.21;
  fp.ellipse(fx, fy, frx, fry, 0, 0, Math.PI * 2);
  const skinG = ballGrad(c, side ? 0.015 : 0, HEAD_CY, 0.36, def.skin, 0.25, 0.16);
  c.fillStyle = skinG; c.fill(fp);
  c.strokeStyle = PLUM; c.lineWidth = OW * 1.3; c.stroke(fp);
  // teeth along the top of the opening
  c.save();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (Math.PI * (i + 0.5)) / n;
    const tx = fx + Math.cos(a) * frx * 0.98, ty = fy + Math.sin(a) * fry * 0.98;
    const nx = -Math.cos(a), ny = -Math.sin(a);
    const t = new Path2D();
    const px = -ny * 0.028, py = nx * 0.028;
    t.moveTo(tx + px, ty + py); t.lineTo(tx + nx * 0.05, ty + ny * 0.05); t.lineTo(tx - px, ty - py); t.closePath();
    c.fillStyle = '#ffffff'; c.fill(t); c.strokeStyle = PLUM; c.lineWidth = 0.012; c.lineJoin = 'round'; c.stroke(t);
  }
  c.restore();
  // little hood eyes
  const hes: [number, number][] = side ? [[0.17, -0.93]] : [[-0.14, -0.92], [0.14, -0.92]];
  for (const [x, y] of hes) {
    part(c, ellPath(x, y, 0.045, 0.04), '#ffffff', OW * 0.7);
    c.fillStyle = PLUM; c.fill(circPath(x + (side ? 0.012 : 0), y + 0.006, 0.022));
  }
  c.save(); c.clip(hood); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.04; c.lineCap = 'round';
  c.beginPath(); c.arc(-0.02, -0.74, 0.27, Math.PI * 1.1, Math.PI * 1.3); c.stroke(); c.restore();
  face(c, def, 'rex', pose, side);
}
function spike(c: Ctx, x: number, y: number, r: number, rot: number, flat = false): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  const p = new Path2D();
  if (flat) { p.moveTo(-r, 0.02); p.quadraticCurveTo(0, -r * 1.2, r, 0.02); p.closePath(); }
  else { p.moveTo(-r, r * 0.6); p.quadraticCurveTo(-r * 0.3, -r * 0.3, 0, -r * 1.25); p.quadraticCurveTo(r * 0.3, -r * 0.3, r, r * 0.6); p.closePath(); }
  part(c, p, linGrad(c, -r, -r, r, r, '#ffa94d', 0.3, 0.2), OW * 0.85);
  c.restore();
}
function rexTail(c: Ctx, view: string, s: number): void {
  const green = '#56b964';
  const p = new Path2D();
  const wag = s * 0.03;
  if (view === 'down') {
    p.moveTo(-0.12, -0.2); p.quadraticCurveTo(-0.32, -0.2, -0.36 + wag, -0.06); p.quadraticCurveTo(-0.25, -0.12, -0.1, -0.13); p.closePath();
  } else if (view === 'side') {
    p.moveTo(-0.1, -0.24); p.quadraticCurveTo(-0.3, -0.25, -0.42, -0.08 + wag); p.quadraticCurveTo(-0.28, -0.13, -0.1, -0.12); p.closePath();
    spike(c, -0.25, -0.21, 0.04, -0.6);
  } else {
    p.moveTo(-0.08, -0.24); p.quadraticCurveTo(-0.1 + wag, -0.05, 0.02 + wag, 0.04); p.quadraticCurveTo(0.09 + wag, -0.05, 0.08, -0.24); p.closePath();
  }
  part(c, p, linGrad(c, -0.4, -0.25, 0, 0, green, 0.25, 0.25), OW);
  if (view === 'up') { spike(c, wag * 0.5, -0.12, 0.035, 0); }
}

function hoodBack(c: Ctx, col: string, view: string): void {
  const dk = darken(col, 0.12);
  if (view === 'down') {
    // hood bunched behind the neck
    part(c, ellPath(0, -0.42, 0.22, 0.07), dk, OW);
    return;
  }
  const h = new Path2D();
  h.moveTo(-0.24, -0.44); h.quadraticCurveTo(-0.27, -0.24, 0, -0.22); h.quadraticCurveTo(0.27, -0.24, 0.24, -0.44); h.closePath();
  for (const sx of [-1, 1]) {
    const e = new Path2D(); e.moveTo(sx * 0.1, -0.43); e.lineTo(sx * 0.23, -0.55); e.lineTo(sx * 0.24, -0.38); e.closePath();
    part(c, e, dk, OW);
  }
  if (view === 'up') part(c, h, linGrad(c, -0.2, -0.45, 0.2, -0.2, col, 0.15, 0.25), OW);
}
function sailorFlap(c: Ctx): void {
  const p = new Path2D(); p.moveTo(-0.17, -0.43); p.lineTo(0.17, -0.43); p.lineTo(0.15, -0.25); p.lineTo(-0.15, -0.25); p.closePath();
  part(c, p, '#2f4e9b', OW * 0.8);
  c.strokeStyle = '#ffffff'; c.lineWidth = 0.014; c.strokeRect(-0.125, -0.41, 0.25, 0.13);
}
function astroPack(c: Ctx, view: string, tint: string): void {
  const p = view === 'side' ? (() => { const q = new Path2D(); q.moveTo(-0.24, -0.43); q.lineTo(-0.11, -0.43); q.lineTo(-0.11, -0.18); q.lineTo(-0.24, -0.2); q.closePath(); return q; })()
    : (() => { const q = new Path2D(); q.moveTo(-0.15, -0.42); q.lineTo(0.15, -0.42); q.lineTo(0.14, -0.2); q.lineTo(-0.14, -0.2); q.closePath(); return q; })();
  part(c, p, linGrad(c, -0.2, -0.43, 0.15, -0.2, '#dfe4f2', 0.3, 0.2), OW);
  c.fillStyle = tint;
  if (view === 'side') c.fillRect(-0.22, -0.36, 0.1, 0.035); else c.fillRect(-0.12, -0.36, 0.24, 0.035);
}

function flower5(c: Ctx, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col;
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 - Math.PI / 2; c.fill(circPath(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.45)); }
  c.fillStyle = '#ff9d2e'; c.fill(circPath(x, y, r * 0.3));
}

function outfitDetails(c: Ctx, outfit: string, view: string, oc: OutfitColors, tint: string): void {
  const side = view === 'side';
  // pants band at the bottom of the torso
  if (outfit !== 'o_aodai') {
    c.fillStyle = linGrad(c, -0.2, -0.2, 0.2, -0.1, oc.pants, 0.15, 0.2);
    c.fillRect(-0.3, -0.19, 0.6, 0.2);
    c.strokeStyle = rgba(PLUM, 0.55); c.lineWidth = 0.016;
    c.beginPath(); c.moveTo(-0.3, -0.19); c.lineTo(0.3, -0.19); c.stroke();
  }
  switch (outfit) {
    case 'o_sailor': {
      if (view === 'down') {
        const v = new Path2D(); v.moveTo(-0.16, -0.43); v.lineTo(0, -0.27); v.lineTo(0.16, -0.43); v.lineTo(0.1, -0.43); v.lineTo(0, -0.33); v.lineTo(-0.1, -0.43); v.closePath();
        c.fillStyle = '#2f4e9b'; c.fill(v);
        c.strokeStyle = '#ffffff'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(-0.13, -0.42); c.lineTo(0, -0.295); c.lineTo(0.13, -0.42); c.stroke();
        part(c, ellPath(-0.04, -0.29, 0.045, 0.028, 0.4), tint, OW * 0.6); part(c, ellPath(0.04, -0.29, 0.045, 0.028, -0.4), tint, OW * 0.6);
        part(c, circPath(0, -0.29, 0.022), darken(tint, 0.15), OW * 0.5);
      } else if (side) {
        c.fillStyle = '#2f4e9b'; c.fillRect(-0.16, -0.43, 0.12, 0.12);
        part(c, ellPath(0.13, -0.3, 0.035, 0.025), tint, OW * 0.6);
      }
      break;
    }
    case 'o_hoodie': {
      if (view !== 'up') {
        const pk = new Path2D(); const px = side ? 0.04 : 0;
        pk.moveTo(px - 0.12, -0.2); pk.lineTo(px - 0.09, -0.29); pk.lineTo(px + 0.09, -0.29); pk.lineTo(px + 0.12, -0.2); pk.closePath();
        c.fillStyle = darken(oc.shirt, 0.14); c.fill(pk); c.strokeStyle = rgba(PLUM, 0.5); c.lineWidth = 0.012; c.stroke(pk);
        if (!side) { c.strokeStyle = '#ffffff'; c.lineWidth = 0.014; c.beginPath(); c.moveTo(-0.04, -0.42); c.lineTo(-0.05, -0.33); c.moveTo(0.04, -0.42); c.lineTo(0.05, -0.33); c.stroke(); }
      }
      break;
    }
    case 'o_aodai': {
      c.fillStyle = '#ffd23f'; c.fillRect(-0.3, -0.44, 0.6, 0.035);
      if (view === 'down') { flower5(c, -0.08, -0.33, 0.035, '#ffd23f'); flower5(c, 0.1, -0.24, 0.028, '#ffd23f'); }
      else if (side) flower5(c, 0.04, -0.3, 0.032, '#ffd23f');
      else flower5(c, 0.0, -0.3, 0.035, '#ffd23f');
      break;
    }
    case 'o_astro': {
      c.fillStyle = tint;
      c.fillRect(-0.3, -0.25, 0.6, 0.035);
      if (view === 'down') {
        part(c, new Path2D('M -0.07 -0.37 L 0.07 -0.37 L 0.07 -0.29 L -0.07 -0.29 Z'), '#4a5582', OW * 0.5);
        c.fillStyle = '#ff5a5f'; c.fill(circPath(-0.035, -0.33, 0.014));
        c.fillStyle = '#ffd23f'; c.fill(circPath(0, -0.33, 0.014));
        c.fillStyle = '#29c7d8'; c.fill(circPath(0.035, -0.33, 0.014));
      } else if (side) {
        c.fillStyle = '#4a5582'; c.fillRect(0.05, -0.37, 0.07, 0.07);
      }
      break;
    }
    default: {
      if (view === 'down') { c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill(starPath(0, -0.31, 0.05, 0.022)); }
      else if (side) { c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill(starPath(0.06, -0.31, 0.04, 0.018)); }
      // collar
      c.strokeStyle = rgba(darken(oc.shirt, 0.35), 0.6); c.lineWidth = 0.014;
      if (view === 'down') { c.beginPath(); c.arc(0, -0.45, 0.07, 0.3, Math.PI - 0.3); c.stroke(); }
    }
  }
}

export function drawHat(c: Ctx, hat: string, view: string, lift: number, tint: string): void {
  const side = view === 'side';
  const y0 = lift;
  switch (hat) {
    case 'h_cap': {
      const hx = side ? -0.01 : 0;
      if (view === 'down') {
        const br = ellPath(0, -1.04 + y0, 0.2, 0.07);
        part(c, br, darken(tint, 0.2), OW);
      }
      const dome = new Path2D();
      dome.moveTo(hx - 0.33, -0.84 + y0); dome.bezierCurveTo(hx - 0.33, -1.06 + y0, hx + 0.33, -1.06 + y0, hx + 0.33, -0.84 + y0);
      dome.quadraticCurveTo(hx, -0.88 + y0, hx - 0.33, -0.84 + y0); dome.closePath();
      part(c, dome, ballGrad(c, hx - 0.05, -0.95 + y0, 0.35, tint, 0.3, 0.2), OW);
      if (view === 'down') {
        const op = new Path2D(); op.moveTo(-0.09, -0.86 + y0); op.quadraticCurveTo(0, -0.96 + y0, 0.09, -0.86 + y0); op.closePath();
        c.fillStyle = '#ffffff'; c.fill(op); c.strokeStyle = PLUM; c.lineWidth = 0.014; c.stroke(op);
      }
      c.fillStyle = '#ffffff'; c.fill(circPath(hx, -1.02 + y0, 0.025));
      if (side) { const br = new Path2D(); br.moveTo(hx - 0.3, -0.86 + y0); br.quadraticCurveTo(hx - 0.48, -0.86 + y0, hx - 0.5, -0.8 + y0); br.lineTo(hx - 0.3, -0.81 + y0); br.closePath(); part(c, br, darken(tint, 0.2), OW); }
      if (view === 'up') part(c, ellPath(0, -0.82 + y0, 0.18, 0.08), darken(tint, 0.2), OW);
      break;
    }
    case 'h_flower': {
      const n = 7;
      const cy = -0.9 + y0, rx = side ? 0.31 : 0.33, ry = 0.1;
      const pts: { x: number; y: number; d: number; i: number }[] = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; pts.push({ x: Math.cos(a) * rx + (side ? 0.0 : 0), y: cy + Math.sin(a) * ry, d: Math.sin(a), i }); }
      pts.sort((a, b) => a.d - b.d);
      for (const p of pts) {
        const r = 0.046 + p.d * 0.01;
        if (p.i % 2 === 0) leafSmall(c, p.x + 0.04, p.y + 0.02, 0.4);
        daisy(c, p.x, p.y, r, p.i % 3 === 0 ? '#ffb3cf' : '#ffffff');
      }
      break;
    }
    case 'h_crown': {
      const cy = -0.97 + y0;
      const p = new Path2D();
      p.moveTo(-0.17, cy + 0.07); p.lineTo(-0.19, cy - 0.08); p.lineTo(-0.09, cy - 0.01); p.lineTo(0, cy - 0.12); p.lineTo(0.09, cy - 0.01); p.lineTo(0.19, cy - 0.08); p.lineTo(0.17, cy + 0.07); p.closePath();
      c.save(); c.translate(0.02, 0); c.rotate(0.08);
      part(c, p, linGrad(c, -0.2, cy - 0.12, 0.2, cy + 0.07, '#ffc93c', 0.45, 0.25), OW);
      for (const [x, y] of [[-0.19, cy - 0.09], [0, cy - 0.13], [0.19, cy - 0.09]]) part(c, circPath(x, y, 0.028), '#fff1a8', OW * 0.6);
      part(c, ellPath(0, cy + 0.02, 0.035, 0.03), '#ff4f7b', OW * 0.5);
      part(c, ellPath(-0.1, cy + 0.03, 0.022, 0.02), '#29c7d8', OW * 0.4);
      part(c, ellPath(0.1, cy + 0.03, 0.022, 0.02), '#29c7d8', OW * 0.4);
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(-0.15, cy + 0.035, 0.3, 0.012);
      c.restore();
      break;
    }
    case 'h_halo': {
      const cy = -1.17 + y0;
      const g = c.createRadialGradient(0, cy, 0.02, 0, cy, 0.3);
      g.addColorStop(0, 'rgba(255,230,120,0.5)'); g.addColorStop(1, 'rgba(255,230,120,0)');
      c.fillStyle = g; c.fill(ellPath(0, cy, 0.3, 0.16));
      const r = ellPath(0, cy, 0.2, 0.065);
      c.strokeStyle = PLUM; c.lineWidth = 0.075; c.stroke(r);
      c.strokeStyle = '#ffd84a'; c.lineWidth = 0.045; c.stroke(r);
      c.strokeStyle = '#fff8cc'; c.lineWidth = 0.016; c.beginPath(); c.ellipse(0, cy - 0.01, 0.19, 0.055, 0, Math.PI * 1.05, Math.PI * 1.6); c.stroke();
      break;
    }
  }
}
function daisy(c: Ctx, x: number, y: number, r: number, petal: string): void {
  const p = new Path2D();
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; p.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.42, r * 0.42, r * 0.3, a, 0, Math.PI * 2); }
  c.lineWidth = OW * 1.4; c.strokeStyle = PLUM; c.stroke(p);
  c.fillStyle = petal; c.fill(p);
  c.fillStyle = '#ffcf3a'; c.fill(circPath(x, y, r * 0.3));
}
function leafSmall(c: Ctx, x: number, y: number, rot: number): void {
  c.save(); c.translate(x, y); c.rotate(rot);
  const p = new Path2D(); p.moveTo(-0.04, 0); p.quadraticCurveTo(0, -0.035, 0.04, 0); p.quadraticCurveTo(0, 0.035, -0.04, 0);
  part(c, p, '#5cc46a', OW * 0.6);
  c.restore();
}

// ------------------------------------------------------------------ sprite cache
export const SPR_W = 1.5, SPR_H = 1.8, SPR_OX = 0.75, SPR_OY = 1.56;
const cache = new Map<string, HTMLCanvasElement>();
export function lookKey(l: Look): string { return `${l.char}|${l.outfit ?? ''}|${l.hat ?? ''}|${l.color}`; }
/** Cached character sprite. Pixel size = tile size in px. Origin (feet) at (SPR_OX*px, SPR_OY*px). */
export function charSprite(look: Look, pose: CharPose, px: number): HTMLCanvasElement {
  px = Math.max(8, Math.round(px));
  const key = `${lookKey(look)}|${pose.dir}|${pose.walk}|${pose.blink ? 1 : 0}|${pose.mood ?? 0}|${px}`;
  let s = cache.get(key);
  if (s) return s;
  s = mkCanvas(SPR_W * px, SPR_H * px);
  const c = ctx2d(s);
  c.translate(SPR_OX * px, SPR_OY * px);
  c.scale(px, px);
  drawChibi(c, look, pose);
  if (cache.size > 1500) cache.clear();
  cache.set(key, s);
  return s;
}

export function charDisplayColor(id: string): string { return (CHAR_DEFS[id] ?? CHAR_DEFS.kiko).hair; }
export { mix };
