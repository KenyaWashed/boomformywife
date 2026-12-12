// WebSocket clients for the room (GameRoom DO) and the lobby (Lobby DO).
import type { RoomSocketAPI } from '../contracts';
import type {
  ClientRoomMsg, RoomState, RoomSummary, ServerLobbyMsg, ServerRoomMsg,
} from '../../../shared/protocol';

function wsUrl(path: string, params: Record<string, string | undefined | null>): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const qs = q.toString();
  return `${proto}//${location.host}${path}${qs ? '?' + qs : ''}`;
}

const PING_MS = 2000;
const CONNECT_TIMEOUT_MS = 10000;

/** RoomSocketAPI plus the identity and room state from the server's welcome. */
export interface RoomSocket extends RoomSocketAPI {
  /** Your player id in this room. */
  readonly you: string;
  /** Latest room state (updated on every 'room' message). */
  readonly room: RoomState;
}

/**
 * Join a room. Resolves once the server sends 'welcome'; rejects with an Error whose message is
 * the server's (Vietnamese) reason otherwise. Messages that arrive before the first onMessage
 * subscriber (including 'welcome') are buffered and delivered to that subscriber.
 */
export function connectRoom(roomId: string, token: string, password?: string): Promise<RoomSocket> {
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl('/ws/room/' + encodeURIComponent(roomId), { token, password }));
    } catch {
      reject(new Error('Không thể kết nối tới phòng.'));
      return;
    }
    const msgHandlers = new Set<(m: ServerRoomMsg) => void>();
    const closeHandlers = new Set<(code: number, reason: string) => void>();
    let buffer: ServerRoomMsg[] | null = [];
    let settled = false;
    let lastError = '';
    let rtt = 0;
    let pingSent = 0;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let lastGrid: number[] | null = null;
    let lastGridRev = -1;
    let you = '';
    let room: RoomState | null = null;
    let closed = false;

    const timeout = setTimeout(() => {
      if (!settled) { settled = true; try { ws.close(); } catch { /* ignore */ } reject(new Error('Kết nối tới phòng quá lâu, vui lòng thử lại.')); }
    }, CONNECT_TIMEOUT_MS);

    const ping = () => {
      if (ws.readyState !== WebSocket.OPEN) return;
      pingSent = performance.now();
      ws.send('ping'); // answered by the server runtime with 'pong'
    };

    const deliver = (m: ServerRoomMsg) => {
      if (buffer) { buffer.push(m); return; }
      for (const h of [...msgHandlers]) { try { h(m); } catch (e) { console.error(e); } }
    };

    ws.onopen = () => {
      ping();
      pingTimer = setInterval(ping, PING_MS);
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      if (ev.data === 'pong') {
        if (pingSent) {
          const sample = performance.now() - pingSent;
          rtt = rtt ? rtt * 0.7 + sample * 0.3 : sample;
          pingSent = 0;
        }
        return;
      }
      let m: ServerRoomMsg;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === 'snap') {
        if (m.view.grid) { lastGrid = m.view.grid; lastGridRev = m.gridRev ?? -1; }
        else if (lastGrid && (m.gridRev === undefined || m.gridRev === lastGridRev)) m.view.grid = lastGrid.slice();
        else return; // cannot rebuild this frame; the next full snap will follow
      } else if (m.type === 'start') {
        lastGrid = null; lastGridRev = -1;
      } else if (m.type === 'room') {
        room = m.room;
      } else if (m.type === 'error' && !settled) {
        lastError = m.message;
      }
      if (m.type === 'welcome' && !settled) {
        settled = true;
        clearTimeout(timeout);
        you = m.you;
        room = m.room;
        deliver(m);
        resolve(api);
        return;
      }
      deliver(m);
    };

    ws.onclose = (ev) => {
      closed = true;
      if (pingTimer) clearInterval(pingTimer);
      clearTimeout(timeout);
      if (!settled) {
        settled = true;
        reject(new Error(lastError || ev.reason || 'Không thể kết nối tới phòng.'));
        return;
      }
      for (const h of [...closeHandlers]) { try { h(ev.code, ev.reason || lastError); } catch (e) { console.error(e); } }
    };
    ws.onerror = () => {
      // a failed handshake may not be followed by 'close' in every runtime
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        if (pingTimer) clearInterval(pingTimer);
        reject(new Error(lastError || 'Không thể kết nối tới phòng.'));
      }
    };

    const api: RoomSocket = {
      get you() { return you; },
      get room() { return room!; },
      send(msg: ClientRoomMsg) {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      },
      onMessage(cb) {
        msgHandlers.add(cb);
        if (buffer) {
          const queued = buffer;
          buffer = null;
          queueMicrotask(() => { for (const m of queued) { try { cb(m); } catch (e) { console.error(e); } } });
        }
        return () => { msgHandlers.delete(cb); };
      },
      onClose(cb) {
        closeHandlers.add(cb);
        if (closed) queueMicrotask(() => cb(1006, lastError));
        return () => { closeHandlers.delete(cb); };
      },
      close() {
        if (pingTimer) clearInterval(pingTimer);
        if (ws.readyState === WebSocket.OPEN) { try { ws.send(JSON.stringify({ type: 'leave' })); } catch { /* ignore */ } }
        try { ws.close(1000, 'leave'); } catch { /* ignore */ }
      },
      rtt() { return Math.round(rtt); },
    };
  });
}

// ------------------------------------------------------------------ lobby

export type LobbyChatMsg = Extract<ServerLobbyMsg, { type: 'chat' }>;

export interface LobbySocket {
  onRooms(cb: (rooms: RoomSummary[]) => void): () => void;
  onOnline(cb: (count: number) => void): () => void;
  /** New subscribers first receive the recent history (up to 50 messages). */
  onChat(cb: (msg: LobbyChatMsg) => void): () => void;
  /** Connection state changes (true = connected). */
  onStatus(cb: (connected: boolean) => void): () => void;
  sendChat(text: string): boolean;
  connected(): boolean;
  close(): void;
}

/** Connect to the lobby; reconnects automatically until close() is called. token may be null (watch only). */
export function connectLobby(token: string | null): LobbySocket {
  const roomsCbs = new Set<(r: RoomSummary[]) => void>();
  const onlineCbs = new Set<(n: number) => void>();
  const chatCbs = new Set<(m: LobbyChatMsg) => void>();
  const statusCbs = new Set<(c: boolean) => void>();
  let rooms: RoomSummary[] | null = null;
  let online: number | null = null;
  const history: LobbyChatMsg[] = [];
  const seen = new Set<string>();
  let ws: WebSocket | null = null;
  let stopped = false;
  let retry = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let keepAlive: ReturnType<typeof setInterval> | null = null;
  let isOpen = false;

  const emit = <T,>(set: Set<(v: T) => void>, v: T) => { for (const cb of [...set]) { try { cb(v); } catch (e) { console.error(e); } } };

  const open = () => {
    if (stopped) return;
    const sock = new WebSocket(wsUrl('/ws/lobby', { token }));
    ws = sock;
    sock.onopen = () => {
      retry = 0;
      isOpen = true;
      emit(statusCbs, true);
      keepAlive = setInterval(() => { if (sock.readyState === WebSocket.OPEN) sock.send('ping'); }, 25000);
    };
    sock.onmessage = (ev) => {
      if (typeof ev.data !== 'string' || ev.data === 'pong') return;
      let m: ServerLobbyMsg;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === 'rooms') { rooms = m.rooms; emit(roomsCbs, m.rooms); }
      else if (m.type === 'online') { online = m.count; emit(onlineCbs, m.count); }
      else if (m.type === 'chat') {
        const key = `${m.ts}|${m.from}|${m.text}`;
        if (seen.has(key)) return; // history is resent after a reconnect
        seen.add(key);
        history.push(m);
        if (history.length > 50) { const old = history.shift()!; seen.delete(`${old.ts}|${old.from}|${old.text}`); }
        emit(chatCbs, m);
      }
    };
    let ended = false;
    const onEnd = () => {
      if (ended) return;
      ended = true;
      if (keepAlive) clearInterval(keepAlive);
      keepAlive = null;
      if (isOpen) { isOpen = false; emit(statusCbs, false); }
      if (ws === sock) ws = null;
      if (stopped) return;
      const delay = Math.min(10000, 800 * 2 ** retry) + Math.random() * 400;
      retry = Math.min(retry + 1, 6);
      retryTimer = setTimeout(open, delay);
    };
    sock.onclose = onEnd;
    // some runtimes report a failed handshake with 'error' only
    sock.onerror = () => { if (sock.readyState !== WebSocket.OPEN) onEnd(); };
  };
  open();

  return {
    onRooms(cb) { roomsCbs.add(cb); if (rooms) cb(rooms); return () => { roomsCbs.delete(cb); }; },
    onOnline(cb) { onlineCbs.add(cb); if (online !== null) cb(online); return () => { onlineCbs.delete(cb); }; },
    onChat(cb) { chatCbs.add(cb); for (const m of history) cb(m); return () => { chatCbs.delete(cb); }; },
    onStatus(cb) { statusCbs.add(cb); cb(isOpen); return () => { statusCbs.delete(cb); }; },
    sendChat(text: string) {
      const t = text.trim();
      if (!t || !ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type: 'chat', text: t.slice(0, 200) }));
      return true;
    },
    connected: () => isOpen,
    close() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (keepAlive) clearInterval(keepAlive);
      try { ws?.close(1000, 'bye'); } catch { /* ignore */ }
      ws = null;
    },
  };
}
