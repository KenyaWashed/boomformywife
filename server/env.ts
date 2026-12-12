import type { Database } from './database';
import type { GameRoom } from './room';
import type { Lobby } from './lobby';
import type { Look } from '../shared/types';

export interface Env {
  DB: DurableObjectNamespace<Database>;
  ROOM: DurableObjectNamespace<GameRoom>;
  LOBBY: DurableObjectNamespace<Lobby>;
}

/** Identity of an authenticated user, passed from the Worker to Lobby / GameRoom. */
export interface SeatUser {
  id: string;
  username: string;
  displayName: string;
  look: Look;
  level: number;
  vipTier: number;
  guest: boolean;
}

export const dbStub = (env: Env) => env.DB.get(env.DB.idFromName('main'));
export const lobbyStub = (env: Env) => env.LOBBY.get(env.LOBBY.idFromName('main'));
export const roomStub = (env: Env, roomId: string) => env.ROOM.get(env.ROOM.idFromName('room:' + roomId));

/** The user travels Worker -> DO in an internal header; URI-encode it so it stays ASCII. */
export const encodeUser = (u: SeatUser) => encodeURIComponent(JSON.stringify(u));
export function decodeUser(req: Request): SeatUser | null {
  const h = req.headers.get('x-user');
  if (!h) return null;
  try { return JSON.parse(decodeURIComponent(h)) as SeatUser; } catch { return null; }
}
