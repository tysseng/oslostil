// The teal T-bane map in the British Oslo sky, growing out from its bottom centre (timing: SKY_SUBWAY_MAP).
import map from '../../assets/backgrounds/subway-map.json';
import { GROUND, W } from '../config';
import { SKY_SUBWAY_MAP } from '../timeline';
import { RES, ctx, drawHiRes } from './draw';

/** the teal line along the front of the British Oslo street (oslo-classic-v2-buildings.png) */
const COLOUR = '#366969';
const ALPHA = 1;
/** soft glow around the tracks: colour and blur radius in game pixels */
const GLOW = 'rgba(96, 190, 180, 0.7)';
const GLOW_BLUR = 3;
/** size and position in game pixels, centred horizontally */
const WIDTH = 280;
const TOP = 8;

type Line = (typeof map.lines)[number];
const [VX, VY, VW, VH] = map.viewBox;
const HEIGHT = WIDTH * VH / VW;
const SCALE = WIDTH * RES / VW;

/** Arc-length span [from, to] of a line that is drawn at song time t. */
export function lineSpan(line: Line, t: number): [number, number] {
  const { start, end, lineFraction } = SKY_SUBWAY_MAP;
  const duration = (end - start) * (lineFraction[line.name] ?? 1);
  const reach = Math.max(line.origin, line.length - line.origin);
  const d = duration > 0 ? reach * Math.min(1, Math.max(0, (t - start) / duration)) : reach;
  return [Math.max(0, line.origin - d), Math.min(line.length, line.origin + d)];
}

function strokeSpan(c: CanvasRenderingContext2D, pts: number[][], from: number, to: number): void {
  if (to <= from) return;
  const at = (i: number, s: number): [number, number] => {
    const [ax, ay, as] = pts[i], [bx, by, bs] = pts[i + 1];
    const u = bs > as ? (s - as) / (bs - as) : 0;
    return [ax + (bx - ax) * u, ay + (by - ay) * u];
  };
  c.beginPath();
  for (let i = 0; i < pts.length - 1; i++) {
    const as = pts[i][2], bs = pts[i + 1][2];
    if (bs < from) continue;
    if (as > to) break;
    if (as <= from) c.moveTo(...at(i, from));
    c.lineTo(...(bs >= to ? at(i, to) : [pts[i + 1][0], pts[i + 1][1]] as [number, number]));
  }
  c.stroke();
}

let layer: CanvasRenderingContext2D | null = null;
let layerT = NaN;
const visibleBadges: Line['badges'] = [];

function render(t: number): CanvasRenderingContext2D {
  if (!layer) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(WIDTH * RES);
    canvas.height = Math.ceil(HEIGHT * RES);
    layer = canvas.getContext('2d')!;
  }
  const c = layer;
  if (layerT === t) return c;
  layerT = t;
  visibleBadges.length = 0;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.setTransform(SCALE, 0, 0, SCALE, -VX * SCALE, -VY * SCALE);
  c.strokeStyle = c.fillStyle = COLOUR;
  c.lineJoin = 'round';
  for (const line of map.lines) {
    const [from, to] = lineSpan(line, t);
    if (to <= from) continue;
    c.lineCap = 'butt';
    c.lineWidth = map.lineWidth;
    strokeSpan(c, line.points, from, to);
    c.lineCap = 'round';
    c.lineWidth = map.tickWidth;
    c.beginPath();
    for (const k of line.ticks) {
      if (k.s < from || k.s > to) continue;
      c.moveTo(k.x1, k.y1); c.lineTo(k.x2, k.y2);
    }
    c.stroke();
    for (const b of line.badges) {
      if (b.s < from || b.s > to) continue;
      c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, b.r); c.fill();
      visibleBadges.push(b);
    }
  }
  return c;
}

/** Badge numbers, drawn after the glowing map so they sit on top of their squares without a glow, filled with the
 * sky gradient so they read as the background showing through. */
function drawBadgeNumbers(sky: [string, string]): void {
  const k = WIDTH / VW;
  ctx.translate((W - WIDTH) / 2 - VX * k, TOP - VY * k);
  ctx.scale(k, k);
  // the gradient is in map units: the same span as the sky, screen top to GROUND
  const g = ctx.createLinearGradient(0, VY - TOP / k, 0, VY + (GROUND - TOP) / k);
  g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
  ctx.fillStyle = g;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const b of visibleBadges) {
    ctx.font = `700 ${b.size}px Helvetica, Arial, sans-serif`;
    ctx.fillText(b.text, b.tx, b.ty);
  }
}

/** `sky`: the scene's sky gradient colours (SKY in scenes.ts), used for the badge numbers */
export function drawSkySubwayMap(t: number, sky: [string, string]): void {
  const { start, fadeStart, fadeEnd } = SKY_SUBWAY_MAP;
  if (t < start || t >= fadeEnd) return;
  const fade = t <= fadeStart ? 1 : (fadeEnd - t) / (fadeEnd - fadeStart);
  const layerCtx = render(t);
  ctx.save();
  ctx.globalAlpha = ALPHA * fade;
  // shadowBlur is in canvas pixels, not affected by the game-pixel transform
  ctx.shadowColor = GLOW;
  ctx.shadowBlur = GLOW_BLUR * RES;
  drawHiRes(layerCtx.canvas, (W - WIDTH) / 2, TOP, WIDTH, HEIGHT);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  drawBadgeNumbers(sky);
  ctx.restore();
}
