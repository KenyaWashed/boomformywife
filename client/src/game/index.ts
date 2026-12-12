// STUB — gameplay owner replaces this file.
import type { StartLocalMatch, StartOnlineMatch } from '../contracts';
import type { Look, MatchConfig, GameMode } from '../../../shared/types';
export const startLocalMatch: StartLocalMatch = () => ({ view: () => null, onView: () => () => {}, destroy() {} });
export const startOnlineMatch: StartOnlineMatch = () => ({ view: () => null, onView: () => () => {}, destroy() {} });
export function makePracticeConfig(o: { mapId: string; mode: GameMode; myLook: Look; myName: string; bots: number }): MatchConfig {
  return { mode: o.mode, mapId: o.mapId, seed: 1, players: [] };
}
