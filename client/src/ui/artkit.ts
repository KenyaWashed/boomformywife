// Small <canvas> widgets drawn with the art module's helpers. While a helper is still a stub
// (draws nothing), a simple procedural fallback is drawn instead so the UI never looks empty.
import { art } from '../render';
import type { Look, ItemType } from '../../../shared/types';
import { ALL_ITEMS, MAPS, TEAM_COLORS, DEFAULT_LOOK, type CatalogItem } from '../../../shared/catalog';
import { h } from './dom';

type Draw = (ctx: CanvasRenderingContext2D, t: number) => void;

// ------------------------------------------------------------- probing
const live = new Map<string, boolean>();
function probe(key: string, fn: (ctx: CanvasRenderingContext2D) => void): boolean {
  const known = live.get(key);
  if (known !== undefined) return known;
  let ok = false;
  try {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    fn(ctx);
    const d = ctx.getImageData(0, 0, 48, 48).data;
    for (let i = 3; i < d.length; i += 16) if (d[i] > 0) { ok = true; break; }
  } catch { ok = false; }
  live.set(key, ok);
  return ok;
}
const sampleItem = ALL_ITEMS[0];
const has = {
  char: () => probe('char', (c) => art.drawCharacter(c, DEFAULT_LOOK, 0, 0, 48)),
  item: () => probe('item', (c) => art.drawCatalogItem(c, sampleItem, 0, 0, 48, 0)),
  pow: () => probe('pow', (c) => art.drawPowerup(c, 1 as ItemType, 0, 0, 48, 0)),
  map: () => probe('map', (c) => art.drawMapThumb(c, 'meadow', 0, 0, 48, 48)),
  logo: () => probe('logo', (c) => art.drawLogo(c, 0, 0, 48, 48, 0)),
  gem: () => probe('gem', (c) => art.drawGem(c, 0, 0, 48)),
  coin: () => probe('coin', (c) => art.drawCoin(c, 0, 0, 48)),
  vip: () => probe('vip', (c) => art.drawVipBadge(c, 1, 0, 0, 48)),
};
function safe(fn: () => void, fb: () => void): void { try { fn(); } catch { fb(); } }

// ------------------------------------------------------------- animation loop
const animated = new Set<{ c: HTMLCanvasElement; draw: Draw; born: number; seen: boolean; last: number; fps: number }>();
let looping = false;
function loop(now: number): void {
  for (const a of animated) {
    if (a.c.isConnected) a.seen = true;
    else if (a.seen || now - a.born > 5000) { animated.delete(a); continue; }
    if (!a.c.isConnected || now - a.last < 1000 / a.fps) continue;
    a.last = now;
    paint(a.c, a.draw, now);
  }
  if (animated.size) requestAnimationFrame(loop); else looping = false;
}
function paint(c: HTMLCanvasElement, draw: Draw, t: number): void {
  const ctx = c.getContext('2d')!;
  const dpr = Number(c.dataset.dpr) || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  draw(ctx, t);
  ctx.restore();
}

export function canvasOf(w: number, hgt: number, draw: Draw, opts: { animate?: boolean; fps?: number; cls?: string } = {}): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = h('canvas', { class: opts.cls ?? '', width: Math.round(w * dpr), height: Math.round(hgt * dpr), style: `width:${w}px;height:${hgt}px` });
  c.dataset.dpr = String(dpr);
  paint(c, draw, performance.now());
  if (opts.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    animated.add({ c, draw, born: performance.now(), seen: false, last: 0, fps: opts.fps ?? 30 });
    if (!looping) { looping = true; requestAnimationFrame(loop); }
  }
  return c;
}

// ------------------------------------------------------------- fallbacks
const PLUM = '#2a1b3d';
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number): void {
  ctx.beginPath(); ctx.roundRect(x, y, w, hh, r);
}
const HAIR: Record<string, string> = { kiko: '#ff9a3c', bao: '#3b6fd8', mint: '#6fe0c0', tofu: '#fff4fb', rex: '#5ccf6a', luna: '#9a6bff' };

export function fbCharacter(ctx: CanvasRenderingContext2D, look: Look, x: number, y: number, s: number, o: { happy?: boolean; sad?: boolean; t?: number } = {}): void {
  const u = s / 100;
  const t = o.t ?? 0;
  const bob = Math.sin(t / 260) * 1.6 * u;
  const body = TEAM_COLORS[look.color % TEAM_COLORS.length] ?? '#ff5a5f';
  const hair = HAIR[look.char] ?? '#ff9a3c';
  ctx.save(); ctx.translate(x, y + bob);
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.5, 3.2 * u); ctx.strokeStyle = PLUM;
  // shadow
  ctx.fillStyle = 'rgba(42,27,61,.18)'; ctx.beginPath(); ctx.ellipse(50 * u, 93 * u - bob, 26 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
  // feet
  ctx.fillStyle = '#5a3d7a';
  rr(ctx, 33 * u, 82 * u, 14 * u, 9 * u, 4 * u); ctx.fill(); ctx.stroke();
  rr(ctx, 53 * u, 82 * u, 14 * u, 9 * u, 4 * u); ctx.fill(); ctx.stroke();
  // body
  const g = ctx.createLinearGradient(0, 58 * u, 0, 88 * u); g.addColorStop(0, body); g.addColorStop(1, shade(body, -0.25));
  ctx.fillStyle = g; rr(ctx, 29 * u, 57 * u, 42 * u, 30 * u, 13 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, 34 * u, 61 * u, 14 * u, 5 * u, 3 * u); ctx.fill();
  if (look.char === 'rex') { // dino hood spikes
    ctx.fillStyle = hair;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo((40 + i * 10) * u, 14 * u); ctx.lineTo((45 + i * 10) * u, 3 * u); ctx.lineTo((50 + i * 10) * u, 14 * u); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  // head
  const skin = look.char === 'tofu' ? '#fff8fd' : '#ffe2c6';
  const hg = ctx.createRadialGradient(42 * u, 30 * u, 4 * u, 50 * u, 38 * u, 34 * u); hg.addColorStop(0, '#fff'); hg.addColorStop(.35, skin); hg.addColorStop(1, shade(skin, -0.1));
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(50 * u, 38 * u, 31 * u, 28 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // hair / hood
  if (look.char !== 'tofu') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(19.5 * u, 36 * u);
    ctx.bezierCurveTo(18 * u, 10 * u, 82 * u, 10 * u, 80.5 * u, 36 * u);
    ctx.bezierCurveTo(70 * u, 26 * u, 60 * u, 30 * u, 52 * u, 22 * u);
    ctx.bezierCurveTo(44 * u, 30 * u, 30 * u, 26 * u, 19.5 * u, 36 * u);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (look.char === 'kiko') { // buns
      for (const bx of [20, 80]) { ctx.beginPath(); ctx.arc(bx * u, 16 * u, 9 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    if (look.char === 'luna') { ctx.fillStyle = '#ffd84a'; star(ctx, 70 * u, 18 * u, 7 * u); ctx.fill(); ctx.stroke(); }
    if (look.char === 'mint') { ctx.fillStyle = '#4fd18b'; ctx.beginPath(); ctx.ellipse(28 * u, 20 * u, 7 * u, 4 * u, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (look.char === 'bao') { ctx.fillStyle = '#9fd8ff'; rr(ctx, 30 * u, 14 * u, 40 * u, 7 * u, 3 * u); ctx.fill(); ctx.stroke(); }
  }
  // face
  ctx.fillStyle = PLUM;
  if (o.happy) {
    ctx.lineWidth = 3.4 * u; ctx.lineCap = 'round';
    for (const ex of [39, 61]) { ctx.beginPath(); ctx.arc(ex * u, 44 * u, 5 * u, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
  } else {
    for (const ex of [39, 61]) {
      ctx.beginPath(); ctx.ellipse(ex * u, 43 * u, 4.6 * u, 6.2 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc((ex + 1.5) * u, 40.5 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = PLUM;
    }
  }
  ctx.fillStyle = 'rgba(255,120,140,.45)';
  ctx.beginPath(); ctx.ellipse(31 * u, 52 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(69 * u, 52 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PLUM; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
  ctx.beginPath();
  if (o.sad) ctx.arc(50 * u, 58 * u, 4 * u, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(50 * u, 51 * u, 4 * u, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // hat
  drawHatFb(ctx, look.hat, u);
  ctx.restore();
}

function drawHatFb(ctx: CanvasRenderingContext2D, hat: string | undefined, u: number): void {
  if (!hat || hat === 'h_none') return;
  ctx.lineWidth = 2.6 * u; ctx.strokeStyle = PLUM;
  if (hat === 'h_cap') { ctx.fillStyle = '#ff6b5b'; ctx.beginPath(); ctx.ellipse(50 * u, 13 * u, 22 * u, 10 * u, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); rr(ctx, 50 * u, 10 * u, 26 * u, 5 * u, 2 * u); ctx.fill(); ctx.stroke(); }
  else if (hat === 'h_flower') { for (let i = 0; i < 7; i++) { ctx.fillStyle = ['#ffd84a', '#ff8fc7', '#fff'][i % 3]; ctx.beginPath(); ctx.arc((26 + i * 8) * u, (14 + Math.abs(3 - i) * 1.2) * u, 4.5 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } }
  else if (hat === 'h_crown') { ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.moveTo(34 * u, 16 * u); ctx.lineTo(34 * u, 2 * u); ctx.lineTo(42 * u, 9 * u); ctx.lineTo(50 * u, 0); ctx.lineTo(58 * u, 9 * u); ctx.lineTo(66 * u, 2 * u); ctx.lineTo(66 * u, 16 * u); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (hat === 'h_halo') { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.ellipse(50 * u, 4 * u, 18 * u, 5 * u, 0, 0, Math.PI * 2); ctx.stroke(); }
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr2 = i % 2 ? r * .45 : r; ctx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); }
  ctx.closePath();
}
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  r = f(r); g = f(g); b = f(b);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
function hash(s: string): number { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; }

export function fbCoin(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const r = s / 2 - 1.2, cx = x + s / 2, cy = y + s / 2;
  ctx.lineWidth = Math.max(1.4, s / 12); ctx.strokeStyle = PLUM;
  const g = ctx.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(.45, '#ffcf3a'); g.addColorStop(1, '#e79b12');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,90,0,.55)'; ctx.lineWidth = Math.max(1, s / 18); ctx.beginPath(); ctx.arc(cx, cy, r * .66, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff6c9'; star(ctx, cx, cy, r * .42); ctx.fill();
}
export function fbGem(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const u = s / 24;
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.3, 1.9 * u); ctx.strokeStyle = PLUM;
  const g = ctx.createLinearGradient(0, 3 * u, 0, 22 * u); g.addColorStop(0, '#b6f6ff'); g.addColorStop(.5, '#45d4f0'); g.addColorStop(1, '#7a5cff');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(6 * u, 3.5 * u); ctx.lineTo(18 * u, 3.5 * u); ctx.lineTo(22.5 * u, 9 * u); ctx.lineTo(12 * u, 21.5 * u); ctx.lineTo(1.5 * u, 9 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.moveTo(6.5 * u, 4.5 * u); ctx.lineTo(11 * u, 4.5 * u); ctx.lineTo(8.5 * u, 9 * u); ctx.lineTo(3.5 * u, 9 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(42,27,61,.35)'; ctx.lineWidth = Math.max(.8, 1 * u);
  ctx.beginPath(); ctx.moveTo(2 * u, 9 * u); ctx.lineTo(22 * u, 9 * u); ctx.moveTo(8.5 * u, 9 * u); ctx.lineTo(12 * u, 21 * u); ctx.lineTo(15.5 * u, 9 * u); ctx.stroke();
  ctx.restore();
}
const VIPC = ['#cfc4dd', '#e0915a', '#b9cde6', '#ffcc3d'];
export function fbVip(ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, s: number): void {
  const u = s / 24; const c = VIPC[Math.max(0, Math.min(3, tier))];
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.3, 1.8 * u); ctx.strokeStyle = PLUM;
  const g = ctx.createLinearGradient(0, 2 * u, 0, 22 * u); g.addColorStop(0, shade(c, .45)); g.addColorStop(1, shade(c, -.2));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(12 * u, 1.5 * u); ctx.lineTo(21.5 * u, 5 * u); ctx.lineTo(20.5 * u, 14 * u); ctx.quadraticCurveTo(18 * u, 19.5 * u, 12 * u, 22.5 * u); ctx.quadraticCurveTo(6 * u, 19.5 * u, 3.5 * u, 14 * u); ctx.lineTo(2.5 * u, 5 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PLUM; ctx.font = `900 ${9.5 * u}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('V' + (tier || ''), 12 * u, 11.5 * u);
  ctx.restore();
}
const POW_COL = ['#999', '#29c7d8', '#ff6b5b', '#4fd18b', '#9b7bff', '#ffc93c', '#5aa0ff', '#ff3d6e', '#6b4a8c'];
const POW_GLYPH = ['', '+', '✶', '»', '⤳', '!', '◆', '★', '?'];
export function fbPowerup(ctx: CanvasRenderingContext2D, type: number, x: number, y: number, s: number): void {
  const c = POW_COL[type] ?? '#999';
  ctx.lineWidth = Math.max(1.4, s / 14); ctx.strokeStyle = PLUM;
  const g = ctx.createLinearGradient(0, y, 0, y + s); g.addColorStop(0, shade(c, .4)); g.addColorStop(1, shade(c, -.15));
  ctx.fillStyle = g; rr(ctx, x + 2, y + 2, s - 4, s - 4, s * .28); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `900 ${s * .5}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(POW_GLYPH[type] ?? '?', x + s / 2, y + s / 2 + 1);
}

const THEME_COL: Record<string, string[]> = {
  // floor, floor2, wall, crate, bush, frame
  meadow: ['#a8e07e', '#9ad672', '#6f8194', '#d99a55', '#36a85a', '#4f9e47'],
  candy: ['#ffe0ee', '#ffd0e5', '#b37be0', '#ff9db0', '#ff6fb1', '#d96aa8'],
  frost: ['#e6f6ff', '#d5edfd', '#6c95c9', '#9fd3f2', '#ffffff', '#5b8fc4'],
  temple: ['#cfc79e', '#c3ba8f', '#66705a', '#b58a4d', '#6aa058', '#7a6a43'],
};
export function fbMap(ctx: CanvasRenderingContext2D, mapId: string, x: number, y: number, w: number, hh: number): void {
  const m = MAPS.find((mm) => mm.id === mapId) ?? MAPS[0];
  const col = THEME_COL[m.theme] ?? THEME_COL.meadow;
  const gw = m.layout[0].length, gh = m.layout.length;
  ctx.fillStyle = col[5]; ctx.fillRect(x, y, w, hh);
  const cs = Math.min((w - 6) / gw, (hh - 6) / gh);
  const ox = x + (w - cs * gw) / 2, oy = y + (hh - cs * gh) / 2;
  const spawnCol = TEAM_COLORS;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const ch = m.layout[j][i];
    const px = ox + i * cs, py = oy + j * cs;
    ctx.fillStyle = (i + j) % 2 ? col[0] : col[1]; ctx.fillRect(px, py, cs + .5, cs + .5);
    if (ch === '#') { ctx.fillStyle = col[2]; rr(ctx, px + cs * .06, py + cs * .06, cs * .88, cs * .88, cs * .22); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(px + cs * .15, py + cs * .12, cs * .7, cs * .15); }
    else if (ch === 'x') { ctx.fillStyle = col[3]; rr(ctx, px + cs * .12, py + cs * .12, cs * .76, cs * .76, cs * .16); ctx.fill(); ctx.fillStyle = 'rgba(42,27,61,.18)'; ctx.fillRect(px + cs * .12, py + cs * .46, cs * .76, cs * .1); }
    else if (ch === '*') { ctx.fillStyle = col[4]; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * .42, 0, Math.PI * 2); ctx.fill(); }
    else if (/[1-8]/.test(ch)) { ctx.fillStyle = spawnCol[+ch - 1]; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * .32, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, cs * .12); ctx.stroke(); }
  }
}

const LOGO_COL = [['#ff6b5b', '#ff9a3c', '#ffc93c', '#ff6b5b'], ['#29c7d8', '#4fd18b', '#9b7bff', '#ff8fc7', '#29c7d8', '#ffc93c', '#9b7bff']];
/** Fallback logo: balloon-bomb mark + "Boom MaiChin" lettering (warm "Boom", cool "MaiChin"). */
export function fbLogo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, t: number): void {
  const words = ['Boom', 'MaiChin'];
  const fam = '"Nunito","Baloo 2","Segoe UI Rounded",ui-rounded,system-ui,sans-serif';
  let fs = hh * 0.62;
  const measure = () => {
    ctx.font = `900 ${fs}px ${fam}`;
    let tw = fs * 0.9 + fs * 0.26; // bomb mark + word gap
    for (const wd of words) tw += ctx.measureText(wd).width + wd.length * fs * 0.03;
    return tw;
  };
  let tw = measure();
  if (tw > w * 0.96) { fs *= (w * 0.96) / tw; tw = measure(); }
  let cx = x + (w - tw) / 2;
  const base = y + hh * 0.5 + fs * 0.34;
  ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
  // balloon bomb mark
  const br = fs * 0.36, bx = cx + br + 2, by = y + hh * .5 + Math.sin(t / 300) * fs * .04;
  ctx.lineWidth = fs * 0.1; ctx.strokeStyle = PLUM;
  const bg = ctx.createRadialGradient(bx - br * .4, by - br * .4, br * .1, bx, by, br);
  bg.addColorStop(0, '#d9fbff'); bg.addColorStop(.5, '#29c7d8'); bg.addColorStop(1, '#1479b3');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + br * .55, by - br * .8); ctx.quadraticCurveTo(bx + br * 1.1, by - br * 1.5, bx + br * .9, by - br * 1.7); ctx.lineWidth = fs * .06; ctx.stroke();
  const glow = 0.6 + 0.4 * Math.sin(t / 120);
  ctx.fillStyle = `rgba(255,201,60,${glow})`; ctx.beginPath(); ctx.arc(bx + br * .9, by - br * 1.75, fs * .07 + glow * fs * .03, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(bx - br * .35, by - br * .4, br * .22, br * .14, -0.6, 0, Math.PI * 2); ctx.fill();
  cx += fs * 0.9;
  let k = 0;
  words.forEach((wd, wi) => {
    const pal = LOGO_COL[wi % LOGO_COL.length];
    for (let i = 0; i < wd.length; i++, k++) {
      const ch = wd[i];
      const cw = ctx.measureText(ch).width;
      const dy = Math.sin(t / 380 + k * 0.7) * fs * 0.045;
      const rot = Math.sin(t / 520 + k) * 0.04;
      const col = pal[i % pal.length];
      ctx.save(); ctx.translate(cx + cw / 2, base + dy); ctx.rotate(rot);
      ctx.lineWidth = fs * 0.2; ctx.strokeStyle = PLUM; ctx.strokeText(ch, -cw / 2, fs * 0.06);
      ctx.strokeText(ch, -cw / 2, 0);
      const g = ctx.createLinearGradient(0, -fs * .75, 0, 0);
      g.addColorStop(0, shade(col, .45)); g.addColorStop(.55, col); g.addColorStop(1, shade(col, -.15));
      ctx.fillStyle = g; ctx.fillText(ch, -cw / 2, 0);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-cw * .12, -fs * .55, cw * .16, fs * .05, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      cx += cw + fs * 0.03;
    }
    if (wi < words.length - 1) cx += fs * 0.26;
  });
}

export function fbItem(ctx: CanvasRenderingContext2D, item: CatalogItem, x: number, y: number, s: number, t: number): void {
  const u = s / 100; const hsh = hash(item.id);
  const pal = ['#ff6b5b', '#29c7d8', '#ffc93c', '#4fd18b', '#9b7bff', '#ff8fc7'];
  const c = pal[hsh % pal.length];
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineWidth = 3.4 * u; ctx.strokeStyle = PLUM;
  if (item.kind === 'char') { ctx.restore(); fbCharacter(ctx, { char: item.id, color: hsh % 8 }, x, y, s, { t }); return; }
  if (item.kind === 'outfit') {
    const col = item.id === 'o_aodai' ? '#e8323f' : item.id === 'o_astro' ? '#e9eef7' : item.id === 'o_sailor' ? '#f4f8ff' : item.id === 'o_hoodie' ? '#c8a0ff' : c;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(35 * u, 20 * u); ctx.lineTo(14 * u, 32 * u); ctx.lineTo(22 * u, 50 * u); ctx.lineTo(31 * u, 46 * u); ctx.lineTo(31 * u, 84 * u); ctx.lineTo(69 * u, 84 * u); ctx.lineTo(69 * u, 46 * u); ctx.lineTo(78 * u, 50 * u); ctx.lineTo(86 * u, 32 * u); ctx.lineTo(65 * u, 20 * u); ctx.quadraticCurveTo(50 * u, 34 * u, 35 * u, 20 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (item.id === 'o_sailor') { ctx.fillStyle = '#3b6fd8'; ctx.fillRect(31 * u, 56 * u, 38 * u, 5 * u); ctx.fillRect(31 * u, 66 * u, 38 * u, 5 * u); }
    if (item.id === 'o_aodai') { ctx.fillStyle = '#ffd84a'; for (const [px, py] of [[44, 50], [56, 62], [46, 72]]) { star(ctx, px * u, py * u, 5 * u); ctx.fill(); } }
    if (item.id === 'o_hoodie') { ctx.fillStyle = col; for (const ex of [36, 64]) { ctx.beginPath(); ctx.moveTo((ex - 7) * u, 22 * u); ctx.lineTo(ex * u, 8 * u); ctx.lineTo((ex + 7) * u, 22 * u); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
    if (item.id === 'o_astro') { ctx.fillStyle = '#29c7d8'; rr(ctx, 40 * u, 50 * u, 20 * u, 14 * u, 4 * u); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.4)'; rr(ctx, 36 * u, 48 * u, 8 * u, 26 * u, 4 * u); ctx.fill();
  } else if (item.kind === 'hat') {
    if (item.id === 'h_none') { ctx.strokeStyle = 'rgba(42,27,61,.35)'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(50 * u, 50 * u, 26 * u, 0, Math.PI * 2); ctx.moveTo(32 * u, 68 * u); ctx.lineTo(68 * u, 32 * u); ctx.stroke(); }
    else { ctx.translate(-25 * u, 30 * u); ctx.scale(1.5, 1.5); drawHatFb(ctx, item.id, u); }
  } else if (item.kind === 'bombSkin') {
    const col = item.id === 'b_melon' ? '#4fd18b' : item.id === 'b_star' ? '#ffc93c' : item.id === 'b_lantern' ? '#ff4d4d' : '#29c7d8';
    const g = ctx.createRadialGradient(40 * u, 44 * u, 5 * u, 50 * u, 56 * u, 34 * u); g.addColorStop(0, '#fff'); g.addColorStop(.3, shade(col, .2)); g.addColorStop(1, shade(col, -.3));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(50 * u, 56 * u, 30 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (item.id === 'b_melon') { ctx.strokeStyle = '#1f7a45'; ctx.lineWidth = 3 * u; for (const k of [-14, 0, 14]) { ctx.beginPath(); ctx.ellipse((50 + k) * u, 56 * u, 5 * u, 28 * u, 0, 0, Math.PI * 2); ctx.stroke(); } ctx.strokeStyle = PLUM; }
    if (item.id === 'b_star') { ctx.fillStyle = '#fff6c9'; star(ctx, 50 * u, 58 * u, 13 * u); ctx.fill(); }
    if (item.id === 'b_lantern') { ctx.fillStyle = '#ffd84a'; ctx.fillRect(38 * u, 24 * u, 24 * u, 6 * u); ctx.fillRect(38 * u, 82 * u, 24 * u, 6 * u); }
    ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(62 * u, 30 * u); ctx.quadraticCurveTo(70 * u, 16 * u, 78 * u, 18 * u); ctx.stroke();
    const glow = .6 + .4 * Math.sin(t / 150);
    ctx.fillStyle = `rgba(255,190,40,${glow})`; ctx.beginPath(); ctx.arc(79 * u, 17 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'trail') {
    if (item.id === 't_none') { ctx.strokeStyle = 'rgba(42,27,61,.35)'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(50 * u, 50 * u, 26 * u, 0, Math.PI * 2); ctx.moveTo(32 * u, 68 * u); ctx.lineTo(68 * u, 32 * u); ctx.stroke(); }
    else {
      const col = item.id === 't_dust' ? '#ffffff' : item.id === 't_spark' ? '#ffd84a' : '#ffa6cf';
      for (let i = 0; i < 5; i++) {
        const k = ((t / 900 + i / 5) % 1);
        const px = (18 + i * 16) * u, py = (70 - i * 9 - Math.sin(k * Math.PI * 2) * 4) * u;
        ctx.fillStyle = col; ctx.lineWidth = 2.4 * u;
        if (item.id === 't_spark') { star(ctx, px, py, (6 + i * 1.6) * u); ctx.fill(); ctx.stroke(); }
        else { ctx.beginPath(); ctx.ellipse(px, py, (6 + i * 1.8) * u, (4.5 + i * 1.2) * u, item.id === 't_petal' ? 0.6 : 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------- public widgets
export function drawCharacterAny(ctx: CanvasRenderingContext2D, look: Look, x: number, y: number, s: number, o: { happy?: boolean; sad?: boolean; dir?: 0 | 1 | 2 | 3; t?: number } = {}): void {
  const fb = () => fbCharacter(ctx, look, x, y, s, o);
  if (has.char()) safe(() => art.drawCharacter(ctx, look, x, y, s, { dir: o.dir ?? 2, frame: Math.floor((o.t ?? 0) / 120), happy: o.happy, sad: o.sad }), fb); else fb();
}

export function avatar(look: Look | undefined, size: number, o: { happy?: boolean; sad?: boolean; animate?: boolean; dir?: 0 | 1 | 2 | 3; crop?: boolean } = {}): HTMLCanvasElement {
  const lk = look ?? DEFAULT_LOOK;
  // crop=true zooms on the head for round avatar frames
  return canvasOf(size, size, (ctx, t) => {
    if (o.crop !== false) { ctx.translate(-size * 0.2, -size * 0.02); drawCharacterAny(ctx, lk, 0, 0, size * 1.4, { ...o, t: o.animate ? t : 0 }); }
    else drawCharacterAny(ctx, lk, 0, 0, size, { ...o, t: o.animate ? t : 0 });
  }, { animate: o.animate, fps: 24 });
}

/** Round avatar frame (div.ava) with the character's head. */
export function avaFrame(look: Look | undefined, size: number, cls = ''): HTMLDivElement {
  const d = h('div', { class: 'ava ' + cls, style: `width:${size}px;height:${size}px` });
  d.appendChild(avatar(look, size - 6));
  return d;
}

export function coin(size = 20): HTMLCanvasElement {
  return canvasOf(size, size, (ctx) => { if (has.coin()) safe(() => art.drawCoin(ctx, 0, 0, size), () => fbCoin(ctx, 0, 0, size)); else fbCoin(ctx, 0, 0, size); });
}
export function gem(size = 20): HTMLCanvasElement {
  return canvasOf(size, size, (ctx) => { if (has.gem()) safe(() => art.drawGem(ctx, 0, 0, size), () => fbGem(ctx, 0, 0, size)); else fbGem(ctx, 0, 0, size); });
}
export function vipBadge(tier: number, size = 22): HTMLCanvasElement {
  const c = canvasOf(size, size, (ctx) => { if (has.vip()) safe(() => art.drawVipBadge(ctx, tier, 0, 0, size), () => fbVip(ctx, tier, 0, 0, size)); else fbVip(ctx, tier, 0, 0, size); }, { cls: 'vipb' });
  c.title = ['', 'VIP Đồng', 'VIP Bạc', 'VIP Vàng'][tier] ?? '';
  return c;
}
export function logo(w: number, hh: number, animate = true): HTMLCanvasElement {
  const c = canvasOf(w, hh, (ctx, t) => { if (has.logo()) safe(() => art.drawLogo(ctx, 0, 0, w, hh, t), () => fbLogo(ctx, 0, 0, w, hh, t)); else fbLogo(ctx, 0, 0, w, hh, t); }, { animate, fps: 30 });
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Boom MaiChin');
  return c;
}
export function itemThumb(item: CatalogItem, size: number, animate = false): HTMLCanvasElement {
  return canvasOf(size, size, (ctx, t) => { if (has.item()) safe(() => art.drawCatalogItem(ctx, item, 0, 0, size, t), () => fbItem(ctx, item, 0, 0, size, t)); else fbItem(ctx, item, 0, 0, size, t); }, { animate, fps: 24 });
}
export function mapThumb(mapId: string, w: number, hh: number): HTMLCanvasElement {
  return canvasOf(w, hh, (ctx) => { if (has.map()) safe(() => art.drawMapThumb(ctx, mapId, 0, 0, w, hh), () => fbMap(ctx, mapId, 0, 0, w, hh)); else fbMap(ctx, mapId, 0, 0, w, hh); });
}
export function powerup(type: ItemType | number, size: number): HTMLCanvasElement {
  return canvasOf(size, size, (ctx, t) => { if (has.pow()) safe(() => art.drawPowerup(ctx, type as ItemType, 0, 0, size, t), () => fbPowerup(ctx, type, 0, 0, size)); else fbPowerup(ctx, type, 0, 0, size); });
}
/** Big standing character preview (full body). */
export function characterStage(look: () => Look, size: number, o: { happy?: boolean; spin?: boolean } = {}): HTMLCanvasElement {
  return canvasOf(size, size, (ctx, t) => {
    const dir = o.spin ? ([2, 1, 0, 3] as const)[Math.floor(t / 1400) % 4] : 2;
    drawCharacterAny(ctx, look(), 0, 0, size, { t, dir, happy: o.happy });
  }, { animate: true, fps: 30 });
}

/** Currency amount: icon + number. */
export function cur(kind: 'coins' | 'gems', value: number | string, size = 18): HTMLSpanElement {
  const v = typeof value === 'number' ? value.toLocaleString('vi-VN') : value;
  return h('span', { class: 'cur' }, kind === 'coins' ? coin(size) : gem(size), h('span', { class: 'v' }, v));
}

/** A pile of gems for top-up pack cards; `n` 1..6 controls the pile size. */
export function gemPile(n: number, w: number, hh: number): HTMLCanvasElement {
  const spots: [number, number, number][] = [[.5, .62, .52], [.3, .7, .4], [.7, .7, .4], [.42, .45, .36], [.62, .44, .34], [.18, .5, .3], [.82, .5, .3], [.5, .28, .3], [.3, .3, .26], [.72, .28, .26]];
  const count = [1, 3, 5, 7, 8, 10][Math.max(0, Math.min(5, n - 1))];
  return canvasOf(w, hh, (ctx, t) => {
    const pts = spots.slice(0, count).sort((a, b) => a[1] - b[1]);
    ctx.fillStyle = 'rgba(42,27,61,.18)'; ctx.beginPath(); ctx.ellipse(w / 2, hh * .9, w * .36, hh * .07, 0, 0, Math.PI * 2); ctx.fill();
    for (const [px, py, ps] of pts) {
      const s = Math.min(w, hh) * ps;
      const bob = Math.sin(t / 500 + px * 9) * 1.2;
      const x = w * px - s / 2, y = hh * py - s / 2 + bob;
      if (has.gem()) safe(() => art.drawGem(ctx, x, y, s), () => fbGem(ctx, x, y, s)); else fbGem(ctx, x, y, s);
    }
    const k = (t / 1600) % 1; // sparkle
    ctx.fillStyle = `rgba(255,255,255,${Math.sin(k * Math.PI)})`; star(ctx, w * .72, hh * .22, Math.min(w, hh) * .07); ctx.fill();
  }, { animate: true, fps: 20 });
}
