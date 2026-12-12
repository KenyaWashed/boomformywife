import { h, replace, fmt, scrollCue } from '../dom';
import { icon } from '../icons';
import { avatar, vipBadge, characterStage } from '../artkit';
import type { LeaderboardEntry } from '../../../../shared/protocol';
import { svc } from '../services';
import { store } from '../state';
import { type ScreenDef } from '../router';
import { spinner, emptyState } from '../overlay';

type By = 'rating' | 'wins' | 'level';
const TABS: { by: By; label: string; ico: string; unit: string }[] = [
  { by: 'rating', label: 'Điểm hạng', ico: 'rank', unit: 'điểm' },
  { by: 'wins', label: 'Số trận thắng', ico: 'trophy', unit: 'trận thắng' },
  { by: 'level', label: 'Cấp độ', ico: 'star', unit: 'cấp' },
];
const val = (e: LeaderboardEntry, by: By) => (by === 'rating' ? e.rating : by === 'wins' ? e.wins : e.level);

export const rankingScreen: ScreenDef = {
  id: 'ranking', chrome: 'full', music: 'menu', dock: 'ranking', order: 12,
  render() {
    let by: By = 'rating';
    let seq = 0;
    const tabsEl = scrollCue(h('div', { class: 'tabs', role: 'tablist' }), 'x');
    const podium = h('div', { class: 'rk-podium' });
    const list = h('div', { class: 'rk-list scroll' });
    const mine = h('div', { class: 'rk-mine' });

    const row = (e: LeaderboardEntry, t: typeof TABS[number], me: boolean) => h('div', { class: 'rk-row' + (me ? ' me' : '') + (e.rank <= 3 ? ' top' + e.rank : '') },
      h('div', { class: 'rk-rank num' }, String(e.rank)),
      h('div', { class: 'rk-ava' }, avatar(e.look, 38)),
      h('div', { class: 'rk-name' }, h('span', { class: 'ellipsis' }, e.displayName), e.vipTier > 0 ? vipBadge(e.vipTier, 18) : null, me ? h('span', { class: 'tag coral' }, 'Bạn') : null),
      h('div', { class: 'rk-lv' }, h('span', { class: 'tag ghost' }, 'Cấp ' + e.level)),
      h('div', { class: 'rk-val num' }, fmt(val(e, t.by)), h('small', null, ' ' + t.unit)));

    const load = async () => {
      const my = ++seq;
      const t = TABS.find((x) => x.by === by)!;
      replace(tabsEl, ...TABS.map((x) => { const b = h('button', { class: 'tab', role: 'tab', 'aria-selected': String(x.by === by) }, icon(x.ico, 18), x.label); b.onclick = () => { if (by !== x.by) { by = x.by; load(); } }; return b; }));
      replace(list, spinner('Đang tải bảng xếp hạng…')); replace(podium); replace(mine);
      let entries: LeaderboardEntry[];
      try { entries = await svc.leaderboard(by); } catch (e) { if (my === seq) replace(list, emptyState('warn', (e as Error).message)); return; }
      if (my !== seq) return;
      entries = entries.slice(0, 50);
      const myId = store.user?.id;
      const top = entries.slice(0, 3);
      replace(podium, ...[top[1], top[0], top[2]].map((e, k) => {
        if (!e) return h('div', { class: 'rk-pod empty' });
        const r = e.rank;
        return h('div', { class: `rk-pod p${r}` + (e.id === myId ? ' me' : '') },
          h('div', { class: 'rk-medal' }, icon(r === 1 ? 'crown' : 'medal', r === 1 ? 30 : 24)),
          h('div', { class: 'rk-pod-char' }, characterStage(() => e.look, r === 1 ? 132 : 108, { happy: true })),
          h('div', { class: 'rk-pod-name' }, e.vipTier > 0 ? vipBadge(e.vipTier, 18) : null, h('span', { class: 'ellipsis' }, e.displayName)),
          h('div', { class: 'rk-pod-val num' }, fmt(val(e, by)), h('small', null, ' ' + t.unit)),
          h('div', { class: 'rk-pod-base' }, h('span', null, String(r))));
        void k;
      }));
      replace(list, ...entries.slice(3).map((e) => row(e, t, e.id === myId)));
      const meE = entries.find((e) => e.id === myId);
      const u = store.user;
      if (meE) replace(mine, h('div', { class: 'rk-mine-label' }, icon('user', 16), 'Hạng của bạn'), row(meE, t, true));
      else if (u) replace(mine, h('div', { class: 'rk-mine-label' }, icon('user', 16), 'Hạng của bạn'),
        row({ rank: 0, id: u.id, displayName: u.displayName, level: u.level, rating: u.rating, wins: u.stats.wins, vipTier: u.vipTier, look: u.look }, t, true));
      const r0 = mine.querySelector('.rk-rank'); if (r0 && !meE) r0.textContent = '50+';
      const meRow = list.querySelector('.rk-row.me'); if (meRow) setTimeout(() => meRow.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400);
    };
    load();
    const el = h('div', { class: 'ranking page' },
      h('div', { class: 'page-head' }, h('h1', { class: 'page-title' }, icon('trophy', 30), 'Bảng xếp hạng'), h('div', { class: 'page-sub' }, 'Top 50 người chơi xuất sắc nhất đảo'), h('div', { class: 'spacer' }), tabsEl),
      h('div', { class: 'rk-body' },
        h('section', { class: 'panel rk-podium-panel' }, h('div', { class: 'rk-rays', 'aria-hidden': 'true' }), podium),
        h('section', { class: 'panel rk-list-panel' }, h('div', { class: 'rk-head' }, h('span', null, 'Hạng'), h('span', null, 'Người chơi'), h('span', null, 'Cấp'), h('span', null, 'Thành tích')), list, mine)));
    return { el };
  },
};
