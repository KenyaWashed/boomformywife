// Keyboard legend shared by the in-game controls panel, tips and the settings dialog.
// Bindings live in client/src/game/input.ts (E/Shift/K use an item; K is a hidden extra).
import { h } from './dom';

export const MOVE_KEYS = ['WASD', 'mũi tên'];
export const BOMB_KEYS = ['Space', 'J'];
export const ITEM_KEYS = ['E', 'Shift'];

/** Keyboard legend rows: each row is alternatives separated by “/”. */
export const KEY_ROWS: { keys: string[]; what: string; long: string }[] = [
  { keys: MOVE_KEYS, what: 'Di chuyển', long: 'Di chuyển' },
  { keys: BOMB_KEYS, what: 'Đặt bom', long: 'Đặt bom nước' },
  { keys: ITEM_KEYS, what: 'Dùng đồ', long: 'Dùng vật phẩm: kim (khi bị nhốt) hoặc khiên' },
  { keys: ['Enter'], what: 'Trò chuyện', long: 'Mở khung chat trong trận' },
];

export function kbdGroup(keys: string[], tag: 'kbd' | 'span' = 'kbd'): HTMLElement {
  return h('span', { class: 'kbd-group' }, keys.map((k, i) => [i ? h('i', { class: 'kbd-or' }, '/') : null, h(tag, { class: (tag === 'span' ? 'kbd ' : '') + (k.length > 1 ? 'wide' : ''), title: k === 'mũi tên' ? '↑ ↓ ← →' : undefined }, k)]));
}
