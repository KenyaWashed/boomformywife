// Audio test page (client/audio-dev.html). Not part of the game bundle.
// ?smoke=1 also exercises the realtime engine automatically (music + every event).
import { audio } from './index';
import { ItemType, type GameEvent, type GameView, type PlayerView } from '../../../shared/types';
import type { MusicTrack, SfxName } from '../contracts';
import { SFX_CASES, fmt, measureSfx, measureTrack, ok } from './qa';
import { SONGS, type SongName } from './songs';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const out = $<HTMLPreElement>('out');

function btn(parent: string, label: string, fn: () => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  if (cls) b.className = cls;
  b.addEventListener('click', () => { audio.unlock(); fn(); });
  $(parent).appendChild(b);
  return b;
}

// ---------------------------------------------------------------- volume
const vm = $<HTMLInputElement>('vm'), vs = $<HTMLInputElement>('vs');
const syncVol = (): void => {
  vm.value = String(audio.getMusicVolume());
  vs.value = String(audio.getSfxVolume());
  $('vmv').textContent = audio.getMusicVolume().toFixed(2);
  $('vsv').textContent = audio.getSfxVolume().toFixed(2);
};
vm.addEventListener('input', () => { audio.setMusicVolume(+vm.value); syncVol(); });
vs.addEventListener('input', () => { audio.setSfxVolume(+vs.value); syncVol(); audio.sfx('hover'); });
syncVol();

// ---------------------------------------------------------------- music
const musicBtns: HTMLButtonElement[] = [];
const tracks = Object.keys(SONGS) as SongName[];
for (const t of tracks) {
  const b = btn('music', t, () => {
    audio.music(t as MusicTrack);
    musicBtns.forEach(x => x.classList.toggle('on', x === b));
  });
  musicBtns.push(b);
}
btn('music', 'stop', () => { audio.music(null); musicBtns.forEach(x => x.classList.remove('on')); }, 'stop');

// ---------------------------------------------------------------- UI sfx
const uiNames: SfxName[] = ['click', 'hover', 'back', 'buy', 'coins', 'levelup', 'error', 'ready', 'join', 'leave', 'chat', 'countdown', 'go', 'win', 'lose', 'draw'];
for (const n of uiNames) btn('ui', n, () => audio.sfx(n));

// ---------------------------------------------------------------- game events
const look = { char: 'pip', color: 0 };
const mkPlayer = (id: string, x: number, team: number): PlayerView => ({
  id, name: id, team, x, y: 6.5, dir: 2, moving: false, state: 'alive', trapT: 0, invulnT: 0, shieldT: 0,
  speed: 0, bombs: 1, range: 2, kick: false, needles: 0, shields: 0, curse: 0, curseT: 0, look, bot: false, kills: 0, rescues: 0,
});
const view: GameView = {
  tick: 0, phase: 'playing', timeLeft: 5400, mapId: 'dev', theme: 'meadow', w: 15, h: 13, grid: [],
  players: [mkPlayer('me', 2.5, 0), mkPlayer('other', 12.5, 1)], bombs: [], flames: [], items: [], suddenDeath: false,
};
const send = (...evs: GameEvent[]): void => audio.gameEvents(evs, 'me', view);
const xr = (): number => Math.floor(Math.random() * 15);
const result = (winnerTeam: number) => ({ winnerTeam, placements: [] });

const GAME: [string, () => GameEvent[]][] = [
  ['bomb (me)', () => [{ t: 'bomb', x: 2, y: 6, owner: 'me' }]],
  ['bomb (other)', () => [{ t: 'bomb', x: 12, y: 6, owner: 'other' }]],
  ['boom r1', () => [{ t: 'boom', x: xr(), y: 6, range: 1, tiles: [] }]],
  ['boom r4', () => [{ t: 'boom', x: xr(), y: 6, range: 4, tiles: [] }]],
  ['boom r8', () => [{ t: 'boom', x: xr(), y: 6, range: 8, tiles: [] }]],
  ['boom chain x6', () => Array.from({ length: 6 }, (): GameEvent => ({ t: 'boom', x: xr(), y: 6, range: 1 + Math.floor(Math.random() * 6), tiles: [] }))],
  ['crate', () => [{ t: 'crate', x: xr(), y: 6 }]],
  ['crate x4', () => Array.from({ length: 4 }, (): GameEvent => ({ t: 'crate', x: xr(), y: 6 }))],
  ['bush', () => [{ t: 'bush', x: xr(), y: 6 }]],
  ['itemBurn', () => [{ t: 'itemBurn', x: xr(), y: 6 }]],
  ['trap (me)', () => [{ t: 'trap', id: 'me', by: 'other' }]],
  ['trap (other)', () => [{ t: 'trap', id: 'other', by: 'me' }]],
  ['rescue', () => [{ t: 'rescue', id: 'me', by: 'other' }]],
  ['pop (me)', () => [{ t: 'pop', id: 'me', by: 'other' }]],
  ['pop (other)', () => [{ t: 'pop', id: 'other', by: 'me' }]],
  ['kick', () => [{ t: 'kick', x: 3, y: 6, id: 'me' }]],
  ['needle', () => [{ t: 'needle', id: 'me' }]],
  ['shield', () => [{ t: 'shield', id: 'me' }]],
  ['curse', () => [{ t: 'curse', id: 'me', kind: 2 }]],
  ['block', () => [{ t: 'block', x: xr(), y: 0 }]],
  ['go', () => [{ t: 'go' }]],
  ['hurry', () => [{ t: 'hurry' }]],
  ['end: win', () => [{ t: 'end', result: result(0) }]],
  ['end: lose', () => [{ t: 'end', result: result(1) }]],
  ['end: draw', () => [{ t: 'end', result: result(-1) }]],
];
for (const [label, mk] of GAME) btn('game', label, () => send(...mk()));
for (const [k, v] of Object.entries(ItemType)) {
  if (typeof v === 'number') btn('game', 'item: ' + k, () => send({ t: 'item', x: 2, y: 6, type: v as ItemType, id: 'me' }));
}

// ---------------------------------------------------------------- offline QA
let running = false;
async function runQa(): Promise<void> {
  if (running) return;
  running = true;
  out.textContent = '';
  const lines: string[] = [];
  const log = (s: string, bad = false): void => {
    lines.push(s);
    out.textContent = lines.join('\n');
    if (bad) console.error('[audio-qa] FAIL ' + s);
    else console.log('[audio-qa] ' + s);
  };
  let fails = 0;
  try {
    for (const t of tracks) {
      const l = await measureTrack(t, t === 'victory' || t === 'defeat' ? 7 : 8);
      const good = ok(l);
      if (!good) fails++;
      log(fmt(l), !good);
    }
    for (const name of Object.keys(SFX_CASES)) {
      const l = await measureSfx(name);
      const good = ok(l);
      if (!good) fails++;
      log(fmt(l), !good);
    }
    log(fails ? `DONE with ${fails} failures` : 'DONE: all peaks < 0.95 and nothing silent', fails > 0);
  } catch (e) {
    console.error('[audio-qa] error', e);
    log('error: ' + String(e), true);
  }
  (window as unknown as { __audioQaDone?: boolean }).__audioQaDone = true;
  running = false;
}
$('qa').addEventListener('click', () => { void runQa(); });
void runQa();

// ---------------------------------------------------------------- realtime smoke test
if (new URLSearchParams(location.search).has('smoke')) {
  audio.unlock();
  let i = 0;
  const seq: (() => void)[] = [
    () => audio.music('menu'),
    ...uiNames.map(n => () => audio.sfx(n)),
    () => audio.music('meadow'),
    ...GAME.map(([, mk]) => () => send(...mk())),
    () => audio.music('frost'),
    () => audio.music('victory'),
  ];
  const timer = setInterval(() => {
    if (i >= seq.length) { clearInterval(timer); console.log('[audio-smoke] done'); return; }
    seq[i++]();
  }, 60);
}
