import { h, replace } from '../dom';
import { icon } from '../icons';
import { avaFrame, vipBadge } from '../artkit';
import type { FriendEntry } from '../../../../shared/protocol';
import { svc } from '../services';
import { type ScreenDef } from '../router';
import { busy, errToast, toast, spinner, emptyState, confirmDlg } from '../overlay';

export const friendsScreen: ScreenDef = {
  id: 'friends', chrome: 'full', music: 'menu', dock: 'friends', order: 13,
  render() {
    let friends: FriendEntry[] = [];
    let filter: 'all' | 'online' = 'all';
    const list = h('div', { class: 'fr-list scroll' }, spinner('Đang tải bạn bè…'));
    const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
    const countOn = h('b', { class: 'num' }, '0');
    const countAll = h('b', { class: 'num' }, '0');
    const render = () => {
      const on = friends.filter((f) => f.online).length;
      countOn.textContent = String(on); countAll.textContent = String(friends.length);
      replace(tabsEl, ...(['all', 'online'] as const).map((k) => {
        const b = h('button', { class: 'tab', role: 'tab', 'aria-selected': String(filter === k) }, k === 'all' ? `Tất cả (${friends.length})` : [h('span', { class: 'online-dot' }), ` Đang online (${on})`]);
        b.onclick = () => { filter = k; render(); }; return b;
      }));
      const vis = friends.filter((f) => filter === 'all' || f.online).sort((a, b) => Number(b.online) - Number(a.online));
      if (!vis.length) { replace(list, emptyState('friends', friends.length ? 'Chưa có bạn nào đang online.' : 'Bạn chưa có bạn bè nào. Thêm bạn bằng tên đăng nhập nhé!')); return; }
      replace(list, ...vis.map((f) => {
        const ava = avaFrame(f.look, 56);
        const rm = h('button', { class: 'btn icon sm ghost', 'aria-label': 'Xóa bạn ' + f.displayName, title: 'Xóa bạn' }, icon('trash', 16));
        rm.onclick = async () => {
          if (!(await confirmDlg('Xóa bạn?', `Xóa ${f.displayName} khỏi danh sách bạn bè?`, 'Xóa', 'danger'))) return;
          try { friends = await busy(rm, svc.removeFriend(f.id)); render(); toast('Đã xóa bạn.', 'ok'); } catch (e) { errToast(e); }
        };
        return h('div', { class: 'fr-row' + (f.online ? ' on' : '') },
          h('div', { class: 'fr-ava' }, ava, h('span', { class: 'online-dot' + (f.online ? '' : ' off') })),
          h('div', { class: 'fr-info' },
            h('div', { class: 'fr-name' }, h('span', { class: 'ellipsis' }, f.displayName), f.vipTier > 0 ? vipBadge(f.vipTier, 18) : null),
            h('div', { class: 'fr-sub' }, h('span', { class: 'tag ghost' }, 'Cấp ' + f.level), h('span', { class: 'muted ellipsis' }, '@' + f.username), h('span', { class: 'fr-state ' + (f.online ? 'on' : '') }, f.online ? 'Đang online' : 'Ngoại tuyến'))),
          h('button', { class: 'btn sm ' + (f.online ? 'aqua' : ''), disabled: !f.online, onclick: () => toast(`Đã gửi lời mời đến ${f.displayName}! (Tính năng mời vào phòng sắp ra mắt)`, 'info', 3200) }, icon('invite', 16), 'Mời'),
          rm);
      }));
    };
    const input = h('input', { class: 'input', maxlength: '16', placeholder: 'Nhập tên đăng nhập của bạn bè', 'aria-label': 'Tên đăng nhập', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const addBtn = h('button', { class: 'btn primary' }, icon('plus', 18), 'Kết bạn');
    const add = async () => {
      const name = input.value.trim().toLowerCase();
      if (name.length < 3) { toast('Tên đăng nhập cần ít nhất 3 ký tự.', 'warn'); input.focus(); return; }
      try { friends = await busy(addBtn, svc.addFriend(name)); input.value = ''; render(); toast(`Đã thêm ${name} vào danh sách bạn!`, 'ok'); } catch (e) { errToast(e); }
    };
    addBtn.onclick = add;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    svc.friends().then((f) => { friends = f; render(); }).catch((e) => replace(list, emptyState('warn', (e as Error).message)));
    render();
    replace(list, spinner('Đang tải bạn bè…'));
    const el = h('div', { class: 'friends page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('friends', 30), 'Bạn bè'), h('div', { class: 'page-sub' }, 'Cùng nhau thả bom vui hơn gấp bội!')),
      h('div', { class: 'fr-body' },
        h('section', { class: 'panel fr-main' }, h('div', { class: 'panel-head' }, tabsEl), list),
        h('aside', { class: 'fr-side' },
          h('section', { class: 'panel pad fr-add' }, h('div', { class: 'panel-title' }, icon('invite', 22), 'Thêm bạn'), h('div', { class: 'muted', style: 'font-weight:700;font-size:13.5px' }, 'Hỏi tên đăng nhập của bạn bè rồi nhập vào đây.'), h('div', { class: 'input-wrap' }, icon('search', 18), input), addBtn),
          h('section', { class: 'panel pad fr-stats' }, h('div', { class: 'fr-stat' }, icon('users', 26), h('div', null, countAll, h('span', null, 'bạn bè'))), h('div', { class: 'fr-stat on' }, h('span', { class: 'online-dot' }), h('div', null, countOn, h('span', null, 'đang online')))),
          h('section', { class: 'panel pad fr-tip' }, icon('info', 20), h('div', null, h('b', null, 'Mẹo: '), 'Cứu đồng đội bị nhốt trong bong bóng bằng cách chạm vào họ — làm nhiệm vụ “Cứu đồng đội” nhận thêm xu!')))));
    return { el };
  },
};
