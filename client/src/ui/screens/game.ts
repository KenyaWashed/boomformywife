import { h, replace, fmtTime } from '../dom';
import { icon } from '../icons';
import { avatar, powerup } from '../artkit';
import { MAPS, TEAM_COLORS } from '../../../../shared/catalog';
import { TICK_RATE, COUNTDOWN, GRID_W, GRID_H } from '../../../../shared/constants';
import type { GameView, MatchConfig, MatchResult, PlayerView, GameMode } from '../../../../shared/types';
import type { Rewards, RoomState, ServerRoomMsg } from '../../../../shared/protocol';
import type { MatchHandle } from '../../contracts';
import * as gameMod from '../../game';
import { store } from '../state';
import { go, type ScreenDef } from '../router';
import { confirmDlg, toast } from '../overlay';
import { openSettings } from '../shell';
import type { RoomConn } from '../services';
import { audio } from '../../audio';
import { mockMatch } from '../mock';
import { endKind } from './result';
import { KEY_ROWS, kbdGroup } from '../keys';

type StartDemo = (container: HTMLElement, mapId: string, play: boolean) => unknown;

function asHandle(x: unknown): MatchHandle | null {
  const o = x as Partial<MatchHandle> | null;
  return o && typeof o.onView === 'function' ? (o as MatchHandle) : null;
}

export function practiceConfig(mapId: string, mode: GameMode, bots: number): { config: MatchConfig; myId: string | null } {
  const u = store.user;
  const config = gameMod.makePracticeConfig({ mapId, mode, myLook: u?.look ?? { char: 'kiko', color: 0 }, myName: u?.displayName ?? 'Bạn', bots });
  const myId = config.players.find((p) => !p.bot)?.id ?? null;
  return { config, myId };
}

/** Board margins (in tiles) the renderer draws around the grid: left+right frame, top wall lip + bottom cliff.
 *  Mirrors render/renderer.ts layout (M_LEFT * 2, M_TOP + M_BOTTOM) so the phone HUD can size the stage to whole tiles. */
const BOARD_MX = 1.56, BOARD_MY = 2.8;
const MQ_PORTRAIT = '(max-width: 760px) and (orientation: portrait)';
const MQ_LANDSCAPE = '(max-height: 560px) and (orientation: landscape)';
const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

const STATE_LABEL: Record<string, string> = { alive: 'Còn sống', trapped: 'Bị nhốt', dead: 'Bị loại' };

export const gameScreen: ScreenDef = {
  id: 'game', chrome: 'none', music: null, order: 2,
  render(params) {
    const kind: 'practice' | 'local-room' | 'online' | 'demo' = params.kind ?? 'practice';
    let config: MatchConfig | null = params.config ?? null;
    let myId: string | null = params.myId ?? null;
    const conn: RoomConn | undefined = params.conn;
    let lastRoom: RoomState | undefined = params.room;
    let handle: MatchHandle | null = null;
    let ended = false;
    const offs: (() => void)[] = [];

    const stage = h('div', { class: 'g-stage' });
    const timer = h('div', { class: 'g-timer num' }, h('span', { class: 'g-timer-ico' }, icon('timer', 20)), h('span', { class: 'g-time' }, '3:00'));
    const hurry = h('div', { class: 'g-hurry', hidden: true }, icon('warn', 18), 'Đột tử! Tường đang khép lại');
    const playersEl = h('div', { class: 'g-players' });
    const statsEl = h('div', { class: 'g-stats' });
    const feed = h('div', { class: 'g-feed' });
    const chatLog = h('div', { class: 'g-chatlog' });
    const chatInput = h('input', { class: 'input sm g-chatinput', maxlength: '100', placeholder: 'Nhấn Enter để gửi…', 'aria-label': 'Chat trong trận' }) as HTMLInputElement;
    const chatBox = h('div', { class: 'g-chat' }, chatLog, chatInput);
    let chatOpen = false;
    const setChat = (open: boolean) => { chatOpen = open; chatBox.classList.toggle('open', open); if (open) setTimeout(() => chatInput.focus(), 10); else chatInput.blur(); };
    const addChat = (name: string, text: string, sys = false) => {
      const line = h('div', { class: 'g-chatline' + (sys ? ' sys' : '') }, sys ? null : h('b', null, name + ': '), text);
      chatLog.appendChild(line);
      while (chatLog.children.length > 8) chatLog.firstElementChild?.remove();
      setTimeout(() => line.classList.add('old'), 7000);
    };
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const t = chatInput.value.trim();
        if (t) { if (kind === 'online' && conn) conn.socket.send({ type: 'chat', text: t }); else addChat(store.user?.displayName ?? 'Bạn', t); audio.sfx('chat'); }
        chatInput.value = ''; setChat(false);
      } else if (e.key === 'Escape') setChat(false);
    });
    chatInput.addEventListener('keyup', (e) => e.stopPropagation());

    const exit = async () => {
      if (kind === 'demo') { go(store.user ? 'lobby' : 'login', {}, { back: true }); return; }
      if (!ended && !(await confirmDlg('Rời trận?', kind === 'online' ? 'Trận đấu vẫn tiếp tục và bạn sẽ bị tính thua.' : 'Tiến trình trận luyện tập này sẽ mất.', 'Rời trận', 'danger', 'Chơi tiếp'))) return;
      ended = true;
      if (kind === 'online' && conn) { try { conn.socket.send({ type: 'leave' }); conn.socket.close(); } catch { /* ignore */ } }
      go('lobby', {}, { back: true });
    };

    const mapId = params.mapId ?? config?.mapId ?? 'meadow';
    const mapName = MAPS.find((m) => m.id === mapId)?.name ?? '';
    const el = h('div', { class: 'game' + (kind === 'demo' ? ' demo' : '') },
      h('div', { class: 'g-top' },
        h('div', { class: 'g-top-left' },
          h('button', { class: 'btn icon sm danger', 'aria-label': 'Rời trận', title: 'Rời trận', 'data-back': '', onclick: exit }, icon('exit', 18)),
          h('div', { class: 'g-mapname' }, icon('map', 16), h('span', { class: 'ellipsis' }, mapName), kind === 'practice' || kind === 'local-room' ? h('span', { class: 'tag sun' }, 'Luyện tập') : kind === 'demo' ? h('span', { class: 'tag aqua' }, 'Trình diễn') : null)),
        h('div', { class: 'g-top-mid' }, timer, hurry),
        h('div', { class: 'g-top-right' },
          h('button', { class: 'btn icon sm', 'aria-label': 'Trò chuyện (Enter)', title: 'Trò chuyện (Enter)', onclick: () => setChat(!chatOpen) }, icon('chat', 18)),
          h('button', { class: 'btn icon sm', 'aria-label': 'Cài đặt (Esc)', title: 'Cài đặt (Esc)', onclick: () => openSettings({ inGame: true, onExit: exit }) }, icon('pause', 18)))),
      h('div', { class: 'g-body' },
        h('aside', { class: 'g-side left panel glass' }, h('div', { class: 'g-side-title' }, icon('users', 16), 'Người chơi'), playersEl),
        h('div', { class: 'g-center' }, stage, feed),
        h('aside', { class: 'g-side right' },
          h('div', { class: 'panel glass g-me' }, h('div', { class: 'g-side-title' }, icon('star', 16), 'Chỉ số của bạn'), statsEl),
          h('div', { class: 'panel glass g-keys' }, h('div', { class: 'g-side-title' }, icon('keyboard', 16), 'Điều khiển'),
            KEY_ROWS.map((r) => h('div', { class: 'g-key' }, h('small', null, r.what), kbdGroup(r.keys)))),
          chatBox)));

    // ---------------------------------------------------------- HUD updates
    let prev: GameView | null = null;
    let lastPlayersKey = '';
    const nameOf = (id: string) => (prev?.players ?? []).find((p) => p.id === id)?.name ?? '';
    const pushFeed = (txt: string | (string | HTMLElement)[], cls: string, ms = 3200) => {
      const it = h('div', { class: 'g-feed-item ' + cls }, txt);
      feed.appendChild(it); while (feed.children.length > 4) feed.firstElementChild?.remove();
      setTimeout(() => it.classList.add('out'), ms); setTimeout(() => it.remove(), ms + 500);
    };
    let lastBeep = 0;
    const statRow = (type: number, label: string, val: string, on = true) =>
      h('div', { class: 'g-stat' + (on ? '' : ' off'), title: label }, powerup(type, 30), h('div', { class: 'g-stat-txt' }, h('span', null, label), h('b', { class: 'num' }, val)));
    let lastStatKey = '';
    const update = (v: GameView) => {
      // 3-2-1 countdown beeps (the renderer draws the numbers; the 'go' event plays the fanfare)
      if (v.phase === 'countdown') {
        const n = Math.ceil((COUNTDOWN - v.tick) / TICK_RATE);
        if (n >= 1 && n <= 3 && n !== lastBeep) { lastBeep = n; audio.sfx('countdown'); }
      } else lastBeep = 0;
      const secs = Math.max(0, Math.ceil(v.timeLeft / TICK_RATE));
      const tEl = timer.querySelector('.g-time')!;
      const tStr = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      if (tEl.textContent !== tStr) tEl.textContent = tStr;
      timer.classList.toggle('warn', secs <= 30 || v.suddenDeath);
      hurry.hidden = !v.suddenDeath;
      // feed from state transitions
      if (prev) for (const p of v.players) {
        const o = prev.players.find((x) => x.id === p.id);
        if (o && o.state !== p.state) {
          if (p.state === 'trapped') pushFeed(`${p.name} bị nhốt trong bong bóng!`, 'trap');
          else if (p.state === 'dead') pushFeed(`${p.name} đã bị loại`, 'dead');
          else if (o.state === 'trapped' && p.state === 'alive') pushFeed(`${p.name} đã thoát ra!`, 'rescue');
        }
      }
      prev = v;
      const order = (p: PlayerView) => (p.state === 'alive' ? 0 : p.state === 'trapped' ? 1 : 2);
      const ps = [...v.players].sort((a, b) => order(a) - order(b) || b.kills - a.kills);
      const key = ps.map((p) => p.id + p.state + p.kills).join('|');
      if (key !== lastPlayersKey) {
        lastPlayersKey = key;
        replace(playersEl, ...ps.map((p) => h('div', { class: `g-pl ${p.state}${p.id === myId ? ' me' : ''}`, style: { '--team': TEAM_COLORS[p.team % TEAM_COLORS.length] }, title: `${p.name} — ${STATE_LABEL[p.state]}` },
          h('div', { class: 'g-pl-ava' }, avatar(p.look, 30, { sad: p.state !== 'alive' })),
          h('div', { class: 'g-pl-name' }, h('span', { class: 'ellipsis' }, p.name), p.bot ? h('span', { class: 'g-bot' }, icon('robot', 12)) : null),
          h('div', { class: 'g-pl-k num' }, icon('sword', 13), String(p.kills)),
          h('div', { class: 'g-pl-st' }, icon(p.state === 'alive' ? 'heart' : p.state === 'trapped' ? 'bubble' : 'skull', 16)))));
        const alive = v.players.filter((p) => p.state !== 'dead').length;
        el.style.setProperty('--alive', String(alive));
      }
      const me = v.players.find((p) => p.id === myId);
      const sk = me ? [me.bombs, me.range, me.speed, me.kick, me.needles, me.shields, me.state].join(',') : 'spectate';
      if (sk !== lastStatKey) {
        lastStatKey = sk;
        if (me) replace(statsEl,
          statRow(1, 'Bom', String(me.bombs)), statRow(2, 'Tầm nổ', String(me.range)), statRow(3, 'Tốc độ', String(me.speed + 1)),
          statRow(4, 'Đá bom', me.kick ? 'Có' : 'Chưa', me.kick), statRow(5, 'Kim', String(me.needles), me.needles > 0), statRow(6, 'Khiên', String(me.shields), me.shields > 0));
        else replace(statsEl, h('div', { class: 'g-spect' }, icon('eye', 22), 'Đang xem các máy thi đấu'));
      }
    };
    const onEnd = (result: MatchResult, rewards?: Rewards) => {
      if (ended) return; ended = true;
      const iWon = myId ? result.placements.find((p) => p.id === myId)?.team === result.winnerTeam : false;
      const ek = endKind(result);
      audio.sfx(result.winnerTeam === -1 ? 'draw' : iWon ? 'win' : 'lose');
      el.appendChild(h('div', { class: 'g-endbanner pop-in' }, result.winnerTeam === -1 ? (ek.timeout ? 'Hết giờ! Hòa' : 'Hòa!') : iWon ? 'Chiến thắng!' : ek.timeout ? 'Hết giờ!' : 'Kết thúc!'));
      const cfg = config!;
      setTimeout(() => go('result', { result, rewards, config: cfg, myId, kind, conn, room: lastRoom, practice: params.practice }, { fade: true }), 1600);
    };

    // ---------------------------------------------------------- phone layout
    // Phones: size the stage in whole tiles so the board fills the width edge-to-edge (portrait) or the full
    // height (landscape), and reserve bands for the touch controls the game module mounts inside the stage.
    const center = el.querySelector('.g-center') as HTMLElement;
    const layout = () => {
      const portrait = matchMedia(MQ_PORTRAIT).matches, land = !portrait && matchMedia(MQ_LANDSCAPE).matches;
      el.classList.toggle('phone-p', portrait); el.classList.toggle('phone-l', land);
      if (!el.isConnected || (!portrait && !land)) return;
      const tw = GRID_W + BOARD_MX, th = GRID_H + BOARD_MY;
      if (portrait) {
        const W = el.clientWidth, H = center.clientHeight;
        const T = Math.max(12, Math.floor(Math.min(W / GRID_W, (H - 176) / th)));
        const sw = Math.ceil(T * tw) + 1, sh = Math.ceil(T * th) + 1;
        el.style.setProperty('--tile', T + 'px');
        el.style.setProperty('--stage-w', sw + 'px'); el.style.setProperty('--stage-h', sh + 'px');
        el.style.setProperty('--bleed', Math.round((sw - W) / 2) + 'px');
        el.style.setProperty('--band', Math.max(0, H - sh) + 'px');
      } else {
        const W = el.clientWidth, H = el.clientHeight;
        const T = Math.max(8, Math.floor(Math.min(W / tw, H / th)));
        el.style.setProperty('--tile', T + 'px');
        el.style.setProperty('--band', Math.max(0, Math.floor((W - T * tw) / 2)) + 'px');
      }
    };
    const ro = new ResizeObserver(() => layout());
    ro.observe(el); ro.observe(center);
    window.addEventListener('resize', layout);
    offs.push(() => { ro.disconnect(); window.removeEventListener('resize', layout); });

    // ---------------------------------------------------------- start match
    const start = () => {
      layout();
      try {
        if (kind === 'demo') {
          const sd = (gameMod as unknown as { startDemo?: StartDemo }).startDemo;
          if (typeof sd === 'function') handle = asHandle(sd(stage, mapId, !!params.play));
          else {
            const pc = practiceConfig(mapId, 'ffa', 6); config = pc.config; myId = params.play ? pc.myId : null;
            handle = gameMod.startLocalMatch({ container: stage, config, myId, onEnd: () => {} });
          }
          myId = params.play ? gameMod.PRACTICE_ME_ID : null;
        } else if (kind === 'online' && conn && config && myId) {
          offs.push(conn.socket.onMessage((m: ServerRoomMsg) => {
            if (m.type === 'chat') { addChat(m.name, m.text, m.system); if (m.from !== myId) audio.sfx('chat'); }
            else if (m.type === 'room') lastRoom = m.room;
          }));
          offs.push(conn.socket.onClose(() => { if (!ended) { toast('Mất kết nối với máy chủ.', 'err'); ended = true; go('lobby', {}, { back: true }); } }));
          handle = gameMod.startOnlineMatch({ container: stage, socket: conn.socket, config, myId, onEnd });
        } else {
          if (!config) {
            const pr = params.practice ?? { mapId: params.mapId ?? 'meadow', mode: params.mode ?? 'ffa', bots: params.bots ?? 5 };
            params.practice = pr;
            const pc = practiceConfig(pr.mapId, pr.mode, pr.bots); config = pc.config; myId = pc.myId;
          }
          handle = gameMod.startLocalMatch({ container: stage, config, myId, onEnd: (r) => onEnd(r) });
        }
      } catch (e) {
        console.error(e);
        stage.appendChild(h('div', { class: 'g-error' }, icon('warn', 40), 'Không khởi động được trận đấu.', h('button', { class: 'btn sm', onclick: () => go('lobby') }, 'Về sảnh')));
      }
      if (handle) offs.push(handle.onView(update));
      const v0 = handle?.view() ?? null;
      if (v0) update(v0);
      else {
        // engine not ready yet: show the roster so the HUD is never empty
        const roster = config?.players.length ? config : mockMatch().config;
        if (kind === 'demo' && !config?.players.length) myId = params.play ? 'u_me' : null;
        update({ tick: 0, phase: 'countdown', timeLeft: 180 * TICK_RATE, mapId, theme: 'meadow', w: 15, h: 13, grid: [], bombs: [], flames: [], items: [], suddenDeath: false,
          players: roster.players.map((p) => ({ id: p.id, name: p.name, team: p.team, x: 0, y: 0, dir: 2 as const, moving: false, state: 'alive' as const, trapT: 0, invulnT: 0, shieldT: 0, speed: 0, bombs: 1, range: 1, kick: false, needles: 0, shields: 0, curse: 0, curseT: 0, look: p.look, bot: p.bot, kills: 0, rescues: 0 })) });
      }
      const th = MAPS.find((m) => m.id === (v0?.mapId ?? mapId))?.theme;
      if (th) audio.music(th);
      if (kind === 'online') addChat('', 'Trận đấu bắt đầu! Chúc may mắn.', true);
      if (kind !== 'demo' || params.play) {
        const tip = isTouch()
          ? [h('b', null, 'Mẹo: '), 'kéo cần bên trái để di chuyển, chạm nút bom để đặt bom']
          : [h('b', null, 'Mẹo: '), kbdGroup(['↑↓←→', 'WASD']), ' di chuyển · ', kbdGroup(['Space']), ' đặt bom · ', kbdGroup(['E', 'Shift']), ' dùng đồ'];
        setTimeout(() => { if (!ended) pushFeed(tip, 'tip', 6000); }, 400);
      }
    };
    requestAnimationFrame(start);

    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-layer')) return;
      if (e.key === 'Enter' && !chatOpen && kind !== 'demo') { e.preventDefault(); setChat(true); }
      else if (e.key === 'Escape' && !chatOpen) { e.preventDefault(); openSettings({ inGame: true, onExit: exit }); }
    };
    document.addEventListener('keydown', onKey);
    void fmtTime;
    return {
      el,
      destroy() {
        document.removeEventListener('keydown', onKey);
        for (const o of offs) o();
        try { handle?.destroy(); } catch (e) { console.error(e); }
      },
    };
  },
};
