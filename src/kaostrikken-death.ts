import { GROUND, H, W } from './config';
import bossMeta from '../assets/sprites/kaostrikken.json';
import deathMeta from '../assets/sprites/kaostrikken-death.json';
import { bossX } from './timeline';

export interface BossDeathPop {
  at: number;
  x: number;
  y: number;
  row: number;
}

export interface BossDeathPart {
  name: string;
  row: number;
  w: number;
  h: number;
  z: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  launchedAt: number;
}

export interface BossDeath {
  startedAt: number;
  boomAt: number;
  partsAt: number;
  nextPopAt: number;
  partsLaunched: boolean;
  mirrored: boolean;
  pops: BossDeathPop[];
  parts: BossDeathPart[];
}

const POP_INTERVAL = 1 / 6;
const BOOM_DURATION = deathMeta.boom.frames / deathMeta.boom.fps;
const POP_DURATION = deathMeta.pops.frames / deathMeta.pops.fps;

export function createBossDeath(startedAt: number, mirrored = false): BossDeath {
  const boomAt = startedAt + 1.5;
  return {
    startedAt, boomAt,
    partsAt: boomAt + deathMeta.boom.parts_fly_on_frame / deathMeta.boom.fps,
    nextPopAt: startedAt,
    partsLaunched: false, mirrored, pops: [], parts: [],
  };
}

function randomBetween([min, max]: readonly [number, number]): number {
  return min + Math.random() * (max - min);
}

function bodyPoint(at: number, mirrored: boolean): { x: number; y: number } {
  const [cellW, cellH] = deathMeta.boss_cell;
  const x = Math.random() * cellW;
  return {
    x: bossX(at) - bossMeta.anchorX + (mirrored ? cellW - x : x),
    y: GROUND - cellH + Math.random() * cellH,
  };
}

function spawnParts(death: BossDeath): void {
  const cellW = deathMeta.boss_cell[0], cellH = deathMeta.boss_cell[1];
  const originX = bossX(death.partsAt) - bossMeta.anchorX;
  const originY = GROUND - cellH;
  deathMeta.parts.list.forEach((entry, index) => {
    const z = entry.z ?? index;
    const count = entry.name.startsWith('bit_') ? entry.count ?? 0 : 1;
    for (let i = 0; i < count; i++) {
      const cx = entry.cx ?? Math.random() * cellW;
      const cy = entry.cy ?? Math.random() * cellH;
      const vx = Array.isArray(entry.vx)
        ? randomBetween([entry.vx[0] ?? 0, entry.vx[1] ?? 0]) : entry.vx ?? 0;
      const vy = Array.isArray(entry.vy)
        ? randomBetween([entry.vy[0] ?? 0, entry.vy[1] ?? 0]) : entry.vy ?? 0;
      death.parts.push({
        name: entry.name, row: entry.row, w: entry.w, h: entry.h, z,
        x: originX + (death.mirrored ? cellW - cx : cx), y: originY + cy,
        vx: death.mirrored ? -vx : vx, vy, spin: entry.spin ?? 0, launchedAt: death.partsAt,
      });
    }
  });
  death.partsLaunched = true;
}

export function bossDeathPartPosition(part: BossDeathPart, at: number, mirrored = false): { x: number; y: number; turn: number } {
  const elapsed = Math.max(0, at - part.launchedAt);
  const turn = Math.floor(elapsed * Math.abs(part.spin)) % deathMeta.parts.turns;
  const reversed = (part.spin < 0) !== mirrored;
  return {
    x: part.x + part.vx * elapsed,
    y: part.y + part.vy * elapsed + 0.5 * deathMeta.parts.gravity * elapsed * elapsed,
    turn: reversed ? (deathMeta.parts.turns - turn) % deathMeta.parts.turns : turn,
  };
}

export function advanceBossDeath(death: BossDeath, at: number, camera = 0): void {
  while (death.nextPopAt <= at && death.nextPopAt < death.boomAt) {
    const point = bodyPoint(death.nextPopAt, death.mirrored);
    death.pops.push({
      at: death.nextPopAt, x: point.x, y: point.y,
      row: Math.floor(Math.random() * deathMeta.pops.rows),
    });
    death.nextPopAt += POP_INTERVAL;
  }
  death.pops = death.pops.filter(pop => at - pop.at < POP_DURATION);
  if (at >= death.partsAt && !death.partsLaunched) spawnParts(death);
  death.parts = death.parts.filter(part => {
    const position = bossDeathPartPosition(part, at, death.mirrored);
    return position.x + 31 >= 0 && position.x - 31 <= W
      && position.y - camera + 31 >= 0 && position.y - camera - 31 <= H;
  });
  if (at >= death.boomAt + BOOM_DURATION && death.parts.length === 0) death.pops = [];
}

export const bossDeathMeta = deathMeta;
