import { BEAT, GROUND, barT } from './config';
import { scrollAt } from './timeline';
import buildings from '../assets/backgrounds/kaos-buildings.json';
import monsters from '../assets/sprites/kaos-monsters.json';

export type Building = keyof typeof buildings;
export type Monster = keyof typeof monsters.monsters;
export type Actor = 'munch_kaiju' | 'townhall_kaiju' | 'ape' | 'wolf';
export interface MonsterState { hp: number; hitAt?: number; defeatedAt?: number }
export type MonsterStates = Partial<Record<Actor, MonsterState>>;
export const MONSTER_HP = 3;
export const KAOS_START = barT(58);
export const KAOS_END = barT(70);
export const COLLAPSE = barT(65);
export const SINK = COLLAPSE + BEAT;
export const SINK_DURATION = 2 * BEAT;
export const KAOS_PARALLAX = 0.35;

export const BUILDINGS: Building[] = ['munch', 'postgiro', 'radhuset'];
export const ACTORS: Actor[] = ['munch_kaiju', 'townhall_kaiju', 'ape', 'wolf'];
export const ACTOR_MONSTER: Record<Actor, Monster> = { munch_kaiju: 'kaiju', townhall_kaiju: 'kaiju', ape: 'ape', wolf: 'wolf' };
export const TARGET: Record<Actor, Building> = { munch_kaiju: 'munch', townhall_kaiju: 'radhuset', ape: 'postgiro', wolf: 'radhuset' };
export const SIDE: Record<Actor, 'left' | 'right'> = { munch_kaiju: 'right', townhall_kaiju: 'left', ape: 'left', wolf: 'right' };
export const ANCHOR: Record<Building, number> = { munch: barT(62), postgiro: barT(65.5), radhuset: barT(67) };

export interface Pose { x: number; y: number; column: number; mirror: boolean }
export interface Hit { at: number; actor: Actor; building: Building; x: number; y: number; col: number; row: number }

/** Building x positions use the same world coordinate system and parallax. */
export function buildingX(building: Building, scroll: number, anchorScroll: number): number {
  return Math.round(160 - buildings[building].w / 2 - (scroll - anchorScroll) * KAOS_PARALLAX);
}

export function monsterPose(actor: Actor, t: number, scroll: number): Pose {
  const building = TARGET[actor], data = buildings[building];
  const x = buildingX(building, scroll, scrollAt(ANCHOR[building]));
  const base = GROUND - data.h;
  if (actor === 'wolf') {
    const roof = buildings.radhuset.roofs[4];
    return { x: x + (roof[0] + roof[1]) / 2 - 24, y: base + roof[2] - 48,
      column: 13 + Math.floor(t * 6) % 2, mirror: true };
  }
  const pose = climbingPose(actor, actor === 'ape' ? Math.min(t, SINK) : t);
  if (actor === 'ape' && t >= SINK) {
    const feet = fallingFeet(t);
    return { ...pose, x: x + pose.x, y: feet - 48, column: feet < GROUND ? 15 : 0 };
  }
  return { ...pose, x: x + pose.x + (actor === 'ape' ? collapseAt(t).shake : 0), y: base + pose.y };
}

export function defeatedMonsterPose(actor: Actor, defeatedAt: number, t: number, scroll: number): Pose {
  const start = monsterPose(actor, defeatedAt, scroll);
  const elapsed = Math.max(0, t - defeatedAt);
  const drift = (SIDE[actor] === 'left' ? 1 : -1) * 18 * elapsed;
  return {
    ...start,
    x: Math.round(start.x + drift),
    y: Math.round(Math.min(GROUND - 48, start.y + 120 * elapsed * elapsed)),
    column: 15,
  };
}

function edgeAt(building: Building, y: number, side: 'left' | 'right'): number {
  const edges = buildings[building].edges;
  const target = Math.max(0, Math.min(buildings[building].h - 1, y));
  let edge = edges[0];
  for (const candidate of edges) {
    if (candidate[0] > target) break;
    edge = candidate;
  }
  return edge[side === 'left' ? 1 : 2];
}

/** Pose coordinates are relative to the building's top-left. */
export function climbingPose(actor: Actor, t: number): Pose {
  const building = TARGET[actor], data = buildings[building], side = SIDE[actor];
  const elapsed = Math.max(0, t - KAOS_START);
  const cycle = (elapsed * 9) % 120;
  const height = actor === 'townhall_kaiju'
    ? Math.min(58, Math.max(0, t - barT(65)) * 8)
    : 22 + (cycle <= 60 ? cycle : 120 - cycle);
  const feetY = data.h - height;
  const wall = edgeAt(building, feetY - 28, side);
  const mirror = side === 'left', grip = monsters.monsters[ACTOR_MONSTER[actor]].grip_x;
  const x = wall - (mirror ? 47 - grip : grip);
  const phase = (((t - KAOS_START) / BEAT + 1e-8) % 1 + 1) % 1;
  const column = phase < 0.24 ? 9 : phase >= 0.72 ? 8 : 6 + Math.floor(elapsed * 6) % 2;
  return { x: Math.round(x), y: Math.round(feetY - 48), column, mirror };
}

export function cellRect(building: Building, col: number, row: number): [number, number, number, number] {
  const { w, h, cell } = buildings[building];
  return [col * cell, row * cell, Math.min(cell, w - col * cell), Math.min(cell, h - row * cell)];
}

function nearestCell(building: Building, x: number, y: number): [number, number] | null {
  const data = buildings[building];
  const col = Math.floor(x / data.cell), row = Math.floor(y / data.cell);
  const candidates = data.cells.filter(c => c[1] === row);
  if (!candidates.length) return null;
  const best = candidates.reduce((a, b) => Math.abs(b[0] - col) < Math.abs(a[0] - col) ? b : a);
  return [best[0], best[1]];
}

export function hitAt(actor: Actor, at: number): Hit | null {
  const building = TARGET[actor], pose = climbingPose(actor, at);
  const fist = monsters.monsters[ACTOR_MONSTER[actor]].fist.cpunch1;
  const x = pose.x + (pose.mirror ? 47 - fist[0] : fist[0]), y = pose.y + fist[1];
  const cell = nearestCell(building, x, y);
  return cell ? { at, actor, building, x, y, col: cell[0], row: cell[1] } : null;
}

const HITS: Hit[] = [];
for (let beat = 0; KAOS_START + beat * BEAT < KAOS_END; beat++) {
  const at = KAOS_START + beat * BEAT;
  for (const actor of ACTORS) {
    if (actor === 'wolf' || (actor === 'ape' && at >= COLLAPSE)) continue;
    const hit = hitAt(actor, at);
    if (hit) HITS.push(hit);
  }
}

export function hitsThrough(t: number, states: MonsterStates = {}): Hit[] {
  return HITS.filter(hit => hit.at <= t && hit.at <= (states[hit.actor]?.defeatedAt ?? Infinity));
}

export function damageAt(building: Building, t: number, states: MonsterStates = {}): Map<string, number> {
  const data = buildings[building], damage = new Map<string, number>();
  const valid = new Set(data.cells.map(([x, y]) => `${x},${y}`));
  for (const hit of HITS) {
    if (hit.at > t) break;
    if (hit.at > (states[hit.actor]?.defeatedAt ?? Infinity)) continue;
    if (hit.building !== building) continue;
    const key = `${hit.col},${hit.row}`;
    if ((damage.get(key) ?? 0) < data.hits_per_cell) {
      damage.set(key, (damage.get(key) ?? 0) + 1);
      continue;
    }
    const neighbours = [[hit.col - 1, hit.row], [hit.col + 1, hit.row], [hit.col, hit.row - 1], [hit.col, hit.row + 1]]
      .map(([x, y]) => `${x},${y}`).filter(k => valid.has(k) && (damage.get(k) ?? 0) < data.hits_per_cell);
    neighbours.sort((a, b) => (damage.get(a) ?? 0) - (damage.get(b) ?? 0));
    if (neighbours.length) damage.set(neighbours[0], (damage.get(neighbours[0]) ?? 0) + 1);
  }
  return damage;
}

export function collapseAt(t: number, states: MonsterStates = {}): { shake: number; sink: number; dust: number | null; rubble: boolean } {
  const defeatedAt = states.ape?.defeatedAt;
  if (defeatedAt !== undefined && defeatedAt <= t && defeatedAt <= SINK) {
    return { shake: 0, sink: 0, dust: null, rubble: false };
  }
  const elapsed = t - SINK;
  const active = t >= COLLAPSE && elapsed < SINK_DURATION;
  const shake = active ? (Math.floor((t - COLLAPSE) * 30) % 2 ? 1 : -1) : 0;
  const progress = Math.max(0, Math.min(1, elapsed / SINK_DURATION));
  const sink = Math.round(buildings.postgiro.h * progress * progress);
  const frame = Math.floor(elapsed * 6);
  return { shake, sink, dust: frame >= 0 && frame < 10 ? frame : null, rubble: frame >= 4 };
}

export function fallingFeet(t: number): number {
  const initialFeet = GROUND - buildings.postgiro.h + climbingPose('ape', SINK).y + 48;
  const elapsed = Math.max(0, t - SINK);
  return Math.min(GROUND, initialFeet + 120 * elapsed * elapsed);
}
