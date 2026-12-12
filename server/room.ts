// GameRoom Durable Object: one per room number. Seats, chat, settings, and the authoritative
// match simulation at 30 Hz while a match is playing.
//
// Free-plan notes: sockets are accepted with the hibernation API, so a room where people only
// sit and chat can be evicted from memory between messages (seat data lives in each socket's
// attachment, room settings and bots in storage). While a match runs, the setInterval keeps the
// object in memory; it is cleared as soon as the match ends.
import { DurableObject } from 'cloudflare:workers';
import type { GameEvent, GameMode, GameView, Input, Look, MatchConfig, MatchResult } from '../shared/types';
import type { ClientRoomMsg, Rewards, RoomSeat, RoomState, RoomSummary, ServerRoomMsg } from '../shared/protocol';
import { BOMB_SKINS, CHARACTERS, HATS, MAPS, OUTFITS, TRAILS } from '../shared/catalog';
import { COUNTDOWN, END_DELAY, MATCH_TIME, MAX_PLAYERS, SNAPSHOT_EVERY, TICK_RATE } from '../shared/constants';
import { Sim, distinctColors } from '../shared/sim';
import { dbStub, decodeUser, lobbyStub, type Env, type SeatUser } from './env';
import type { RoomInit } from './lobby';
import type { MatchLine } from './database';
import { cleanText, filterProfanity, randomId, randomInt } from './util';

const TICK_MS = 1000 / TICK_RATE;
const MAX_TICKS = COUNTDOWN + MATCH_TIME + END_DELAY + 60 * TICK_RATE; // hard safety cap
const HEARTBEAT_MS = 2 * 60_000;
const EMPTY_GRACE_MS = 60_000;
const MAX_TEAMS = 4;

interface BotSeat { id: string; name: string; look: Look; team: number; joinedAt: number }
interface Meta extends RoomInit { createdAt: number; bots: BotSeat[] }
interface HumanAtt {
  uid: string; name: string; look: Look; level: number; vipTier: number; guest: boolean;
  team: number; ready: boolean; joinedAt: number;
}
interface Seat extends RoomSeat { joinedAt: number; ws?: WebSocket }

interface MatchPlayer { id: string; human: boolean; left: boolean; crates: number; items: number; joinedAt: number }

const BOT_NAMES = [
  'Bé Bông', 'Su Su', 'Kẹo Dừa', 'Bánh Bò', 'Cà Rốt', 'Bí Ngô', 'Nấm Lùn', 'Hạt Tiêu', 'Mochi', 'Bắp Rang',
  'Chè Khúc Bạch', 'Xoài Non', 'Đậu Đỏ', 'Mít Ướt', 'Rau Má', 'Bọt Biển',
];
const pick = <T,>(a: T[]): T => a[randomInt(a.length)];

/** JSON with floats rounded to 3 decimals (positions are in tiles; keeps snaps small). */
function compact(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 1000) / 1000 : x));
}

export class GameRoom extends DurableObject<Env> {
  private meta: Meta | null = null;
  private status: 'waiting' | 'playing' = 'waiting';
  private sim: Sim | null = null;
  private config: MatchConfig | null = null;
  private loop: ReturnType<typeof setInterval> | null = null;
  private loopStart = 0;
  private ticksRun = 0;
  private ending = false;
  private players = new Map<string, MatchPlayer>();
  private pending = new Map<string, { dir: Input['dir']; bomb: boolean; item: boolean; seq?: number }>();
  private events: GameEvent[] = [];
  private lastBombs: { x: number; y: number; owner: string }[] = [];
  private placed = new Map<string, string>();      // "x,y" -> owner, from 'bomb' events
  private gridKey = '';
  private gridRev = 0;
  private sentRev = new Map<WebSocket, number>();
  private inputRate = new Map<WebSocket, { n: number; reset: number }>();
  private chatAt = new Map<string, number>();
  private reportTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get<Meta>('meta')) ?? null;
    });
  }

  // ---------------------------------------------------------------- RPC

  /** Called by the Lobby when it hands out this room number. */
  async init(init: RoomInit): Promise<void> {
    // a stale socket set from a previous life of this number is dropped
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(4002, 'Phòng đã đóng.'); } catch { /* ignore */ } }
    this.stopLoop();
    this.status = 'waiting';
    this.meta = { ...init, createdAt: Date.now(), bots: [] };
    await this.ctx.storage.put('meta', this.meta);
    await this.ctx.storage.setAlarm(Date.now() + EMPTY_GRACE_MS);
  }

  async alarm(): Promise<void> {
    if (!this.meta) return;
    if (!this.humanSockets().length) {
      if (!this.loop) await this.closeRoom();
      return;
    }
    this.reportNow();
    await this.ctx.storage.setAlarm(Date.now() + HEARTBEAT_MS);
  }

  // ---------------------------------------------------------------- seats

  private humanSockets(exclude?: WebSocket): WebSocket[] {
    return this.ctx.getWebSockets().filter(ws => ws !== exclude && ws.readyState === 1 && (ws.deserializeAttachment() as HumanAtt | null)?.uid);
  }

  private att(ws: WebSocket): HumanAtt | null {
    return (ws.deserializeAttachment() as HumanAtt | null) ?? null;
  }

  private socketOf(uid: string, exclude?: WebSocket): WebSocket | undefined {
    return this.humanSockets(exclude).find(ws => this.att(ws)?.uid === uid);
  }

  /** All seats in join order; in ffa each seat's team is its index. */
  private seats(exclude?: WebSocket): Seat[] {
    const m = this.meta!;
    const seats: Seat[] = [];
    for (const ws of this.humanSockets(exclude)) {
      const a = this.att(ws)!;
      seats.push({ id: a.uid, name: a.name, team: a.team, ready: a.ready, bot: false, look: a.look, level: a.level, vipTier: a.vipTier, host: false, joinedAt: a.joinedAt, ws });
    }
    // players who left mid-match keep their seat (as a bot) until the match ends
    if (this.status === 'playing' && this.config) {
      for (const p of this.config.players) {
        const mp = this.players.get(p.id);
        if (mp?.human && mp.left && !seats.some(s => s.id === p.id)) {
          seats.push({ id: p.id, name: p.name, team: p.team, ready: true, bot: true, look: p.look, level: 1, vipTier: 0, host: false, joinedAt: mp.joinedAt });
        }
      }
    }
    for (const b of m.bots) {
      seats.push({ id: b.id, name: b.name, team: b.team, ready: true, bot: true, look: b.look, level: 1, vipTier: 0, host: false, joinedAt: b.joinedAt });
    }
    seats.sort((a, b) => a.joinedAt - b.joinedAt);
    if (m.mode === 'ffa') seats.forEach((s, i) => { s.team = i; });
    if (this.status === 'playing' && this.config) {
      // during a match the teams are the ones the match started with
      for (const s of seats) { const p = this.config.players.find(x => x.id === s.id); if (p) s.team = p.team; }
    }
    const host = seats.find(s => s.ws);
    if (host) host.host = true;
    return seats;
  }

  private hostId(exclude?: WebSocket): string {
    return this.seats(exclude).find(s => s.host)?.id ?? '';
  }

  private roomState(exclude?: WebSocket): RoomState {
    const m = this.meta!;
    const seats = this.seats(exclude);
    return {
      id: m.id, name: m.name, mode: m.mode, mapId: m.mapId, status: this.status,
      seats: seats.map(({ joinedAt: _j, ws: _w, ...s }) => s),
      hostId: seats.find(s => s.host)?.id ?? '', locked: !!m.password,
    };
  }

  private summary(exclude?: WebSocket): RoomSummary {
    const m = this.meta!;
    const seats = this.seats(exclude);
    return {
      id: m.id, name: m.name, mode: m.mode, mapId: m.mapId, players: seats.length, max: MAX_PLAYERS,
      status: this.status, locked: !!m.password, hostName: seats.find(s => s.host)?.name ?? '',
    };
  }

  private teamCounts(exclude?: WebSocket): number[] {
    const counts = new Array(MAX_TEAMS).fill(0);
    for (const s of this.seats(exclude)) if (s.team >= 0 && s.team < MAX_TEAMS) counts[s.team]++;
    return counts;
  }

  private smallestTeam(): number {
    const c = this.teamCounts();
    // prefer the first two teams so a 2-team game forms naturally
    let best = c[0] <= c[1] ? 0 : 1;
    for (let t = 2; t < MAX_TEAMS; t++) if (c[t] < c[best] && c[best] - c[t] >= 2) best = t;
    return best;
  }

  // ---------------------------------------------------------------- messaging

  private send(ws: WebSocket, msg: ServerRoomMsg) {
    try { ws.send(JSON.stringify(msg)); } catch { /* closed */ }
  }

  private broadcast(msg: ServerRoomMsg, exclude?: WebSocket) {
    const raw = JSON.stringify(msg);
    for (const ws of this.humanSockets(exclude)) { try { ws.send(raw); } catch { /* closed */ } }
  }

  private broadcastRoom(exclude?: WebSocket) {
    if (!this.meta) return;
    this.broadcast({ type: 'room', room: this.roomState(exclude) }, exclude);
    this.scheduleReport();
  }

  private system(text: string, exclude?: WebSocket) {
    this.broadcast({ type: 'chat', from: '', name: 'Hệ thống', text, ts: Date.now(), system: true }, exclude);
  }

  private reject(server: WebSocket, client: WebSocket, message: string): Response {
    server.accept();
    this.send(server, { type: 'error', message });
    server.close(4000, 'rejected');
    return new Response(null, { status: 101, webSocket: client });
  }

  private scheduleReport() {
    if (this.reportTimer) return;
    this.reportTimer = setTimeout(() => { this.reportTimer = null; this.reportNow(); }, 250);
  }

  private reportNow(exclude?: WebSocket) {
    if (!this.meta) return;
    const members = this.humanSockets(exclude).map(ws => this.att(ws)!.uid);
    const p = lobbyStub(this.env).reportRoom(this.meta.id, this.summary(exclude), members).catch(e => console.error('report', e));
    this.ctx.waitUntil(p);
  }

  private async closeRoom() {
    const id = this.meta?.id;
    this.stopLoop();
    this.meta = null;
    this.status = 'waiting';
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    if (id) await lobbyStub(this.env).reportRoom(id, null, []).catch(e => console.error('report', e));
  }

  private async saveMeta() {
    if (this.meta) await this.ctx.storage.put('meta', this.meta);
  }

  // ---------------------------------------------------------------- join / leave

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    const user: SeatUser | null = decodeUser(req);
    if (!user) return this.reject(server, client, 'Bạn cần đăng nhập để vào phòng.');
    const m = this.meta;
    if (!m) return this.reject(server, client, 'Phòng không tồn tại hoặc đã đóng.');
    const password = new URL(req.url).searchParams.get('password') ?? '';
    const existing = this.socketOf(user.id);
    const inMatch = this.status === 'playing' && this.players.get(user.id)?.human === true;
    if (m.password && password !== m.password && !existing && !inMatch) return this.reject(server, client, 'Sai mật khẩu phòng.');

    let att: HumanAtt;
    if (existing) {
      // same account connects again (new tab / reconnect): the old socket gives up its seat
      att = { ...this.att(existing)!, name: user.displayName, look: user.look, level: user.level, vipTier: user.vipTier };
      try { existing.serializeAttachment(null); existing.close(4001, 'Tài khoản của bạn vừa vào phòng từ nơi khác.'); } catch { /* ignore */ }
    } else if (inMatch) {
      const p = this.config!.players.find(x => x.id === user!.id)!;
      att = {
        uid: user.id, name: user.displayName, look: user.look, level: user.level, vipTier: user.vipTier, guest: user.guest,
        team: p.team, ready: false, joinedAt: this.players.get(user.id)!.joinedAt, // keep the original seat
      };
    } else {
      if (this.seats().length >= MAX_PLAYERS) return this.reject(server, client, 'Phòng đã đầy.');
      att = {
        uid: user.id, name: user.displayName, look: user.look, level: user.level, vipTier: user.vipTier, guest: user.guest,
        team: m.mode === 'team' ? this.smallestTeam() : 0, ready: false, joinedAt: Date.now(),
      };
    }
    this.ctx.acceptWebSocket(server, ['u:' + user.id]);
    server.serializeAttachment(att);
    this.send(server, { type: 'welcome', you: user.id, room: this.roomState() });

    if (inMatch && this.sim && this.config) {
      const mp = this.players.get(user.id)!;
      mp.left = false;
      try { this.sim.setBot(user.id, false); } catch (e) { console.error('setBot', e); }
      this.send(server, { type: 'start', config: this.config });
      this.sentRev.delete(server);
    }
    if (!existing) {
      this.system(inMatch ? `${user.displayName} đã quay lại trận.` : `${user.displayName} đã vào phòng.`, server);
    }
    this.broadcastRoom();
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + HEARTBEAT_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* ignore */ }
    await this.onLeave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try { ws.close(1011, 'error'); } catch { /* ignore */ }
    await this.onLeave(ws);
  }

  private async onLeave(ws: WebSocket) {
    this.sentRev.delete(ws);
    this.inputRate.delete(ws);
    const a = this.att(ws);
    if (!a?.uid || !this.meta) return;
    try { ws.serializeAttachment(null); } catch { /* ignore */ }
    if (this.socketOf(a.uid, ws)) return; // replaced by a newer socket of the same account

    const mp = this.players.get(a.uid);
    if (this.status === 'playing' && mp?.human && this.sim) {
      mp.left = true;
      this.pending.delete(a.uid);
      try { this.sim.setBot(a.uid, true); } catch (e) { console.error('setBot', e); }
    }
    const remaining = this.humanSockets(ws);
    if (!remaining.length) {
      await this.closeRoom();
      return;
    }
    this.system(mp?.human && this.status === 'playing' ? `${a.name} đã rời trận, máy sẽ điều khiển thay.` : `${a.name} đã rời phòng.`, ws);
    this.broadcastRoom(ws);
  }

  // ---------------------------------------------------------------- messages

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 1000) return;
    if (message === 'ping') { ws.send('pong'); return; }
    const a = this.att(ws);
    if (!a?.uid || !this.meta) return;
    let msg: ClientRoomMsg;
    try { msg = JSON.parse(message); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'ping': this.send(ws, { type: 'pong', t: typeof msg.t === 'number' ? msg.t : 0 }); return;
      case 'input': this.onInput(ws, a, msg.input); return;
      case 'chat': this.onChat(ws, a, msg.text); return;
      case 'leave': try { ws.close(1000, 'leave'); } catch { /* ignore */ } await this.onLeave(ws); return;
      case 'ready': return this.onReady(ws, a, !!msg.ready);
      case 'team': return this.onTeam(ws, a, msg.team);
      case 'settings': return this.onSettings(ws, a, msg);
      case 'addBot': return this.onAddBot(ws, a);
      case 'removeBot': return this.onRemoveBot(ws, a);
      case 'start': return this.onStart(ws, a);
    }
  }

  private err(ws: WebSocket, message: string) { this.send(ws, { type: 'error', message }); }

  private requireHost(ws: WebSocket, a: HumanAtt): boolean {
    if (this.hostId() !== a.uid) { this.err(ws, 'Chỉ chủ phòng mới được làm việc này.'); return false; }
    return true;
  }

  private requireWaiting(ws: WebSocket): boolean {
    if (this.status !== 'waiting') { this.err(ws, 'Trận đấu đang diễn ra.'); return false; }
    return true;
  }

  private onChat(ws: WebSocket, a: HumanAtt, raw: unknown) {
    const now = Date.now();
    if (now - (this.chatAt.get(a.uid) ?? 0) < 1000) { this.err(ws, 'Bạn chat nhanh quá, chờ một chút nhé.'); return; }
    const text = filterProfanity(cleanText(raw, 200));
    if (!text) return;
    this.chatAt.set(a.uid, now);
    this.broadcast({ type: 'chat', from: a.uid, name: a.name, text, ts: now });
  }

  private onReady(ws: WebSocket, a: HumanAtt, ready: boolean) {
    if (!this.requireWaiting(ws)) return;
    a.ready = ready;
    ws.serializeAttachment(a);
    this.broadcastRoom();
  }

  private onTeam(ws: WebSocket, a: HumanAtt, team: unknown) {
    if (!this.requireWaiting(ws)) return;
    if (this.meta!.mode !== 'team') { this.err(ws, 'Chỉ chọn đội được trong chế độ đồng đội.'); return; }
    if (typeof team !== 'number' || !Number.isInteger(team) || team < 0 || team >= MAX_TEAMS) { this.err(ws, 'Đội không hợp lệ.'); return; }
    a.team = team;
    ws.serializeAttachment(a);
    this.broadcastRoom();
  }

  private async onSettings(ws: WebSocket, a: HumanAtt, msg: Extract<ClientRoomMsg, { type: 'settings' }>) {
    if (!this.requireHost(ws, a) || !this.requireWaiting(ws)) return;
    const m = this.meta!;
    if (msg.mapId !== undefined) {
      if (!MAPS.some(x => x.id === msg.mapId)) { this.err(ws, 'Bản đồ không tồn tại.'); return; }
      m.mapId = msg.mapId;
    }
    if (msg.name !== undefined) {
      const name = filterProfanity(cleanText(msg.name, 24));
      if (!name) { this.err(ws, 'Tên phòng không được để trống.'); return; }
      m.name = name;
    }
    if (msg.mode !== undefined && msg.mode !== m.mode) {
      if (msg.mode !== 'ffa' && msg.mode !== 'team') { this.err(ws, 'Chế độ chơi không hợp lệ.'); return; }
      m.mode = msg.mode as GameMode;
      if (m.mode === 'team') {
        // alternate seats between the first two teams
        this.seats().forEach((s, i) => {
          const team = i % 2;
          if (s.ws) { const sa = this.att(s.ws)!; sa.team = team; s.ws.serializeAttachment(sa); }
          else { const b = m.bots.find(x => x.id === s.id); if (b) b.team = team; }
        });
      }
    }
    // any change of rules un-readies everyone except the host
    for (const s of this.humanSockets()) {
      const sa = this.att(s)!;
      if (sa.ready && sa.uid !== a.uid) { sa.ready = false; s.serializeAttachment(sa); }
    }
    await this.saveMeta();
    this.broadcastRoom();
  }

  private async onAddBot(ws: WebSocket, a: HumanAtt) {
    if (!this.requireHost(ws, a) || !this.requireWaiting(ws)) return;
    const m = this.meta!;
    if (this.seats().length >= MAX_PLAYERS) { this.err(ws, 'Phòng đã đầy.'); return; }
    const used = new Set(this.seats().map(s => s.name));
    const free = BOT_NAMES.filter(n => !used.has(n));
    const name = free.length ? pick(free) : 'Máy ' + (m.bots.length + 1);
    // a character nobody in the room uses yet (least used otherwise), and a body tint that is
    // free for that character, preferring a colour nobody wears
    const seats = this.seats();
    const chars = CHARACTERS.filter(c => !c.vipOnly).map(c => c.id);
    const charUse = (id: string) => seats.filter(s => s.look.char === id).length;
    const minUse = Math.min(...chars.map(charUse));
    const char = pick(chars.filter(id => charUse(id) === minUse));
    const colorUse = (c: number) => seats.filter(s => (s.look.color & 7) === c).length * 2
      + (seats.some(s => s.look.char === char && (s.look.color & 7) === c) ? 100 : 0);
    const colors = [0, 1, 2, 3, 4, 5, 6, 7];
    const minColor = Math.min(...colors.map(colorUse));
    const look: Look = {
      char,
      outfit: pick(OUTFITS.filter(c => !c.vipOnly)).id,
      hat: pick(HATS.filter(c => !c.vipOnly)).id,
      bombSkin: pick(BOMB_SKINS.filter(c => !c.vipOnly)).id,
      trail: pick(TRAILS.filter(c => !c.vipOnly)).id,
      color: pick(colors.filter(c => colorUse(c) === minColor)),
    };
    m.bots.push({ id: randomId('bot_', 8), name, look, team: m.mode === 'team' ? this.smallestTeam() : 0, joinedAt: Date.now() });
    await this.saveMeta();
    this.broadcastRoom();
  }

  private async onRemoveBot(ws: WebSocket, a: HumanAtt) {
    if (!this.requireHost(ws, a) || !this.requireWaiting(ws)) return;
    const m = this.meta!;
    if (!m.bots.length) { this.err(ws, 'Phòng không có máy nào.'); return; }
    m.bots.pop();
    await this.saveMeta();
    this.broadcastRoom();
  }

  private onInput(ws: WebSocket, a: HumanAtt, input: unknown) {
    if (this.status !== 'playing' || !this.sim) return;
    const mp = this.players.get(a.uid);
    if (!mp || mp.left) return;
    const now = Date.now();
    const r = this.inputRate.get(ws);
    if (!r || r.reset < now) this.inputRate.set(ws, { n: 1, reset: now + 1000 });
    else if (++r.n > 40) return; // flood: drop
    if (!input || typeof input !== 'object') return;
    const i = input as Record<string, unknown>;
    const dir = i.dir;
    if (dir !== -1 && dir !== 0 && dir !== 1 && dir !== 2 && dir !== 3) return;
    const prev = this.pending.get(a.uid);
    this.pending.set(a.uid, {
      dir: dir as Input['dir'],
      bomb: i.bomb === true || (prev?.bomb ?? false),   // edges are latched until the next tick
      item: i.item === true || (prev?.item ?? false),
      seq: typeof i.seq === 'number' ? i.seq : undefined,
    });
  }

  // ---------------------------------------------------------------- match

  private onStart(ws: WebSocket, a: HumanAtt) {
    if (!this.requireHost(ws, a) || !this.requireWaiting(ws)) return;
    const m = this.meta!;
    const seats = this.seats();
    if (seats.some(s => !s.bot && !s.host && !s.ready)) { this.err(ws, 'Còn người chơi chưa sẵn sàng.'); return; }
    if (seats.length < 2) { this.err(ws, 'Cần ít nhất 2 người chơi (có thể thêm máy).'); return; }
    if (m.mode === 'team' && new Set(seats.map(s => s.team)).size < 2) { this.err(ws, 'Chế độ đồng đội cần ít nhất 2 đội.'); return; }
    const config: MatchConfig = {
      mode: m.mode,
      mapId: m.mapId,
      seed: (randomInt(0x7fffffff) + 1) >>> 0,
      // everyone keeps their own look; only clashing body tints (same character + colour) move
      players: distinctColors(seats.map(s => ({ id: s.id, name: s.name, team: s.team, look: { ...s.look }, bot: s.bot }))),
    };
    let sim: Sim;
    try {
      sim = new Sim(config);
    } catch (e) {
      console.error('sim init', e);
      this.err(ws, 'Không thể bắt đầu trận đấu: ' + (e instanceof Error ? e.message : String(e)));
      return;
    }
    this.sim = sim;
    this.config = config;
    this.status = 'playing';
    this.ending = false;
    this.players = new Map(seats.map(s => [s.id, { id: s.id, human: !s.bot, left: false, crates: 0, items: 0, joinedAt: s.joinedAt }]));
    this.pending.clear();
    this.events = [];
    this.lastBombs = [];
    this.placed.clear();
    this.gridKey = '';
    this.sentRev.clear();
    this.broadcast({ type: 'start', config });
    this.broadcastRoom();
    this.loopStart = Date.now();
    this.ticksRun = 0;
    this.loop = setInterval(() => this.runLoop(), TICK_MS);
  }

  private stopLoop() {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  private runLoop() {
    if (!this.sim || this.ending) return;
    const due = Math.floor((Date.now() - this.loopStart) / TICK_MS);
    let n = due - this.ticksRun;
    if (n > 5) { this.loopStart += (n - 5) * TICK_MS; n = 5; } // fell behind: skip ahead, never spiral
    try {
      for (let i = 0; i < n && this.sim && !this.ending; i++) this.stepOnce();
    } catch (e) {
      console.error('sim crashed', e);
      this.abortMatch('Trận đấu gặp lỗi và đã dừng: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  private stepOnce() {
    const sim = this.sim!;
    this.ticksRun++;
    for (const [id, inp] of this.pending) {
      sim.setInput(id, { dir: inp.dir, bomb: inp.bomb, item: inp.item, seq: inp.seq });
      inp.bomb = false; inp.item = false;
    }
    const ev = sim.step();
    if (ev.length) { this.track(ev); for (const e of ev) this.events.push(e); }
    const done = sim.phase === 'ended' || sim.tick >= MAX_TICKS;
    if (sim.tick % SNAPSHOT_EVERY === 0 || done) this.snap();
    if (done) void this.endMatch();
  }

  /** Attribute crates and pickups to players for quests. */
  private track(ev: GameEvent[]) {
    const boomOwner = new Map<string, string>();
    for (const e of ev) {
      if (e.t === 'bomb') this.placed.set(`${Math.floor(e.x)},${Math.floor(e.y)}`, e.owner);
      else if (e.t === 'boom') {
        const owner = this.bombOwnerAt(e.x, e.y);
        if (owner) {
          boomOwner.set(`${Math.floor(e.x)},${Math.floor(e.y)}`, owner);
          for (const [tx, ty] of e.tiles) boomOwner.set(`${tx},${ty}`, owner);
        }
      } else if (e.t === 'crate') {
        const owner = boomOwner.get(`${e.x},${e.y}`);
        const p = owner ? this.players.get(owner) : undefined;
        if (p) p.crates++;
      } else if (e.t === 'item') {
        const p = this.players.get(e.id);
        if (p) p.items++;
      }
    }
  }

  private bombOwnerAt(x: number, y: number): string | undefined {
    const tx = Math.floor(x), ty = Math.floor(y);
    let best: string | undefined, bd = 2.25;
    for (const b of this.lastBombs) {
      const d = (b.x - (tx + 0.5)) ** 2 + (b.y - (ty + 0.5)) ** 2;
      if (d < bd) { bd = d; best = b.owner; }
    }
    return best ?? this.placed.get(`${tx},${ty}`);
  }

  private snap() {
    const sim = this.sim!;
    const view: GameView = sim.view();
    this.lastBombs = view.bombs.map(b => ({ x: b.x, y: b.y, owner: b.owner }));
    const key = view.grid.join('');
    if (key !== this.gridKey) { this.gridKey = key; this.gridRev++; }
    const events = this.events;
    this.events = [];
    let full: string | null = null, lite: string | null = null;
    for (const ws of this.humanSockets()) {
      const a = this.att(ws)!;
      if (!this.players.has(a.uid)) continue; // joined during the match: watches the room only
      if (this.sentRev.get(ws) === this.gridRev) {
        lite ??= compact({ type: 'snap', view: { ...view, grid: undefined }, events, gridRev: this.gridRev });
        try { ws.send(lite); } catch { /* closed */ }
      } else {
        full ??= compact({ type: 'snap', view, events, gridRev: this.gridRev });
        try { ws.send(full); this.sentRev.set(ws, this.gridRev); } catch { /* closed */ }
      }
    }
  }

  private abortMatch(message: string) {
    this.stopLoop();
    this.broadcast({ type: 'error', message });
    this.resetAfterMatch();
  }

  private resetAfterMatch() {
    this.stopLoop();
    this.sim = null;
    this.config = null;
    this.status = 'waiting';
    this.ending = false;
    this.players.clear();
    this.pending.clear();
    this.events = [];
    this.sentRev.clear();
    for (const ws of this.humanSockets()) {
      const a = this.att(ws)!;
      if (a.ready) { a.ready = false; ws.serializeAttachment(a); }
    }
    if (this.meta) this.broadcastRoom();
  }

  private async endMatch() {
    if (this.ending || !this.sim || !this.config || !this.meta) return;
    this.ending = true;
    this.stopLoop();
    const sim = this.sim, config = this.config, meta = this.meta;
    let result: MatchResult | undefined;
    try { result = sim.result ?? sim.view().result; } catch { result = undefined; }
    if (!result) {
      result = { winnerTeam: -1, placements: config.players.map(p => ({ id: p.id, team: p.team, kills: 0, rescues: 0, alive: true })) };
    }

    // the sim reports placements best-first
    const order = result.placements.map(p => p.id);
    const lines: MatchLine[] = [];
    for (const p of result.placements) {
      const mp = this.players.get(p.id);
      if (!mp?.human) continue; // bots get no rewards
      lines.push({
        userId: p.id, team: p.team, won: result.winnerTeam !== -1 && p.team === result.winnerTeam,
        place: Math.max(0, order.indexOf(p.id)), kills: p.kills | 0, rescues: p.rescues | 0,
        crates: mp.crates, items: mp.items, left: mp.left,
      });
    }
    let rewards: Record<string, Rewards> = {};
    if (lines.length) {
      try {
        rewards = await dbStub(this.env).recordMatch({
          roomId: meta.id, mode: config.mode, mapId: config.mapId, winnerTeam: result.winnerTeam,
          participants: config.players.length, humans: [...this.players.values()].filter(p => p.human).length, players: lines,
        });
      } catch (e) {
        console.error('recordMatch', e);
      }
    }
    for (const ws of this.humanSockets()) {
      const uid = this.att(ws)!.uid;
      if (!this.players.has(uid)) continue;
      this.send(ws, { type: 'result', result, rewards: rewards[uid] });
    }
    this.resetAfterMatch();
  }
}
