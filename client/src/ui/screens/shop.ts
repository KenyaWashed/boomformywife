import { h, replace, fmt, confetti, scrollCue } from '../dom';
import { icon } from '../icons';
import { itemThumb, characterStage, cur, vipBadge, coin, gem } from '../artkit';
import { CHARACTERS, OUTFITS, HATS, BOMB_SKINS, TRAILS, type CatalogItem, type CatalogKind } from '../../../../shared/catalog';
import type { Look } from '../../../../shared/types';
import { svc } from '../services';
import { store, onUser, setUser } from '../state';
import { go, type ScreenDef } from '../router';
import { openModal, errToast, toast, busy } from '../overlay';
import { audio } from '../../audio';

export const SHOP_TABS: { kind: CatalogKind; label: string; ico: string; items: CatalogItem[] }[] = [
  { kind: 'char', label: 'Nhân vật', ico: 'user', items: CHARACTERS },
  { kind: 'outfit', label: 'Trang phục', ico: 'shirt', items: OUTFITS },
  { kind: 'hat', label: 'Mũ', ico: 'hat', items: HATS },
  { kind: 'bombSkin', label: 'Bom', ico: 'bomb', items: BOMB_SKINS },
  { kind: 'trail', label: 'Hiệu ứng', ico: 'sparkle', items: TRAILS },
];
export const RARITY_LABEL: Record<string, string> = { common: 'Thường', rare: 'Hiếm', epic: 'Sử thi', legend: 'Huyền thoại' };
export const LOOK_KEY: Record<CatalogKind, keyof Look> = { char: 'char', outfit: 'outfit', hat: 'hat', bombSkin: 'bombSkin', trail: 'trail' };

export function isEquipped(it: CatalogItem): boolean { const u = store.user; return !!u && u.look[LOOK_KEY[it.kind]] === it.id; }
export function isOwned(it: CatalogItem): boolean { const u = store.user; return !!u && (it.currency === 'free' || u.owned.includes(it.id)); }
export function vipLocked(it: CatalogItem): boolean { const u = store.user; return !!it.vipOnly && (!u || u.vipTier < it.vipOnly || u.vipUntil < Date.now()); }

export async function equipItem(it: CatalogItem, btn?: HTMLButtonElement): Promise<void> {
  const p = svc.equip({ [LOOK_KEY[it.kind]]: it.id } as Partial<Look>);
  const r = await (btn ? busy(btn, p) : p);
  setUser(r.user); audio.sfx('ready'); toast(`Đã trang bị ${it.name}`, 'ok', 1800);
}

export function itemCard(it: CatalogItem, selected: boolean, onSel: () => void): HTMLButtonElement {
  const owned = isOwned(it), eq = isEquipped(it), locked = vipLocked(it) && !owned;
  const u = store.user;
  const afford = !!u && (it.currency === 'coins' ? u.coins >= it.price : it.currency === 'gems' ? u.gems >= it.price : true);
  const price = it.currency === 'free' ? h('span', { class: 'price free' }, 'Miễn phí') : h('span', { class: 'price' + (afford ? '' : ' cant'), title: afford ? undefined : 'Chưa đủ để mua' }, cur(it.currency === 'coins' ? 'coins' : 'gems', it.price, 18));
  const b = h('button', { class: `item-card rar-${it.rarity}${selected ? ' sel' : ''}${owned ? ' owned' : ''}${locked ? ' locked' : ''}`, 'aria-pressed': String(selected), 'aria-label': it.name },
    h('div', { class: 'ic-rarity' }, RARITY_LABEL[it.rarity]),
    h('div', { class: 'ic-thumb' }, itemThumb(it, 110, selected)),
    locked ? h('div', { class: 'ic-lock' }, vipBadge(it.vipOnly!, 22), `VIP ${it.vipOnly}`) : null,
    h('div', { class: 'ic-name ellipsis' }, it.name),
    h('div', { class: 'ic-foot' }, eq ? h('span', { class: 'price eq' }, icon('check', 14), 'Đang dùng') : owned ? h('span', { class: 'price owned' }, icon('check', 14), 'Đã sở hữu') : price));
  b.onclick = onSel;
  return b;
}

export const shopScreen: ScreenDef = {
  id: 'shop', chrome: 'full', music: 'menu', dock: 'shop', order: 10,
  render(params) {
    let tab = SHOP_TABS.find((t) => t.kind === params.tab) ?? SHOP_TABS[0];
    let sel: CatalogItem = tab.items.find((i) => i.currency !== 'free') ?? tab.items[0];
    if (params.item) { for (const t of SHOP_TABS) { const f = t.items.find((i) => i.id === params.item); if (f) { tab = t; sel = f; } } }
    const tabsEl = scrollCue(h('div', { class: 'tabs shop-tabs', role: 'tablist' }), 'x');
    const grid = h('div', { class: 'item-grid scroll' });
    const preview = h('div', { class: 'preview' });
    const previewLook = (): Look => {
      const base = store.user?.look ?? { char: 'kiko', color: 0 };
      return { ...base, [LOOK_KEY[sel.kind]]: sel.id };
    };
    const stage = characterStage(previewLook, 220, { spin: sel.kind === 'char' || sel.kind === 'outfit' });

    const renderTabs = () => replace(tabsEl, ...SHOP_TABS.map((t) => {
      const b = h('button', { class: 'tab', role: 'tab', 'aria-selected': String(t === tab) }, icon(t.ico, 18), t.label);
      b.onclick = () => { tab = t; sel = t.items.find((i) => !isOwned(i)) ?? t.items[0]; renderAll(); };
      return b;
    }));
    const renderGrid = () => replace(grid, ...tab.items.map((it) => itemCard(it, it === sel, () => { sel = it; audio.sfx('click'); renderGrid(); renderPreview(); })));
    const renderPreview = () => {
      const owned = isOwned(sel), eq = isEquipped(sel), locked = vipLocked(sel) && !owned;
      const u = store.user;
      let act: HTMLElement;
      if (eq) act = h('button', { class: 'btn lg block', disabled: true }, icon('check', 22), 'Đang trang bị');
      else if (owned) { const b = h('button', { class: 'btn lg block aqua' }, icon('shirt', 22), 'Trang bị ngay'); b.onclick = () => equipItem(sel, b).then(renderAll).catch(errToast); act = b; }
      else if (locked) act = h('button', { class: 'btn lg block sun', onclick: () => go('vip') }, icon('crown', 22), `Cần VIP ${sel.vipOnly} — Xem VIP`);
      else {
        const afford = !u ? false : sel.currency === 'coins' ? u.coins >= sel.price : u.gems >= sel.price;
        const bal = !u ? 0 : sel.currency === 'coins' ? u.coins : u.gems;
        const b = afford
          ? h('button', { class: 'btn lg block primary' }, icon('shop', 22), 'Mua', h('span', { class: 'btn-price' }, sel.currency === 'coins' ? coin(22) : gem(22), fmt(sel.price)))
          : h('button', { class: 'btn lg block short', title: 'Không đủ ' + (sel.currency === 'coins' ? 'xu' : 'kim cương') },
            sel.currency === 'coins' ? coin(22) : gem(22), `Thiếu ${fmt(sel.price - bal)} ${sel.currency === 'coins' ? 'xu' : 'kim cương'}`);
        b.onclick = () => (afford ? buyDialog(sel, renderAll) : notEnough(sel));
        act = b;
      }
      replace(preview,
        h('div', { class: 'pv-stage rar-' + sel.rarity }, h('div', { class: 'pv-glow' }), sel.kind === 'bombSkin' || sel.kind === 'trail' ? h('div', { class: 'pv-item' }, itemThumb(sel, 150, true)) : stage, h('div', { class: 'pv-floor' })),
        h('div', { class: 'pv-info' },
          h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, h('span', { class: 'tag rar rar-' + sel.rarity }, RARITY_LABEL[sel.rarity]), sel.vipOnly ? h('span', { class: 'tag sun' }, icon('crown', 12), `VIP ${sel.vipOnly}`) : null, h('span', { class: 'tag ghost' }, tab.label)),
          h('div', { class: 'pv-name' }, sel.name),
          h('div', { class: 'pv-desc' }, sel.desc || 'Giữ phong cách tối giản.'),
          h('div', { class: 'pv-price' }, owned ? h('span', { class: 'tag mint' }, icon('check', 12), 'Đã sở hữu') : sel.currency === 'free' ? h('span', { class: 'tag mint' }, 'Miễn phí') : cur(sel.currency === 'coins' ? 'coins' : 'gems', sel.price, 26))),
        act);
    };
    const renderAll = () => { renderTabs(); renderGrid(); renderPreview(); };
    renderAll();
    const off = onUser(() => { renderGrid(); renderPreview(); });

    const el = h('div', { class: 'shop page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('shop', 30), 'Cửa hàng'), h('div', { class: 'page-sub' }, 'Sắm đồ thật xinh để tỏa sáng trên đảo bom nước!'), h('div', { class: 'spacer' }), tabsEl),
      h('div', { class: 'shop-body' }, h('section', { class: 'panel shop-grid-panel' }, grid), h('section', { class: 'panel preview-panel' }, preview)));
    return { el, destroy: () => { off(); } };
  },
};

function notEnough(it: CatalogItem): void {
  const gems = it.currency === 'gems';
  openModal({
    title: [icon('warn', 24), gems ? ' Không đủ kim cương' : ' Không đủ xu'],
    body: h('div', { style: 'font-weight:700;line-height:1.5' }, gems ? 'Nạp thêm kim cương (miễn phí trong bản beta) để mua vật phẩm này nhé!' : 'Chơi thêm vài trận và làm nhiệm vụ hằng ngày để kiếm thêm xu nhé!'),
    actions: [{ label: 'Để sau', cls: 'ghost' }, gems ? { label: [icon('gem', 18), 'Nạp kim cương'], cls: 'aqua', onClick: (c) => { c(); go('topup'); } } : { label: [icon('play', 18), 'Đi chơi'], cls: 'primary', onClick: (c) => { c(); go('lobby'); } }],
  });
}

function buyDialog(it: CatalogItem, after: () => void): void {
  const u = store.user!;
  const isCoins = it.currency === 'coins';
  const bal = isCoins ? u.coins : u.gems;
  openModal({
    title: 'Xác nhận mua',
    body: h('div', { class: 'buy-dlg' },
      h('div', { class: 'buy-thumb rar-' + it.rarity }, itemThumb(it, 110, true)),
      h('div', { class: 'col', style: 'gap:8px' },
        h('div', { class: 'buy-name' }, it.name), h('span', { class: 'tag rar rar-' + it.rarity, style: 'align-self:flex-start' }, RARITY_LABEL[it.rarity]),
        h('div', { class: 'buy-rows' },
          h('div', null, h('span', null, 'Giá'), cur(isCoins ? 'coins' : 'gems', it.price, 18)),
          h('div', null, h('span', null, 'Số dư hiện tại'), cur(isCoins ? 'coins' : 'gems', bal, 18)),
          h('div', { class: 'after' }, h('span', null, 'Còn lại sau khi mua'), cur(isCoins ? 'coins' : 'gems', bal - it.price, 18))))),
    actions: [
      { label: 'Hủy', cls: 'ghost' },
      { label: [icon('shop', 20), 'Mua ngay'], cls: 'primary', autofocus: true, onClick: async (close) => {
        const r = await svc.buy(it.id); setUser(r.user); audio.sfx('buy'); close();
        confetti(innerWidth / 2, innerHeight / 2, 50);
        openModal({ ribbon: 'Mua thành công!', body: h('div', { class: 'bought' }, h('div', { class: 'bought-thumb pop-in rar-' + it.rarity }, itemThumb(it, 140, true)), h('div', { class: 'buy-name' }, it.name)),
          actions: [{ label: 'Để sau', cls: 'ghost', onClick: (c) => { c(); after(); } }, { label: [icon('shirt', 20), 'Trang bị luôn'], cls: 'aqua', autofocus: true, onClick: async (c) => { await equipItem(it); c(); after(); } }] });
      } },
    ],
  });
}
