import { SKYLINES, type SkylineKind } from '../schedule';
import { ctx, loadImage, ready } from './draw';
import silhouetteUrl from '../../assets/backgrounds/barcode-skyline.png';
import windowsUrl from '../../assets/backgrounds/barcode-skyline-windows.png';
import windowsLightUrl from '../../assets/backgrounds/barcode-skyline-windows-light.png';
import plazaUrl from '../../assets/backgrounds/plaza-skyline.png';
import plazaWindowsUrl from '../../assets/backgrounds/plaza-skyline-windows.png';
import plazaLightUrl from '../../assets/backgrounds/plaza-skyline-windows-light.png';
import townhallUrl from '../../assets/backgrounds/radhuset-skyline.png';
import townhallWindowsUrl from '../../assets/backgrounds/radhuset-skyline-windows.png';
import townhallLightUrl from '../../assets/backgrounds/radhuset-skyline-windows-light.png';
import postgiroUrl from '../../assets/backgrounds/postgiro-skyline.png';
import postgiroWindowsUrl from '../../assets/backgrounds/postgiro-skyline-windows.png';
import postgiroLightUrl from '../../assets/backgrounds/postgiro-skyline-windows-light.png';
import postgiroPupilUrl from '../../assets/backgrounds/postgiro-skyline-pupil.png';

export const POSTGIRO_PUPIL = loadImage(postgiroPupilUrl);

export const BARCODE_IMAGES = {
  silhouette: loadImage(silhouetteUrl),
  windows: loadImage(windowsUrl),
  light: loadImage(windowsLightUrl),
};

export const SKYLINE_IMAGES = {
  barcode_skyline: BARCODE_IMAGES,
  plaza_skyline: { silhouette: loadImage(plazaUrl), windows: loadImage(plazaWindowsUrl), light: loadImage(plazaLightUrl) },
  townhall_skyline: { silhouette: loadImage(townhallUrl), windows: loadImage(townhallWindowsUrl), light: loadImage(townhallLightUrl) },
  postgiro_skyline: { silhouette: loadImage(postgiroUrl), windows: loadImage(postgiroWindowsUrl), light: loadImage(postgiroLightUrl) },
} satisfies Record<SkylineKind, typeof BARCODE_IMAGES>;

export function drawSkyline(kind: SkylineKind, x: number, base: number, player?: { x: number; y: number }): void {
  const asset = SKYLINES[kind];
  const left = Math.round(x - asset.w / 2), top = Math.round(base - asset.h);
  const { silhouette, windows, light } = SKYLINE_IMAGES[kind];
  if (ready(silhouette)) ctx.drawImage(silhouette, left, top);
  if (ready(light)) {
    const { padding } = asset.windows.light;
    ctx.drawImage(light, left - padding, top - padding);
  }

  if (ready(windows)) ctx.drawImage(windows, left, top);
  if (kind === 'postgiro_skyline' && ready(POSTGIRO_PUPIL)) {
    const { eyes } = SKYLINES.postgiro_skyline;
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    for (const [cx, cy] of eyes.centres) {
      const dx = player ? player.x - (left + cx) : 0;
      const dy = player ? player.y - (top + cy) : 0;
      const distance = Math.hypot(dx, dy);
      const scale = distance > 0 ? Math.min(1, eyes.travel / distance) : 0;
      ctx.drawImage(POSTGIRO_PUPIL,
        left + cx - eyes.pupil.w / 2 + Math.round(dx * scale),
        top + cy - eyes.pupil.h / 2 + Math.round(dy * scale));
    }
    ctx.imageSmoothingEnabled = smoothing;
  }
}

export function drawBarcode(x: number, base: number): void {
  drawSkyline('barcode_skyline', x, base);
}
