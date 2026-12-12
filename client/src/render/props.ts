// Bombs (jelly water-balloons) and power-up icons.
import { ItemType } from '../../../shared/types';
import { PLUM, type Ctx, ballGrad, circPath, ctx2d, darken, ellPath, lighten, linGrad, mix, mkCanvas, part, rgba, starPath, blobPath, rrPath, gloss } from './util';

const OW = 0.032;

// ------------------------------------------------------------------ bombs
/** Bomb body in unit space: ground contact at (0, 0), body centre about (0, -0.34). */
export function drawBombBody(c: Ctx, skin: string): void {
  const cx = 0, cy = -0.36, r = 0.345;
  switch (skin) {
    case 'b_melon': {
      const p = ellPath(cx, cy, r * 1.04, r * 0.97);
      part(c, p, ballGrad(c, cx, cy, r, '#5fcf4e', 0.35, 0.3), OW);
      c.save(); c.clip(p);
      c.strokeStyle = '#2b8a3a'; c.lineWidth = 0.055; c.lineJoin = 'round';
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        for (let s = 0; s <= 10; s++) {
          const yy = cy - r + (s / 10) * r * 2;
          const xx = cx + k * 0.13 * Math.cos(((yy - cy) / r) * 1.2) + (s % 2 ? 0.025 : -0.025);
          if (s === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
        }
        c.stroke();
      }
      c.restore();
      jellyGloss(c, cx, cy, r);
      knot(c, cx, cy - r + 0.01, '#3c9a3a');
      // leaf
      c.save(); c.translate(cx + 0.07, cy - r - 0.02); c.rotate(-0.5);
      const lf = new Path2D(); lf.moveTo(0, 0); lf.quadraticCurveTo(0.06, -0.06, 0.13, 0); lf.quadraticCurveTo(0.06, 0.05, 0, 0);
      part(c, lf, '#7ad85a', OW * 0.7); c.restore();
      break;
    }
    case 'b_star': {
      const p = roundedStar(cx, cy + 0.01, r * 1.18, r * 0.62, 5);
      const g = c.createRadialGradient(cx - 0.1, cy - 0.12, 0.02, cx, cy, r * 1.2);
      g.addColorStop(0, '#fffbe0'); g.addColorStop(0.45, '#ffd84a'); g.addColorStop(1, '#ff9f2e');
      part(c, p, g, OW);
      c.save(); c.clip(p);
      c.fillStyle = rgba('#ffffff', 0.25); c.fill(roundedStar(cx, cy + 0.01, r * 0.8, r * 0.42, 5));
      c.restore();
      jellyGloss(c, cx, cy, r * 0.85);
      c.fillStyle = '#b06cff'; c.fill(starPath(cx + 0.13, cy + 0.08, 0.05, 0.02, 4, 0));
      c.fillStyle = '#ffffff'; c.fill(starPath(cx - 0.12, cy + 0.12, 0.035, 0.014, 4, 0));
      knot(c, cx, cy - r * 1.1 + 0.02, '#ff9f2e');
      break;
    }
    case 'b_lantern': {
      // glow
      const gl = c.createRadialGradient(cx, cy, 0.05, cx, cy, 0.55);
      gl.addColorStop(0, 'rgba(255,190,80,0.45)'); gl.addColorStop(1, 'rgba(255,190,80,0)');
      c.fillStyle = gl; c.fill(circPath(cx, cy, 0.55));
      // tassel
      c.strokeStyle = PLUM; c.lineWidth = 0.05; c.beginPath(); c.moveTo(cx, cy + r * 0.9); c.lineTo(cx, cy + r + 0.06); c.stroke();
      const ts = new Path2D(); ts.moveTo(cx - 0.04, cy + r + 0.02); ts.lineTo(cx + 0.04, cy + r + 0.02); ts.lineTo(cx + 0.06, cy + r + 0.13); ts.lineTo(cx - 0.06, cy + r + 0.13); ts.closePath();
      part(c, ts, '#ffd23f', OW * 0.6);
      const p = ellPath(cx, cy, r * 1.08, r * 0.92);
      const g = c.createRadialGradient(cx, cy + 0.02, 0.02, cx, cy, r * 1.1);
      g.addColorStop(0, '#ffe08a'); g.addColorStop(0.35, '#ff7a3d'); g.addColorStop(1, '#c81f3c');
      part(c, p, g, OW);
      c.save(); c.clip(p);
      c.strokeStyle = rgba('#8a0f2a', 0.55); c.lineWidth = 0.022;
      for (const k of [-0.6, -0.25, 0.25, 0.6]) { c.beginPath(); c.ellipse(cx, cy, Math.abs(k) * r * 1.08, r * 0.95, 0, 0, Math.PI * 2); c.stroke(); }
      c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
      c.restore();
      for (const yy of [cy - r * 0.86, cy + r * 0.86]) part(c, rrPath(cx - 0.15, yy - 0.04, 0.3, 0.08, 0.03), linGrad(c, cx - 0.15, yy - 0.04, cx + 0.15, yy + 0.04, '#ffcf3a', 0.35, 0.2), OW * 0.8);
      gloss(c, cx - 0.12, cy - 0.12, 0.1, 0.06, 0.5);
      break;
    }
    default: {
      // classic jelly water balloon
      const p = blobPath([[cx, cy - r * 1.02], [cx + r * 0.8, cy - r * 0.72], [cx + r * 1.03, cy + 0.02], [cx + r * 0.72, cy + r * 0.78], [cx, cy + r * 0.98], [cx - r * 0.72, cy + r * 0.78], [cx - r * 1.03, cy + 0.02], [cx - r * 0.8, cy - r * 0.72]]);
      const g = c.createRadialGradient(cx - 0.1, cy - 0.12, 0.02, cx, cy + 0.04, r * 1.15);
      g.addColorStop(0, '#d8fbff'); g.addColorStop(0.35, '#5fd8f5'); g.addColorStop(0.8, '#2a9ae0'); g.addColorStop(1, '#1f63b8');
      part(c, p, g, OW);
      c.save(); c.clip(p);
      // inner water swirl + refraction rim
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.03; c.lineCap = 'round';
      c.beginPath(); c.arc(cx + 0.02, cy + 0.04, r * 0.55, 0.3, 2.2); c.stroke();
      c.fillStyle = 'rgba(160,240,255,0.55)'; c.fill(ellPath(cx + 0.02, cy + r * 0.72, r * 0.55, r * 0.18));
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fill(circPath(cx + 0.1, cy + 0.06, 0.03)); c.fill(circPath(cx + 0.16, cy - 0.04, 0.018)); c.fill(circPath(cx - 0.05, cy + 0.14, 0.015));
      c.restore();
      jellyGloss(c, cx, cy, r);
      knot(c, cx, cy - r + 0.005, '#2a9ae0');
    }
  }
}
function roundedStar(cx: number, cy: number, r1: number, r2: number, n: number): Path2D {
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 === 0 ? r1 : r2; const a = -Math.PI / 2 + (i * Math.PI) / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return blobPath(pts);
}
function jellyGloss(c: Ctx, cx: number, cy: number, r: number): void {
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fill(ellPath(cx - r * 0.42, cy - r * 0.42, r * 0.26, r * 0.15, -0.7));
  c.fill(circPath(cx - r * 0.12, cy - r * 0.62, r * 0.06));
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = r * 0.07; c.lineCap = 'round';
  c.beginPath(); c.arc(cx, cy, r * 0.8, Math.PI * 0.15, Math.PI * 0.45); c.stroke();
}
function knot(c: Ctx, x: number, y: number, col: string): void {
  const p = new Path2D(); p.moveTo(x - 0.06, y + 0.02); p.lineTo(x + 0.06, y + 0.02); p.lineTo(x + 0.035, y - 0.06); p.lineTo(x - 0.035, y - 0.06); p.closePath();
  part(c, p, darken(col, 0.1), OW * 0.8);
}

const bombCache = new Map<string, HTMLCanvasElement>();
export const BOMB_SPR = 1.2, BOMB_OY = 0.9; // sprite size (tiles) and ground origin y
export function bombSprite(skin: string, px: number, white = false): HTMLCanvasElement {
  px = Math.max(6, Math.round(px));
  const k = skin + '|' + px + '|' + white;
  let s = bombCache.get(k);
  if (s) return s;
  s = mkCanvas(BOMB_SPR * px, BOMB_SPR * px);
  const c = ctx2d(s);
  c.translate((BOMB_SPR / 2) * px, BOMB_OY * px);
  c.scale(px, px);
  drawBombBody(c, skin);
  if (white) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#ffffff'; c.fillRect(0, 0, s.width, s.height); }
  bombCache.set(k, s);
  return s;
}
/** Fuse + spark (unit space, ground origin). u = 0 fresh .. 1 about to blow. */
export function drawFuse(c: Ctx, skin: string, u: number, timeMs: number): void {
  const topY = skin === 'b_star' ? -0.36 - 0.345 * 1.1 - 0.04 : -0.36 - 0.345 - 0.05;
  const len = 0.22 * (1 - u * 0.65);
  const x0 = 0, y0 = topY;
  const x1 = x0 + len * 0.75, y1 = y0 - len * 0.75;
  c.lineCap = 'round';
  c.strokeStyle = PLUM; c.lineWidth = 0.06;
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + 0.01, y1 + 0.02, x1, y1); c.stroke();
  c.strokeStyle = '#f2d9b0'; c.lineWidth = 0.03; c.stroke();
  // spark
  const fl = 0.75 + 0.25 * Math.sin(timeMs * 0.05) + 0.15 * Math.sin(timeMs * 0.13);
  const sr = 0.24 * fl * (1 + u * 0.25);
  const gr = c.createRadialGradient(x1, y1, 0, x1, y1, sr);
  gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.25, 'rgba(255,210,80,0.95)'); gr.addColorStop(0.6, 'rgba(255,110,60,0.45)'); gr.addColorStop(1, 'rgba(255,80,60,0)');
  c.fillStyle = gr; c.fill(circPath(x1, y1, sr));
  c.fillStyle = '#ffffff';
  c.fill(starPath(x1, y1, 0.1 * fl, 0.028, 4, timeMs * 0.004));
  c.fill(starPath(x1, y1, 0.06 * fl, 0.02, 4, timeMs * 0.004 + Math.PI / 4));
}

// ------------------------------------------------------------------ danger cue (shared by every bomb skin)
const dangerCol = (u: number) => mix('#ffcf3a', '#ff2f45', Math.min(1, Math.max(0, u * 1.25)));
/** Ground ring under a bomb (gx, gy = ground point). u = fuse progress 0..1, ph = beat phase (radians, accelerating). */
export function drawDangerRing(c: Ctx, gx: number, gy: number, u: number, ph: number): void {
  const col = dangerCol(u);
  const beat = (ph / (Math.PI * 2)) % 1;
  const rx = 0.42, ry = 0.17;
  c.fillStyle = rgba(col, 0.16 + u * 0.3 + (1 - beat) * 0.08 * u);
  c.fill(ellPath(gx, gy, rx, ry));
  c.strokeStyle = rgba(PLUM, 0.35); c.lineWidth = 0.05; c.stroke(ellPath(gx, gy, rx, ry));
  c.strokeStyle = rgba(col, 0.9); c.lineWidth = 0.035 + u * 0.02; c.stroke(ellPath(gx, gy, rx, ry));
  // expanding beat ring
  const k = 1 - Math.pow(1 - beat, 3);
  c.strokeStyle = rgba(col, (1 - beat) * (0.55 + u * 0.4)); c.lineWidth = 0.04;
  c.stroke(ellPath(gx, gy, rx + k * 0.2, ry + k * 0.08));
  // clock ticks once the fuse is past half
  if (u > 0.5) {
    c.strokeStyle = rgba('#ffffff', Math.min(1, (u - 0.5) * 2) * 0.6); c.lineWidth = 0.025;
    c.beginPath();
    for (let q = 0; q < 8; q++) { const a = (q / 8) * Math.PI * 2 + ph * 0.05; c.moveTo(gx + Math.cos(a) * 0.36, gy + Math.sin(a) * 0.145); c.lineTo(gx + Math.cos(a) * 0.44, gy + Math.sin(a) * 0.178); }
    c.stroke();
  }
}
/** Warm-to-red throbbing halo drawn behind the bomb body (gx, gy = ground point). */
export function drawDangerHalo(c: Ctx, gx: number, gy: number, u: number, ph: number): void {
  const beat = 0.5 + 0.5 * Math.cos(ph);
  const hc = dangerCol(u);
  const hr = 0.5 + 0.06 * beat, cy = gy - 0.36;
  const g = c.createRadialGradient(gx, cy, 0.1, gx, cy, hr);
  g.addColorStop(0, rgba(hc, 0)); g.addColorStop(0.55, rgba(hc, (0.26 + u * 0.4) * (0.6 + 0.4 * beat))); g.addColorStop(1, rgba(hc, 0));
  c.fillStyle = g; c.fill(circPath(gx, cy, hr));
}

// ------------------------------------------------------------------ power-ups
export const ITEM_COLORS: Record<number, string> = {
  [ItemType.Bomb]: '#4f8cff', [ItemType.Fire]: '#1fc0e0', [ItemType.Speed]: '#43c96b', [ItemType.Kick]: '#ff8a3d',
  [ItemType.Needle]: '#ff6fb5', [ItemType.Shield]: '#ffbe2e', [ItemType.MaxFire]: '#ff4f5e', [ItemType.Curse]: '#7b4bd6',
};
/** Power-up token in unit space centred at (0,0), fits a radius ~0.5 box.
 *  A chunky rounded-square tile (never a ball, so it can't be mistaken for a bomb) with a white bezel,
 *  a saturated face and a white, plum-outlined glyph. */
export function drawPowerupIcon(c: Ctx, type: ItemType): void {
  const col = ITEM_COLORS[type] ?? '#aaaaaa';
  const s = 0.4, r = 0.13, dep = 0.07;
  // extruded base (token thickness)
  const base = rrPath(-s, -s + dep, s * 2, s * 2, r);
  part(c, base, darken(col, 0.45), 0.04);
  const face = rrPath(-s, -s, s * 2, s * 2, r);
  part(c, face, '#ffffff', 0.04);
  // inner coloured face
  const inS = s - 0.06;
  const inner = rrPath(-inS, -inS, inS * 2, inS * 2, r * 0.7);
  const g = c.createLinearGradient(-inS, -inS, inS, inS);
  g.addColorStop(0, lighten(col, 0.28)); g.addColorStop(0.55, col); g.addColorStop(1, darken(col, 0.22));
  c.fillStyle = g; c.fill(inner);
  c.strokeStyle = rgba(darken(col, 0.5), 0.6); c.lineWidth = 0.018; c.stroke(inner);
  c.save(); c.clip(inner);
  // diagonal sheen band
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath(); c.moveTo(-inS, -inS * 0.1); c.lineTo(-inS * 0.1, -inS); c.lineTo(inS * 0.25, -inS); c.lineTo(-inS, inS * 0.25); c.closePath(); c.fill();
  c.restore();
  c.save();
  c.scale(0.9, 0.9);
  switch (type) {
    case ItemType.Bomb: {
      // white bomb glyph + plus
      const bp = circPath(-0.05, 0.05, 0.2);
      part(c, bp, '#ffffff', 0.035);
      c.fillStyle = rgba(col, 0.25); c.fill(ellPath(0.0, 0.12, 0.13, 0.08));
      c.fillStyle = col; c.fill(ellPath(-0.12, -0.03, 0.05, 0.03, -0.7));
      part(c, rrPath(-0.11, -0.2, 0.12, 0.07, 0.02), '#ffffff', 0.03);
      c.lineCap = 'round'; c.strokeStyle = PLUM; c.lineWidth = 0.05;
      c.beginPath(); c.moveTo(-0.05, -0.2); c.quadraticCurveTo(-0.02, -0.3, 0.07, -0.3); c.stroke();
      c.fillStyle = '#ffd84a'; c.fill(starPath(0.08, -0.3, 0.08, 0.03, 4, 0.3));
      plus(c, 0.2, 0.18);
      break;
    }
    case ItemType.Fire:
    case ItemType.MaxFire: {
      // four-way blast arrows
      const big = type === ItemType.MaxFire;
      const arm = big ? 0.3 : 0.27, w = 0.06;
      const ar = new Path2D();
      for (let k = 0; k < 4; k++) {
        const m = new DOMMatrix().rotate(k * 90);
        const pts: [number, number][] = [[-w, -0.06], [-w, -arm + 0.1], [-0.12, -arm + 0.1], [0, -arm], [0.12, -arm + 0.1], [w, -arm + 0.1], [w, -0.06]];
        pts.forEach(([x, y], i) => { const q = m.transformPoint({ x, y }); if (i) ar.lineTo(q.x, q.y); else ar.moveTo(q.x, q.y); });
        ar.closePath();
      }
      part(c, ar, '#ffffff', 0.035);
      drop(c, 0, -0.02, big ? 0.085 : 0.08, big ? '#ff8fa0' : '#7fe7ff');
      if (big) {
        c.font = `900 0.17px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 0.06; c.strokeStyle = PLUM; c.lineJoin = 'round';
        c.strokeText('MAX', 0.12, 0.27); c.fillStyle = '#ffe36b'; c.fillText('MAX', 0.12, 0.27);
      } else plus(c, 0.22, 0.22);
      break;
    }
    case ItemType.Speed: {
      c.translate(0.04, 0.04);
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.045; c.lineCap = 'round';
      for (const [y, l] of [[-0.1, 0.14], [0.0, 0.2], [0.1, 0.12]] as [number, number][]) { c.beginPath(); c.moveTo(-0.38, y); c.lineTo(-0.38 + l, y); c.stroke(); }
      const sh = new Path2D(); sh.moveTo(-0.16, -0.14); sh.lineTo(-0.02, -0.14); sh.quadraticCurveTo(0.02, -0.03, 0.13, -0.01); sh.quadraticCurveTo(0.28, 0.01, 0.27, 0.12); sh.lineTo(-0.17, 0.12); sh.closePath();
      part(c, sh, '#ffffff', 0.035);
      c.fillStyle = '#ff5a5f'; c.fillRect(-0.17, 0.07, 0.44, 0.05);
      c.strokeStyle = col; c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.06, -0.09); c.lineTo(0.02, -0.05); c.moveTo(-0.08, -0.03); c.lineTo(0.0, 0.01); c.stroke();
      const wg = new Path2D(); wg.moveTo(-0.12, -0.14); wg.quadraticCurveTo(-0.2, -0.33, -0.01, -0.33); wg.quadraticCurveTo(-0.07, -0.26, -0.03, -0.22); wg.quadraticCurveTo(-0.1, -0.2, -0.06, -0.14); wg.closePath();
      part(c, wg, '#fff6c0', 0.028);
      break;
    }
    case ItemType.Kick: {
      c.translate(-0.03, 0.05);
      c.fillStyle = '#fff3a8'; c.fill(starPath(0.22, -0.06, 0.17, 0.08, 7, 0.2));
      c.strokeStyle = PLUM; c.lineWidth = 0.025; c.stroke(starPath(0.22, -0.06, 0.17, 0.08, 7, 0.2));
      const b = new Path2D(); b.moveTo(-0.2, -0.3); b.lineTo(0.0, -0.3); b.lineTo(0.0, -0.07); b.quadraticCurveTo(0.25, -0.05, 0.25, 0.1); b.lineTo(-0.2, 0.13); b.closePath();
      part(c, b, '#ffffff', 0.035);
      c.fillStyle = col; c.fillRect(-0.2, -0.25, 0.2, 0.045);
      c.fillStyle = PLUM; c.fillRect(-0.2, 0.08, 0.45, 0.05);
      break;
    }
    case ItemType.Needle: {
      c.rotate(-0.75);
      const n = new Path2D(); n.moveTo(-0.3, -0.035); n.lineTo(0.2, -0.035); n.lineTo(0.36, 0); n.lineTo(0.2, 0.035); n.lineTo(-0.3, 0.035); n.closePath();
      part(c, n, '#ffffff', 0.03);
      part(c, circPath(-0.3, 0, 0.1), ballGrad(c, -0.3, 0, 0.1, '#ffe36b', 0.4, 0.2), 0.03);
      c.rotate(0.75);
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.035;
      c.beginPath(); c.arc(0.2, -0.2, 0.07, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(0.27, -0.27); c.lineTo(0.33, -0.33); c.moveTo(0.13, -0.27); c.lineTo(0.09, -0.33); c.stroke();
      break;
    }
    case ItemType.Shield: {
      const sh = new Path2D(); sh.moveTo(0, -0.31); sh.quadraticCurveTo(0.15, -0.23, 0.27, -0.23); sh.quadraticCurveTo(0.27, 0.15, 0, 0.31); sh.quadraticCurveTo(-0.27, 0.15, -0.27, -0.23); sh.quadraticCurveTo(-0.15, -0.23, 0, -0.31); sh.closePath();
      part(c, sh, '#ffffff', 0.04);
      c.save(); c.clip(sh); c.fillStyle = rgba(col, 0.35); c.fillRect(0, -0.35, 0.3, 0.7); c.restore();
      c.fillStyle = col; c.fill(starPath(0, 0.0, 0.13, 0.06));
      c.strokeStyle = PLUM; c.lineWidth = 0.02; c.stroke(starPath(0, 0.0, 0.13, 0.06));
      break;
    }
    case ItemType.Curse: {
      const cl = blobPath([[-0.27, 0.06], [-0.25, -0.1], [-0.1, -0.22], [0.06, -0.2], [0.19, -0.12], [0.29, 0.0], [0.21, 0.1], [-0.1, 0.11]]);
      part(c, cl, '#e6dcff', 0.035);
      c.strokeStyle = PLUM; c.lineWidth = 0.035; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.13, -0.08); c.lineTo(-0.05, -0.05); c.moveTo(0.13, -0.08); c.lineTo(0.05, -0.05); c.stroke();
      c.beginPath(); c.arc(0, 0.06, 0.05, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      const bolt = new Path2D(); bolt.moveTo(0.02, 0.1); bolt.lineTo(-0.07, 0.26); bolt.lineTo(0.02, 0.24); bolt.lineTo(-0.03, 0.37); bolt.lineTo(0.11, 0.19); bolt.lineTo(0.03, 0.21); bolt.closePath();
      part(c, bolt, '#ffd84a', 0.025);
      break;
    }
  }
  c.restore();
  // glossy corner glint on the bezel
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fill(ellPath(-0.24, -0.29, 0.08, 0.03, -0.3));
}
function plus(c: Ctx, x: number, y: number): void {
  const p = new Path2D();
  const a = 0.04, b = 0.11;
  p.moveTo(x - a, y - b); p.lineTo(x + a, y - b); p.lineTo(x + a, y - a); p.lineTo(x + b, y - a); p.lineTo(x + b, y + a); p.lineTo(x + a, y + a); p.lineTo(x + a, y + b); p.lineTo(x - a, y + b); p.lineTo(x - a, y + a); p.lineTo(x - b, y + a); p.lineTo(x - b, y - a); p.lineTo(x - a, y - a); p.closePath();
  c.lineJoin = 'round';
  part(c, p, '#ffe36b', 0.035);
}
function drop(c: Ctx, x: number, y: number, r: number, col: string): void {
  const p = new Path2D();
  p.moveTo(x, y - r * 1.3);
  p.bezierCurveTo(x + r * 0.4, y - r * 0.6, x + r, y - r * 0.1, x + r, y + r * 0.35);
  p.arc(x, y + r * 0.35, r, 0, Math.PI);
  p.bezierCurveTo(x - r, y - r * 0.1, x - r * 0.4, y - r * 0.6, x, y - r * 1.3);
  p.closePath();
  const g = c.createRadialGradient(x - r * 0.3, y, 0, x, y + r * 0.2, r * 1.3);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, lighten(col, 0.3)); g.addColorStop(1, darken(col, 0.15));
  part(c, p, g, 0.035);
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill(ellPath(x - r * 0.35, y + r * 0.1, r * 0.18, r * 0.3, 0.2));
}

const itemCache = new Map<string, HTMLCanvasElement>();
/** Square sprite (px × px) of a power-up badge centred in the canvas. */
export function powerupSprite(type: ItemType, px: number): HTMLCanvasElement {
  px = Math.max(8, Math.round(px));
  const k = type + '|' + px;
  let s = itemCache.get(k);
  if (s) return s;
  s = mkCanvas(px, px);
  const c = ctx2d(s);
  c.translate(px / 2, px / 2);
  c.scale(px, px);
  drawPowerupIcon(c, type);
  itemCache.set(k, s);
  return s;
}
