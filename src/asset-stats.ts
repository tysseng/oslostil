import { BAR, PLAYER_MAX_HP } from './config';
import { isFighter, isNinjaKind } from './ninjas';
import { isPassenger } from './passengers';
import { POWERUPS, TYPES, isGhost, isPowerup, type EnemyKind } from './schedule';
import bundledStats from './asset-stats.json';

export interface AssetStats {
  speed: number;
  points: number;
  damage: number;
  healing: number;
  ammo: number;
  powerSeconds: number;
}

export const STAT_LIMITS: Record<keyof AssetStats, number> = {
  speed: 500, points: 1_000_000, damage: 1000, healing: PLAYER_MAX_HP, ammo: 1000, powerSeconds: 600,
};
export const ASSET_KINDS = Object.keys(TYPES) as EnemyKind[];
export type AssetStatsTable = Record<EnemyKind, AssetStats>;
export type AssetGroup = 'Enemies & hazards' | 'Pickable assets' | 'Stationary assets';
const defaultSpeed = (kind: EnemyKind): number => isGhost(kind) ? 65 : TYPES[kind].own;

export function assetGroup(kind: EnemyKind): AssetGroup {
  return TYPES[kind].pickup ? 'Pickable assets'
    : TYPES[kind].solid && kind !== 'fire' && kind !== 'tram' ? 'Stationary assets' : 'Enemies & hazards';
}

export function defaultAssetStats(kind: EnemyKind): AssetStats {
  const pickup = TYPES[kind].pickup;
  const stationary = assetGroup(kind) === 'Stationary assets';
  return {
    speed: defaultSpeed(kind),
    points: kind === 'vintage_scale' || isPowerup(kind) ? 200
      : pickup ? kind === 'terminal' ? 0 : 50
      : stationary || TYPES[kind].solid ? 0
      : kind === 'bot' || isPassenger(kind) ? 200 : isNinjaKind(kind) ? 150 : isFighter(kind) ? 120 : 100,
    damage: pickup || stationary ? 0 : kind === 'tram' ? PLAYER_MAX_HP : 1,
    healing: isPowerup(kind) ? POWERUPS[kind].hearts : 0,
    ammo: pickup && !isPowerup(kind) && kind !== 'terminal' ? 1 : 0,
    powerSeconds: kind === 'terminal' ? 8 * BAR : 0,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Partial published tables inherit defaults for new assets; invalid imports never apply partially. */
export function parseAssetStats(value: unknown): AssetStatsTable {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.assets)) {
    throw new Error('Expected asset stats JSON with version: 1 and an assets object.');
  }
  const table = Object.fromEntries(ASSET_KINDS.map(kind => [kind, defaultAssetStats(kind)])) as AssetStatsTable;
  for (const [kind, row] of Object.entries(value.assets)) {
    if (!Object.hasOwn(TYPES, kind) || !isRecord(row)) throw new Error(`Invalid asset: ${kind}`);
    const stats = table[kind as EnemyKind];
    for (const [field, number] of Object.entries(row)) {
      if (!Object.hasOwn(STAT_LIMITS, field)) throw new Error(`Unknown stat: ${kind}.${field}`);
      const key = field as keyof AssetStats;
      if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > STAT_LIMITS[key]
        || ((key === 'points' || key === 'ammo') && !Number.isInteger(number))) {
        throw new Error(`Invalid ${kind}.${field}: expected ${key === 'points' || key === 'ammo' ? 'an integer' : 'a number'} between 0 and ${STAT_LIMITS[key]}.`);
      }
      stats[key] = number;
    }
  }
  return table;
}

export const loadDefaultAssetStats = (): AssetStatsTable => parseAssetStats(bundledStats);
export const ASSET_STATS = loadDefaultAssetStats();
export const statsDocument = (assets: AssetStatsTable) => ({ version: 1, assets });
export function applyAssetStats(table: AssetStatsTable): void {
  for (const kind of ASSET_KINDS) Object.assign(ASSET_STATS[kind], table[kind]);
}
export const speedAdjustment = (kind: EnemyKind): number => ASSET_STATS[kind].speed - defaultSpeed(kind);
