# Blastopia — design and team contract

Blastopia (working name) is an ORIGINAL browser party game in the grid bomb-arena genre:
place bombs on a grid, cross-shaped blasts, break crates, power-ups, opponents get trapped
in a jelly bubble and teammates can rescue them, enemies pop them. Solo (free-for-all) and
team modes, rooms/lobby, rankings, daily quests, friends, chat, accounts, VIP and a beta
gem top-up with NO real payment.

## Hard rules for everyone
- Everything expressive is ORIGINAL: names, characters, art, UI, logo, sound, music, maps.
  Do NOT copy, trace, imitate or fetch assets/names/maps/look from Boom Online, Crazy Arcade,
  Bomberman or any other game. Do not download images, fonts or audio from the web.
  All art is drawn procedurally in code (Canvas 2D / SVG / CSS); all audio is synthesized with WebAudio.
- Zero cost: Cloudflare Workers free plan (static assets + Durable Objects with SQLite storage).
  No paid services, no external CDNs at runtime (bundle everything; system font stack or
  self-drawn lettering only).
- UI language: Vietnamese (with correct diacritics). Code/comments: English.
- TypeScript strict. `npm run typecheck` must pass. `npm run build` must pass.
- Do not touch files owned by another agent. If you need a change in a shared contract
  (`shared/types.ts`, `shared/protocol.ts`, `shared/catalog.ts`, `client/src/contracts.ts`),
  make the smallest additive change and mention it in your final report.
- Do not deploy, do not create GitHub repos, do not call `mcp__hearthbot__*` tools.

## Stack
- Client: Vite 8 + TypeScript, no framework. `client/index.html` → `client/src/main.ts`.
  Game canvas = Canvas 2D (pre-rendered sprite caches, particles, lighting via gradients).
- Server: one Worker (`server/index.ts`) serving `dist/` as static assets and handling
  `/api/*` and `/ws/*`. Durable Objects (SQLite storage, free plan):
  - `Database` (singleton, name "main"): accounts, sessions, inventory, quests, friends, leaderboard.
  - `Lobby` (singleton): room registry, online count, global chat (WebSocket hibernation API).
  - `GameRoom` (one per room): seats, room chat, runs the authoritative `Sim` at 30 Hz while
    a match is playing, broadcasts snapshots at 15 Hz, records results into `Database`.
- `shared/` is imported by both client and server (pure TS, no DOM, no Node APIs).

## Directory ownership
| Path | Owner |
|---|---|
| `shared/sim.ts`, `shared/bot.ts`, `shared/rng.ts`, `shared/maps.ts`, `tools/sim-test.ts` | gameplay |
| `client/src/game/**` | gameplay |
| `server/**`, `client/src/net/**` | server |
| `client/src/render/**` | art |
| `client/src/audio/**` | audio |
| `client/index.html`, `client/src/main.ts`, `client/src/ui/**`, `client/src/styles/**`, `public/**` | ui |
| `shared/types.ts`, `shared/protocol.ts`, `shared/catalog.ts`, `shared/constants.ts`, `client/src/contracts.ts` | lead (additive changes allowed, report them) |

## Sim API (shared/sim.ts) — used by server GameRoom and client local matches
```ts
export class Sim {
  constructor(config: MatchConfig);      // builds grid from MAPS[mapId] layout, seeded RNG
  setInput(playerId: string, input: Input): void; // dir is held state; bomb/item are latched edges
  setBot(playerId: string, isBot: boolean): void; // e.g. a disconnected player is taken over by AI
  step(): GameEvent[];                   // advance exactly one tick (1/30 s), returns events
  view(): GameView;                      // fresh plain object snapshot (JSON-safe)
  readonly phase: Phase;
  readonly result: MatchResult | undefined;
  readonly tick: number;
}
```
Bots: players with `bot: true` are driven inside `step()` by `shared/bot.ts`.

## Module APIs (client)
See `client/src/contracts.ts`. Entry points each owner must export:
- `client/src/render/index.ts`: `export const createRenderer: CreateRenderer; export const art: ArtAPI;`
- `client/src/audio/index.ts`: `export const audio: AudioAPI;`
- `client/src/net/api.ts`: typed REST client (`api.login(...)` etc., token in localStorage `bl_token`).
- `client/src/net/socket.ts`: `export function connectRoom(roomId, token, password?): Promise<RoomSocketAPI>;`
  `export function connectLobby(token): LobbySocket` (rooms/online/chat callbacks).
- `client/src/game/index.ts`: `export const startLocalMatch: StartLocalMatch; export const startOnlineMatch: StartOnlineMatch;`
  plus `export function makePracticeConfig(opts: {mapId, mode, myLook, myName, bots: number}): MatchConfig`.

## Demo routes (for screenshots and visual review; must work without a server)
- `/?demo=game&map=<id>` → local match of 6 bots on that map, spectated, auto-restarts.
- `/?demo=game&map=<id>&play=1` → you + bots, keyboard controlled.
- `/?demo=<screen>` where screen ∈ `login, lobby, room, shop, profile, ranking, vip, topup, result`
  → that screen rendered with mock data (UI owner provides mocks in `client/src/ui/mock.ts`).

## Controls
Arrows/WASD move, Space/J bomb, Shift/K use item (needle when trapped, else shield). Touch: on-screen
joystick + two buttons on mobile.

## Art direction (original)
"Toy-island candy cartoon": bright, warm, glossy, chunky, readable. Thick soft outlines (dark
plum #2a1b3d not black), soft ambient-occlusion shadows under every object, rim highlights, gentle
squash-and-stretch animation, juicy particles. Characters are chibi (big head ~55% of height),
round, expressive eyes. Bomb = jelly water-balloon with a glowing fuse that pulses faster near detonation;
blast = bright aqua water/jelly cross with foam, droplets and splash rings. Bubble trap = wobbly
iridescent jelly sphere. Four themes: meadow (green, flowers), candy (pink/cream, sweets), frost
(icy blue, snow), temple (mossy stone, gold). UI: rounded panels, soft gradients, warm cream
#fff7e8 surfaces, plum text #2a1b3d, accent coral #ff6b5b, aqua #29c7d8, sunshine #ffc93c.
Font: system stack ("Nunito", "Baloo", fallbacks to system-ui) — no web font downloads; heavy weights.

## Quality bar
Polished commercial casual-game quality. A harsh critic reviews screenshots of every screen
and in-game frames; work is sent back until it looks finished and cohesive.
