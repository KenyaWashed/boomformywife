// ============================================================================
// Blastopia shared contract. Every part of the game (sim, server, client
// renderer, audio, UI) agrees on these types. Change only with care.
// ============================================================================

export type Dir = 0 | 1 | 2 | 3;          // 0 up, 1 right, 2 down, 3 left
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export enum Tile {
  Empty = 0,
  Wall = 1,      // indestructible
  Crate = 2,     // breakable, may drop an item
  Bush = 3,      // walkable, hides players and items; burns away when hit
  Block = 4,     // indestructible block dropped by sudden death
}

export enum ItemType {
  Bomb = 1,      // +1 bomb capacity
  Fire = 2,      // +1 blast range
  Speed = 3,     // +1 speed level
  Kick = 4,      // can kick bombs
  Needle = 5,    // consumable: pop yourself free from a bubble
  Shield = 6,    // consumable: 3 s immunity when activated
  MaxFire = 7,   // blast range to max (rare)
  Curse = 8,     // random short debuff (slow / reversed / diarrhea-style auto bomb) (rare)
}

export type PlayerState = 'alive' | 'trapped' | 'dead';

/** Cosmetic loadout. Ids refer to entries in shared/catalog.ts */
export interface Look {
  char: string;        // character id, e.g. 'pip'
  outfit?: string;     // outfit/skin id
  hat?: string;        // hat id
  bombSkin?: string;   // bomb skin id
  trail?: string;      // footstep trail effect id
  color: number;       // team/body tint index 0..7
}

export interface PlayerView {
  id: string;
  name: string;
  team: number;          // 0..3; in free-for-all every player has a unique team
  x: number;             // tile units, centre of tile (i,j) is (i+0.5, j+0.5)
  y: number;
  dir: Dir;
  moving: boolean;
  state: PlayerState;
  trapT: number;         // ticks left in bubble (when trapped)
  invulnT: number;       // ticks of invulnerability left (spawn / rescue)
  shieldT: number;       // ticks of active shield left
  speed: number;         // speed level 0..MAX_SPEED_LEVEL
  bombs: number;         // bomb capacity
  range: number;         // blast range
  kick: boolean;
  needles: number;       // consumables held
  shields: number;
  curse: number;         // 0 none, 1 slow, 2 reversed, 3 auto-bomb
  curseT: number;
  look: Look;
  bot: boolean;
  kills: number;
  rescues: number;
}

export interface BombView {
  id: number;
  owner: string;
  x: number;             // tile units (centre); integer+0.5 unless sliding
  y: number;
  fuse: number;          // ticks until it explodes
  range: number;
  sliding: Dir | -1;
  skin?: string;
}

export interface FlameView {
  x: number;             // tile index (integer)
  y: number;
  t: number;             // ticks left
  kind: 'center' | 'h' | 'v' | 'end-0' | 'end-1' | 'end-2' | 'end-3'; // end-N = tip pointing in Dir N
}

export interface ItemView { x: number; y: number; type: ItemType; }

export type Phase = 'countdown' | 'playing' | 'ended';

export interface MatchResult {
  winnerTeam: number | -1;    // -1 = draw
  placements: { id: string; team: number; kills: number; rescues: number; alive: boolean }[];
}

/** Full snapshot of a match, enough to render a frame. */
export interface GameView {
  tick: number;
  phase: Phase;
  timeLeft: number;           // ticks of match time left
  mapId: string;
  theme: string;              // visual theme id, picks tileset/music
  w: number;
  h: number;
  grid: number[];             // w*h Tile values, row-major
  players: PlayerView[];
  bombs: BombView[];
  flames: FlameView[];
  items: ItemView[];
  suddenDeath: boolean;
  result?: MatchResult;
}

/** One-shot events emitted by the sim each tick, for sound and particle effects. */
export type GameEvent =
  | { t: 'bomb'; x: number; y: number; owner: string }
  | { t: 'boom'; x: number; y: number; range: number; tiles: [number, number][] }
  | { t: 'crate'; x: number; y: number }                       // crate destroyed
  | { t: 'bush'; x: number; y: number }                        // bush burned
  | { t: 'item'; x: number; y: number; type: ItemType; id: string } // picked up
  | { t: 'itemBurn'; x: number; y: number }
  | { t: 'trap'; id: string; by: string }
  | { t: 'rescue'; id: string; by: string }
  | { t: 'pop'; id: string; by: string | null }              // eliminated
  | { t: 'kick'; x: number; y: number; id: string }
  | { t: 'needle'; id: string }
  | { t: 'shield'; id: string }
  | { t: 'curse'; id: string; kind: number }
  | { t: 'block'; x: number; y: number }                       // sudden death block lands
  | { t: 'go' }                                                // countdown finished
  | { t: 'hurry' }                                             // sudden death begins
  | { t: 'end'; result: MatchResult };

/** Player input held state. Sent by clients whenever it changes. */
export interface Input {
  dir: Dir | -1;      // currently held direction, -1 none
  bomb: boolean;      // edge-triggered: true for one message when bomb pressed
  item: boolean;      // edge-triggered: use consumable (needle when trapped, else shield)
  seq?: number;
}

export type GameMode = 'ffa' | 'team';

export interface MatchConfig {
  mode: GameMode;
  mapId: string;
  seed: number;
  /** players in join order; team is ignored for ffa */
  players: { id: string; name: string; team: number; look: Look; bot: boolean }[];
}
