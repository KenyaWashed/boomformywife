// Tiny DOM helpers (no framework).
import { audio } from '../audio';

export type Child = Node | string | number | null | undefined | false | Child[];
type Handler = (ev: any) => void;
export interface Props {
  class?: string;
  style?: string | Partial<Record<string, string>>;
  [k: string]: unknown;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') {
        if (typeof v === 'string') el.setAttribute('style', v);
        else for (const [sk, sv] of Object.entries(v as Record<string, string>)) {
          if (sk.startsWith('--')) el.style.setProperty(sk, sv); else (el.style as any)[sk] = sv;
        }
      } else if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as Handler);
      } else if (k === 'html') el.innerHTML = String(v);
      else if (k in el && typeof v !== 'string') (el as any)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Node, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void { while (el.firstChild) el.removeChild(el.firstChild); }
export function replace(el: Element, ...children: Child[]): void { clear(el); append(el, children); }

/** Number formatting in Vietnamese style: 12.500 */
export function fmt(n: number): string { return Math.round(n).toLocaleString('vi-VN'); }
export function fmtShort(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace('.', ',') + 'tr';
  if (n >= 100_000) return Math.round(n / 1000) + 'k';
  return fmt(n);
}
export function fmtVnd(n: number): string { return fmt(n) + 'đ'; }
export function fmtTime(ts: number): string {
  const d = new Date(ts);
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}
export function fmtDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
}

/** Attach hover / click sound effects to every button inside root (delegated). */
export function installUiSounds(root: HTMLElement): void {
  let lastHover: Element | null = null;
  root.addEventListener('pointerover', (e) => {
    const b = (e.target as Element).closest?.('button, .btn, [role=tab], a');
    if (b && b !== lastHover && !(b as HTMLButtonElement).disabled && (e as PointerEvent).pointerType === 'mouse') {
      lastHover = b; audio.sfx('hover');
    }
    if (!b) lastHover = null;
  });
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.('button, .btn, [role=tab]');
    if (b && !(b as HTMLButtonElement).disabled && !b.hasAttribute('data-nosfx')) audio.sfx(b.hasAttribute('data-back') ? 'back' : 'click');
  }, true);
}

/** Animate a number from `from` to `to` in the given element. */
export function countUp(el: HTMLElement, from: number, to: number, ms = 1100, prefix = '', onDone?: () => void): void {
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = prefix + fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step); else onDone?.();
  };
  requestAnimationFrame(step);
}

/** Burst of confetti from a point (screen coords). */
export function confetti(x = innerWidth / 2, y = innerHeight / 2, n = 60): void {
  const layer = h('div', { class: 'confetti-burst' });
  const colors = ['#ff6b5b', '#29c7d8', '#ffc93c', '#4fd18b', '#9b7bff', '#ff8fc7'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 120 + Math.random() * 320;
    layer.appendChild(h('i', { style: {
      left: x + 'px', top: y + 'px', background: colors[i % colors.length],
      '--dx': Math.cos(a) * d + 'px', '--dy': Math.sin(a) * d + 200 * Math.random() + 'px',
      '--rot': (Math.random() * 900 - 450) + 'deg', animationDelay: Math.random() * 120 + 'ms',
      borderRadius: i % 3 === 0 ? '50%' : '3px',
    } }));
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1800);
}

export function isMobile(): boolean { return matchMedia('(max-width: 760px), (max-height: 500px) and (orientation: landscape)').matches; }

/** Fade the edges of a scroll container while more content hides past them (classes cue-start / cue-end, masks in CSS). */
export function scrollCue<T extends HTMLElement>(el: T, axis: 'x' | 'y' = 'y'): T {
  el.classList.add('cue', 'cue-' + axis);
  const upd = () => {
    const pos = axis === 'y' ? el.scrollTop : el.scrollLeft;
    const max = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
    el.classList.toggle('cue-start', pos > 2);
    el.classList.toggle('cue-end', pos < max - 2);
  };
  el.addEventListener('scroll', upd, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(upd).observe(el);
  new MutationObserver(() => requestAnimationFrame(upd)).observe(el, { childList: true });
  requestAnimationFrame(upd);
  return el;
}
