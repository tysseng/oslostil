import { NEON_LIGHTHOUSE } from '../schedule';
import { ctx, loadImage, ready } from './draw';
import beamUrl from '../../assets/sprites/neon-lighthouse-beam.png';
import lightUrl from '../../assets/sprites/neon-lighthouse-light.png';
import spriteUrl from '../../assets/sprites/neon-lighthouse.png';

export const NEON_LIGHTHOUSE_IMAGES = {
  sprite: loadImage(spriteUrl),
  light: loadImage(lightUrl),
  beam: loadImage(beamUrl),
};

export function drawNeonLighthouse(x: number, base: number): void {
  const { w, h, pad } = NEON_LIGHTHOUSE;
  const left = Math.round(x - w / 2), top = Math.round(base - h);
  if (ready(NEON_LIGHTHOUSE_IMAGES.light)) ctx.drawImage(NEON_LIGHTHOUSE_IMAGES.light, left - pad, top - pad);
  if (ready(NEON_LIGHTHOUSE_IMAGES.sprite)) ctx.drawImage(NEON_LIGHTHOUSE_IMAGES.sprite, left, top);
}

export function drawNeonLighthouseBeam(x: number, base: number, t: number): void {
  const { beam, lamp, w, h } = NEON_LIGHTHOUSE, image = NEON_LIGHTHOUSE_IMAGES.beam;
  if (!ready(image)) return;
  const frame = Math.floor(t * beam.fps) % beam.frames;
  const centerX = Math.round(x - w / 2 + lamp[0]), centerY = Math.round(base - h + lamp[1]);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(image, frame * beam.w, 0, beam.w, beam.h,
    centerX - Math.floor(beam.w / 2), centerY - Math.floor(beam.h / 2), beam.w, beam.h);
  ctx.restore();
}
