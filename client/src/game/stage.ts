// Canvas mounting: fills the container, tracks size and devicePixelRatio, owns the renderer.
import { createRenderer } from '../render/index';
import type { RendererAPI } from '../contracts';

export interface Stage {
  canvas: HTMLCanvasElement;
  renderer: RendererAPI;
  destroy(): void;
}

export function createStage(container: HTMLElement): Stage {
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const canvas = document.createElement('canvas');
  canvas.className = 'bl-game-canvas';
  Object.assign(canvas.style, {
    position: 'absolute', left: '0', top: '0', width: '100%', height: '100%',
    display: 'block', touchAction: 'none', userSelect: 'none', outline: 'none',
  } as Partial<CSSStyleDeclaration>);
  canvas.tabIndex = -1;
  container.appendChild(canvas);
  const renderer = createRenderer(canvas);

  let lastW = -1, lastH = -1, lastDpr = -1;
  const resize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w; lastH = h; lastDpr = dpr;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    renderer.resize(w, h, dpr);
  };
  resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(container);
  window.addEventListener('resize', resize);
  // devicePixelRatio changes (zoom / moving between monitors)
  let mq: MediaQueryList | null = null;
  const watchDpr = () => {
    mq?.removeEventListener('change', onDpr);
    mq = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`) ?? null;
    mq?.addEventListener('change', onDpr);
  };
  const onDpr = () => { resize(); watchDpr(); };
  watchDpr();

  return {
    canvas, renderer,
    destroy() {
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      mq?.removeEventListener('change', onDpr);
      renderer.destroy();
      canvas.remove();
    },
  };
}
