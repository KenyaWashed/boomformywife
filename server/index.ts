// Blastopia Worker: routes /api/* and /ws/* (everything else is served from static assets
// by the platform, see wrangler.jsonc `run_worker_first`).
import { dbStub, encodeUser, lobbyStub, roomStub, type Env, type SeatUser } from './env';
import { HttpError, bearer, clientIp, errorResponse, json, readBody } from './util';

export { Database } from './database';
export { Lobby } from './lobby';
export { GameRoom } from './room';

async function authed(env: Env, token: string): Promise<SeatUser> {
  const user = token ? await dbStub(env).authUser(token) : null;
  if (!user) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
  return user;
}

/** Forward a request to a DO with server-set headers only (client cannot spoof x-user / x-client-ip). */
function forward(req: Request, extra: Record<string, string>): Request {
  const headers = new Headers(req.headers);
  headers.delete('x-user');
  headers.delete('x-client-ip');
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Request(req, { headers });
}

async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '');
  if (path === '/api/rooms' && req.method === 'GET') {
    return json({ rooms: await lobbyStub(env).listRooms() });
  }
  if ((path === '/api/rooms' || path === '/api/rooms/quick') && req.method === 'POST') {
    const body = await readBody(req);
    const user = await authed(env, bearer(req));
    const lobby = lobbyStub(env);
    const r = path === '/api/rooms' ? await lobby.createRoom(user, body) : await lobby.quickRoom(user);
    if ('error' in r) throw new HttpError(r.status, r.error);
    return json({ roomId: r.roomId });
  }
  if (path === '/api/health') return json({ ok: true });
  return dbStub(env).fetch(forward(req, { 'x-client-ip': clientIp(req) }));
}

async function handleWs(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    throw new HttpError(426, 'Cần kết nối WebSocket.');
  }
  const token = url.searchParams.get('token') || bearer(req);
  if (url.pathname === '/ws/lobby') {
    const user = token ? await dbStub(env).authUser(token) : null; // anonymous viewers may watch the lobby
    return lobbyStub(env).fetch(forward(req, user ? { 'x-user': encodeUser(user) } : {}));
  }
  const m = /^\/ws\/room\/(\d{4})$/.exec(url.pathname);
  if (m) {
    const user = token ? await dbStub(env).authUser(token) : null;
    // the room itself rejects anonymous sockets with a readable error message
    return roomStub(env, m[1]).fetch(forward(req, user ? { 'x-user': encodeUser(user) } : {}));
  }
  throw new HttpError(404, 'Không tìm thấy phòng.');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, env, url);
      if (url.pathname.startsWith('/ws/')) return await handleWs(req, env, url);
      return json({ error: 'Không tìm thấy.' }, 404);
    } catch (e) {
      return errorResponse(e);
    }
  },
} satisfies ExportedHandler<Env>;
