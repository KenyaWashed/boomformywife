// Water blasts and pooled particles.
import type { FlameView } from '../../../shared/types';
import { PLUM, type Ctx, circPath, ellPath, hash2, rgba, easeOutBack, easeInCubic, clamp } from './util';

// ------------------------------------------------------------------ water blast
const PASSES: { w: number; col: string; dy: number; amp: number }[] = [
  { w: 1.55, col: 'rgba(120,235,255,0.22)', dy: 0.0, amp: 0.3 },  // soft glow on the ground
  { w: 1.0, col: '#1b4f9c', dy: 0.04, amp: 1 },     // dark rim / depth
  { w: 0.9, col: '#1e8fdc', dy: 0.0, amp: 1 },
  { w: 0.74, col: '#3fcdf2', dy: -0.015, amp: 0.9 },
  { w: 0.48, col: '#a8f3ff', dy: -0.03, amp: 0.7 },
  { w: 0.17, col: 'rgba(255,255,255,0.9)', dy: -0.035, amp: 0.5 },
];

export interface FlameDraw { f: FlameView; age: number } // age in ticks since the flame appeared (fractional)

function flameWidth(age: number, life: number): number {
  const p = clamp(age / life, 0, 1);
  const grow = easeOutBack(clamp(p / 0.2, 0, 1));
  const shrink = p > 0.55 ? 1 - 0.45 * easeInCubic((p - 0.55) / 0.45) : 1;
  return Math.max(0, 0.46 * grow * shrink);
}
function flameAlpha(age: number, life: number): number {
  const p = clamp(age / life, 0, 1);
  return p > 0.62 ? 1 - easeInCubic((p - 0.62) / 0.38) : 1;
}

/** Draw all flames (unit space, caller transformed to board origin, scale = tile px). */
export function drawFlames(c: Ctx, list: FlameDraw[], life: number, now: number): void {
  if (!list.length) return;
  const has = new Set<number>();
  for (const { f } of list) has.add(f.y * 1000 + f.x);
  const wob = now * 0.012;
  for (let pi = 0; pi < PASSES.length; pi++) {
    const pass = PASSES[pi];
    c.fillStyle = pass.col;
    for (const { f, age } of list) {
      const hw = flameWidth(age, life) * pass.w;
      if (hw <= 0.004) continue;
      c.globalAlpha = flameAlpha(age, life);
      const cx = f.x + 0.5, cy = f.y + 0.5 + pass.dy - 0.04;
      const amp = Math.min(0.07, hw * 0.2) * pass.amp;
      switch (f.kind) {
        case 'h': band(c, f.x - 0.03, f.x + 1.03, cy, hw, amp, wob, true); break;
        case 'v': band(c, f.y - 0.03, f.y + 1.03, cx, hw, amp, wob, false); break;
        case 'center': {
          const r = Math.max(0.002, hw * 1.45 + Math.sin(wob * 1.7) * 0.02 * Math.min(1, hw * 5));
          const lp = new Path2D();
          for (let k = 0; k <= 48; k++) {
            const a = (k / 48) * Math.PI * 2;
            const rr = r * (1 + 0.13 * Math.sin(a * 8 + wob * 0.6) * pass.amp);
            const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.96;
            if (k === 0) lp.moveTo(x, y); else lp.lineTo(x, y);
          }
          lp.closePath(); c.fill(lp);
          if (has.has(f.y * 1000 + f.x - 1)) band(c, f.x - 0.03, cx, cy, hw, amp, wob, true);
          if (has.has(f.y * 1000 + f.x + 1)) band(c, cx, f.x + 1.03, cy, hw, amp, wob, true);
          if (has.has((f.y - 1) * 1000 + f.x)) band(c, f.y - 0.03, cy, cx, hw, amp, wob, false);
          if (has.has((f.y + 1) * 1000 + f.x)) band(c, cy, f.y + 1.03, cx, hw, amp, wob, false);
          break;
        }
        default: {
          const d = +f.kind.slice(4);
          const bulb = Math.max(0.002, hw * 1.08);
          const tipX = cx + [0, 1, 0, -1][d] * 0.12, tipY = cy + [-1, 0, 1, 0][d] * 0.12;
          if (d === 1) band(c, f.x - 0.03, tipX, cy, hw, amp, wob, true);
          else if (d === 3) band(c, tipX, f.x + 1.03, cy, hw, amp, wob, true);
          else if (d === 2) band(c, f.y - 0.03, tipY, cx, hw, amp, wob, false);
          else band(c, tipY, f.y + 1.03, cx, hw, amp, wob, false);
          c.beginPath(); c.ellipse(tipX, tipY, bulb, bulb * 0.95, 0, 0, Math.PI * 2); c.fill();
        }
      }
    }
  }
  // foam & bubbles riding the water
  c.fillStyle = 'rgba(255,255,255,0.92)';
  for (const { f, age } of list) {
    const hw = flameWidth(age, life);
    if (hw < 0.05) continue;
    c.globalAlpha = flameAlpha(age, life);
    const cx = f.x + 0.5, cy = f.y + 0.46;
    const horiz = f.kind === 'h' || f.kind === 'end-1' || f.kind === 'end-3';
    const vert = f.kind === 'v' || f.kind === 'end-0' || f.kind === 'end-2';
    for (let k = 0; k < 5; k++) {
      const s = hash2(f.x * 7 + k, f.y * 13, 5);
      const ph = (s + now * 0.0016 * (0.6 + s)) % 1;
      const side = k % 2 ? 1 : -1;
      const off = side * hw * (0.62 + 0.25 * Math.sin(now * 0.01 + k));
      const along = ph - 0.5;
      const r = (0.035 + 0.04 * s) * Math.min(1, hw * 3) * (1 - Math.abs(along) * 0.8);
      let x = cx, y = cy;
      if (horiz) { x += along; y += off; }
      else if (vert) { x += off; y += along; }
      else { const a = s * Math.PI * 2 + now * 0.003; x += Math.cos(a) * hw * 1.1; y += Math.sin(a) * hw * 1.05; }
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // little air bubbles inside the water
    if (hw > 0.15) {
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.018;
      for (let k = 0; k < 2; k++) {
        const s = hash2(f.x * 3 + k, f.y * 5, 9);
        const ph = (s + now * 0.0011) % 1 - 0.5;
        const o = (s - 0.5) * hw * 0.9;
        const x = horiz ? cx + ph : vert ? cx + o : cx + ph * 0.6;
        const y = horiz ? cy + o : vert ? cy + ph : cy + o;
        c.beginPath(); c.arc(x, y, 0.035 + s * 0.03, 0, Math.PI * 2); c.stroke();
      }
    }
    if (f.kind === 'center') {
      const p = age / life;
      if (p < 0.25) {
        const k = p / 0.25;
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, 0.4 + k * 0.9);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - k)})`); g.addColorStop(0.5, `rgba(190,250,255,${0.5 * (1 - k)})`); g.addColorStop(1, 'rgba(190,250,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 0.4 + k * 0.9, 0, Math.PI * 2); c.fill();
      }
      // radial splash crown
      c.save();
      c.translate(cx, cy);
      c.rotate(now * 0.002);
      c.fillStyle = 'rgba(255,255,255,0.75)';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rr = hw * (1.3 + 0.12 * Math.sin(now * 0.02 + k));
        c.beginPath(); c.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, 0.07 * hw * 3, 0.03 * hw * 3, a, 0, Math.PI * 2); c.fill();
      }
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.92)';
    }
  }
  c.globalAlpha = 1;
}

function band(c: Ctx, a0: number, a1: number, c0: number, hw: number, amp: number, wob: number, horiz: boolean): void {
  const n = Math.max(2, Math.ceil((a1 - a0) / 0.12));
  const p = new Path2D();
  const pt = (a: number, o: number) => horiz ? [a, c0 + o] as const : [c0 + o, a] as const;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const o = -hw + amp * (Math.sin(a * 7.5 + wob) + 0.5 * Math.sin(a * 13 - wob * 1.6));
    const [x, y] = pt(a, o);
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n;
    const o = hw + amp * (Math.sin(a * 7.5 + wob + 2.1) + 0.5 * Math.sin(a * 11 + wob * 1.3));
    const [x, y] = pt(a, o);
    p.lineTo(x, y);
  }
  p.closePath();
  c.fill(p);
}

// ------------------------------------------------------------------ particles
export type PKind = 'drop' | 'ring' | 'chip' | 'dust' | 'star' | 'leaf' | 'petal' | 'spark' | 'confetti' | 'shard' | 'snow' | 'bubble';
export interface Particle {
  alive: boolean; kind: PKind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  size: number; rot: number; vr: number;
  color: string; color2: string;
  grav: number; bounce: number; screen: boolean;
}
export class Particles {
  pool: Particle[] = [];
  private n = 0;
  constructor(cap = 900) {
    for (let i = 0; i < cap; i++) this.pool.push({ alive: false, kind: 'drop', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, rot: 0, vr: 0, color: '#fff', color2: '#fff', grav: 0, bounce: 0, screen: false });
  }
  spawn(kind: PKind, x: number, y: number, z: number, o: Partial<Particle> = {}): Particle {
    let p: Particle | undefined;
    for (let k = 0; k < this.pool.length; k++) {
      const q = this.pool[(this.n + k) % this.pool.length];
      if (!q.alive) { p = q; this.n = (this.n + k + 1) % this.pool.length; break; }
    }
    if (!p) { p = this.pool[this.n]; this.n = (this.n + 1) % this.pool.length; }
    p.alive = true; p.kind = kind; p.x = x; p.y = y; p.z = z;
    p.vx = 0; p.vy = 0; p.vz = 0; p.life = 0; p.max = 0.6; p.size = 0.08; p.rot = 0; p.vr = 0;
    p.color = '#ffffff'; p.color2 = '#ffffff'; p.grav = 0; p.bounce = 0; p.screen = false;
    Object.assign(p, o);
    return p;
  }
  clear(): void { for (const p of this.pool) p.alive = false; }
  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.max) { p.alive = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vz -= p.grav * dt;
      p.rot += p.vr * dt;
      if (p.kind === 'leaf' || p.kind === 'petal' || p.kind === 'confetti' || p.kind === 'snow') { p.vx += Math.sin(p.life * 6 + p.rot) * dt * 0.8; }
      if (p.z < 0 && !p.screen) {
        if (p.bounce > 0 && p.vz < -0.5) { p.z = 0; p.vz = -p.vz * p.bounce; p.vx *= 0.6; p.vy *= 0.6; p.vr *= 0.5; }
        else { p.z = 0; p.vz = 0; p.vx *= 0.85; p.vy *= 0.85; p.vr *= 0.8; }
      }
      if (p.kind === 'dust') { p.vx *= 1 - dt * 3; p.vy *= 1 - dt * 3; }
    }
  }
  /** Draw ground-level particles (rings) — call before objects. */
  drawGround(c: Ctx): void {
    for (const p of this.pool) {
      if (!p.alive || p.kind !== 'ring') continue;
      const t = p.life / p.max;
      const r = p.size * (0.3 + 0.9 * Math.sqrt(t));
      c.strokeStyle = rgba(p.color, (1 - t) * 0.9);
      c.lineWidth = 0.06 * (1 - t) + 0.01;
      c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2); c.stroke();
    }
  }
  /** Draw airborne particles (unit space). */
  draw(c: Ctx): void {
    for (const p of this.pool) {
      if (!p.alive || p.kind === 'ring') continue;
      const t = p.life / p.max;
      const X = p.x, Y = p.y - p.z;
      switch (p.kind) {
        case 'drop': {
          const a = 1 - t * t;
          const s = p.size * (1 - t * 0.4);
          c.fillStyle = rgba(p.color, a);
          const sp = Math.hypot(p.vx, p.vy - p.vz) || 1;
          c.save(); c.translate(X, Y); c.rotate(Math.atan2(p.vy - p.vz, p.vx));
          c.beginPath(); c.ellipse(0, 0, s * (1 + Math.min(1.2, sp * 0.06)), s, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = rgba('#ffffff', a * 0.9); c.beginPath(); c.arc(s * 0.3, -s * 0.3, s * 0.35, 0, Math.PI * 2); c.fill();
          c.restore();
          break;
        }
        case 'chip': {
          const a = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
          c.save(); c.globalAlpha = a; c.translate(X, Y); c.rotate(p.rot);
          const s = p.size;
          c.fillStyle = PLUM; c.fillRect(-s * 0.6 - 0.012, -s * 0.35 - 0.012, s * 1.2 + 0.024, s * 0.7 + 0.024);
          c.fillStyle = p.color; c.fillRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.7);
          c.fillStyle = p.color2; c.fillRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.22);
          c.restore();
          break;
        }
        case 'dust': {
          const a = (1 - t) * 0.7;
          const s = p.size * (0.5 + t * 0.9);
          c.fillStyle = rgba(p.color, a);
          c.beginPath(); c.arc(X, Y, s, 0, Math.PI * 2); c.fill();
          c.fillStyle = rgba('#ffffff', a * 0.5);
          c.beginPath(); c.arc(X - s * 0.3, Y - s * 0.3, s * 0.45, 0, Math.PI * 2); c.fill();
          break;
        }
        case 'star': case 'spark': {
          const a = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
          const s = p.size * (p.kind === 'star' ? (0.6 + Math.sin(t * Math.PI) * 0.6) : 1 - t * 0.5);
          c.save(); c.translate(X, Y); c.rotate(p.rot); c.globalAlpha = Math.max(0, a);
          const g = c.createRadialGradient(0, 0, 0, 0, 0, s * 1.6);
          g.addColorStop(0, rgba(p.color, 0.6)); g.addColorStop(1, rgba(p.color, 0));
          c.fillStyle = g; c.fill(circPath(0, 0, s * 1.6));
          c.fillStyle = p.color2;
          c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(0, 0, s, 0); c.quadraticCurveTo(0, 0, 0, s); c.quadraticCurveTo(0, 0, -s, 0); c.quadraticCurveTo(0, 0, 0, -s); c.fill();
          c.restore();
          break;
        }
        case 'leaf': case 'petal': case 'confetti': case 'snow': {
          const a = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
          c.save(); c.translate(X, Y); c.rotate(p.rot); c.globalAlpha = a;
          const s = p.size;
          if (p.kind === 'confetti') { c.scale(1, Math.cos(p.life * 9 + p.rot)); c.fillStyle = p.color; c.fillRect(-s, -s * 0.5, s * 2, s); }
          else if (p.kind === 'snow') { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, s, 0, Math.PI * 2); c.fill(); }
          else {
            c.fillStyle = p.color;
            c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.8, s, 0); c.quadraticCurveTo(0, s * 0.8, -s, 0); c.fill();
            c.strokeStyle = rgba(PLUM, 0.4); c.lineWidth = 0.01; c.stroke();
          }
          c.restore();
          break;
        }
        case 'shard': {
          const a = 1 - t;
          c.save(); c.translate(X, Y); c.rotate(p.rot);
          c.strokeStyle = rgba(p.color, a); c.lineWidth = 0.035 * (1 - t * 0.5); c.lineCap = 'round';
          c.beginPath(); c.arc(0, 0, p.size, -0.6, 0.6); c.stroke();
          c.restore();
          break;
        }
        case 'bubble': {
          const a = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
          const s = p.size;
          c.strokeStyle = rgba('#ffffff', 0.85 * a); c.lineWidth = 0.014;
          c.fillStyle = rgba(p.color, 0.25 * a);
          c.beginPath(); c.arc(X, Y, s, 0, Math.PI * 2); c.fill(); c.stroke();
          c.fillStyle = rgba('#ffffff', 0.9 * a); c.beginPath(); c.arc(X - s * 0.35, Y - s * 0.35, s * 0.25, 0, Math.PI * 2); c.fill();
          break;
        }
      }
    }
  }
}

/** Big splash burst for an explosion centre. */
export function splashBurst(ps: Particles, x: number, y: number, range: number, rnd: () => number): void {
  ps.spawn('ring', x, y, 0, { size: 0.9 + range * 0.1, max: 0.55, color: '#ffffff' });
  ps.spawn('ring', x, y, 0, { size: 0.55, max: 0.4, color: '#8ff0ff' });
  const n = 14 + Math.min(10, range * 2);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, sp = 1.5 + rnd() * 3.2;
    ps.spawn('drop', x, y, 0.2, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, vz: 2.5 + rnd() * 4, grav: 14, size: 0.04 + rnd() * 0.05, max: 0.6 + rnd() * 0.4, color: rnd() > 0.4 ? '#7fe7ff' : '#ffffff' });
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    ps.spawn('bubble', x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, 0.3, { vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.4, vz: 0.8 + rnd(), size: 0.05 + rnd() * 0.07, max: 0.9 + rnd() * 0.5, color: '#7fe7ff' });
  }
}
export function ellipseShadow(c: Ctx, x: number, y: number, rx: number, ry: number, a: number): void {
  c.fillStyle = rgba(PLUM, a);
  c.fill(ellPath(x, y, rx, ry));
}
