import { h, fmt, fmtTime, replace, isMobile, append, scrollCue } from '../dom';
import { icon } from '../icons';
import { mapThumb, vipBadge, cur } from '../artkit';
import { MAPS, QUESTS } from '../../../../shared/catalog';
import type { RoomSummary } from '../../../../shared/protocol';
import { svc, openLobby, isNetError, type LobbyConn } from '../services';
import { store, onUser, setUser, todayVN } from '../state';
import { go, type ScreenDef } from '../router';
import { busy, errToast, toast, spinner, emptyState, confirmDlg } from '../overlay';
import { practiceDialog, createRoomDialog, checkinDialog, joinCodeDialog } from '../dialogs';
import type { ChatLine } from '../mock';
import { audio } from '../../audio';

const mapName = (id: string) => MAPS.find((m) => m.id === id)?.name ?? id;

export function chatPanel(title: string, sub: HTMLElement | null, send: (t: string) => void, opts: { compact?: boolean } = {}): { el: HTMLElement; add(l: ChatLine): void } {
  const list = h('div', { class: 'chat-list scroll', role: 'log', 'aria-live': 'polite' });
  const input = h('input', { class: 'input sm', maxlength: '120', placeholder: 'Nhập tin nhắn…', 'aria-label': 'Tin nhắn' }) as HTMLInputElement;
  const doSend = () => { const t = input.value.trim(); if (!t) return; send(t); input.value = ''; audio.sfx('chat'); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSend(); });
  const el = h('section', { class: 'panel chat-panel' + (opts.compact ? ' compact' : '') },
    h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('chat', 22), title), h('div', { class: 'spacer' }), sub),
    list,
    h('div', { class: 'chat-input' }, input, h('button', { class: 'btn icon sm aqua', 'aria-label': 'Gửi', onclick: doSend }, icon('send', 18))));
  return {
    el,
    add(l: ChatLine) {
      const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      const mine = l.from === store.user?.id;
      list.appendChild(l.system
        ? h('div', { class: 'chat-sys' }, icon('info', 16), l.text)
        : h('div', { class: 'chat-line' + (mine ? ' mine' : '') + (l.vipTier >= 3 ? ' vip-gold' : '') },
          h('div', { class: 'chat-meta' }, l.vipTier > 0 ? vipBadge(l.vipTier, 16) : null, h('span', { class: 'chat-name vip' + l.vipTier }, l.name), h('span', { class: 'chat-time' }, fmtTime(l.ts))),
          h('div', { class: 'chat-text' }, l.text)));
      while (list.children.length > 80) list.firstElementChild?.remove();
      if (near || mine) list.scrollTop = list.scrollHeight;
    },
  };
}

export function questsPanel(): HTMLElement {
  const body = h('div', { class: 'quest-list' });
  const checkBtn = h('button', { class: 'btn sm sun checkin-btn', onclick: () => checkinDialog() }, icon('calendar', 16), 'Điểm danh');
  const render = () => {
    const u = store.user; if (!u) return;
    checkBtn.querySelector('.dot-badge')?.remove();
    if (u.lastCheckin !== todayVN()) checkBtn.appendChild(h('span', { class: 'dot-badge' }, '!'));
    replace(body, ...u.quests.map((q) => {
      const d = QUESTS.find((x) => x.id === q.id);
      const done = q.progress >= q.goal;
      const p = Math.min(1, q.progress / Math.max(1, q.goal));
      const btn = q.claimed
        ? h('span', { class: 'q-chip got' }, icon('check', 14), 'Đã nhận')
        : done ? h('button', { class: 'btn sm mint shine' }, icon('gift', 16), 'Nhận')
          : h('span', { class: 'q-chip todo num', title: 'Chưa hoàn thành' }, `${Math.round(p * 100)}%`);
      if (!q.claimed && done) btn.addEventListener('click', async () => {
        try { const r = await busy(btn, svc.claimQuest(q.id)); setUser(r.user); audio.sfx('coins'); toast(`Đã nhận thưởng “${d?.name ?? q.id}”!`, 'ok'); } catch (e) { errToast(e); }
      });
      return h('div', { class: 'quest' + (q.claimed ? ' claimed' : done ? ' done' : '') },
        h('div', { class: 'quest-top' }, h('div', { class: 'quest-name' }, d?.name ?? q.id), btn),
        h('div', { class: 'quest-mid' },
          h('div', { class: 'bar ' + (done ? 'mint' : 'sun'), style: { '--p': p * 100 + '%' } }, h('i'), h('span', { class: 'bar-label num' }, `${Math.min(q.progress, q.goal)}/${q.goal}`)),
          d ? h('div', { class: 'q-rew' }, cur('coins', d.coins, 16), d.gems ? cur('gems', d.gems, 16) : null, h('span', { class: 'xp-chip' }, `+${d.xp} KN`)) : null));
    }));
  };
  const off = onUser(render); render();
  const el = h('section', { class: 'panel quests-panel' },
    h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('target', 22), h('span', { class: 'ellipsis' }, 'Nhiệm vụ ngày')), h('div', { class: 'spacer' }), checkBtn),
    body);
  (el as any)._off = off;
  return el;
}

export const lobbyScreen: ScreenDef = {
  id: 'lobby', chrome: 'full', music: 'lobby', dock: 'lobby', order: 0,
  render(params) {
    let lobby: LobbyConn | null = null;
    let rooms: RoomSummary[] = [];
    const f = { mode: 'all' as 'all' | 'ffa' | 'team', map: 'all', status: 'all' as 'all' | 'waiting' | 'playing', hideLocked: false };

    // ---------- actions
    const quickBtn = h('button', { class: 'act act-quick shine' },
      h('div', { class: 'act-ico' }, icon('play', 34)), h('div', { class: 'act-txt' }, h('b', null, 'Chơi nhanh'), h('span', null, 'Vào ngay một phòng đang chờ')));
    quickBtn.addEventListener('click', async () => {
      try { const id = await busy(quickBtn, svc.quickRoom()); go('room', { roomId: id }); }
      catch (e) {
        if (isNetError(e)) { if (await confirmDlg('Không kết nối được máy chủ', 'Chơi luyện tập với máy trong lúc chờ nhé?', 'Luyện tập', 'aqua')) practiceDialog(); }
        else errToast(e);
      }
    });
    const actions = h('div', { class: 'lobby-actions' }, quickBtn,
      h('div', { class: 'act-row' },
        h('button', { class: 'act act-create', onclick: () => createRoomDialog() }, h('div', { class: 'act-ico' }, icon('plus', 26)), h('div', { class: 'act-txt' }, h('b', null, 'Tạo phòng'), h('span', null, 'Tự chọn bản đồ, mời bạn bè'))),
        h('button', { class: 'act act-practice', onclick: () => practiceDialog() }, h('div', { class: 'act-ico' }, icon('robot', 26)), h('div', { class: 'act-txt' }, h('b', null, 'Luyện tập'), h('span', null, 'Đấu với máy, không cần mạng')))));

    // ---------- rooms
    const listEl = h('div', { class: 'room-list scroll' }, spinner('Đang tải danh sách phòng…'));
    const countEl = h('span', { class: 'tag ghost num' }, '0 phòng');
    const countShort = h('span', { class: 'rooms-title-short num' }, 'Phòng');
    const renderRooms = (anim = true) => {
      listEl.classList.toggle('calm', !anim); // live pushes must not replay the row entrance animation
      const vis = rooms.filter((r) => (f.mode === 'all' || r.mode === f.mode) && (f.map === 'all' || r.mapId === f.map) && (f.status === 'all' || r.status === f.status) && !(f.hideLocked && r.locked));
      countEl.textContent = `${vis.length} phòng`;
      countShort.textContent = `${vis.length} phòng`;
      if (!vis.length) { replace(listEl, emptyState('search', rooms.length ? 'Không có phòng nào khớp bộ lọc.' : 'Chưa có phòng nào. Tạo phòng đầu tiên nhé!', h('button', { class: 'btn sm aqua', onclick: () => createRoomDialog() }, icon('plus', 16), 'Tạo phòng'))); return; }
      replace(listEl, ...vis.map((r) => {
        const full = r.players >= r.max; const playing = r.status === 'playing';
        const join = h('button', { class: 'btn sm ' + (playing || full ? '' : 'primary'), disabled: playing || full }, playing ? icon('play', 14) : full ? 'Đầy' : 'Vào');
        if (playing) join.title = 'Phòng đang chơi';
        join.addEventListener('click', () => {
          if (r.locked) joinCodeDialog(() => rooms, { code: r.id }); // asks for the password and checks it before leaving the lobby
          else go('room', { roomId: r.id });
        });
        return h('div', { class: 'room-row' + (playing ? ' playing' : '') },
          h('div', { class: 'room-map thumb' }, mapThumb(r.mapId, 64, 54)),
          h('div', { class: 'room-info' },
            h('div', { class: 'room-name' }, h('span', { class: 'room-id num' }, '#' + r.id), h('span', { class: 'ellipsis' }, r.name), r.locked ? icon('lock', 16, 'lock-ico') : null),
            h('div', { class: 'room-sub' },
              h('span', { class: 'tag ' + (r.mode === 'team' ? 'lilac' : 'aqua') }, r.mode === 'team' ? 'Đồng đội' : 'Đấu đơn'),
              h('span', { class: 'room-mapname' }, icon('map', 14), h('span', { class: 'ellipsis' }, mapName(r.mapId))),
              playing ? h('span', { class: 'status-pill playing' }, 'Đang chơi') : h('span', { class: 'room-host' }, icon('crown', 14), h('span', { class: 'ellipsis' }, r.hostName)))),
          h('div', { class: 'room-players' },
            h('div', { class: 'seats-mini' }, Array.from({ length: r.max }, (_, i) => h('i', { class: i < r.players ? 'on' : '' }))),
            h('div', { class: 'num tiny' }, `${r.players}/${r.max}`)),
          join);
      }));
    };
    const refresh = async (btn?: HTMLButtonElement) => {
      try { rooms = await (btn ? busy(btn, svc.rooms()) : svc.rooms()); renderRooms(); }
      catch (e) { replace(listEl, emptyState('warn', (e as Error).message, h('button', { class: 'btn sm', onclick: () => refresh() }, icon('refresh', 16), 'Thử lại'))); }
    };
    const chip = (label: string, on: () => boolean, set: () => void, group: HTMLElement[]) => {
      const b = h('button', { class: 'chip', 'aria-pressed': String(on()) }, label);
      b.onclick = () => { set(); for (const x of group) x.dispatchEvent(new Event('sync')); renderRooms(); };
      b.addEventListener('sync', () => b.setAttribute('aria-pressed', String(on())));
      group.push(b); return b;
    };
    const modeG: HTMLElement[] = [];
    const statusG: HTMLElement[] = [];
    const mapSel = h('select', { class: 'input sm map-sel', 'aria-label': 'Lọc theo bản đồ' }, h('option', { value: 'all' }, 'Mọi bản đồ'), MAPS.map((m) => h('option', { value: m.id }, m.name))) as HTMLSelectElement;
    mapSel.onchange = () => { f.map = mapSel.value; renderRooms(); };
    const lockT = h('button', { class: 'chip', 'aria-pressed': 'false' }, icon('lock', 14), 'Ẩn phòng khóa');
    lockT.onclick = () => { f.hideLocked = !f.hideLocked; lockT.setAttribute('aria-pressed', String(f.hideLocked)); renderRooms(); };
    const refreshBtn = h('button', { class: 'btn icon sm', 'aria-label': 'Làm mới', title: 'Làm mới' }, icon('refresh', 18));
    const codeBtn = h('button', { class: 'btn sm sun code-btn', title: 'Vào phòng bằng mã 4 số', onclick: () => joinCodeDialog(() => rooms) }, h('span', { class: 'code-hash' }, '#'), h('span', { class: 'code-lbl-long' }, 'Nhập mã phòng'), h('span', { class: 'code-lbl-short' }, 'Mã phòng'));
    refreshBtn.onclick = () => refresh(refreshBtn);
    const roomsPanel = h('section', { class: 'panel rooms-panel' },
      h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('users', 22), h('span', { class: 'ellipsis rooms-title-long' }, 'Danh sách phòng'), countShort), countEl, h('div', { class: 'spacer' }), codeBtn, refreshBtn),
      scrollCue(h('div', { class: 'room-filters' },
        h('div', { class: 'chips' },
          chip('Tất cả', () => f.mode === 'all', () => (f.mode = 'all'), modeG), chip('Đấu đơn', () => f.mode === 'ffa', () => (f.mode = 'ffa'), modeG), chip('Đồng đội', () => f.mode === 'team', () => (f.mode = 'team'), modeG)),
        h('div', { class: 'chips' },
          chip('Mọi trạng thái', () => f.status === 'all', () => (f.status = 'all'), statusG), chip('Đang chờ', () => f.status === 'waiting', () => (f.status = 'waiting'), statusG), chip('Đang chơi', () => f.status === 'playing', () => (f.status = 'playing'), statusG)),
        h('div', { class: 'chips' }, mapSel, lockT)), 'x'),
      listEl);

    // ---------- chat
    const onlineEl = h('span', { class: 'online-count', title: 'Người chơi đang online' }, h('span', { class: 'online-dot' }), h('b', { class: 'num' }, '…'), ' online');
    const chat = chatPanel('Kênh thế giới', onlineEl, (t) => { try { lobby?.sendChat(t); } catch (e) { errToast(e); } });

    // ---------- layout
    const quests = questsPanel();
    const mobileTabs = h('div', { class: 'tabs lobby-tabs', role: 'tablist' });
    const sections = { rooms: roomsPanel, quests, chat: chat.el };
    let mtab: keyof typeof sections = 'rooms';
    const tabBtns = (Object.keys(sections) as (keyof typeof sections)[]).map((k) => {
      const b = h('button', { class: 'tab', role: 'tab', 'aria-selected': String(k === mtab) }, icon(k === 'rooms' ? 'users' : k === 'quests' ? 'target' : 'chat', 18), k === 'rooms' ? 'Phòng' : k === 'quests' ? 'Nhiệm vụ' : 'Trò chuyện');
      b.onclick = () => { mtab = k; for (const x of tabBtns) x.setAttribute('aria-selected', String(x === b)); el.dataset.mtab = k; };
      return b;
    });
    append(mobileTabs, tabBtns);
    const el = h('div', { class: 'lobby', 'data-mtab': 'rooms' },
      h('div', { class: 'lobby-left' }, actions, quests),
      h('div', { class: 'lobby-center' }, mobileTabs, roomsPanel),
      h('div', { class: 'lobby-right' }, chat.el));

    // ---------- data
    if (!store.demo) refresh(); else svc.rooms().then((r) => { rooms = r; renderRooms(); });
    lobby = openLobby();
    lobby.onRooms((r) => { rooms = r; renderRooms(false); });
    lobby.onOnline((n) => { (onlineEl.querySelector('b') as HTMLElement).textContent = fmt(n); });
    lobby.onChat((l) => chat.add(l));
    if (params.popup === 'checkin' || (params.fresh && store.user && store.user.lastCheckin !== todayVN() && !store.demo)) setTimeout(() => checkinDialog(), params.popup ? 50 : 700);
    void isMobile;
    return { el, destroy() { lobby?.close(); (quests as any)._off?.(); } };
  },
};
