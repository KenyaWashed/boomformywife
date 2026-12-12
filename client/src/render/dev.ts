// Art dev / visual QA page. Open /art-dev.html?view=gallery|chars|ui|fx|scene|overlay
//   ?view=scene&theme=candy&t=1200   (t = scene time in ms; omit for live animation)
//   ?view=overlay&kind=countdown|go|hurry|win|lose|draw&theme=frost
//   ?view=chars&px=96
import type { FlameView, GameView, ItemView, Look, PlayerView } from '../../../shared/types';
import { ItemType, Tile } from '../../../shared/types';
import { BOMB_FUSE, COUNTDOWN, FLAME_TIME, TRAP_TIME } from '../../../shared/constants';
import { ALL_ITEMS, MAPS } from '../../../shared/catalog';
import { createRenderer, art } from './index';
import { CHAR_IDS, charSprite } from './characters';
import { drawFlames } from './fx';
import { bombSprite, BOMB_OY, BOMB_SPR, drawDangerHalo, drawDangerRing, drawFuse } from './props';
import { FONT } from './util';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'gallery';
const theme = q.get('theme') ?? 'meadow';
const tParam = q.get('t');
const dpr = +(q.get('dpr') ?? (window.devicePixelRatio || 1));

const cv = document.createElement('canvas');
if (q.get('cpu')) cv.getContext('2d', { willReadFrequently: true }); // dev: force a CPU-raster canvas
if (q.get('prof')) {
  // dev-only profiler: forces a raster flush after each renderer section and sums the time
  const acc: Record<string, number> = {}; let last = 0, frames = 0;
  (globalThis as { __artProf?: (k: string) => void }).__artProf = (k: string) => {
    cv.getContext('2d')!.getImageData(0, 0, 1, 1);
    const n = performance.now();
    if (k === 'start') frames++; else acc[k] = (acc[k] ?? 0) + n - last;
    last = n;
  };
  (globalThis as { __artProfDump?: () => string }).__artProfDump = () => JSON.stringify({ frames, ms: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, Math.round(v / Math.max(1, frames))])) });
}
document.body.appendChild(cv);
function fit(): CanvasRenderingContext2D {
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  const c = cv.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return c;
}

function label(c: CanvasRenderingContext2D, s: string, x: number, y: number, size = 14): void {
  c.font = `800 ${size}px ${FONT}`; c.fillStyle = '#2a1b3d'; c.textAlign = 'left'; c.textBaseline = 'top';
  c.fillText(s, x, y);
}
function paper(c: CanvasRenderingContext2D): void {
  const g = c.createLinearGradient(0, 0, 0, innerHeight);
  g.addColorStop(0, '#fff7e8'); g.addColorStop(1, '#ffe9cf');
  c.fillStyle = g; c.fillRect(0, 0, innerWidth, innerHeight);
}

const LOOKS: Look[] = [
  { char: 'kiko', outfit: 'o_basic', hat: 'h_none', bombSkin: 'b_classic', trail: 't_spark', color: 0 },
  { char: 'bao', outfit: 'o_sailor', hat: 'h_none', bombSkin: 'b_melon', trail: 't_dust', color: 1 },
  { char: 'mint', outfit: 'o_hoodie', hat: 'h_flower', bombSkin: 'b_star', trail: 't_petal', color: 2 },
  { char: 'tofu', outfit: 'o_basic', hat: 'h_crown', bombSkin: 'b_lantern', trail: 't_none', color: 3 },
  { char: 'rex', outfit: 'o_astro', hat: 'h_cap', bombSkin: 'b_classic', trail: 't_dust', color: 4 },
  { char: 'luna', outfit: 'o_aodai', hat: 'h_halo', bombSkin: 'b_star', trail: 't_petal', color: 5 },
];

// ------------------------------------------------------------------ galleries
function chars(): void {
  const c = fit(); paper(c);
  const px = +(q.get('px') ?? 72);
  let y = 10;
  for (let i = 0; i < CHAR_IDS.length; i++) {
    const look = { ...LOOKS[i], char: CHAR_IDS[i] };
    let x = 10;
    label(c, CHAR_IDS[i], x, y);
    for (const dir of [2, 1, 0, 3] as const) {
      for (const walk of [-1, 0, 1, 2, 3]) {
        const s = charSprite(look, { dir, walk }, px * dpr);
        c.drawImage(s, x, y + 6, s.width / dpr, s.height / dpr);
        x += px * 0.82;
      }
      x += px * 0.25;
    }
    const s1 = charSprite(look, { dir: 2, walk: -1, mood: 1 }, px * dpr); c.drawImage(s1, x, y + 6, s1.width / dpr, s1.height / dpr); x += px * 0.82;
    const s2 = charSprite(look, { dir: 2, walk: -1, mood: 2 }, px * dpr); c.drawImage(s2, x, y + 6, s2.width / dpr, s2.height / dpr); x += px * 0.82;
    const s3 = charSprite(look, { dir: 2, walk: -1, blink: true }, px * dpr); c.drawImage(s3, x, y + 6, s3.width / dpr, s3.height / dpr);
    y += px * 1.55;
  }
}

function ui(time: number): void {
  const c = fit(); paper(c);
  art.drawLogo(c, 20, 10, 560, 170, time);
  art.drawLogo(c, 620, 40, 280, 90, time, 'Bùm Bùm');
  let x = 20, y = 200;
  label(c, 'Coins / gems / VIP', x, y);
  art.drawCoin(c, x, y + 20, 48); art.drawGem(c, x + 56, y + 20, 48);
  for (let t = 1; t <= 3; t++) art.drawVipBadge(c, t, x + 60 + t * 64, y + 16, 60);
  art.drawCoin(c, x + 330, y + 30, 22); art.drawGem(c, x + 356, y + 30, 22);
  label(c, 'Power-ups', 480, y);
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((t, i) => art.drawPowerup(c, t as ItemType, 480 + i * 58, y + 22, 52, time));
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((t, i) => art.drawPowerup(c, t as ItemType, 480 + i * 30, y + 80, 26, time));
  y = 320;
  label(c, 'Maps', x, y);
  MAPS.forEach((m, i) => art.drawMapThumb(c, m.id, x + i * 200, y + 20, 188, 162));
  y = 520;
  label(c, 'Catalog', x, y);
  ALL_ITEMS.forEach((it, i) => {
    const cx = x + (i % 12) * 96, cy = y + 20 + Math.floor(i / 12) * 112;
    c.fillStyle = '#ffffff'; c.strokeStyle = '#e8cfae'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(cx, cy, 88, 104, 14); c.fill(); c.stroke();
    art.drawCatalogItem(c, it, cx + 4, cy + 2, 80, time);
    c.font = `700 10px ${FONT}`; c.fillStyle = '#2a1b3d'; c.textAlign = 'center'; c.fillText(it.name, cx + 44, cy + 92);
  });
  // portraits
  y = 790;
  label(c, 'Portraits (drawCharacter)', x, y);
  LOOKS.forEach((l, i) => { art.drawCharacter(c, l, x + i * 90, y + 18, 84, { happy: i % 2 === 0 }); art.drawCharacter(c, l, x + 560 + i * 44, y + 40, 40, { dir: 1 }); });
}

function fxGallery(time: number): void {
  const c = fit(); paper(c);
  const T = 56;
  label(c, 'Bombs (fresh → about to blow)', 20, 10);
  ['b_classic', 'b_melon', 'b_star', 'b_lantern'].forEach((skin, i) => {
    for (let k = 0; k < 4; k++) {
      const u = k / 3;
      const x = 46 + (i * 4 + k) * T * 1.25, y = 40 + T;
      c.save(); c.translate(x, y); c.scale(T, T);
      const ph = time * 0.006 * (1 + u * 3);
      drawDangerRing(c, 0, -0.14, u, ph);
      drawDangerHalo(c, 0, 0, u, ph);
      const s = bombSprite(skin, T * dpr);
      c.drawImage(s, -BOMB_SPR / 2, -BOMB_OY, s.width / (T * dpr), s.height / (T * dpr));
      drawFuse(c, skin, u, time + k * 100);
      c.restore();
    }
  });
  label(c, 'Water blast over time', 20, 140);
  const frames = 6;
  const bs = Math.min(T * 0.95, (innerWidth - 40) / (frames * 5.4));
  for (let k = 0; k < frames; k++) {
    const age = (k / (frames - 1)) * FLAME_TIME * 0.95 + 0.5;
    c.save(); c.translate(20 + k * bs * 5.4, 170); c.scale(bs, bs);
    c.fillStyle = '#a3dc6e'; c.fillRect(0, 0, 5, 5);
    const fl = blast(2, 2, 2, () => false, 5, 5).map(f => ({ f, age }));
    drawFlames(c, fl, FLAME_TIME, time + k * 37);
    c.restore();
  }
  const by = 170 + bs * 5 + 20;
  label(c, 'Trapped bubble (full → about to pop), shield, invulnerable', 20, by);
  const fr = [1, 0.7, 0.45, 0.25, 0.08];
  while (miniBoards.length < fr.length + 2) {
    const cv2 = document.createElement('canvas');
    const r = createRenderer(cv2); r.setMyId(null); r.resize(170, 200, dpr);
    miniBoards.push({ cv: cv2, r });
  }
  miniBoards.forEach((m, k) => {
    m.r.render(null, miniView(k, k < fr.length ? fr[k] : 1), 1, [], time);
    c.drawImage(m.cv, 20 + k * 176, by + 24, 170, 200);
  });
}
const miniBoards: { cv: HTMLCanvasElement; r: ReturnType<typeof createRenderer> }[] = [];
function miniView(k: number, frac: number): GameView {
  const look = LOOKS[k % LOOKS.length];
  const p: PlayerView = { id: 'b' + k, name: '', team: k, x: 0.5, y: 0.5, dir: 2, moving: false, state: k < 5 ? 'trapped' : 'alive', trapT: Math.max(1, Math.round(TRAP_TIME * frac)), invulnT: k === 6 ? 30 : 0, shieldT: k === 5 ? 40 : 0, speed: 0, bombs: 1, range: 1, kick: false, needles: 0, shields: 0, curse: 0, curseT: 0, look, bot: true, kills: 0, rescues: 0 };
  const flames: FlameView[] = k === 3 || k === 4 ? [{ x: 0, y: 0, t: FLAME_TIME - 6, kind: 'center' }] : [];
  return { tick: COUNTDOWN + 100, phase: 'playing', timeLeft: 1000, mapId: 'meadow', theme: 'meadow', w: 1, h: 1, grid: [Tile.Empty], players: [p], bombs: [], flames, items: [], suddenDeath: false };
}

// ------------------------------------------------------------------ mock scene
function blast(cx: number, cy: number, r: number, blocked: (x: number, y: number) => boolean, w: number, h: number): FlameView[] {
  const out: FlameView[] = [{ x: cx, y: cy, t: 0, kind: 'center' }];
  const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
  for (let d = 0; d < 4; d++) {
    let len = 0;
    for (let k = 1; k <= r; k++) { const x = cx + dx[d] * k, y = cy + dy[d] * k; if (x < 0 || y < 0 || x >= w || y >= h || blocked(x, y)) break; len = k; }
    for (let k = 1; k <= len; k++) out.push({ x: cx + dx[d] * k, y: cy + dy[d] * k, t: 0, kind: k === len ? (`end-${d}` as FlameView['kind']) : d % 2 ? 'h' : 'v' });
  }
  return out;
}

function baseGrid(mapId: string): number[] {
  const m = MAPS.find(mm => mm.id === mapId) ?? MAPS[0];
  const g: number[] = [];
  m.layout.forEach((row, j) => [...row].forEach((ch, i) => {
    let t = ch === '#' ? Tile.Wall : ch === 'x' ? Tile.Crate : ch === '*' ? Tile.Bush : Tile.Empty;
    // mid-match: many crates already broken
    if (t === Tile.Crate && ((i * 7 + j * 11) % 10) < 5) t = Tile.Empty;
    g.push(t);
  }));
  return g;
}

function sceneView(mapId: string, th: string, ms: number): GameView {
  const tick = Math.floor(ms / (1000 / 30));
  const w = 15, h = 13;
  const grid = baseGrid(mapId);
  const at = (x: number, y: number) => grid[y * w + x];
  const set = (x: number, y: number, t: Tile) => { grid[y * w + x] = t; };
  const clear = (x: number, y: number) => { if (at(x, y) !== Tile.Wall) set(x, y, Tile.Empty); };
  // corridors used by the actors
  for (let x = 1; x <= 6; x++) clear(x, 0);
  for (let x = 8; x <= 13; x++) clear(x, 12);
  for (let y = 2; y <= 6; y++) clear(0, y);
  for (let x = 3; x <= 11; x++) clear(x, 6);
  for (let y = 4; y <= 8; y++) clear(7, y);
  clear(4, 4); clear(10, 8); clear(12, 4); clear(2, 10); clear(5, 2); clear(5, 3); clear(9, 10); clear(11, 2); clear(12, 2);
  set(13, 4, Tile.Bush); set(2, 8, Tile.Bush);
  const players: PlayerView[] = [];
  const P = (id: string, name: string, team: number, look: Look, x: number, y: number, dir: 0 | 1 | 2 | 3, moving: boolean, extra: Partial<PlayerView> = {}) =>
    players.push({ id, name, team, x, y, dir, moving, state: 'alive', trapT: 0, invulnT: 0, shieldT: 0, speed: 0, bombs: 1, range: 1, kick: false, needles: 0, shields: 0, curse: 0, curseT: 0, look, bot: true, kills: 0, rescues: 0, ...extra });
  const s = ms / 1000;
  // me: walking back and forth along the top row
  const px = 1.5 + 2.5 + 2.5 * Math.sin(s * 1.1);
  P('me', 'Khang', 0, LOOKS[0], px, 0.5, Math.cos(s * 1.1) > 0 ? 1 : 3, true);
  P('p2', 'Bé Bảo', 1, LOOKS[1], 3.5 + 3 * ((s * 0.35) % 1), 6.5, 1, true);
  P('p3', 'Mint', 2, LOOKS[2], 7.5, 4.5 + 3 * Math.abs(Math.sin(s * 0.6)), Math.cos(s * 0.6) > 0 ? 2 : 0, true);
  P('p4', 'Tofu', 3, LOOKS[3], 10.5, 8.5, 2, false, { state: 'trapped', trapT: Math.max(1, TRAP_TIME - (tick % TRAP_TIME)) });
  P('p5', 'Rex', 4, LOOKS[4], 12.5, 2.5, 3, false, { shieldT: 40 });
  P('p6', 'Luna', 5, LOOKS[5], 9.5, 12.5, 0, false, { invulnT: 30 });
  P('p7', 'Ẩn nấp', 6, { ...LOOKS[2], char: 'kiko', color: 6 }, 13.5, 4.5, 2, false);
  // bombs on a 3.2 s loop
  const bombs = [];
  const flames: FlameView[] = [];
  const loopT = FLAME_TIME + BOMB_FUSE;
  const bombsDef = [{ x: 5, y: 2, r: 2, off: 0, skin: 'b_classic' }, { x: 4, y: 4, r: 3, off: 30, skin: 'b_melon' }, { x: 11, y: 6, r: 3, off: 55, skin: 'b_star' }, { x: 2, y: 10, r: 2, off: 15, skin: 'b_lantern' }, { x: 9, y: 10, r: 2, off: 70, skin: 'b_classic' }];
  let id = 1;
  for (const b of bombsDef) {
    const k = (tick + b.off) % loopT;
    if (k < BOMB_FUSE) bombs.push({ id: id++, owner: 'me', x: b.x + 0.5, y: b.y + 0.5, fuse: BOMB_FUSE - k, range: b.r, sliding: -1 as const, skin: b.skin });
    else {
      const ft = FLAME_TIME - (k - BOMB_FUSE);
      for (const f of blast(b.x, b.y, b.r, (x, y) => at(x, y) === Tile.Wall || at(x, y) === Tile.Crate || at(x, y) === Tile.Block, w, h)) flames.push({ ...f, t: ft });
    }
  }
  // a big blast that is always mid-way for screenshots
  if (!q.has('noblast')) {
    const k = (tick + 9) % (FLAME_TIME + 18);
    if (k < FLAME_TIME) for (const f of blast(7, 6, 4, (x, y) => at(x, y) === Tile.Wall || at(x, y) === Tile.Crate, w, h)) flames.push({ ...f, t: FLAME_TIME - k });
  }
  const items: ItemView[] = [
    { x: 1, y: 2, type: ItemType.Bomb }, { x: 3, y: 0, type: ItemType.Fire }, { x: 0, y: 4, type: ItemType.Speed }, { x: 12, y: 12, type: ItemType.Kick },
    { x: 6, y: 0, type: ItemType.Needle }, { x: 11, y: 12, type: ItemType.Shield }, { x: 5, y: 6, type: ItemType.MaxFire }, { x: 12, y: 4, type: ItemType.Curse },
  ].filter(it => at(it.x, it.y) !== Tile.Wall).map(it => (set(it.x, it.y, at(it.x, it.y) === Tile.Crate ? Tile.Empty : at(it.x, it.y)), it));
  // sudden death blocks along the bottom row
  const sd = q.has('sudden');
  if (sd) { const n = Math.min(12, Math.floor(s * 3)); for (let k = 0; k < n; k++) set(k, 12, Tile.Block); }
  return { tick: COUNTDOWN + tick, phase: 'playing', timeLeft: 1000, mapId, theme: th, w, h, grid, players, bombs, flames, items, suddenDeath: sd };
}

function scene(): void {
  const mapId = q.get('map') ?? (MAPS.find(m => m.theme === theme)?.id ?? 'meadow');
  const th = q.get('theme') ?? (MAPS.find(m => m.id === mapId)?.theme ?? 'meadow');
  const r = createRenderer(cv);
  r.setMyId(q.get('me') === 'none' ? null : 'me');
  const resize = () => r.resize(innerWidth, innerHeight, dpr);
  resize(); addEventListener('resize', resize);
  const overlay = q.get('kind');
  const frame = (ms: number, now: number) => {
    let v = sceneView(mapId, th, ms);
    const prev = sceneView(mapId, th, ms - 33.3);
    if (overlay === 'countdown') v = { ...v, phase: 'countdown', tick: Math.floor((ms % 3000) / 33.3) };
    if (overlay === 'win' || overlay === 'lose' || overlay === 'draw') v = { ...v, phase: 'ended', result: { winnerTeam: overlay === 'draw' ? -1 : overlay === 'win' ? 0 : 1, placements: [] } };
    if (overlay === 'hurry') v = { ...v, suddenDeath: true };
    r.render(prev, v, (ms % 33.3) / 33.3, [], now);
  };
  if (tParam !== null) {
    const T0 = +tParam;
    // replay the last 1.6 s so particles and transitions exist in the still
    const start = Math.max(0, T0 - 1600);
    for (let ms = start; ms <= T0; ms += 16.7) frame(ms, 100000 + ms);
    if (overlay === 'go') { r.render(null, { ...sceneView(mapId, th, T0), phase: 'playing' }, 0, [{ t: 'go' }], 100000 + T0 - 250); r.render(null, sceneView(mapId, th, T0), 0, [], 100000 + T0); }
    return;
  }
  const t0 = performance.now();
  let fired = false;
  const loop = (now: number) => {
    const ms = now - t0;
    if (overlay === 'go' && !fired) { fired = true; r.render(null, sceneView(mapId, th, ms), 0, [{ t: 'go' }], now); }
    frame(ms, now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function gallery(time: number): void {
  const c = fit(); paper(c);
  const px = 64;
  label(c, 'Characters', 16, 8, 16);
  CHAR_IDS.forEach((id, i) => {
    for (const [k, dir] of ([2, 1, 0, 3] as const).entries()) {
      const s = charSprite({ ...LOOKS[i], char: id }, { dir, walk: Math.floor(time / 120) % 4 }, px * dpr);
      c.drawImage(s, 16 + i * 220 + k * 52, 30, s.width / dpr, s.height / dpr);
    }
  });
  // bubble + bomb + blast mini preview using the real renderer on an offscreen board
  art.drawLogo(c, 16, 160, 420, 130, time);
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((t, i) => art.drawPowerup(c, t as ItemType, 460 + i * 56, 200, 50, time));
  MAPS.forEach((m, i) => art.drawMapThumb(c, m.id, 16 + i * 170, 310, 160, 138));
  art.drawCoin(c, 720, 330, 44); art.drawGem(c, 770, 330, 44);
  for (let t = 1; t <= 3; t++) art.drawVipBadge(c, t, 820 + t * 56, 324, 54);
  LOOKS.forEach((l, i) => art.drawCharacter(c, l, 16 + i * 92, 470, 88, { happy: true }));
  ['b_classic', 'b_melon', 'b_star', 'b_lantern'].forEach((id, i) => art.drawCatalogItem(c, ALL_ITEMS.find(it => it.id === id)!, 600 + i * 80, 480, 76, time));
}

// ------------------------------------------------------------------ boot
const fixed = tParam !== null ? +tParam : null;
const draw = (now: number) => {
  const t = fixed ?? now;
  if (view === 'chars') chars();
  else if (view === 'ui') ui(t);
  else if (view === 'fx') fxGallery(t);
  else gallery(t);
};
if (view === 'scene' || view === 'overlay') scene();
else if (fixed !== null) draw(fixed);
else { const loop = (n: number) => { draw(n); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
