// End-to-end test of the Blastopia Worker + Durable Objects.
// Usage: npx vite build && npx wrangler dev --local --port 8787   (in another shell)
//        node tools/api-test.mjs [--no-match]          (BASE=http://localhost:8787 by default)
const BASE = process.env.BASE || 'http://localhost:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');
const FULL_MATCH = !process.argv.includes('--no-match');

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { passed++; console.log('  ok  ', name); }
  else { failed++; console.log('  FAIL', name, extra); }
};

async function call(method, path, body, token) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}
const post = (p, b, t) => call('POST', p, b ?? {}, t);
const get = (p, t) => call('GET', p, undefined, t);
const isVi = (s) => typeof s === 'string' && s.length > 3;

function rnd() { return Math.random().toString(36).slice(2, 8); }

/** Minimal room client mirroring client/src/net/socket.ts (grid restore included). */
function openRoom(roomId, token, password) {
  return new Promise((resolve) => {
    const q = new URLSearchParams({ token });
    if (password) q.set('password', password);
    const ws = new WebSocket(`${WS_BASE}/ws/room/${roomId}?${q}`);
    const c = { ws, msgs: [], you: '', room: null, error: null, closed: false, snaps: 0, liteSnaps: 0, lastGrid: null, lastView: null, waiters: [] };
    c.send = (m) => ws.send(JSON.stringify(m));
    c.wait = (pred, ms = 5000) => new Promise((res, rej) => {
      const found = c.msgs.find(pred);
      if (found) { c.msgs.splice(c.msgs.indexOf(found), 1); return res(found); }
      const w = { pred, res };
      c.waiters.push(w);
      setTimeout(() => { const i = c.waiters.indexOf(w); if (i >= 0) { c.waiters.splice(i, 1); rej(new Error('timeout waiting')); } }, ms);
    });
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') { c.pong = true; return; }
      const m = JSON.parse(ev.data);
      if (m.type === 'snap') {
        c.snaps++;
        if (m.view.grid) c.lastGrid = m.view.grid; else { c.liteSnaps++; m.view.grid = c.lastGrid; }
        c.lastView = m.view;
        c.snapBytes = (c.snapBytes || 0) + ev.data.length;
      }
      if (m.type === 'welcome') { c.you = m.you; c.room = m.room; resolve(c); }
      if (m.type === 'room') c.room = m.room;
      if (m.type === 'error' && !c.you) { c.error = m.message; }
      const w = c.waiters.find(x => x.pred(m));
      if (w) { c.waiters.splice(c.waiters.indexOf(w), 1); w.res(m); }
      else if (m.type !== 'snap') c.msgs.push(m);
    };
    ws.onclose = (ev) => { c.closed = true; if (!c.you) resolve({ ...c, error: c.error || ev.reason || 'closed' }); };
  });
}

function openLobby(token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WS_BASE}/ws/lobby${token ? '?token=' + token : ''}`);
    const l = { ws, rooms: null, online: null, chats: [] };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      const m = JSON.parse(ev.data);
      if (m.type === 'rooms') l.rooms = m.rooms;
      if (m.type === 'online') l.online = m.count;
      if (m.type === 'chat') l.chats.push(m);
    };
    ws.onopen = () => resolve(l);
  });
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  console.log('Blastopia API test against', BASE);

  // ------------------------------------------------------------ auth
  console.log('\n# auth');
  const ua = 'ta_' + rnd(), ub = 'tb_' + rnd();
  let r = await post('/api/auth/register', { username: ua, password: 'secret1', displayName: 'Người Chơi Á' });
  ok('register A', r.status === 200 && r.data.token && r.data.user.username === ua, JSON.stringify(r.data));
  const A0 = r.data.user;
  ok('new user starts with 1000 coins / 50 gems / free items', A0.coins === 1000 && A0.gems === 50 && A0.owned.includes('kiko') && A0.quests.length === 3);
  ok('display name keeps Vietnamese diacritics', A0.displayName === 'Người Chơi Á');
  ok('new user: firstTopup flag set', A0.firstTopup === true, String(A0.firstTopup));
  r = await post('/api/auth/register', { username: ub, password: 'secret2', displayName: 'Bạn Bê' });
  ok('register B', r.status === 200);
  const tokB = r.data.token;
  r = await post('/api/auth/register', { username: ua, password: 'secret1', displayName: 'Trùng' });
  ok('duplicate username rejected (Vietnamese msg)', r.status === 409 && isVi(r.data.error), r.data?.error);
  r = await post('/api/auth/register', { username: 'A!', password: 'secret1', displayName: 'X' });
  ok('bad username rejected', r.status === 400 && isVi(r.data.error), r.data?.error);
  r = await post('/api/auth/register', { username: 'tc_' + rnd(), password: '123', displayName: 'Ok Ok' });
  ok('short password rejected', r.status === 400, r.data?.error);
  r = await post('/api/auth/login', { username: ua, password: 'wrong!!' });
  ok('wrong password rejected', r.status === 401 && isVi(r.data.error), r.data?.error);
  r = await post('/api/auth/login', { username: ua.toUpperCase(), password: 'secret1' });
  ok('login (case-insensitive username)', r.status === 200 && r.data.user.id === A0.id);
  const tokA = r.data.token;
  r = await get('/api/me', tokA);
  ok('me', r.status === 200 && r.data.user.id === A0.id);
  r = await get('/api/me', 'nope');
  ok('me with bad token -> 401', r.status === 401 && isVi(r.data.error));
  r = await post('/api/me/profile', { displayName: 'Á Hậu Bom' }, tokA);
  ok('update profile', r.status === 200 && r.data.user.displayName === 'Á Hậu Bom');
  r = await post('/api/auth/guest');
  ok('guest account', r.status === 200 && r.data.user.username.startsWith('guest_') && /\d{4}$/.test(r.data.user.displayName), r.data?.user?.displayName);
  const tokG = r.data.token;
  r = await post('/api/auth/logout', {}, tokG);
  ok('logout', r.status === 200 && r.data.ok);
  r = await get('/api/me', tokG);
  ok('token invalid after logout', r.status === 401);

  // ------------------------------------------------------------ economy
  console.log('\n# economy');
  r = await post('/api/checkin', {}, tokA);
  ok('daily check-in', r.status === 200 && r.data.reward.coins === 100 && r.data.user.checkinStreak === 1, JSON.stringify(r.data));
  r = await post('/api/checkin', {}, tokA);
  ok('second check-in same day rejected', r.status === 409 && isVi(r.data.error));
  r = await post('/api/shop/buy', { itemId: 'h_cap' }, tokA);
  ok('buy hat with coins', r.status === 200 && r.data.user.owned.includes('h_cap') && r.data.user.coins === 1100 - 600, JSON.stringify(r.data).slice(0, 200));
  r = await post('/api/shop/buy', { itemId: 'h_cap' }, tokA);
  ok('buy owned item rejected', r.status === 409);
  r = await post('/api/shop/buy', { itemId: 'rex' }, tokA);
  ok('buy with too few gems rejected', r.status === 402 && isVi(r.data.error));
  r = await post('/api/shop/buy', { itemId: 'luna' }, tokA);
  ok('buy VIP-only item without VIP rejected', r.status === 403, r.data?.error);
  r = await post('/api/shop/equip', { look: { hat: 'h_cap', color: 5 } }, tokA);
  ok('equip owned hat', r.status === 200 && r.data.user.look.hat === 'h_cap' && r.data.user.look.color === 5);
  r = await post('/api/shop/equip', { look: { char: 'mint' } }, tokA);
  ok('equip unowned rejected', r.status === 403);
  r = await post('/api/topup', { packId: 'p1' }, tokA);
  ok('first top-up doubles gems (beta receipt)', r.status === 200 && r.data.user.gems === 50 + 60 + 60 && r.data.receiptId.startsWith('beta-no-payment'), JSON.stringify(r.data).slice(0, 200));
  ok('firstTopup cleared after the first top-up', r.data.user.firstTopup === false, String(r.data.user?.firstTopup));
  r = await post('/api/topup', { packId: 'p1' }, tokA);
  ok('second top-up normal', r.data.user.gems === 230);
  r = await post('/api/topup', { packId: 'p2' }, tokB);
  ok('first top-up credits (gems + bonus) x 2', r.status === 200 && r.data.user.gems === 50 + (160 + 16) * 2, String(r.data.user?.gems));
  r = await post('/api/topup', { packId: 'p2' }, tokB);
  ok('later top-up credits gems + bonus', r.status === 200 && r.data.user.gems === 50 + (160 + 16) * 3 && r.data.user.firstTopup === false, String(r.data.user?.gems));
  r = await post('/api/topup', { packId: 'zzz' }, tokA);
  ok('unknown pack rejected', r.status === 404);
  r = await post('/api/vip/buy', { tierId: 'vip1' }, tokA);
  ok('buy VIP 1', r.status === 200 && r.data.user.vipTier === 1 && r.data.user.gems === 80 && r.data.user.vipUntil > Date.now() + 29 * 864e5);
  const until1 = r.data.user.vipUntil;
  await post('/api/topup', { packId: 'p3' }, tokA);
  r = await post('/api/vip/buy', { tierId: 'vip1' }, tokA);
  ok('same tier extends VIP', r.status === 200 && r.data.user.vipUntil >= until1 + 29 * 864e5);
  r = await post('/api/shop/buy', { itemId: 'luna' }, tokA);
  ok('buy VIP-only item with VIP', r.status === 200 && r.data.user.owned.includes('luna'), r.data?.error);
  r = await post('/api/shop/equip', { look: { char: 'luna' } }, tokA);
  ok('equip VIP item', r.status === 200 && r.data.user.look.char === 'luna');
  const q0 = r.data.user.quests[0];
  r = await post('/api/quests/claim', { questId: q0.id }, tokA);
  ok('claim unfinished quest rejected', r.status === 400 && isVi(r.data.error), r.data?.error);
  r = await post('/api/quests/claim', { questId: 'q_nope' }, tokA);
  ok('claim unknown quest rejected', r.status === 404);

  // ------------------------------------------------------------ social
  console.log('\n# social');
  for (const by of ['rating', 'wins', 'level']) {
    r = await get('/api/leaderboard?by=' + by);
    ok('leaderboard ' + by, r.status === 200 && Array.isArray(r.data.entries) && r.data.entries.length > 0 && r.data.entries[0].rank === 1);
  }
  r = await post('/api/friends/add', { username: ub }, tokA);
  ok('add friend', r.status === 200 && r.data.friends.some(f => f.username === ub), JSON.stringify(r.data));
  r = await get('/api/friends', tokB);
  ok('friendship is mutual', r.status === 200 && r.data.friends.some(f => f.username === ua));
  r = await post('/api/friends/add', { username: ua }, tokA);
  ok('add self rejected', r.status === 400);
  r = await post('/api/friends/add', { username: 'no_such_' + rnd() }, tokA);
  ok('add unknown rejected', r.status === 404);

  // ------------------------------------------------------------ lobby + rooms
  console.log('\n# lobby + rooms');
  const lobby = await openLobby(tokB);
  await sleep(300);
  ok('lobby sends rooms + online', Array.isArray(lobby.rooms) && typeof lobby.online === 'number', JSON.stringify({ rooms: lobby.rooms?.length, online: lobby.online }));
  lobby.ws.send(JSON.stringify({ type: 'chat', text: '  xin chào   mọi người  ' }));
  await sleep(300);
  ok('lobby chat broadcast + trimmed', lobby.chats.some(c => c.text === 'xin chào mọi người' && c.name === 'Bạn Bê'), JSON.stringify(lobby.chats.slice(-2)));
  lobby.ws.send(JSON.stringify({ type: 'chat', text: 'spam' }));
  await sleep(200);
  ok('lobby chat rate limit', lobby.chats.some(c => c.system && /nhanh/.test(c.text)));
  r = await get('/api/friends', tokA);
  ok('friend shows online (in lobby)', r.data.friends.find(f => f.username === ub)?.online === true, JSON.stringify(r.data.friends));

  r = await post('/api/rooms', { name: 'Phòng thử nghiệm', mode: 'ffa', mapId: 'meadow', password: 'abc' });
  ok('create room needs login', r.status === 401);
  r = await post('/api/rooms', { name: 'Phòng thử nghiệm', mode: 'ffa', mapId: 'nope' }, tokA);
  ok('create room with bad map rejected', r.status === 400 && isVi(r.data.error), r.data?.error);
  r = await post('/api/rooms', { name: 'Phòng thử nghiệm', mode: 'ffa', mapId: 'meadow', password: 'abc' }, tokA);
  ok('create room', r.status === 200 && /^\d{4}$/.test(r.data.roomId), JSON.stringify(r.data));
  const roomId = r.data.roomId;
  r = await get('/api/rooms');
  ok('room listed', r.data.rooms.some(x => x.id === roomId && x.locked), JSON.stringify(r.data.rooms));

  const ca = await openRoom(roomId, tokA, 'abc');
  ok('A joins room (welcome)', !!ca.you && ca.room.seats.length === 1 && ca.room.hostId === ca.you, ca.error);
  const bad = await openRoom(roomId, tokB, 'wrong');
  ok('wrong password rejected with message', !bad.you && bad.error === 'Sai mật khẩu phòng.', bad.error);
  const anon = await openRoom(roomId, '', 'abc');
  ok('anonymous rejected', !anon.you && isVi(anon.error), anon.error);
  const nr = await openRoom('9999' === roomId ? '9998' : '9999', tokB);
  ok('unknown room rejected', !nr.you && isVi(nr.error), nr.error);
  const cb = await openRoom(roomId, tokB, 'abc');
  ok('B joins room', !!cb.you && cb.room.seats.length === 2, cb.error);
  await sleep(600);
  r = await get('/api/rooms');
  ok('lobby summary updated (2 players)', r.data.rooms.find(x => x.id === roomId)?.players === 2, JSON.stringify(r.data.rooms));
  ok('lobby socket got rooms push', lobby.rooms?.find(x => x.id === roomId)?.players === 2);

  cb.send({ type: 'chat', text: 'chào chủ phòng' });
  const chatMsg = await ca.wait(m => m.type === 'chat' && !m.system && m.text === 'chào chủ phòng').catch(() => null);
  ok('room chat', !!chatMsg && chatMsg.from === cb.you);
  cb.send({ type: 'addBot' });
  const notHost = await cb.wait(m => m.type === 'error').catch(() => null);
  ok('non-host cannot add bot', !!notHost && isVi(notHost.message), notHost?.message);
  ca.send({ type: 'addBot' }); ca.send({ type: 'addBot' });
  await sleep(300);
  ok('host added 2 bots', ca.room.seats.filter(s => s.bot).length === 2, JSON.stringify(ca.room.seats.map(s => s.name)));
  ok('ffa teams are seat indexes', ca.room.seats.every((s, i) => s.team === i));
  {
    const bots = ca.room.seats.filter(s => s.bot);
    const looks = ca.room.seats.map(s => s.look.char + '|' + s.look.color);
    ok('bots get distinct characters, no duplicate char+colour in the room',
      bots[0].look.char !== bots[1].look.char && new Set(looks).size === looks.length, JSON.stringify(looks));
  }
  ca.send({ type: 'settings', mode: 'team', mapId: 'candy', name: 'Đội hình mạnh' });
  await sleep(300);
  ok('settings: team mode / map / name', ca.room.mode === 'team' && ca.room.mapId === 'candy' && ca.room.name === 'Đội hình mạnh');
  ok('team mode assigns 2 teams', new Set(ca.room.seats.map(s => s.team)).size === 2, JSON.stringify(ca.room.seats.map(s => s.team)));
  cb.send({ type: 'team', team: 3 });
  await sleep(200);
  ok('team pick', ca.room.seats.find(s => s.id === cb.you)?.team === 3);
  ca.send({ type: 'start' });
  const notReady = await ca.wait(m => m.type === 'error').catch(() => null);
  ok('start blocked until everyone ready', !!notReady && /sẵn sàng/.test(notReady.message), notReady?.message);
  ca.send({ type: 'removeBot' });
  ca.send({ type: 'settings', mode: 'ffa' });
  await sleep(300); // a settings change un-readies players, so ready up afterwards
  cb.send({ type: 'ready', ready: true });
  await sleep(300);
  ok('ready flag', ca.room.seats.find(s => s.id === cb.you)?.ready === true && ca.room.seats.length === 3);

  // ------------------------------------------------------------ match
  console.log('\n# match');
  ca.send({ type: 'start' });
  const start = await ca.wait(m => m.type === 'start' || m.type === 'error', 5000).catch(() => null);
  ok('match starts (config sent)', start?.type === 'start' && start.config.players.length === 3, JSON.stringify(start));
  if (start?.type === 'start') {
    const k = start.config.players.map(p => p.look.char + '|' + p.look.color);
    ok('match looks: no duplicate char+colour', new Set(k).size === k.length, JSON.stringify(k));
  }
  if (start?.type === 'start') {
    const t0 = Date.now();
    await sleep(1500);
    const errAfterStart = ca.msgs.find(m => m.type === 'error');
    ok('snapshots arrive (~15 Hz)', ca.snaps >= 15 && !errAfterStart, `snaps=${ca.snaps} err=${errAfterStart?.message}`);
    ok('grid omitted when unchanged (gridRev)', ca.liteSnaps > 0 && Array.isArray(ca.lastView?.grid) && ca.lastView.grid.length === ca.lastView.w * ca.lastView.h);
    console.log(`    avg snap size ${(ca.snapBytes / Math.max(1, ca.snaps)) | 0} bytes, tick ${ca.lastView?.tick}`);
    ca.send({ type: 'input', input: { dir: 1, bomb: false, item: false } });
    ca.send({ type: 'input', input: { dir: 9, bomb: 'x' } }); // invalid, ignored
    await sleep(200);
    const rs = await post('/api/rooms/quick', {}, tokB);
    ok('quick room does not pick a playing room', rs.status === 200 && rs.data.roomId !== roomId, JSON.stringify(rs.data));

    // B drops mid-match -> bot takes over
    cb.ws.close();
    await sleep(500);
    const st = ca.room.seats.find(s => s.id === cb.you);
    ok('disconnected player kept as bot during match', !!st && st.bot === true, JSON.stringify(ca.room.seats));
    if (FULL_MATCH) {
      console.log('    waiting for the match to finish (bots fight; up to ~3.5 min)...');
      const res = await ca.wait(m => m.type === 'result' || m.type === 'error', 230000).catch(() => null);
      ok('result received', res?.type === 'result', JSON.stringify(res)?.slice(0, 300));
      if (res?.type === 'result') {
        console.log(`    match took ${((Date.now() - t0) / 1000).toFixed(1)} s, winnerTeam=${res.result.winnerTeam}, rewards=${JSON.stringify(res.rewards)}`);
        ok('rewards for real account', !!res.rewards && res.rewards.coins > 0 && res.rewards.xp > 0);
        ok('rated match (2 humans): rating delta reported', typeof res.rewards?.rating === 'number', JSON.stringify(res.rewards));
        await sleep(300);
        ok('room back to waiting, ready reset', ca.room.status === 'waiting' && ca.room.seats.every(s => !s.ready || s.bot) && !ca.room.seats.some(s => s.id === cb.you));
        r = await get('/api/me', tokA);
        ok('stats persisted', r.data.user.stats.games === 1 && r.data.user.xp + (r.data.user.level - 1) * 1000 > 0, JSON.stringify(r.data.user.stats));
        const gq = r.data.user.quests.find(q => q.id === 'q_play3' || q.id === 'q_play6');
        if (gq) ok('games quest progressed', gq.progress === 1);
        r = await get('/api/me', tokB);
        ok('leaver recorded (no coins)', r.data.user.stats.games === 1, JSON.stringify(r.data.user.stats));
      }
    }
  }
  if (!cb.closed) cb.ws.close();
  ca.send({ type: 'leave' });
  await sleep(800);
  r = await get('/api/rooms');
  ok('empty room removed from lobby', !r.data.rooms.some(x => x.id === roomId), JSON.stringify(r.data.rooms));
  r = await post('/api/rooms/quick', {}, tokA);
  ok('quick room', r.status === 200 && /^\d{4}$/.test(r.data.roomId));
  lobby.ws.close();

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error('test crashed:', e); process.exit(2); });
