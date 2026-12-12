import { h, replace, fmt, fmtVnd, countUp, confetti } from '../dom';
import { icon } from '../icons';
import { gemPile, gem, cur } from '../artkit';
import { TOPUP_PACKS, type TopupPack } from '../../../../shared/catalog';
import { svc } from '../services';
import type { PublicUser } from '../../../../shared/protocol';
import { store, onUser, setUser } from '../state';
import { go, type ScreenDef } from '../router';
import { openModal } from '../overlay';
import { audio } from '../../audio';

/** First top-up ever doubles (gems + bonus). Comes from the server's user data (`firstTopup`); undefined = false. */
export function isFirstTopup(u: PublicUser | null = store.user): boolean { return u?.firstTopup === true; }
const isFirst = () => isFirstTopup();

export const topupScreen: ScreenDef = {
  id: 'topup', chrome: 'full', music: 'menu', dock: undefined, order: 15,
  render() {
    const grid = h('div', { class: 'packs' });
    const bal = h('div', { class: 'tu-balance' });
    const perks = h('div', { class: 'tu-perks' });
    const render = () => {
      const first = isFirst();
      replace(perks,
        perk('crown', '#ffb020', 'Mở VIP', 'Nhân thưởng xu, KN và nhận kim cương mỗi ngày', () => go('vip')),
        perk('shop', '#ff6b5b', 'Đồ hiếm', 'Trang phục, bom và hiệu ứng chỉ bán bằng kim cương', () => go('shop')),
        first
          ? perk('gift', '#9b7bff', 'Nhân đôi lần đầu', 'Lần nạp đầu tiên của tài khoản được x2 kim cương (cả phần thưởng)', null)
          : perk('calendar', '#29c7d8', 'Điểm danh mỗi ngày', 'Đăng nhập liên tục 7 ngày để nhận thêm kim cương miễn phí', () => go('lobby', { popup: 'checkin' })));
      replace(bal, h('span', null, 'Số dư'), cur('gems', store.user?.gems ?? 0, 26));
      replace(grid, ...TOPUP_PACKS.map((p, i) => {
        const total = p.gems + p.bonus;
        const b = h('button', { class: 'pack' + (p.tag ? ' tagged' : '') + (i === 4 ? ' best' : ''), 'aria-label': `Gói ${p.gems} kim cương` },
          p.tag ? h('div', { class: 'pack-tag' }, p.tag) : null,
          first ? h('div', { class: 'pack-x2' }, h('b', null, 'x2'), h('span', null, 'lần đầu')) : null,
          h('div', { class: 'pack-art' }, gemPile(i + 1, 176, 130)),
          h('div', { class: 'pack-gems num' }, gem(24), fmt(p.gems)),
          p.bonus ? h('div', { class: 'pack-bonus' }, `+${fmt(p.bonus)} thưởng`) : h('div', { class: 'pack-bonus none' }, 'Gói khởi đầu'),
          h('div', { class: 'pack-total num' }, `Nhận ${fmt(first ? total * 2 : total)} kim cương`),
          h('div', { class: 'pack-price' }, h('s', { class: 'num' }, fmtVnd(p.priceVnd)), h('b', null, 'Miễn phí')));
        b.onclick = () => checkout(p);
        return b;
      }));
    };
    const checkout = (p: TopupPack) => {
      const first = isFirst();
      const total = (p.gems + p.bonus) * (first ? 2 : 1);
      const m = openModal({
        title: [icon('gem', 24), ' Thanh toán thử nghiệm'],
        body: h('div', { class: 'checkout' },
          h('div', { class: 'beta-note' }, icon('info', 20), h('div', null, h('b', null, 'Không thu tiền thật.'), ' Đây là bản beta, kim cương được tặng miễn phí. Không cần nhập thẻ hay tài khoản ngân hàng.')),
          h('div', { class: 'co-rows' },
            h('div', null, h('span', null, 'Gói'), h('b', { class: 'cur' }, gem(18), `${fmt(p.gems)} kim cương`)),
            p.bonus ? h('div', null, h('span', null, 'Thưởng thêm'), h('b', null, `+${fmt(p.bonus)}`)) : null,
            first ? h('div', null, h('span', null, 'Ưu đãi lần đầu'), h('b', { class: 'x2' }, 'x2')) : null,
            h('div', null, h('span', null, 'Giá tham khảo'), h('s', { class: 'num' }, fmtVnd(p.priceVnd))),
            h('div', { class: 'co-total' }, h('span', null, 'Thanh toán'), h('b', { class: 'num' }, '0đ')),
            h('div', { class: 'co-total get' }, h('span', null, 'Bạn nhận được'), h('b', { class: 'cur' }, gem(22), fmt(total))))),
        actions: [
          { label: 'Hủy', cls: 'ghost' },
          { label: [icon('check', 20), 'Xác nhận nhận quà'], cls: 'primary', autofocus: true, onClick: async () => {
            const before = store.user?.gems ?? 0;
            const r = await svc.topup(p.id);
            m.close(); success(Math.max(0, r.user.gems - before), r.user.gems, r.receiptId, first); setUser(r.user);
          } },
        ],
      });
    };
    const success = (got: number, balance: number, receipt: string, doubled: boolean) => {
      audio.sfx('coins');
      const num = h('b', { class: 'tu-got-num num' }, '+0');
      openModal({ ribbon: 'Nạp thành công!', cls: 'tu-success',
        body: h('div', { class: 'tu-done' },
          h('div', { class: 'tu-burst' }, h('div', { class: 'tu-rays' }), h('div', { class: 'pop-in' }, gemPile(6, 190, 140))),
          h('div', { class: 'tu-got-label' }, 'Bạn đã nhận'),
          h('div', { class: 'tu-got' }, num, gem(46)),
          doubled ? h('div', { class: 'tu-got-x2' }, h('b', null, 'x2'), 'Ưu đãi nạp lần đầu') : null,
          h('div', { class: 'tu-newbal' }, h('span', null, 'Số dư mới'), cur('gems', balance, 20)),
          h('div', { class: 'tu-receipt' }, 'Mã giao dịch thử: ' + receipt)),
        actions: [{ label: 'Đến cửa hàng', cls: 'ghost', onClick: (c) => { c(); go('shop'); } }, { label: 'Tuyệt vời!', cls: 'primary', autofocus: true }] });
      setTimeout(() => { countUp(num, 0, got, 1100, '+'); confetti(innerWidth / 2, innerHeight / 2, 70); }, 300);
    };
    function perk(ic: string, col: string, title: string, txt: string, onClick: (() => void) | null) {
      return h(onClick ? 'button' : 'div', { class: 'tu-perk', onclick: onClick ?? undefined },
        h('div', { class: 'tu-perk-ico', style: { '--pc': col } }, icon(ic, 24)), h('div', null, h('b', null, title), h('small', null, txt)));
    }
    render();
    const off = onUser(render);
    const el = h('div', { class: 'topup page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('gem', 30), 'Nạp kim cương'), h('div', { class: 'spacer' }), bal),
      h('div', { class: 'beta-banner' }, h('div', { class: 'bb-ico' }, icon('gift', 28)),
        h('div', null, h('b', null, 'Bản beta: không thu tiền thật — kim cương được tặng miễn phí'), h('div', null, 'Chọn gói bất kỳ để nhận kim cương ngay. Không cần thẻ, không cần tài khoản ngân hàng.'))),
      h('div', { class: 'topup-body scroll' }, grid,
        perks,
        h('div', { class: 'tu-foot' }, icon('info', 18), 'Kim cương dùng để mua VIP và vật phẩm hiếm trong cửa hàng. Giá hiển thị chỉ để tham khảo.')));
    return { el, destroy: off };
  },
};
