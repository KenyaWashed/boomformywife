import { h, replace } from '../dom';
import { icon } from '../icons';
import { characterStage, vipBadge, mapThumb } from '../artkit';
import { MAPS, TEAM_COLORS, TEAM_NAMES } from '../../../../shared/catalog';
import type { RoomState, RoomSeat, ServerRoomMsg } from '../../../../shared/protocol';
import { joinRoom, MockRoomSocket, type RoomConn } from '../services';
import { store } from '../state';
import { go, type ScreenDef } from '../router';
import { toast, spinner, confirmDlg, openModal, emptyState } from '../overlay';
import { chatPanel } from './lobby';
import { mapPicker, segmented } from '../dialogs';
import { audio } from '../../audio';
import type { GameMode } from '../../../../shared/types';

const TEAMS = 2; // team mode uses two teams (Đỏ / Xanh dương)

export const roomScreen: ScreenDef = {
  id: 'room', chrome: 'full', music: 'lobby', dock: 'lobby', order: 1,
  render(params) {
    let conn: RoomConn | null = null;
    let room: RoomState | null = null;
    let you = store.user?.id ?? '';
    let offs: (() => void)[] = [];
    let leaving = false;

    const seatsEl = h('div', { class: 'seats' });
    const headName = h('div', { class: 'room-title ellipsis' }, 'Đang vào phòng…');
    const headSub = h('div', { class: 'room-headsub' });
    const side = h('div', { class: 'room-side' });
    const actionBar = h('div', { class: 'room-actions' });
    const chat = chatPanel('Trò chuyện', null, (t) => conn?.socket.send({ type: 'chat', text: t }), { compact: true });

    const leave = async (ask = true) => {
      if (ask && !(await confirmDlg('Rời phòng?', 'Bạn sẽ quay về sảnh chính.', 'Rời phòng', 'danger', 'Ở lại'))) return;
      leaving = true;
      try { conn?.socket.send({ type: 'leave' }); conn?.socket.close(); } catch { /* ignore */ }
      audio.sfx('leave');
      go('lobby', {}, { back: true });
    };

    const isHost = () => !!room && room.hostId === you;
    const send = (m: Parameters<NonNullable<RoomConn['socket']>['send']>[0]) => conn?.socket.send(m);

    const seatCard = (s: RoomSeat | undefined, i: number): HTMLElement => {
      if (!s) {
        const canAdd = isHost();
        const b = h('button', { class: 'seat vacant', disabled: !canAdd, 'aria-label': canAdd ? 'Thêm máy vào ghế trống' : 'Ghế trống' },
          h('div', { class: 'seat-num' }, String(i + 1)),
          h('div', { class: 'seat-empty-ico' }, icon(canAdd ? 'plus' : 'user', 30)),
          h('div', { class: 'seat-empty-txt' }, canAdd ? 'Thêm máy' : 'Đang chờ…'));
        if (canAdd) b.onclick = () => send({ type: 'addBot' });
        return b;
      }
      const teamCol = room!.mode === 'team' ? TEAM_COLORS[s.team % TEAM_COLORS.length] : TEAM_COLORS[i % TEAM_COLORS.length];
      const mine = s.id === you;
      const card = h('div', { class: 'seat filled' + (mine ? ' mine' : '') + (s.ready || s.host ? ' ready' : ''), style: { '--team': teamCol } },
        h('div', { class: 'seat-band' }, h('span', { class: 'seat-num' }, String(i + 1)), room!.mode === 'team' ? h('span', { class: 'seat-team' }, 'Đội ' + TEAM_NAMES[s.team]) : null),
        s.host ? h('div', { class: 'seat-crown', title: 'Chủ phòng' }, icon('crown', 26)) : null,
        h('div', { class: 'seat-stage' }, characterStage(() => s.look, 96, { happy: s.ready })),
        h('div', { class: 'seat-name' }, s.vipTier > 0 ? vipBadge(s.vipTier, 18) : null, h('span', { class: 'ellipsis' }, s.name)),
        h('div', { class: 'seat-meta' }, s.bot ? h('span', { class: 'tag plum' }, icon('robot', 12), 'Máy') : h('span', { class: 'tag ghost' }, 'Cấp ' + s.level)),
        h('div', { class: 'seat-state' }, s.host ? h('span', { class: 'st host' }, 'Chủ phòng') : s.ready ? h('span', { class: 'st ok' }, icon('check', 14), 'Sẵn sàng') : h('span', { class: 'st wait' }, 'Chưa sẵn sàng')));
      if (s.bot && isHost()) {
        const x = h('button', { class: 'btn icon sm round danger seat-x', 'aria-label': 'Bỏ máy ' + s.name, title: 'Bỏ máy' }, icon('close', 14));
        x.onclick = () => { if (conn?.socket instanceof MockRoomSocket) conn.socket.removeBotId(s.id); else send({ type: 'removeBot' }); };
        card.appendChild(x);
      }
      return card;
    };

    const render = () => {
      if (!room) return;
      const host = isHost();
      replace(headName, h('span', { class: 'room-id num' }, '#' + room.id), ' ', room.name, room.locked ? icon('lock', 18, 'lock-ico') : null);
      const m = MAPS.find((x) => x.id === room!.mapId);
      replace(headSub, h('span', { class: 'tag ' + (room.mode === 'team' ? 'lilac' : 'aqua') }, room.mode === 'team' ? 'Đồng đội' : 'Đấu đơn'), h('span', { class: 'tag ghost' }, icon('map', 12), m?.name ?? room.mapId), h('span', { class: 'tag ghost num' }, icon('users', 12), `${room.seats.length}/8`));
      replace(seatsEl, ...Array.from({ length: 8 }, (_, i) => seatCard(room!.seats[i], i)));

      // side: map + mode + team
      const mapBox = h('button', { class: 'map-current', disabled: !host, title: host ? 'Đổi bản đồ' : '' },
        h('div', { class: 'thumb' }, mapThumb(room.mapId, 260, 150)),
        h('div', { class: 'map-current-name' }, icon('map', 18), m?.name ?? room.mapId, host ? h('span', { class: 'map-change' }, icon('edit', 14), 'Đổi') : null));
      if (host) mapBox.onclick = () => {
        let pick = room!.mapId;
        openModal({ title: [icon('map', 24), ' Chọn bản đồ'], wide: true, body: mapPicker(pick, (v) => (pick = v)),
          actions: [{ label: 'Hủy', cls: 'ghost' }, { label: 'Chọn', cls: 'primary', onClick: (c) => { send({ type: 'settings', mapId: pick }); c(); } }] });
      };
      const me = room.seats.find((s) => s.id === you);
      const teamPick = room.mode === 'team' && me ? h('div', { class: 'col', style: 'gap:6px' },
        h('div', { class: 'side-label' }, icon('flag', 16), 'Chọn đội'),
        h('div', { class: 'team-pick' }, Array.from({ length: TEAMS }, (_, t) => {
          const n = room!.seats.filter((s) => s.team === t).length;
          const b = h('button', { class: 'team-btn', 'aria-pressed': String(me.team === t), style: { '--team': TEAM_COLORS[t] }, title: 'Đội ' + TEAM_NAMES[t] }, h('i'), TEAM_NAMES[t], h('span', { class: 'num', title: `${n} người` }, String(n)));
          b.onclick = () => { if (me.team !== t) send({ type: 'team', team: t }); };
          return b;
        }))) : null;
      replace(side,
        h('div', { class: 'side-label' }, icon('map', 16), 'Bản đồ'), mapBox,
        h('div', { class: 'side-label' }, icon('flag', 16), 'Chế độ'),
        segmented<GameMode>([{ v: 'ffa', label: [icon('sword', 16), 'Đấu đơn'] }, { v: 'team', label: [icon('users', 16), 'Đồng đội'] }], room.mode, (v) => send({ type: 'settings', mode: v }), !host),
        teamPick);

      // actions
      const humans = room.seats.filter((s) => !s.bot && !s.host);
      const allReady = humans.every((s) => s.ready);
      const enough = room.seats.length >= 2;
      const host2 = isHost();
      let main: HTMLButtonElement;
      if (host2) {
        main = h('button', { class: 'btn xl primary start-btn' + (allReady && enough ? ' shine' : ''), disabled: !(allReady && enough) }, icon('play', 26), 'Bắt đầu');
        main.onclick = () => { send({ type: 'start' }); main.disabled = true; };
      } else {
        const ready = !!me?.ready;
        main = h('button', { class: 'btn xl ' + (ready ? 'sun' : 'mint') + ' start-btn' }, icon(ready ? 'close' : 'check', 26), ready ? 'Hủy sẵn sàng' : 'Sẵn sàng');
        main.onclick = () => { send({ type: 'ready', ready: !ready }); audio.sfx('ready'); };
      }
      const hint = host2 ? (!enough ? 'Cần ít nhất 2 người chơi — thêm máy nhé!' : !allReady ? 'Đang chờ mọi người sẵn sàng…' : 'Mọi người đã sẵn sàng!') : (me?.ready ? 'Đang chờ chủ phòng bắt đầu…' : 'Bấm Sẵn sàng khi bạn chuẩn bị xong.');
      replace(actionBar,
        host2 ? h('div', { class: 'bot-ctl' },
          h('button', { class: 'btn sm', disabled: room.seats.length >= 8, onclick: () => send({ type: 'addBot' }) }, icon('robot', 16), 'Thêm máy'),
          h('button', { class: 'btn sm', disabled: !room.seats.some((s) => s.bot), onclick: () => send({ type: 'removeBot' }) }, icon('minus', 16), 'Bớt máy')) : h('div'),
        h('div', { class: 'room-hint' }, hint), main);
    };

    const onMsg = (m: ServerRoomMsg) => {
      switch (m.type) {
        case 'welcome': you = m.you; room = m.room; render(); audio.sfx('join'); break;
        case 'room': {
          const before = room?.seats.length ?? 0; room = m.room; render();
          if (room.seats.length > before) audio.sfx('join'); else if (room.seats.length < before) audio.sfx('leave');
          break;
        }
        case 'chat': chat.add({ from: m.from, name: m.name, text: m.text, ts: m.ts, vipTier: 0, system: m.system }); if (m.from !== you) audio.sfx('chat'); break;
        case 'error': toast(m.message, 'err'); break;
        case 'start': {
          if (!conn) return;
          const c = conn; leaving = true;
          for (const o of offs) o(); offs = [];
          go('game', { kind: c.local ? 'local-room' : 'online', config: m.config, myId: you, conn: c, room, roomId: params.roomId });
          break;
        }
        default: break;
      }
    };

    const body = h('div', { class: 'room-body' }, h('div', { class: 'room-seats-wrap' }, seatsEl, actionBar), h('div', { class: 'room-right' }, h('section', { class: 'panel room-side-panel' }, side), chat.el));
    seatsEl.appendChild(spinner('Đang kết nối phòng…'));
    const el = h('div', { class: 'room' },
      h('div', { class: 'room-head panel' },
        h('button', { class: 'btn icon back-btn', 'aria-label': 'Rời phòng', 'data-back': '', onclick: () => leave(true) }, icon('back', 24)),
        h('div', { class: 'col grow', style: 'gap:4px;min-width:0' }, headName, headSub),
        h('button', { class: 'btn sm ghost invite-btn', onclick: async () => {
          const code = room?.id ?? '';
          try { await navigator.clipboard.writeText(code); toast(`Đã chép mã phòng #${code}`, 'ok'); } catch { toast(`Mã phòng: #${code}`, 'info'); }
        }, 'aria-label': 'Mời bạn (chép mã phòng)' }, icon('invite', 18), h('span', null, 'Mời bạn'))),
      body);

    (async () => {
      try {
        const c: RoomConn = params.conn ?? await joinRoom(params.roomId ?? 'local-ffa-meadow', params.password);
        conn = c;
        if (leaving) { c.socket.close(); return; }
        if (params.conn && params.room) { room = params.room as RoomState; you = params.myId ?? you; render(); }
        offs.push(c.socket.onMessage(onMsg));
        offs.push(c.socket.onClose((_c, reason) => { if (!leaving) { toast(reason || 'Mất kết nối với phòng.', 'err'); go('lobby', {}, { back: true }); } }));
      } catch (e) {
        replace(seatsEl, emptyState('warn', (e as Error).message, h('button', { class: 'btn sm', onclick: () => go('lobby', {}, { back: true }) }, icon('back', 16), 'Về sảnh')));
      }
    })();

    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-layer')) leave(true); };
    document.addEventListener('keydown', onKey);
    return { el, destroy() { document.removeEventListener('keydown', onKey); for (const o of offs) o(); if (!leaving) { try { conn?.socket.send({ type: 'leave' }); conn?.socket.close(); } catch { /* ignore */ } } } };
  },
};
