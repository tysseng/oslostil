import { GROUND, H, W } from '../config';
import { ENTRANCE_SPRITE_WIDTH, EXIT_HOUSE_LEFT, EXIT_HOUSE_RIGHT, STAIRS_WIDTH, VALKYRIEN_BOTTOM, VALKYRIEN_CEILING, VALKYRIEN_DEPTH, VALKYRIEN_ENTRY, VALKYRIEN_FLOOR, VALKYRIEN_HEIGHT, VINTAGE_STOP, exitX, platformStartX, stationEntryX, valkyrienTrainNose, vintageTrainLeft } from '../valkyrien';
import { enemyHeight, enemyX, type Enemy } from '../state';
import { RES, R, ctx, drawToContext, horizontalBounds, loadImage, onPreload, ready } from './draw';
import oldMeta from '../../assets/vehicles/pixel/subway-old.json';
import oldUrl from '../../assets/vehicles/pixel/subway-old.png';
import oldWindowsGreenUrl from '../../assets/vehicles/pixel/subway-old-windows-green.png';
import oldWindowsYellowUrl from '../../assets/vehicles/pixel/subway-old-windows-yellow.png';
import oldGlowGreenUrl from '../../assets/vehicles/pixel/subway-old-glow-green.png';
import oldGlowYellowUrl from '../../assets/vehicles/pixel/subway-old-glow.png';
import vintageMeta from '../../assets/vehicles/pixel/subway-vintage.json';
import vintageUrl from '../../assets/vehicles/pixel/subway-vintage.png';
import vintageWindowsGreenUrl from '../../assets/vehicles/pixel/subway-vintage-windows-green.png';
import vintageWindowsYellowUrl from '../../assets/vehicles/pixel/subway-vintage-windows-yellow.png';
import vintageGlowGreenUrl from '../../assets/vehicles/pixel/subway-vintage-glow-green.png';
import vintageGlowYellowUrl from '../../assets/vehicles/pixel/subway-vintage-glow.png';
import vintageLightUrl from '../../assets/vehicles/pixel/subway-vintage-light.png';
import entranceUrl from '../../assets/sprites/valkyrien-entrance.png';
import entranceLightUrl from '../../assets/sprites/valkyrien-entrance-light.png';
import houseUrl from '../../assets/sprites/valkyrien-house.png';
import houseFrontUrl from '../../assets/sprites/valkyrien-house-front.png';
import houseLightUrl from '../../assets/sprites/valkyrien-house-light.png';
import wallUrl from '../../assets/sprites/valkyrien-wall.png';
import signUrl from '../../assets/sprites/valkyrien-sign.png';
import ceilingLampUrl from '../../assets/sprites/valkyrien-ceiling-lamp.png';
import tubeLightUrl from '../../assets/sprites/valkyrien-tube-light.png';
import signLampsUrl from '../../assets/sprites/valkyrien-sign-lamps.png';
import signLightUrl from '../../assets/sprites/valkyrien-sign-light.png';
import { drawGhost } from './ghost';
import { drawFlexusLight } from './flexus';
import { isGhost } from '../schedule';

const OLD_WINDOWS: 'green' | 'yellow' = 'green';
const SUBWAY_OLD = loadImage(oldUrl);
const OLD_WINDOW = loadImage(OLD_WINDOWS === 'green' ? oldWindowsGreenUrl : oldWindowsYellowUrl);
const OLD_GLOW = loadImage(OLD_WINDOWS === 'green' ? oldGlowGreenUrl : oldGlowYellowUrl);
const VINTAGE_WINDOWS: 'green' | 'yellow' = 'green';
const VINTAGE = loadImage(vintageUrl);
const VINTAGE_WINDOW = loadImage(VINTAGE_WINDOWS === 'green' ? vintageWindowsGreenUrl : vintageWindowsYellowUrl);
const VINTAGE_GLOW = loadImage(VINTAGE_WINDOWS === 'green' ? vintageGlowGreenUrl : vintageGlowYellowUrl);
const VINTAGE_LIGHT = loadImage(vintageLightUrl);
const ENTRANCE = loadImage(entranceUrl);
const ENTRANCE_LIGHT = loadImage(entranceLightUrl);
const HOUSE = loadImage(houseUrl);
const HOUSE_FRONT = loadImage(houseFrontUrl);
const HOUSE_LIGHT = loadImage(houseLightUrl);
const WALL = loadImage(wallUrl);
const SIGN = loadImage(signUrl);
const CEILING_LAMP = loadImage(ceilingLampUrl);
const TUBE_LIGHT = loadImage(tubeLightUrl);
const SIGN_LAMPS = loadImage(signLampsUrl);
const SIGN_LIGHT = loadImage(signLightUrl);
const TRAIN_RAISE = 2;
const LIGHT_SPACING = 140;
const CONE_WIDTH = 100;
const CONE_HEIGHT = VALKYRIEN_HEIGHT + 24;
const STATION_SPEED = 145;
const WALL_SPEED = STATION_SPEED * 0.85;
const LIGHT_SPEED = WALL_SPEED * 1.08;
const darkness = document.createElement('canvas');
const darknessCtx = darkness.getContext('2d')!;
let trainCone: HTMLCanvasElement | null = null;
let rearCone: HTMLCanvasElement | null = null;
const windowLayer = document.createElement('canvas');
const windowLayerCtx = windowLayer.getContext('2d')!;
const windowOcclusion = document.createElement('canvas');
const windowOcclusionCtx = windowOcclusion.getContext('2d')!;

type WindowLight = { bitmap: HTMLCanvasElement | HTMLImageElement; x: number; y: number; width: number; height: number; pixel: boolean };

function vintagePosition(t: number): { left: number; top: number } | null {
  const left = vintageTrainLeft(t);
  if (left === null) return null;
  const bump = t < VINTAGE_STOP ? trainBump(t) : 0;
  return { left: Math.round(left), top: Math.round(VALKYRIEN_FLOOR + 8.75 + bump) - vintageMeta.h - TRAIN_RAISE };
}

function oldPosition(t: number): { left: number; top: number } | null {
  const nose = valkyrienTrainNose(t);
  if (nose === null) return null;
  return { left: Math.round(nose - oldMeta.w), top: Math.round(VALKYRIEN_FLOOR + 8.75 + trainBump(t)) - oldMeta.h - TRAIN_RAISE };
}

function trainWindowLights(t: number): WindowLight[] {
  const lights: WindowLight[] = [];
  const vintage = vintagePosition(t);
  if (vintage && ready(VINTAGE) && ready(VINTAGE_GLOW)) {
    const { padding, cell } = vintageMeta.glow_green;
    lights.push({ bitmap: VINTAGE_GLOW, x: vintage.left - padding, y: vintage.top - padding, width: cell[0], height: cell[1], pixel: true });
  }
  const old = oldPosition(t);
  if (old && ready(SUBWAY_OLD) && ready(OLD_GLOW)) {
    const { padding, cell } = OLD_WINDOWS === 'green' ? oldMeta.glow_green : oldMeta.glow;
    lights.push({ bitmap: OLD_GLOW, x: old.left - padding, y: old.top - padding, width: cell[0], height: cell[1], pixel: true });
  }
  return lights;
}

function rearLightCone(): HTMLCanvasElement {
  if (rearCone) return rearCone;
  const source = trainLightCone();
  const bitmap = document.createElement('canvas');
  bitmap.width = source.width;
  bitmap.height = source.height;
  const c = bitmap.getContext('2d')!;
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#ff2319';
  c.fillRect(0, 0, bitmap.width, bitmap.height);
  rearCone = bitmap;
  return bitmap;
}

function lightIntensity(t: number, index: number): number {
  const block = Math.floor(index / 3);
  const period = 2.2 + block * 0.15;
  const clock = t - VALKYRIEN_ENTRY - block * 0.85;
  if (clock < 0) return 1;
  const cycle = ((clock % period) + period) % period;
  const burst = Math.floor(clock / period);
  const pulses = burst % 2 === 0 ? 3 : 2;
  for (let i = 0; i < pulses; i++) {
    const start = i * 0.34;
    if (cycle >= start && cycle < start + 0.22) {
      return (burst + i + block) % 3 === 0 ? 0 : 0.18 + 0.12 * ((burst + i) % 3);
    }
  }
  return 0.94 + 0.06 * Math.sin(t * 7.1 + block * 4.7);
}

function trainBump(t: number): number {
  const phase = ((t - VALKYRIEN_ENTRY) % 1.25 + 1.25) % 1.25;
  const pulse = (start: number): number => {
    const u = (phase - start) / 0.085;
    return u >= 0 && u <= 1 ? -1.3 * Math.sin(u * Math.PI) : 0;
  };
  return pulse(0) + pulse(0.15);
}

function trainLightCone(): HTMLCanvasElement {
  if (trainCone) return trainCone;
  const bitmap = document.createElement('canvas');
  bitmap.width = 120 * RES; bitmap.height = 60 * RES;
  const c = bitmap.getContext('2d')!, pixels = c.createImageData(bitmap.width, bitmap.height);
  for (let y = 0; y < bitmap.height; y++) for (let x = 0; x < bitmap.width; x++) {
    const u = x / bitmap.width, dy = Math.abs(y / RES - 30);
    const radius = 1 + u * 26;
    const edge = Math.max(0, 1 - dy / radius);
    const alpha = edge * edge * (3 - 2 * edge) * (1 - u) ** 2 * Math.min(1, u * 20);
    const i = (y * bitmap.width + x) * 4;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255;
    pixels.data[i + 3] = Math.round(alpha * 255);
  }
  c.putImageData(pixels, 0, 0);
  trainCone = bitmap;
  return bitmap;
}

type TrainLight = { x: number; y: number; rear: boolean; direction: 'left' | 'right'; vintage: boolean };

function trainLights(t: number): TrainLight[] {
  const lights: TrainLight[] = [];
  const old = oldPosition(t);
  if (old && ready(SUBWAY_OLD)) {
    const y = VALKYRIEN_FLOOR - 14 + trainBump(t) - TRAIN_RAISE;
    lights.push({ x: old.left + oldMeta.w - 3, y, rear: false, direction: 'right', vintage: false },
      { x: old.left + 3, y, rear: true, direction: 'left', vintage: false });
  }
  const vintage = vintagePosition(t);
  if (vintage && ready(VINTAGE)) {
    for (const y of [vintage.top + 2, vintage.top + vintageMeta.h - 17]) {
      lights.push({ x: vintage.left, y, rear: false, direction: 'left', vintage: true },
        { x: vintage.left + vintageMeta.w, y, rear: true, direction: 'right', vintage: true });
    }
  }
  return lights;
}

function stationLights(t: number): number[] {
  const start = platformStartX(VALKYRIEN_ENTRY) + 70;
  const platformRight = exitX(VALKYRIEN_ENTRY) - STAIRS_WIDTH;
  const count = Math.max(0, Math.ceil((platformRight - start) / LIGHT_SPACING));
  const drift = -(t - VALKYRIEN_ENTRY) * LIGHT_SPEED;
  return Array.from({ length: count }, (_, i) => start + i * LIGHT_SPACING + drift);
}

function stationSigns(t: number): number[] {
  const width = exitX(VALKYRIEN_ENTRY) - STAIRS_WIDTH - platformStartX(VALKYRIEN_ENTRY);
  const anchor = platformStartX(VALKYRIEN_ENTRY) + (width - 12 * 128) / 2;
  const drift = -(t - VALKYRIEN_ENTRY) * WALL_SPEED;
  return Array.from({ length: 3 }, (_, i) => anchor + drift + (1.5 + i * 4) * 128);
}

function stairSilhouette(t: number): void {
  const top = exitX(t), bottom = top - STAIRS_WIDTH;
  ctx.moveTo(bottom, VALKYRIEN_FLOOR - 12);
  ctx.lineTo(top, GROUND - 12);
  ctx.lineTo(top, VALKYRIEN_FLOOR + 6);
  ctx.lineTo(bottom, VALKYRIEN_FLOOR + 6);
  ctx.closePath();
  ctx.rect(top, VALKYRIEN_CEILING, 45, VALKYRIEN_HEIGHT + 6);
  const entry = stationEntryX(t), landing = platformStartX(t);
  ctx.moveTo(entry, GROUND - 12);
  ctx.lineTo(landing, VALKYRIEN_FLOOR - 12);
  ctx.lineTo(landing, VALKYRIEN_FLOOR + 6);
  ctx.lineTo(entry, VALKYRIEN_FLOOR + 6);
  ctx.closePath();
  ctx.rect(entry - 50, VALKYRIEN_CEILING, 50, VALKYRIEN_HEIGHT + 6);
}

function clipOutsideStairs(t: number, left: number, width: number, height: number): void {
  ctx.beginPath();
  ctx.rect(left, VALKYRIEN_CEILING, width, height);
  stairSilhouette(t);
  ctx.clip('evenodd');
}

export function drawValkyrienDarkness(t: number, drawWindowOccluders: () => void, enemies: Enemy[] = []): void {
  const bounds = horizontalBounds();
  const left = Math.max(bounds.left, stationEntryX(t) - 50);
  const right = Math.min(bounds.right, exitX(t) + 45);
  if (right <= left) return;
  const height = VALKYRIEN_HEIGHT + VALKYRIEN_BOTTOM;
  const width = Math.ceil((right - left) * RES);
  if (darkness.width !== width || darkness.height !== height * RES) {
    darkness.width = width;
    darkness.height = height * RES;
  }
  darknessCtx.setTransform(RES, 0, 0, RES, 0, 0);
  darknessCtx.globalCompositeOperation = 'source-over';
  darknessCtx.clearRect(0, 0, width / RES, height);
  darknessCtx.fillStyle = 'rgba(0, 0, 0, 0.82)';
  darknessCtx.fillRect(0, 0, width / RES, height);
  darknessCtx.globalCompositeOperation = 'destination-out';
  const lights = stationLights(t);
  for (const [i, center] of lights.entries()) {
    if (!ready(TUBE_LIGHT)) break;
    if (center + CONE_WIDTH / 2 < left) continue;
    if (center - CONE_WIDTH / 2 > right) break;
    darknessCtx.save();
    darknessCtx.globalAlpha = lightIntensity(t, i);
    if (i === lights.length - 1) {
      darknessCtx.translate(-left, -VALKYRIEN_CEILING);
      drawToContext(darknessCtx, () => clipOutsideStairs(t, left, width / RES, height));
      darknessCtx.translate(left, VALKYRIEN_CEILING);
    }
    darknessCtx.drawImage(TUBE_LIGHT, center - left - CONE_WIDTH / 2, 23, CONE_WIDTH, CONE_HEIGHT);
    darknessCtx.restore();
  }
  if (ready(SIGN_LIGHT)) for (const center of stationSigns(t)) {
    darknessCtx.drawImage(SIGN_LIGHT, Math.round(center - 64) - left, 35, 128, 48);
  }
  for (const light of trainLights(t)) {
    darknessCtx.save();
    darknessCtx.translate(-left, -VALKYRIEN_CEILING);
    drawToContext(darknessCtx, () => clipOutsideStairs(t, left, width / RES, height));
    darknessCtx.globalAlpha = light.rear ? 0.5 : 0.9;
    darknessCtx.translate(light.x, light.y);
    if (light.direction === 'left') darknessCtx.scale(-1, 1);
    darknessCtx.drawImage(trainLightCone(), 0, -30, 120, 60);
    darknessCtx.restore();
  }
  const ghosts = enemies.filter(e => isGhost(e.type) && !e.dead);
  const flexus = enemies.filter(e => e.type === 'flexus' && !e.dead);
  for (const ghost of ghosts) {
    darknessCtx.save();
    darknessCtx.translate(-left, -VALKYRIEN_CEILING);
    drawToContext(darknessCtx, () => drawGhost(ghost, enemyX(ghost, t), GROUND - enemyHeight(ghost, t), t, true));
    darknessCtx.restore();
  }
  for (const coin of flexus) {
    darknessCtx.save();
    darknessCtx.translate(-left, -VALKYRIEN_CEILING);
    drawToContext(darknessCtx, () => drawFlexusLight(enemyX(coin, t), GROUND - enemyHeight(coin, t), t));
    darknessCtx.restore();
  }
  const windows = trainWindowLights(t);
  if (windows.length) {
    for (const target of [windowLayer, windowOcclusion]) {
      if (target.width !== width || target.height !== height * RES) {
        target.width = width;
        target.height = height * RES;
      }
    }
    windowLayerCtx.setTransform(RES, 0, 0, RES, 0, 0);
    windowLayerCtx.globalCompositeOperation = 'source-over';
    windowLayerCtx.clearRect(0, 0, width / RES, height);
    for (const window of windows) {
      windowLayerCtx.imageSmoothingEnabled = !window.pixel;
      windowLayerCtx.drawImage(window.bitmap, window.x - left, window.y - VALKYRIEN_CEILING, window.width, window.height);
    }
    windowOcclusionCtx.setTransform(RES, 0, 0, RES, 0, 0);
    windowOcclusionCtx.clearRect(0, 0, width / RES, height);
    windowOcclusionCtx.setTransform(RES, 0, 0, RES, -left * RES, -VALKYRIEN_CEILING * RES);
    windowOcclusionCtx.imageSmoothingEnabled = false;
    drawToContext(windowOcclusionCtx, drawWindowOccluders);
    windowLayerCtx.globalCompositeOperation = 'destination-out';
    windowLayerCtx.drawImage(windowOcclusion, 0, 0, width / RES, height);
    windowLayerCtx.globalCompositeOperation = 'source-over';
    darknessCtx.drawImage(windowLayer, 0, 0, width / RES, height);
  }
  darknessCtx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(darkness, left, VALKYRIEN_CEILING, width / RES, height);
  ctx.beginPath();
  ctx.rect(left, VALKYRIEN_CEILING, right - left, VALKYRIEN_HEIGHT);
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  for (const ghost of ghosts) {
    ctx.globalAlpha = 0.5;
    drawGhost(ghost, enemyX(ghost, t), GROUND - enemyHeight(ghost, t), t, true);
  }
  for (const coin of flexus) {
    ctx.globalAlpha = 0.5;
    drawFlexusLight(enemyX(coin, t), GROUND - enemyHeight(coin, t), t);
  }
  ctx.globalAlpha = 1;
  if (windows.length) {
    ctx.globalAlpha = 0.35;
    ctx.drawImage(windowLayer, left, VALKYRIEN_CEILING, width / RES, height);
    ctx.globalAlpha = 1;
  }
  for (const light of trainLights(t)) {
    ctx.save();
    clipOutsideStairs(t, left, width / RES, height);
    ctx.translate(light.x, light.y);
    if (light.direction === 'left') ctx.scale(-1, 1);
    if (light.vintage) {
      ctx.globalAlpha = light.rear ? 0.65 : 0.5;
      ctx.drawImage(light.rear ? rearLightCone() : trainLightCone(), 0, -30, 120, 60);
      ctx.restore();
      continue;
    }
    if (light.rear) {
      ctx.globalAlpha = 0.65;
      ctx.drawImage(rearLightCone(), 0, -30, 120, 60);
      ctx.globalAlpha = 1;
    }
    const color = light.rear ? '255, 35, 25' : '255, 245, 200';
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 32);
    glow.addColorStop(0, `rgba(${color}, 0.65)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(-32, -32, 64, 64);
    ctx.restore();
  }
  const vintage = vintagePosition(t);
  if (vintage && ready(VINTAGE) && ready(VINTAGE_LIGHT)) {
    ctx.save();
    clipOutsideStairs(t, left, width / RES, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(VINTAGE_LIGHT, vintage.left - vintageMeta.light.padding, vintage.top - vintageMeta.light.padding);
    ctx.restore();
  }
  ctx.restore();
}

export function drawUndergroundFill(x = 0, y = GROUND, width = W, height = VALKYRIEN_DEPTH + 30): void {
  const gradient = ctx.createLinearGradient(0, GROUND, 0, H);
  gradient.addColorStop(0, '#0a2e33');
  gradient.addColorStop(1, '#000');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);
}

export function drawValkyrien(t: number, minX = 0, maxX = W, drawWallItems?: () => void): void {
  const entry = stationEntryX(t), exit = exitX(t), left = Math.max(minX - 10, entry - 50);
  drawUndergroundFill(minX, GROUND, maxX - minX);
  if (exit < minX - 100 || left > maxX) return;
  R(left, VALKYRIEN_CEILING, exit + 45 - left, VALKYRIEN_HEIGHT, '#898d8f');
  const platformWidth = exitX(VALKYRIEN_ENTRY) - STAIRS_WIDTH - platformStartX(VALKYRIEN_ENTRY);
  const wallDrift = -(t - VALKYRIEN_ENTRY) * WALL_SPEED;
  const wallAnchor = platformStartX(VALKYRIEN_ENTRY) + wallDrift + (platformWidth - 12 * 128) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, VALKYRIEN_CEILING, exit + 45 - left, VALKYRIEN_HEIGHT);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  const firstTile = Math.floor((left - wallAnchor) / 128);
  for (let i = firstTile; wallAnchor + i * 128 < Math.min(exit + 45, maxX + 128); i++) {
    const tile = ((i % 6) + 6) % 6;
    if (ready(WALL)) ctx.drawImage(WALL, tile * 128, 0, 128, 80,
      Math.round(wallAnchor + i * 128), VALKYRIEN_CEILING, 128, VALKYRIEN_HEIGHT);
  }
  for (const center of stationSigns(t)) {
    if (ready(SIGN)) ctx.drawImage(SIGN, Math.round(center - 52), VALKYRIEN_CEILING + 47, 104, 15);
    if (ready(SIGN_LAMPS)) ctx.drawImage(SIGN_LAMPS, Math.round(center - 52), VALKYRIEN_CEILING + 35, 104, 12);
    if (ready(SIGN_LIGHT)) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(SIGN_LIGHT, Math.round(center - 64), VALKYRIEN_CEILING + 35, 128, 48);
      ctx.restore();
    }
  }
  drawWallItems?.();
  ctx.restore();
  for (const [i, center] of stationLights(t).entries()) {
    if (center + 20 < minX || center - 20 > maxX || !ready(CEILING_LAMP)) continue;
    ctx.save();
    ctx.globalAlpha = lightIntensity(t, i);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(CEILING_LAMP, Math.round(center - 20), VALKYRIEN_CEILING + 6, 40, 20);
    ctx.restore();
  }
  const old = oldPosition(t);
  const vintage = vintagePosition(t);
  if ((old && ready(SUBWAY_OLD)) || (vintage && ready(VINTAGE))) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, VALKYRIEN_CEILING, exit + 45 - left, VALKYRIEN_HEIGHT);
    ctx.clip();
    if (old && old.left < maxX && old.left + oldMeta.w > minX && ready(SUBWAY_OLD)) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(SUBWAY_OLD, old.left, old.top);
      if (ready(OLD_WINDOW)) ctx.drawImage(OLD_WINDOW, old.left, old.top);
    }
    if (vintage && vintage.left < maxX && vintage.left + vintageMeta.w > minX && ready(VINTAGE)) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(VINTAGE, vintage.left, vintage.top);
      if (ready(VINTAGE_WINDOW)) ctx.drawImage(VINTAGE_WINDOW, vintage.left, vintage.top);
    }
    ctx.restore();
  }
  const platformLeft = Math.max(left, platformStartX(t));
  R(platformLeft, VALKYRIEN_FLOOR, Math.max(0, exit - STAIRS_WIDTH - platformLeft), 6, '#bec1bf');
  R(platformLeft, VALKYRIEN_FLOOR + 6, Math.max(0, exit - STAIRS_WIDTH - platformLeft), 20, '#454a4d');
  R(platformLeft, VALKYRIEN_FLOOR - 2, Math.max(0, exit - STAIRS_WIDTH - platformLeft), 2, '#d6cd85');
  const bottom = exit - STAIRS_WIDTH;
  ctx.save();
  ctx.beginPath();
  ctx.rect(bottom, VALKYRIEN_CEILING, STAIRS_WIDTH + 10, VALKYRIEN_HEIGHT + 6);
  ctx.clip();
  for (let x = 0; x < STAIRS_WIDTH; x++) {
    R(bottom + x, VALKYRIEN_FLOOR - VALKYRIEN_DEPTH * x / STAIRS_WIDTH, 1, 6, '#73787b');
  }
  for (let i = 0; i < 20; i++) {
    const u = i / 20;
    R(bottom + STAIRS_WIDTH * u, VALKYRIEN_FLOOR - VALKYRIEN_DEPTH * u, STAIRS_WIDTH / 20, 2, '#c2c5c4');
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(entry, VALKYRIEN_CEILING, STAIRS_WIDTH, VALKYRIEN_HEIGHT + 6);
  ctx.clip();
  for (let x = 0; x < STAIRS_WIDTH; x++) {
    R(entry + x, GROUND + VALKYRIEN_DEPTH * x / STAIRS_WIDTH, 1, 6, '#73787b');
  }
  for (let i = 0; i < 20; i++) {
    const u = i / 20;
    R(entry + STAIRS_WIDTH * u, GROUND + VALKYRIEN_DEPTH * u, STAIRS_WIDTH / 20, 2, '#c2c5c4');
  }
  ctx.restore();
  if (entry > minX - 96 && entry < maxX + 96 && ready(ENTRANCE)) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(ENTRANCE, Math.round(entry - ENTRANCE_SPRITE_WIDTH / 2), GROUND - 64, ENTRANCE_SPRITE_WIDTH, 64);
    if (ready(ENTRANCE_LIGHT)) {
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(ENTRANCE_LIGHT, Math.round(entry - 96), GROUND - 128, 192, 192);
    }
    ctx.restore();
  }
}

const balustrades: Partial<Record<'entry' | 'exit', HTMLCanvasElement>> = {};

function balustrade(side: 'entry' | 'exit'): HTMLCanvasElement {
  const cached = balustrades[side];
  if (cached) return cached;
  const cap = side === 'entry' ? 50 : 45;
  const bitmap = document.createElement('canvas');
  bitmap.width = STAIRS_WIDTH + cap;
  bitmap.height = VALKYRIEN_HEIGHT + 6;
  const c = bitmap.getContext('2d')!;
  const rampLeft = side === 'entry' ? cap : 0;
  const topAt = (x: number): number => {
    const progress = x / STAIRS_WIDTH;
    return (side === 'entry' ? GROUND + VALKYRIEN_DEPTH * progress
      : VALKYRIEN_FLOOR - VALKYRIEN_DEPTH * progress) - 12 - VALKYRIEN_CEILING;
  };
  c.fillStyle = '#93989a';
  c.fillRect(side === 'entry' ? 0 : STAIRS_WIDTH, 0, cap, bitmap.height);
  for (let x = 0; x < STAIRS_WIDTH; x++) {
    const top = Math.max(0, Math.round(topAt(x)));
    c.fillRect(rampLeft + x, top, 1, Math.max(0, bitmap.height - top));
  }
  c.globalCompositeOperation = 'source-atop';
  for (let panel = 4; panel < STAIRS_WIDTH - 4; panel += 27) {
    for (let x = 0; x < 24; x++) {
      const y = Math.round(topAt(panel + x)) + 4;
      c.fillStyle = '#707577';
      c.fillRect(rampLeft + panel + x, y, 1, 11);
      if (x > 0 && x < 23) {
        c.fillStyle = '#93989a';
        c.fillRect(rampLeft + panel + x, y + 1, 1, 9);
        c.fillStyle = '#b2b7b6';
        c.fillRect(rampLeft + panel + x, y + 1, 1, x === 1 ? 9 : 1);
      }
    }
  }
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#d1d3d2';
  for (let x = 0; x < STAIRS_WIDTH; x++) {
    c.fillRect(rampLeft + x, Math.round(topAt(x) - 1.5), 1, 3);
  }
  balustrades[side] = bitmap;
  return bitmap;
}
onPreload(() => { rearLightCone(); balustrade('entry'); balustrade('exit'); });

export function drawValkyrienBalustrade(t: number, minX = 0, maxX = W): void {
  const top = exitX(t), entry = stationEntryX(t);
  if (top + 45 < minX || entry - 50 > maxX) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(minX, VALKYRIEN_CEILING, maxX - minX, VALKYRIEN_HEIGHT + 6);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  if (entry + STAIRS_WIDTH >= minX && entry - 50 <= maxX) {
    ctx.drawImage(balustrade('entry'), Math.round(entry - 50), VALKYRIEN_CEILING);
  }
  if (top + 45 >= minX && top - STAIRS_WIDTH <= maxX) {
    ctx.drawImage(balustrade('exit'), Math.round(top - STAIRS_WIDTH), VALKYRIEN_CEILING);
  }
  ctx.restore();
}

export function drawValkyrienHouse(t: number, minX = 0, maxX = W, foreground = false): void {
  const x = exitX(t);
  const image = foreground ? HOUSE_FRONT : HOUSE;
  if (x + EXIT_HOUSE_RIGHT + 16 < minX || x + EXIT_HOUSE_LEFT - 16 > maxX || !ready(image)) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, Math.round(x + EXIT_HOUSE_LEFT), GROUND - 64, EXIT_HOUSE_RIGHT - EXIT_HOUSE_LEFT, 64);
  if (ready(HOUSE_LIGHT)) {
    ctx.globalCompositeOperation = 'screen';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(HOUSE_LIGHT, Math.round(x + EXIT_HOUSE_LEFT - 16), GROUND - 80, 136, 96);
  }
  ctx.restore();
}
