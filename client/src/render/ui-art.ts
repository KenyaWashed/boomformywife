// Static art for the UI: portraits, catalog thumbnails, icons, map thumbnails, logo, badges.
import type { ItemType, Look } from '../../../shared/types';
import { MAPS, DEFAULT_LOOK, type CatalogItem } from '../../../shared/catalog';
import { charSprite, drawHat, SPR_OX, SPR_OY, sparkle, tintOf } from './characters';
import { drawBombBody, powerupSprite } from './props';
import { themeOf } from './tiles';
import { PLUM, FONT, type Ctx, ballGrad, circPath, ctx2d, darken, ellPath, lighten, linGrad, mix, mkCanvas, part, rgba, rrPath, softShadow, starPath, blobPath } from './util';

function pxScale(ctx: Ctx): number {
  const m = ctx.getTransform();
  return Math.max(1, Math.hypot(m.a, m.b));
}

// ------------------------------------------------------------------ characters
export function drawCharacter(ctx: Ctx, look: Look, x: number, y: number, size: number, opts: { dir?: 0 | 1 | 2 | 3; frame?: number; happy?: boolean; sad?: boolean } = {}): void {
  const k = pxScale(ctx);
  // fit 1.22 tile-units of height into the box
  const unit = (size * 0.92) / 1.22;
  const px = Math.max(8, Math.round(unit * k));
  const spr = charSprite(look, { dir: opts.dir ?? 2, walk: opts.frame ?? -1, mood: opts.happy ? 1 : opts.sad ? 2 : 0 }, px);
  const fx = x + size / 2, fy = y + size * 0.94;
  ctx.save();
  softShadow(ctx, fx, fy - unit * 0.03, unit * 0.32, unit * 0.09, 0.28);
  ctx.drawImage(spr, fx - SPR_OX * unit, fy - SPR_OY * unit, (spr.width / px) * unit, (spr.height / px) * unit);
  ctx.restore();
}

// ------------------------------------------------------------------ catalog thumbnails
export function drawCatalogItem(ctx: Ctx, item: CatalogItem, x: number, y: number, size: number, timeMs = 0): void {
  const base: Look = { ...DEFAULT_LOOK };
  switch (item.kind) {
    case 'char': drawCharacter(ctx, { ...base, char: item.id, color: charColor(item.id) }, x, y, size); break;
    case 'outfit': drawCharacter(ctx, { ...base, outfit: item.id, color: 1 }, x, y, size); break;
    case 'hat': drawHatThumb(ctx, item.id, x, y, size, timeMs); break;
    case 'bombSkin': drawBombThumb(ctx, item.id, x, y, size, timeMs); break;
    case 'trail': drawTrailThumb(ctx, item.id, x, y, size, timeMs); break;
  }
}
function charColor(id: string): number { return ({ kiko: 0, bao: 1, mint: 2, tofu: 3, rex: 4, luna: 5 } as Record<string, number>)[id] ?? 0; }

function drawHatThumb(ctx: Ctx, id: string, x: number, y: number, size: number, t: number): void {
  if (id === 'h_none') {
    ctx.save();
    ctx.strokeStyle = rgba(PLUM, 0.35); ctx.lineWidth = size * 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size * 0.25, 0, Math.PI * 2); ctx.moveTo(x + size * 0.33, y + size * 0.67); ctx.lineTo(x + size * 0.67, y + size * 0.33); ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.save();
  const u = size * 1.05;
  ctx.translate(x + size / 2, y + size * 0.5);
  ctx.scale(u, u);
  // velvet cushion
  softShadow(ctx, 0, 0.3, 0.36, 0.08, 0.3);
  const cu = blobPath([[-0.34, 0.2], [-0.2, 0.12], [0, 0.11], [0.2, 0.12], [0.34, 0.2], [0.2, 0.3], [0, 0.31], [-0.2, 0.3]]);
  part(ctx, cu, ballGrad(ctx, 0, 0.18, 0.34, '#ff8a7a', 0.25, 0.25), 0.025);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill(ellPath(-0.1, 0.16, 0.12, 0.025));
  const bob = Math.sin(t * 0.003) * 0.012;
  const hy: Record<string, number> = { h_cap: 0.98, h_flower: 0.97, h_crown: 1.06, h_halo: 1.12 };
  const hs: Record<string, number> = { h_cap: 1.12, h_flower: 1.35, h_crown: 1.5, h_halo: 1.3 };
  ctx.translate(0, 0.14 + bob); ctx.scale(hs[id] ?? 1.2, hs[id] ?? 1.2); ctx.translate(0, (hy[id] ?? 1) - 0.14);
  drawHat(ctx, id, 'down', 0, tintOf(0));
  ctx.restore();
}

function drawBombThumb(ctx: Ctx, id: string, x: number, y: number, size: number, t: number): void {
  ctx.save();
  const u = size * 1.02;
  ctx.translate(x + size / 2, y + size * 0.84);
  ctx.scale(u, u);
  softShadow(ctx, 0, 0, 0.3, 0.08, 0.3);
  const p = Math.sin(t * 0.006) * 0.03;
  ctx.scale(1 + p, 1 - p);
  drawBombBody(ctx, id);
  ctx.restore();
}

function drawTrailThumb(ctx: Ctx, id: string, x: number, y: number, size: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  // footprints path
  const steps: [number, number][] = [[0.22, 0.8], [0.38, 0.66], [0.52, 0.54], [0.68, 0.4], [0.82, 0.26]];
  steps.forEach(([sx, sy], i) => {
    ctx.fillStyle = rgba(PLUM, 0.18 + i * 0.05);
    ctx.fill(ellPath(sx + (i % 2 ? 0.03 : -0.03), sy, 0.045, 0.028, -0.6));
  });
  if (id === 't_none') {
    ctx.strokeStyle = rgba(PLUM, 0.35); ctx.lineWidth = 0.05; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0.5, 0.5, 0.22, 0, Math.PI * 2); ctx.moveTo(0.34, 0.66); ctx.lineTo(0.66, 0.34); ctx.stroke();
  } else if (id === 't_dust') {
    for (let i = 0; i < 6; i++) {
      const k = i / 5, px = 0.2 + k * 0.6, py = 0.78 - k * 0.5, r = 0.05 + (1 - k) * 0.06 + Math.sin(t * 0.004 + i) * 0.008;
      ctx.fillStyle = rgba('#e9e4f5', 0.9); ctx.strokeStyle = rgba(PLUM, 0.5); ctx.lineWidth = 0.015;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.arc(px + r * 0.8, py + r * 0.2, r * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill(circPath(px - r * 0.3, py - r * 0.3, r * 0.3));
    }
  } else if (id === 't_spark') {
    const cols = ['#ffd84a', '#ff8fd0', '#8ff0ff', '#b28dff'];
    for (let i = 0; i < 8; i++) {
      const k = i / 7, px = 0.18 + k * 0.66 + Math.sin(i * 2.3) * 0.06, py = 0.8 - k * 0.56 + Math.cos(i * 1.7) * 0.06;
      const r = 0.035 + ((Math.sin(t * 0.006 + i * 1.3) + 1) / 2) * 0.05;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r * 2);
      g.addColorStop(0, rgba(cols[i % 4], 0.6)); g.addColorStop(1, rgba(cols[i % 4], 0));
      ctx.fillStyle = g; ctx.fill(circPath(px, py, r * 2));
      sparkle(ctx, px, py, r, i % 2 ? '#ffffff' : cols[i % 4]);
    }
  } else if (id === 't_petal') {
    for (let i = 0; i < 7; i++) {
      const k = i / 6, px = 0.18 + k * 0.64 + Math.sin(i * 1.9) * 0.05, py = 0.78 - k * 0.52 + Math.cos(i * 2.7) * 0.05;
      ctx.save(); ctx.translate(px, py); ctx.rotate(i * 1.1 + t * 0.002);
      const p = new Path2D(); p.moveTo(-0.06, 0); p.quadraticCurveTo(0, -0.05, 0.06, 0); p.quadraticCurveTo(0.03, 0.03, 0, 0.012); p.quadraticCurveTo(-0.03, 0.035, -0.06, 0);
      part(ctx, p, i % 2 ? '#ffb7d0' : '#ffd4e3', 0.012);
      ctx.restore();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ powerups
export function drawPowerup(ctx: Ctx, type: ItemType, x: number, y: number, size: number, timeMs = 0): void {
  const k = pxScale(ctx);
  const spr = powerupSprite(type, size * k);
  const b = Math.sin(timeMs * 0.004) * size * 0.03;
  ctx.drawImage(spr, x, y + b, size, size);
}

// ------------------------------------------------------------------ map thumbnail
export function drawMapThumb(ctx: Ctx, mapId: string, x: number, y: number, w: number, h: number): void {
  const map = MAPS.find(m => m.id === mapId) ?? MAPS[0];
  const th = themeOf(map.theme);
  const rows = map.layout, gh = rows.length, gw = rows[0].length;
  ctx.save();
  const r = Math.min(w, h) * 0.08;
  const frame = rrPath(x, y, w, h, r);
  ctx.fillStyle = linGrad(ctx, x, y, x + w, y + h, th.rim, 0.25, 0.2);
  ctx.fill(frame);
  const pad = Math.min(w, h) * 0.06;
  const cs = Math.min((w - pad * 2) / gw, (h - pad * 2) / gh);
  const bx = x + (w - cs * gw) / 2, by = y + (h - cs * gh) / 2;
  ctx.fillStyle = darken(th.rim, 0.35); ctx.fillRect(bx - 1, by - 1, cs * gw + 2, cs * gh + 2);
  const wallTop: Record<string, string> = { meadow: '#c7c1dc', candy: '#9b5a3c', frost: '#8fb2ea', temple: '#8d978a' };
  const wallSide: Record<string, string> = { meadow: '#8f87b0', candy: '#6e3b27', frost: '#4a6fbd', temple: '#5f6a5e' };
  const crate: Record<string, string> = { meadow: '#f0a35a', candy: '#ff8fc0', frost: '#a9e0f7', temple: '#ec9f63' };
  const bush: Record<string, string> = { meadow: '#3fae4f', candy: '#ffb3d9', frost: '#2f9c8a', temple: '#2f8f55' };
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const ch = rows[j][i];
    const px = bx + i * cs, py = by + j * cs;
    ctx.fillStyle = (i + j) % 2 ? th.floorB : th.floorA;
    ctx.fillRect(px, py, cs + 0.5, cs + 0.5);
  }
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const ch = rows[j][i];
    const px = bx + i * cs, py = by + j * cs;
    const g = Math.max(0.5, cs * 0.08);
    if (ch === '#') {
      ctx.fillStyle = rgba(th.shadow, 0.3); ctx.fillRect(px + g * 2, py + g * 2, cs, cs);
      ctx.fillStyle = wallSide[th.id]; ctx.fillRect(px + g * 0.5, py + g * 0.5, cs - g, cs - g * 0.5);
      ctx.fillStyle = wallTop[th.id]; ctx.fillRect(px + g * 0.5, py + g * 0.5 - cs * 0.15, cs - g, cs * 0.8);
    } else if (ch === 'x') {
      // crates are softened toward the floor so the wall structure reads first
      const cc = mix(crate[th.id], th.floorA, 0.35);
      ctx.fillStyle = mix(cc, th.floorB, 0.3); ctx.fillRect(px + g * 1.5, py + g * 2.5, cs - g * 3, cs - g * 3);
      ctx.fillStyle = cc; ctx.fillRect(px + g * 1.5, py + g * 1.5, cs - g * 3, cs - g * 4);
    } else if (ch === '*') {
      ctx.fillStyle = bush[th.id]; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(px + cs * 0.4, py + cs * 0.38, cs * 0.14, 0, Math.PI * 2); ctx.fill();
    } else if (ch >= '1' && ch <= '8') {
      ctx.fillStyle = ['#ff5a5f', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'][+ch - 1];
      ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, cs * 0.1); ctx.stroke();
    }
  }
  ctx.strokeStyle = PLUM; ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.025); ctx.stroke(frame);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill(rrPath(x + r * 0.5, y + r * 0.3, w - r, h * 0.12, r * 0.6));
  ctx.restore();
}

// ------------------------------------------------------------------ logo
const logoCache = new Map<string, { c: HTMLCanvasElement; w: number; h: number }>();
function buildLogo(text: string, H: number): { c: HTMLCanvasElement; w: number; h: number } {
  const key = text + '|' + H;
  const hit = logoCache.get(key);
  if (hit) return hit;
  const fs = H * 0.62;
  const font = `900 ${fs}px ${FONT}`;
  const m = ctx2d(mkCanvas(4, 4)); m.font = font;
  const letters = [...text];
  const withHeart = text.includes('MaiChin');
  // word gaps get real breathing room; in the dedication logo the gap holds a little heart
  const adv = letters.map(ch => ch === ' ' ? fs * (withHeart ? 0.52 : 0.3) : m.measureText(ch).width * 0.93);
  const tw = adv.reduce((a, b) => a + b, 0);
  const ow = fs * 0.13;
  const bombR = H * 0.27;
  const W = Math.ceil(tw + ow * 4 + bombR * 2.3 + H * 0.2);
  const c = mkCanvas(W, H * 1.25);
  const x = ctx2d(c);
  const baseY = H * 0.68;
  const startX = ow * 2 + H * 0.05;
  const cols = ['#ffd84a', '#ff8a5b', '#ff6fb5', '#b38cff', '#5fc8ff', '#43d39e'];
  const pos: { ch: string; x: number; y: number; r: number; col: string }[] = [];
  let cx = startX;
  letters.forEach((ch, i) => {
    const wv = Math.sin(i * 1.15) * H * 0.045;
    const rot = Math.sin(i * 1.7 + 0.5) * 0.07;
    pos.push({ ch, x: cx + adv[i] / 2, y: baseY + wv, r: rot, col: cols[i % cols.length] });
    cx += adv[i];
  });
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.miterLimit = 2;
  const each = (fn: (p: typeof pos[0]) => void) => { for (const p of pos) { if (p.ch === ' ') continue; x.save(); x.translate(p.x, p.y); x.rotate(p.r); fn(p); x.restore(); } };
  // outer white rim + plum outline + extrusion
  each(p => { x.strokeStyle = '#ffffff'; x.lineWidth = ow * 3.4; x.strokeText(p.ch, 0, fs * 0.09); });
  each(p => { x.strokeStyle = PLUM; x.fillStyle = PLUM; x.lineWidth = ow * 2; for (let d = fs * 0.12; d >= 0; d -= 1) { x.strokeText(p.ch, 0, d); } x.fillText(p.ch, 0, fs * 0.12); });
  // per-letter colour body
  each(p => {
    x.fillStyle = darken(p.col, 0.3);
    x.fillText(p.ch, 0, fs * 0.05);
    const g = x.createLinearGradient(0, -fs * 0.75, 0, fs * 0.05);
    g.addColorStop(0, lighten(p.col, 0.55)); g.addColorStop(0.5, p.col); g.addColorStop(1, darken(p.col, 0.08));
    x.fillStyle = g;
    x.fillText(p.ch, 0, 0);
  });
  // gloss on each letter (draw on a temp canvas clipped by glyph)
  const gl = mkCanvas(c.width, c.height); const gx = ctx2d(gl);
  gx.font = font; gx.textAlign = 'center'; gx.textBaseline = 'alphabetic';
  for (const p of pos) { gx.save(); gx.translate(p.x, p.y); gx.rotate(p.r); gx.fillStyle = '#000'; gx.fillText(p.ch, 0, 0); gx.restore(); }
  gx.globalCompositeOperation = 'source-in';
  const gg = gx.createLinearGradient(0, baseY - fs * 0.78, 0, baseY - fs * 0.3);
  gg.addColorStop(0, 'rgba(255,255,255,0.75)'); gg.addColorStop(1, 'rgba(255,255,255,0.0)');
  gx.fillStyle = gg; gx.fillRect(0, 0, gl.width, gl.height);
  x.drawImage(gl, 0, 0);
  // little white sheen dots
  each(p => { x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.ellipse(-fs * 0.13, -fs * 0.52, fs * 0.05, fs * 0.03, -0.6, 0, Math.PI * 2); x.fill(); void p; });
  // tiny heart in the word gap (a gift for MaiChin)
  if (withHeart) {
    const sp = pos.find(p => p.ch === ' ');
    if (sp) {
      const hr = fs * 0.18;
      const hx = sp.x, hy = baseY - fs * 0.38;
      x.save(); x.translate(hx, hy); x.rotate(-0.16);
      const hp = new Path2D();
      hp.moveTo(0, hr * 0.95);
      hp.bezierCurveTo(-hr * 1.5, -hr * 0.05, -hr * 0.8, -hr * 1.25, 0, -hr * 0.45);
      hp.bezierCurveTo(hr * 0.8, -hr * 1.25, hr * 1.5, -hr * 0.05, 0, hr * 0.95);
      hp.closePath();
      x.lineJoin = 'round';
      x.strokeStyle = '#ffffff'; x.lineWidth = ow * 2.6; x.stroke(hp);
      x.strokeStyle = PLUM; x.lineWidth = ow * 1.3; x.stroke(hp);
      const hg = x.createLinearGradient(0, -hr, 0, hr);
      hg.addColorStop(0, '#ff9fc6'); hg.addColorStop(0.6, '#ff4f8b'); hg.addColorStop(1, '#e0306e');
      x.fillStyle = hg; x.fill(hp);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.ellipse(-hr * 0.42, -hr * 0.42, hr * 0.22, hr * 0.13, -0.7, 0, Math.PI * 2); x.fill();
      x.restore();
      sparkle(x, hx + hr * 1.15, hy - hr * 1.1, hr * 0.5, '#fff3b0');
    }
  }
  // jelly bomb motif after the word
  const bx = startX + tw + bombR * 1.15, by = baseY - fs * 0.32;
  x.save(); x.translate(bx, by + bombR * 1.05); x.rotate(0.18); x.scale(bombR / 0.33, bombR / 0.33);
  // white rim behind the bomb
  x.save(); x.strokeStyle = '#ffffff'; x.lineWidth = 0.16; x.stroke(ellPath(0, -0.34, 0.34, 0.33)); x.restore();
  drawBombBody(x, 'b_classic');
  // fuse + spark
  x.lineCap = 'round'; x.strokeStyle = PLUM; x.lineWidth = 0.07; x.beginPath(); x.moveTo(0, -0.71); x.quadraticCurveTo(0.02, -0.86, 0.15, -0.9); x.stroke();
  x.strokeStyle = '#f2d9b0'; x.lineWidth = 0.035; x.stroke();
  const sg = x.createRadialGradient(0.15, -0.9, 0, 0.15, -0.9, 0.22);
  sg.addColorStop(0, 'rgba(255,255,220,1)'); sg.addColorStop(0.3, 'rgba(255,200,80,0.85)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
  x.fillStyle = sg; x.fill(circPath(0.15, -0.9, 0.22));
  x.fillStyle = '#ffffff'; x.fill(starPath(0.15, -0.9, 0.1, 0.03, 4, 0.3));
  x.restore();
  // bubbles around
  const bubbles: [number, number, number][] = [[startX - ow, baseY - fs * 0.85, H * 0.07], [startX + tw * 0.32, baseY - fs * 0.98, H * 0.045], [startX + tw * 0.7, baseY + fs * 0.25, H * 0.05], [bx + bombR * 1.05, by - bombR * 0.9, H * 0.05]];
  for (const [bx2, by2, r] of bubbles) {
    x.strokeStyle = PLUM; x.lineWidth = r * 0.45; x.stroke(circPath(bx2, by2, r));
    x.fillStyle = ballGrad(x, bx2, by2, r, '#bff4ff', 0.6, 0.1); x.fill(circPath(bx2, by2, r));
    x.fillStyle = '#ffffff'; x.fill(circPath(bx2 - r * 0.35, by2 - r * 0.35, r * 0.28));
  }
  sparkle(x, startX + tw * 0.55, baseY - fs * 0.92, H * 0.06, '#ffffff');
  sparkle(x, startX + tw * 0.12, baseY + fs * 0.2, H * 0.045, '#fff3b0');
  const res = { c, w: c.width, h: c.height };
  if (logoCache.size > 20) logoCache.clear();
  logoCache.set(key, res);
  return res;
}
/** Game logo fitted into (x, y, w, h). `text` lets the working name be swapped later. */
export function drawLogo(ctx: Ctx, x: number, y: number, w: number, h: number, timeMs = 0, text = 'Boom MaiChin'): void {
  const k = pxScale(ctx);
  // build at a resolution that fits the box
  let H = Math.round(h * k * 0.8);
  let L = buildLogo(text, H);
  const fit = Math.min((w * k) / L.w, (h * k) / L.h);
  if (Math.abs(fit - 1) > 0.05) { H = Math.max(16, Math.round(H * fit)); L = buildLogo(text, H); }
  const dw = L.w / k, dh = L.h / k;
  const bob = Math.sin(timeMs * 0.002) * h * 0.015;
  const sq = 1 + Math.sin(timeMs * 0.004) * 0.008;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + bob);
  ctx.scale(sq, 2 - sq);
  ctx.drawImage(L.c, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

// ------------------------------------------------------------------ currency & badges
export function drawGem(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.scale(size, size);
  const top = -0.3, mid = -0.08, bot = 0.4, wT = 0.22, wM = 0.42;
  const out = new Path2D();
  out.moveTo(-wT, top); out.lineTo(wT, top); out.lineTo(wM, mid); out.lineTo(0, bot); out.lineTo(-wM, mid); out.closePath();
  ctx.lineJoin = 'round';
  part(ctx, out, '#ff4f9a', 0.05);
  const facet = (pts: [number, number][], col: string) => { const p = new Path2D(); pts.forEach(([a, b], i) => i ? p.lineTo(a, b) : p.moveTo(a, b)); p.closePath(); ctx.fillStyle = col; ctx.fill(p); };
  facet([[-wT, top], [wT, top], [0.1, mid], [-0.1, mid]], '#ffb3d6');
  facet([[-wT, top], [-0.1, mid], [-wM, mid]], '#ff86bd');
  facet([[wT, top], [wM, mid], [0.1, mid]], '#ff5fa8');
  facet([[-wM, mid], [-0.1, mid], [0, bot]], '#ff5fa8');
  facet([[-0.1, mid], [0.1, mid], [0, bot]], '#ff2f86');
  facet([[0.1, mid], [wM, mid], [0, bot]], '#d61f6f');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.02;
  ctx.beginPath(); ctx.moveTo(-wM, mid); ctx.lineTo(wM, mid); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(ellPath(-0.12, -0.2, 0.08, 0.035, -0.3));
  sparkle(ctx, 0.3, -0.32, 0.1, '#ffffff');
  ctx.restore();
}

export function drawCoin(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.scale(size, size);
  part(ctx, ellPath(0, 0.04, 0.4, 0.4), '#d9861f', 0.05);
  part(ctx, circPath(0, 0, 0.4), ballGrad(ctx, 0, 0, 0.4, '#ffc93c', 0.45, 0.25), 0);
  ctx.strokeStyle = rgba('#b5671a', 0.8); ctx.lineWidth = 0.035; ctx.stroke(circPath(0, 0, 0.3));
  const st = starPath(0, 0.01, 0.17, 0.075);
  ctx.fillStyle = '#e59a28'; ctx.fill(st);
  ctx.save(); ctx.translate(-0.012, -0.015); ctx.fillStyle = '#fff1a8'; ctx.fill(st); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(ellPath(-0.18, -0.2, 0.1, 0.05, -0.7));
  ctx.restore();
}

export function drawVipBadge(ctx: Ctx, tier: number, x: number, y: number, size: number): void {
  const t = Math.max(1, Math.min(3, Math.round(tier)));
  const metal = [['#e0955a', '#a85a2a', '#ffd2a8'], ['#cfd8e8', '#8592ad', '#ffffff'], ['#ffd84a', '#d99a1f', '#fff6c0']][t - 1];
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.scale(size, size);
  // ribbons
  for (const s of [-1, 1]) {
    const r = new Path2D(); r.moveTo(s * 0.08, 0.15); r.lineTo(s * 0.26, 0.46); r.lineTo(s * 0.18, 0.42); r.lineTo(s * 0.14, 0.5); r.lineTo(s * 0.0, 0.2); r.closePath();
    part(ctx, r, s < 0 ? '#ff5a7a' : '#e03e60', 0.03);
  }
  // shield crest
  const sh = new Path2D();
  sh.moveTo(0, -0.42); sh.quadraticCurveTo(0.2, -0.33, 0.36, -0.34); sh.quadraticCurveTo(0.38, 0.12, 0, 0.36); sh.quadraticCurveTo(-0.38, 0.12, -0.36, -0.34); sh.quadraticCurveTo(-0.2, -0.33, 0, -0.42); sh.closePath();
  part(ctx, sh, linGrad(ctx, -0.36, -0.42, 0.36, 0.36, metal[0], 0.35, 0.3), 0.04);
  const inner = new Path2D();
  inner.moveTo(0, -0.33); inner.quadraticCurveTo(0.15, -0.26, 0.27, -0.27); inner.quadraticCurveTo(0.28, 0.08, 0, 0.26); inner.quadraticCurveTo(-0.28, 0.08, -0.27, -0.27); inner.quadraticCurveTo(-0.15, -0.26, 0, -0.33); inner.closePath();
  ctx.fillStyle = linGrad(ctx, 0.3, 0.3, -0.3, -0.3, metal[1], 0.15, 0.2); ctx.fill(inner);
  ctx.strokeStyle = rgba(metal[2], 0.7); ctx.lineWidth = 0.02; ctx.stroke(inner);
  // gloss
  ctx.save(); ctx.clip(sh); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill(ellPath(-0.12, -0.25, 0.25, 0.12, -0.4)); ctx.restore();
  // VIP lettering
  ctx.font = `900 0.2px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 0.06; ctx.strokeStyle = PLUM; ctx.strokeText('VIP', 0, -0.02);
  ctx.fillStyle = '#ffffff'; ctx.fillText('VIP', 0, -0.02);
  // tier stars
  for (let i = 0; i < t; i++) {
    const sx = (i - (t - 1) / 2) * 0.13;
    part(ctx, starPath(sx, 0.16, 0.06, 0.026), '#fff3b0', 0.02);
  }
  // crown on top for gold
  if (t === 3) {
    const cr = new Path2D(); cr.moveTo(-0.12, -0.4); cr.lineTo(-0.14, -0.52); cr.lineTo(-0.06, -0.46); cr.lineTo(0, -0.56); cr.lineTo(0.06, -0.46); cr.lineTo(0.14, -0.52); cr.lineTo(0.12, -0.4); cr.closePath();
    part(ctx, cr, '#ffd84a', 0.025);
  }
  sparkle(ctx, 0.3, -0.36, 0.08, '#ffffff');
  ctx.restore();
}

export { blobPath, lighten };
