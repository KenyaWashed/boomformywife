// Rich mock data for demo routes (?demo=...) and offline play. No server calls.
import type { PublicUser, RoomSummary, LeaderboardEntry, FriendEntry, RoomState, RoomSeat, Rewards, QuestProgress } from '../../../shared/protocol';
import type { Look, MatchConfig, MatchResult } from '../../../shared/types';
import { todayVN } from './state';

const NAMES = ['Mèo Mướp', 'Bánh Bao', 'Kẹo Dẻo', 'Sóc Nâu', 'Gió Lốc', 'Trà Sữa', 'Cá Viên', 'Mây Hồng', 'Bin Bon', 'Tép Riu',
  'Su Kem', 'Xoài Chín', 'Nấm Lùn', 'Hạt Tiêu', 'Bánh Flan', 'Cốm Xanh', 'Gấu Bông', 'Đậu Phộng', 'Chè Khúc', 'Rau Má',
  'Bọt Biển', 'Thỏ Ngọc', 'Lốc Xoáy', 'Kem Que', 'Mít Tố Nữ', 'Củ Cải', 'Bông Gòn', 'Sấm Sét', 'Ốc Bươu', 'Dưa Leo',
  'Chuồn Chuồn', 'Hải Âu', 'Bé Na', 'Tí Hon', 'Kim Chi', 'Bắp Rang', 'Mứt Gừng', 'Cà Rốt', 'Mèo Ú', 'Bánh Cuốn',
  'Gà Con', 'Vịt Bầu', 'Cáo Nhỏ', 'Nhím Xù', 'Rùa Lẹ', 'Cún Con', 'Trứng Cút', 'Bơ Sáp', 'Dâu Tây', 'Hoa Sứ'];
const CHARS = ['kiko', 'bao', 'mint', 'tofu', 'rex', 'luna'];
const HATS = ['h_none', 'h_cap', 'h_flower', 'h_crown', 'h_halo'];
const OUTFITS = ['o_basic', 'o_sailor', 'o_hoodie', 'o_aodai', 'o_astro'];

function lookFor(i: number): Look {
  return { char: CHARS[i % CHARS.length], outfit: OUTFITS[(i * 3) % OUTFITS.length], hat: HATS[(i * 7) % HATS.length], bombSkin: 'b_classic', trail: 't_none', color: i % 8 };
}

export const mockQuests: QuestProgress[] = [
  { id: 'q_play3', progress: 3, goal: 3, claimed: false },
  { id: 'q_win1', progress: 1, goal: 1, claimed: true },
  { id: 'q_kill5', progress: 2, goal: 5, claimed: false },
];

const withFirstTopup = (u: Omit<PublicUser, 'firstTopup'>, v: boolean): PublicUser => ({ ...u, firstTopup: v });

export function mockUser(): PublicUser {
  return withFirstTopup({
    id: 'u_me', username: 'bebong', displayName: 'Bé Bông', level: 23, xp: 640, xpNext: 1200,
    coins: 12850, gems: 345, vipTier: 2, vipUntil: Date.now() + 12 * 86400_000 + 5 * 3600_000, rating: 1684,
    look: { char: 'kiko', outfit: 'o_hoodie', hat: 'h_flower', bombSkin: 'b_melon', trail: 't_dust', color: 0 },
    owned: ['kiko', 'bao', 'mint', 'o_basic', 'o_sailor', 'o_hoodie', 'h_none', 'h_cap', 'h_flower', 'b_classic', 'b_melon', 't_none', 't_dust'],
    stats: { games: 412, wins: 167, kills: 1290, rescues: 233 },
    quests: mockQuests.map((q) => ({ ...q })),
    lastCheckin: todayVN(-1), checkinStreak: 4, createdAt: Date.now() - 86 * 86400_000,
  }, true);
}

export function mockGuest(): PublicUser {
  const n = 1000 + Math.floor(Math.random() * 9000);
  return withFirstTopup({
    id: 'u_guest', username: 'khach' + n, displayName: 'Khách ' + n, level: 1, xp: 0, xpNext: 200,
    coins: 500, gems: 0, vipTier: 0, vipUntil: 0, rating: 1000,
    look: { char: 'kiko', outfit: 'o_basic', hat: 'h_none', bombSkin: 'b_classic', trail: 't_none', color: 0 },
    owned: ['kiko', 'bao', 'o_basic', 'h_none', 'b_classic', 't_none'],
    stats: { games: 0, wins: 0, kills: 0, rescues: 0 },
    quests: [{ id: 'q_play3', progress: 0, goal: 3, claimed: false }, { id: 'q_win1', progress: 0, goal: 1, claimed: false }, { id: 'q_crate40', progress: 0, goal: 40, claimed: false }],
    lastCheckin: '', checkinStreak: 0, createdAt: Date.now(),
  }, true);
}

const ROOM_NAMES = ['Vào chơi vui vẻ nha', 'Đội đỏ cân team', 'Phòng luyện bom', 'Cao thủ vào đây', 'Người mới thân thiện', 'Solo không ngại',
  'Đồng cỏ 8 người', 'Kẹo ngọt thư giãn', 'Băng giá tốc độ', 'Đền cổ huyền bí', 'Chiều thứ bảy', 'Bom nhiều lửa to'];
const MAP_IDS = ['meadow', 'candy', 'frost', 'temple'];
export function mockRooms(): RoomSummary[] {
  return ROOM_NAMES.map((name, i) => ({
    id: String(1024 + i * 37), name, mode: i % 3 === 1 ? 'team' : 'ffa', mapId: MAP_IDS[i % 4],
    players: [3, 6, 1, 8, 2, 4, 7, 5, 8, 3, 2, 6][i], max: 8, status: i === 3 || i === 8 ? 'playing' : 'waiting',
    locked: i === 2 || i === 9, hostName: NAMES[(i * 5) % NAMES.length],
  }));
}

export interface ChatLine { from: string; name: string; text: string; ts: number; vipTier: number; system?: boolean }
const CHAT_TEXTS = ['Có ai vào phòng đội không nè?', 'gg mọi người 😄', 'Map kẹo ngọt đẹp quá trời', 'Ai cần người cứu bong bóng thì gọi mình',
  'Hôm nay điểm danh được 20 kim cương nè', 'Phòng 1061 thiếu 1 người, vào lẹ', 'Mẹo: đá bom vào góc là hết đường chạy luôn', 'Ai chỉ mình cách mở Luna với',
  'Lên VIP Vàng chữ chat vàng nhìn sang ghê', 'Tối nay leo hạng tiếp thôi!', 'Ván vừa rồi suýt thắng 😭', 'Xin chào cả nhà!'];
export function mockChat(): ChatLine[] {
  const now = Date.now();
  const lines: ChatLine[] = CHAT_TEXTS.map((text, i) => ({ from: 'u' + i, name: NAMES[(i * 3 + 1) % NAMES.length], text, ts: now - (CHAT_TEXTS.length - i) * 47_000, vipTier: [0, 0, 3, 0, 1, 0, 2, 0, 0, 3, 0, 0][i] }));
  lines.splice(5, 0, { from: 'sys', name: 'Hệ thống', text: 'Sự kiện cuối tuần: nhận gấp đôi xu khi chơi chế độ Đội!', ts: now - 6 * 47_000, vipTier: 0, system: true });
  return lines;
}
export function randomChatLine(): ChatLine {
  const i = Math.floor(Math.random() * NAMES.length);
  return { from: 'u' + i, name: NAMES[i], text: CHAT_TEXTS[Math.floor(Math.random() * CHAT_TEXTS.length)], ts: Date.now(), vipTier: Math.random() < .2 ? 1 + Math.floor(Math.random() * 3) : 0 };
}

export function mockLeaderboard(by: 'rating' | 'wins' | 'level'): LeaderboardEntry[] {
  const out: LeaderboardEntry[] = [];
  for (let i = 0; i < 50; i++) {
    out.push({
      rank: i + 1, id: 'lb' + i, displayName: NAMES[i % NAMES.length], level: 60 - Math.floor(i * 0.9) - (i % 3),
      rating: 2480 - i * 17 - (i % 4) * 3, wins: 1520 - i * 23 - (i % 5) * 4, vipTier: i < 3 ? 3 : i % 7 === 0 ? 2 : i % 5 === 0 ? 1 : 0, look: lookFor(i),
    });
  }
  // place the mock user inside the list at a plausible spot
  out[36] = { ...out[36], id: 'u_me', displayName: 'Bé Bông', level: 23, vipTier: 2, look: mockUser().look };
  if (by === 'wins') out.sort((a, b) => b.wins - a.wins);
  if (by === 'level') out.sort((a, b) => b.level - a.level);
  out.forEach((e, i) => (e.rank = i + 1));
  return out;
}

export function mockFriends(): FriendEntry[] {
  return [0, 4, 7, 11, 15, 19, 22, 26, 31].map((k, i) => ({
    id: 'f' + k, displayName: NAMES[k], username: 'user' + (k * 13 + 7), level: 8 + ((k * 7) % 40), online: i % 3 !== 2, vipTier: i === 1 ? 3 : i === 4 ? 1 : 0, look: lookFor(k),
  }));
}

export function mockRoomState(): RoomState {
  const seat = (i: number, o: Partial<RoomSeat>): RoomSeat => ({ id: 'p' + i, name: NAMES[i * 4 % NAMES.length], team: i % 2, ready: true, bot: false, look: lookFor(i * 2 + 1), level: 10 + i * 5, vipTier: 0, host: false, ...o });
  const u = mockUser();
  const seats: RoomSeat[] = [
    seat(0, { id: 'u_me', name: u.displayName, look: u.look, level: u.level, vipTier: u.vipTier, host: true, ready: true, team: 0 }),
    seat(1, { ready: true, vipTier: 3, team: 1 }),
    seat(2, { ready: false, team: 0 }),
    seat(3, { bot: true, name: 'Máy Siêng', ready: true, level: 1, team: 1 }),
    seat(4, { ready: true, vipTier: 1, team: 0 }),
    seat(5, { bot: true, name: 'Máy Lém', ready: true, level: 1, team: 1 }),
  ];
  return { id: '1061', name: 'Đội đỏ cân team', mode: 'team', mapId: 'candy', status: 'waiting', seats, hostId: 'u_me', locked: false };
}

export const BOT_NAMES = ['Máy Siêng', 'Máy Lém', 'Máy Lì', 'Máy Nhanh', 'Máy Gắt', 'Máy Hiền', 'Máy Lắc', 'Máy Mập'];

export function mockMatch(): { config: MatchConfig; result: MatchResult; rewards: Rewards; myId: string } {
  const u = mockUser();
  const players = Array.from({ length: 8 }, (_, i) => ({
    id: i === 0 ? 'u_me' : 'p' + i, name: i === 0 ? u.displayName : NAMES[(i * 6) % NAMES.length], team: i % 2, look: i === 0 ? u.look : lookFor(i * 3), bot: i === 6 || i === 7,
  }));
  const config: MatchConfig = { mode: 'ffa', mapId: 'meadow', seed: 42, players: players.map((p, i) => ({ ...p, team: i })) };
  const order = ['u_me', 'p3', 'p5', 'p1', 'p6', 'p2', 'p7', 'p4'];
  const kills: Record<string, number> = { u_me: 5, p3: 3, p5: 4, p1: 2, p6: 1, p2: 1, p7: 0, p4: 0 };
  const result: MatchResult = {
    winnerTeam: 0,
    placements: order.map((id, i) => ({ id, team: config.players.find((p) => p.id === id)!.team, kills: kills[id], rescues: i % 3 === 0 ? 1 : 0, alive: i === 0 })),
  };
  return { config, result, myId: 'u_me', rewards: { coins: 240, xp: 180, rating: 18, levelUp: true, questsDone: ['q_win1', 'q_play3'] } };
}
