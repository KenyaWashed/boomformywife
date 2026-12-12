// "3, 2, 1" beeps during the pre-match countdown (the 'go' sound comes from the sim's 'go' event).
import { COUNTDOWN, TICK_RATE } from '../../../shared/constants';
import type { GameView } from '../../../shared/types';
import { audio } from '../audio/index';

/** Returns a per-frame hook that plays audio.sfx('countdown') once as each of 3, 2, 1 appears. */
export function countdownBeeper(): (v: GameView | null | undefined) => void {
  let shown = 0;
  return v => {
    if (!v || v.phase !== 'countdown') { shown = 0; return; }
    const n = Math.min(3, Math.ceil((COUNTDOWN - v.tick) / TICK_RATE));
    if (n < 1 || n === shown) return;
    shown = n;
    try { audio.sfx('countdown'); } catch (err) { console.error(err); }
  };
}
