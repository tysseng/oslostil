import { POWERUPS, SHEET_CELL } from '../schedule';
import { ctx, loadImage, ready } from './draw';
import lightUrl from '../../assets/sprites/flexus-light.png';

const FLEXUS_LIGHT = loadImage(lightUrl);
const PADDING = 16;
const LIGHT_CELL = SHEET_CELL + PADDING * 2;

export function drawFlexusLight(x: number, base: number, t: number): void {
  if (!ready(FLEXUS_LIGHT)) return;
  const frame = Math.floor(t * POWERUPS.flexus.fps) % POWERUPS.flexus.frames;
  ctx.drawImage(FLEXUS_LIGHT, frame * LIGHT_CELL, 0, LIGHT_CELL, LIGHT_CELL,
    Math.round(x - SHEET_CELL / 2) - PADDING, Math.round(base) - SHEET_CELL - PADDING, LIGHT_CELL, LIGHT_CELL);
}
