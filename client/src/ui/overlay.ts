// Modals, toasts, loading helpers.
import { h, type Child } from './dom';
import { icon } from './icons';
import { audio } from '../audio';

// ------------------------------------------------------------------ toasts
let toastLayer: HTMLElement | null = null;
export function toast(msg: string, kind: 'info' | 'ok' | 'err' | 'warn' = 'info', ms = 2800): void {
  if (!toastLayer) { toastLayer = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastLayer); }
  const ic = kind === 'ok' ? 'check' : kind === 'err' ? 'close' : kind === 'warn' ? 'warn' : 'info';
  const t = h('div', { class: 'toast ' + kind }, h('span', { class: 'ico-wrap' }, icon(ic, 18)), h('span', null, msg));
  toastLayer.appendChild(t);
  if (kind === 'err') audio.sfx('error');
  while (toastLayer.children.length > 3) toastLayer.firstElementChild?.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, ms);
}
export function errToast(e: unknown): void { toast(e instanceof Error ? e.message : 'Có lỗi xảy ra, thử lại nhé.', 'err'); }

// ------------------------------------------------------------------ modal
export interface ModalAction { label: Child; cls?: string; onClick?: (close: () => void) => void | Promise<void>; autofocus?: boolean; id?: string }
export interface ModalOpts { title?: Child; body: Child; actions?: ModalAction[]; wide?: boolean; cls?: string; onClose?: () => void; dismissable?: boolean; ribbon?: string }
export interface ModalHandle { close(): void; el: HTMLElement; body: HTMLElement }

const stack: ModalHandle[] = [];
export function openModal(o: ModalOpts): ModalHandle {
  const prevFocus = document.activeElement as HTMLElement | null;
  const body = h('div', { class: 'modal-body' }, o.body);
  const actions = o.actions?.length ? h('div', { class: 'modal-actions' }) : null;
  const dismissable = o.dismissable !== false;
  const box = h('div', { class: 'modal panel ' + (o.wide ? 'wide ' : '') + (o.cls ?? ''), role: 'dialog', 'aria-modal': 'true' },
    o.ribbon ? h('div', { class: 'ribbon' }, o.ribbon) : null,
    dismissable ? h('button', { class: 'btn icon round sm danger modal-x', 'aria-label': 'Đóng', 'data-back': '', onclick: () => handle.close() }, icon('close', 16)) : null,
    o.title ? h('div', { class: 'modal-head', style: o.ribbon ? 'padding-top:26px' : '' }, h('div', { class: 'modal-title' }, o.title)) : h('div', { style: 'height:14px' }),
    body, actions);
  const back = h('div', { class: 'modal-back', onclick: () => { if (dismissable) handle.close(); } });
  const layer = h('div', { class: 'modal-layer' }, back, box);
  let closed = false;
  const handle: ModalHandle = {
    el: box, body,
    close() {
      if (closed) return; closed = true;
      layer.classList.add('closing'); box.classList.add('closing');
      document.removeEventListener('keydown', onKey, true);
      const i = stack.indexOf(handle); if (i >= 0) stack.splice(i, 1);
      setTimeout(() => layer.remove(), 190);
      o.onClose?.();
      prevFocus?.focus?.();
    },
  };
  if (actions && o.actions) for (const a of o.actions) {
    const b = h('button', { class: 'btn ' + (a.cls ?? ''), id: a.id }, a.label);
    b.addEventListener('click', async () => {
      if (!a.onClick) { handle.close(); return; }
      const r = a.onClick(handle.close);
      if (r instanceof Promise) { await busy(b, r).catch(errToast); }
    });
    actions.appendChild(b);
    if (a.autofocus) setTimeout(() => b.focus(), 50);
  }
  const onKey = (e: KeyboardEvent) => {
    if (stack[stack.length - 1] !== handle) return;
    if (e.key === 'Escape' && dismissable) { e.preventDefault(); handle.close(); }
    if (e.key === 'Tab') { // focus trap
      const f = [...box.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(layer);
  stack.push(handle);
  if (!o.actions?.some((a) => a.autofocus)) setTimeout(() => { const f = box.querySelector<HTMLElement>('input, .modal-actions .btn'); f?.focus(); }, 60);
  return handle;
}
export function closeAllModals(): void { for (const m of [...stack]) m.close(); }

export function confirmDlg(title: string, text: Child, okLabel = 'Đồng ý', okCls = 'primary', cancelLabel = 'Hủy'): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({
      title, body: h('div', { style: 'font-weight:700;line-height:1.5' }, text),
      actions: [
        { label: cancelLabel, cls: 'ghost', onClick: (c) => { done = true; resolve(false); c(); } },
        { label: okLabel, cls: okCls, autofocus: true, onClick: (c) => { done = true; resolve(true); c(); } },
      ],
      onClose: () => { if (!done) resolve(false); },
    });
    void m;
  });
}

// ------------------------------------------------------------------ loading
export function spinner(label?: string): HTMLElement {
  return h('div', { class: 'loading-box' }, h('div', { class: 'spin' }), label ? h('div', null, label) : null);
}
/** Puts a button in a loading state while the promise runs. */
export async function busy<T>(btn: HTMLButtonElement | HTMLElement, p: Promise<T>): Promise<T> {
  btn.classList.add('loading'); (btn as HTMLButtonElement).disabled = true;
  const sp = h('span', { class: 'spin' }); btn.appendChild(sp);
  try { return await p; } finally { btn.classList.remove('loading'); (btn as HTMLButtonElement).disabled = false; sp.remove(); }
}
export function emptyState(ic: string, text: string, extra?: Child): HTMLElement {
  return h('div', { class: 'empty' }, icon(ic, 48), h('div', null, text), extra);
}
