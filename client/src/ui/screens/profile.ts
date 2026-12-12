import { h, replace, fmt, fmtDate, scrollCue } from '../dom';
import { icon } from '../icons';
import { characterStage, vipBadge, itemThumb } from '../artkit';
import { TEAM_COLORS, TEAM_NAMES, ALL_ITEMS } from '../../../../shared/catalog';
import { svc } from '../services';
import { store, onUser, setUser } from '../state';
import { go, type ScreenDef } from '../router';
import { openModal, errToast, toast } from '../overlay';
import { SHOP_TABS, LOOK_KEY, RARITY_LABEL, isOwned, isEquipped, equipItem } from './shop';
import { audio } from '../../audio';

const TIERS = [
  { min: 0, name: 'Tập sự', col: '#9fb0c8' }, { min: 1100, name: 'Đồng', col: '#d98a4a' }, { min: 1300, name: 'Bạc', col: '#a9bcd6' },
  { min: 1500, name: 'Vàng', col: '#ffc93c' }, { min: 1700, name: 'Bạch kim', col: '#5fd6c8' }, { min: 1900, name: 'Kim cương', col: '#7fb4ff' }, { min: 2200, name: 'Huyền thoại', col: '#c39bff' },
];
export function rankTier(rating: number): { name: string; col: string; next?: { name: string; min: number }; p: number } {
  let i = 0; while (i + 1 < TIERS.length && rating >= TIERS[i + 1].min) i++;
  const t = TIERS[i], n = TIERS[i + 1];
  return { name: t.name, col: t.col, next: n ? { name: n.name, min: n.min } : undefined, p: n ? (rating - t.min) / (n.min - t.min) : 1 };
}

export const profileScreen: ScreenDef = {
  id: 'profile', chrome: 'full', music: 'menu', dock: 'profile', order: 11,
  render() {
    let tab = SHOP_TABS[0];
    const left = h('section', { class: 'panel prof-card' });
    const wardrobe = h('div', { class: 'ward-grid scroll' });
    const tabsEl = scrollCue(h('div', { class: 'tabs', role: 'tablist' }), 'x');
    const statsEl = h('div', { class: 'stat-grid' });
    const slotsEl = h('div', { class: 'slots' });
    const tierEl = h('div', { class: 'tier-card' });
    const stage = characterStage(() => store.user?.look ?? { char: 'kiko', color: 0 }, 210, { spin: false });

    const editName = () => {
      const u = store.user!; const inp = h('input', { class: 'input', maxlength: '16', value: u.displayName, 'aria-label': 'Tên hiển thị' }) as HTMLInputElement;
      const err = h('div', { class: 'field-err' });
      openModal({ title: [icon('edit', 24), ' Đổi tên hiển thị'], body: h('div', { class: 'field' }, h('label', null, 'Tên mới (2–16 ký tự)'), inp, err),
        actions: [{ label: 'Hủy', cls: 'ghost' }, { label: 'Lưu', cls: 'primary', onClick: async (c) => {
          const v = inp.value.trim(); if (v.length < 2 || v.length > 16) { err.textContent = 'Tên cần 2–16 ký tự.'; inp.classList.add('invalid'); return; }
          const r = await svc.updateProfile(v); setUser(r.user); toast('Đã đổi tên!', 'ok'); c();
        } }] });
    };

    const render = () => {
      const u = store.user; if (!u) return;
      const vipOn = u.vipTier > 0 && u.vipUntil > Date.now();
      const p = u.xp / Math.max(1, u.xpNext);
      replace(left,
        h('div', { class: 'prof-stage' }, h('div', { class: 'pv-glow' }), stage, h('div', { class: 'pv-floor' })),
        h('div', { class: 'prof-name' }, vipOn ? vipBadge(u.vipTier, 26) : null, h('span', { class: 'ellipsis' }, u.displayName),
          h('button', { class: 'btn icon sm', 'aria-label': 'Đổi tên', title: 'Đổi tên', onclick: editName }, icon('edit', 16))),
        h('div', { class: 'prof-user' }, '@' + u.username, ' · Tham gia ' + fmtDate(u.createdAt)),
        h('div', { class: 'prof-lvl' }, h('span', { class: 'lvl-pill' }, 'Cấp ' + u.level), h('div', { class: 'bar sun grow', style: { '--p': p * 100 + '%' } }, h('i'), h('span', { class: 'bar-label num' }, `${fmt(u.xp)} / ${fmt(u.xpNext)} KN`))),
        h('div', { class: 'col', style: 'gap:6px' }, h('div', { class: 'side-label' }, icon('palette', 16), 'Màu áo'),
          h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Màu áo' }, TEAM_COLORS.map((c, i) => {
            const b = h('button', { class: 'swatch', role: 'radio', 'aria-checked': String(u.look.color === i), 'aria-label': TEAM_NAMES[i], title: TEAM_NAMES[i], style: { '--c': c } });
            b.onclick = async () => { if (u.look.color === i) return; try { const r = await svc.equip({ color: i }); setUser(r.user); audio.sfx('click'); } catch (e) { errToast(e); } };
            return b;
          }))));
      const winRate = u.stats.games ? Math.round((u.stats.wins / u.stats.games) * 100) : 0;
      const stat = (ic: string, label: string, val: string, cls = '') => h('div', { class: 'stat ' + cls }, h('div', { class: 'stat-ico' }, icon(ic, 22)), h('div', { class: 'stat-txt' }, h('b', { class: 'num' }, val), h('span', null, label)));
      replace(statsEl,
        stat('rank', 'Điểm hạng', fmt(u.rating), 'c-lilac'), stat('flag', 'Trận đã chơi', fmt(u.stats.games), 'c-aqua'),
        stat('trophy', 'Chiến thắng', fmt(u.stats.wins), 'c-sun'), stat('target', 'Tỉ lệ thắng', winRate + '%', 'c-mint'),
        stat('sword', 'Hạ gục', fmt(u.stats.kills), 'c-coral'), stat('heart', 'Giải cứu', fmt(u.stats.rescues), 'c-pink'));
      const tr = rankTier(u.rating);
      replace(tierEl,
        h('div', { class: 'tier-gem', style: { '--tc': tr.col } }, icon('trophy', 30)),
        h('div', { class: 'tier-txt' }, h('span', null, 'Bậc xếp hạng'), h('b', null, tr.name),
          h('div', { class: 'bar lilac', style: { '--p': tr.p * 100 + '%' } }, h('i')),
          h('small', { class: 'num' }, tr.next ? `Còn ${fmt(tr.next.min - u.rating)} điểm để lên ${tr.next.name}` : 'Bậc cao nhất!')));
      replace(slotsEl, ...SHOP_TABS.map((t) => {
        const id = u.look[LOOK_KEY[t.kind]] as string | undefined;
        const it = ALL_ITEMS.find((x) => x.id === id) ?? t.items[0];
        const b = h('button', { class: 'slot rar-' + it.rarity + (t === tab ? ' sel' : ''), title: t.label }, h('div', { class: 'slot-thumb' }, itemThumb(it, 48)), h('div', { class: 'slot-txt' }, h('span', null, t.label), h('b', { class: 'ellipsis' }, it.name)));
        b.onclick = () => { tab = t; render(); };
        return b;
      }));
      replace(tabsEl, ...SHOP_TABS.map((t) => { const b = h('button', { class: 'tab', role: 'tab', 'aria-selected': String(t === tab) }, icon(t.ico, 18), t.label); b.onclick = () => { tab = t; render(); }; return b; }));
      const owned = tab.items.filter(isOwned);
      const notOwned = tab.items.filter((i) => !isOwned(i));
      replace(wardrobe,
        ...owned.map((it) => {
          const eq = isEquipped(it);
          const b = h('button', { class: `ward-item rar-${it.rarity}${eq ? ' eq' : ''}`, 'aria-pressed': String(eq) },
            h('div', { class: 'ic-thumb' }, itemThumb(it, 76)), h('div', { class: 'ic-name ellipsis' }, it.name),
            eq ? h('div', { class: 'ic-badge eq' }, icon('check', 12), 'Đang dùng') : h('div', { class: 'ic-rarity' }, RARITY_LABEL[it.rarity]));
          if (!eq) b.onclick = () => equipItem(it).catch(errToast);
          return b;
        }),
        notOwned.length ? h('button', { class: 'ward-item more', onclick: () => go('shop', { tab: tab.kind }) }, icon('shop', 30), h('div', { class: 'ic-name' }, `+${notOwned.length} món trong cửa hàng`)) : null);
    };
    render();
    const off = onUser(render);
    const el = h('div', { class: 'profile page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('shirt', 30), 'Tủ đồ & Hồ sơ'), h('div', { class: 'page-sub' }, 'Phối đồ, đổi màu và xem thành tích của bạn')),
      h('div', { class: 'profile-body' },
        left,
        h('div', { class: 'prof-right' },
          h('section', { class: 'panel stats-panel' },
            h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('medal', 22), 'Thống kê'), h('div', { class: 'spacer' }),
              h('button', { class: 'btn sm', onclick: () => go('ranking') }, icon('trophy', 16), 'Bảng xếp hạng')),
            h('div', { class: 'stats-body' }, statsEl, tierEl)),
          h('section', { class: 'panel ward-panel' }, h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('sparkle', 22), 'Đang trang bị')), slotsEl, h('div', { class: 'ward-tabs' }, tabsEl), wardrobe))));
    return { el, destroy: off };
  },
};
