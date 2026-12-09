// The teal T-bane map in the British Oslo sky, growing out from its bottom centre (timing: SKY_SUBWAY_MAP).
// Rasterised as a bitmap with one cell per game pixel, blitted unsmoothed so the RES× game canvas upscales it to
// crisp square pixels like the rest of the pixel art:
//  - the straight runs of the map (all at 0°, 45° or 90°) are moved onto pixel centres, so they become one pixel
//    per row or column and 45° runs a clean diagonal staircase; the curves between them bend along
//  - lines are a solid 1 px path without L-shaped corners; curves get half-strength anti-aliasing pixels
//  - ticks are 1 px nubs, end badges square blocks with a 3 × 5 pixel-font number
import map from '../../assets/backgrounds/subway-map.json';
import { GROUND, W } from '../config';
import { SKY_SUBWAY_MAP } from '../timeline';
import { RES, ctx } from './draw';

/** the teal line along the front of the British Oslo street (oslo-classic-v2-buildings.png) */
const COLOUR = '#366969';
const ALPHA = 1;
/** opacity of the anti-aliasing pixels along curves, and the coverage a cell needs to get one */
const AA_ALPHA = 0.45;
const AA_MIN = 0.4;
/** soft glow around the tracks: colour and blur radius in game pixels */
const GLOW = 'rgba(96, 190, 180, 0.7)';
const GLOW_BLUR = 3;
/** size and position in game pixels, centred horizontally */
const WIDTH = 280;
const TOP = 8;
/** badge block size in game pixels, fits a 3 × 5 digit with a 2 px / 1 px margin */
const BADGE = 7;
/** segments longer than this (map units) are straight runs; shorter ones are flattened curves */
const STRAIGHT = 10;

type Line = (typeof map.lines)[number];
type Badge = Line['badges'][number];
/** cell-space x, y (cell (i, j) spans [i, i + 1) × [j, j + 1)) and the map arc length */
type Point = [number, number, number];
const [VX, VY, VW, VH] = map.viewBox;
const K = WIDTH / VW;
const GW = WIDTH + BADGE, GH = Math.ceil(WIDTH * VH / VW) + BADGE;
const LEFT = Math.round((W - WIDTH) / 2);

/** 3 × 5 pixel digits, rows top to bottom, bit 2 = left column */
const DIGITS: Record<string, number[]> = {
  0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1],
  5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7],
};

/** Arc-length span [from, to] of a line that is drawn at song time t. */
export function lineSpan(line: Line, t: number): [number, number] {
  const { start, end, lineFraction } = SKY_SUBWAY_MAP;
  const duration = (end - start) * (lineFraction[line.name] ?? 1);
  const reach = Math.max(line.origin, line.length - line.origin);
  const d = duration > 0 ? reach * Math.min(1, Math.max(0, (t - start) / duration)) : reach;
  return [Math.max(0, line.origin - d), Math.min(line.length, line.origin + d)];
}

const toCells = (points: number[][]): Point[] => points.map(([x, y, s]): Point => [(x - VX) * K, (y - VY) * K, s]);

/** A straight run as a direction and an offset that is a whole number when the run goes through cell centres:
 * horizontal runs by row, vertical ones by column, 45° ones by c in y = ±x + c. */
function runOf([ax, ay]: Point, [bx, by]: Point): [string, number] {
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dy) < 1e-6) return ['-', ay - 0.5];
  if (Math.abs(dx) < 1e-6) return ['|', ax - 0.5];
  const sign = Math.sign(dx * dy);
  return [sign > 0 ? '\\' : '/', ay - sign * ax];
}

/** Whole-number offset for every straight run (keyed by direction and offset). Runs of the same direction are
 * snapped together: parallel runs closer than 2.5 px form a group that is spread to at least 2 px apart, so
 * neighbouring tracks never touch, and the group is then moved back to sit as close as it can to the map. */
const snapped = new Map<string, number>();
{
  const offsets = new Map<string, Set<number>>();
  for (const line of map.lines) {
    const pts = toCells(line.points);
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1][2] - pts[i][2] <= STRAIGHT) continue;
      const [dir, v] = runOf(pts[i], pts[i + 1]);
      if (!offsets.has(dir)) offsets.set(dir, new Set());
      offsets.get(dir)!.add(v);
    }
  }
  for (const [dir, set] of offsets) {
    const sorted = [...set].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length;) {
      const group = [sorted[i]];
      while (++i < sorted.length && sorted[i] - group[group.length - 1] < 2.5) group.push(sorted[i]);
      const rows: number[] = [];
      for (const v of group) rows.push(Math.max(Math.round(v), rows.length ? rows[rows.length - 1] + 2 : -Infinity));
      const back = Math.round(group.reduce((sum, v, k) => sum + rows[k] - v, 0) / group.length);
      group.forEach((v, k) => snapped.set(`${dir}${v}`, rows[k] - back));
    }
  }
}

/** The line in cell space with every straight run moved onto pixel centres (see `snapped`): horizontal and
 * vertical runs to the middle of a row or column, 45° runs to a diagonal through cell centres. Points in between
 * (the curves) are moved by the shifts of the runs on either side, blended by arc length. */
function snapLine(points: number[][]): Point[] {
  const pts = toCells(points);
  const shift: ([number, number] | undefined)[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i + 1][2] - pts[i][2] <= STRAIGHT) continue;
    const [dir, v] = runOf(pts[i], pts[i + 1]);
    const move = snapped.get(`${dir}${v}`)! - v;
    const d: [number, number] = dir === '|' ? [move, 0] : [0, move];
    shift[i] ??= d;
    shift[i + 1] = d;
  }
  const known = shift.flatMap((d, i) => (d ? [i] : []));
  return pts.map(([x, y, s], i) => {
    let d = shift[i];
    if (!d) {
      const next = known.find(k => k > i);
      const prev = next === undefined ? known[known.length - 1] : known[known.indexOf(next) - 1];
      if (prev === undefined || next === undefined) d = shift[prev ?? next!] ?? [0, 0];
      else {
        const u = (s - pts[prev][2]) / (pts[next][2] - pts[prev][2]);
        const [px, py] = shift[prev]!, [nx, ny] = shift[next]!;
        d = [px + (nx - px) * u, py + (ny - py) * u];
      }
    }
    return [x + d[0], y + d[1], s];
  });
}

const lines = map.lines.map(line => ({ line, pts: snapLine(line.points) }));

function pointAt(pts: Point[], s: number): [number, number] {
  const i = Math.max(0, pts.findIndex(p => p[2] >= s) - 1);
  const [ax, ay, as] = pts[i], [bx, by, bs] = pts[Math.min(i + 1, pts.length - 1)];
  const u = bs > as ? Math.min(1, Math.max(0, (s - as) / (bs - as))) : 0;
  return [ax + (bx - ax) * u, ay + (by - ay) * u];
}

/** 0: empty, 1: anti-aliasing, 2: solid */
const cells = new Uint8Array(GW * GH);
const coverage = new Float32Array(GW * GH);

function plot(x: number, y: number): void {
  if (x >= 0 && y >= 0 && x < GW && y < GH) cells[y * GW + x] = 2;
}

/** Cells of a line from (x0, y0) to (x1, y1), excluding the first. */
function bresenham(x0: number, y0: number, x1: number, y1: number, out: number[][]): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (x0 !== x1 || y0 !== y1) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
    out.push([x0, y0]);
  }
}

/** Raise the coverage of the cells around a curve segment: 1 on it, falling to 0 one pixel away. */
function cover(ax: number, ay: number, bx: number, by: number): void {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  for (let y = Math.floor(Math.min(ay, by)) - 1; y <= Math.floor(Math.max(ay, by)) + 1; y++) {
    for (let x = Math.floor(Math.min(ax, bx)) - 1; x <= Math.floor(Math.max(ax, bx)) + 1; x++) {
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      const cx = x + 0.5, cy = y + 0.5;
      const u = l2 > 0 ? Math.min(1, Math.max(0, ((cx - ax) * dx + (cy - ay) * dy) / l2)) : 0;
      const c = 1 - Math.hypot(ax + dx * u - cx, ay + dy * u - cy);
      if (c > coverage[y * GW + x]) coverage[y * GW + x] = c;
    }
  }
}

/** Plot the part of a line between arc lengths from and to: a solid 1 px path, plus coverage along the curves. */
function plotSpan(pts: Point[], from: number, to: number): void {
  if (to <= from) return;
  const path: number[][] = [];
  const visit = ([x, y]: [number, number]): void => {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (!path.length) path.push([cx, cy]);
    else bresenham(path[path.length - 1][0], path[path.length - 1][1], cx, cy, path);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const as = pts[i][2], bs = pts[i + 1][2];
    if (bs < from) continue;
    if (as > to) break;
    const a = as <= from ? pointAt(pts, from) : [pts[i][0], pts[i][1]] as [number, number];
    const b = bs >= to ? pointAt(pts, to) : [pts[i + 1][0], pts[i + 1][1]] as [number, number];
    if (as <= from) visit(a);
    visit(b);
    if (bs - as <= STRAIGHT) cover(a[0], a[1], b[0], b[1]);
  }
  // drop the inner cell of every L-shaped corner, so steps are one pixel per row/column
  for (let i = 0; i < path.length; i++) {
    const p = path[i - 1], n = path[i + 1];
    if (!p || !n || Math.abs(p[0] - n[0]) !== 1 || Math.abs(p[1] - n[1]) !== 1) {
      plot(path[i][0], path[i][1]);
      continue;
    }
    plot(n[0], n[1]);
    i++;
  }
}

/** Top-left cell of every badge, vertically centred on the row where its line ends. Badges side by side at a line
 * end are closer than BADGE + 1, so the one further from the map's centre is pushed outwards to keep a 1 px gap. */
const badgeCells = new Map<Badge, [number, number]>();
{
  const centre = (b: Badge): number => b.x + b.w / 2;
  const all = lines.flatMap(({ line, pts }) => line.badges.map(b => ({ b, pts })))
    .sort((a, b) => Math.abs(centre(a.b) - VX - VW / 2) - Math.abs(centre(b.b) - VX - VW / 2));
  for (const { b, pts } of all) {
    let x = Math.round((centre(b) - VX) * K - BADGE / 2);
    let y = Math.floor(pointAt(pts, b.s)[1]) - (BADGE - 1) / 2;
    const outwards = centre(b) < VX + VW / 2 ? -1 : 1;
    for (const [ox, oy] of badgeCells.values()) {
      if (Math.abs(oy - y) <= BADGE && Math.abs(ox - x) <= BADGE) { x = ox + outwards * (BADGE + 1); y = oy; }
    }
    badgeCells.set(b, [x, y]);
  }
}
const badgeLeftTop = (b: Badge): [number, number] => badgeCells.get(b)!;

function plotBadge(b: Badge): void {
  const [x0, y0] = badgeLeftTop(b);
  for (let y = 0; y < BADGE; y++) for (let x = 0; x < BADGE; x++) plot(x0 + x, y0 + y);
}

/** A station tick: a 1 px nub sticking out of the line, in its direction rounded to the nearest 45°. */
function plotTick(pts: Point[], k: Line['ticks'][number]): void {
  const [x, y] = pointAt(pts, k.s);
  const a = Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) / (Math.PI / 4)) * (Math.PI / 4);
  plot(Math.floor(x) + Math.round(Math.cos(a)), Math.floor(y) + Math.round(Math.sin(a)));
}

let layer: CanvasRenderingContext2D | null = null;
let layerT = NaN;
const visibleBadges: Badge[] = [];

function fillCells(c: CanvasRenderingContext2D, value: number): void {
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      if (cells[y * GW + x] !== value) continue;
      const run = x;
      while (x < GW && cells[y * GW + x] === value) x++;
      c.fillRect(run, y, x - run, 1);
    }
  }
}

function render(t: number): CanvasRenderingContext2D {
  if (!layer) {
    const canvas = document.createElement('canvas');
    canvas.width = GW;
    canvas.height = GH;
    layer = canvas.getContext('2d')!;
  }
  if (layerT === t) return layer;
  layerT = t;
  visibleBadges.length = 0;
  cells.fill(0);
  coverage.fill(0);
  for (const { line, pts } of lines) {
    const [from, to] = lineSpan(line, t);
    if (to <= from) continue;
    plotSpan(pts, from, to);
    for (const k of line.ticks) if (k.s >= from && k.s <= to) plotTick(pts, k);
    for (const b of line.badges) {
      if (b.s < from || b.s > to) continue;
      plotBadge(b);
      visibleBadges.push(b);
    }
  }
  for (let i = 0; i < cells.length; i++) if (!cells[i] && coverage[i] >= AA_MIN) cells[i] = 1;
  layer.clearRect(0, 0, GW, GH);
  layer.fillStyle = COLOUR;
  fillCells(layer, 2);
  layer.globalAlpha = AA_ALPHA;
  fillCells(layer, 1);
  layer.globalAlpha = 1;
  return layer;
}

/** Badge numbers in the pixel font, drawn after the glowing map so they sit on top of their blocks without a glow,
 * filled with the sky gradient so they read as the background showing through. */
function drawBadgeNumbers(sky: [string, string]): void {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
  ctx.fillStyle = g;
  for (const b of visibleBadges) {
    const [bx, by] = badgeLeftTop(b);
    let x = LEFT + bx + Math.floor((BADGE - (b.text.length * 4 - 1)) / 2);
    const y = TOP + by + Math.floor((BADGE - 5) / 2);
    for (const ch of b.text) {
      DIGITS[ch]?.forEach((bits, r) => {
        for (let c = 0; c < 3; c++) if (bits & (4 >> c)) ctx.fillRect(x + c, y + r, 1, 1);
      });
      x += 4;
    }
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
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layerCtx.canvas, LEFT, TOP);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  drawBadgeNumbers(sky);
  ctx.restore();
}
