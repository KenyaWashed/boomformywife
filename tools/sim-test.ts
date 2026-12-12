// Simulation tests. Run: node --experimental-strip-types tools/sim-test.ts
import { Sim, type SimPlayer } from '../shared/sim.ts';
import { MAPS, CHARACTERS } from '../shared/catalog.ts';
import { spiralOrder } from '../shared/maps.ts';
import { COUNTDOWN, BOMB_FUSE, TRAP_TIME, SUDDEN_DEATH_AT, SUDDEN_DEATH_END, MATCH_TIME, TICK_RATE } from '../shared/constants.ts';
import type { GameEvent, MatchConfig, GameMode, Dir } from '../shared/types.ts';

declare const process: { argv: string[]; exit(code: number): never };

let failures = 0;
function check(cond: boolean, msg: string): void {
  if (cond) console.log('  ok   ' + msg);
  else { failures++; console.log('  FAIL ' + msg); }
}

// ---- test maps (added at runtime; not part of the shipped catalog)
function addMap(id: string, layout: string[]): void {
  MAPS.push({ id, name: id, theme: 'meadow', maxPlayers: 8, layout });
}
addMap('__move', [
  '#########',
  '#1......#',
  '#.#.#.#.#',
  '#.......#',
  '#.......#',
  '#########',
]);
addMap('__trap', [
  '###########',
  '#1.......2#',
  '#.........#',
  '#3.......4#',
  '###########',
]);

const look = (i: number) => ({ char: CHARACTERS[i % CHARACTERS.length].id, color: i % 8 });
function cfg(mapId: string, n: number, mode: GameMode, bots: boolean, seed = 1, teams?: number[]): MatchConfig {
  return {
    mode, mapId, seed,
    players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, team: teams ? teams[i] : i % 2, look: look(i), bot: bots })),
  };
}
function toPlay(sim: Sim): void { while (sim.phase === 'countdown') sim.step(); }
function run(sim: Sim, ticks: number, evs?: GameEvent[]): void {
  for (let i = 0; i < ticks && sim.phase !== 'ended'; i++) { const e = sim.step(); if (evs) evs.push(...e); }
}
function hold(sim: Sim, id: string, dir: Dir | -1, bomb = false): void { sim.setInput(id, { dir, bomb, item: false }); }
function P(sim: Sim, i: number): SimPlayer { return sim.players[i]; }
/** read state without TS narrowing (the sim mutates it behind our back) */
function st(p: SimPlayer): string { return p.state; }
function place(p: SimPlayer, x: number, y: number): void { p.x = x; p.y = y; }

/** true if the player's unit box overlaps a solid tile or a bomb it may not pass. */
function insideSolid(sim: Sim, p: SimPlayer): boolean {
  const e = 0.02;
  const x0 = Math.floor(p.x - 0.5 + e), x1 = Math.floor(p.x + 0.5 - e);
  const y0 = Math.floor(p.y - 0.5 + e), y1 = Math.floor(p.y + 0.5 - e);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!sim.inside(x, y)) return true;
    const t = sim.grid[y * sim.w + x];
    if (t === 1 || t === 2 || t === 4) return true;
  }
  return false;
}

// =====================================================================
console.log('movement & cornering');
{
  const sim = new Sim(cfg('__move', 1, 'ffa', false));
  toPlay(sim);
  const p = P(sim, 0);
  place(p, 1.5, 1.5);
  hold(sim, 'p0', 1); run(sim, 10);
  check(p.x > 2.6 && Math.abs(p.y - 1.5) < 1e-9, `moves right along lane (x=${p.x.toFixed(3)})`);
  // lane centring: off-centre in y while moving right
  place(p, 3.5, 1.5); p.y = 1.7; // row 2 under (3,2) is '.', free
  hold(sim, 'p0', 1); run(sim, 4);
  check(Math.abs(p.y - 1.5) < 1e-9, `slides back to lane centre (y=${p.y.toFixed(3)})`);
  // corner forgiveness: pressing down at x=2.75 where (2,2) is a wall but (3,2) is free
  place(p, 2.75, 1.5);
  hold(sim, 'p0', 2); run(sim, 8);
  check(Math.abs(p.x - 3.5) < 1e-9 && p.y > 1.6, `corner assist slides into free lane (x=${p.x.toFixed(3)}, y=${p.y.toFixed(3)})`);
  // no assist when barely off-centre: stays put against the wall
  place(p, 2.6, 1.5);
  hold(sim, 'p0', 2); run(sim, 8);
  check(Math.abs(p.y - 1.5) < 1e-9 && Math.abs(p.x - 2.5) < 1e-9, `small offset centres instead of cornering (x=${p.x.toFixed(3)}, y=${p.y.toFixed(3)})`);
  // walls stop
  place(p, 1.5, 1.5);
  hold(sim, 'p0', 3); run(sim, 10);
  check(Math.abs(p.x - 1.5) < 1e-9, 'wall blocks movement');
  let bad = false;
  for (let i = 0; i < 400; i++) { hold(sim, 'p0', ((i >> 3) % 4) as Dir); sim.step(); if (insideSolid(sim, p)) bad = true; }
  check(!bad, 'random walking never overlaps walls');
}

console.log('bomb pass-through');
{
  const sim = new Sim(cfg('__move', 1, 'ffa', false));
  toPlay(sim);
  const p = P(sim, 0);
  place(p, 3.5, 3.5);
  p.invulnT = 9999;
  hold(sim, 'p0', -1, true); sim.step();
  check(sim.bombs.length === 1 && p.pass.length === 1, 'bomb placed under player, pass-through granted');
  hold(sim, 'p0', 1); run(sim, 12);
  check(p.x >= 4.5 && p.pass.length === 0, `walked off the bomb (x=${p.x.toFixed(3)})`);
  hold(sim, 'p0', 3); run(sim, 12);
  check(Math.abs(p.x - 4.5) < 1e-9, `cannot re-enter the bomb (x=${p.x.toFixed(3)})`);
  hold(sim, 'p0', -1, true); sim.step();
  check(sim.bombs.length === 1, 'capacity 1 respected');
}

console.log('chain reaction & blast shape');
{
  const sim = new Sim(cfg('__move', 1, 'ffa', false));
  toPlay(sim);
  const p = P(sim, 0);
  p.invulnT = 99999; p.bombs = 3; p.range = 2;
  place(p, 1.5, 3.5); hold(sim, 'p0', -1, true); sim.step();
  for (let i = 0; i < 10; i++) { hold(sim, 'p0', 1); sim.step(); }
  run(sim, 10);
  place(p, 3.5, 3.5); p.pass = []; hold(sim, 'p0', -1, true); sim.step();
  check(sim.bombs.length === 2, 'two bombs down');
  const evs: GameEvent[] = [];
  let first = -1, second = -1;
  for (let i = 0; i < BOMB_FUSE + 5; i++) {
    const e = sim.step();
    const booms = e.filter(x => x.t === 'boom').length;
    if (booms && first < 0) { first = sim.tick; if (booms === 2) second = sim.tick; }
    else if (booms && second < 0) second = sim.tick;
    evs.push(...e);
  }
  check(first > 0 && first === second, `chained bombs explode on the same tick (${first}, ${second})`);
  const boom = evs.find(e => e.t === 'boom') as Extract<GameEvent, { t: 'boom' }> | undefined;
  check(!!boom && boom.tiles.every(([x, y]) => sim.grid[y * sim.w + x] !== 1), 'flames never on wall tiles');
}

console.log('crate breaking & items');
{
  const sim = new Sim(cfg('meadow', 2, 'ffa', false, 7));
  toPlay(sim);
  const p = P(sim, 0);
  p.invulnT = 99999; p.range = 8; p.bombs = 8;
  let crates = 0, items = 0;
  for (let k = 0; k < 40; k++) {
    // drop bombs at random open tiles by teleporting (test only)
    const free: number[] = [];
    for (let i = 0; i < sim.w * sim.h; i++) if (sim.grid[i] === 0 && !sim.bombAt[i]) free.push(i);
    const t = free[(k * 7919) % free.length];
    place(p, (t % sim.w) + 0.5, Math.floor(t / sim.w) + 0.5); p.pass = [];
    hold(sim, 'p0', -1, true); sim.step();
  }
  const evs: GameEvent[] = [];
  run(sim, BOMB_FUSE + 40, evs);
  crates = evs.filter(e => e.t === 'crate').length;
  for (let i = 0; i < sim.items.length; i++) if (sim.items[i]) items++;
  check(crates > 10, `crates destroyed (${crates})`);
  check(items > 0, `items dropped (${items} on floor)`);
}

console.log('trap / rescue / pop');
{
  // team mode: p0,p1 team 0; p2 team 1
  const sim = new Sim(cfg('__trap', 3, 'team', false, 3, [0, 0, 1]));
  toPlay(sim);
  const [a, b, c] = [P(sim, 0), P(sim, 1), P(sim, 2)];
  for (const q of [a, b, c]) q.invulnT = 0;
  place(a, 5.5, 2.5); place(b, 1.5, 1.5); place(c, 9.5, 3.5);
  b.invulnT = 99999; c.invulnT = 99999;
  // c drops a bomb next to a
  place(c, 4.5, 2.5); c.pass = []; hold(sim, 'p2', -1, true); sim.step();
  place(c, 9.5, 3.5); c.pass = [];
  const evs: GameEvent[] = [];
  run(sim, BOMB_FUSE + 2, evs);
  check(a.state === 'trapped', 'player in blast is trapped');
  const trapEv = evs.find(e => e.t === 'trap') as Extract<GameEvent, { t: 'trap' }> | undefined;
  check(trapEv?.by === 'p2', 'trap credited to bomb owner');
  run(sim, 20);
  // teammate touches -> rescue
  place(b, a.x + 0.4, a.y); sim.step();
  check(st(a) === 'alive' && b.rescues === 1 && a.invulnT > 0, 'teammate touch rescues (with invulnerability)');
  // trap again, enemy touches -> pop
  a.invulnT = 0; place(b, 1.5, 1.5);
  a.state = 'trapped'; a.trapT = TRAP_TIME; a.trappedBy = 2;
  place(c, a.x, a.y + 0.5);
  const ev2: GameEvent[] = []; run(sim, 1, ev2);
  check(st(a) === 'dead' && c.kills === 1, 'enemy touch pops (kill credited)');
  check(ev2.some(e => e.t === 'pop' && e.by === 'p2'), 'pop event names the popper');
  // timeout pop
  const sim2 = new Sim(cfg('__trap', 3, 'team', false, 3, [0, 0, 1]));
  toPlay(sim2);
  const a2 = P(sim2, 0), c2 = P(sim2, 2);
  place(P(sim2, 1), 1.5, 1.5); place(c2, 9.5, 1.5); place(a2, 5.5, 3.5);
  a2.state = 'trapped'; a2.trapT = 10; a2.trappedBy = 2;
  run(sim2, 12);
  check(st(a2) === 'dead' && c2.kills === 1, 'bubble timeout pops and credits the trapper');
  // needle self-rescue
  const sim3 = new Sim(cfg('__trap', 2, 'ffa', false, 3));
  toPlay(sim3);
  const a3 = P(sim3, 0);
  place(P(sim3, 1), 9.5, 3.5);
  a3.state = 'trapped'; a3.trapT = 50; a3.needles = 1;
  sim3.setInput('p0', { dir: -1, bomb: false, item: true }); sim3.step();
  check(st(a3) === 'alive' && a3.needles === 0, 'needle frees a trapped player');
  // shield blocks trapping
  const p3 = P(sim3, 1); p3.invulnT = 0; p3.shields = 1;
  sim3.setInput('p1', { dir: -1, bomb: false, item: true }); sim3.step();
  check(p3.shieldT > 0, 'shield activates');
  p3.bombs = 1; sim3.setInput('p1', { dir: -1, bomb: true, item: false }); sim3.step();
  run(sim3, BOMB_FUSE + 2);
  check(p3.state === 'alive', 'shielded player is not trapped by a blast');
}

console.log('kick');
{
  const sim = new Sim(cfg('__move', 1, 'ffa', false));
  toPlay(sim);
  const p = P(sim, 0);
  p.invulnT = 99999; p.kick = true;
  place(p, 2.5, 3.5); hold(sim, 'p0', -1, true); sim.step();
  hold(sim, 'p0', 3); run(sim, 10);   // walk off to the left
  p.pass = [];
  const evs: GameEvent[] = [];
  hold(sim, 'p0', 1); run(sim, 6, evs);
  hold(sim, 'p0', -1);
  check(evs.some(e => e.t === 'kick'), 'kick event when walking into a bomb');
  run(sim, 30);
  const b = sim.bombs[0];
  check(!!b && b.tx === 7 && b.slide === -1, `kicked bomb slides until the wall (tx=${b?.tx})`);
  check(!!b && b.fuse > 0, 'kicked bomb keeps its fuse');
}

console.log('sudden death');
{
  const sim = new Sim(cfg('__trap', 2, 'ffa', false));
  toPlay(sim);
  for (const p of sim.players) p.invulnT = 0;
  place(P(sim, 0), 1.5, 2.5); place(P(sim, 1), 5.5, 2.5);
  sim.playTick = SUDDEN_DEATH_AT - 1;
  const evs: GameEvent[] = [];
  run(sim, MATCH_TIME, evs);
  check(evs.some(e => e.t === 'hurry'), 'hurry event');
  check(evs.filter(e => e.t === 'block').length > 10, 'blocks fall');
  check(P(sim, 0).state === 'dead', 'block landing on a player pops them');
  check(sim.phase === 'ended' && !!sim.result, 'match ends');
  check(sim.result?.winnerTeam === P(sim, 1).team, `the player closed in last wins (winner ${sim.result?.winnerTeam})`);
  check(sim.playTick <= SUDDEN_DEATH_END, `decided before time-out (play tick ${sim.playTick} <= ${SUDDEN_DEATH_END})`);
}
{
  // full closure on a real map: a lone player waits on the very last tile to close
  const sim = new Sim(cfg('meadow', 1, 'ffa', false));
  toPlay(sim);
  const order = spiralOrder(sim.w, sim.h).filter(i => sim.grid[i] !== 1);
  const lastTile = order[order.length - 1];
  place(P(sim, 0), (lastTile % sim.w) + 0.5, Math.floor(lastTile / sim.w) + 0.5);
  P(sim, 0).invulnT = 1e9;
  sim.playTick = SUDDEN_DEATH_AT - 1;
  let closedAt = -1;
  for (let i = 0; i < MATCH_TIME && sim.playTick < MATCH_TIME; i++) {
    sim.step();
    if (closedAt < 0 && Array.from(sim.grid).every(t => t === 1 || t === 4)) closedAt = sim.playTick;
  }
  check(P(sim, 0).state === 'dead' && P(sim, 0).deathBy === -2, 'the last tile closes on the lone player');
  check(closedAt > 0 && closedAt <= SUDDEN_DEATH_END, `arena fully closed at play tick ${closedAt} (limit ${SUDDEN_DEATH_END}, time-out ${MATCH_TIME})`);
}

{
  // last two players crushed together on the same tile: not a draw
  const sim = new Sim(cfg('__trap', 2, 'ffa', false));
  toPlay(sim);
  place(P(sim, 0), 5.5, 2.5); place(P(sim, 1), 5.5, 2.5);
  P(sim, 1).range = 3;
  sim.playTick = SUDDEN_DEATH_AT - 1;
  run(sim, MATCH_TIME);
  check(P(sim, 0).deathTick === P(sim, 1).deathTick && sim.result?.winnerTeam === P(sim, 1).team,
    `crushed together -> stronger loadout wins (winner ${sim.result?.winnerTeam})`);
}

console.log('time-out ranking');
{
  // 2 teams survive to time-out: more free survivors wins
  const mk = () => {
    const sim = new Sim(cfg('__trap', 4, 'team', false, 5, [0, 0, 1, 1]));
    toPlay(sim);
    for (const p of sim.players) p.invulnT = 1e9;
    return sim;
  };
  let sim = mk();
  sim.players[1].state = 'trapped'; sim.players[1].trapT = 1e4;
  sim.playTick = MATCH_TIME - 1; sim.step();
  check(sim.result?.winnerTeam === 1, `team with more free players wins at time-out (winner ${sim.result?.winnerTeam})`);
  check(sim.result?.placements[0].team === 1 && sim.result?.placements[3].id === 'p1', 'placements: winners first, trapped player last');
  // equal survivors: kills decide
  sim = mk();
  sim.players[0].kills = 2; sim.players[2].kills = 1;
  sim.playTick = MATCH_TIME - 1; sim.step();
  check(sim.result?.winnerTeam === 0, `equal survivors -> more kills wins (winner ${sim.result?.winnerTeam})`);
  // equal survivors and kills: draw
  sim = mk();
  sim.playTick = MATCH_TIME - 1; sim.step();
  check(sim.result?.winnerTeam === -1, 'equal survivors and kills -> draw');
  // ffa: alive beats trapped
  const f = new Sim(cfg('__trap', 3, 'ffa', false, 5));
  toPlay(f);
  for (const p of f.players) p.invulnT = 1e9;
  f.players[0].state = 'trapped'; f.players[0].trapT = 1e4; f.players[0].kills = 5;
  f.players[2].state = 'dead'; f.players[2].deathTick = f.tick;
  f.playTick = MATCH_TIME - 1; f.step();
  check(f.result?.winnerTeam === f.players[1].team, 'ffa time-out: a free player beats a trapped one');
  check(f.result?.placements.map(p => p.id).join() === 'p1,p0,p2', `ffa placements by survival (${f.result?.placements.map(p => p.id).join()})`);
}

console.log('determinism');
{
  const a = new Sim(cfg('candy', 6, 'ffa', true, 1234));
  const b = new Sim(cfg('candy', 6, 'ffa', true, 1234));
  run(a, 2500); run(b, 2500);
  check(JSON.stringify(a.view()) === JSON.stringify(b.view()), 'same seed -> identical state');
}

// =====================================================================
const N = Number(process.argv[2] ?? 200);
console.log(`soak: ${N} bot-only matches`);
{
  const modes: GameMode[] = ['ffa', 'team'];
  let ended = 0, errors = 0, wallBugs = 0, deaths = 0, selfDeaths = 0, envDeaths = 0, ticksTotal = 0, draws = 0;
  let worstTick = 0, msTotal = 0;
  const perMap: Record<string, { n: number; ticks: number }> = {};
  for (let m = 0; m < N; m++) {
    const map = MAPS.filter(x => !x.id.startsWith('__'))[m % 4];
    const mode = modes[(m >> 2) % 2];
    const n = 2 + ((m * 5) % 7);
    const teams = Array.from({ length: n }, (_, i) => i % (mode === 'team' ? (n >= 6 && m % 3 === 0 ? 3 : 2) : n));
    const sim = new Sim(cfg(map.id, n, mode, true, 1000 + m * 17, teams));
    try {
      let t = 0;
      const t0 = performance.now();
      while (sim.phase !== 'ended' && t < COUNTDOWN + MATCH_TIME + 10) {
        const s = performance.now();
        sim.step();
        const d = performance.now() - s;
        if (d > worstTick && m >= 10) worstTick = d;
        t++;
        if (t % 3 === 0) for (const p of sim.players) if (p.state !== 'dead' && insideSolid(sim, p)) wallBugs++;
      }
      msTotal += performance.now() - t0;
      if (sim.phase === 'ended') ended++;
      if (sim.result?.winnerTeam === -1) draws++;
      ticksTotal += t;
      const pm = perMap[map.id] ??= { n: 0, ticks: 0 }; pm.n++; pm.ticks += t;
      sim.view();
      for (const p of sim.players) if (p.state === 'dead') {
        deaths++;
        if (p.deathBy === -2) envDeaths++;
        else if (p.selfKill) selfDeaths++;
      }
    } catch (e) {
      errors++;
      console.log('  exception in match', m, e);
    }
  }
  const avgSec = ticksTotal / N / TICK_RATE;
  const msPerTick = msTotal / ticksTotal;
  const selfRate = deaths ? selfDeaths / deaths : 0;
  console.log(`  matches ended: ${ended}/${N}, draws: ${draws} (${(100 * draws / N).toFixed(1)}%), exceptions: ${errors}, wall overlaps: ${wallBugs}`);
  console.log(`  deaths: ${deaths}, self-inflicted: ${selfDeaths} (${(selfRate * 100).toFixed(1)}%), sudden-death: ${envDeaths}`);
  console.log(`  avg match length: ${avgSec.toFixed(1)} s (incl. ${COUNTDOWN / TICK_RATE}s countdown)`);
  for (const [id, v] of Object.entries(perMap)) console.log(`    ${id}: ${(v.ticks / v.n / TICK_RATE).toFixed(1)} s avg`);
  console.log(`  perf: ${(msPerTick * 1000).toFixed(1)} us/tick avg, worst ${worstTick.toFixed(2)} ms (after warm-up)`);
  check(ended === N, 'all matches end');
  check(errors === 0, 'no exceptions');
  check(wallBugs === 0, 'no player inside walls');
  check(selfRate < 0.2, 'bot self-inflicted death rate < 20%');
  check(draws / N < 0.03, `draw rate < 3% (${(100 * draws / N).toFixed(1)}%)`);
  check(msPerTick < 1, 'avg tick < 1 ms');
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED');
if (failures) process.exit(1);
