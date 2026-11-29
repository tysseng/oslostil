import { VICE, type ViceKind } from '../schedule';
import type { Enemy } from '../state';
import { viceColumn } from '../vice';
import { ctx, loadImage, ready } from './draw';
import throwerUrl from '../../assets/sprites/vice-thrower.png';
import scooterUrl from '../../assets/sprites/vice-scooter.png';
import lightUrl from '../../assets/sprites/vice-scooter-light.png';
import suitcaseUrl from '../../assets/sprites/suitcase-fly.png';

export const VICE_IMAGES = {
  vice_thrower: loadImage(throwerUrl),
  vice_scooter: loadImage(scooterUrl),
  suitcase_fly: loadImage(suitcaseUrl),
};
export const SCOOTER_LIGHT = loadImage(lightUrl);

export function drawVice(kind: ViceKind, e: Enemy, x: number, y: number, t: number, light = false): void {
  const img = light ? SCOOTER_LIGHT : VICE_IMAGES[kind];
  if (!ready(img) || (light && kind !== 'vice_scooter')) return;
  const sp = VICE[kind], [w, h] = sp.cell;
  const left = Math.round(x - w / 2);
  const top = Math.round(y - (kind === 'vice_thrower' ? h - 1 : kind === 'suitcase_fly' ? sp.h / 2 + h / 2 : h));
  const col = viceColumn(kind, e, t);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (light) {
    const { lightCell: [lw, lh], lightPad } = VICE.vice_scooter;
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(img, col * lw, 0, lw, lh, left - lightPad, top - lightPad, lw, lh);
  } else ctx.drawImage(img, col * w, 0, w, h, left, top, w, h);
  ctx.restore();
}
