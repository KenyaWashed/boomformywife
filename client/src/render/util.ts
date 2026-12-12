// Small drawing helpers shared by every art module. Pure Canvas 2D, no assets.

export const PLUM = '#2a1b3d';
export const CREAM = '#fff7e8';
export const CORAL = '#ff6b5b';
export const AQUA = '#29c7d8';
export const SUN = '#ffc93c';
export const FONT = '"Nunito", "Baloo 2", "Baloo", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, -apple-system, "Segoe UI", sans-serif';

export type Ctx = CanvasRenderingContext2D;

export function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): Ctx {
  const x = c.getContext('2d');
  if (!x) throw new Error('2d context unavailable');
  return x;
}

// ---------------------------------------------------------------- colour
const rgbCache = new Map<string, [number, number, number]>();
export function rgb(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (v) return v;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, v);
  return v;
}
function hex2(n: number): string { return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'); }
const mixCache = new Map<string, string>();
export function mix(a: string, b: string, t: number): string {
  const k = a + b + t.toFixed(3);
  let v = mixCache.get(k);
  if (v) return v;
  const A = rgb(a), B = rgb(b);
  v = '#' + hex2(A[0] + (B[0] - A[0]) * t) + hex2(A[1] + (B[1] - A[1]) * t) + hex2(A[2] + (B[2] - A[2]) * t);
  mixCache.set(k, v);
  return v;
}
export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);
/** Darken toward plum (keeps shadows warm/purple instead of grey). */
export const darken = (c: string, t: number) => mix(c, PLUM, t);
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------- paths
export function rrect(p: Path2D | Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): void {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r;
  const m = Math.min(w, h) / 2;
  const tl = Math.min(a, m), tr = Math.min(b, m), br = Math.min(c, m), bl = Math.min(d, m);
  p.moveTo(x + tl, y);
  p.lineTo(x + w - tr, y);
  p.quadraticCurveTo(x + w, y, x + w, y + tr);
  p.lineTo(x + w, y + h - br);
  p.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  p.lineTo(x + bl, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - bl);
  p.lineTo(x, y + tl);
  p.quadraticCurveTo(x, y, x + tl, y);
  p.closePath();
}
export function rrPath(x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): Path2D {
  const p = new Path2D(); rrect(p, x, y, w, h, r); return p;
}
export function ellPath(cx: number, cy: number, rx: number, ry: number, rot = 0): Path2D {
  const p = new Path2D(); p.ellipse(cx, cy, Math.max(0.0001, rx), Math.max(0.0001, ry), rot, 0, Math.PI * 2); return p;
}
export function circPath(cx: number, cy: number, r: number): Path2D { return ellPath(cx, cy, r, r); }

/** Star polygon with rounded feel (n points). */
export function starPath(cx: number, cy: number, r1: number, r2: number, n = 5, rot = -Math.PI / 2): Path2D {
  const p = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = rot + (i * Math.PI) / n;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

/** Smooth closed blob through points (Catmull-Rom → Bezier). */
export function blobPath(pts: [number, number][]): Path2D {
  const p = new Path2D();
  const n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    p.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]);
  }
  p.closePath();
  return p;
}

// ---------------------------------------------------------------- shading
/** Radial "lit from top-left" gradient for a roundish shape. */
export function ballGrad(ctx: Ctx, cx: number, cy: number, r: number, base: string, hi = 0.32, lo = 0.22): CanvasGradient {
  const g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.05, cx, cy, r * 1.15);
  g.addColorStop(0, lighten(base, hi));
  g.addColorStop(0.5, base);
  g.addColorStop(1, darken(base, lo));
  return g;
}
/** Linear top-left → bottom-right gradient. */
export function linGrad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, base: string, hi = 0.25, lo = 0.2): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, lighten(base, hi));
  g.addColorStop(0.55, base);
  g.addColorStop(1, darken(base, lo));
  return g;
}
export function vGrad(ctx: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

/** Stroke-behind then fill: gives each part a soft outer outline. */
export function part(ctx: Ctx, path: Path2D, fill: string | CanvasGradient, ow: number, outline: string = PLUM): void {
  if (ow > 0) {
    ctx.lineWidth = ow * 2;
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(path);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
}

/** Glossy highlight blob (white, soft) */
export function gloss(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, a = 0.55, rot = -0.5): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(0.6, `rgba(255,255,255,${a * 0.45})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Soft elliptical drop shadow. */
export function softShadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, a = 0.3, color = PLUM): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.55, rgba(color, a * 0.7));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- misc
export function hash2(i: number, j: number, s = 0): number {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number) => t * t * t;

export interface TextOpts {
  top?: string; bottom?: string; outline?: string; ow?: number; depth?: number; depthColor?: string; glossA?: number; weight?: number;
}
const textCache = new Map<string, { c: HTMLCanvasElement; ox: number; oy: number }>();
/** Bubbly chunky text sprite: thick plum outline, extrusion, gradient fill, gloss. Cached. */
export function textSprite(text: string, size: number, opts: TextOpts = {}): { c: HTMLCanvasElement; ox: number; oy: number } {
  size = Math.max(4, Math.round(size));
  const key = text + '|' + size + '|' + JSON.stringify(opts);
  const hit = textCache.get(key);
  if (hit) return hit;
  const top = opts.top ?? '#fff3b0', bottom = opts.bottom ?? SUN, outline = opts.outline ?? PLUM;
  const ow = opts.ow ?? size * 0.14, depth = opts.depth ?? size * 0.09;
  const font = `${opts.weight ?? 900} ${size}px ${FONT}`;
  const m = ctx2d(mkCanvas(4, 4));
  m.font = font;
  const tw = m.measureText(text).width;
  const pad = ow * 2 + 4;
  const c = mkCanvas(tw + pad * 2, size * 1.5 + pad * 2 + depth);
  const x = ctx2d(c);
  const cx = c.width / 2, cy = pad + size * 0.72;
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.miterLimit = 2;
  x.fillStyle = outline; x.strokeStyle = outline; x.lineWidth = ow * 2;
  const steps = Math.max(1, Math.ceil(depth));
  for (let i = steps; i >= 0; i--) { const d = (depth * i) / steps; x.strokeText(text, cx, cy + d); x.fillText(text, cx, cy + d); }
  // fill layer drawn on separate canvas so gloss can be clipped to letters
  const f = mkCanvas(c.width, c.height); const fx = ctx2d(f);
  fx.font = font; fx.textAlign = 'center'; fx.textBaseline = 'middle';
  fx.fillStyle = opts.depthColor ?? darken(bottom, 0.3);
  fx.fillText(text, cx, cy + size * 0.06);
  const g = fx.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.42);
  g.addColorStop(0, top); g.addColorStop(0.5, bottom); g.addColorStop(1, mix(bottom, '#ff5a3c', 0.25));
  fx.fillStyle = g;
  fx.fillText(text, cx, cy - size * 0.01);
  const ga = opts.glossA ?? 0.55;
  if (ga > 0) {
    fx.globalCompositeOperation = 'source-atop';
    const gg = fx.createLinearGradient(0, cy - size * 0.5, 0, cy - size * 0.02);
    gg.addColorStop(0, `rgba(255,255,255,${ga})`); gg.addColorStop(1, 'rgba(255,255,255,0.05)');
    fx.fillStyle = gg;
    fx.beginPath();
    fx.ellipse(cx, cy - size * 0.32, tw * 0.6, size * 0.3, 0, 0, Math.PI * 2);
    fx.fill();
  }
  x.drawImage(f, 0, 0);
  const res = { c, ox: cx, oy: cy };
  if (textCache.size > 300) textCache.clear();
  textCache.set(key, res);
  return res;
}
/** Draw cached bubbly text centred at (x, y) with optional scale/rotation. */
export function bubbleText(ctx: Ctx, text: string, x: number, y: number, size: number, opts: TextOpts = {}, scale = 1, rot = 0): void {
  const s = textSprite(text, size, opts);
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.drawImage(s.c, -s.ox, -s.oy);
  ctx.restore();
}
