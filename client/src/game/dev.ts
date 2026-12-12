// Dev page for the gameplay module: /game-dev.html?map=meadow&play=1&mode=team&debug=1
// `debug=1` overlays a plain schematic view (useful while the real renderer is in progress).
// `net=fake&lag=150` runs an in-page fake server (Sim + latency) through startOnlineMatch.
import { startDemo, startOnlineMatch, makePracticeConfig, botLook, PRACTICE_ME_ID } from './index';
import { Sim } from '../../../shared/sim';
import type { GameEvent, GameView } from '../../../shared/types';
import type { ClientRoomMsg, ServerRoomMsg } from '../../../shared/protocol';
import type { MatchHandle, RoomSocketAPI } from '../contracts';

const q = new URLSearchParams(location.search);
const container = document.getElementById('game')!;
const mapId = q.get('map') ?? 'meadow';
const mode = q.get('mode') === 'team' ? 'team' : 'ffa';

function fakeSocket(sim: Sim, lag: number): RoomSocketAPI {
  const subs = new Set<(m: ServerRoomMsg) => void>();
  let evBuf: GameEvent[] = [];
  let sentResult = false;
  const deliver = (m: ServerRoomMsg) => setTimeout(() => subs.forEach(cb => cb(m)), lag / 2 + Math.random() * 25);
  const iv = setInterval(() => {
    evBuf.push(...sim.step());
    if (sim.tick % 2 === 0) { deliver({ type: 'snap', view: sim.view(), events: evBuf }); evBuf = []; }
    if (sim.result && !sentResult) { sentResult = true; setTimeout(() => deliver({ type: 'result', result: sim.result! }), 3000); }
  }, 1000 / 30);
  return {
    send(m: ClientRoomMsg) { if (m.type === 'input') setTimeout(() => sim.setInput(PRACTICE_ME_ID, m.input), lag / 2); },
    onMessage(cb) { subs.add(cb); return () => subs.delete(cb); },
    onClose() { return () => {}; },
    close() { clearInterval(iv); },
    rtt: () => lag,
  };
}

let handle: MatchHandle;
if (q.get('net') === 'fake') {
  const config = makePracticeConfig({ mapId, mode, myLook: botLook(7), myName: 'Bạn', bots: 5 });
  const sock = fakeSocket(new Sim(config), Number(q.get('lag') ?? 150));
  handle = startOnlineMatch({ container, socket: sock, config, myId: PRACTICE_ME_ID, onEnd: r => console.log('result', r) });
} else {
  handle = startDemo(container, mapId, q.get('play') === '1', mode);
}
(window as unknown as { __game: unknown }).__game = handle;

if (q.get('debug') === '1') {
  const cv = document.createElement('canvas');
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '3' });
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d')!;
  const COLORS = ['#ff5a5f', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
  const TILE = ['#cfe8a9', '#6b5a7e', '#c98b4a', '#4f9a3a', '#3b2d4d'];
  const draw = (v: GameView) => {
    const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = Math.floor(Math.min(W / (v.w + 1), (H - 40) / (v.h + 1)));
    const ox = (W - s * v.w) / 2, oy = 36 + (H - 36 - s * v.h) / 2;
    for (let y = 0; y < v.h; y++) for (let x = 0; x < v.w; x++) {
      ctx.fillStyle = TILE[v.grid[y * v.w + x]] ?? '#000';
      ctx.fillRect(ox + x * s, oy + y * s, s - 1, s - 1);
    }
    for (const it of v.items) { ctx.fillStyle = '#ffc93c'; ctx.fillRect(ox + (it.x + 0.3) * s, oy + (it.y + 0.3) * s, s * 0.4, s * 0.4); ctx.fillStyle = '#2a1b3d'; ctx.fillText(String(it.type), ox + (it.x + 0.42) * s, oy + (it.y + 0.6) * s); }
    for (const f of v.flames) { ctx.fillStyle = 'rgba(41,199,216,.75)'; ctx.fillRect(ox + f.x * s, oy + f.y * s, s - 1, s - 1); }
    for (const b of v.bombs) { ctx.fillStyle = '#1d4ed8'; ctx.beginPath(); ctx.arc(ox + b.x * s, oy + b.y * s, s * 0.35, 0, 7); ctx.fill(); }
    v.players.forEach((p, i) => {
      if (p.state === 'dead') return;
      ctx.fillStyle = COLORS[p.team % 8] ?? COLORS[i % 8];
      ctx.beginPath(); ctx.arc(ox + p.x * s, oy + p.y * s, s * 0.32, 0, 7); ctx.fill();
      if (p.state === 'trapped') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ox + p.x * s, oy + p.y * s, s * 0.45, 0, 7); ctx.stroke(); }
    });
    ctx.fillStyle = '#fff7e8';
    ctx.font = 'bold 16px system-ui';
    ctx.fillText(`${v.phase}  ${Math.ceil(v.timeLeft / 30)}s  alive ${v.players.filter(p => p.state !== 'dead').length}${v.suddenDeath ? '  HURRY' : ''}`, 12, 24);
  };
  handle.onView(draw);
}
