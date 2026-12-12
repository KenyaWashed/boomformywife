// Gameplay tuning. All distances are in tiles, all times in ticks unless noted.
export const TICK_RATE = 30;               // simulation ticks per second
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 2;           // server sends a snapshot every N ticks (15 Hz)

export const GRID_W = 15;
export const GRID_H = 13;

export const BOMB_FUSE = Math.round(2.6 * TICK_RATE);
export const FLAME_TIME = Math.round(0.55 * TICK_RATE);
export const BOMB_SLIDE_SPEED = 9;         // tiles/s when kicked

export const BASE_SPEED = 3.6;             // tiles/s
export const SPEED_STEP = 0.55;            // per speed item
export const MAX_SPEED_LEVEL = 7;
export const TRAPPED_SPEED = 0.55;         // tiles/s while inside a bubble

export const START_BOMBS = 1;
export const MAX_BOMBS = 8;
export const START_RANGE = 1;
export const MAX_RANGE = 8;

export const TRAP_TIME = Math.round(5.0 * TICK_RATE);      // bubble lasts this long, then pops
export const RESCUE_INVULN = Math.round(1.5 * TICK_RATE);
export const SPAWN_INVULN = Math.round(2.0 * TICK_RATE);
export const SHIELD_TIME = Math.round(3.0 * TICK_RATE);
export const TOUCH_DIST = 0.7;             // centre distance for rescue / pop

export const MATCH_TIME = 180 * TICK_RATE; // 3 minutes
export const SUDDEN_DEATH_AT = 150 * TICK_RATE; // walls start closing in
export const SUDDEN_DEATH_EVERY = Math.round(0.35 * TICK_RATE); // legacy (unused by the sim: see SUDDEN_DEATH_END)
/** play tick by which sudden death has closed every open tile (5 s before time-out); the close
 *  interval is derived from the number of closable tiles and the SUDDEN_DEATH_AT..END window. */
export const SUDDEN_DEATH_END = MATCH_TIME - 5 * TICK_RATE;
export const END_DELAY = 3 * TICK_RATE;    // ticks between result and 'ended'
export const COUNTDOWN = 3 * TICK_RATE;    // "3,2,1, go" before control

export const ITEM_DROP_CHANCE = 0.42;

export const MAX_PLAYERS = 8;
