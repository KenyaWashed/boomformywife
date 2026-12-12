// Database Durable Object (singleton "main"): accounts, sessions, economy, quests,
// friends, leaderboard and match history, stored in the DO's SQLite storage.
import { DurableObject } from 'cloudflare:workers';
import type { Look } from '../shared/types';
import type {
  AuthResponse, FriendEntry, LeaderboardEntry, PublicUser, QuestProgress, Rewards, UserStats,
} from '../shared/protocol';
import { ALL_ITEMS, DEFAULT_LOOK, FREE_ITEM_IDS, QUESTS, TOPUP_PACKS, VIP_TIERS, type CatalogItem, type CatalogKind } from '../shared/catalog';
import { lobbyStub, type Env, type SeatUser } from './env';
import {
  HttpError, RateLimiter, b64url, bearer, cleanText, clientIp, errorResponse, hashPassword, json, randomBytes,
  randomId, randomInt, readBody, sha256b64, timingSafeEqualStr, vnDay, vnPrevDay,
} from './util';

const SESSION_MS = 30 * 24 * 3600 * 1000;
const START_COINS = 1000;
const START_GEMS = 50;
const START_RATING = 1000;
const MAX_FRIENDS = 100;

export const xpNext = (level: number) => 100 + level * 50;

type UserRow = {
  id: string; username: string; display_name: string; pass_hash: string; salt: string; is_guest: number;
  level: number; xp: number; coins: number; gems: number; vip_tier: number; vip_until: number; rating: number; wins: number;
  look_json: string; owned_json: string; stats_json: string; quests_json: string; quests_day: string;
  last_checkin: string; checkin_streak: number; topups: number; created_at: number;
};

/** One human player's line in a finished match, sent by GameRoom. */
export interface MatchLine {
  userId: string;
  team: number;
  won: boolean;
  place: number;       // 0 = best
  kills: number;
  rescues: number;
  crates: number;
  items: number;
  left: boolean;       // left before the end (taken over by a bot)
}
export interface MatchRecord {
  roomId: string;
  mode: 'ffa' | 'team';
  mapId: string;
  winnerTeam: number;
  participants: number; // humans + bots
  humans: number;
  players: MatchLine[];
}

const USERNAME_RE = /^[a-z0-9_]{3,16}$/;
const DISPLAY_RE = /^[\p{L}\p{M}\p{N} _.\-]+$/u;

function validDisplayName(raw: unknown): string {
  const s = cleanText(raw, 40);
  const n = Array.from(s).length;
  if (n < 2 || n > 20) throw new HttpError(400, 'Tên hiển thị phải dài từ 2 đến 20 ký tự.');
  if (!DISPLAY_RE.test(s)) throw new HttpError(400, 'Tên hiển thị chỉ được chứa chữ, số, khoảng trắng và _ . -');
  return s;
}

function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Three quests per day, deterministic by day + user id. */
export function questsFor(day: string, userId: string): QuestProgress[] {
  let seed = fnv(day + ':' + userId) || 1;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const pool = QUESTS.slice();
  const out: QuestProgress[] = [];
  const stats = new Set<string>();
  while (out.length < 3 && pool.length) {
    const i = Math.floor(rnd() * pool.length);
    const q = pool.splice(i, 1)[0];
    if (stats.has(q.stat) && pool.some(p => !stats.has(p.stat))) continue; // prefer different stats
    stats.add(q.stat);
    out.push({ id: q.id, progress: 0, goal: q.goal, claimed: false });
  }
  return out;
}

const GUEST_PREFIX = ['Khách', 'Mèo Mun', 'Thỏ Bông', 'Gấu Nhỏ', 'Cún Con', 'Sóc Nâu', 'Vịt Vàng', 'Heo Hồng', 'Cá Bống', 'Ếch Xanh'];

function parseJson<T>(s: string, fallback: T): T {
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

export class Database extends DurableObject<Env> {
  private sql: SqlStorage;
  private limiter = new RateLimiter();
  private lbCache = new Map<string, { at: number; entries: LeaderboardEntry[] }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.migrate();
  }

  private migrate() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        pass_hash TEXT NOT NULL DEFAULT '',
        salt TEXT NOT NULL DEFAULT '',
        is_guest INTEGER NOT NULL DEFAULT 0,
        level INTEGER NOT NULL DEFAULT 1,
        xp INTEGER NOT NULL DEFAULT 0,
        coins INTEGER NOT NULL DEFAULT 0,
        gems INTEGER NOT NULL DEFAULT 0,
        vip_tier INTEGER NOT NULL DEFAULT 0,
        vip_until INTEGER NOT NULL DEFAULT 0,
        rating INTEGER NOT NULL DEFAULT ${START_RATING},
        wins INTEGER NOT NULL DEFAULT 0,
        look_json TEXT NOT NULL,
        owned_json TEXT NOT NULL,
        stats_json TEXT NOT NULL,
        quests_json TEXT NOT NULL DEFAULT '[]',
        quests_day TEXT NOT NULL DEFAULT '',
        last_checkin TEXT NOT NULL DEFAULT '',
        checkin_streak INTEGER NOT NULL DEFAULT 0,
        topups INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS users_rating ON users(is_guest, rating DESC);
      CREATE INDEX IF NOT EXISTS users_wins ON users(is_guest, wins DESC);
      CREATE INDEX IF NOT EXISTS users_level ON users(is_guest, level DESC, xp DESC);
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
      CREATE TABLE IF NOT EXISTS friends (
        user_id TEXT NOT NULL,
        friend_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, friend_id)
      );
      CREATE TABLE IF NOT EXISTS purchases (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        item TEXT NOT NULL,
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS purchases_user ON purchases(user_id, created_at);
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        mode TEXT NOT NULL,
        map_id TEXT NOT NULL,
        winner_team INTEGER NOT NULL,
        players_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS match_players (
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        team INTEGER NOT NULL,
        won INTEGER NOT NULL,
        kills INTEGER NOT NULL,
        rescues INTEGER NOT NULL,
        rating_delta INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (match_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS match_players_user ON match_players(user_id, created_at);
    `);
  }

  // ---------------------------------------------------------------- helpers

  private row(id: string): UserRow | null {
    const r = this.sql.exec<UserRow>('SELECT * FROM users WHERE id = ?', id).toArray();
    return r[0] ?? null;
  }

  private vipActive(u: UserRow, now = Date.now()): number {
    return u.vip_until > now ? u.vip_tier : 0;
  }

  /** Refresh daily quests if the day changed; returns the current list. */
  private quests(u: UserRow): QuestProgress[] {
    const day = vnDay();
    if (u.quests_day !== day) {
      const q = questsFor(day, u.id);
      this.sql.exec('UPDATE users SET quests_json = ?, quests_day = ? WHERE id = ?', JSON.stringify(q), day, u.id);
      u.quests_json = JSON.stringify(q);
      u.quests_day = day;
      return q;
    }
    return parseJson<QuestProgress[]>(u.quests_json, []);
  }

  private pub(u: UserRow): PublicUser {
    return {
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      level: u.level,
      xp: u.xp,
      xpNext: xpNext(u.level),
      coins: u.coins,
      gems: u.gems,
      vipTier: this.vipActive(u),
      vipUntil: u.vip_until,
      rating: u.rating,
      look: parseJson<Look>(u.look_json, { ...DEFAULT_LOOK }),
      owned: parseJson<string[]>(u.owned_json, [...FREE_ITEM_IDS]),
      stats: parseJson<UserStats>(u.stats_json, { games: 0, wins: 0, kills: 0, rescues: 0 }),
      quests: this.quests(u),
      lastCheckin: u.last_checkin,
      checkinStreak: u.checkin_streak,
      createdAt: u.created_at,
      firstTopup: (u.topups | 0) === 0,
    };
  }

  private pubById(id: string): PublicUser {
    const u = this.row(id);
    if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản.');
    return this.pub(u);
  }

  private async newSession(userId: string): Promise<string> {
    const token = b64url(randomBytes(32));
    const now = Date.now();
    this.sql.exec('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)', await sha256b64(token), userId, now + SESSION_MS);
    // opportunistic cleanup of expired sessions
    if (randomInt(20) === 0) this.sql.exec('DELETE FROM sessions WHERE expires < ?', now);
    return token;
  }

  private async userFromToken(token: string): Promise<UserRow | null> {
    if (!token || token.length > 100) return null;
    const h = await sha256b64(token);
    const s = this.sql.exec<{ user_id: string; expires: number }>('SELECT user_id, expires FROM sessions WHERE token_hash = ?', h).toArray()[0];
    if (!s) return null;
    if (s.expires < Date.now()) { this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', h); return null; }
    return this.row(s.user_id);
  }

  private async requireUser(req: Request): Promise<UserRow> {
    const u = await this.userFromToken(bearer(req));
    if (!u) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
    return u;
  }

  private createUser(username: string, displayName: string, passHash: string, salt: string, guest: boolean): string {
    const id = randomId('u_', 12);
    const stats: UserStats = { games: 0, wins: 0, kills: 0, rescues: 0 };
    // new players do not all start as the same character: any free character, any tint
    const freeChars = ALL_ITEMS.filter(i => i.kind === 'char' && i.currency === 'free').map(i => i.id);
    const look: Look = { ...DEFAULT_LOOK, char: freeChars.length ? freeChars[randomInt(freeChars.length)] : DEFAULT_LOOK.char, color: randomInt(8) };
    this.sql.exec(
      `INSERT INTO users (id, username, display_name, pass_hash, salt, is_guest, coins, gems, rating, look_json, owned_json, stats_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, username, displayName, passHash, salt, guest ? 1 : 0, START_COINS, START_GEMS, START_RATING,
      JSON.stringify(look), JSON.stringify([...FREE_ITEM_IDS]), JSON.stringify(stats), Date.now(),
    );
    return id;
  }

  private limit(kind: string, ip: string, max: number, windowMs: number) {
    if (!this.limiter.hit(kind + ':' + ip, max, windowMs)) {
      throw new HttpError(429, 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.');
    }
  }

  private log(userId: string, kind: string, item: string, amount: number, currency: string, note = ''): string {
    const id = (kind === 'topup' ? 'beta-no-payment-' : kind + '-') + randomId('', 14);
    this.sql.exec('INSERT INTO purchases (id, user_id, kind, item, amount, currency, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, userId, kind, item, amount, currency, note, Date.now());
    return id;
  }

  // ---------------------------------------------------------------- RPC (Worker / DOs)

  /** Resolve a session token to the identity used in rooms and lobby. */
  async authUser(token: string): Promise<SeatUser | null> {
    const u = await this.userFromToken(token);
    if (!u) return null;
    return {
      id: u.id, username: u.username, displayName: u.display_name,
      look: parseJson<Look>(u.look_json, { ...DEFAULT_LOOK }),
      level: u.level, vipTier: this.vipActive(u), guest: !!u.is_guest,
    };
  }

  /** Persist a finished match and return the rewards of every listed user. */
  async recordMatch(m: MatchRecord): Promise<Record<string, Rewards>> {
    const out: Record<string, Rewards> = {};
    const now = Date.now();
    const matchId = randomId('m_', 12);
    // Rated whenever at least two humans played. Placements come best-first from the sim (winning
    // team, then by survival: eliminated earlier ranks lower). A time-out is ranked by the sim, so
    // its winners get the normal win rating; a real draw is rated by placement around zero.
    const rated = m.humans >= 2;
    const draw = m.winnerTeam === -1;
    const n = Math.max(2, m.participants);
    for (const p of m.players) {
      const u = this.row(p.userId);
      if (!u) continue;
      const vip = VIP_TIERS.find(v => v.tier === this.vipActive(u, now));
      let coins = 0, xp = 0, rating = 0;
      if (rated) {
        const rank = Math.min(p.place, n - 1) / (n - 1);   // 0 best .. 1 worst
        if (p.left) rating = -10;
        else if (draw) rating = Math.round(10 - 20 * rank);
        else if (m.mode === 'team') rating = p.won ? 18 : -10;
        else rating = Math.round(18 - 28 * rank);
      }
      if (!p.left) {
        coins = 30 + (p.won ? 50 : 0) + p.kills * 10 + p.rescues * 10 + Math.min(p.crates, 20);
        xp = 25 + (p.won ? 35 : 0) + p.kills * 8 + p.rescues * 8;
        if (vip) { coins = Math.round(coins * (1 + vip.coinBonus)); xp = Math.round(xp * (1 + vip.xpBonus)); }
      }
      const stats = parseJson<UserStats>(u.stats_json, { games: 0, wins: 0, kills: 0, rescues: 0 });
      stats.games += 1;
      if (p.won && !p.left) stats.wins += 1;
      stats.kills += p.kills;
      stats.rescues += p.rescues;

      // quests
      const quests = this.quests(u);
      const questsDone: string[] = [];
      const delta: Record<string, number> = {
        games: 1, wins: p.won && !p.left ? 1 : 0, kills: p.kills, rescues: p.rescues, crates: p.crates, items: p.items,
      };
      for (const q of quests) {
        const def = QUESTS.find(d => d.id === q.id);
        if (!def || q.claimed || q.progress >= q.goal) continue;
        q.progress = Math.min(q.goal, q.progress + (delta[def.stat] ?? 0));
        if (q.progress >= q.goal) questsDone.push(q.id);
      }

      const lv = this.addXp(u.level, u.xp, xp);
      const newRating = Math.max(0, u.rating + rating);
      this.sql.exec(
        `UPDATE users SET coins = coins + ?, level = ?, xp = ?, rating = ?, wins = ?, stats_json = ?, quests_json = ? WHERE id = ?`,
        coins, lv.level, lv.xp, newRating, stats.wins, JSON.stringify(stats), JSON.stringify(quests), u.id,
      );
      this.sql.exec(
        'INSERT INTO match_players (match_id, user_id, team, won, kills, rescues, rating_delta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        matchId, u.id, p.team, p.won ? 1 : 0, p.kills, p.rescues, newRating - u.rating, now,
      );
      out[u.id] = { coins, xp, rating: newRating - u.rating, levelUp: lv.level > u.level, questsDone };
    }
    this.sql.exec('INSERT INTO matches (id, room_id, mode, map_id, winner_team, players_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      matchId, m.roomId, m.mode, m.mapId, m.winnerTeam, JSON.stringify(m.players), now);
    return out;
  }

  private addXp(level: number, xp: number, add: number): { level: number; xp: number } {
    xp += add;
    while (xp >= xpNext(level) && level < 999) { xp -= xpNext(level); level++; }
    return { level, xp };
  }

  // ---------------------------------------------------------------- REST

  async fetch(req: Request): Promise<Response> {
    try {
      const url = new URL(req.url);
      const path = url.pathname.replace(/\/+$/, '');
      const ip = req.headers.get('x-client-ip') || clientIp(req);
      const method = req.method;
      const body = await readBody(req);
      const route = method + ' ' + path;
      switch (route) {
        case 'POST /api/auth/register': return json(await this.register(body, ip));
        case 'POST /api/auth/login': return json(await this.login(body, ip));
        case 'POST /api/auth/guest': return json(await this.guest(ip));
        case 'POST /api/auth/logout': {
          const t = bearer(req);
          if (t) this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', await sha256b64(t));
          return json({ ok: true });
        }
        case 'GET /api/me': return json({ user: this.pub(await this.requireUser(req)) });
        case 'POST /api/me/profile': return json({ user: this.updateProfile(await this.requireUser(req), body) });
        case 'POST /api/shop/buy': return json({ user: this.buy(await this.requireUser(req), body) });
        case 'POST /api/shop/equip': return json({ user: this.equip(await this.requireUser(req), body) });
        case 'POST /api/topup': return json(this.topup(await this.requireUser(req), body, ip));
        case 'POST /api/vip/buy': return json({ user: this.buyVip(await this.requireUser(req), body) });
        case 'POST /api/quests/claim': return json({ user: this.claimQuest(await this.requireUser(req), body) });
        case 'POST /api/checkin': return json(this.checkin(await this.requireUser(req)));
        case 'GET /api/leaderboard': return json({ entries: this.leaderboard(url.searchParams.get('by') || 'rating') });
        case 'GET /api/friends': return json({ friends: await this.friends(await this.requireUser(req)) });
        case 'POST /api/friends/add': return json({ friends: await this.addFriend(await this.requireUser(req), body) });
        case 'POST /api/friends/remove': return json({ friends: await this.removeFriend(await this.requireUser(req), body) });
      }
      throw new HttpError(404, 'Không tìm thấy chức năng này.');
    } catch (e) {
      return errorResponse(e);
    }
  }

  private async register(body: Record<string, unknown>, ip: string): Promise<AuthResponse> {
    this.limit('register', ip, 8, 10 * 60_000);
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Tên đăng nhập dài 3–16 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch dưới.');
    if (username.startsWith('guest_')) throw new HttpError(400, 'Tên đăng nhập này không được phép.');
    if (password.length < 6) throw new HttpError(400, 'Mật khẩu phải có ít nhất 6 ký tự.');
    if (password.length > 128) throw new HttpError(400, 'Mật khẩu quá dài.');
    const displayName = validDisplayName(body.displayName ?? username);
    if (this.sql.exec('SELECT 1 FROM users WHERE username = ?', username).toArray().length) {
      throw new HttpError(409, 'Tên đăng nhập đã có người dùng.');
    }
    const salt = b64url(randomBytes(16));
    const hash = await hashPassword(password, salt);
    // re-check after the await (another request may have registered the same name meanwhile)
    if (this.sql.exec('SELECT 1 FROM users WHERE username = ?', username).toArray().length) {
      throw new HttpError(409, 'Tên đăng nhập đã có người dùng.');
    }
    const id = this.createUser(username, displayName, hash, salt, false);
    const token = await this.newSession(id);
    return { token, user: this.pubById(id) };
  }

  private async login(body: Record<string, unknown>, ip: string): Promise<AuthResponse> {
    this.limit('login', ip, 10, 60_000);
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password || password.length > 128) throw new HttpError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu.');
    this.limit('login-user', username, 20, 10 * 60_000);
    const u = this.sql.exec<UserRow>('SELECT * FROM users WHERE username = ?', username).toArray()[0];
    // always run the hash to keep timing similar for unknown users
    const hash = await hashPassword(password, u?.salt || 'no-such-user-salt');
    if (!u || !u.pass_hash || !timingSafeEqualStr(hash, u.pass_hash)) {
      throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu.');
    }
    const token = await this.newSession(u.id);
    return { token, user: this.pub(u) };
  }

  private async guest(ip: string): Promise<AuthResponse> {
    this.limit('guest', ip, 10, 10 * 60_000);
    let username = '';
    for (let i = 0; i < 10; i++) {
      const u = randomId('guest_', 10);
      if (!this.sql.exec('SELECT 1 FROM users WHERE username = ?', u).toArray().length) { username = u; break; }
    }
    if (!username) throw new HttpError(500, 'Không tạo được tài khoản khách, vui lòng thử lại.');
    const displayName = GUEST_PREFIX[randomInt(GUEST_PREFIX.length)] + ' ' + String(1000 + randomInt(9000));
    const id = this.createUser(username, displayName, '', '', true);
    const token = await this.newSession(id);
    return { token, user: this.pubById(id) };
  }

  private updateProfile(u: UserRow, body: Record<string, unknown>): PublicUser {
    const displayName = validDisplayName(body.displayName);
    this.sql.exec('UPDATE users SET display_name = ? WHERE id = ?', displayName, u.id);
    this.lbCache.clear();
    return this.pubById(u.id);
  }

  private buy(u: UserRow, body: Record<string, unknown>): PublicUser {
    const item = ALL_ITEMS.find(i => i.id === body.itemId);
    if (!item) throw new HttpError(404, 'Vật phẩm không tồn tại.');
    const owned = parseJson<string[]>(u.owned_json, [...FREE_ITEM_IDS]);
    if (owned.includes(item.id)) throw new HttpError(409, 'Bạn đã sở hữu vật phẩm này rồi.');
    if (item.vipOnly && this.vipActive(u) < item.vipOnly) {
      throw new HttpError(403, `Vật phẩm này cần ${VIP_TIERS.find(v => v.tier === item.vipOnly)?.name ?? 'VIP'} trở lên.`);
    }
    let coins = u.coins, gems = u.gems;
    if (item.currency === 'coins') {
      if (coins < item.price) throw new HttpError(402, 'Bạn không đủ xu để mua vật phẩm này.');
      coins -= item.price;
    } else if (item.currency === 'gems') {
      if (gems < item.price) throw new HttpError(402, 'Bạn không đủ kim cương để mua vật phẩm này.');
      gems -= item.price;
    }
    owned.push(item.id);
    this.sql.exec('UPDATE users SET coins = ?, gems = ?, owned_json = ? WHERE id = ?', coins, gems, JSON.stringify(owned), u.id);
    this.log(u.id, 'shop', item.id, item.price, item.currency);
    return this.pubById(u.id);
  }

  private equip(u: UserRow, body: Record<string, unknown>): PublicUser {
    const patch = body.look;
    if (!patch || typeof patch !== 'object') throw new HttpError(400, 'Dữ liệu trang phục không hợp lệ.');
    const look = parseJson<Look>(u.look_json, { ...DEFAULT_LOOK });
    const owned = parseJson<string[]>(u.owned_json, [...FREE_ITEM_IDS]);
    const vip = this.vipActive(u);
    const slots: [keyof Look, CatalogKind][] = [['char', 'char'], ['outfit', 'outfit'], ['hat', 'hat'], ['bombSkin', 'bombSkin'], ['trail', 'trail']];
    const p = patch as Record<string, unknown>;
    for (const [key, kind] of slots) {
      if (p[key] === undefined) continue;
      const item: CatalogItem | undefined = ALL_ITEMS.find(i => i.id === p[key] && i.kind === kind);
      if (!item) throw new HttpError(400, 'Vật phẩm không hợp lệ.');
      if (!owned.includes(item.id) && item.currency !== 'free') throw new HttpError(403, `Bạn chưa sở hữu "${item.name}".`);
      if (item.vipOnly && vip < item.vipOnly) throw new HttpError(403, `"${item.name}" cần VIP cấp ${item.vipOnly} đang hoạt động.`);
      (look as unknown as Record<string, unknown>)[key] = item.id;
    }
    if (p.color !== undefined) {
      if (typeof p.color !== 'number' || !Number.isInteger(p.color) || p.color < 0 || p.color > 7) throw new HttpError(400, 'Màu không hợp lệ.');
      look.color = p.color;
    }
    this.sql.exec('UPDATE users SET look_json = ? WHERE id = ?', JSON.stringify(look), u.id);
    return this.pubById(u.id);
  }

  private topup(u: UserRow, body: Record<string, unknown>, ip: string): { user: PublicUser; receiptId: string } {
    this.limit('topup', u.id, 20, 60 * 60_000);
    void ip;
    const pack = TOPUP_PACKS.find(p => p.id === body.packId);
    if (!pack) throw new HttpError(404, 'Gói nạp không tồn tại.');
    const first = u.topups === 0;
    // BETA: no real payment is taken. The first top-up ever credits (gems + bonus) x 2.
    const gems = (pack.gems + pack.bonus) * (first ? 2 : 1);
    this.sql.exec('UPDATE users SET gems = gems + ?, topups = topups + 1 WHERE id = ?', gems, u.id);
    const receiptId = this.log(u.id, 'topup', pack.id, gems, 'gems', `beta-no-payment; priceVnd=${pack.priceVnd}${first ? '; first-topup-double' : ''}`);
    return { user: this.pubById(u.id), receiptId };
  }

  private buyVip(u: UserRow, body: Record<string, unknown>): PublicUser {
    const tier = VIP_TIERS.find(v => v.id === body.tierId);
    if (!tier) throw new HttpError(404, 'Gói VIP không tồn tại.');
    if (u.gems < tier.priceGems) throw new HttpError(402, 'Bạn không đủ kim cương để mua gói VIP này.');
    const now = Date.now();
    const active = this.vipActive(u, now);
    if (active > tier.tier) throw new HttpError(409, 'Bạn đang có gói VIP cao hơn, hãy chờ hết hạn trước khi mua gói thấp hơn.');
    const dayMs = 86400000;
    const until = active === tier.tier ? u.vip_until + tier.days * dayMs : now + tier.days * dayMs;
    this.sql.exec('UPDATE users SET gems = gems - ?, vip_tier = ?, vip_until = ? WHERE id = ?', tier.priceGems, tier.tier, until, u.id);
    this.log(u.id, 'vip', tier.id, tier.priceGems, 'gems');
    return this.pubById(u.id);
  }

  private claimQuest(u: UserRow, body: Record<string, unknown>): PublicUser {
    const quests = this.quests(u);
    const q = quests.find(x => x.id === body.questId);
    const def = QUESTS.find(d => d.id === body.questId);
    if (!q || !def) throw new HttpError(404, 'Nhiệm vụ không có trong danh sách hôm nay.');
    if (q.claimed) throw new HttpError(409, 'Bạn đã nhận thưởng nhiệm vụ này rồi.');
    if (q.progress < q.goal) throw new HttpError(400, 'Nhiệm vụ chưa hoàn thành.');
    q.claimed = true;
    const lv = this.addXp(u.level, u.xp, def.xp);
    this.sql.exec('UPDATE users SET coins = coins + ?, gems = gems + ?, level = ?, xp = ?, quests_json = ? WHERE id = ?',
      def.coins, def.gems ?? 0, lv.level, lv.xp, JSON.stringify(quests), u.id);
    return this.pubById(u.id);
  }

  private checkin(u: UserRow): { user: PublicUser; reward: { coins: number; gems: number; streak: number; vipGems: number } } {
    const today = vnDay();
    if (u.last_checkin === today) throw new HttpError(409, 'Hôm nay bạn đã điểm danh rồi, quay lại vào ngày mai nhé!');
    const streak = u.last_checkin === vnPrevDay(today) ? u.checkin_streak + 1 : 1;
    const dayInWeek = ((streak - 1) % 7) + 1;        // 1..7
    const coins = 100 + (dayInWeek - 1) * 50;        // 100, 150, ... 400
    const weekGems = dayInWeek === 7 ? 20 : 0;
    const vip = VIP_TIERS.find(v => v.tier === this.vipActive(u));
    const vipGems = vip ? vip.dailyGems : 0;
    this.sql.exec('UPDATE users SET coins = coins + ?, gems = gems + ?, last_checkin = ?, checkin_streak = ? WHERE id = ?',
      coins, weekGems + vipGems, today, streak, u.id);
    return { user: this.pubById(u.id), reward: { coins, gems: weekGems + vipGems, streak, vipGems } };
  }

  private leaderboard(by: string): LeaderboardEntry[] {
    const order = by === 'wins' ? 'wins DESC, rating DESC' : by === 'level' ? 'level DESC, xp DESC' : 'rating DESC, wins DESC';
    const key = by === 'wins' || by === 'level' ? by : 'rating';
    const c = this.lbCache.get(key);
    if (c && Date.now() - c.at < 30_000) return c.entries;
    const rows = this.sql.exec<UserRow>(`SELECT * FROM users WHERE is_guest = 0 ORDER BY ${order} LIMIT 50`).toArray();
    const now = Date.now();
    const entries = rows.map((u, i) => ({
      rank: i + 1, id: u.id, displayName: u.display_name, level: u.level, rating: u.rating, wins: u.wins,
      vipTier: this.vipActive(u, now), look: parseJson<Look>(u.look_json, { ...DEFAULT_LOOK }),
    }));
    this.lbCache.set(key, { at: Date.now(), entries });
    return entries;
  }

  private async onlineIds(): Promise<Set<string>> {
    try { return new Set(await lobbyStub(this.env).onlineIds()); } catch (e) { console.error('presence', e); return new Set(); }
  }

  private async friends(u: UserRow): Promise<FriendEntry[]> {
    const rows = this.sql.exec<UserRow>(
      'SELECT u.* FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ? ORDER BY f.created_at', u.id,
    ).toArray();
    const online = rows.length ? await this.onlineIds() : new Set<string>();
    const now = Date.now();
    return rows.map(r => ({
      id: r.id, displayName: r.display_name, username: r.username, level: r.level, online: online.has(r.id),
      vipTier: this.vipActive(r, now), look: parseJson<Look>(r.look_json, { ...DEFAULT_LOOK }),
    })).sort((a, b) => Number(b.online) - Number(a.online));
  }

  private async addFriend(u: UserRow, body: Record<string, unknown>): Promise<FriendEntry[]> {
    const name = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (!name) throw new HttpError(400, 'Vui lòng nhập tên đăng nhập của bạn bè.');
    const f = this.sql.exec<{ id: string }>('SELECT id FROM users WHERE username = ?', name).toArray()[0];
    if (!f) throw new HttpError(404, 'Không tìm thấy người chơi có tên đăng nhập này.');
    if (f.id === u.id) throw new HttpError(400, 'Bạn không thể tự kết bạn với chính mình.');
    const count = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friends WHERE user_id = ?', u.id).one().n;
    if (count >= MAX_FRIENDS) throw new HttpError(400, `Danh sách bạn bè tối đa ${MAX_FRIENDS} người.`);
    if (this.sql.exec('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?', u.id, f.id).toArray().length) {
      throw new HttpError(409, 'Người này đã ở trong danh sách bạn bè.');
    }
    const now = Date.now();
    this.sql.exec('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)', u.id, f.id, now);
    this.sql.exec('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)', f.id, u.id, now);
    return this.friends(u);
  }

  private async removeFriend(u: UserRow, body: Record<string, unknown>): Promise<FriendEntry[]> {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) throw new HttpError(400, 'Thiếu thông tin bạn bè.');
    this.sql.exec('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', u.id, id, id, u.id);
    return this.friends(u);
  }
}
