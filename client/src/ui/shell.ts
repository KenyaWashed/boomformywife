// App chrome: animated background, top bar, dock nav, settings.
import { h, fmt, replace, append } from './dom';
import { icon } from './icons';
import { avatar, coin, gem, vipBadge, logo } from './artkit';
import { store, onUser } from './state';
import { go, onNavigate, currentScreen } from './router';
import { openModal, confirmDlg, toast } from './overlay';
import { audio } from '../audio';
import { svc } from './services';
import { todayVN } from './state';

export function background(): HTMLElement {
  const bg = h('div', { class: 'bg', 'aria-hidden': 'true' });
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  for (let i = 0; i < 14; i++) {
    const s = rnd(18, 90);
    bg.appendChild(h('div', { class: 'bg-bubble', style: { width: s + 'px', height: s + 'px', left: rnd(0, 100) + '%', animationDuration: rnd(14, 30) + 's', animationDelay: -rnd(0, 30) + 's' } }));
  }
  const colors = ['#ffc93c', '#ff6b5b', '#ffffff', '#4fd18b', '#ff8fc7', '#9b7bff'];
  for (let i = 0; i < 16; i++) {
    bg.appendChild(h('div', { class: 'bg-confetti ' + ['', 'round', 'star'][i % 3], style: { left: rnd(0, 100) + '%', background: colors[i % colors.length], animationDuration: rnd(12, 24) + 's', animationDelay: -rnd(0, 24) + 's', transform: `scale(${rnd(.6, 1.2)})` } }));
  }
  return bg;
}

// ------------------------------------------------------------------ top bar
export function topBar(): HTMLElement {
  const bar = h('header', { class: 'topbar' });
  const render = () => {
    const u = store.user;
    if (!u) { replace(bar); return; }
    const p = Math.max(0, Math.min(1, u.xp / Math.max(1, u.xpNext)));
    const R = 24, C = 2 * Math.PI * R;
    const ring = h('div', { class: 'lvl-ring' });
    ring.innerHTML = `<svg viewBox="0 0 54 54" width="100%" height="100%"><circle cx="27" cy="27" r="${R}" fill="rgba(42,27,61,.55)" stroke="rgba(255,255,255,.25)" stroke-width="5"/><circle cx="27" cy="27" r="${R}" fill="none" stroke="#ffc93c" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C * p} ${C}"/></svg>`;
    const av = h('div', { class: 'ava' }); av.appendChild(avatar(u.look, 40));
    append(ring, [av, h('div', { class: 'lvl-num' }, String(u.level))]);
    const meChip = h('button', { class: 'me-chip', 'aria-label': 'Hồ sơ của bạn', onclick: () => go('profile') }, ring,
      h('div', { class: 'me-meta' },
        h('div', { class: 'me-name' }, h('span', { class: 'ellipsis' }, u.displayName), u.vipTier > 0 && u.vipUntil > Date.now() ? vipBadge(u.vipTier, 20) : null),
        h('div', { class: 'bar me-xp', style: { '--p': p * 100 + '%' } }, h('i')),
        h('div', { class: 'me-xptext num' }, `Cấp ${u.level} · ${fmt(u.xp)}/${fmt(u.xpNext)} KN`)));
    const topup = () => go('topup');
    const coinPill = h('div', { class: 'pill', title: 'Xu' }, coin(26), h('span', { class: 'val' }, fmt(u.coins)),
      h('button', { class: 'plus', 'aria-label': 'Nạp thêm', onclick: topup }, icon('plus', 14)));
    const gemPill = h('div', { class: 'pill', title: 'Kim cương' }, gem(26), h('span', { class: 'val' }, fmt(u.gems)),
      h('button', { class: 'plus', 'aria-label': 'Nạp kim cương', onclick: topup }, icon('plus', 14)));
    replace(bar, meChip,
      h('div', { class: 'spacer' }),
      h('div', { class: 'brand' }, logo(150, 40, false)),
      h('div', { class: 'spacer' }),
      h('div', { class: 'topbar-right' }, coinPill, gemPill,
        h('button', { class: 'btn icon ghost', 'aria-label': 'Cài đặt', title: 'Cài đặt', onclick: () => openSettings() }, icon('gear', 22))));
  };
  onUser(render);
  render();
  return bar;
}

// ------------------------------------------------------------------ dock
const DOCK: { id: string; label: string; ico: string }[] = [
  { id: 'lobby', label: 'Sảnh', ico: 'home' },
  { id: 'shop', label: 'Cửa hàng', ico: 'shop' },
  { id: 'profile', label: 'Tủ đồ', ico: 'shirt' },
  { id: 'ranking', label: 'Xếp hạng', ico: 'trophy' },
  { id: 'friends', label: 'Bạn bè', ico: 'friends' },
  { id: 'vip', label: 'VIP', ico: 'crown' },
];
export function dock(dockOf: (screen: string) => string | undefined): HTMLElement {
  const inner = h('nav', { class: 'dock-inner', 'aria-label': 'Điều hướng chính' });
  const btns = new Map<string, HTMLButtonElement>();
  for (const d of DOCK) {
    const b = h('button', { class: 'dock-btn', 'aria-label': d.label, title: d.label, onclick: () => { if (currentScreen() !== d.id) go(d.id); } }, icon(d.ico, 26), h('span', null, d.label));
    btns.set(d.id, b); inner.appendChild(b);
  }
  const sync = (id: string) => {
    const active = dockOf(id);
    for (const [k, b] of btns) { if (k === active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  };
  onNavigate(sync);
  const badge = () => {
    const u = store.user; const lb = btns.get('lobby')!;
    lb.querySelector('.dot-badge')?.remove();
    if (!u) return;
    const n = u.quests.filter((q) => q.progress >= q.goal && !q.claimed).length + (u.lastCheckin !== todayVN() ? 1 : 0);
    if (n > 0) lb.appendChild(h('span', { class: 'dot-badge' }, String(n)));
  };
  onUser(badge); badge();
  return h('div', { class: 'dock' }, inner);
}

// ------------------------------------------------------------------ settings
export function controlsHelp(): HTMLElement {
  const row = (keys: string[], what: string) => h('div', { class: 'ctl-row' }, h('div', { class: 'ctl-keys' }, keys.map((k) => h('span', { class: 'kbd' }, k))), h('div', { class: 'ctl-what' }, what));
  return h('div', { class: 'ctl-help' },
    row(['↑', '↓', '←', '→'], 'Di chuyển (hoặc W A S D)'),
    row(['Space', 'J'], 'Đặt bom nước'),
    row(['Shift', 'K'], 'Dùng vật phẩm: kim (khi bị nhốt) hoặc khiên'),
    row(['Enter'], 'Mở khung chat trong trận'),
    row(['Esc'], 'Đóng cửa sổ / tạm dừng'),
    h('div', { class: 'ctl-note' }, icon('info', 18), 'Trên điện thoại: kéo cần điều khiển bên trái, bấm nút bom và nút vật phẩm bên phải.'));
}

export function openSettings(opts: { inGame?: boolean; onExit?: () => void } = {}): void {
  const slider = (label: string, ic: string, get: () => number, set: (v: number) => void) => {
    const val = h('span', { class: 'set-val num' }, Math.round(get() * 100) + '%');
    const r = h('input', { class: 'range', type: 'range', min: '0', max: '100', value: String(Math.round(get() * 100)), 'aria-label': label }) as HTMLInputElement;
    r.style.setProperty('--p', r.value + '%');
    r.addEventListener('input', () => { const v = +r.value / 100; set(v); val.textContent = r.value + '%'; r.style.setProperty('--p', r.value + '%'); });
    r.addEventListener('change', () => audio.sfx('click'));
    return h('div', { class: 'set-row' }, h('div', { class: 'set-label' }, icon(ic, 20), label), r, val);
  };
  const fsBtn = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!document.fullscreenElement), 'aria-label': 'Toàn màn hình' });
  fsBtn.addEventListener('click', async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch { toast('Trình duyệt không cho phép toàn màn hình.', 'warn'); }
    fsBtn.setAttribute('aria-checked', String(!!document.fullscreenElement));
  });
  const body = h('div', { class: 'settings' },
    slider('Nhạc nền', 'music', () => audio.getMusicVolume(), (v) => audio.setMusicVolume(v)),
    slider('Hiệu ứng âm thanh', 'sound', () => audio.getSfxVolume(), (v) => audio.setSfxVolume(v)),
    h('div', { class: 'set-row' }, h('div', { class: 'set-label' }, icon('fullscreen', 20), 'Toàn màn hình'), h('div', { class: 'spacer' }), fsBtn),
    h('div', { class: 'set-section' }, icon('keyboard', 20), 'Điều khiển'),
    controlsHelp());
  const actions = [] as { label: any; cls?: string; onClick?: (c: () => void) => void }[];
  if (opts.inGame && opts.onExit) actions.push({ label: [icon('exit', 20), 'Rời trận'], cls: 'danger', onClick: (c) => { c(); opts.onExit!(); } });
  else if (store.user && !opts.inGame) actions.push({ label: [icon('logout', 20), 'Đăng xuất'], cls: 'ghost', onClick: async (c) => {
    if (!(await confirmDlg('Đăng xuất?', 'Bạn có chắc muốn đăng xuất khỏi Boom MaiChin?', 'Đăng xuất', 'danger'))) return;
    c(); await svc.logout(); store.user = null; go('login', {}, { fade: true });
  } });
  actions.push({ label: opts.inGame ? 'Tiếp tục chơi' : 'Xong', cls: 'aqua' });
  openModal({ title: [icon('gear', 24), ' Cài đặt'], body, actions, ribbon: undefined });
}
