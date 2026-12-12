// Typed REST client for the Blastopia Worker (see shared/protocol.ts).
import type { Look } from '../../../shared/types';
import type {
  AuthResponse, FriendEntry, LeaderboardEntry, PublicUser, RoomSummary,
} from '../../../shared/protocol';
import type { GameMode } from '../../../shared/types';

const TOKEN_KEY = 'bl_token';

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* private mode */ }
}

/** Error thrown by every api call; `message` is the server's Vietnamese, user-facing text. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status; }
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.authorization = 'Bearer ' + token;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.', 0);
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* not json */ }
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string')
      ? (data as { error: string }).error
      : `Máy chủ trả về lỗi (${res.status}).`;
    if (res.status === 401 && token && !path.startsWith('/api/auth/')) setToken(null);
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

async function auth(path: string, body: unknown): Promise<AuthResponse> {
  const r = await request<AuthResponse>('POST', path, body);
  setToken(r.token);
  return r;
}

export interface CheckinReward { coins: number; gems: number; streak: number; vipGems: number }
export type LeaderboardBy = 'rating' | 'wins' | 'level';

export const api = {
  getToken,
  setToken,
  isLoggedIn: (): boolean => !!getToken(),

  register: (username: string, password: string, displayName: string) =>
    auth('/api/auth/register', { username, password, displayName }),
  login: (username: string, password: string) => auth('/api/auth/login', { username, password }),
  guest: () => auth('/api/auth/guest', {}),
  logout: async (): Promise<void> => {
    try { await request<{ ok: true }>('POST', '/api/auth/logout', {}); } finally { setToken(null); }
  },

  me: async (): Promise<PublicUser> => (await request<{ user: PublicUser }>('GET', '/api/me')).user,
  updateProfile: async (displayName: string): Promise<PublicUser> =>
    (await request<{ user: PublicUser }>('POST', '/api/me/profile', { displayName })).user,

  buy: async (itemId: string): Promise<PublicUser> =>
    (await request<{ user: PublicUser }>('POST', '/api/shop/buy', { itemId })).user,
  equip: async (look: Partial<Look>): Promise<PublicUser> =>
    (await request<{ user: PublicUser }>('POST', '/api/shop/equip', { look })).user,
  /** Beta: no real payment, gems are credited for free. */
  topup: (packId: string) => request<{ user: PublicUser; receiptId: string }>('POST', '/api/topup', { packId }),
  buyVip: async (tierId: string): Promise<PublicUser> =>
    (await request<{ user: PublicUser }>('POST', '/api/vip/buy', { tierId })).user,
  claimQuest: async (questId: string): Promise<PublicUser> =>
    (await request<{ user: PublicUser }>('POST', '/api/quests/claim', { questId })).user,
  checkin: () => request<{ user: PublicUser; reward: CheckinReward }>('POST', '/api/checkin', {}),

  leaderboard: async (by: LeaderboardBy = 'rating'): Promise<LeaderboardEntry[]> =>
    (await request<{ entries: LeaderboardEntry[] }>('GET', '/api/leaderboard?by=' + encodeURIComponent(by))).entries,

  friends: async (): Promise<FriendEntry[]> => (await request<{ friends: FriendEntry[] }>('GET', '/api/friends')).friends,
  addFriend: async (username: string): Promise<FriendEntry[]> =>
    (await request<{ friends: FriendEntry[] }>('POST', '/api/friends/add', { username })).friends,
  removeFriend: async (id: string): Promise<FriendEntry[]> =>
    (await request<{ friends: FriendEntry[] }>('POST', '/api/friends/remove', { id })).friends,

  rooms: async (): Promise<RoomSummary[]> => (await request<{ rooms: RoomSummary[] }>('GET', '/api/rooms')).rooms,
  createRoom: async (opts: { name?: string; mode?: GameMode; mapId?: string; password?: string }): Promise<string> =>
    (await request<{ roomId: string }>('POST', '/api/rooms', opts)).roomId,
  quickRoom: async (): Promise<string> => (await request<{ roomId: string }>('POST', '/api/rooms/quick', {})).roomId,
};

export type Api = typeof api;
