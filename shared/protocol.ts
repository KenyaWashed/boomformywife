// Network protocol between browser and Cloudflare Worker / Durable Objects.
import type { GameEvent, GameMode, GameView, Input, Look, MatchConfig, MatchResult } from './types';

// ---------------------------------------------------------------- REST types

export interface UserStats { games: number; wins: number; kills: number; rescues: number; }

export interface QuestProgress {
  id: string;          // quest definition id from catalog
  progress: number;
  goal: number;
  claimed: boolean;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  level: number;
  xp: number;           // xp inside current level
  xpNext: number;       // xp needed for next level
  coins: number;        // soft currency, earned by playing
  gems: number;         // premium currency, from (fake) top-ups
  vipTier: number;      // 0 none, 1..3
  vipUntil: number;     // epoch ms
  rating: number;       // Elo-like ranking points
  look: Look;
  owned: string[];      // catalog item ids owned
  stats: UserStats;
  quests: QuestProgress[];
  lastCheckin: string;  // YYYY-MM-DD (UTC+7) of last daily check-in, '' if never
  checkinStreak: number;
  createdAt: number;
  /** true until the first top-up: that one credits (gems + bonus) x 2 */
  firstTopup: boolean;
}

export interface AuthResponse { token: string; user: PublicUser; }

export interface RoomSummary {
  id: string;
  name: string;
  mode: GameMode;
  mapId: string;
  players: number;
  max: number;
  status: 'waiting' | 'playing';
  locked: boolean;      // password protected
  hostName: string;
}

export interface LeaderboardEntry {
  rank: number; id: string; displayName: string; level: number; rating: number;
  wins: number; vipTier: number; look: Look;
}

export interface FriendEntry { id: string; displayName: string; username: string; level: number; online: boolean; vipTier: number; look: Look; }

export interface Rewards { coins: number; xp: number; rating: number; levelUp: boolean; questsDone: string[]; }

// REST endpoints (all JSON; auth via header `Authorization: Bearer <token>`):
// POST /api/auth/register {username,password,displayName} -> AuthResponse
// POST /api/auth/login    {username,password}             -> AuthResponse
// POST /api/auth/guest    {}                              -> AuthResponse (random guest account)
// POST /api/auth/logout   {}                              -> {ok:true}
// GET  /api/me                                            -> {user}
// POST /api/me/profile    {displayName}                   -> {user}
// POST /api/shop/buy      {itemId}                        -> {user}
// POST /api/shop/equip    {look: Partial<Look>}           -> {user}
// POST /api/topup         {packId}                        -> {user, receiptId}   (beta: no real payment)
// POST /api/vip/buy       {tierId}                        -> {user}
// POST /api/quests/claim  {questId}                       -> {user}
// POST /api/checkin       {}                              -> {user, reward}
// GET  /api/leaderboard?by=rating|wins|level              -> {entries: LeaderboardEntry[]}
// GET  /api/friends                                       -> {friends: FriendEntry[]}
// POST /api/friends/add   {username}                      -> {friends}
// POST /api/friends/remove{id}                            -> {friends}
// GET  /api/rooms                                         -> {rooms: RoomSummary[]}
// POST /api/rooms         {name,mode,mapId,password?}     -> {roomId}
// POST /api/rooms/quick   {}                              -> {roomId}   (join or create a waiting room)
// Errors: HTTP 4xx with {error: string} (Vietnamese, user-facing).

// ---------------------------------------------------------- WebSocket: room
// URL: /ws/room/<roomId>?token=<token>&password=<pw>

export interface RoomSeat {
  id: string;
  name: string;
  team: number;
  ready: boolean;
  bot: boolean;
  look: Look;
  level: number;
  vipTier: number;
  host: boolean;
}

export interface RoomState {
  id: string;
  name: string;
  mode: GameMode;
  mapId: string;
  status: 'waiting' | 'playing';
  seats: RoomSeat[];   // max 8
  hostId: string;
  locked: boolean;
}

export type ClientRoomMsg =
  | { type: 'input'; input: Input }
  | { type: 'chat'; text: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'team'; team: number }
  | { type: 'settings'; mode?: GameMode; mapId?: string; name?: string }   // host only
  | { type: 'addBot' } | { type: 'removeBot' }                                // host only
  | { type: 'start' }                                                         // host only
  | { type: 'leave' }
  | { type: 'ping'; t: number };

export type ServerRoomMsg =
  | { type: 'welcome'; you: string; room: RoomState }
  | { type: 'room'; room: RoomState }
  | { type: 'start'; config: MatchConfig }
  // gridRev: the server omits view.grid when it is unchanged since the last snap this socket got
  // (same gridRev). client/src/net/socket.ts restores it, so consumers always receive full views.
  | { type: 'snap'; view: GameView; events: GameEvent[]; gridRev?: number }
  | { type: 'result'; result: MatchResult; rewards?: Rewards }
  | { type: 'chat'; from: string; name: string; text: string; ts: number; system?: boolean }
  | { type: 'pong'; t: number }
  | { type: 'error'; message: string };

// --------------------------------------------------------- WebSocket: lobby
// URL: /ws/lobby?token=<token>

export type ClientLobbyMsg = { type: 'chat'; text: string } | { type: 'ping'; t: number };
export type ServerLobbyMsg =
  | { type: 'rooms'; rooms: RoomSummary[] }
  | { type: 'online'; count: number }
  | { type: 'chat'; from: string; name: string; text: string; ts: number; vipTier: number; system?: boolean }
  | { type: 'pong'; t: number };
