// STUB — art owner replaces this file.
import type { ArtAPI, CreateRenderer } from '../contracts';
export const createRenderer: CreateRenderer = () => ({ render() {}, setMyId() {}, resize() {}, destroy() {} });
const noop = () => {};
export const art: ArtAPI = { drawCharacter: noop, drawCatalogItem: noop, drawPowerup: noop, drawMapThumb: noop, drawLogo: noop, drawGem: noop, drawCoin: noop, drawVipBadge: noop };
