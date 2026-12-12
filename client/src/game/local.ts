// Local (offline / practice / demo) match: runs the Sim in the browser at a fixed 30 Hz.
import { Sim } from '../../../shared/sim';
import { END_DELAY, TICK_RATE } from '../../../shared/constants';
import type { GameEvent, GameView, Input } from '../../../shared/types';
import type { LocalMatchOptions, MatchHandle, MusicTrack, StartLocalMatch } from '../contracts';
import { audio } from '../audio/index';
import { createStage } from './stage';
import { InputController } from './input';
import { countdownBeeper } from './countdown';

const STEP_MS = 1000 / TICK_RATE;
/** catch-up steps per frame: a slow frame is made up over the next frames, so the match clock
 *  stays real-time instead of slowing down */
const MAX_STEPS_PER_FRAME = 8;
/** a gap longer than this (tab hidden, debugger, sleep) is dropped instead of fast-forwarded */
const MAX_GAP_MS = 1000;

export const startLocalMatch: StartLocalMatch = (o: LocalMatchOptions): MatchHandle => {
  const sim = new Sim(o.config);
  const stage = createStage(o.container);
  const { renderer } = stage;
  renderer.setMyId(o.myId);
  const input = o.myId ? new InputController(o.container) : null;
  if (input) input.onGesture = () => audio.unlock();

  const listeners = new Set<(v: GameView) => void>();
  let prev: GameView = sim.view();
  let cur: GameView = prev;
  let pending: GameEvent[] = [];
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  let destroyed = false;
  let endAt = -1;
  let ended = false;
  let lastNotified = -1;
  const beep = countdownBeeper();

  audio.music(themeTrack(cur.theme));

  const stepOnce = () => {
    if (o.myId && input) {
      const inp: Input = { dir: input.dir(), bomb: input.takeBomb(), item: input.takeItem() };
      sim.setInput(o.myId, inp);
    }
    const ev = sim.step();
    for (const e of ev) {
      pending.push(e);
      if (e.t === 'hurry') audio.music('hurry');
    }
    prev = cur;
    cur = sim.view();
    if (sim.result && endAt < 0) endAt = sim.tick + END_DELAY;
  };

  const frame = (now: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const gap = Math.max(0, now - last);
    last = now;
    if (gap > MAX_GAP_MS) acc = 0;           // hidden/suspended for long: pause rather than fast-forward
    else acc += gap;
    let steps = 0;
    while (acc >= STEP_MS && steps < MAX_STEPS_PER_FRAME) { acc -= STEP_MS; stepOnce(); steps++; }
    if (acc > MAX_GAP_MS) acc %= STEP_MS;    // persistently too slow to keep up: drop the backlog
    const alpha = Math.min(1, acc / STEP_MS);
    beep(cur);
    if (input) input.updateHud(cur.players.find(p => p.id === o.myId));
    const evs = pending;
    pending = [];
    try {
      renderer.render(prev, cur, alpha, evs, now);
    } catch (err) { console.error(err); }
    if (evs.length) {
      try { audio.gameEvents(evs, o.myId, cur); } catch (err) { console.error(err); }
    }
    if (cur.tick !== lastNotified) {
      lastNotified = cur.tick;
      for (const cb of listeners) cb(cur);
    }
    if (!ended && endAt >= 0 && sim.tick >= endAt && sim.result) {
      ended = true;
      o.onEnd(sim.result);
    }
  };
  raf = requestAnimationFrame(frame);

  return {
    view: () => cur,
    onView(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      listeners.clear();
      input?.destroy();
      stage.destroy();
    },
  };
};

export function themeTrack(theme: string): MusicTrack {
  return theme === 'meadow' || theme === 'candy' || theme === 'frost' || theme === 'temple' ? theme : 'meadow';
}
