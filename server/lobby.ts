// Lobby Durable Object (singleton "main"): room registry, online presence and global chat.
// Uses the WebSocket hibernation API so it costs nothing while nobody talks.
import { DurableObject } from 'cloudflare:workers';
import type { GameMode } from '../shared/types';
import type { RoomSummary, ServerLobbyMsg } from '../shared/protocol';
import { MAPS } from '../shared/catalog';
import { MAX_PLAYERS } from '../shared/constants';
import { decodeUser, roomStub, type Env, type SeatUser } from './env';
import { HttpError, RateLimiter, cleanText, filterProfanity, randomInt } from './util';

const STALE_MS = 5 * 60_000;      // rooms that did not report for this long are dropped
const CHAT_KEEP = 50;
const CHAT_MAX = 200;
const MAX_ROOMS = 400;

interface LobbyAtt { uid: string; name: string; vipTier: number; chatAt: number }
interface ChatMsg { from: string; name: string; text: string; ts: number; vipTier: number; system?: boolean }

export interface CreateRoomOpts { name?: unknown; mode?: unknown; mapId?: unknown; password?: unknown }
/** RPC result: errors are returned (not thrown) so their status and Vietnamese message survive the RPC boundary. */
export type RoomResult = { roomId: string } | { error: string; status: number };

async function wrap(fn: () => Promise<string>): Promise<RoomResult> {
  try { return { roomId: await fn() }; } catch (e) {
    if (e instanceof HttpError) return { error: e.message, status: e.status };
    console.error('room create failed', e);
    return { error: 'Không tạo được phòng, vui lòng thử lại.', status: 500 };
  }
}

export interface RoomInit { id: string; name: string; mode: GameMode; mapId: string; password: string }

export class Lobby extends DurableObject<Env> {
  private sql: SqlStorage;
  private roomsTimer: ReturnType<typeof setTimeout> | null = null;
  private onlineTimer: ReturnType<typeof setTimeout> | null = null;
  private limiter = new RateLimiter();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, summary TEXT NOT NULL, members TEXT NOT NULL DEFAULT '[]', updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, msg TEXT NOT NULL);
    `);
    // keepalive pings are answered by the runtime without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ---------------------------------------------------------------- WebSocket

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    const user: SeatUser | null = decodeUser(req);
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, user ? ['u:' + user.id] : ['anon']);
    const att: LobbyAtt = { uid: user?.id ?? '', name: user?.displayName ?? '', vipTier: user?.vipTier ?? 0, chatAt: 0 };
    server.serializeAttachment(att);
    this.send(server, { type: 'rooms', rooms: this.roomList() });
    this.send(server, { type: 'online', count: this.onlineCount() });
    const history = this.sql.exec<{ msg: string }>('SELECT msg FROM chat ORDER BY id DESC LIMIT ?', CHAT_KEEP).toArray().reverse();
    for (const h of history) server.send(h.msg);
    this.scheduleOnline();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 2000) return;
    if (message === 'ping') { ws.send('pong'); return; }
    let msg: { type?: string; text?: unknown; t?: unknown };
    try { msg = JSON.parse(message); } catch { return; }
    if (msg.type === 'ping') { this.send(ws, { type: 'pong', t: typeof msg.t === 'number' ? msg.t : 0 }); return; }
    if (msg.type !== 'chat') return;
    const att = ws.deserializeAttachment() as LobbyAtt | null;
    if (!att?.uid) {
      this.send(ws, { type: 'chat', from: '', name: 'Hệ thống', text: 'Hãy đăng nhập để trò chuyện.', ts: Date.now(), vipTier: 0, system: true });
      return;
    }
    const now = Date.now();
    if (now - att.chatAt < 1000) {
      this.send(ws, { type: 'chat', from: '', name: 'Hệ thống', text: 'Bạn chat nhanh quá, chờ một chút nhé.', ts: now, vipTier: 0, system: true });
      return;
    }
    const text = filterProfanity(cleanText(msg.text, CHAT_MAX));
    if (!text) return;
    att.chatAt = now;
    ws.serializeAttachment(att);
    const out: ChatMsg & { type: 'chat' } = { type: 'chat', from: att.uid, name: att.name, text, ts: now, vipTier: att.vipTier };
    const raw = JSON.stringify(out);
    this.sql.exec('INSERT INTO chat (msg) VALUES (?)', raw);
    this.sql.exec('DELETE FROM chat WHERE id <= (SELECT MAX(id) FROM chat) - ?', CHAT_KEEP);
    for (const s of this.ctx.getWebSockets()) { try { s.send(raw); } catch { /* closed */ } }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* already closed */ }
    this.scheduleOnline();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try { ws.close(1011, 'error'); } catch { /* ignore */ }
    this.scheduleOnline();
  }

  private send(ws: WebSocket, msg: ServerLobbyMsg) {
    try { ws.send(JSON.stringify(msg)); } catch { /* closed */ }
  }

  private broadcast(msg: ServerLobbyMsg) {
    const raw = JSON.stringify(msg);
    for (const s of this.ctx.getWebSockets()) { try { s.send(raw); } catch { /* closed */ } }
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter(s => s.readyState === 1 /* OPEN */);
  }

  private scheduleOnline() {
    if (this.onlineTimer) return;
    this.onlineTimer = setTimeout(() => {
      this.onlineTimer = null;
      this.broadcast({ type: 'online', count: this.onlineCount() });
    }, 400);
  }

  private scheduleRooms() {
    if (this.roomsTimer) return;
    this.roomsTimer = setTimeout(() => {
      this.roomsTimer = null;
      if (this.openSockets().length) this.broadcast({ type: 'rooms', rooms: this.roomList() });
      this.scheduleOnline();
    }, 400);
  }

  // ---------------------------------------------------------------- presence

  private onlineSet(): Set<string> {
    const ids = new Set<string>();
    let anon = 0;
    for (const s of this.openSockets()) {
      const a = s.deserializeAttachment() as LobbyAtt | null;
      if (a?.uid) ids.add(a.uid); else anon++;
    }
    for (const r of this.sql.exec<{ members: string }>('SELECT members FROM rooms WHERE updated > ?', Date.now() - STALE_MS).toArray()) {
      try { for (const id of JSON.parse(r.members) as string[]) ids.add(id); } catch { /* ignore */ }
    }
    if (anon) ids.add('#anon:' + anon);
    return ids;
  }

  private onlineCount(): number {
    let n = 0;
    for (const id of this.onlineSet()) n += id.startsWith('#anon:') ? Number(id.slice(6)) : 1;
    return n;
  }

  /** RPC: user ids currently connected to the lobby or sitting in a room. */
  async onlineIds(): Promise<string[]> {
    return [...this.onlineSet()].filter(id => !id.startsWith('#anon:'));
  }

  // ---------------------------------------------------------------- rooms

  private roomList(): RoomSummary[] {
    const now = Date.now();
    this.sql.exec('DELETE FROM rooms WHERE updated < ?', now - STALE_MS);
    const rows = this.sql.exec<{ summary: string }>('SELECT summary FROM rooms').toArray();
    const rooms: RoomSummary[] = [];
    for (const r of rows) { try { rooms.push(JSON.parse(r.summary)); } catch { /* ignore */ } }
    return rooms.sort((a, b) =>
      (a.status === b.status ? 0 : a.status === 'waiting' ? -1 : 1) || (b.players - a.players) || a.id.localeCompare(b.id));
  }

  /** RPC from GameRoom: summary changed (null = room closed). */
  async reportRoom(id: string, summary: RoomSummary | null, members: string[]): Promise<void> {
    if (!summary) this.sql.exec('DELETE FROM rooms WHERE id = ?', id);
    else this.sql.exec(
      'INSERT INTO rooms (id, summary, members, updated) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET summary = excluded.summary, members = excluded.members, updated = excluded.updated',
      id, JSON.stringify(summary), JSON.stringify(members), Date.now());
    this.scheduleRooms();
  }

  /** RPC: list rooms for GET /api/rooms. */
  async listRooms(): Promise<RoomSummary[]> {
    return this.roomList();
  }

  /** RPC: create a room for POST /api/rooms. */
  async createRoom(user: SeatUser, opts: CreateRoomOpts): Promise<RoomResult> {
    return wrap(() => this.create(user, opts));
  }

  /** RPC: find a waiting public room with a free seat, or create one. */
  async quickRoom(user: SeatUser): Promise<RoomResult> {
    return wrap(async () => {
      const candidates = this.roomList().filter(r => r.status === 'waiting' && !r.locked && r.players > 0 && r.players < r.max);
      if (candidates.length) return candidates[0].id;
      return this.create(user, { mode: 'ffa', mapId: MAPS[randomInt(MAPS.length)].id });
    });
  }

  private async create(user: SeatUser, opts: CreateRoomOpts): Promise<string> {
    const mode: GameMode = opts.mode === 'team' ? 'team' : opts.mode === 'ffa' || opts.mode === undefined ? 'ffa' : (() => {
      throw new HttpError(400, 'Chế độ chơi không hợp lệ.');
    })();
    const mapId = opts.mapId === undefined ? MAPS[0].id : String(opts.mapId);
    if (!MAPS.some(m => m.id === mapId)) throw new HttpError(400, 'Bản đồ không tồn tại.');
    const name = cleanText(opts.name, 24) || `Phòng của ${user.displayName}`.slice(0, 24);
    const password = typeof opts.password === 'string' ? opts.password.trim() : '';
    if (password.length > 16) throw new HttpError(400, 'Mật khẩu phòng tối đa 16 ký tự.');
    const filteredName = filterProfanity(name);
    if (!this.limiter.hit('create:' + user.id, 8, 60_000)) throw new HttpError(429, 'Bạn tạo phòng quá nhanh, vui lòng chờ một chút.');

    if (this.roomList().length >= MAX_ROOMS) throw new HttpError(503, 'Máy chủ đang quá tải phòng, vui lòng thử lại sau.');
    let id = '';
    for (let i = 0; i < 60 && !id; i++) {
      const cand = String(1000 + randomInt(9000));
      if (!this.sql.exec('SELECT 1 FROM rooms WHERE id = ?', cand).toArray().length) id = cand;
    }
    if (!id) throw new HttpError(503, 'Máy chủ đang quá tải phòng, vui lòng thử lại sau.');
    const summary: RoomSummary = {
      id, name: filteredName, mode, mapId, players: 0, max: MAX_PLAYERS, status: 'waiting', locked: !!password, hostName: user.displayName,
    };
    // reserve the id before the async call so concurrent creates cannot collide
    this.sql.exec('INSERT INTO rooms (id, summary, members, updated) VALUES (?, ?, ?, ?)', id, JSON.stringify(summary), '[]', Date.now());
    try {
      await roomStub(this.env, id).init({ id, name: filteredName, mode, mapId, password });
    } catch (e) {
      this.sql.exec('DELETE FROM rooms WHERE id = ?', id);
      throw e;
    }
    this.scheduleRooms();
    return id;
  }
}
