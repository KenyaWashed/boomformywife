// STUB — gameplay owner replaces this file.
import type { GameEvent, GameView, Input, MatchConfig, MatchResult, Phase } from './types';
export class Sim {
  tick = 0; phase: Phase = 'countdown'; result: MatchResult | undefined;
  constructor(public config: MatchConfig) {}
  setInput(_id: string, _i: Input): void {}
  setBot(_id: string, _b: boolean): void {}
  step(): GameEvent[] { this.tick++; return []; }
  view(): GameView { throw new Error('stub'); }
}
