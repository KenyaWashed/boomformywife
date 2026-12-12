// Player input: keyboard (last-pressed-wins direction stack) + touch controls (DOM joystick + buttons).
import type { Dir, PlayerView } from '../../../shared/types';

const KEY_DIR: Record<string, Dir> = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};
const BOMB_KEYS = new Set(['Space', 'KeyJ']);
const ITEM_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'KeyK', 'KeyE']);

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  // QA/demo: ?touch=1 forces the touch controls on a desktop browser (?touch=0 forces them off)
  const force = new URLSearchParams(location.search).get('touch');
  if (force === '1') return true;
  if (force === '0') return false;
  return (window.matchMedia?.('(pointer: coarse)').matches ?? false) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

const STYLE_ID = 'bl-touch-style';
const CSS = `
.bl-touch{position:absolute;inset:0;pointer-events:none;z-index:5;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.bl-joy-zone{position:absolute;left:0;bottom:0;width:48%;height:62%;pointer-events:auto;touch-action:none}
.bl-joy{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;
  background:radial-gradient(circle at 50% 40%,rgba(255,247,232,.55),rgba(255,247,232,.22) 62%,rgba(42,27,61,.18));
  border:3px solid rgba(42,27,61,.45);box-shadow:0 6px 18px rgba(42,27,61,.25),inset 0 2px 0 rgba(255,255,255,.6);
  transition:opacity .2s;opacity:.75}
.bl-joy.active{opacity:1}
.bl-joy::before,.bl-joy::after{content:"";position:absolute;left:50%;top:50%;background:rgba(42,27,61,.18);border-radius:3px}
.bl-joy::before{width:70%;height:6px;margin:-3px 0 0 -35%}
.bl-joy::after{height:70%;width:6px;margin:-35% 0 0 -3px}
.bl-knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;
  background:radial-gradient(circle at 38% 32%,#fff7e8,#ffd98a 55%,#ffb13c);
  border:3px solid #2a1b3d;box-shadow:0 5px 0 rgba(42,27,61,.35),inset 0 -4px 0 rgba(42,27,61,.15)}
.bl-btn{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;border:3px solid #2a1b3d;
  display:flex;align-items:center;justify-content:center;flex-direction:column;color:#2a1b3d;
  font:900 12px/1 "Nunito","Baloo",system-ui,sans-serif;letter-spacing:.5px;
  box-shadow:0 6px 0 rgba(42,27,61,.4),0 10px 20px rgba(42,27,61,.25),inset 0 3px 0 rgba(255,255,255,.55);
  transition:transform .06s,box-shadow .06s}
.bl-btn.down{transform:translateY(4px);box-shadow:0 2px 0 rgba(42,27,61,.4),0 4px 10px rgba(42,27,61,.2),inset 0 3px 0 rgba(255,255,255,.55)}
.bl-btn svg{width:56%;height:56%;pointer-events:none;filter:drop-shadow(0 2px 0 rgba(42,27,61,.25))}
.bl-btn-bomb{right:calc(22px + env(safe-area-inset-right));bottom:calc(34px + env(safe-area-inset-bottom));width:96px;height:96px;
  background:radial-gradient(circle at 36% 30%,#ffd0c8,#ff8a7a 45%,#ff6b5b)}
.bl-btn-item{right:calc(128px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));width:66px;height:66px;
  background:radial-gradient(circle at 36% 30%,#d6fbff,#6fe0ec 50%,#29c7d8)}
.bl-btn-item.empty{filter:grayscale(.8) brightness(.95);opacity:.6}
.bl-badge{position:absolute;right:-4px;top:-4px;min-width:22px;height:22px;border-radius:11px;background:#ffc93c;border:2px solid #2a1b3d;
  font:900 12px/18px "Nunito","Baloo",system-ui,sans-serif;text-align:center;padding:0 3px;box-sizing:border-box}
`;

const SVG_BOMB = `<svg viewBox="0 0 48 48"><circle cx="22" cy="28" r="15" fill="#fff7e8" stroke="#2a1b3d" stroke-width="3"/>
<ellipse cx="16" cy="22" rx="4" ry="3" fill="#fff" opacity=".9"/><path d="M30 15 q4-7 10-6" fill="none" stroke="#2a1b3d" stroke-width="3" stroke-linecap="round"/>
<circle cx="41" cy="9" r="4" fill="#ffc93c" stroke="#2a1b3d" stroke-width="2"/></svg>`;
const SVG_SHIELD = `<svg viewBox="0 0 48 48"><path d="M24 5 L40 11 V24 C40 34 32 41 24 44 C16 41 8 34 8 24 V11 Z" fill="#fff7e8" stroke="#2a1b3d" stroke-width="3" stroke-linejoin="round"/>
<path d="M24 11 L34 15 V24 C34 30 30 35 24 38 Z" fill="#29c7d8" opacity=".55"/></svg>`;
const SVG_NEEDLE = `<svg viewBox="0 0 48 48"><path d="M10 38 L34 14" stroke="#2a1b3d" stroke-width="7" stroke-linecap="round"/>
<path d="M10 38 L34 14" stroke="#fff7e8" stroke-width="3" stroke-linecap="round"/><circle cx="37" cy="11" r="6" fill="#ff6b5b" stroke="#2a1b3d" stroke-width="3"/></svg>`;

export class InputController {
  private stack: Dir[] = [];
  private touchDir: Dir | -1 = -1;
  private bombLatch = false;
  private itemLatch = false;
  private lastDir: Dir | -1 = -1;
  private disposers: (() => void)[] = [];
  private touchRoot: HTMLDivElement | null = null;
  private itemBtn: HTMLDivElement | null = null;
  private itemBadge: HTMLDivElement | null = null;
  private itemIcon = '';
  /** called whenever held direction changes or a button is pressed */
  onChange: ((kind: 'dir' | 'bomb' | 'item') => void) | null = null;
  /** called on any user gesture (to unlock audio) */
  onGesture: (() => void) | null = null;

  constructor(private container: HTMLElement, opts: { touch?: boolean } = {}) {
    const kd = (e: KeyboardEvent) => this.keyDown(e);
    const ku = (e: KeyboardEvent) => this.keyUp(e);
    const blur = () => { this.stack = []; this.touchDir = -1; this.emitDir(); };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    this.disposers.push(() => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); });
    if (opts.touch ?? isTouchDevice()) this.buildTouch();
  }

  /** Currently held direction, -1 if none. */
  dir(): Dir | -1 {
    if (this.touchDir !== -1) return this.touchDir;
    return this.stack.length ? this.stack[this.stack.length - 1] : -1;
  }
  takeBomb(): boolean { const b = this.bombLatch; this.bombLatch = false; return b; }
  takeItem(): boolean { const b = this.itemLatch; this.itemLatch = false; return b; }

  /** Update the touch item button (needle when trapped, else shield) from my player view. */
  updateHud(me: PlayerView | undefined): void {
    if (!this.itemBtn || !this.itemBadge) return;
    const trapped = me?.state === 'trapped';
    const icon = trapped ? 'needle' : 'shield';
    const n = me ? (trapped ? me.needles : me.shields) : 0;
    if (icon !== this.itemIcon) {
      this.itemIcon = icon;
      this.itemBtn.querySelector('svg')?.remove();
      this.itemBtn.insertAdjacentHTML('afterbegin', trapped ? SVG_NEEDLE : SVG_SHIELD);
    }
    const txt = String(n);
    if (this.itemBadge.textContent !== txt) this.itemBadge.textContent = txt;
    this.itemBtn.classList.toggle('empty', n === 0);
  }

  destroy(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
    this.touchRoot?.remove();
    this.touchRoot = null;
  }

  // ------------------------------------------------------------ keyboard

  private keyDown(e: KeyboardEvent): void {
    if (isTypingTarget(e.target)) return;
    const d = KEY_DIR[e.code];
    if (d !== undefined) {
      e.preventDefault();
      this.onGesture?.();
      if (e.repeat) return;
      const i = this.stack.indexOf(d);
      if (i >= 0) this.stack.splice(i, 1);
      this.stack.push(d);
      this.emitDir();
      return;
    }
    if (BOMB_KEYS.has(e.code)) {
      e.preventDefault(); this.onGesture?.();
      if (!e.repeat) this.pressBomb();
      return;
    }
    if (ITEM_KEYS.has(e.code)) {
      e.preventDefault(); this.onGesture?.();
      if (!e.repeat) this.pressItem();
    }
  }

  private keyUp(e: KeyboardEvent): void {
    const d = KEY_DIR[e.code];
    if (d === undefined) return;
    // both arrow and WASD may map to the same dir; release only when no key for it remains is overkill — keep simple
    const i = this.stack.indexOf(d);
    if (i >= 0) { this.stack.splice(i, 1); this.emitDir(); }
  }

  private pressBomb(): void { this.bombLatch = true; this.onChange?.('bomb'); }
  private pressItem(): void { this.itemLatch = true; this.onChange?.('item'); }

  private emitDir(): void {
    const d = this.dir();
    if (d !== this.lastDir) { this.lastDir = d; this.onChange?.('dir'); }
  }

  // ------------------------------------------------------------ touch

  private buildTouch(): void {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID; st.textContent = CSS;
      document.head.appendChild(st);
    }
    const root = document.createElement('div');
    root.className = 'bl-touch';
    const zone = document.createElement('div');
    zone.className = 'bl-joy-zone';
    const joy = document.createElement('div');
    joy.className = 'bl-joy';
    const knob = document.createElement('div');
    knob.className = 'bl-knob';
    joy.appendChild(knob);
    zone.appendChild(joy);
    const bomb = document.createElement('div');
    bomb.className = 'bl-btn bl-btn-bomb';
    bomb.innerHTML = SVG_BOMB;
    bomb.setAttribute('aria-label', 'Đặt bom');
    const item = document.createElement('div');
    item.className = 'bl-btn bl-btn-item';
    item.setAttribute('aria-label', 'Dùng vật phẩm');
    const badge = document.createElement('div');
    badge.className = 'bl-badge';
    badge.textContent = '0';
    item.appendChild(badge);
    root.appendChild(zone); root.appendChild(bomb); root.appendChild(item);
    this.container.appendChild(root);
    this.touchRoot = root; this.itemBtn = item; this.itemBadge = badge;
    this.updateHud(undefined);

    const restJoy = () => {
      const r = zone.getBoundingClientRect();
      joy.style.left = `${Math.min(110, r.width * 0.4)}px`;
      joy.style.top = `${r.height - Math.min(110, r.height * 0.4)}px`;
      knob.style.transform = '';
      joy.classList.remove('active');
    };
    restJoy();
    let joyId = -1, ox = 0, oy = 0;
    // the screen may resize the zone after mount (phone layouts reserve a control band): keep the idle stick inside it
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => { if (joyId === -1) restJoy(); });
      ro.observe(zone);
      this.disposers.push(() => ro.disconnect());
    }
    const R = 50;
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      this.onGesture?.();
      if (joyId !== -1) return;
      joyId = e.pointerId;
      zone.setPointerCapture?.(e.pointerId);
      const r = zone.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      joy.style.left = `${e.clientX - r.left}px`;
      joy.style.top = `${e.clientY - r.top}px`;
      joy.classList.add('active');
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== joyId) return;
      e.preventDefault();
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const m = Math.hypot(dx, dy);
      if (m > R) { dx = dx / m * R; dy = dy / m * R; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      let d: Dir | -1 = -1;
      if (m > 14) d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
      if (d !== this.touchDir) { this.touchDir = d; this.emitDir(); }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== joyId) return;
      joyId = -1;
      this.touchDir = -1; this.emitDir();
      restJoy();
    };
    zone.addEventListener('pointerdown', onDown);
    zone.addEventListener('pointermove', onMove);
    zone.addEventListener('pointerup', onUp);
    zone.addEventListener('pointercancel', onUp);

    const button = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); this.onGesture?.(); el.classList.add('down'); fn(); });
      const up = () => el.classList.remove('down');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    button(bomb, () => this.pressBomb());
    button(item, () => this.pressItem());

    // stop page scroll / zoom / context menu while the match is mounted
    const prevent = (e: Event) => e.preventDefault();
    const preventGame = (e: Event) => {
      const t = e.target as Node | null;
      if (t === this.container || t instanceof HTMLCanvasElement || (t && root.contains(t))) e.preventDefault();
    };
    const opts: AddEventListenerOptions = { passive: false };
    this.container.addEventListener('touchmove', prevent, opts);
    this.container.addEventListener('touchstart', preventGame, opts);
    this.container.addEventListener('contextmenu', prevent);
    document.addEventListener('gesturestart', prevent, opts);
    const prevTA = this.container.style.touchAction;
    this.container.style.touchAction = 'none';
    const onResize = () => { if (joyId === -1) restJoy(); };
    window.addEventListener('resize', onResize);
    this.disposers.push(() => {
      this.container.removeEventListener('touchmove', prevent);
      this.container.removeEventListener('touchstart', preventGame);
      this.container.removeEventListener('contextmenu', prevent);
      document.removeEventListener('gesturestart', prevent);
      window.removeEventListener('resize', onResize);
      this.container.style.touchAction = prevTA;
    });
  }
}
