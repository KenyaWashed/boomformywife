// Keyboard legend shared by the in-game controls panel, tips and the settings dialog.
import { h } from './dom';

/** Keyboard legend rows: each row is alternatives separated by “/”. */
export const KEY_ROWS: { keys: string[]; what: string; long: string }[] = [
  { keys: ['↑↓←→', 'WASD'], what: 'Di chuyển', long: 'Di chuyển' },
  { keys: ['Space', 'J'], what: 'Đặt bom', long: 'Đặt bom nước' },
  { keys: ['E', 'Shift'], what: 'Dùng đồ', long: 'Dùng vật phẩm: kim (khi bị nhốt) hoặc khiên' },
  { keys: ['Enter'], what: 'Trò chuyện', long: 'Mở khung chat trong trận' },
];
export function kbdGroup(keys: string[], tag: 'kbd' | 'span' = 'kbd'): HTMLElement {
  return h('span', { class: 'kbd-group' }, keys.map((k, i) => [i ? h('i', { class: 'kbd-or' }, '/') : null, h(tag, { class: (tag === 'span' ? 'kbd ' : '') + (k.length > 1 ? 'wide' : '') }, k)]));
}
