// Interfaces between client modules. Each module's owner implements its side;
// everyone else codes only against these signatures.
import type { GameEvent, GameView, ItemType, Look, MatchConfig, MatchResult } from '../../shared/types';
import type { Rewards, RoomState, ServerRoomMsg, ClientRoomMsg } from '../../shared/protocol';
import type { CatalogItem } from '../../shared/catalog';

// ---------------------------------------------------------------- render/
// Implemented in client/src/render/index.ts (art owner).
export interface RendererAPI {
  /** Draw one frame. `prev`/`cur` are the two latest snapshots, alpha in [0,1] interpolates between them.
   *  `events` are the events that arrived since the last call (spawn particles, shakes etc.). */
  render(prev: GameView | null, cur: GameView, alpha: number, events: GameEvent[], nowMs: number): void;
  setMyId(id: string | null): void;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  destroy(): void;
}
export type CreateRenderer = (canvas: HTMLCanvasElement) => RendererAPI;

/** Static drawing helpers used by the UI (avatars, shop thumbnails, item icons).
 *  All draw into the given 2D context inside the box (x, y, size, size). */
export interface ArtAPI {
  drawCharacter(ctx: CanvasRenderingContext2D, look: Look, x: number, y: number, size: number, opts?: { dir?: 0 | 1 | 2 | 3; frame?: number; happy?: boolean; sad?: boolean }): void;
  drawCatalogItem(ctx: CanvasRenderingContext2D, item: CatalogItem, x: number, y: number, size: number, timeMs?: number): void;
  drawPowerup(ctx: CanvasRenderingContext2D, type: ItemType, x: number, y: number, size: number, timeMs?: number): void;
  drawMapThumb(ctx: CanvasRenderingContext2D, mapId: string, x: number, y: number, w: number, h: number): void;
  drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, timeMs?: number): void;
  drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void;
  drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void;
  drawVipBadge(ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, size: number): void;
}

// ---------------------------------------------------------------- audio/
// Implemented in client/src/audio/index.ts (audio owner). All sound is synthesized (WebAudio), no files.
export type SfxName = 'click' | 'hover' | 'back' | 'buy' | 'coins' | 'levelup' | 'error' | 'ready' | 'join' | 'leave' | 'chat' | 'countdown' | 'go' | 'win' | 'lose' | 'draw';
export type MusicTrack = 'menu' | 'lobby' | 'meadow' | 'candy' | 'frost' | 'temple' | 'hurry' | 'victory' | 'defeat' | null;
export interface AudioAPI {
  /** Must be called from a user gesture before anything plays. Safe to call many times. */
  unlock(): void;
  sfx(name: SfxName): void;
  /** Game events; `myId` lets it play personal cues louder (your item pickup, you got trapped). `pan` -1..1 from x position. */
  gameEvents(events: GameEvent[], myId: string | null, view: GameView): void;
  music(track: MusicTrack): void;
  setMusicVolume(v: number): void;   // 0..1, persisted in localStorage
  setSfxVolume(v: number): void;
  getMusicVolume(): number;
  getSfxVolume(): number;
}

// ---------------------------------------------------------------- net/
// Implemented in client/src/net (server owner).
export interface RoomSocketAPI {
  send(msg: ClientRoomMsg): void;
  onMessage(cb: (msg: ServerRoomMsg) => void): () => void;
  onClose(cb: (code: number, reason: string) => void): () => void;
  close(): void;
  /** Round trip time estimate in ms. */
  rtt(): number;
}

// ---------------------------------------------------------------- game/
// Implemented in client/src/game (gameplay owner). Mounts the match into a container element,
// creates the canvas, renderer, input handling (keyboard + touch), HUD canvas overlays are drawn
// by the renderer; DOM HUD (timer, player list, chat) is drawn by the UI owner around it.
export interface MatchHandle {
  /** Latest authoritative view, for the DOM HUD (timer, scoreboard). */
  view(): GameView | null;
  onView(cb: (v: GameView) => void): () => void;
  destroy(): void;
}
export interface LocalMatchOptions {
  container: HTMLElement;
  config: MatchConfig;       // includes bots; the human player id is myId (null = spectate demo)
  myId: string | null;
  onEnd: (result: MatchResult) => void;
}
export interface OnlineMatchOptions {
  container: HTMLElement;
  socket: RoomSocketAPI;
  config: MatchConfig;
  myId: string;
  onEnd: (result: MatchResult, rewards?: Rewards) => void;
}
export type StartLocalMatch = (o: LocalMatchOptions) => MatchHandle;
export type StartOnlineMatch = (o: OnlineMatchOptions) => MatchHandle;
export type { RoomState };
