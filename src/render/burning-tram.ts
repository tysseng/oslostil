import { BURNING_TRAM } from '../schedule';
import { ctx, horizontalBounds, loadImage, ready } from './draw';
import burningTramUrl from '../../assets/vehicles/pixel/tram-tokyo-burning.png';
import burningTramFlamesUrl from '../../assets/vehicles/pixel/tram-tokyo-burning-flames.png';
import burningTramGlowUrl from '../../assets/vehicles/pixel/tram-tokyo-burning-glow.png';
import fireUrl from '../../assets/sprites/fire.png';
import fireMeta from '../../assets/sprites/fire.json';

const BODY = loadImage(burningTramUrl);
const FLAMES = loadImage(burningTramFlamesUrl);
const GLOW = loadImage(burningTramGlowUrl);
const FIRE = loadImage(fireUrl);

export function drawBurningTram(x: number, base: number, t: number, phase = 0): void {
  if (!ready(BODY)) return;
  const { w, h, flames: fl, glow: gl } = BURNING_TRAM;
  const left = Math.round(x - w / 2), top = Math.round(base - h);
  const bounds = horizontalBounds();
  if (left > bounds.right + 40 || left + w < bounds.left - 40) return;
  const frame = (Math.floor(t * fl.fps) + phase * 3) % fl.frames;
  ctx.drawImage(BODY, left, top);
  if (ready(FLAMES)) ctx.drawImage(FLAMES, 0, frame * fl.cell[1], fl.cell[0], fl.cell[1], left, top - fl.top, fl.cell[0], fl.cell[1]);
  if (ready(GLOW)) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(GLOW, 0, frame * gl.cell[1], gl.cell[0], gl.cell[1], left - gl.padding, top - gl.top - gl.padding, gl.cell[0], gl.cell[1]);
    ctx.restore();
  }
  if (!ready(FIRE)) return;
  BURNING_TRAM.smoke.forEach(([sx, sy], j) => {
    for (let n = 0; n < 2; n++) {
      const life = (t * 0.6 + j * 0.37 + n * 0.5 + phase * 0.13) % 1;
      const sp = fireMeta.sprites.smoke, c = fireMeta.cell, frame = Math.min(sp.frames - 1, Math.floor(life * sp.frames));
      ctx.drawImage(FIRE, frame * c, sp.row * c, c, c, Math.round(left + sx - c / 2 + life * 10), Math.round(top + sy - c + 6 - life * 26), c, c);
    }
  });
}
