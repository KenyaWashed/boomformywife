// Themed tiles: floor, walls, crates, bushes, sudden-death blocks, arena frame and backdrop.
// All sprites are drawn in unit space (1 = tile) and cached per theme and tile pixel size.
import {
  PLUM, type Ctx, ballGrad, circPath, ctx2d, darken, ellPath, hash2, lighten, linGrad, mix, mkCanvas, mulberry, part, rgba, rrPath, rrect, softShadow, starPath, blobPath, vGrad,
} from './util';

export type ThemeId = 'meadow' | 'candy' | 'frost' | 'temple';
export interface Theme {
  id: ThemeId;
  floorA: string; floorB: string; floorDetail: string;
  bg0: string; bg1: string;
  rim: string; rimDark: string; cliff: string; cliffDark: string;
  accent: string;
  shadow: string;
}
export const THEMES: Record<ThemeId, Theme> = {
  meadow: { id: 'meadow', floorA: '#a3dc6e', floorB: '#94d262', floorDetail: '#79bd4c', bg0: '#5ad3e6', bg1: '#2fa7d6', rim: '#c98a4b', rimDark: '#8f5a2e', cliff: '#a8723f', cliffDark: '#6e4526', accent: '#ffd84a', shadow: '#2f5a2a' },
  candy: { id: 'candy', floorA: '#fff2e2', floorB: '#ffe6e2', floorDetail: '#f3d2cf', bg0: '#ffc4dc', bg1: '#ff8fbd', rim: '#ff7fae', rimDark: '#d44f86', cliff: '#c98a5b', cliffDark: '#7a4a33', accent: '#7fe3ff', shadow: '#7a3157' },
  frost: { id: 'frost', floorA: '#eef8ff', floorB: '#dcefff', floorDetail: '#b9dcf5', bg0: '#5b7fd6', bg1: '#2c3f8f', rim: '#ffffff', rimDark: '#a9c9ec', cliff: '#7fb6e8', cliffDark: '#3f6fb0', accent: '#a7f0ff', shadow: '#2b4a87' },
  temple: { id: 'temple', floorA: '#dcc89c', floorB: '#d0ba8c', floorDetail: '#b49d6d', bg0: '#3e7d52', bg1: '#1f4a35', rim: '#8d8f86', rimDark: '#5b5d57', cliff: '#80827a', cliffDark: '#4b4d48', accent: '#ffcf3a', shadow: '#2b3524' },
};
export function themeOf(id: string): Theme { return THEMES[(id as ThemeId)] ?? THEMES.meadow; }

export const WALL_H = 0.3;   // wall top face is lifted by this much
export const CRATE_H = 0.2;
const OW = 0.032;

// ------------------------------------------------------------------ sprite cache
const cache = new Map<string, HTMLCanvasElement>();
/** A tile-anchored sprite: canvas covering x∈[-PAD, 1+PAD], y∈[-TOP, 1+PAD] in tile units. */
export const PAD = 0.12, TOP = 0.75;
export function tileSprite(key: string, px: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  px = Math.max(4, Math.round(px));
  const k = key + '|' + px;
  let s = cache.get(k);
  if (s) return s;
  s = mkCanvas((1 + PAD * 2) * px, (1 + TOP + PAD) * px);
  const c = ctx2d(s);
  c.translate(PAD * px, TOP * px);
  c.scale(px, px);
  draw(c);
  if (cache.size > 600) cache.clear();
  cache.set(k, s);
  return s;
}

// ------------------------------------------------------------------ walls
export function wallSprite(theme: Theme, px: number, v: number): HTMLCanvasElement {
  return tileSprite(`wall|${theme.id}|${v}`, px, c => drawWall(c, theme, v));
}
function blockBody(c: Ctx, h: number, inset: number, r: number, topCol: string, sideCol: string): { top: Path2D; front: Path2D; body: Path2D } {
  const x0 = inset, x1 = 1 - inset, y0 = -h + inset, y1 = 1 - inset * 0.3;
  const body = rrPath(x0, y0, x1 - x0, y1 - y0, r);
  const top = rrPath(x0, y0, x1 - x0, 1 - inset * 1.3, r);
  const front = new Path2D();
  front.rect(x0, y0 + (1 - inset * 1.3) - r, x1 - x0, h + r);
  part(c, body, sideCol, OW);
  c.save(); c.clip(body);
  c.fillStyle = vGrad(c, 1 - h - inset, y1, [[0, lighten(sideCol, 0.08)], [1, darken(sideCol, 0.25)]]);
  c.fill(front);
  c.restore();
  c.fillStyle = linGrad(c, x0, y0, x1, y0 + 1, topCol, 0.18, 0.12);
  c.fill(top);
  c.strokeStyle = rgba(PLUM, 0.55); c.lineWidth = 0.022; c.stroke(top);
  // rim light on the top-left edge
  c.save(); c.clip(top);
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.05;
  c.beginPath(); c.moveTo(x0 + 0.02, y0 + 1 - inset * 1.3 - r); c.lineTo(x0 + 0.02, y0 + r); c.quadraticCurveTo(x0 + 0.02, y0 + 0.02, x0 + r, y0 + 0.02); c.lineTo(x1 - r, y0 + 0.02); c.stroke();
  c.restore();
  return { top, front, body };
}

function drawWall(c: Ctx, t: Theme, v: number): void {
  const H = WALL_H;
  const r = mulberry(v * 77 + 3);
  switch (t.id) {
    case 'meadow': {
      const { top } = blockBody(c, H, 0.03, 0.16, '#c7c1dc', '#8f87b0');
      // stone seams on the front face
      c.strokeStyle = rgba(PLUM, 0.35); c.lineWidth = 0.02;
      c.beginPath(); c.moveTo(0.06, 0.84); c.lineTo(0.94, 0.84); c.moveTo(0.35 + v * 0.05, 0.7); c.lineTo(0.35 + v * 0.05, 0.84); c.moveTo(0.68, 0.84); c.lineTo(0.68, 0.98); c.stroke();
      c.save(); c.clip(top);
      // carved slab pattern
      c.strokeStyle = rgba(PLUM, 0.18); c.lineWidth = 0.02;
      c.strokeRect(0.17, -0.12, 0.66, 0.66);
      c.fillStyle = rgba('#ffffff', 0.18); c.fillRect(0.19, -0.1, 0.62, 0.05);
      // moss patch
      const mx = 0.15 + r() * 0.5, my = -0.2 + r() * 0.2;
      c.fillStyle = '#7cc04f';
      c.fill(blobPath([[mx, my], [mx + 0.12, my - 0.03], [mx + 0.25, my + 0.02], [mx + 0.2, my + 0.08], [mx + 0.06, my + 0.07]]));
      c.fillStyle = '#a3dc6e'; c.fill(ellPath(mx + 0.09, my + 0.01, 0.06, 0.025));
      c.restore();
      if (v % 2 === 0) { flower(c, 0.78, 0.5, 0.05, '#ffffff'); flower(c, 0.7, 0.56, 0.035, '#ffd84a'); }
      else { pebble(c, 0.25, 0.48); }
      break;
    }
    case 'candy': {
      const { top } = blockBody(c, H, 0.03, 0.14, '#9b5a3c', '#6e3b27');
      c.save(); c.clip(top);
      // chocolate bar segments
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const x = 0.1 + i * 0.41, y = -0.2 + j * 0.41;
        const seg = rrPath(x, y, 0.37, 0.37, 0.07);
        c.fillStyle = linGrad(c, x, y, x + 0.37, y + 0.37, '#8a4c31', 0.2, 0.25); c.fill(seg);
        c.strokeStyle = 'rgba(255,220,190,0.35)'; c.lineWidth = 0.018; c.beginPath(); c.moveTo(x + 0.04, y + 0.33); c.lineTo(x + 0.04, y + 0.05); c.lineTo(x + 0.33, y + 0.05); c.stroke();
        c.strokeStyle = rgba(PLUM, 0.3); c.beginPath(); c.moveTo(x + 0.33, y + 0.05); c.lineTo(x + 0.33, y + 0.33); c.lineTo(x + 0.04, y + 0.33); c.stroke();
      }
      c.restore();
      // frosting band along the front edge of the top, dripping down the front face
      const icing = '#fff4ec';
      const d = new Path2D();
      const ty = 0.5;
      d.moveTo(0.03, ty + 0.04);
      d.quadraticCurveTo(0.25, ty - 0.04, 0.5, ty + 0.02); d.quadraticCurveTo(0.75, ty - 0.05, 0.97, ty + 0.03);
      d.lineTo(0.97, 0.78);
      const drips = [0.86, 0.94, 0.8, 0.97, 0.84];
      for (let k = 0; k < drips.length; k++) {
        const x = 0.97 - (k + 1) * (0.94 / drips.length);
        const dy = drips[(k + v) % drips.length];
        d.quadraticCurveTo(x + 0.13, 0.76, x + 0.11, dy - 0.03);
        d.quadraticCurveTo(x + 0.094, dy + 0.035, x + 0.077, dy - 0.03);
        d.quadraticCurveTo(x + 0.06, 0.76, x, 0.78);
      }
      d.closePath();
      c.save(); c.clip(rrPath(0.03, -0.27, 0.94, 1.26, 0.14));
      part(c, d, vGrad(c, ty - 0.05, 0.95, [[0, '#ffffff'], [0.35, icing], [1, darken(icing, 0.12)]]), OW * 0.9);
      c.restore();
      c.save(); c.clip(d);
      c.fillStyle = 'rgba(255,255,255,0.65)'; c.fill(ellPath(0.3, ty + 0.06, 0.16, 0.03, -0.05));
      sprinkles(c, 0.08, ty + 0.02, 0.84, 0.18, v + 5, 3);
      c.restore();
      // cherry / candy on top
      if (v % 3 === 0) { part(c, circPath(0.72, -0.05, 0.09), ballGrad(c, 0.72, -0.05, 0.09, '#ff3d5e', 0.4, 0.2), OW); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fill(circPath(0.69, -0.08, 0.025)); }
      break;
    }
    case 'frost': {
      // dark glacier-stone bricks: solid, cold and clearly NOT breakable
      const { top } = blockBody(c, H, 0.03, 0.12, '#3f5fa8', '#23356e');
      c.save(); c.clip(top);
      // brick courses on the top face
      c.fillStyle = vGrad(c, -0.27, 0.6, [[0, '#5576c2'], [1, '#34519a']]);
      c.fillRect(0, -0.3, 1, 0.95);
      c.strokeStyle = rgba('#1a2656', 0.75); c.lineWidth = 0.026;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const y = -0.27 + k * 0.27;
        if (k) { c.moveTo(0.03, y); c.lineTo(0.97, y); }
        const off = (k + v) % 2 ? 0.25 : 0.5;
        c.moveTo(off, y); c.lineTo(off, y + 0.27);
        if (off < 0.5) { c.moveTo(off + 0.5, y); c.lineTo(off + 0.5, y + 0.27); }
      }
      c.stroke();
      // bevel highlight on each brick
      c.strokeStyle = rgba('#a9c6ff', 0.35); c.lineWidth = 0.014;
      c.beginPath();
      for (let k = 0; k < 3; k++) { const y = -0.27 + k * 0.27 + 0.03; c.moveTo(0.06, y); c.lineTo(0.94, y); }
      c.stroke();
      // a frosty glint and a thin snow dusting in the back corner only
      c.fillStyle = rgba('#cfe4ff', 0.55); c.fill(ellPath(0.28 + (v % 2) * 0.4, 0.12, 0.1, 0.025, -0.2));
      const sn = new Path2D();
      sn.moveTo(0, -0.3); sn.lineTo(0.62 - v * 0.08, -0.3); sn.quadraticCurveTo(0.5, -0.2, 0.3, -0.22); sn.quadraticCurveTo(0.12, -0.12, 0, -0.14); sn.closePath();
      c.fillStyle = '#f4faff'; c.fill(sn);
      c.strokeStyle = rgba('#8fb0e0', 0.6); c.lineWidth = 0.012; c.stroke(sn);
      c.restore();
      // front face: two brick rows
      c.strokeStyle = rgba('#141d45', 0.7); c.lineWidth = 0.022;
      c.beginPath();
      c.moveTo(0.05, 0.84); c.lineTo(0.95, 0.84);
      c.moveTo(0.3 + (v % 2) * 0.2, 0.7); c.lineTo(0.3 + (v % 2) * 0.2, 0.84);
      c.moveTo(0.72 - (v % 2) * 0.2, 0.84); c.lineTo(0.72 - (v % 2) * 0.2, 0.98);
      c.stroke();
      c.strokeStyle = rgba('#7f9fe0', 0.45); c.lineWidth = 0.014;
      c.beginPath(); c.moveTo(0.06, 0.865); c.lineTo(0.94, 0.865); c.stroke();
      // small icicles hanging from the top lip
      c.fillStyle = '#d9f3ff';
      for (const [x, l] of [[0.18, 0.08], [0.3, 0.05], [0.78, 0.09]] as [number, number][]) {
        const ic = new Path2D(); ic.moveTo(x - 0.025, 0.66); ic.lineTo(x, 0.66 + l + (v % 2) * 0.02); ic.lineTo(x + 0.025, 0.66); ic.closePath();
        c.strokeStyle = rgba(PLUM, 0.55); c.lineWidth = 0.012; c.fill(ic); c.stroke(ic);
      }
      sparklePt(c, 0.78, -0.02, 0.035);
      break;
    }
    case 'temple': {
      const { top } = blockBody(c, H, 0.03, 0.12, '#8d978a', '#5f6a5e');
      // gold band on the front
      c.fillStyle = linGrad(c, 0, 0.76, 1, 0.84, '#e7b53a', 0.35, 0.2);
      c.fillRect(0.04, 0.78, 0.92, 0.06);
      c.strokeStyle = rgba(PLUM, 0.5); c.lineWidth = 0.012; c.strokeRect(0.04, 0.78, 0.92, 0.06);
      for (let i = 0; i < 4; i++) { c.fillStyle = '#3fb58d'; c.fill(circPath(0.16 + i * 0.23, 0.81, 0.018)); }
      c.save(); c.clip(top);
      // carved glyph
      c.strokeStyle = rgba(PLUM, 0.3); c.lineWidth = 0.03;
      c.strokeRect(0.2, -0.1, 0.6, 0.6);
      c.beginPath(); c.arc(0.5, 0.2, 0.15, 0, Math.PI * 1.5); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 0.02; c.strokeRect(0.215, -0.085, 0.6, 0.6);
      // moss drape
      c.fillStyle = '#6fa64a';
      const mx = r() > 0.5 ? 0.04 : 0.55;
      c.fill(blobPath([[mx, -0.27], [mx + 0.4, -0.27], [mx + 0.36, -0.15], [mx + 0.25, -0.18], [mx + 0.18, -0.08], [mx + 0.08, -0.16], [mx, -0.1]]));
      c.restore();
      c.fillStyle = '#6fa64a'; c.fill(blobPath([[0.04, 0.7], [0.2, 0.7], [0.18, 0.8], [0.12, 0.92], [0.07, 0.82], [0.04, 0.88]]));
      break;
    }
  }
}

// ------------------------------------------------------------------ crates
export function crateSprite(theme: Theme, px: number, v: number): HTMLCanvasElement {
  return tileSprite(`crate|${theme.id}|${v}`, px, c => drawCrate(c, theme, v));
}
function drawCrate(c: Ctx, t: Theme, v: number): void {
  const H = CRATE_H, i = 0.08;
  switch (t.id) {
    case 'meadow': {
      const { top } = blockBody(c, H, i, 0.08, '#f0a35a', '#b8682f');
      c.save(); c.clip(top);
      c.strokeStyle = rgba('#7a3f18', 0.55); c.lineWidth = 0.022;
      for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(0.1, -0.12 + k * 0.2); c.lineTo(0.9, -0.12 + k * 0.2); c.stroke(); }
      c.strokeStyle = 'rgba(255,230,190,0.5)'; c.lineWidth = 0.014;
      for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(0.12, -0.1 + k * 0.2); c.lineTo(0.88, -0.1 + k * 0.2); c.stroke(); }
      // wood grain
      c.strokeStyle = rgba('#a85a22', 0.35); c.lineWidth = 0.012;
      for (let k = 0; k < 4; k++) { c.beginPath(); const y = -0.03 + k * 0.2; c.moveTo(0.2 + (k * 0.13) % 0.4, y); c.quadraticCurveTo(0.35 + (k * 0.13) % 0.4, y - 0.03, 0.5 + (k * 0.13) % 0.4, y); c.stroke(); }
      c.restore();
      // frame border
      const fr = rrPath(0.08, -0.12, 0.84, 0.8, 0.08);
      c.save(); c.clip(fr);
      c.strokeStyle = '#c97a36'; c.lineWidth = 0.1; c.stroke(fr);
      c.strokeStyle = rgba(PLUM, 0.4); c.lineWidth = 0.016; c.strokeRect(0.135, -0.065, 0.73, 0.69);
      c.restore();
      for (const [x, y] of [[0.15, -0.05], [0.85, -0.05], [0.15, 0.6], [0.85, 0.6]] as [number, number][]) { c.fillStyle = '#ffe2a8'; c.fill(circPath(x, y, 0.022)); c.fillStyle = rgba(PLUM, 0.5); c.fill(circPath(x + 0.006, y + 0.006, 0.012)); }
      // front planks
      c.strokeStyle = rgba('#6e3510', 0.5); c.lineWidth = 0.016;
      c.beginPath(); c.moveTo(0.1, 0.8); c.lineTo(0.9, 0.8); c.stroke();
      if (v % 3 === 0) { c.fillStyle = '#ffd84a'; c.fill(starPath(0.5, 0.27, 0.1, 0.045)); c.strokeStyle = rgba('#a85a22', 0.7); c.lineWidth = 0.014; c.stroke(starPath(0.5, 0.27, 0.1, 0.045)); }
      break;
    }
    case 'candy': {
      // one strawberry gift box colour; only the ribbon detail varies a little
      const col = '#ff8fb5';
      const rib = '#fff4ea';
      const { top } = blockBody(c, H, i, 0.1, col, darken(col, 0.24));
      c.save(); c.clip(top);
      c.fillStyle = rib; c.fillRect(0.43, -0.13, 0.14, 0.82); c.fillRect(0.08, 0.2, 0.84, 0.14);
      c.strokeStyle = rgba(PLUM, 0.22); c.lineWidth = 0.014; c.strokeRect(0.43, -0.13, 0.14, 0.82); c.strokeRect(0.08, 0.2, 0.84, 0.14);
      if (v % 2) { c.fillStyle = rgba('#ffffff', 0.3); c.fill(circPath(0.24, 0.0, 0.04)); c.fill(circPath(0.76, 0.48, 0.04)); }
      c.restore();
      c.fillStyle = rib; c.fillRect(0.43, 0.67, 0.14, 0.26);
      c.strokeStyle = rgba(PLUM, 0.3); c.lineWidth = 0.014; c.strokeRect(0.43, 0.67, 0.14, 0.26);
      // bow
      for (const s2 of [-1, 1]) part(c, ellPath(0.5 + s2 * 0.1, 0.22, 0.1, 0.065, s2 * 0.5), rib, OW * 0.8);
      part(c, circPath(0.5, 0.26, 0.045), '#ff6b9a', OW * 0.7);
      break;
    }
    case 'frost': {
      // frosted wooden crate: warm wood under a snow cushion (breakable, reads very differently from the walls)
      const { top } = blockBody(c, H, i, 0.08, '#d0904f', '#94572c');
      c.save(); c.clip(top);
      c.strokeStyle = rgba('#6e3510', 0.55); c.lineWidth = 0.022;
      for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(0.1, -0.12 + k * 0.2); c.lineTo(0.9, -0.12 + k * 0.2); c.stroke(); }
      // diagonal brace
      c.strokeStyle = '#b06a34'; c.lineWidth = 0.09;
      c.beginPath(); c.moveTo(0.16, 0.6); c.lineTo(0.84, -0.06); c.stroke();
      c.strokeStyle = rgba(PLUM, 0.4); c.lineWidth = 0.014;
      c.beginPath(); c.moveTo(0.13, 0.565); c.lineTo(0.8, -0.09); c.moveTo(0.2, 0.635); c.lineTo(0.87, -0.025); c.stroke();
      c.restore();
      const fr = rrPath(0.08, -0.12, 0.84, 0.8, 0.08);
      c.save(); c.clip(fr);
      c.strokeStyle = '#b8743a'; c.lineWidth = 0.1; c.stroke(fr);
      c.strokeStyle = rgba(PLUM, 0.4); c.lineWidth = 0.016; c.strokeRect(0.135, -0.065, 0.73, 0.69);
      c.restore();
      // snow cushion on top
      const sn = new Path2D();
      sn.moveTo(0.06, 0.05);
      sn.quadraticCurveTo(0.04, -0.17, 0.22, -0.16); sn.quadraticCurveTo(0.5, -0.22, 0.78, -0.16); sn.quadraticCurveTo(0.96, -0.17, 0.94, 0.04);
      sn.quadraticCurveTo(0.85, 0.12 + (v % 2) * 0.04, 0.72, 0.05); sn.quadraticCurveTo(0.6, 0.15, 0.45, 0.07 + (v % 3) * 0.02); sn.quadraticCurveTo(0.3, 0.16, 0.2, 0.06); sn.quadraticCurveTo(0.12, 0.12, 0.06, 0.05);
      sn.closePath();
      part(c, sn, vGrad(c, -0.2, 0.15, [[0, '#ffffff'], [1, '#d9ecff']]), OW * 0.8);
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.fill(ellPath(0.3, -0.1, 0.12, 0.03, -0.1));
      // frost rime along the front lip + nails
      for (const [x, y] of [[0.15, 0.6], [0.85, 0.6]] as [number, number][]) { c.fillStyle = '#e8eef7'; c.fill(circPath(x, y, 0.022)); c.fillStyle = rgba(PLUM, 0.5); c.fill(circPath(x + 0.006, y + 0.006, 0.012)); }
      c.strokeStyle = rgba('#6e3510', 0.5); c.lineWidth = 0.016;
      c.beginPath(); c.moveTo(0.1, 0.8); c.lineTo(0.9, 0.8); c.stroke();
      c.fillStyle = rgba('#eaf6ff', 0.85);
      c.fill(blobPath([[0.09, 0.69], [0.3, 0.7], [0.5, 0.69], [0.7, 0.7], [0.91, 0.69], [0.88, 0.74], [0.72, 0.73], [0.6, 0.77], [0.48, 0.73], [0.32, 0.75], [0.12, 0.73]]));
      break;
    }
    case 'temple': {
      const { top } = blockBody(c, H, i, 0.08, '#ec9f63', '#b35d38');
      c.save(); c.clip(top);
      c.strokeStyle = rgba('#7a3420', 0.6); c.lineWidth = 0.02;
      c.beginPath(); c.moveTo(0.5, -0.12); c.lineTo(0.5, 0.68); c.moveTo(0.08, 0.28); c.lineTo(0.92, 0.28); c.stroke();
      c.strokeStyle = 'rgba(255,225,190,0.5)'; c.lineWidth = 0.012;
      c.beginPath(); c.moveTo(0.515, -0.12); c.lineTo(0.515, 0.68); c.moveTo(0.08, 0.295); c.lineTo(0.92, 0.295); c.stroke();
      // carved spiral
      c.strokeStyle = rgba('#7a3420', 0.55); c.lineWidth = 0.018;
      c.beginPath(); for (let a = 0; a < 9; a += 0.2) { const rr = 0.012 * a; const x = 0.29 + Math.cos(a) * rr, y = 0.08 + Math.sin(a) * rr; if (a === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
      // crack
      c.strokeStyle = rgba(PLUM, 0.45); c.lineWidth = 0.014;
      c.beginPath(); c.moveTo(0.62, 0.38); c.lineTo(0.7, 0.48); c.lineTo(0.66, 0.58); c.lineTo(0.78, 0.66); c.stroke();
      c.restore();
      c.fillStyle = '#7fb24f';
      c.fill(blobPath([[0.08, 0.62], [0.24, 0.6], [0.2, 0.72], [0.13, 0.78], [0.08, 0.72]]));
      c.strokeStyle = rgba('#6e2e18', 0.5); c.lineWidth = 0.014;
      c.beginPath(); c.moveTo(0.3, 0.78); c.lineTo(0.3, 0.9); c.moveTo(0.7, 0.8); c.lineTo(0.7, 0.92); c.stroke();
      break;
    }
  }
}

// ------------------------------------------------------------------ bush
export function bushSprite(theme: Theme, px: number, v: number): HTMLCanvasElement {
  return tileSprite(`bush|${theme.id}|${v}`, px, c => drawBush(c, theme, v));
}
function drawBush(c: Ctx, t: Theme, v: number): void {
  const rnd = mulberry(v * 31 + 7);
  softShadow(c, 0.55, 0.88, 0.5, 0.16, 0.25, t.shadow);
  switch (t.id) {
    case 'meadow':
    case 'temple': {
      const base = t.id === 'meadow' ? '#3fae4f' : '#2f8f55';
      const clumps: [number, number, number][] = [[0.2, 0.62, 0.22], [0.8, 0.62, 0.22], [0.5, 0.7, 0.26], [0.32, 0.32, 0.25], [0.68, 0.3, 0.25], [0.5, 0.1, 0.24]];
      if (t.id === 'temple') {
        // leafy jungle shrub: broad drooping leaves behind a rounded canopy, with a hibiscus
        for (const [a, l, w] of [[-2.95, 0.5, 0.2], [-2.55, 0.55, 0.22], [-0.59, 0.55, 0.22], [-0.19, 0.5, 0.2]] as [number, number, number][]) bigLeaf(c, 0.5, 0.72, a, l, w, '#2f8a4c');
        const cl: [number, number, number][] = [[0.24, 0.6, 0.2], [0.76, 0.6, 0.2], [0.5, 0.66, 0.24], [0.34, 0.34, 0.23], [0.66, 0.32, 0.23], [0.5, 0.13, 0.21]];
        const al = new Path2D();
        for (const [x, y, r] of cl) { al.moveTo(x + r, y); al.arc(x, y, r, 0, Math.PI * 2); }
        c.lineWidth = OW * 2; c.strokeStyle = PLUM; c.stroke(al);
        for (const [x, y, r] of cl) { c.fillStyle = ballGrad(c, x, y, r, base, 0.25, 0.35); c.fill(circPath(x, y, r)); }
        // pointed leaf tips on the canopy edge (jungle, not meadow puffs)
        c.strokeStyle = rgba('#145a33', 0.55); c.lineWidth = 0.018; c.lineCap = 'round';
        for (const [x, y, r] of cl) { c.beginPath(); c.moveTo(x - r * 0.5, y + r * 0.1); c.quadraticCurveTo(x, y - r * 0.15, x + r * 0.5, y + r * 0.2); c.moveTo(x, y - r * 0.05); c.lineTo(x + r * 0.05, y + r * 0.45); c.stroke(); }
        c.fillStyle = 'rgba(255,255,255,0.22)';
        for (const [x, y, r] of cl) c.fill(ellPath(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.15, -0.5));
        bigLeaf(c, 0.5, 0.5, -1.2, 0.36, 0.13, '#5cc070');
        bigLeaf(c, 0.5, 0.52, -1.95, 0.34, 0.12, '#4cb865');
        flower(c, 0.28, 0.32, 0.075, '#ff7a6b'); flower(c, 0.74, 0.5, 0.055, '#ffd84a');
        return;
      }
      const all = new Path2D();
      for (const [x, y, r] of clumps) all.arc(x, y, r, 0, Math.PI * 2);
      c.lineWidth = OW * 2; c.strokeStyle = PLUM; c.stroke(all);
      for (const [x, y, r] of clumps) { c.fillStyle = ballGrad(c, x, y, r, base, 0.3, 0.3); c.fill(circPath(x, y, r)); }
      // leaf ticks
      c.strokeStyle = rgba('#1e6e33', 0.5); c.lineWidth = 0.018; c.lineCap = 'round';
      for (const [x, y, r] of clumps) { c.beginPath(); c.arc(x + 0.02, y + 0.03, r * 0.55, 0.2, 1.3); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.3)';
      for (const [x, y, r] of clumps) c.fill(ellPath(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.17, -0.5));
      const fc = ['#ffffff', '#ff8fb8', '#ffd84a'];
      for (let k = 0; k < 4; k++) flower(c, 0.18 + rnd() * 0.64, 0.05 + rnd() * 0.6, 0.045, fc[(k + v) % 3]);
      break;
    }
    case 'candy': {
      const base = '#c9b8ff'; void v;
      const clumps: [number, number, number][] = [[0.22, 0.6, 0.2], [0.78, 0.6, 0.2], [0.5, 0.68, 0.24], [0.3, 0.33, 0.23], [0.7, 0.32, 0.23], [0.5, 0.12, 0.22]];
      const all = new Path2D();
      for (const [x, y, r] of clumps) all.arc(x, y, r, 0, Math.PI * 2);
      c.lineWidth = OW * 2; c.strokeStyle = PLUM; c.stroke(all);
      for (const [x, y, r] of clumps) { c.fillStyle = ballGrad(c, x, y, r, base, 0.45, 0.2); c.fill(circPath(x, y, r)); }
      c.fillStyle = 'rgba(255,255,255,0.55)';
      for (const [x, y, r] of clumps) c.fill(ellPath(x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.2, -0.5));
      // candy stick
      c.strokeStyle = PLUM; c.lineWidth = 0.08; c.beginPath(); c.moveTo(0.5, 0.8); c.lineTo(0.5, 0.98); c.stroke();
      c.strokeStyle = '#fff6ea'; c.lineWidth = 0.045; c.stroke();
      break;
    }
    case 'frost': {
      // snowy pine shrub
      const tiers: [number, number][] = [[0.75, 0.48], [0.45, 0.4], [0.17, 0.3]];
      for (const [y, w] of tiers) {
        const p = new Path2D();
        p.moveTo(0.5 - w, y + 0.12); p.quadraticCurveTo(0.5, y + 0.2, 0.5 + w, y + 0.12); p.lineTo(0.5 + w * 0.15, y - 0.28); p.quadraticCurveTo(0.5, y - 0.33, 0.5 - w * 0.15, y - 0.28); p.closePath();
        part(c, p, linGrad(c, 0.5 - w, y - 0.3, 0.5 + w, y + 0.15, '#2f9c8a', 0.2, 0.3), OW);
        const s = new Path2D();
        s.moveTo(0.5 - w * 0.55, y - 0.08); s.quadraticCurveTo(0.5, y - 0.15, 0.5 + w * 0.5, y - 0.1); s.quadraticCurveTo(0.5 + w * 0.6, y + 0.02, 0.5 + w * 0.3, y - 0.02); s.quadraticCurveTo(0.5, y + 0.02, 0.5 - w * 0.3, y); s.quadraticCurveTo(0.5 - w * 0.7, y, 0.5 - w * 0.55, y - 0.08);
        c.fillStyle = '#ffffff'; c.fill(s);
      }
      c.fillStyle = '#ffffff'; c.fill(circPath(0.5, -0.13, 0.06)); c.strokeStyle = PLUM; c.lineWidth = 0.02; c.stroke(circPath(0.5, -0.13, 0.06));
      sparklePt(c, 0.3, 0.2, 0.035); sparklePt(c, 0.72, 0.55, 0.03);
      break;
    }
  }
}
function bigLeaf(c: Ctx, x: number, y: number, a: number, len: number, w: number, col: string): void {
  c.save(); c.translate(x, y); c.rotate(a);
  const p = new Path2D(); p.moveTo(0, 0); p.quadraticCurveTo(len * 0.4, -w, len, 0); p.quadraticCurveTo(len * 0.4, w, 0, 0); p.closePath();
  part(c, p, linGrad(c, 0, -w, len, w, col, 0.25, 0.25), OW);
  c.strokeStyle = rgba('#1e5a32', 0.6); c.lineWidth = 0.016; c.beginPath(); c.moveTo(0.02, 0); c.lineTo(len * 0.9, 0); c.stroke();
  c.strokeStyle = rgba('#1e5a32', 0.3); c.lineWidth = 0.01;
  for (let k = 1; k < 5; k++) { const xx = (len * k) / 5.5; c.beginPath(); c.moveTo(xx, 0); c.lineTo(xx + 0.06, -w * 0.6); c.moveTo(xx, 0); c.lineTo(xx + 0.06, w * 0.6); c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ sudden death block
const BLOCK_PAL: Record<ThemeId, { top: string; side: string; plate: string; stripe: string; bolt: string }> = {
  meadow: { top: '#8a6a4b', side: '#56402b', plate: '#a8865f', stripe: '#ffc93c', bolt: '#e6d3b3' },
  candy: { top: '#9e4a6c', side: '#652945', plate: '#bb6188', stripe: '#ffd35a', bolt: '#ffd9e8' },
  frost: { top: '#4f7c9c', side: '#2b4a66', plate: '#6a98b8', stripe: '#ffd04a', bolt: '#d9efff' },
  temple: { top: '#7a6a43', side: '#4a3e25', plate: '#998559', stripe: '#ffc93c', bolt: '#ecdcae' },
};
/** Sudden-death block: theme-tinted metal-capped slab with hazard chevrons so it still reads as danger. */
export function blockSprite(px: number, theme: Theme = THEMES.meadow): HTMLCanvasElement {
  const P = BLOCK_PAL[theme.id] ?? BLOCK_PAL.meadow;
  return tileSprite('block|' + theme.id, px, c => {
    const { top } = blockBody(c, WALL_H, 0.02, 0.1, P.top, P.side);
    c.save(); c.clip(top);
    c.fillStyle = darken(P.side, 0.2); c.fillRect(0, -0.3, 1, 1);
    // hazard chevrons
    c.fillStyle = P.stripe;
    for (let k = -2; k < 6; k++) { const p = new Path2D(); const x = k * 0.24; p.moveTo(x, -0.3); p.lineTo(x + 0.12, -0.3); p.lineTo(x + 0.42, 0.72); p.lineTo(x + 0.3, 0.72); p.closePath(); c.fill(p); }
    c.fillStyle = P.top; c.fill(rrPath(0.17, -0.12, 0.66, 0.66, 0.1));
    c.fillStyle = linGrad(c, 0.17, -0.12, 0.83, 0.54, P.plate, 0.18, 0.2); c.fill(rrPath(0.17, -0.12, 0.66, 0.66, 0.1));
    c.strokeStyle = rgba(PLUM, 0.55); c.lineWidth = 0.022; c.stroke(rrPath(0.17, -0.12, 0.66, 0.66, 0.1));
    // warning mark on the plate
    const tri = new Path2D(); tri.moveTo(0.5, 0.0); tri.lineTo(0.68, 0.36); tri.lineTo(0.32, 0.36); tri.closePath();
    c.lineJoin = 'round'; c.lineWidth = 0.03; c.strokeStyle = rgba(PLUM, 0.7); c.stroke(tri);
    c.fillStyle = P.stripe; c.fill(tri);
    c.fillStyle = PLUM; c.fillRect(0.485, 0.1, 0.03, 0.14); c.fill(circPath(0.5, 0.29, 0.02));
    c.restore();
    for (const [x, y] of [[0.26, -0.03], [0.74, -0.03], [0.26, 0.45], [0.74, 0.45]] as [number, number][]) part(c, circPath(x, y, 0.035), P.bolt, 0.012);
    // striped front band
    c.save(); c.beginPath(); c.rect(0.05, 0.78, 0.9, 0.08); c.clip();
    c.fillStyle = darken(P.side, 0.3); c.fillRect(0.05, 0.78, 0.9, 0.08);
    c.fillStyle = P.stripe;
    for (let k = 0; k < 9; k++) { const x = 0.02 + k * 0.12; c.beginPath(); c.moveTo(x, 0.86); c.lineTo(x + 0.06, 0.86); c.lineTo(x + 0.1, 0.78); c.lineTo(x + 0.04, 0.78); c.closePath(); c.fill(); }
    c.restore();
  });
}

// ------------------------------------------------------------------ small decor helpers
export function flower(c: Ctx, x: number, y: number, r: number, col: string): void {
  const p = new Path2D();
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 - Math.PI / 2; p.moveTo(x + Math.cos(a) * r * 0.55 + r * 0.42, y + Math.sin(a) * r * 0.55); p.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42, 0, Math.PI * 2); }
  c.lineWidth = r * 0.35; c.strokeStyle = rgba(PLUM, 0.8); c.stroke(p);
  c.fillStyle = col; c.fill(p);
  c.fillStyle = col === '#ffd84a' ? '#ff8a3d' : '#ffcf3a'; c.fill(circPath(x, y, r * 0.3));
}
function pebble(c: Ctx, x: number, y: number): void { part(c, ellPath(x, y, 0.06, 0.04), '#b9b4cf', 0.012); }
function sprinkles(c: Ctx, x: number, y: number, w: number, h: number, seed: number, n: number): void {
  const r = mulberry(seed * 13 + 1);
  const cols = ['#ff5d8f', '#ffd23f', '#5fd2ff', '#8be36b', '#b28dff', '#ffffff'];
  c.lineCap = 'round'; c.lineWidth = 0.022;
  for (let i = 0; i < n; i++) {
    const px = x + r() * w, py = y + r() * h, a = r() * Math.PI;
    c.strokeStyle = cols[Math.floor(r() * cols.length)];
    c.beginPath(); c.moveTo(px - Math.cos(a) * 0.025, py - Math.sin(a) * 0.025); c.lineTo(px + Math.cos(a) * 0.025, py + Math.sin(a) * 0.025); c.stroke();
  }
}
function sparklePt(c: Ctx, x: number, y: number, r: number): void {
  const p = new Path2D();
  p.moveTo(x, y - r); p.quadraticCurveTo(x, y, x + r, y); p.quadraticCurveTo(x, y, x, y + r); p.quadraticCurveTo(x, y, x - r, y); p.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = '#ffffff'; c.fill(p);
}

// ------------------------------------------------------------------ floor
function floorTile(c: Ctx, t: Theme, i: number, j: number): void {
  const h = hash2(i, j, 11), h2 = hash2(i, j, 23), h3 = hash2(i, j, 37);
  const odd = (i + j) % 2 === 1;
  const base = odd ? t.floorB : t.floorA;
  c.fillStyle = mix(base, h > 0.5 ? '#ffffff' : t.floorDetail, Math.abs(h - 0.5) * 0.12);
  c.fillRect(i, j, 1, 1);
  switch (t.id) {
    case 'meadow': {
      // mown stripes + blades + occasional clover/flower
      c.fillStyle = rgba('#ffffff', 0.07); c.fillRect(i, j, 1, 0.5);
      c.strokeStyle = rgba(t.floorDetail, 0.8); c.lineWidth = 0.022; c.lineCap = 'round';
      const r = mulberry(i * 99 + j * 7 + 1);
      for (let k = 0; k < 5; k++) {
        const x = i + 0.1 + r() * 0.8, y = j + 0.15 + r() * 0.75;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.03, y - 0.07); c.moveTo(x + 0.02, y); c.lineTo(x + 0.05, y - 0.06); c.stroke();
      }
      if (h2 > 0.86) flower(c, i + 0.25 + h3 * 0.5, j + 0.3 + h * 0.4, 0.045, h3 > 0.5 ? '#ffffff' : '#ffd84a');
      else if (h2 > 0.74) { c.fillStyle = rgba('#5ea83d', 0.6); for (let k = 0; k < 3; k++) c.fill(circPath(i + 0.5 + Math.cos(k * 2.1) * 0.04, j + 0.5 + Math.sin(k * 2.1) * 0.04, 0.035)); }
      break;
    }
    case 'candy': {
      // biscuit tiles with grout and sprinkles
      // quiet biscuit tiles: soft grout, faint docking holes, no confetti so power-ups stay the brightest thing
      c.strokeStyle = rgba('#efc9c6', 0.8); c.lineWidth = 0.025;
      c.strokeRect(i + 0.015, j + 0.015, 0.97, 0.97);
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.fill(rrPath(i + 0.06, j + 0.06, 0.88, 0.08, 0.04));
      if (odd) { c.fillStyle = rgba('#efc9c6', 0.45); for (const [a, b] of [[0.3, 0.3], [0.7, 0.7]]) c.fill(circPath(i + a, j + b, 0.022)); }
      break;
    }
    case 'frost': {
      c.strokeStyle = rgba('#b9dcf5', 0.8); c.lineWidth = 0.02;
      c.strokeRect(i + 0.01, j + 0.01, 0.98, 0.98);
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill(ellPath(i + 0.3 + h * 0.3, j + 0.3 + h2 * 0.3, 0.18, 0.07, -0.3));
      if (h3 > 0.75) { c.strokeStyle = rgba('#9cc4ea', 0.7); c.lineWidth = 0.014; c.beginPath(); c.moveTo(i + 0.2, j + 0.7); c.lineTo(i + 0.35, j + 0.6); c.lineTo(i + 0.42, j + 0.72); c.lineTo(i + 0.55, j + 0.64); c.stroke(); }
      if (h2 > 0.8) sparklePt(c, i + 0.7, j + 0.3, 0.035);
      c.fillStyle = rgba('#ffffff', 0.7);
      for (let k = 0; k < 3; k++) c.fill(circPath(i + hash2(i, j, k) * 0.9 + 0.05, j + hash2(j, i, k + 4) * 0.9 + 0.05, 0.012));
      break;
    }
    case 'temple': {
      c.strokeStyle = rgba('#9c855a', 0.9); c.lineWidth = 0.035;
      c.strokeRect(i + 0.018, j + 0.018, 0.964, 0.964);
      c.strokeStyle = 'rgba(255,245,215,0.4)'; c.lineWidth = 0.018;
      c.beginPath(); c.moveTo(i + 0.05, j + 0.95); c.lineTo(i + 0.05, j + 0.05); c.lineTo(i + 0.95, j + 0.05); c.stroke();
      if (h3 > 0.7) { c.strokeStyle = rgba('#7a6440', 0.6); c.lineWidth = 0.014; c.beginPath(); c.moveTo(i + 0.15 + h * 0.3, j + 0.2); c.lineTo(i + 0.3 + h * 0.3, j + 0.35); c.lineTo(i + 0.28 + h * 0.3, j + 0.5); c.stroke(); }
      if (h2 > 0.7) { c.fillStyle = rgba('#7fb24f', 0.75); c.fill(blobPath([[i + 0.02, j + 0.85], [i + 0.18, j + 0.9], [i + 0.25, j + 0.98], [i + 0.05, j + 0.98]])); }
      if (h > 0.9) { c.fillStyle = rgba('#e7b53a', 0.5); c.fill(circPath(i + 0.5, j + 0.5, 0.06)); }
      break;
    }
  }
}

/** Board floor with baked wall shadows/AO. grid: Tile values (1 = wall). */
export function drawFloor(c: Ctx, t: Theme, w: number, h: number, grid: number[]): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) floorTile(c, t, i, j);
  // inner board AO along the frame
  const g1 = c.createLinearGradient(0, 0, 0, 0.5);
  g1.addColorStop(0, rgba(t.shadow, 0.35)); g1.addColorStop(1, rgba(t.shadow, 0));
  c.fillStyle = g1; c.fillRect(0, 0, w, 0.5);
  const g2 = c.createLinearGradient(0, 0, 0.35, 0);
  g2.addColorStop(0, rgba(t.shadow, 0.25)); g2.addColorStop(1, rgba(t.shadow, 0));
  c.fillStyle = g2; c.fillRect(0, 0, 0.35, h);
  const g3 = c.createLinearGradient(w, 0, w - 0.25, 0);
  g3.addColorStop(0, rgba(t.shadow, 0.2)); g3.addColorStop(1, rgba(t.shadow, 0));
  c.fillStyle = g3; c.fillRect(w - 0.25, 0, 0.25, h);
  // wall drop shadows (light from top-left → shadow to the right/bottom)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (grid[j * w + i] !== 1) continue;
    castShadow(c, t, i, j, 0.3);
  }
}
export function castShadow(c: Ctx, t: Theme, i: number, j: number, a: number): void {
  c.save();
  c.fillStyle = rgba(t.shadow, a * 0.55);
  c.fill(rrPath(i + 0.08, j + 0.12, 1.08, 0.98, 0.2));
  c.fillStyle = rgba(t.shadow, a * 0.5);
  c.fill(rrPath(i + 0.04, j + 0.08, 1.04, 0.96, 0.16));
  c.restore();
}

// ------------------------------------------------------------------ frame & backdrop
/** Draws the backdrop over the whole canvas and the themed frame around the board.
 *  Coordinates: unit tiles, board occupies [0,w]×[0,h]; the caller sets the transform. */
export function drawBackdrop(c: Ctx, t: Theme, x0: number, y0: number, x1: number, y1: number, w: number, h: number, seed = 1): void {
  // sky/sea gradient
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, t.bg0); g.addColorStop(1, t.bg1);
  c.fillStyle = g; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const r = mulberry(seed * 101 + t.id.length * 7);
  const W = x1 - x0, H = y1 - y0;
  switch (t.id) {
    case 'meadow': {
      // sea ripples and foam dots, little islands
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.06; c.lineCap = 'round';
      for (let k = 0; k < 70; k++) {
        const x = x0 + r() * W, y = y0 + r() * H, l = 0.3 + r() * 0.5;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 0.12, x + l, y); c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,0.25)';
      for (let k = 0; k < 40; k++) c.fill(circPath(x0 + r() * W, y0 + r() * H, 0.04 + r() * 0.05));
      break;
    }
    case 'candy': {
      // polka dots and sprinkles on strawberry milk
      for (let k = 0; k < 60; k++) {
        const x = x0 + r() * W, y = y0 + r() * H;
        c.fillStyle = rgba('#ffffff', 0.18 + r() * 0.15); c.fill(circPath(x, y, 0.15 + r() * 0.25));
      }
      sprinkles(c, x0, y0, W, H, seed + 9, 220);
      break;
    }
    case 'frost': {
      for (let k = 0; k < 120; k++) { c.fillStyle = rgba('#ffffff', 0.3 + r() * 0.5); c.fill(circPath(x0 + r() * W, y0 + r() * H, 0.025 + r() * 0.05)); }
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 0.04; c.lineCap = 'round';
      for (let k = 0; k < 14; k++) {
        const x = x0 + r() * W, y = y0 + r() * H, s = 0.15 + r() * 0.15;
        for (let a = 0; a < 3; a++) { const an = (a * Math.PI) / 3; c.beginPath(); c.moveTo(x - Math.cos(an) * s, y - Math.sin(an) * s); c.lineTo(x + Math.cos(an) * s, y + Math.sin(an) * s); c.stroke(); }
      }
      break;
    }
    case 'temple': {
      for (let k = 0; k < 40; k++) {
        const x = x0 + r() * W, y = y0 + r() * H, a = r() * Math.PI * 2;
        c.globalAlpha = 0.25 + r() * 0.25;
        bigLeaf(c, x, y, a, 0.8 + r() * 0.8, 0.25 + r() * 0.15, r() > 0.5 ? '#2f7a45' : '#3a8f50');
        c.globalAlpha = 1;
      }
      break;
    }
  }
  // vignette
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const vg = c.createRadialGradient(cx, cy, Math.min(W, H) * 0.35, cx, cy, Math.max(W, H) * 0.75);
  vg.addColorStop(0, rgba(PLUM, 0)); vg.addColorStop(1, rgba(PLUM, 0.35));
  c.fillStyle = vg; c.fillRect(x0, y0, W, H);
  drawFrame(c, t, w, h);
}

export const FRAME = 0.5;     // frame thickness in tiles
export const CLIFF = 0.55;    // visible platform side below the frame

function drawFrame(c: Ctx, t: Theme, w: number, h: number): void {
  const f = FRAME;
  // island/platform shadow on the backdrop
  softShadow(c, w / 2 + 0.4, h + f + CLIFF + 0.1, w * 0.62, 0.9, 0.45, PLUM);
  // platform side (cliff) below the frame
  const cl = rrPath(-f, h - 0.5, w + f * 2, f + 0.5 + CLIFF, [0, 0, 0.6, 0.6]);
  part(c, cl, t.cliff, 0.045);
  c.save(); c.clip(cl);
  c.fillStyle = vGrad(c, h + f, h + f + CLIFF, [[0, t.cliff], [1, t.cliffDark]]);
  c.fillRect(-f - 1, h + f - 0.1, w + f * 2 + 2, CLIFF + 0.3);
  cliffDetail(c, t, w, h + f);
  c.restore();
  // frame ring
  const outer = rrPath(-f, -f, w + f * 2, h + f * 2, 0.45);
  const inner = rrPath(-0.02, -0.02, w + 0.04, h + 0.04, 0.12);
  const ring = new Path2D(); ring.addPath(outer); ring.addPath(inner);
  c.save();
  c.lineWidth = 0.09; c.strokeStyle = PLUM; c.stroke(outer);
  c.fillStyle = linGrad(c, -f, -f, w + f, h + f, t.rim, 0.25, 0.2);
  c.fill(ring, 'evenodd');
  c.clip(ring, 'evenodd');
  frameDetail(c, t, w, h);
  c.restore();
  c.lineWidth = 0.05; c.strokeStyle = PLUM; c.stroke(inner);
  // rim light on the outer top edge
  c.save(); c.clip(outer);
  c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 0.06;
  c.beginPath(); c.moveTo(-f + 0.1, h * 0.6); c.lineTo(-f + 0.06, -f + 0.45); c.quadraticCurveTo(-f + 0.06, -f + 0.06, -f + 0.45, -f + 0.06); c.lineTo(w * 0.7, -f + 0.06); c.stroke();
  c.restore();
  frameCorners(c, t, w, h);
}

function cliffDetail(c: Ctx, t: Theme, w: number, y: number): void {
  const f = FRAME;
  switch (t.id) {
    case 'meadow': {
      c.fillStyle = rgba('#5b3a1f', 0.35);
      for (let k = 0; k < 26; k++) c.fill(ellPath(-f + 0.4 + k * ((w + f * 2) / 26), y + 0.25 + (k % 3) * 0.08, 0.12, 0.05));
      c.strokeStyle = rgba('#5b3a1f', 0.5); c.lineWidth = 0.03;
      for (let k = 0; k < 8; k++) { const x = -f + 1 + k * 2.1; c.beginPath(); c.moveTo(x, y + 0.02); c.quadraticCurveTo(x + 0.1, y + 0.2, x - 0.05, y + 0.35); c.stroke(); }
      break;
    }
    case 'candy': {
      // cake layers: cream stripe + jam
      c.fillStyle = '#fff4e6'; c.fillRect(-f - 1, y + 0.16, w + 4, 0.09);
      c.fillStyle = '#ff5d8f'; c.fillRect(-f - 1, y + 0.25, w + 4, 0.05);
      c.fillStyle = 'rgba(255,255,255,0.6)';
      for (let k = 0; k < 30; k++) c.fill(circPath(-f + 0.3 + k * 0.55, y + 0.2, 0.025));
      break;
    }
    case 'frost': {
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 0.03;
      for (let k = 0; k < 14; k++) { const x = -f + 0.5 + k * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.2, y + 0.3); c.lineTo(x + 0.1, y + 0.5); c.stroke(); }
      break;
    }
    case 'temple': {
      c.strokeStyle = rgba(PLUM, 0.35); c.lineWidth = 0.03;
      c.beginPath(); c.moveTo(-f - 1, y + 0.27); c.lineTo(w + f + 1, y + 0.27); c.stroke();
      for (let k = 0; k < 18; k++) { const x = -f + 0.2 + k * 0.95 + ((k % 2) * 0.45); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 0.27); c.moveTo(x + 0.45, y + 0.27); c.lineTo(x + 0.45, y + 0.6); c.stroke(); }
      break;
    }
  }
}

function frameDetail(c: Ctx, t: Theme, w: number, h: number): void {
  const f = FRAME;
  switch (t.id) {
    case 'meadow': {
      // wooden planks with grain
      c.strokeStyle = rgba('#7a4a22', 0.45); c.lineWidth = 0.025;
      for (let k = 1; k < 3; k++) {
        const o = -f + (k * f) / 3;
        c.beginPath(); c.moveTo(o, o); c.lineTo(w - o, o); c.lineTo(w - o, h - o); c.lineTo(o, h - o); c.closePath(); c.stroke();
      }
      c.fillStyle = rgba('#7a4a22', 0.4);
      for (let k = 0; k < 40; k++) { const x = (k * 0.97) % (w + 1) - 0.3; c.fill(ellPath(x, -f * 0.5, 0.08, 0.02)); c.fill(ellPath(x + 0.4, h + f * 0.5, 0.08, 0.02)); }
      // grassy tufts on the outer edge
      c.fillStyle = '#7cc04f';
      for (let k = 0; k < Math.floor(w * 1.6); k++) { const x = -f + 0.3 + k * 0.62; c.fill(blobPath([[x, -f + 0.02], [x + 0.1, -f + 0.12], [x + 0.22, -f + 0.02], [x + 0.11, -f - 0.02]])); }
      break;
    }
    case 'candy': {
      // candy cane stripes
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.17;
      for (let k = -h - 4; k < w + h + 4; k += 0.55) { c.beginPath(); c.moveTo(k, -f - 1); c.lineTo(k + h + 3, h + f + 2); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-f, -f, w + f * 2, f * 0.35);
      break;
    }
    case 'frost': {
      // snowbank bumps + blue shading
      c.fillStyle = rgba('#a9c9ec', 0.6);
      c.fillRect(-f, h, w + f * 2, f);
      c.fillStyle = '#ffffff';
      for (let k = 0; k < w + 2; k++) { c.fill(circPath(-f + k + 0.3, -f + 0.15, 0.28)); c.fill(circPath(-f + k + 0.8, h + f * 0.4, 0.26)); }
      c.fillStyle = rgba('#cfe5f8', 0.9);
      for (let k = 0; k < w + 2; k++) c.fill(ellPath(-f + k + 0.8, h + f * 0.75, 0.3, 0.08));
      break;
    }
    case 'temple': {
      c.fillStyle = linGrad(c, 0, -f, 0, -f + 0.12, '#e7b53a', 0.35, 0.2);
      c.fillRect(-f, -f * 0.55, w + f * 2, 0.08); c.fillRect(-f, h + f * 0.45, w + f * 2, 0.08);
      c.strokeStyle = rgba(PLUM, 0.35); c.lineWidth = 0.025;
      for (let k = 0; k < w + 1; k += 1.5) { c.strokeRect(k - 0.2, -f + 0.08, 1.2, 0.1); }
      c.fillStyle = rgba('#6fa64a', 0.85);
      for (let k = 0; k < 9; k++) { const x = (k * 1.73) % w; c.fill(blobPath([[x, -f], [x + 0.5, -f], [x + 0.42, -f + 0.2], [x + 0.25, -f + 0.12], [x + 0.1, -f + 0.25]])); }
      break;
    }
  }
}

function frameCorners(c: Ctx, t: Theme, w: number, h: number): void {
  const f = FRAME;
  const pts: [number, number][] = [[-f * 0.5, -f * 0.5], [w + f * 0.5, -f * 0.5], [-f * 0.5, h + f * 0.5], [w + f * 0.5, h + f * 0.5]];
  for (const [x, y] of pts) {
    switch (t.id) {
      case 'meadow': {
        part(c, circPath(x, y, 0.42), ballGrad(c, x, y, 0.42, '#b0763f', 0.25, 0.25), 0.045);
        c.strokeStyle = rgba('#6e4526', 0.6); c.lineWidth = 0.025;
        c.beginPath(); c.arc(x, y, 0.26, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(x, y, 0.13, 0, Math.PI * 2); c.stroke();
        flower(c, x + 0.2, y - 0.25, 0.12, '#ffffff'); flower(c, x - 0.1, y - 0.32, 0.09, '#ff8fb8');
        break;
      }
      case 'candy': {
        part(c, ellPath(x, y + 0.04, 0.42, 0.36), ballGrad(c, x, y, 0.4, ['#7fe3ff', '#ffd23f', '#b28dff', '#8be36b'][Math.abs(Math.round(x + y)) % 4], 0.4, 0.2), 0.045);
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill(ellPath(x - 0.14, y - 0.1, 0.13, 0.07, -0.5));
        sprinkles(c, x - 0.25, y - 0.2, 0.5, 0.4, Math.round(x * 3 + y), 6);
        break;
      }
      case 'frost': {
        part(c, ellPath(x, y, 0.4, 0.36), ballGrad(c, x, y, 0.4, '#ffffff', 0.2, 0.15), 0.045);
        const ic = starPath(x, y - 0.05, 0.22, 0.09, 6, 0);
        part(c, ic, ballGrad(c, x, y, 0.22, '#9fe6ff', 0.4, 0.2), 0.03);
        break;
      }
      case 'temple': {
        part(c, rrPath(x - 0.4, y - 0.4, 0.8, 0.8, 0.14), linGrad(c, x - 0.4, y - 0.4, x + 0.4, y + 0.4, '#9a9c92', 0.25, 0.25), 0.045);
        part(c, ellPath(x, y, 0.17, 0.17), ballGrad(c, x, y, 0.17, '#35c08f', 0.45, 0.2), 0.03);
        c.strokeStyle = '#e7b53a'; c.lineWidth = 0.05; c.strokeRect(x - 0.3, y - 0.3, 0.6, 0.6);
        break;
      }
    }
  }
}

export { rrect };
