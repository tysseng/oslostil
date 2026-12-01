import { NEON_STREET_PROPS, type NeonStreetPropKind } from '../schedule';
import { ctx, loadImage, ready } from './draw';
import lampUrl from '../../assets/sprites/neon-lamp-post.png';
import lampGlowUrl from '../../assets/sprites/neon-lamp-post-glow.png';
import benchUrl from '../../assets/sprites/neon-bench.png';
import benchGlowUrl from '../../assets/sprites/neon-bench-glow.png';
import shelterUrl from '../../assets/sprites/neon-tram-shelter.png';
import shelterGlowUrl from '../../assets/sprites/neon-tram-shelter-glow.png';
import shelterSignUrl from '../../assets/sprites/neon-tram-shelter-sign-light.png';
import bollardsUrl from '../../assets/sprites/neon-bollards.png';
import bollardsGlowUrl from '../../assets/sprites/neon-bollards-glow.png';
import trashcanUrl from '../../assets/sprites/neon-trashcan.png';
import trashcanGlowUrl from '../../assets/sprites/neon-trashcan-glow.png';
import trafikantenUrl from '../../assets/sprites/neon-trafikanten.png';
import trafikantenGlowUrl from '../../assets/sprites/neon-trafikanten-light.png';
import trafikantenFrontUrl from '../../assets/sprites/neon-trafikanten-front.png';

interface StreetPropImages { sprite: HTMLImageElement; glow: HTMLImageElement; sign?: HTMLImageElement; front?: HTMLImageElement }
export const NEON_STREET_PROP_IMAGES: Record<NeonStreetPropKind, StreetPropImages> = {
  neon_lamp_post: { sprite: loadImage(lampUrl), glow: loadImage(lampGlowUrl) },
  neon_bench: { sprite: loadImage(benchUrl), glow: loadImage(benchGlowUrl) },
  neon_tram_shelter: { sprite: loadImage(shelterUrl), glow: loadImage(shelterGlowUrl), sign: loadImage(shelterSignUrl) },
  neon_bollards: { sprite: loadImage(bollardsUrl), glow: loadImage(bollardsGlowUrl) },
  neon_trashcan: { sprite: loadImage(trashcanUrl), glow: loadImage(trashcanGlowUrl) },
  neon_trafikanten: { sprite: loadImage(trafikantenUrl), glow: loadImage(trafikantenGlowUrl), front: loadImage(trafikantenFrontUrl) },
};

export function drawNeonStreetProp(kind: NeonStreetPropKind, x: number, base: number): void {
  const { sprite, glow, sign, front } = NEON_STREET_PROP_IMAGES[kind];
  const { w, h, padding } = NEON_STREET_PROPS[kind];
  const left = Math.round(x - w / 2), top = Math.round(base - h);
  if (front) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
  }
  if (ready(glow)) ctx.drawImage(glow, left - padding, top - padding);
  if (ready(sprite)) ctx.drawImage(sprite, left, top);
  if (sign && ready(sign)) ctx.drawImage(sign, left - padding, top - padding);
  if (front && ready(front)) {
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(front, left - padding, top - padding);
  }
  if (front) ctx.restore();
}
