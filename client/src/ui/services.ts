// Typed service layer used by every screen. In 'server' mode it talks to the Worker
// (REST per shared/protocol.ts, sockets via client/src/net); in 'mock' mode (demo routes and
// offline play) everything runs against in-memory mock data.
import type { AuthResponse, PublicUser, RoomSummary, LeaderboardEntry, FriendEntry, RoomState, ServerRoomMsg, ClientRoomMsg } from '../../../shared/protocol';
import type { RoomSocketAPI } from '../contracts';
import type { MatchConfig } from '../../../shared/types';
import { ALL_ITEMS, TOPUP_PACKS, VIP_TIERS, QUESTS, MAPS } from '../../../shared/catalog';
import { api } from '../net/api';
import { connectRoom, connectLobby } from '../net/socket';
import { store, setUser, todayVN } from './state';
import { mockUser, mockGuest, mockRooms, mockLeaderboard, mockFriends, mockChat, randomChatLine, mockRoomState, BOT_NAMES, type ChatLine } from './mock';

export function getToken(): string | null { return api.getToken(); }

/** Errors carry a Vietnamese, user-facing message; status 0 means the server could not be reached. */
export class ApiError extends Error { constructor(msg: string, public status = 0) { super(msg); } }
export function isNetError(e: unknown): boolean { return typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 0; }

// ------------------------------------------------------------------ mock backend
const wait = (ms = 280) => new Promise((r) => setTimeout(r, ms));
let mu: PublicUser | null = null;
let mFriends: FriendEntry[] = mockFriends();
function mUser(): PublicUser { if (!mu) mu = mockUser(); return mu; }
function mCommit(): { user: PublicUser } { mu = { ...mUser() }; return { user: mu }; }
function fail(msg: string): never { throw new ApiError(msg, 400); }

const mock = {
  async auth(u: PublicUser): Promise<AuthResponse> { await wait(450); mu = u; return { token: 'mock', user: u }; },
  async buy(itemId: string) {
    await wait(); const u = mUser(); const it = ALL_ITEMS.find((i) => i.id === itemId) ?? fail('Vật phẩm không tồn tại.');
    if (u.owned.includes(itemId)) fail('Bạn đã sở hữu vật phẩm này.');
    if (it.vipOnly && u.vipTier < it.vipOnly) fail(`Cần VIP ${it.vipOnly} để mua vật phẩm này.`);
    if (it.currency === 'coins') { if (u.coins < it.price) fail('Không đủ xu.'); u.coins -= it.price; }
    if (it.currency === 'gems') { if (u.gems < it.price) fail('Không đủ kim cương.'); u.gems -= it.price; }
    u.owned = [...u.owned, itemId]; return mCommit();
  },
};

// ------------------------------------------------------------------ public API
const isMock = () => store.mode === 'mock';

export const svc = {
  async register(username: string, password: string, displayName: string): Promise<AuthResponse> {
    if (isMock()) return mock.auth({ ...mockGuest(), username, displayName, id: 'u_new' });
    return api.register(username, password, displayName);
  },
  async login(username: string, password: string): Promise<AuthResponse> {
    if (isMock()) return mock.auth({ ...mockUser(), username });
    return api.login(username, password);
  },
  async guest(): Promise<AuthResponse> {
    if (isMock()) return mock.auth(mockGuest());
    return api.guest();
  },
  async logout(): Promise<void> {
    if (!isMock()) { try { await api.logout(); } catch { /* ignore */ } }
    mu = null;
  },
  async me(): Promise<PublicUser> {
    if (isMock()) { await wait(100); return mUser(); }
    return api.me();
  },
  async updateProfile(displayName: string): Promise<{ user: PublicUser }> {
    if (isMock()) { await wait(); mUser().displayName = displayName; return mCommit(); }
    return { user: await api.updateProfile(displayName) };
  },
  async buy(itemId: string): Promise<{ user: PublicUser }> {
    if (isMock()) return mock.buy(itemId);
    return { user: await api.buy(itemId) };
  },
  async equip(look: Partial<PublicUser['look']>): Promise<{ user: PublicUser }> {
    if (isMock()) { await wait(120); const u = mUser(); u.look = { ...u.look, ...look }; return mCommit(); }
    return { user: await api.equip(look) };
  },
  async topup(packId: string): Promise<{ user: PublicUser; receiptId: string }> {
    if (isMock()) {
      await wait(900); const p = TOPUP_PACKS.find((x) => x.id === packId) ?? fail('Gói không tồn tại.');
      const u = mUser(); const first = u.firstTopup === true;
      u.gems += (p.gems + p.bonus) * (first ? 2 : 1); u.firstTopup = false;
      return { ...mCommit(), receiptId: 'BETA-' + Date.now().toString(36).toUpperCase() };
    }
    return api.topup(packId);
  },
  async buyVip(tierId: string): Promise<{ user: PublicUser }> {
    if (isMock()) {
      await wait(); const t = VIP_TIERS.find((x) => x.id === tierId) ?? fail('Gói VIP không tồn tại.');
      const u = mUser(); if (u.gems < t.priceGems) fail('Không đủ kim cương. Nạp thêm để mua VIP nhé!');
      u.gems -= t.priceGems; u.vipTier = Math.max(u.vipTier, t.tier); u.vipUntil = Math.max(Date.now(), u.vipUntil) + t.days * 86400_000; return mCommit();
    }
    return { user: await api.buyVip(tierId) };
  },
  async claimQuest(questId: string): Promise<{ user: PublicUser }> {
    if (isMock()) {
      await wait(); const u = mUser(); const q = u.quests.find((x) => x.id === questId) ?? fail('Nhiệm vụ không tồn tại.');
      if (q.claimed) fail('Đã nhận thưởng rồi.'); if (q.progress < q.goal) fail('Chưa hoàn thành nhiệm vụ.');
      const d = QUESTS.find((x) => x.id === questId); u.quests = u.quests.map((x) => (x.id === questId ? { ...x, claimed: true } : x));
      if (d) { u.coins += d.coins; u.gems += d.gems ?? 0; u.xp += d.xp; if (u.xp >= u.xpNext) { u.xp -= u.xpNext; u.level++; } }
      return mCommit();
    }
    return { user: await api.claimQuest(questId) };
  },
  async checkin(): Promise<{ user: PublicUser; reward: unknown }> {
    if (isMock()) {
      await wait(); const u = mUser(); if (u.lastCheckin === todayVN()) fail('Hôm nay bạn đã điểm danh rồi.');
      u.checkinStreak = u.lastCheckin === todayVN(-1) ? (u.checkinStreak % 7) + 1 : 1; u.lastCheckin = todayVN();
      const r = CHECKIN_REWARDS[u.checkinStreak - 1]; u.coins += r.coins ?? 0; u.gems += r.gems ?? 0;
      return { ...mCommit(), reward: r };
    }
    return api.checkin();
  },
  async leaderboard(by: 'rating' | 'wins' | 'level'): Promise<LeaderboardEntry[]> {
    if (isMock()) { await wait(200); return mockLeaderboard(by); }
    return api.leaderboard(by);
  },
  async friends(): Promise<FriendEntry[]> {
    if (isMock()) { await wait(200); return mFriends; }
    return api.friends();
  },
  async addFriend(username: string): Promise<FriendEntry[]> {
    if (isMock()) {
      await wait(); if (mFriends.some((f) => f.username === username)) fail('Người này đã có trong danh sách bạn bè.');
      if (username.length < 3) fail('Không tìm thấy người chơi này.');
      mFriends = [{ id: 'f_' + username, username, displayName: username, level: 5, online: true, vipTier: 0, look: { char: 'bao', color: 3 } }, ...mFriends]; return mFriends;
    }
    return api.addFriend(username);
  },
  async removeFriend(id: string): Promise<FriendEntry[]> {
    if (isMock()) { await wait(); mFriends = mFriends.filter((f) => f.id !== id); return mFriends; }
    return api.removeFriend(id);
  },
  async rooms(): Promise<RoomSummary[]> {
    if (isMock()) { await wait(250); return mockRooms(); }
    return api.rooms();
  },
  async createRoom(o: { name: string; mode: 'ffa' | 'team'; mapId: string; password?: string }): Promise<string> {
    if (isMock()) { await wait(); return 'local-' + o.mode + '-' + o.mapId; }
    return api.createRoom(o);
  },
  async quickRoom(): Promise<string> {
    if (isMock()) { await wait(500); return 'local-ffa-meadow'; }
    return api.quickRoom();
  },
  /** Refresh user from the backend and publish it. */
  async refresh(): Promise<void> { setUser(await svc.me()); },
};

export interface CheckinReward { coins?: number; gems?: number }
export const CHECKIN_REWARDS: CheckinReward[] = [{ coins: 100 }, { coins: 150 }, { coins: 200 }, { gems: 5 }, { coins: 300 }, { coins: 400 }, { gems: 20, coins: 500 }];

// ------------------------------------------------------------------ lobby socket
export interface LobbyConn {
  onRooms(cb: (rooms: RoomSummary[]) => void): void;
  onOnline(cb: (n: number) => void): void;
  onChat(cb: (line: ChatLine) => void): void;
  sendChat(text: string): void;
  close(): void;
}

export function openLobby(): LobbyConn {
  if (isMock()) return mockLobby();
  const c = connectLobby(getToken());
  return {
    onRooms: (cb) => { c.onRooms(cb); }, onOnline: (cb) => { c.onOnline(cb); },
    onChat: (cb) => { c.onChat((m) => cb({ from: m.from, name: m.name, text: m.text, ts: m.ts, vipTier: m.vipTier, system: m.system })); },
    sendChat: (t) => { if (!c.sendChat(t)) throw new ApiError('Chưa kết nối được kênh chat, thử lại sau nhé.'); }, close: () => c.close(),
  };
}

function mockLobby(): LobbyConn {
  const timers: number[] = [];
  let chatCb: ((l: ChatLine) => void) | null = null;
  return {
    onRooms: (cb) => { timers.push(window.setTimeout(() => cb(mockRooms()), 50)); },
    onOnline: (cb) => { let n = 1284; cb(n); timers.push(window.setInterval(() => { n += Math.round((Math.random() - .45) * 9); cb(n); }, 4000)); },
    onChat: (cb) => {
      chatCb = cb; for (const l of mockChat()) cb(l);
      if (!store.demo) timers.push(window.setInterval(() => cb(randomChatLine()), 9000));
    },
    sendChat: (text) => { const u = store.user; chatCb?.({ from: u?.id ?? 'me', name: u?.displayName ?? 'Bạn', text, ts: Date.now(), vipTier: u?.vipTier ?? 0 }); },
    close: () => { for (const t of timers) { clearTimeout(t); clearInterval(t); } },
  };
}

// ------------------------------------------------------------------ room socket
export interface RoomConn { socket: RoomSocketAPI; local: boolean }

export async function joinRoom(roomId: string, password?: string): Promise<RoomConn> {
  if (isMock() || roomId.startsWith('local-')) return { socket: new MockRoomSocket(roomId), local: true };
  try {
    const s = await connectRoom(roomId, getToken() ?? '', password);
    return { socket: s, local: false };
  } catch (e) {
    throw new ApiError(e instanceof Error && e.message ? e.message : 'Không vào được phòng. Phòng có thể đã đầy hoặc sai mật khẩu.');
  }
}

/** Simulates a room server locally (demo + offline). 'start' yields a MatchConfig with bots. */
export class MockRoomSocket implements RoomSocketAPI {
  private subs = new Set<(m: ServerRoomMsg) => void>();
  private closeSubs = new Set<(c: number, r: string) => void>();
  room: RoomState;
  me: string;
  constructor(roomId: string) {
    const u = store.user ?? mockUser();
    this.me = u.id;
    if (store.demo) {
      this.room = mockRoomState();
      this.room.seats[0] = { ...this.room.seats[0], id: u.id, name: u.displayName, look: u.look, level: u.level, vipTier: u.vipTier };
      this.room.hostId = u.id;
    } else {
      const [, mode, mapId] = roomId.split('-');
      this.room = {
        id: roomId.startsWith('local-') ? 'LOCAL' : roomId, name: 'Phòng luyện tập của ' + u.displayName, mode: mode === 'team' ? 'team' : 'ffa',
        mapId: MAPS.some((m) => m.id === mapId) ? mapId : 'meadow', status: 'waiting', hostId: u.id, locked: false,
        seats: [{ id: u.id, name: u.displayName, team: 0, ready: true, bot: false, look: u.look, level: u.level, vipTier: u.vipTier, host: true }],
      };
      for (let i = 0; i < 3; i++) this.addBot();
    }
    setTimeout(() => this.emit({ type: 'welcome', you: this.me, room: this.room }), 60);
    setTimeout(() => this.emit({ type: 'chat', from: 'sys', name: 'Hệ thống', text: 'Chào mừng bạn vào phòng! Thêm máy và bấm Bắt đầu nhé.', ts: Date.now(), system: true }), 120);
  }
  private emit(m: ServerRoomMsg): void { for (const f of this.subs) f(m); }
  private push(): void { this.room = { ...this.room, seats: [...this.room.seats] }; this.emit({ type: 'room', room: this.room }); }
  private addBot(): void {
    if (this.room.seats.length >= 8) return;
    const n = this.room.seats.filter((s) => s.bot).length;
    const used = new Set(this.room.seats.map((s) => s.name));
    const name = BOT_NAMES.find((b) => !used.has(b)) ?? 'Máy ' + (n + 1);
    const chars = ['bao', 'mint', 'tofu', 'rex', 'luna', 'kiko'];
    const idx = this.room.seats.length;
    this.room.seats.push({ id: 'bot' + Date.now().toString(36) + idx, name, team: idx % 2, ready: true, bot: true, level: 1, vipTier: 0, host: false,
      look: { char: chars[idx % chars.length], outfit: 'o_basic', hat: 'h_none', bombSkin: 'b_classic', trail: 't_none', color: idx % 8 } });
  }
  send(msg: ClientRoomMsg): void {
    const seat = this.room.seats.find((s) => s.id === this.me);
    switch (msg.type) {
      case 'chat': { const u = store.user; setTimeout(() => this.emit({ type: 'chat', from: this.me, name: u?.displayName ?? 'Bạn', text: msg.text, ts: Date.now() }), 40); break; }
      case 'ready': if (seat) { seat.ready = msg.ready; this.push(); } break;
      case 'team': if (seat) { seat.team = msg.team; this.push(); } break;
      case 'settings': this.room = { ...this.room, ...(msg.mode ? { mode: msg.mode } : {}), ...(msg.mapId ? { mapId: msg.mapId } : {}), ...(msg.name ? { name: msg.name } : {}) }; this.push(); break;
      case 'addBot': this.addBot(); this.push(); break;
      case 'removeBot': { const i = this.room.seats.map((s) => s.bot).lastIndexOf(true); if (i >= 0) { this.room.seats.splice(i, 1); this.push(); } break; }
      case 'start': {
        const config: MatchConfig = {
          mode: this.room.mode, mapId: this.room.mapId, seed: (Math.random() * 1e9) | 0,
          players: this.room.seats.map((s, i) => ({ id: s.id, name: s.name, team: this.room.mode === 'team' ? s.team : i, look: s.look, bot: s.bot })),
        };
        setTimeout(() => this.emit({ type: 'start', config }), 200); break;
      }
      case 'leave': this.close(); break;
      default: break;
    }
  }
  /** Remove a specific bot (UI convenience for local rooms). */
  removeBotId(id: string): void { this.room.seats = this.room.seats.filter((s) => s.id !== id); this.push(); }
  onMessage(cb: (m: ServerRoomMsg) => void): () => void { this.subs.add(cb); return () => this.subs.delete(cb); }
  onClose(cb: (c: number, r: string) => void): () => void { this.closeSubs.add(cb); return () => this.closeSubs.delete(cb); }
  close(): void { this.subs.clear(); }
  rtt(): number { return 0; }
}
