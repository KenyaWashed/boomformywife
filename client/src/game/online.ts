// Online match: renders server snapshots (15 Hz) interpolated ~100 ms in the past, with
// client-side prediction of the local player's movement (same movement code as the sim).
import { moveBody, speedOf } from '../../../shared/sim';
import { DT, TICK_RATE } from '../../../shared/constants';
import type { Dir, GameEvent, GameView, Input, PlayerView } from '../../../shared/types';
import type { ServerRoomMsg } from '../../../shared/protocol';
import type { MatchHandle, OnlineMatchOptions, StartOnlineMatch } from '../contracts';
import { audio } from '../audio/index';
import { createStage } from './stage';
import { InputController } from './input';
import { themeTrack } from './local';
import { countdownBeeper } from './countdown';

const STEP_MS = 1000 / TICK_RATE;
const INTERP_DELAY_MS = 100;
const MAX_BUFFER = 40;
const T_WALL = 1, T_CRATE = 2, T_BLOCK = 4;

interface Snap { view: GameView; events: GameEvent[]; recv: number }
interface Hist { t: number; x: number; y: number }

export const startOnlineMatch: StartOnlineMatch = (o: OnlineMatchOptions): MatchHandle => {
  const { socket, myId } = o;
  const stage = createStage(o.container);
  const { renderer } = stage;
  renderer.setMyId(myId);
  const input = new InputController(o.container);
  input.onGesture = () => audio.unlock();

  const listeners = new Set<(v: GameView) => void>();
  const buf: Snap[] = [];
  let latest: GameView | null = null;
  let base = NaN;                 // local ms at which server tick 0 "happened" (min-filtered)
  let deliveredTick = -1;
  let destroyed = false;
  let finished = false;
  let raf = 0;
  let seq = 0;
  let musicSet = false;
  const beep = countdownBeeper();

  // ---- prediction state
  const pred = { x: 0, y: 0 };
  let predActive = false;
  let corrX = 0, corrY = 0, rejects = 0;
  let hist: Hist[] = [];
  let acc = 0;
  let last = performance.now();
  const pass = new Set<number>();
  const seenBombs = new Set<number>();
  let bombTile = new Map<number, number>(); // tile index -> bomb id

  const blocked = (tx: number, ty: number): boolean => {
    const v = latest;
    if (!v) return true;
    if (tx < 0 || ty < 0 || tx >= v.w || ty >= v.h) return true;
    const i = ty * v.w + tx;
    const t = v.grid[i];
    if (t === T_WALL || t === T_CRATE || t === T_BLOCK) return true;
    const id = bombTile.get(i);
    return id !== undefined && !pass.has(id);
  };
  const overlapsTile = (x: number, y: number, tx: number, ty: number) =>
    Math.abs(x - (tx + 0.5)) < 1 - 1e-6 && Math.abs(y - (ty + 0.5)) < 1 - 1e-6;
  const bodyValid = (x: number, y: number): boolean => {
    const e = 0.02;
    const x0 = Math.floor(x - 0.5 + e), x1 = Math.floor(x + 0.5 - e);
    const y0 = Math.floor(y - 0.5 + e), y1 = Math.floor(y + 0.5 - e);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocked(tx, ty)) return false;
    return true;
  };

  // ---- input -> server
  const send = (bomb: boolean, item: boolean) => {
    if (finished) return;
    const inp: Input = { dir: input.dir(), bomb, item, seq: ++seq };
    try { socket.send({ type: 'input', input: inp }); } catch (err) { console.error(err); }
  };
  input.onChange = kind => {
    if (kind === 'dir') send(false, false);
    else if (kind === 'bomb') { input.takeBomb(); send(true, false); }
    else { input.takeItem(); send(false, true); }
  };

  // ---- server -> client
  const onSnap = (view: GameView, events: GameEvent[]) => {
    const now = performance.now();
    const sample = now - view.tick * STEP_MS;
    if (Number.isNaN(base) || sample < base) base = sample;
    else base += (sample - base) * 0.02;     // follow slow drift / persistent lag
    // drop out-of-order snapshots
    if (buf.length && view.tick <= buf[buf.length - 1].view.tick) return;
    buf.push({ view, events, recv: now });
    if (buf.length > MAX_BUFFER) buf.splice(0, buf.length - MAX_BUFFER);
    latest = view;
    if (!musicSet) { musicSet = true; audio.music(themeTrack(view.theme)); }
    for (const e of events) if (e.t === 'hurry') audio.music('hurry');

    // bombs for prediction collision
    const m = new Map<number, number>();
    for (const b of view.bombs) {
      const tx = Math.floor(b.x), ty = Math.floor(b.y);
      m.set(ty * view.w + tx, b.id);
      if (!seenBombs.has(b.id)) {
        seenBombs.add(b.id);
        if (predActive && overlapsTile(pred.x, pred.y, tx, ty)) pass.add(b.id);
      }
    }
    bombTile = m;

    // reconcile own position
    const me = view.players.find(p => p.id === myId);
    if (!me || me.state !== 'alive' || view.phase !== 'playing') { predActive = false; hist = []; corrX = corrY = 0; return; }
    if (!predActive) {
      predActive = true; pred.x = me.x; pred.y = me.y; hist = []; corrX = corrY = 0;
      for (const b of view.bombs) if (overlapsTile(pred.x, pred.y, Math.floor(b.x), Math.floor(b.y))) pass.add(b.id);
      return;
    }
    // idle on both sides: converge exactly onto the server position
    if (input.dir() === -1 && !me.moving) {
      const ex = me.x - pred.x, ey = me.y - pred.y;
      if (Math.abs(ex) + Math.abs(ey) > 1.5) { pred.x = me.x; pred.y = me.y; hist = []; corrX = corrY = 0; }
      else { corrX = ex; corrY = ey; }
      return;
    }
    // compare with where we predicted ourselves ~RTT ago (tolerant to timing jitter)
    const rtt = Math.min(1000, Math.max(0, socket.rtt() || 0));
    const target = now - rtt - STEP_MS;
    let best: Hist | null = null, bestErr = Infinity;
    for (const h of hist) {
      if (h.t < target - 70 || h.t > target + 70) continue;
      const e = Math.abs(me.x - h.x) + Math.abs(me.y - h.y);
      if (e < bestErr) { bestErr = e; best = h; }
    }
    if (!best) {
      if (!hist.length) return;
      best = hist[0];
      bestErr = Math.abs(me.x - best.x) + Math.abs(me.y - best.y);
    }
    if (bestErr > 1.5) { pred.x = me.x; pred.y = me.y; hist = []; corrX = corrY = 0; return; }
    if (bestErr > 0.08) {
      const ex = me.x - best.x, ey = me.y - best.y;
      corrX = ex; corrY = ey;
      for (const e of hist) { e.x += ex; e.y += ey; }
    }
  };

  const unsub = socket.onMessage((msg: ServerRoomMsg) => {
    if (destroyed) return;
    if (msg.type === 'snap') {
      onSnap(msg.view, msg.events);
      for (const cb of listeners) cb(msg.view);
    } else if (msg.type === 'result') {
      if (!finished) { finished = true; o.onEnd(msg.result, msg.rewards); }
    }
  });

  // ---- prediction tick (30 Hz, same movement code as the sim)
  const predStep = (now: number) => {
    const v = latest;
    if (!v || !predActive) return;
    const me = v.players.find(p => p.id === myId);
    if (!me) return;
    let d: Dir | -1 = input.dir();
    if (d !== -1 && me.curse === 2) d = ((d + 2) & 3) as Dir;
    if (d !== -1) moveBody(pred, d, speedOf(me.speed, me.curse, false) * DT, blocked);
    for (const id of pass) {
      let keep = false;
      for (const [tile, bid] of bombTile) {
        if (bid === id) { keep = overlapsTile(pred.x, pred.y, tile % v.w, Math.floor(tile / v.w)); break; }
      }
      if (!keep) pass.delete(id);
    }
    hist.push({ t: now, x: pred.x, y: pred.y });
    if (hist.length > 60) hist.splice(0, hist.length - 60);
  };

  const applyCorrection = (dtMs: number) => {
    if (!predActive || (corrX === 0 && corrY === 0)) return;
    const k = Math.min(1, dtMs / 90);
    const nx = pred.x + corrX * k, ny = pred.y + corrY * k;
    if (bodyValid(nx, ny)) {
      pred.x = nx; pred.y = ny; corrX -= corrX * k; corrY -= corrY * k; rejects = 0;
      if (Math.abs(corrX) + Math.abs(corrY) < 0.002) corrX = corrY = 0;
    } else if (++rejects > 8) {
      const me = latest?.players.find(p => p.id === myId);
      if (me) { pred.x = me.x; pred.y = me.y; hist = []; }
      corrX = corrY = 0; rejects = 0;
    }
  };

  const withMe = (v: GameView, me: PlayerView | undefined, dir: Dir | -1): GameView => {
    if (!me || !predActive) return v;
    const players = v.players.map(p => p.id === myId
      ? { ...p, x: pred.x, y: pred.y, dir: dir === -1 ? p.dir : dir, moving: dir !== -1 }
      : p);
    return { ...v, players };
  };

  const frame = (now: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(1000, Math.max(0, now - last));
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP_MS && steps < 8) { acc -= STEP_MS; predStep(now); steps++; }
    if (acc > 250) acc %= STEP_MS;
    applyCorrection(dt);
    if (!buf.length) return;

    // pick the two snapshots around the interpolation time
    const rt = (now - base - INTERP_DELAY_MS) / STEP_MS;
    let a = buf[0], b = buf[0];
    if (rt >= buf[buf.length - 1].view.tick) { a = buf.length > 1 ? buf[buf.length - 2] : buf[0]; b = buf[buf.length - 1]; }
    else {
      for (let i = buf.length - 1; i >= 0; i--) {
        if (buf[i].view.tick <= rt) { a = buf[i]; b = buf[Math.min(i + 1, buf.length - 1)]; break; }
      }
    }
    let alpha = 1;
    if (b !== a) alpha = Math.max(0, Math.min(1, (rt - a.view.tick) / (b.view.tick - a.view.tick)));
    // discard snapshots that are fully in the past
    const ai = buf.indexOf(a);
    if (ai > 2) buf.splice(0, ai - 2);

    // events of every snapshot that became current since the last frame
    let events: GameEvent[] = [];
    if (b.view.tick > deliveredTick) {
      for (const s of buf) if (s.view.tick > deliveredTick && s.view.tick <= b.view.tick) events = events.concat(s.events);
      deliveredTick = b.view.tick;
    }

    const dir = input.dir();
    const meCur = b.view.players.find(p => p.id === myId);
    const prevV = a === b ? null : withMe(a.view, a.view.players.find(p => p.id === myId), dir);
    const curV = withMe(b.view, meCur, dir);
    beep(b.view);
    input.updateHud(latest?.players.find(p => p.id === myId));
    try { renderer.render(prevV, curV, alpha, events, now); } catch (err) { console.error(err); }
    if (events.length) { try { audio.gameEvents(events, myId, curV); } catch (err) { console.error(err); } }
  };
  raf = requestAnimationFrame(frame);

  const handle = {
    /** debug: predicted local position (null when not predicting) */
    predicted: () => (predActive ? { x: pred.x, y: pred.y } : null),
    view: (): GameView | null => latest,
    onView(cb: (v: GameView) => void): () => void { listeners.add(cb); return () => { listeners.delete(cb); }; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      unsub();
      listeners.clear();
      input.destroy();
      stage.destroy();
    },
  };
  const h: MatchHandle = handle;
  return h;
};
