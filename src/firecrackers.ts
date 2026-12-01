import firecrackersJson from '../assets/sprites/firecrackers.json';
import firecrackersUrl from '../assets/sprites/firecrackers.png';
import firecrackersLightUrl from '../assets/sprites/firecrackers-light.png';
import { ctx, loadImage, ready } from './render/draw';

export const FIRECRACKERS = firecrackersJson;
export type FirecrackerKind = keyof typeof FIRECRACKERS.sprites;
export const FIRECRACKER_PICKUP_SPRITE = 'firecracker';
export const FIRECRACKER_SHEET = loadImage(firecrackersUrl);
export const FIRECRACKER_LIGHT_SHEET = loadImage(firecrackersLightUrl);
export const firecrackerMeta = (kind: FirecrackerKind) => FIRECRACKERS.sprites[kind];

export function drawFirecracker(kind: FirecrackerKind, x: number, y: number, age: number, scale = 1): void {
  const sp = firecrackerMeta(kind), [w, h] = FIRECRACKERS.cell;
  const frame = sp.loop ? Math.floor(age * sp.fps) % sp.frames : Math.floor(age * sp.fps);
  if (frame < 0 || frame >= sp.frames || !ready(FIRECRACKER_SHEET)) return;
  const anchor = kind === 'firecracker_throw' ? FIRECRACKERS.spin
    : kind === 'firecracker_blow' ? FIRECRACKERS.blast : [w / 2, h];
  const left = Math.round(x - anchor[0] * scale), top = Math.round(y - anchor[1] * scale);
  ctx.drawImage(FIRECRACKER_SHEET, frame * w, sp.row * h, w, h, left, top, w * scale, h * scale);
  if (sp.light && ready(FIRECRACKER_LIGHT_SHEET)) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(FIRECRACKER_LIGHT_SHEET, frame * w, sp.row * h, w, h, left, top, w * scale, h * scale);
    ctx.restore();
  }
}
