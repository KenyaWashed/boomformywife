import { h, countUp, confetti, fmt, append } from '../dom';
import { icon } from '../icons';
import { characterStage, avatar, coin, gem, mapThumb } from '../artkit';
import { QUESTS, TEAM_COLORS, TEAM_NAMES, MAPS } from '../../../../shared/catalog';
import type { MatchConfig, MatchResult } from '../../../../shared/types';
import type { Rewards } from '../../../../shared/protocol';
import { store, setUser } from '../state';
import { svc } from '../services';
import { go, type ScreenDef } from '../router';
import { audio } from '../../audio';

export const resultScreen: ScreenDef = {
  id: 'result', chrome: 'none', music: null, order: 3,
  render(params) {
    const result: MatchResult = params.result;
    const config: MatchConfig = params.config;
    const rewards: Rewards | undefined = params.rewards;
    const myId: string | null = params.myId ?? null;
    const kind: string = params.kind ?? 'practice';
    const pInfo = (id: string) => config.players.find((p) => p.id === id);
    const mine = result.placements.find((p) => p.id === myId);
    const myRank = mine ? result.placements.indexOf(mine) + 1 : 0;
    const draw = result.winnerTeam === -1;
    const won = !!mine && !draw && mine.team === result.winnerTeam;
    const title = draw ? 'Hòa nhau!' : !mine ? 'Kết quả trận đấu' : won ? 'Chiến thắng!' : 'Thua mất rồi!';
    const sub = draw ? 'Không ai trụ lại đến cuối cùng.' : config.mode === 'team' ? `Đội ${TEAM_NAMES[result.winnerTeam] ?? ''} giành chiến thắng` : `${pInfo(result.placements[0]?.id)?.name ?? ''} là người sống sót cuối cùng`;
    const isWinner = (team: number) => !draw && team === result.winnerTeam;

    // podium: 2nd, 1st, 3rd
    const top = result.placements.slice(0, 3);
    const podOrder = [top[1], top[0], top[2]];
    const podium = h('div', { class: 'podium' }, podOrder.map((pl, k) => {
      if (!pl) return h('div', { class: 'pod empty' });
      const rank = k === 1 ? 1 : k === 0 ? 2 : 3;
      const info = pInfo(pl.id);
      return h('div', { class: `pod r${rank}${pl.id === myId ? ' me' : ''}`, style: { animationDelay: [250, 0, 450][k] + 'ms' } },
        rank === 1 ? h('div', { class: 'pod-crown' }, icon('crown', 34)) : null,
        h('div', { class: 'pod-char' }, characterStage(() => info?.look ?? { char: 'kiko', color: 0 }, rank === 1 ? 150 : 122, { happy: isWinner(pl.team) || rank === 1 })),
        h('div', { class: 'pod-name ellipsis' }, info?.name ?? '?'),
        h('div', { class: 'pod-kills num' }, icon('sword', 14), `${pl.kills} hạ gục`),
        h('div', { class: 'pod-block', style: { '--team': TEAM_COLORS[pl.team % TEAM_COLORS.length] } }, h('span', null, String(rank))));
    }));
    const rest = h('div', { class: 'res-list scroll' }, result.placements.map((pl, i) => {
      const info = pInfo(pl.id);
      return h('div', { class: 'res-row' + (pl.id === myId ? ' me' : '') + (isWinner(pl.team) ? ' win' : ''), style: { '--team': TEAM_COLORS[pl.team % TEAM_COLORS.length], animationDelay: 600 + i * 70 + 'ms' } },
        h('div', { class: 'res-rank num' }, String(i + 1)),
        h('div', { class: 'res-ava' }, avatar(info?.look, 34, { happy: isWinner(pl.team), sad: !isWinner(pl.team) })),
        h('div', { class: 'res-name ellipsis' }, info?.name ?? pl.id, info?.bot ? h('span', { class: 'g-bot' }, icon('robot', 12)) : null),
        h('div', { class: 'res-stat num', title: 'Hạ gục' }, icon('sword', 14), String(pl.kills)),
        h('div', { class: 'res-stat num', title: 'Giải cứu' }, icon('heart', 14), String(pl.rescues)),
        isWinner(pl.team) ? h('span', { class: 'tag sun' }, 'Thắng') : h('span', { class: 'tag ghost' }, pl.alive ? 'Sống' : 'Bị loại'));
    }));

    // rewards
    const rewardsBox = h('div', { class: 'rewards' });
    const levelUpBox = h('div', { class: 'levelup', hidden: true }, h('div', { class: 'lu-burst' }), h('div', { class: 'lu-txt' }, 'LÊN CẤP!'), h('div', { class: 'lu-lv num' }));
    const u = store.user ? { ...store.user } : null;
    let refreshed = store.demo;
    if (rewards && !store.demo && store.user) svc.me().then((nu) => { setUser(nu); refreshed = true; }).catch(() => {});
    if (rewards) {
      const coinV = h('b', { class: 'num' }, '+0'); const xpV = h('b', { class: 'num' }, '+0'); const rtV = h('b', { class: 'num' }, '+0');
      // xp numbers are read when the bar animates, after the user refresh (server mode) had a chance to land
      const after = () => {
        const cu = store.user;
        if (!cu) return { lvl: 1, xpNow: 0, xpNext: 1000 };
        if (refreshed || !u) return { lvl: cu.level, xpNow: cu.xp, xpNext: cu.xpNext };
        let xpNow = u.xp + rewards.xp, lvl = u.level;
        if (rewards.levelUp) { xpNow = Math.max(0, xpNow - u.xpNext); lvl++; }
        return { lvl, xpNow, xpNext: u.xpNext };
      };
      const a0 = after();
      const startP = rewards.levelUp ? Math.max(0, 1 - rewards.xp / a0.xpNext) : Math.max(0, (a0.xpNow - rewards.xp) / a0.xpNext);
      const bar = h('div', { class: 'bar lg sun', style: { '--p': startP * 100 + '%' } }, h('i'), h('span', { class: 'bar-label num' }, `Cấp ${rewards.levelUp ? a0.lvl - 1 : a0.lvl}`));
      const tile = (cls: string, ico: HTMLElement, label: string, val: HTMLElement) => h('div', { class: 'rw-tile ' + cls }, h('div', { class: 'rw-ico' }, ico), h('div', { class: 'rw-txt' }, h('span', null, label), val));
      append(rewardsBox, [
        h('div', { class: 'rw-tiles' },
          tile('coins', coin(36), 'Xu', coinV),
          tile('xp', h('div', { class: 'xp-badge' }, 'KN'), 'Kinh nghiệm', xpV),
          tile('rating ' + (rewards.rating >= 0 ? 'up' : 'down'), icon('rank', 30), 'Điểm hạng', rtV)),
        h('div', { class: 'rw-xp' }, bar),
        rewards.questsDone.length ? h('div', { class: 'rw-quests' }, h('div', { class: 'rw-qtitle' }, icon('target', 18), 'Nhiệm vụ hoàn thành'),
          rewards.questsDone.map((q) => h('div', { class: 'rw-q pop-in' }, icon('check', 16), QUESTS.find((x) => x.id === q)?.name ?? q))) : null,
        levelUpBox]);
      setTimeout(() => { countUp(coinV, 0, rewards.coins, 1000, '+'); audio.sfx('coins'); }, 700);
      setTimeout(() => countUp(xpV, 0, rewards.xp, 1000, '+'), 950);
      setTimeout(() => countUp(rtV, 0, Math.abs(rewards.rating), 900, rewards.rating >= 0 ? '+' : '−'), 1200);
      setTimeout(() => {
        const { lvl, xpNow, xpNext } = after();
        if (rewards.levelUp) {
          bar.style.setProperty('--p', '100%');
          setTimeout(() => {
            bar.querySelector('i')!.style.transition = 'none'; bar.style.setProperty('--p', '0%');
            requestAnimationFrame(() => { bar.querySelector('i')!.style.transition = ''; bar.style.setProperty('--p', (xpNow / xpNext) * 100 + '%'); });
            bar.querySelector('.bar-label')!.textContent = `Cấp ${lvl}`;
            levelUpBox.hidden = false; levelUpBox.querySelector('.lu-lv')!.textContent = `Cấp ${lvl}`;
            audio.sfx('levelup');
            const r = levelUpBox.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height / 2, 80);
          }, 750);
        } else bar.style.setProperty('--p', (xpNow / xpNext) * 100 + '%');
      }, 1400);
    } else {
      rewardsBox.appendChild(h('div', { class: 'rw-practice' }, icon('robot', 40), h('div', null, h('b', null, 'Trận luyện tập'), h('div', null, 'Luyện tập không nhận thưởng. Chơi trực tuyến để nhận xu, kinh nghiệm và điểm hạng nhé!'))));
    }
    if (mine) {
      rewardsBox.insertBefore(h('div', { class: 'my-sum' },
        h('div', { class: 'ms-item' }, h('span', null, 'Hạng'), h('b', { class: 'num' }, `${myRank}/${result.placements.length}`)),
        h('div', { class: 'ms-item' }, h('span', null, 'Hạ gục'), h('b', { class: 'num' }, String(mine.kills))),
        h('div', { class: 'ms-item' }, h('span', null, 'Giải cứu'), h('b', { class: 'num' }, String(mine.rescues)))), rewardsBox.firstChild);
    }

    const mapDef = MAPS.find((m) => m.id === config.mapId);
    rewardsBox.appendChild(h('div', { class: 'rw-match' },
      h('div', { class: 'rw-map' }, mapThumb(config.mapId, 96, 72)),
      h('div', { class: 'rw-minfo' }, h('span', null, 'Trận đấu'), h('b', { class: 'ellipsis' }, mapDef?.name ?? config.mapId),
        h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
          h('span', { class: 'tag ' + (config.mode === 'team' ? 'lilac' : 'aqua') }, config.mode === 'team' ? 'Đồng đội' : 'Đấu đơn'),
          h('span', { class: 'tag ghost num' }, icon('users', 12), `${config.players.length} người`),
          kind === 'practice' || kind === 'local-room' ? h('span', { class: 'tag sun' }, 'Luyện tập') : null))));

    const again = () => {
      if (kind === 'practice') go('game', { kind: 'practice', practice: params.practice });
      else if (params.conn) go('room', { conn: params.conn, room: params.room, myId, roomId: params.room?.id });
      else if (kind === 'demo') go('game', { kind: 'demo', mapId: config.mapId });
      else go('lobby');
    };
    const el = h('div', { class: 'result ' + (won ? 'won' : draw ? 'draw' : mine ? 'lost' : 'neutral') },
      h('div', { class: 'res-rays', 'aria-hidden': 'true' }),
      h('div', { class: 'res-head' }, h('h1', { class: 'h-display res-title' }, title), h('div', { class: 'res-sub' }, sub)),
      h('div', { class: 'res-body' },
        h('section', { class: 'panel res-left' }, podium, rest),
        h('section', { class: 'panel res-right' }, h('div', { class: 'panel-head' }, h('div', { class: 'panel-title' }, icon('gift', 22), 'Phần thưởng')), rewardsBox)),
      h('div', { class: 'res-actions' },
        h('button', { class: 'btn lg ghost', 'data-back': '', onclick: () => go('lobby', {}, { back: true }) }, icon('home', 22), 'Về sảnh'),
        h('button', { class: 'btn lg primary', onclick: again }, icon('refresh', 22), 'Chơi lại')));

    if (won) setTimeout(() => confetti(innerWidth / 2, innerHeight * 0.18, 90), 300);
    audio.music(won ? 'victory' : draw ? null : mine ? 'defeat' : null);
    void fmt; void gem;
    return { el };
  },
};
