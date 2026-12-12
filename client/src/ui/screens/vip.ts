import { h, replace, fmt, fmtDate, confetti } from '../dom';
import { icon } from '../icons';
import { vipBadge, gem, cur } from '../artkit';
import { VIP_TIERS, type VipTier } from '../../../../shared/catalog';
import { svc } from '../services';
import { store, onUser, setUser } from '../state';
import { go, type ScreenDef } from '../router';
import { openModal } from '../overlay';
import { audio } from '../../audio';

export const vipScreen: ScreenDef = {
  id: 'vip', chrome: 'full', music: 'menu', dock: 'vip', order: 14,
  render() {
    const status = h('div', { class: 'vip-status panel' });
    const cards = h('div', { class: 'vip-cards' });
    const render = () => {
      const u = store.user;
      const active = !!u && u.vipTier > 0 && u.vipUntil > Date.now();
      const days = active ? Math.ceil((u!.vipUntil - Date.now()) / 86400_000) : 0;
      replace(status,
        h('div', { class: 'vs-badge' }, active ? vipBadge(u!.vipTier, 64) : h('div', { class: 'vs-none' }, icon('crown', 36))),
        h('div', { class: 'vs-txt' },
          h('div', { class: 'vs-title' }, active ? VIP_TIERS[u!.vipTier - 1]?.name ?? 'VIP' : 'Bạn chưa có VIP'),
          h('div', { class: 'vs-sub' }, active ? [`Còn `, h('b', null, `${days} ngày`), ` · Hết hạn ${fmtDate(u!.vipUntil)}`] : 'Mua VIP để nhận thêm xu, kinh nghiệm, kim cương mỗi ngày và đồ độc quyền!')),
        h('div', { class: 'spacer' }),
        h('div', { class: 'vs-gems' }, h('span', null, 'Kim cương của bạn'), cur('gems', u?.gems ?? 0, 24), h('button', { class: 'btn sm aqua', onclick: () => go('topup') }, icon('plus', 14), 'Nạp')));
      replace(cards, ...VIP_TIERS.map((t) => card(t)));
    };
    const card = (t: VipTier) => {
      const u = store.user;
      const cur0 = !!u && u.vipTier === t.tier && u.vipUntil > Date.now();
      const lower = !!u && u.vipTier > t.tier && u.vipUntil > Date.now();
      const best = t.tier === 3;
      const btn = h('button', { class: 'btn lg block ' + (best ? 'sun shine' : t.tier === 2 ? 'aqua' : 'primary'), disabled: lower }, lower ? 'Bạn đang có gói cao hơn' : [cur0 ? 'Gia hạn' : 'Mua', h('span', { class: 'btn-price' }, gem(22), fmt(t.priceGems))]);
      btn.onclick = () => buy(t);
      return h('div', { class: `vip-card t${t.tier}${best ? ' best' : ''}${cur0 ? ' current' : ''}` },
        best ? h('div', { class: 'vip-flag' }, 'Đáng giá nhất') : null,
        cur0 ? h('div', { class: 'vip-flag cur' }, 'Đang dùng') : null,
        h('div', { class: 'vip-top' }, h('div', { class: 'vip-badge-wrap' }, vipBadge(t.tier, 76)), h('div', { class: 'vip-top-txt' }, h('div', { class: 'vip-name' }, t.name), h('div', { class: 'vip-days' }, `${t.days} ngày`))),
        h('div', { class: 'vip-highlights' },
          h('div', null, h('b', null, `+${Math.round(t.coinBonus * 100)}%`), h('span', null, 'xu & KN')),
          h('div', null, h('b', { class: 'cur' }, gem(18), String(t.dailyGems)), h('span', null, 'mỗi ngày'))),
        h('ul', { class: 'vip-perks' }, t.perks.map((p) => h('li', null, icon('check', 16), p))),
        h('div', { class: 'vip-buy' }, btn));
    };
    const buy = (t: VipTier) => {
      const u = store.user!;
      if (u.gems < t.priceGems) {
        openModal({ title: [icon('gem', 24), ' Chưa đủ kim cương'], body: h('div', { style: 'font-weight:700;line-height:1.5' }, `Bạn cần ${fmt(t.priceGems)} kim cương để mua ${t.name}. Bản beta tặng kim cương miễn phí — nạp ngay nhé!`),
          actions: [{ label: 'Để sau', cls: 'ghost' }, { label: [icon('gem', 18), 'Đến trang nạp'], cls: 'aqua', onClick: (c) => { c(); go('topup'); } }] });
        return;
      }
      openModal({
        title: 'Xác nhận mua VIP',
        body: h('div', { class: 'buy-dlg' }, h('div', { class: 'buy-thumb vip-t' + t.tier }, vipBadge(t.tier, 96)),
          h('div', { class: 'col', style: 'gap:8px' }, h('div', { class: 'buy-name' }, `${t.name} · ${t.days} ngày`),
            h('div', { class: 'buy-rows' },
              h('div', null, h('span', null, 'Giá'), cur('gems', t.priceGems, 18)),
              h('div', null, h('span', null, 'Số dư'), cur('gems', u.gems, 18)),
              h('div', { class: 'after' }, h('span', null, 'Còn lại'), cur('gems', u.gems - t.priceGems, 18))))),
        actions: [{ label: 'Hủy', cls: 'ghost' }, { label: [icon('crown', 20), 'Mua VIP'], cls: 'sun', autofocus: true, onClick: async (c) => {
          const r = await svc.buyVip(t.id); setUser(r.user); audio.sfx('levelup'); c(); confetti(innerWidth / 2, innerHeight / 3, 90);
          openModal({ ribbon: 'Chào mừng VIP!', body: h('div', { class: 'bought' }, h('div', { class: 'bought-thumb pop-in' }, vipBadge(t.tier, 120)), h('div', { class: 'buy-name' }, `Bạn đã là ${t.name}!`), h('div', { class: 'muted', style: 'font-weight:700' }, 'Các quyền lợi đã được kích hoạt.')), actions: [{ label: 'Tuyệt vời!', cls: 'primary' }] });
        } }],
      });
    };
    render();
    const off = onUser(render);
    const el = h('div', { class: 'vip page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('crown', 30), 'Đặc quyền VIP'), h('div', { class: 'page-sub' }, 'Chơi vui hơn, lên cấp nhanh hơn, nổi bật hơn')),
      h('div', { class: 'vip-body scroll' }, status, cards));
    return { el, destroy: off };
  },
};
