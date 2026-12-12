// Practice configs and the self-restarting demo match used by /?demo=game.
import type { GameMode, Look, MatchConfig } from '../../../shared/types';
import { BOMB_SKINS, CHARACTERS, HATS, MAPS, OUTFITS, TRAILS } from '../../../shared/catalog';
import type { MatchHandle } from '../contracts';
import { startLocalMatch } from './local';
import { distinctColors } from '../../../shared/sim';

/** Player id of the human in practice / demo configs. */
export const PRACTICE_ME_ID = 'me';

const BOT_NAMES = ['Bé Na', 'Tí Sún', 'Mèo Ú', 'Bánh Bao', 'Kẹo Dẻo', 'Sóc Nâu', 'Thỏ Bông', 'Cún Mập', 'Bí Ngô', 'Xoài Non'];

function randSeed(): number { return (Math.random() * 0x7fffffff) | 0; }

/** A varied cosmetic loadout for bot `i` (deterministic per index + salt). */
export function botLook(i: number, salt = 0): Look {
  const k = i + salt;
  return {
    char: CHARACTERS[(k * 5 + 1) % CHARACTERS.length].id,
    outfit: OUTFITS[(k * 3 + 1) % OUTFITS.length].id,
    hat: HATS[(k * 7 + 2) % HATS.length].id,
    bombSkin: BOMB_SKINS[(k * 2 + 1) % BOMB_SKINS.length].id,
    trail: TRAILS[(k * 3) % TRAILS.length].id,
    color: k % 8,
  };
}

export function makePracticeConfig(opts: { mapId: string; mode: GameMode; myLook: Look; myName: string; bots: number; seed?: number }): MatchConfig {
  const nBots = Math.max(0, Math.min(7, opts.bots | 0));
  const players: MatchConfig['players'] = [
    { id: PRACTICE_ME_ID, name: opts.myName, team: 0, look: opts.myLook, bot: false },
  ];
  const salt = (opts.seed ?? randSeed()) % 7;
  // bot characters: everyone different from me first, then wrap around the roster
  const chars = CHARACTERS.map(c => c.id).filter(id => id !== opts.myLook.char);
  for (let i = 0; i < nBots; i++) {
    const look = botLook(i, salt);
    look.char = chars[(i + salt) % chars.length];
    players.push({
      id: `bot${i + 1}`,
      name: BOT_NAMES[(i + salt) % BOT_NAMES.length],
      team: opts.mode === 'team' ? (i + 1) % 2 : i + 1,
      look, bot: true,
    });
  }
  if (opts.mode !== 'team') players.forEach((p, i) => { p.team = i; });
  // distinct body tints (no two players with the same character + colour)
  return { mode: opts.mode, mapId: opts.mapId, seed: opts.seed ?? randSeed(), players: distinctColors(players) };
}

/**
 * Demo match for `/?demo=game&map=<id>[&play=1]`: 6 players (all bots, or you + 5 bots),
 * restarts automatically after each match. Works without a server.
 */
export function startDemo(container: HTMLElement, mapId: string, play: boolean, mode: GameMode = 'ffa'): MatchHandle {
  const map = MAPS.find(m => m.id === mapId) ?? MAPS[0];
  let round = 0;
  let current: MatchHandle | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;
  const listeners = new Set<(v: import('../../../shared/types').GameView) => void>();
  let unsubView: (() => void) | null = null;

  const start = () => {
    if (destroyed) return;
    const seed = randSeed();
    let config: MatchConfig;
    if (play) {
      config = makePracticeConfig({ mapId: map.id, mode, myLook: botLook(7, 0), myName: 'Bạn', bots: 5, seed });
    } else {
      config = {
        mode, mapId: map.id, seed,
        players: distinctColors(Array.from({ length: 6 }, (_, i) => ({
          id: `bot${i + 1}`, name: BOT_NAMES[(i + round) % BOT_NAMES.length],
          team: mode === 'team' ? i % 2 : i, look: botLook(i, round), bot: true,
        }))),
      };
    }
    round++;
    unsubView?.();
    current?.destroy();
    current = startLocalMatch({
      container, config, myId: play ? PRACTICE_ME_ID : null,
      onEnd: () => { timer = setTimeout(start, 2500); },
    });
    unsubView = current.onView(v => { for (const cb of listeners) cb(v); });
  };
  start();

  return {
    view: () => current?.view() ?? null,
    onView(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    destroy() {
      destroyed = true;
      if (timer) clearTimeout(timer);
      unsubView?.();
      current?.destroy();
      current = null;
      listeners.clear();
    },
  };
}
