// Screen router with slide/fade transitions.
import type { MusicTrack } from '../contracts';
import { audio } from '../audio';
import { closeAllModals } from './overlay';

export interface ScreenInst { el: HTMLElement; destroy?(): void; onShow?(): void }
export interface ScreenDef {
  id: string;
  chrome: 'full' | 'none';
  music?: MusicTrack;
  /** which dock button lights up */
  dock?: string;
  /** order for slide direction */
  order?: number;
  render(params: Record<string, any>): ScreenInst;
}

const defs = new Map<string, ScreenDef>();
let host: HTMLElement;
let shellEl: HTMLElement;
let current: { def: ScreenDef; inst: ScreenInst; params: Record<string, any> } | null = null;
const listeners = new Set<(id: string) => void>();

export function register(...d: ScreenDef[]): void { for (const x of d) defs.set(x.id, x); }
export function mountRouter(shell: HTMLElement, screenHost: HTMLElement): void { shellEl = shell; host = screenHost; }
export function onNavigate(cb: (id: string) => void): void { listeners.add(cb); }
export function currentScreen(): string | null { return current?.def.id ?? null; }

export function go(id: string, params: Record<string, any> = {}, opts: { back?: boolean; fade?: boolean } = {}): void {
  const def = defs.get(id);
  if (!def) throw new Error('Unknown screen ' + id);
  closeAllModals();
  const prev = current;
  const back = opts.back ?? (prev ? (def.order ?? 0) < (prev.def.order ?? 0) : false);
  let inst: ScreenInst;
  try { inst = def.render(params); } catch (e) { console.error(e); throw e; }
  inst.el.classList.add('screen', 'enter');
  if (back) inst.el.classList.add('back');
  if (opts.fade || def.chrome !== prev?.def.chrome) inst.el.classList.add('fade');
  shellEl.classList.toggle('no-chrome', def.chrome === 'none');
  shellEl.dataset.screen = id;
  if (prev) {
    const old = prev.inst.el;
    old.classList.remove('enter', 'back', 'fade');
    old.classList.add('leave');
    if (back) old.classList.add('back');
    try { prev.inst.destroy?.(); } catch (e) { console.error(e); }
    setTimeout(() => old.remove(), 260);
  }
  host.appendChild(inst.el);
  setTimeout(() => inst.el.classList.remove('enter', 'back', 'fade'), 420);
  current = { def, inst, params };
  if (def.music !== undefined) audio.music(def.music);
  inst.onShow?.();
  for (const f of listeners) f(id);
}
