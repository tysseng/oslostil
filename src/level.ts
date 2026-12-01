import { GROUND, PX } from './config';
import { VALKYRIEN_DEPTH, stationPlacement } from './valkyrien';
import defaultLevel from './level.json';
import { isBackgroundBuilding, isGhost, isStationAsset, isTree, treeDepth, TOMATO_TRAIN_WAIT, TYPES, type EnemyKind, type ScheduledEvent } from './schedule';

function isKind(value: unknown): value is EnemyKind {
  return typeof value === 'string' && Object.hasOwn(TYPES, value);
}

function isEvent(value: unknown): value is ScheduledEvent {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  if (!isKind(e.type) || typeof e.arr !== 'number' || !Number.isFinite(e.arr)) return false;
  if ((isGhost(e.type) || isStationAsset(e.type)) && (typeof e.y !== 'number' || e.y >= 0)) return false;
  if (e.type === 'tomato_train' && (typeof e.departAt !== 'number' || !Number.isFinite(e.departAt) || (typeof e.y === 'number' && e.y < 0))) return false;
  if (e.departAt !== undefined && (typeof e.departAt !== 'number' || !Number.isFinite(e.departAt))) return false;
  if (e.trainWait !== undefined && (e.type !== 'tomato_train' || e.trainWait !== TOMATO_TRAIN_WAIT)) return false;
  if (e.trainX !== undefined && (e.type !== 'tomato_train' || typeof e.trainX !== 'number' || !Number.isFinite(e.trainX))) return false;
  if (e.trainScroll !== undefined && (e.type !== 'tomato_train' || typeof e.trainScroll !== 'number' || !Number.isFinite(e.trainScroll) || e.trainX === undefined)) return false;
  if (e.type === 'burning_tram' && (typeof e.anchorX !== 'number' || !Number.isFinite(e.anchorX) || typeof e.anchorScroll !== 'number' || !Number.isFinite(e.anchorScroll) || (typeof e.y === 'number' && e.y < 0))) return false;
  if (e.type !== 'burning_tram' && (e.anchorX !== undefined || e.anchorScroll !== undefined || e.burningPhase !== undefined)) return false;
  if (e.burningPhase !== undefined && (typeof e.burningPhase !== 'number' || !Number.isInteger(e.burningPhase) || e.burningPhase < 0 || e.burningPhase > 7)) return false;
  if (isBackgroundBuilding(e.type) && typeof e.y === 'number' && e.y < 0) return false;
  return (e.y === undefined || (typeof e.y === 'number' && Number.isFinite(e.y) && e.y >= -VALKYRIEN_DEPTH && e.y <= GROUND
      && (e.y >= 0 || stationPlacement(PX, GROUND - e.y, TYPES[e.type].w, TYPES[e.type].h, e.arr))))
    && (e.rel === undefined || (typeof e.rel === 'number' && Number.isFinite(e.rel) && e.rel > 0))
    && (e.depth === undefined || (typeof e.depth === 'number' && Number.isFinite(e.depth) && e.depth >= 0 && e.depth <= 1))
    && (e.hop === undefined || e.hop === 'low' || e.hop === 'high' || e.hop === 'double')
    && (e.label === undefined || typeof e.label === 'string')
    && (e.fromBoss === undefined || typeof e.fromBoss === 'boolean');
}

/** Validate external data and keep only fields understood by the game. */
export function parseLevel(value: unknown): ScheduledEvent[] {
  if (!Array.isArray(value)) {
    throw new Error('Expected a JSON array of level items with a valid type, arrival time and optional height/speed.');
  }
  // Previously placeable signs are now part of the canopy; retain the rest of older saved layouts.
  const items = value.filter(item => {
    if (!item || typeof item !== 'object' || item.type !== 'sign_next_train') return true;
    if (!isEvent({ ...item, type: 'tomb_flexus' })) {
      throw new Error('Expected a JSON array of level items with a valid type, arrival time and optional height/speed.');
    }
    return false;
  });
  if (!items.every(isEvent)) {
    throw new Error('Expected a JSON array of level items with a valid type, arrival time and optional height/speed.');
  }
  return items.map(({ type, arr, y, rel, label, fromBoss, depth, hop, departAt, trainWait, trainX, trainScroll, anchorX, anchorScroll, burningPhase }) => {
    const e: ScheduledEvent = { type, arr, y, rel, label, fromBoss, hop, departAt, trainX, trainScroll, anchorX, anchorScroll, burningPhase };
    if (type === 'tomato_train') {
      // Older drafts used a three-second stop and did not store its duration.
      e.departAt = departAt! - (trainWait === undefined ? 3 - TOMATO_TRAIN_WAIT : 0);
      e.trainWait = TOMATO_TRAIN_WAIT;
    }
    if (isTree(type)) e.depth = treeDepth({ ...e, depth });
    return e;
  });
}

/** Each load returns a fresh copy of the bundled layout. */
export function loadDefaultLevel(): ScheduledEvent[] {
  return parseLevel(defaultLevel);
}
