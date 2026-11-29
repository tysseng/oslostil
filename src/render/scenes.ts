// Scrolling backgrounds, one per part of the story.
import { BACKGROUND_BUILDING_LIFT, GROUND, H, W, barT, rng } from '../config';
import { COLOR_T, MACHINES_T, SECTIONS, sectionAt, STATION_ROOF_PARALLAX, STATION_VX, VICTORIA_WAKE_T, machineCenter, platformMachines, subwayNose, subwayTaggerX, TAGGER_RUN, TAGGER_SPRAY, type SceneName } from '../timeline';
import trainGreenUrl from '../../assets/vehicles/pixel/local-train-green.png';
import trainGreenLightUrl from '../../assets/vehicles/pixel/local-train-green-light.png';
import trainGreenMeta from '../../assets/vehicles/pixel/local-train-green.json';
import trainTomatoUrl from '../../assets/vehicles/pixel/local-train-tomato-soup.png';
import trainTomatoLightUrl from '../../assets/vehicles/pixel/local-train-tomato-soup-light.png';
import trainTomatoGlowUrl from '../../assets/vehicles/pixel/local-train-tomato-soup-glow.png';
import trainTomatoMeta from '../../assets/vehicles/pixel/local-train-tomato-soup.json';
import airportExpressUrl from '../../assets/vehicles/hires/airport-express.png';
import subwayUrl from '../../assets/vehicles/pixel/subway-new.png';
import subwayGlowUrl from '../../assets/vehicles/pixel/subway-new-glow.png';
import subwayMeta from '../../assets/vehicles/pixel/subway-new.json';
import busGreenUrl from '../../assets/vehicles/pixel/bus-green.png';
import busGreenMeta from '../../assets/vehicles/pixel/bus-green.json';
import busRedUrl from '../../assets/vehicles/pixel/bus-red.png';
import busRedMeta from '../../assets/vehicles/pixel/bus-red.json';
import busRedLeftUrl from '../../assets/vehicles/pixel/bus-red-left.png';
import busRedLeftLightUrl from '../../assets/vehicles/pixel/bus-red-left-light.png';
import busRedLeftMeta from '../../assets/vehicles/pixel/bus-red-left.json';
import tokyoStreetUrl from '../../assets/backgrounds/tokyoslo-buildings.png';
import tokyoFarUrl from '../../assets/backgrounds/tokyoslo-far.png';
import classicStreetUrl from '../../assets/backgrounds/oslo-classic-buildings.png';
import tokyoStreetV2Url from '../../assets/backgrounds/tokyoslo-v2-buildings.png';
import burningTramUrl from '../../assets/vehicles/hires/tram-burning.png';
import burningTram from '../../assets/vehicles/hires/tram-burning.json';
import fireUrl from '../../assets/sprites/fire.png';
import fireMeta from '../../assets/sprites/fire.json';
import sunUrl from '../../assets/backgrounds/sun.png';
import sunLightUrl from '../../assets/backgrounds/sun-light.png';
import sunBossUrl from '../../assets/backgrounds/sun-boss.png';
import sunBossLightUrl from '../../assets/backgrounds/sun-boss-light.png';
import sunMeta from '../../assets/backgrounds/sun.json';
import { HIRES_PPM, R, ctx, drawToContext, drawVehicle, horizontalBounds, loadImage, meta, ready, text } from './draw';
import { drawEnemy, drawPlatformMachine, drawTomatoTrain } from './sprites';
import { createEnemy, enemyX, type Enemy } from '../state';
import { TRAIN_WHEEL_OFFSET } from '../schedule';
import { ENTRANCE_SPRITE_WIDTH, stationEntryX } from '../valkyrien';

export const SKY: Record<SceneName, [string, string]> = {
  station: ['#0b1030', '#26305e'], glitch: ['#170a2e', '#3c1a5c'], neon: ['#12002b', '#5b0f6e'], map: ['#06222b', '#0f5c5a'],
  map2: ['#2a0610', '#7a1430'], chaos: ['#2a0700', '#a33a06'], boss: ['#160012', '#5a0d2d'],
};
const GROUND_COLOR: Record<SceneName, string> = {
  station: '#2b2f45', glitch: '#2b1f45', neon: '#160022', boss: '#160012', map: '#0a2e33', map2: '#330a14', chaos: '#2a1206',
};
// Temporarily hidden while composing the placeable Barcode silhouette.
const SHOW_GENERATED_NEON_SKYLINE = false;
// Trains passing through Sandvika stasjon. The green and the tomato soup local trains are pixel sprites
// (tools/vehicles/pixel_trains.py, 1 image px = 1 game px at TRAIN_PPM), drawn unsmoothed at whole game px with
// their lamp light layer (`screen`); the tomato soup train also has a window glow layer (`screen`, drawn first).
// The airport express is still the hi-res master (100 px per metre), trimmed and drawn smoothly at TRAIN_PPM.
const TRAIN_GREEN = loadImage(trainGreenUrl);
const TRAIN_GREEN_LIGHT = loadImage(trainGreenLightUrl);
const TRAIN_TOMATO = loadImage(trainTomatoUrl);
const TRAIN_TOMATO_LIGHT = loadImage(trainTomatoLightUrl);
const TRAIN_TOMATO_GLOW = loadImage(trainTomatoGlowUrl);
const AIRPORT_EXPRESS = loadImage(airportExpressUrl);
/** game px per metre for the trains: a bit taller than before (8) but lower than the buses (BUS_PPM) */
const TRAIN_PPM = 10;
/** The wheel tops are level with the platform surface; the platform edge hides the wheels. */
/** Screen x of the train's left end at time t, or null when it isn't running. */
type TrainPath = (t: number, width: number) => number | null;
/** A pixel train: its size in game px (from its json), its light layer and an optional window glow layer,
 * each padded `pad` px on every side. */
interface PixelTrain { w: number; h: number; light: HTMLImageElement; glow?: HTMLImageElement; pad: number }
interface TrainRun { img: HTMLImageElement; path: TrainPath; pixel?: PixelTrain }

/** Constant screen speed: at x0 at time t0, moving vx px/s (negative = towards the left). */
const passing = (t0: number, x0: number, vx: number): TrainPath => (t) => (t < t0 ? null : x0 + vx * (t - t0));

/**
 * Verse 1: the tomato soup train overtakes the girls, brakes, stops with its nose by the three machines,
 * then stands still at the platform – so it drifts off to the left with the station.
 * Worked out in the station's frame (where the machines are fixed), then converted to screen x.
 */
const STOP_T = MACHINES_T + 2.5;   // stands still from here (machines mid-screen)
const BRAKE = 5;                   // seconds of braking
const APPROACH = 150;              // px/s relative to the station before braking
const NOSE_STOP = W + 40 - 12;     // station-frame x where the nose stops: just before the machines
const stoppingTrain: TrainPath = (t, width) => {
  const before = STOP_T - t;
  let nose: number;
  if (before <= 0) nose = NOSE_STOP;
  else if (before <= BRAKE) nose = NOSE_STOP - (APPROACH * before * before) / (2 * BRAKE); // constant deceleration
  else nose = NOSE_STOP - (APPROACH * BRAKE) / 2 - APPROACH * (before - BRAKE);
  const x = nose - width - (t - MACHINES_T) * STATION_VX; // station frame → screen
  return t < barT(9) || t > barT(20) ? null : x;
};

const TRAIN_RUNS: TrainRun[] = [
  { img: TRAIN_TOMATO, path: stoppingTrain,                          // verse 1: arrives from the left, brakes, stops by the machines
    pixel: { w: trainTomatoMeta.w, h: trainTomatoMeta.h, light: TRAIN_TOMATO_LIGHT, glow: TRAIN_TOMATO_GLOW, pad: trainTomatoMeta.light.padding } },
  { img: AIRPORT_EXPRESS, path: passing(41.0, W + 10, -620) },       // after the machines: whisks past right to left
  { img: TRAIN_GREEN, path: passing(barT(26) + 0.5, W + 10, -210),    // pre-chorus 1: arrives from the right
    pixel: { w: trainGreenMeta.w, h: trainGreenMeta.h, light: TRAIN_GREEN_LIGHT, pad: trainGreenMeta.light.padding } },
];

/**
 * Level 4 (bar 42, «LANGUAGE CHANGED»): a 3-car T-bane train arrives from the left and comes to a stop.
 * Worked out in the frame of the map background (it rests at SUBWAY.rest px/s to the left on screen):
 * it comes in at `approach` px/s, brakes evenly for `brake` s and then stands still, drifting off with the city.
 * The nose peaks just inside the right edge.
 */
// Pixel sprite (tools/vehicles/pixel_subways.py, 1 image px = 1 game px at TRAIN_PPM), drawn unsmoothed at whole
// game px, then its window glow (`screen`) right after it, behind the girls.
const SUBWAY_IMG = loadImage(subwayUrl);
const SUBWAY_GLOW = loadImage(subwayGlowUrl);
function drawSubway(t: number, bx: number, taggerStoppedAt?: number): void {
  if (t < barT(42) - 0.5 || !ready(SUBWAY_IMG)) return;
  const nose = subwayNose(t);
  const w = subwayMeta.w;
  const left = Math.round(nose - w), top = Math.round(GROUND + TRAIN_WHEEL_OFFSET) - subwayMeta.h; // the ground strip covers the wheels
  drawShadedVehicle(() => ctx.drawImage(SUBWAY_IMG, left, top), bx, 100, subwayLamps(t, bx));
  if (ready(SUBWAY_GLOW)) {
    const pad = subwayMeta.glow.padding;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(SUBWAY_GLOW, left - pad, top - pad);
    ctx.restore();
  }
  const paintTime = Math.min(t, taggerStoppedAt ?? t) - TAGGER_SPRAY, target = nose - 70;
  if (paintTime >= 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(nose - w, GROUND - 26, w - 24, 24);
    ctx.clip();
    for (let i = 0; i < 5; i++) {
      const progress = Math.max(0, Math.min(1, (paintTime - i * 0.18) / 0.18));
      if (!progress) continue;
      const x = target - 24 + i * 5, y = GROUND - 24 + (i % 2) * 3;
      R(x, y, 3, 16 * progress, '#ff2bd6');
      if (progress === 1) R(x + 1, y + 15, 1, 3 + i % 3, '#d51ca5');
    }
    ctx.restore();
  }
  const x = subwayTaggerX(t);
  if (x !== null && taggerStoppedAt === undefined) {
    const tagger = createEnemy({ type: t >= TAGGER_SPRAY ? 'tagger_spray' : 'tagger', arr: TAGGER_RUN - 1 });
    drawEnemy(tagger, x, t);
  }
}

let vehicleLightLayers: { vehicle: HTMLCanvasElement; mask: HTMLCanvasElement } | undefined;

function drawVehicleLighting(drawVehicleLayer: () => void, lamps: Iterable<{ x: number; y: number }>, brightness = 100): void {
  const lightPoints = [...lamps];
  if (!lightPoints.length) return;
  if (!vehicleLightLayers) vehicleLightLayers = { vehicle: document.createElement('canvas'), mask: document.createElement('canvas') };
  const { vehicle, mask } = vehicleLightLayers;
  const { width, height } = ctx.canvas;
  for (const layer of [vehicle, mask]) {
    if (layer.width !== width) layer.width = width;
    if (layer.height !== height) layer.height = height;
  }
  const vehicleCtx = vehicle.getContext('2d')!, maskCtx = mask.getContext('2d')!;
  const transform = ctx.getTransform();
  for (const layer of [vehicleCtx, maskCtx]) {
    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.clearRect(0, 0, width, height);
    layer.setTransform(transform);
  }
  vehicleCtx.imageSmoothingEnabled = false;
  vehicleCtx.save();
  vehicleCtx.filter = `brightness(${brightness}%)`;
  drawToContext(vehicleCtx, drawVehicleLayer);
  vehicleCtx.restore();
  const { left, right } = horizontalBounds();
  for (const { x, y } of lightPoints) {
    const center = x + 2, lampY = y + 1;
    const coneLeft = Math.max(left, center - 29), coneRight = Math.min(right, center + 29);
    if (coneLeft >= coneRight) continue;
    const gradient = maskCtx.createConicGradient(0, center, lampY);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(0.19, 'transparent');
    gradient.addColorStop(0.235, '#fff');
    gradient.addColorStop(0.265, '#fff');
    gradient.addColorStop(0.31, 'transparent');
    gradient.addColorStop(1, 'transparent');
    maskCtx.fillStyle = gradient;
    maskCtx.fillRect(coneLeft, lampY, coneRight - coneLeft, GROUND + TRAIN_WHEEL_OFFSET - lampY);
  }
  vehicleCtx.save();
  vehicleCtx.setTransform(1, 0, 0, 1, 0, 0);
  vehicleCtx.globalCompositeOperation = 'destination-in';
  vehicleCtx.drawImage(mask, 0, 0);
  vehicleCtx.restore();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(vehicle, 0, 0);
  ctx.restore();
}

function drawShadedVehicle(draw: () => void, bx: number, brightness = 100, lamps = platformLamps(bx)): void {
  ctx.save();
  ctx.filter = `brightness(${brightness * 55 / 100}%)`;
  draw();
  ctx.restore();
  drawVehicleLighting(draw, lamps, brightness);
}

export function drawPlacedTrains(enemies: Enemy[], t: number, bx: number, station: boolean): void {
  for (const e of enemies) {
    if (e.type !== 'tomato_train' || e.dead) continue;
    const x = enemyX(e, t, bx);
    if (station) drawShadedVehicle(() => drawTomatoTrain(e, x, t), bx);
    else drawTomatoTrain(e, x, t);
    drawTomatoTrain(e, x, t, true);
  }
}

function drawTrains(t: number, bx: number): void {
  for (const run of TRAIN_RUNS) {
    if (!ready(run.img)) continue;
    const px = run.pixel;
    const x = run.path(t, px ? px.w : (meta(run.img).box[2] * TRAIN_PPM) / HIRES_PPM); // width in game px
    if (x === null) continue;
    const y = GROUND + TRAIN_WHEEL_OFFSET; // wheel bottoms: the ground strip, drawn later, covers the wheels
    const left = Math.round(x), top = px ? Math.round(y) - px.h : 0;
    const drawTrain = () => {
      if (px) ctx.drawImage(run.img, left, top);
      else drawVehicle(run.img, x, y, TRAIN_PPM);
    };
    drawShadedVehicle(drawTrain, bx);
    if (!px) continue;
    // window glow, then head and tail lamp glow, right after the train (behind the platform roof and the girls)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (px.glow && ready(px.glow)) ctx.drawImage(px.glow, left - px.pad, top - px.pad);
    if (ready(px.light)) ctx.drawImage(px.light, left - px.pad, top - px.pad);
    ctx.restore();
  }
}

/**
 * Intro: a bus terminal before Sandvika stasjon. Three buses wait at the stops (they scroll slightly slower than
 * the terminal roof), and a red bus drives through behind them the other way, from the right edge out at the left.
 * All are pixel sprites (tools/vehicles/pixel_buses.py, 1 image px = 1 game px), drawn unsmoothed at whole game px:
 * `bus-green` and `bus-red` wait (front on the right), and `bus-red-left` is the red bus's other, door-less side drawn at 0.8 × BUS_PPM with
 * the front on the left, for the bus driving through. Its lamp light (`screen`) is drawn right after it, so it
 * stays behind the waiting buses and the girls.
 * The buses are drawn bigger than the trains (BUS_PPM) so the doors are taller than the girls; their wheel
 * bottoms are on the walking surface (GROUND).
 */
const BUS_GREEN = loadImage(busGreenUrl);
const BUS_RED = loadImage(busRedUrl);
const BUS_RED_LEFT = loadImage(busRedLeftUrl);
const BUS_RED_LEFT_LIGHT = loadImage(busRedLeftLightUrl);
// BUS_PPM (13.2 game px per metre: a 2.7 m door becomes about 36 px, a bit taller than a girl) is baked into the
// pixel sprites; see tools/vehicles/pixel_buses.py.
/** Buses waiting at the terminal stops: initial x of the left end. The first is on screen at the start. */
const WAITING_BUSES: [HTMLImageElement, { w: number; h: number }, number][] = [[BUS_GREEN, busGreenMeta, 120], [BUS_RED, busRedMeta, 560], [BUS_GREEN, busGreenMeta, 950]];
const WAITING_BUS_PARALLAX = 0.55;
/** The red bus driving through behind them, right to left: start time and screen speed. */
const DRIVING_BUS = { t0: 1.5, vx: -170 }; // bus-red-left is drawn a bit smaller (0.8 × BUS_PPM): it's further away
/** Draw a pixel bus sprite with its left end at x and its wheel bottoms on y, at whole game px. */
function drawPixelBus(img: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  if (!ready(img)) return;
  const left = Math.round(x), bounds = horizontalBounds();
  if (left > bounds.right || left + w < bounds.left) return;
  ctx.drawImage(img, left, Math.round(y) - h);
}
function drawBuses(t: number, bx: number): void {
  if (t > barT(10) + 8) return;
  const bounce = Math.sin((t - DRIVING_BUS.t0) * 18) * 0.35;
  const dx = W + (t - DRIVING_BUS.t0) * DRIVING_BUS.vx, dy = GROUND + bounce;
  const bounds = horizontalBounds();
  if (ready(BUS_RED_LEFT) && dx <= bounds.right && dx + busRedLeftMeta.w >= bounds.left) {
    drawShadedVehicle(() => drawPixelBus(BUS_RED_LEFT, dx, dy, busRedLeftMeta.w, busRedLeftMeta.h), bx, 80);
  }
  if (ready(BUS_RED_LEFT_LIGHT)) { // head-lamp cone and tail glow, behind the waiting buses and the girls
    const pad = busRedLeftMeta.light.padding;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(BUS_RED_LEFT_LIGHT, Math.round(dx) - pad, Math.round(dy) - busRedLeftMeta.h - pad);
    ctx.restore();
  }
  for (const [img, m, x] of WAITING_BUSES) {
    const left = x - bx * WAITING_BUS_PARALLAX;
    if (ready(img) && left <= bounds.right && left + m.w >= bounds.left) {
      drawShadedVehicle(() => drawPixelBus(img, left, GROUND, m.w, m.h), bx);
    }
  }
}

/**
 * The canopy behind the girls, in sections with gaps, high enough for everything that flies to pass under it
 * or in front of it. During the intro it is the lower roof of the bus terminal (no signs; its last section is as
 * high as the station's, to make room for the arriving train). Sandvika stasjon's
 * higher platform canopy starts right after it: its first section scrolls in from the right as verse 1 begins
 * and the tomato soup train arrives, and it has «OSLO S» departure boards hanging under every section.
 */
interface RoofKind { y: number; section: number; gap: number; boards: boolean }
const TERMINAL: RoofKind = { y: 84, section: 190, gap: 60, boards: false }; // clears the buses (top ≈ 48 px up)
const STATION: RoofKind = { y: 76, section: 250, gap: 70, boards: true };
const ROOF_PARALLAX = STATION_ROOF_PARALLAX, PILLAR_EVERY = 62, BOARD_EVERY = 84, LAMP_EVERY = 48;
const SUBWAY_ROOF_TOP = TERMINAL.y + 10, SUBWAY_ROOF_HEIGHT = 8;
/** Roof-layer x where the station canopy starts. The intro scrolls at a constant speed, so it's exact. */
const STATION_START = SECTIONS[0].speed * barT(10) * ROOF_PARALLAX + W;
/** Number of terminal roof sections that fit before the station. */
const TERMINAL_COUNT = Math.floor((STATION_START - 30 + TERMINAL.gap) / (TERMINAL.section + TERMINAL.gap));

function drawPlatformRoof(bx: number): void {
  for (const { kind, x } of platformRoofSections(bx)) roofSection(kind, x);
}

function* platformRoofSections(bx: number): Generator<{ kind: RoofKind; x: number }> {
  const bounds = horizontalBounds();
  const scroll = bx * ROOF_PARALLAX - 30; // the first terminal section starts 30 px left of the screen
  for (let i = 0; i < TERMINAL_COUNT; i++) {
    const x = i * (TERMINAL.section + TERMINAL.gap) - scroll;
    if (x <= bounds.right + 30 && x + TERMINAL.section >= bounds.left - 30) {
      yield { kind: i < TERMINAL_COUNT - 1 ? TERMINAL : { ...TERMINAL, y: STATION.y }, x };
    }
  }
  const period = STATION.section + STATION.gap;
  for (let i = Math.max(0, Math.floor((scroll + 30 - STATION_START + bounds.left) / period) - 1); ; i++) {
    const x = STATION_START - 30 + i * period - scroll;
    if (x > bounds.right + 30) break;
    if (x + STATION.section >= bounds.left - 30) yield { kind: STATION, x };
  }
}

function* platformLamps(bx: number): Generator<{ x: number; y: number }> {
  for (const { kind, x } of platformRoofSections(bx)) {
    const start = Math.round(x);
    for (let lx = start + 10; lx < start + kind.section - 6; lx += LAMP_EVERY) {
      yield { x: lx, y: kind.y + 10 };
    }
  }
}

const subwayRoofEnd = (t: number): number => Math.round(stationEntryX(t) - ENTRANCE_SPRITE_WIDTH / 2);

function* subwayLamps(t: number, bx: number): Generator<{ x: number; y: number }> {
  const x = Math.round(10 - (bx - bxAt(barT(42))) * 0.8);
  for (const lx of repeatedX(x - 29, LAMP_EVERY, 62)) {
    if (lx + 33 <= subwayRoofEnd(t)) yield { x: lx + 29, y: SUBWAY_ROOF_TOP + SUBWAY_ROOF_HEIGHT };
  }
}

function drawSubwayRoof(t: number, bx: number): void {
  const { left, right } = horizontalBounds();
  const end = Math.min(right, subwayRoofEnd(t));
  if (end > left) {
    R(left, SUBWAY_ROOF_TOP, end - left, 2, '#4b5c55');
    R(left, SUBWAY_ROOF_TOP + 2, end - left, 4, '#30443d');
    R(left, SUBWAY_ROOF_TOP + 6, end - left, 2, '#1c302c');
  }
  for (const { x, y } of subwayLamps(t, bx)) R(x, y, 4, 1, '#ffe9a8');
}

function roofSection(k: RoofKind, x: number): void {
  x = Math.round(x);
  const y = k.y, L = k.section;
  const bounds = horizontalBounds();
  if (x > bounds.right || x + L < bounds.left - 2) return;
  // pillars down to the platform (drawn first, under the roof)
  for (let px = x + 18; px < x + L - 10; px += PILLAR_EVERY) {
    R(px, y + 10, 4, GROUND - y - 10, '#252b52'); R(px + 1, y + 10, 1, GROUND - y - 10, '#3a4377');
    R(px - 2, y + 9, 8, 2, '#252b52'); // bracket
  }
  // the roof slab: light edge, body, dark underside with lamps
  R(x, y - 3, L, 2, '#6f7ab0');
  R(x, y - 1, L, 8, '#3a4377');
  R(x, y + 7, L, 3, '#1f2547');
  for (let lx = x + 10; lx < x + L - 6; lx += LAMP_EVERY) R(lx, y + 10, 4, 1, '#ffe9a8');
  R(x - 2, y - 3, 2, 13, '#2a3160'); R(x + L, y - 3, 2, 13, '#2a3160'); // end caps
  if (k.boards) { // «OSLO S» departure boards hanging under the roof
    for (let b = x + 20; b + 44 < x + L - 4; b += BOARD_EVERY) {
      R(b + 6, y + 10, 1, 4, '#252b52'); R(b + 36, y + 10, 1, 4, '#252b52');
      R(b, y + 14, 44, 12, '#111');
      text('OSLO S', b + 3, y + 17, '#ffb000', 4, 'left', null);
    }
  }
}

/** positive modulo, for wrapping parallax layers */
const wrap = (v: number, m: number) => ((v % m) + m) % m;

function* repeatedX(x: number, period: number, width: number): Generator<number> {
  const { left, right } = horizontalBounds();
  for (let n = Math.ceil((left - width - x) / period); x + n * period < right; n++) yield x + n * period;
}

/**
 * Level 4 and Tokyoslo: one street of classic Oslo buildings in two styles (tools/backgrounds/karljohan.py).
 * Classic British-style Oslo under the teal sky from bar 42; at the colour change (COLOR_T, 1:42.0) every
 * building swaps to its Tokyoslo style in place, and Tokyoslo stays for the rest of the song (STAGE_DESIGN.md).
 * Both images share one layout and one scroll anchor (the start of level 4), so nothing moves at the switch.
 * Layers are pixel art, bottom row on GROUND.
 */
const CLASSIC_STREET = loadImage(classicStreetUrl);
const TOKYO_STREET_V2 = loadImage(tokyoStreetV2Url);
/** the first Tokyoslo draft (tools/backgrounds/tokyoslo.py), kept for comparison: set TOKYO_VERSION to 1 */
const TOKYO_STREET_V1 = loadImage(tokyoStreetUrl);
const TOKYO_FAR = loadImage(tokyoFarUrl);
const TOKYO_VERSION = 2 as 1 | 2;
const STREET_PARALLAX = 0.45, TOKYO_FAR_PARALLAX = 0.15;
/** screen x of the street's left end when level 4 starts */
const STREET_X0 = 40;
/** background scroll at a song time (the same integration as scrollAt in game.ts), cached */
const bxCache = new Map<number, number>();
function bxAt(t: number): number {
  let x = bxCache.get(t);
  if (x === undefined) {
    x = 0;
    for (let u = 0; u < t; u += 0.05) x += sectionAt(u).speed * Math.min(0.05, t - u);
    bxCache.set(t, x);
  }
  return x;
}
/** Repeat an image horizontally across the screen with its bottom on GROUND. */
function tileLayer(img: HTMLImageElement, x0: number): void {
  if (!ready(img)) return;
  const w = img.naturalWidth;
  for (const x of repeatedX(x0, w, w)) ctx.drawImage(img, Math.round(x), GROUND - img.naturalHeight);
}
const streetX = (bx: number): number => STREET_X0 - (bx - bxAt(barT(42))) * STREET_PARALLAX;
function drawClassicOslo(bx: number): void {
  tileLayer(CLASSIC_STREET, streetX(bx));
}
function drawTokyoslo(bx: number): void {
  tileLayer(TOKYO_FAR, -(bx - bxAt(COLOR_T)) * TOKYO_FAR_PARALLAX);
  if (TOKYO_VERSION === 2) tileLayer(TOKYO_STREET_V2, streetX(bx));
  else tileLayer(TOKYO_STREET_V1, 30 - (bx - bxAt(COLOR_T)) * 0.45);
}

/** The pixel synthwave sun (tools/landmarks/sun_pixel.py): pink for Neon Oslo, red for the boss fight. Fixed on screen
 * (no parallax), behind every skyline. The padded glow is drawn first, behind the disc. */
export const SUN_IMAGES = {
  neon: { disc: loadImage(sunUrl), light: loadImage(sunLightUrl) },
  boss: { disc: loadImage(sunBossUrl), light: loadImage(sunBossLightUrl) },
};

function drawSun(name: 'neon' | 'boss'): void {
  const { disc, light } = SUN_IMAGES[name];
  const x = Math.round(W / 2 - sunMeta.w / 2), y = Math.round(sunMeta.centre[1] - sunMeta.h / 2);
  const pad = sunMeta.light.padding;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (ready(light)) ctx.drawImage(light, x - pad, y - pad);
  if (ready(disc)) ctx.drawImage(disc, x, y);
  ctx.restore();
}

export function sky(c: [string, string]): void {
  const { left, right } = horizontalBounds();
  const g = ctx.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, c[0]); g.addColorStop(1, c[1]);
  ctx.fillStyle = g; ctx.fillRect(left, 0, right - left, GROUND);
}

/** @param bx background scroll distance  @param beatFlash 0..1, peaks on each beat */
// ── Kollektivkaos: wrecked, burning trams (vector tram, darkened) with pixel-art flame sprites on top
const BURNING_TRAM = loadImage(burningTramUrl), FIRE = loadImage(fireUrl);
const BT_PPM = 6, BT_PERIOD = 760, BT_PARALLAX = 0.35;
const BT_SET = [ // x within the period, tilt, mirrored, rail height above GROUND
  { x: 0, rot: -0.12, flip: false, lift: 10 },
  { x: 200, rot: 0.08, flip: true, lift: 4 },
  { x: 390, rot: -0.05, flip: false, lift: 14 },
  { x: 580, rot: 0.13, flip: true, lift: 6 },
];
let btDark: HTMLCanvasElement | null = null;
function darkTram(): HTMLCanvasElement | null { // pre-darkened once so the trams stay behind the action
  if (btDark || !ready(BURNING_TRAM)) return btDark;
  const c = document.createElement('canvas'); c.width = BURNING_TRAM.naturalWidth; c.height = BURNING_TRAM.naturalHeight;
  const x = c.getContext('2d')!;
  x.drawImage(BURNING_TRAM, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(20,6,10,0.42)'; x.fillRect(0, 0, c.width, c.height);
  return (btDark = c);
}
function fireSprite(kind: keyof typeof fireMeta.sprites, gx: number, gy: number, t: number, seed: number): void {
  const sp = fireMeta.sprites[kind], c = fireMeta.cell;
  const f = Math.floor(t * sp.fps + seed * 3.7) % sp.frames;
  ctx.drawImage(FIRE, f * c, sp.row * c, c, c, Math.round(gx - c / 2), Math.round(gy - c), c, c);
}
function drawBurningTrams(t: number, bx: number): void {
  const img = darkTram();
  if (!img || !ready(FIRE)) return;
  const u = BT_PPM / burningTram.unitsPerMetre, k = BT_PPM / HIRES_PPM, len = burningTram.length * u;
  const [vx, vy] = [-10, -40], rail = burningTram.rail; // SVG viewBox origin; PNG is 2 px per SVG unit
  for (let i = 0; i < BT_SET.length; i++) {
    const s = BT_SET[i];
    for (const x0 of repeatedX(s.x - bx * BT_PARALLAX - len, BT_PERIOD, len)) {
      const cx = x0 + len / 2, cy = GROUND - s.lift, cos = Math.cos(s.rot), sin = Math.sin(s.rot), m = s.flip ? -1 : 1;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(s.rot); ctx.scale(m, 1);
      ctx.drawImage(img, -len / 2 + vx * u, (vy - rail) * u, img.width * k, img.height * k);
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
      const at = (ax: number, ay: number): [number, number] => { // tram SVG point → game px, following the tilt
        const lx = m * (ax * u - len / 2), ly = (ay - rail) * u;
        return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
      };
      burningTram.smoke.forEach((p, j) => { // puffs rise and drift, two per anchor, staggered
        for (let n = 0; n < 2; n++) {
          const life = (t * 0.6 + j * 0.37 + n * 0.5 + i * 0.13) % 1, [gx, gy] = at(p.x, p.y);
          const sp = fireMeta.sprites.smoke, c = fireMeta.cell, f = Math.min(sp.frames - 1, Math.floor(life * sp.frames));
          ctx.drawImage(FIRE, f * c, sp.row * c, c, c, Math.round(gx - c / 2 + life * 10), Math.round(gy - c - life * 26), c, c);
        }
      });
      burningTram.flames.forEach((p, j) => { const [gx, gy] = at(p.x, p.y); fireSprite(p.kind as 'big' | 'small', gx, gy, t, i * 7 + j); });
    }
  }
}

export const neonBackgroundsVisible = (scene: SceneName, t: number): boolean =>
  scene !== 'glitch' && !(scene === 'map' && t < COLOR_T);

function drawNeonBackgroundShade(left: number, right: number, top: number, bottom: number, opacity: number): void {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, 'rgba(80, 80, 80, 0)');
  gradient.addColorStop(1, `rgba(80, 80, 80, ${opacity})`);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = gradient;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.restore();
}

export function drawScene(scene: SceneName, t: number, bx: number, beatFlash: number, taggerStoppedAt?: number, drawBackgroundItems?: () => void, drawFarBackgroundItems?: () => void, drawFillerBackgroundItems?: () => void, drawRearTrains?: (station: boolean) => void): void {
  const { left, right } = horizontalBounds();
  const name: SceneName = scene === 'map' && t >= COLOR_T ? 'map2' : scene;
  sky(SKY[name]);
  if (name !== 'neon' && name !== 'boss') drawFarBackgroundItems?.();
  if (name === 'neon') drawFillerBackgroundItems?.();
  const r = rng(7);
  if (name === 'station' || name === 'glitch') {
    for (let i = 0; i < 40; i++) { // snow
      const sx = (r() * W * 2 - bx * 0.1) % W, sy = (r() * GROUND + t * (20 + r() * 20)) % GROUND;
      for (const x of repeatedX((sx + W) % W, W, 1)) R(x, sy, 1, 1, '#dfe8ff');
    }
    for (let i = 0; i < 8; i++) { // houses
      for (const hx of repeatedX(i * 70 - bx * 0.25 - 60, 560, 50)) {
        R(hx, GROUND - 60, 50, 60, '#1a2148');
        for (let w = 0; w < 6; w++) R(hx + 6 + (w % 3) * 14, GROUND - 52 + Math.floor(w / 3) * 16, 6, 6, (i + w) % 3 ? '#f6d36b' : '#2a3366');
      }
    }
    drawBuses(t, bx);
    drawTrains(t, bx);
    drawRearTrains?.(true);
    drawPlatformRoof(bx);
    if (t > MACHINES_T && t < barT(20)) { // «tre blå maskiner» – the left one is Victoria until she wakes up
      for (const k of platformMachines(t)) drawPlatformMachine(machineCenter(t, k), GROUND);
      if (t < VICTORIA_WAKE_T) text('VICTORIA', machineCenter(t), GROUND - 42, '#ffcc33', 4, 'center');
    }

    if (name === 'glitch') {
      for (let i = 0; i < 6; i++) {
        const gy = (r() * GROUND + t * 90) % GROUND;
        const fade = Math.max(0, Math.min(1, (gy - H / 2) / (GROUND - H / 2)));
        ctx.globalAlpha = 0.35 - 0.30 * fade * fade * (3 - 2 * fade);
        R(left, gy, right - left, 2 + r() * 4, r() < 0.5 ? '#ff2bd6' : '#2bf0ff'); ctx.globalAlpha = 1;
      }
    }
  } else if (name === 'neon' || name === 'boss') {
    drawSun(name);
    drawFarBackgroundItems?.();
    if (name === 'boss') drawTokyoslo(bx); // the boss fight is in Tokyoslo
    else {
      if (SHOW_GENERATED_NEON_SKYLINE) {
        for (let i = 0; i < 12; i++) {
          const hh = 30 + ((i * 17) % 50);
          for (const hx of repeatedX(i * 40 - bx * 0.3 - 40, 480, 26)) {
            R(hx, GROUND - hh, 26, hh, '#1a0533'); R(hx, GROUND - hh, 26, 1, '#ff4fd8');
          }
        }
      }
    }
    for (let i = 0; i < 12; i++) for (const x of repeatedX(i * 32 - bx - 32, 384, 1)) R(x, GROUND, 1, H - GROUND, '#ff4fd8'); // neon grid floor
  } else if (name === 'map' || name === 'map2') {
    const line = name === 'map' ? '#2fe0c0' : '#ff6b6b';
    for (let i = 0; i < 20; i++) {
      for (const mx of repeatedX(i * 50 - bx * 0.2 - 50, 1000, 40)) {
        R(mx, 20 + ((i * 37) % 100), 40, 1, line); R(mx + 20, 20 + ((i * 37) % 100), 1, 30, line);
      }
    }
    // classic British-style Oslo, then at 1:42.0 the same street in Tokyoslo style (no place-name signs)
    if (name === 'map2') drawTokyoslo(bx);
    else drawClassicOslo(bx);
  } else if (name === 'chaos') { // «brennende trikker og busser på skrå» – in burning Tokyoslo
    drawTokyoslo(bx);
    drawBurningTrams(t, bx);
    for (let i = 0; i < 30; i++) {
      const x = wrap(r() * W - bx * 0.05, W), y = wrap(r() * GROUND - t * 40, GROUND);
      for (const copy of repeatedX(x, W, 1)) R(copy, y, 1, 1, '#ffb347'); // embers
    }
  }
  if (name !== 'station' && name !== 'glitch') drawRearTrains?.(false);
  if (name === 'neon') R(left, GROUND - BACKGROUND_BUILDING_LIFT, right - left, BACKGROUND_BUILDING_LIFT, '#000');
  R(left, GROUND, right - left, H - GROUND, GROUND_COLOR[name]);
  R(left, GROUND, right - left, 2, beatFlash > 0.5 ? '#ffffff' : '#ffcc33');
  for (let i = 0; i < 11; i++) for (const x of repeatedX(i * 32 - bx - 32, 352, 16)) R(x, GROUND + 6, 16, 2, '#00000055');
  if (name === 'neon') drawNeonBackgroundShade(left, right, GROUND - 52, GROUND - BACKGROUND_BUILDING_LIFT, 0.95);
  drawBackgroundItems?.();
  if (name === 'neon') drawNeonBackgroundShade(left, right, GROUND - 52, GROUND - 5, 0.95);
  if (name === 'map') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, right - left, GROUND);
    ctx.clip();
    drawSubway(t, bx, taggerStoppedAt);
    drawSubwayRoof(t, bx);
    ctx.restore();
  }
}
