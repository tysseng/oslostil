import carMeta from '../../assets/sprites/delorean/delorean.json';
import driverMeta from '../../assets/sprites/delorean/joakim.json';
import carUrl from '../../assets/sprites/delorean/delorean.png';
import carLightUrl from '../../assets/sprites/delorean/delorean-light.png';
import driverUrl from '../../assets/sprites/delorean/joakim.png';
import { GROUND, W } from '../config';
import { ctx, loadImage, ready } from './draw';

const car = loadImage(carUrl), carLight = loadImage(carLightUrl), driver = loadImage(driverUrl);
const [cellW, cellH] = carMeta.cell;
const layers = carMeta.sprites;
const anims = driverMeta.anims;

export const DELOREAN_LANDING = 2.8;
export const DELOREAN_X = W - cellW - 24;
const arrivalStart = 0.5;
const doorEnd = DELOREAN_LANDING + layers.layer_door.frames / layers.layer_door.fps;
const exitEnd = doorEnd + anims.exit.cols.length / anims.exit.fps;
const turnEnd = exitEnd + anims.turn.cols.length / anims.turn.fps;

/** The entire sequence is a function of celebration time, including on the score screen. */
export function deloreanPose(elapsed: number): {
  x: number; lift: number; wheels: number; door: number; driver: number;
} {
  const t = Math.max(0, elapsed);
  const u = Math.min(1, Math.max(0, (t - arrivalStart) / (DELOREAN_LANDING - arrivalStart)));
  const eased = 1 - (1 - u) ** 3;
  const x = W + 16 + (DELOREAN_X - W - 16) * eased;
  const lift = 42 * (1 - eased) + 300 * u * (1 - u) ** 2;
  const wheels = Math.max(0, layers.layer_wheels.frames - 1
    - Math.floor(Math.max(0, t - (DELOREAN_LANDING - 1)) * layers.layer_wheels.fps));
  const door = Math.min(layers.layer_door.frames - 1,
    Math.floor(Math.max(0, t - DELOREAN_LANDING) * layers.layer_door.fps));
  const column = (anim: typeof anims.exit, age: number, loop = false): number => {
    const frame = Math.floor(Math.max(0, age) * anim.fps);
    return anim.cols[loop ? frame % anim.cols.length : Math.min(frame, anim.cols.length - 1)];
  };
  const driverCol = t < doorEnd ? anims.sit.cols[0]
    : t < exitEnd ? column(anims.exit, t - doorEnd)
      : t < turnEnd ? column(anims.turn, t - exitEnd)
        : column(anims.wave, t - turnEnd, true);
  return { x, lift, wheels, door, driver: driverCol };
}

export function drawDelorean(elapsed: number): void {
  if (!ready(car)) return;
  const pose = deloreanPose(elapsed);
  const x = Math.round(pose.x), y = Math.round(GROUND - cellH - pose.lift);
  const layer = (row: number, col: number) =>
    ctx.drawImage(car, col * cellW, row * cellH, cellW, cellH, x, y, cellW, cellH);
  layer(layers.layer_wells.row, 0);
  layer(layers.layer_wheels.row, pose.wheels);
  if (ready(carLight)) {
    const pad = carMeta.light.pad, lightW = cellW + 2 * pad, lightH = cellH + 2 * pad;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(carLight, pose.wheels * lightW, layers.layer_wheels.row * lightH, lightW, lightH,
      x - pad, y - pad, lightW, lightH);
    ctx.restore();
  }
  layer(layers.layer_body.row, pose.door > 0 ? 1 : 0);
  // The closed door hides the seated driver; the supplied open-door frames are already clipped.
  if (pose.door > 0 && ready(driver)) {
    ctx.drawImage(driver, pose.driver * cellW, driverMeta.row * cellH, cellW, cellH, x, y, cellW, cellH);
  }
  layer(layers.layer_door.row, pose.door);
}
