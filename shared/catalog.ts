// Everything purchasable / selectable. All names and designs are original to Blastopia.
// Prices: coins = soft currency (earned in matches), gems = premium (from beta top-ups).

export type CatalogKind = 'char' | 'outfit' | 'hat' | 'bombSkin' | 'trail';

export interface CatalogItem {
  id: string;
  kind: CatalogKind;
  name: string;            // Vietnamese display name
  desc: string;
  price: number;
  currency: 'coins' | 'gems' | 'free';
  vipOnly?: number;        // minimum VIP tier needed to buy/equip
  rarity: 'common' | 'rare' | 'epic' | 'legend';
}

export const CHARACTERS: CatalogItem[] = [
  { id: 'kiko', kind: 'char', name: 'Kiko', desc: 'Cô bé tóc cam hai búi, lúc nào cũng tràn năng lượng.', price: 0, currency: 'free', rarity: 'common' },
  { id: 'bao', kind: 'char', name: 'Bảo', desc: 'Cậu bé mũ len xanh với cặp kính phi công.', price: 0, currency: 'free', rarity: 'common' },
  { id: 'mint', kind: 'char', name: 'Mint', desc: 'Cô bạn tóc bạc hà điềm tĩnh, cài kẹp lá.', price: 2500, currency: 'coins', rarity: 'rare' },
  { id: 'tofu', kind: 'char', name: 'Tofu', desc: 'Tinh linh kẹo dẻo tròn ủm, mềm như mây.', price: 4000, currency: 'coins', rarity: 'rare' },
  { id: 'rex', kind: 'char', name: 'Rex', desc: 'Nhóc mặc áo khủng long, gầm rất to (nhưng dễ thương).', price: 120, currency: 'gems', rarity: 'epic' },
  { id: 'luna', kind: 'char', name: 'Luna', desc: 'Cô bé tóc tím cài sao, phát sáng trong đêm.', price: 200, currency: 'gems', vipOnly: 1, rarity: 'legend' },
];

export const OUTFITS: CatalogItem[] = [
  { id: 'o_basic', kind: 'outfit', name: 'Áo thun cơ bản', desc: 'Gọn nhẹ, dễ chạy.', price: 0, currency: 'free', rarity: 'common' },
  { id: 'o_sailor', kind: 'outfit', name: 'Áo thủy thủ', desc: 'Cổ áo sọc xanh trắng.', price: 1200, currency: 'coins', rarity: 'common' },
  { id: 'o_hoodie', kind: 'outfit', name: 'Hoodie mèo', desc: 'Có tai mèo trên mũ trùm.', price: 1800, currency: 'coins', rarity: 'rare' },
  { id: 'o_aodai', kind: 'outfit', name: 'Áo dài Tết', desc: 'Đỏ thắm hoa mai vàng.', price: 90, currency: 'gems', rarity: 'epic' },
  { id: 'o_astro', kind: 'outfit', name: 'Đồ phi hành gia', desc: 'Sẵn sàng bay vào vũ trụ.', price: 150, currency: 'gems', vipOnly: 2, rarity: 'legend' },
];

export const HATS: CatalogItem[] = [
  { id: 'h_none', kind: 'hat', name: 'Không mũ', desc: '', price: 0, currency: 'free', rarity: 'common' },
  { id: 'h_cap', kind: 'hat', name: 'Mũ lưỡi trai', desc: 'Đội ngược cho ngầu.', price: 600, currency: 'coins', rarity: 'common' },
  { id: 'h_flower', kind: 'hat', name: 'Vòng hoa', desc: 'Hoa cúc tươi mỗi ngày.', price: 900, currency: 'coins', rarity: 'common' },
  { id: 'h_crown', kind: 'hat', name: 'Vương miện', desc: 'Dành cho nhà vô địch.', price: 80, currency: 'gems', rarity: 'epic' },
  { id: 'h_halo', kind: 'hat', name: 'Vầng hào quang', desc: 'Tỏa sáng nhẹ nhàng.', price: 140, currency: 'gems', vipOnly: 3, rarity: 'legend' },
];

export const BOMB_SKINS: CatalogItem[] = [
  { id: 'b_classic', kind: 'bombSkin', name: 'Bom nước', desc: 'Quả bom nước tròn quen thuộc.', price: 0, currency: 'free', rarity: 'common' },
  { id: 'b_melon', kind: 'bombSkin', name: 'Bom dưa hấu', desc: 'Mát lạnh mùa hè.', price: 1500, currency: 'coins', rarity: 'rare' },
  { id: 'b_star', kind: 'bombSkin', name: 'Bom ngôi sao', desc: 'Lấp lánh khi đếm ngược.', price: 100, currency: 'gems', rarity: 'epic' },
  { id: 'b_lantern', kind: 'bombSkin', name: 'Bom đèn lồng', desc: 'Đèn lồng Trung thu rực rỡ.', price: 160, currency: 'gems', vipOnly: 1, rarity: 'legend' },
];

export const TRAILS: CatalogItem[] = [
  { id: 't_none', kind: 'trail', name: 'Không hiệu ứng', desc: '', price: 0, currency: 'free', rarity: 'common' },
  { id: 't_dust', kind: 'trail', name: 'Bụi mây', desc: 'Những đám mây nhỏ theo bước chân.', price: 800, currency: 'coins', rarity: 'common' },
  { id: 't_spark', kind: 'trail', name: 'Tia lấp lánh', desc: 'Kim tuyến bay theo.', price: 70, currency: 'gems', rarity: 'epic' },
  { id: 't_petal', kind: 'trail', name: 'Cánh hoa đào', desc: 'Mùa xuân trên từng bước.', price: 120, currency: 'gems', vipOnly: 2, rarity: 'legend' },
];

export const ALL_ITEMS: CatalogItem[] = [...CHARACTERS, ...OUTFITS, ...HATS, ...BOMB_SKINS, ...TRAILS];
export const FREE_ITEM_IDS = ALL_ITEMS.filter(i => i.currency === 'free').map(i => i.id);

export interface TopupPack { id: string; gems: number; bonus: number; priceVnd: number; tag?: string; }
// Beta: no real payment. Prices are shown for flavour only and nothing is charged.
export const TOPUP_PACKS: TopupPack[] = [
  { id: 'p1', gems: 60, bonus: 0, priceVnd: 20000 },
  { id: 'p2', gems: 160, bonus: 16, priceVnd: 50000 },
  { id: 'p3', gems: 330, bonus: 50, priceVnd: 100000, tag: 'Phổ biến' },
  { id: 'p4', gems: 680, bonus: 136, priceVnd: 200000 },
  { id: 'p5', gems: 1750, bonus: 525, priceVnd: 500000, tag: 'Lời nhất' },
];

export interface VipTier { id: string; tier: number; name: string; days: number; priceGems: number; perks: string[]; coinBonus: number; xpBonus: number; dailyGems: number; }
export const VIP_TIERS: VipTier[] = [
  { id: 'vip1', tier: 1, name: 'VIP Đồng', days: 30, priceGems: 150, coinBonus: 0.2, xpBonus: 0.2, dailyGems: 5,
    perks: ['+20% xu và kinh nghiệm', 'Khung tên VIP Đồng', 'Mở khóa Luna và bom đèn lồng', '5 kim cương mỗi ngày'] },
  { id: 'vip2', tier: 2, name: 'VIP Bạc', days: 30, priceGems: 350, coinBonus: 0.4, xpBonus: 0.4, dailyGems: 12,
    perks: ['+40% xu và kinh nghiệm', 'Khung tên VIP Bạc phát sáng', 'Mở khóa đồ phi hành gia, cánh hoa đào', '12 kim cương mỗi ngày'] },
  { id: 'vip3', tier: 3, name: 'VIP Vàng', days: 30, priceGems: 700, coinBonus: 0.7, xpBonus: 0.7, dailyGems: 25,
    perks: ['+70% xu và kinh nghiệm', 'Khung tên VIP Vàng có hiệu ứng', 'Mở khóa toàn bộ đồ VIP', 'Chữ chat màu vàng', '25 kim cương mỗi ngày'] },
];

export interface QuestDef { id: string; name: string; goal: number; stat: 'games' | 'wins' | 'kills' | 'rescues' | 'crates' | 'items'; coins: number; xp: number; gems?: number; }
// Three are picked per day per player (deterministic by date + user id).
export const QUESTS: QuestDef[] = [
  { id: 'q_play3', name: 'Chơi 3 trận', goal: 3, stat: 'games', coins: 150, xp: 60 },
  { id: 'q_play6', name: 'Chơi 6 trận', goal: 6, stat: 'games', coins: 300, xp: 120, gems: 5 },
  { id: 'q_win1', name: 'Thắng 1 trận', goal: 1, stat: 'wins', coins: 200, xp: 80 },
  { id: 'q_win3', name: 'Thắng 3 trận', goal: 3, stat: 'wins', coins: 450, xp: 160, gems: 10 },
  { id: 'q_kill5', name: 'Hạ 5 đối thủ', goal: 5, stat: 'kills', coins: 250, xp: 100 },
  { id: 'q_rescue2', name: 'Cứu đồng đội 2 lần', goal: 2, stat: 'rescues', coins: 250, xp: 100 },
  { id: 'q_crate40', name: 'Phá 40 thùng gỗ', goal: 40, stat: 'crates', coins: 200, xp: 80 },
  { id: 'q_item25', name: 'Nhặt 25 vật phẩm', goal: 25, stat: 'items', coins: 200, xp: 80 },
];

export interface MapDef { id: string; name: string; theme: 'meadow' | 'candy' | 'frost' | 'temple'; maxPlayers: number; layout: string[]; }
// Layout legend: '#' wall, 'x' crate, '*' bush, '.' empty floor, '1'..'8' spawn points (kept empty).
// The sim leaves the 2 tiles next to every spawn free of crates.
export const MAPS: MapDef[] = [
  { id: 'meadow', name: 'Đồng Cỏ Nắng', theme: 'meadow', maxPlayers: 8, layout: [
    '1.xxxxx5xxxxx.2',
    '.#x#x#x#x#x#x#.',
    'xxx*xxxxxxx*xxx',
    'x#x#x#.#.#x#x#x',
    'xx*xxx...xxx*xx',
    'x#x#x#x#x#x#x#x',
    '7xxxx*x.x*xxxx8',
    'x#x#x#x#x#x#x#x',
    'xx*xxx...xxx*xx',
    'x#x#x#.#.#x#x#x',
    'xxx*xxxxxxx*xxx',
    '.#x#x#x#x#x#x#.',
    '3.xxxxx6xxxxx.4',
  ] },
  { id: 'candy', name: 'Xưởng Kẹo Ngọt', theme: 'candy', maxPlayers: 8, layout: [
    '1..xxxx5xxxx..2',
    '.##xx#xxx#xx##.',
    '.#xx***x***xx#.',
    'xxx#xx#x#xx#xxx',
    'xx*xx.xxx.xx*xx',
    'x#xx#x#.#x#xx#x',
    '7xxxx.x.x.xxxx8',
    'x#xx#x#.#x#xx#x',
    'xx*xx.xxx.xx*xx',
    'xxx#xx#x#xx#xxx',
    '.#xx***x***xx#.',
    '.##xx#xxx#xx##.',
    '3..xxxx6xxxx..4',
  ] },
  { id: 'frost', name: 'Làng Băng Giá', theme: 'frost', maxPlayers: 8, layout: [
    '1.xxx#x5x#xxx.2',
    '.#xx*xxxxx*xx#.',
    'xx#xx#x#x#xx#xx',
    'x*xxxxx.xxxxx*x',
    '#x#x##x.x##x#x#',
    'xxxxx*x.x*xxxxx',
    '7x#xxx...xxx#x8',
    'xxxxx*x.x*xxxxx',
    '#x#x##x.x##x#x#',
    'x*xxxxx.xxxxx*x',
    'xx#xx#x#x#xx#xx',
    '.#xx*xxxxx*xx#.',
    '3.xxx#x6x#xxx.4',
  ] },
  { id: 'temple', name: 'Đền Cổ Rêu Phong', theme: 'temple', maxPlayers: 8, layout: [
    '1.x*xxx5xxx*x.2',
    '.#.#x#x#x#x#.#.',
    'xxxx*xxxxx*xxxx',
    '*#x###x#x###x#*',
    'xxx#xxx.xxx#xxx',
    'x#xxx#*.*#xxx#x',
    '7xx*x.....x*xx8',
    'x#xxx#*.*#xxx#x',
    'xxx#xxx.xxx#xxx',
    '*#x###x#x###x#*',
    'xxxx*xxxxx*xxxx',
    '.#.#x#x#x#x#.#.',
    '3.x*xxx6xxx*x.4',
  ] },
];

export const DEFAULT_LOOK = { char: 'kiko', outfit: 'o_basic', hat: 'h_none', bombSkin: 'b_classic', trail: 't_none', color: 0 };
export const TEAM_COLORS = ['#ff5a5f', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
export const TEAM_NAMES = ['Đỏ', 'Xanh dương', 'Xanh lá', 'Vàng', 'Tím', 'Hồng', 'Ngọc', 'Cam'];
