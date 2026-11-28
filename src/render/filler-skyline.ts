import { FILLER_SKYLINES, type FillerSkylineKind } from '../schedule';
import { ctx, loadImage, ready } from './draw';
import filler1Url from '../../assets/backgrounds/filler-skyline-1.png';
import filler2Url from '../../assets/backgrounds/filler-skyline-2.png';
import filler3Url from '../../assets/backgrounds/filler-skyline-3.png';

export const FILLER_SKYLINE_IMAGES: Record<FillerSkylineKind, HTMLImageElement> = {
  filler_skyline_1: loadImage(filler1Url),
  filler_skyline_2: loadImage(filler2Url),
  filler_skyline_3: loadImage(filler3Url),
};

export function drawFillerSkyline(kind: FillerSkylineKind, x: number, base: number): void {
  const asset = FILLER_SKYLINES[kind], image = FILLER_SKYLINE_IMAGES[kind];
  if (ready(image)) ctx.drawImage(image, Math.round(x - asset.w / 2), Math.round(base - asset.h));
}
