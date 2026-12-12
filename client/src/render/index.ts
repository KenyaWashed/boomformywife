// Blastopia art + renderer entry point. Everything is drawn procedurally (Canvas 2D).
import type { ArtAPI, CreateRenderer } from '../contracts';
import { createRendererImpl } from './renderer';
import { drawCatalogItem, drawCharacter, drawCoin, drawGem, drawLogo, drawMapThumb, drawPowerup, drawVipBadge } from './ui-art';

export const createRenderer: CreateRenderer = canvas => createRendererImpl(canvas);

/** ArtAPI plus an optional `text` on drawLogo so the working name can be swapped later. */
export interface ArtAPIExt extends ArtAPI {
  drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, timeMs?: number, text?: string): void;
}

export const art: ArtAPIExt = {
  drawCharacter,
  drawCatalogItem,
  drawPowerup,
  drawMapThumb,
  drawLogo,
  drawGem,
  drawCoin,
  drawVipBadge,
};

export { drawLogo };
