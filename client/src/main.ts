// Boom MaiChin app shell + router bootstrap.
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/game.css';
import './styles/ui2.css';
import { h, append, installUiSounds } from './ui/dom';
import { background, topBar, dock } from './ui/shell';
import { register, mountRouter, go, type ScreenDef } from './ui/router';
import { store, setUser } from './ui/state';
import { svc, getToken } from './ui/services';
import { mockUser, mockMatch } from './ui/mock';
import { logo } from './ui/artkit';
import { audio } from './audio';
import { loginScreen } from './ui/screens/login';
import { lobbyScreen } from './ui/screens/lobby';
import { roomScreen } from './ui/screens/room';
import { gameScreen } from './ui/screens/game';
import { resultScreen } from './ui/screens/result';
import { shopScreen } from './ui/screens/shop';
import { profileScreen } from './ui/screens/profile';
import { rankingScreen } from './ui/screens/ranking';
import { vipScreen } from './ui/screens/vip';
import { topupScreen } from './ui/screens/topup';
import { friendsScreen } from './ui/screens/friends';

const bootScreen: ScreenDef = {
  id: 'boot', chrome: 'none', order: -2,
  render: () => ({ el: h('div', { class: 'boot' }, logo(420, 130), h('div', { class: 'spin' }), h('div', { class: 'boot-txt' }, 'Đang tải đảo bom nước…')) }),
};

const SCREENS = [bootScreen, loginScreen, lobbyScreen, roomScreen, gameScreen, resultScreen, shopScreen, profileScreen, rankingScreen, vipScreen, topupScreen, friendsScreen];
register(...SCREENS);
const dockOf = (id: string) => SCREENS.find((s) => s.id === id)?.dock;

function buildShell(): void {
  const app = document.getElementById('app')!;
  document.body.insertBefore(background(), app);
  const main = h('main', { class: 'shell-main', id: 'main' });
  app.classList.add('shell', 'no-chrome');
  append(app, [h('div', { class: 'shell-top' }, topBar()), main, h('div', { class: 'shell-dock' }, dock(dockOf))]);
  mountRouter(app, main);
  installUiSounds(document.body);
  const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

/** Demo flags: &poor=1 (low balance), &first=0 (first top-up already used), &touch=1 (force touch controls).
 *  /?demo=result variants: &end=draw (time-out draw), &end=wipe (everyone out), &end=timeout (time-out win), &end=wipewin (all out on one tick, ranked), &practice=1. */
function demoResult(q: URLSearchParams): Record<string, unknown> {
  const m = mockMatch();
  const end = q.get('end');
  if (end === 'draw' || end === 'timeout' || end === 'wipe' || end === 'wipewin') {
    const alive = end === 'wipe' || end === 'wipewin' ? 0 : 3;
    m.result = { winnerTeam: end === 'timeout' || end === 'wipewin' ? m.result.placements[0].team : -1, placements: m.result.placements.map((p, i) => ({ ...p, alive: i < alive })) };
    m.rewards = { ...m.rewards, rating: end === 'timeout' ? 12 : 2, levelUp: false, questsDone: [] };
  }
  if (q.get('practice') === '1') return { ...m, rewards: undefined, kind: 'practice', practice: { mapId: 'meadow', mode: 'ffa', bots: 7 } };
  return { ...m, kind: 'online' };
}

async function boot(): Promise<void> {
  buildShell();
  const q = new URLSearchParams(location.search);
  const demo = q.get('demo');
  if (demo) {
    store.demo = true; store.mode = 'mock';
    if (demo !== 'login') {
      const u = mockUser();
      if (q.get('poor') === '1') { u.coins = 300; u.gems = 5; } // QA: show "not enough" states in shop/VIP
      if (q.get('first') === '0') u.firstTopup = false;          // QA: top-up after the first-top-up bonus was used
      setUser(u);
    }
    switch (demo) {
      case 'game': go('game', { kind: 'demo', mapId: q.get('map') ?? 'meadow', play: q.get('play') === '1' }); return;
      case 'result': go('result', demoResult(q)); return;
      case 'room': go('room', { roomId: '1061' }); return;
      case 'lobby': go('lobby', { popup: q.get('popup') ?? undefined }); return;
      case 'checkin': go('lobby', { popup: 'checkin' }); return;
      case 'practice': go('game', { kind: 'practice', mapId: q.get('map') ?? 'meadow', mode: q.get('mode') === 'team' ? 'team' : 'ffa', bots: 5 }); return;
      case 'login': case 'shop': case 'profile': case 'ranking': case 'vip': case 'topup': case 'friends': go(demo); return;
      default: go('lobby'); return;
    }
  }
  if (q.get('offline') === '1') { store.mode = 'mock'; }
  if (!getToken() && store.mode === 'server') { go('login'); return; }
  go('boot');
  try {
    const u = await svc.me();
    setUser(u);
    go('lobby', { fresh: true }, { fade: true });
  } catch {
    go('login', {}, { fade: true });
  }
}

boot();
