// Enemy and pickup types for the layout in level.json.
import sheetJson from '../assets/sprites/enemies.json';
import flamesJson from '../assets/sprites/flames.json';
import propsJson from '../assets/sprites/props.json';
import lampsJson from '../assets/sprites/lamps.json';
import treesJson from '../assets/sprites/trees.json';
import boardJson from '../assets/sprites/board-broken.json';
import powerupsJson from '../assets/sprites/powerups.json';
import ghostJson from '../assets/sprites/ghost.json';
import bedsheetGhostJson from '../assets/sprites/ghost-bedsheet.json';
import conductorGhostJson from '../assets/sprites/ghost-slime.json';
import stationAssetsJson from '../assets/sprites/station-assets.json';
import countachJson from '../assets/sprites/neon-countach.json';
import testarossaJson from '../assets/sprites/neon-testarossa.json';
import neonStreetPropsJson from '../assets/sprites/neon-street-props.json';
import trafikantenJson from '../assets/sprites/neon-trafikanten.json';
import viceJson from '../assets/sprites/vice.json';
import dealershipJson from '../assets/backgrounds/neon-dealership.json';
import highriseJson from '../assets/backgrounds/neon-highrise-1.json';
import enturHighriseJson from '../assets/backgrounds/neon-highrise-2.json';
import bekkHighriseJson from '../assets/backgrounds/neon-highrise-3.json';
import barcodeJson from '../assets/backgrounds/barcode-skyline.json';
import plazaJson from '../assets/backgrounds/plaza-skyline.json';
import townhallJson from '../assets/backgrounds/radhuset-skyline.json';
import postgiroJson from '../assets/backgrounds/postgiro-skyline.json';
import fillerSkyline1Json from '../assets/backgrounds/filler-skyline-1.json';
import fillerSkyline2Json from '../assets/backgrounds/filler-skyline-2.json';
import fillerSkyline3Json from '../assets/backgrounds/filler-skyline-3.json';
import tomatoTrainJson from '../assets/vehicles/pixel/local-train-tomato-soup.json';
import burningTramJson from '../assets/vehicles/pixel/tram-tokyo-burning.json';
import neonLighthouseJson from '../assets/sprites/neon-lighthouse.json';
import firecrackersJson from '../assets/sprites/firecrackers.json';
import { NINJAS, THUGS, type NinjaKind, type ThugKind } from './ninjas';
import { PASSENGERS, type PassengerKind } from './passengers';

export type LampKind = keyof typeof lampsJson;
export const LAMPS = lampsJson;
export const LAMP_CELL_W = 96, LAMP_CELL_H = 80;
export const isLamp = (kind: EnemyKind): kind is LampKind => Object.hasOwn(LAMPS, kind);
const flameSprites = flamesJson.sprites;
export type FlameKind = `flame_${keyof typeof flameSprites}`;
export const FLAMES = Object.fromEntries(Object.entries(flameSprites).map(([name, meta]) => [`flame_${name}`, meta])) as
  Record<FlameKind, (typeof flameSprites)[keyof typeof flameSprites]>;
export const isFlame = (kind: EnemyKind): kind is FlameKind => Object.hasOwn(FLAMES, kind);
export const FLAME_CELL_W = 48, FLAME_CELL_H = 48;
export const STATION_ASSETS = stationAssetsJson;
export type StationAssetKind = keyof typeof STATION_ASSETS;
export const isStationAsset = (kind: EnemyKind): kind is StationAssetKind => Object.hasOwn(STATION_ASSETS, kind);
export const isWallPoster = (kind: EnemyKind): boolean => isStationAsset(kind) && STATION_ASSETS[kind].wall;
export const itemLayer = (kind: EnemyKind): number => isFillerSkyline(kind) ? -4 : isSkyline(kind) ? -3 : isWallPoster(kind) ? -2 : kind === 'burning_tram' ? -1.5 : isTree(kind) ? -1 : isHighrise(kind) || isDealership(kind) ? -0.75 : isNeonLighthouse(kind) ? 2 : kind === 'neon_trafikanten' ? -0.5 : kind === 'tram' || isFlame(kind) ? 1 : isStationAsset(kind) || isNeonCar(kind) || isNeonStreetProp(kind) || isProp(kind) || isLamp(kind) || kind === 'board_broken' || kind === 'tomato_train' ? 0 : 2;
export const BROKEN_BOARD = boardJson;
export const BLOB_HOP = sheetJson.blob_hop;
export const GHOST = ghostJson;
export const GHOSTS = { ghost: ghostJson, ghost_bedsheet: bedsheetGhostJson, ghost_conductor: conductorGhostJson };
export type GhostKind = keyof typeof GHOSTS;
export const isGhost = (kind: EnemyKind): kind is GhostKind => Object.hasOwn(GHOSTS, kind);
export const BLOB_POP = sheetJson.blob_pop;
export const POWERUPS = powerupsJson;
export type PowerupKind = keyof typeof powerupsJson;
export const isPowerup = (kind: EnemyKind): kind is PowerupKind => Object.hasOwn(POWERUPS, kind);

/** Trees (tools/sprites/trees.py): scenery behind the characters, not standable. */
export type TreeKind = keyof typeof treesJson;
export const TREES = treesJson;
export const TREE_CELL_W = 100, TREE_CELL_H = 100;
export const isTree = (kind: EnemyKind): kind is TreeKind => Object.hasOwn(TREES, kind);

const { sign_next_train: _stationSign, ...placeableProps } = propsJson;
export type PropKind = keyof typeof placeableProps;
export const PROPS = placeableProps;
export const PROP_CELL_W = 112, PROP_CELL_H = 64;
export const isProp = (kind: EnemyKind): kind is PropKind => Object.hasOwn(PROPS, kind);
export const NEON_LIGHTHOUSE = neonLighthouseJson;
export const isNeonLighthouse = (kind: EnemyKind): kind is 'neon_lighthouse' => kind === 'neon_lighthouse';

export const NEON_STREET_PROPS = {
  ...neonStreetPropsJson,
  neon_trafikanten: { ...trafikantenJson, padding: trafikantenJson.pad, top_span: [0, 0] as [number, number] },
};
export type NeonStreetPropKind = keyof typeof NEON_STREET_PROPS;
export const isNeonStreetProp = (kind: EnemyKind): kind is NeonStreetPropKind => Object.hasOwn(NEON_STREET_PROPS, kind);

export const NEON_CARS = { neon_countach: countachJson, neon_testarossa: testarossaJson };
export type NeonCarKind = keyof typeof NEON_CARS;
export const isNeonCar = (kind: EnemyKind): kind is NeonCarKind => Object.hasOwn(NEON_CARS, kind);
export const VICE = viceJson;
export type ViceKind = keyof typeof VICE;
export const isVice = (kind: EnemyKind): kind is ViceKind => Object.hasOwn(VICE, kind);
export const DEALERSHIP = dealershipJson;
export const isDealership = (kind: EnemyKind): kind is 'neon_dealership' => kind === 'neon_dealership';
export const HIGHRISES = { neon_highrise_1: highriseJson, neon_highrise_2: enturHighriseJson, neon_highrise_3: bekkHighriseJson };
export type HighriseKind = keyof typeof HIGHRISES;
export const isHighrise = (kind: EnemyKind): kind is HighriseKind => Object.hasOwn(HIGHRISES, kind);
export const BARCODE = barcodeJson;
export const SKYLINES = { barcode_skyline: barcodeJson, plaza_skyline: plazaJson, townhall_skyline: townhallJson, postgiro_skyline: postgiroJson };
export type SkylineKind = keyof typeof SKYLINES;
export const isSkyline = (kind: EnemyKind): kind is SkylineKind => Object.hasOwn(SKYLINES, kind);
export const FILLER_SKYLINES = {
  filler_skyline_1: fillerSkyline1Json,
  filler_skyline_2: fillerSkyline2Json,
  filler_skyline_3: fillerSkyline3Json,
};
export type FillerSkylineKind = keyof typeof FILLER_SKYLINES;
export const isFillerSkyline = (kind: EnemyKind): kind is FillerSkylineKind => Object.hasOwn(FILLER_SKYLINES, kind);
export const isBackgroundBuilding = (kind: EnemyKind): kind is 'neon_dealership' | HighriseKind | SkylineKind | FillerSkylineKind =>
  isDealership(kind) || isHighrise(kind) || isSkyline(kind) || isFillerSkyline(kind);

export type EnemyKind =
  | ViceKind | 'firecracker'
  | 'suitcase' | 'snow' | 'pigeon' | 'ticket' | 'blob' | 'blob_hop' | 'board_broken' | 'ninja' | 'drone' | 'gull' | 'ghost'
  | 'tram' | 'burning_tram' | 'tomato_train' | 'bot' | 'terminal' | 'fire' | 'coin' | 'shot' | 'fireball' | 'neon_lighthouse' | GhostKind | PowerupKind | PropKind | LampKind | FlameKind | NinjaKind | ThugKind | PassengerKind | 'tagger_spray' | TreeKind | StationAssetKind | NeonCarKind | NeonStreetPropKind | 'neon_dealership' | HighriseKind | SkylineKind | FillerSkylineKind;

/** One row of the enemy sprite sheet (assets/sprites/enemies.png, 32 × 32 bottom-centred cells). */
export interface SheetRow {
  row: number;
  frames: number;
  fps: number;
  /** visible size in game px */
  w: number;
  h: number;
  /** draw the cell this many px below the base (the gull: its wings sweep far below the body) */
  dy?: number;
}
/** Enemies and pickups use this sheet; trams and props have separate artwork. */
export type SheetKind = Exclude<EnemyKind, ViceKind | GhostKind | 'firecracker' | 'tram' | 'burning_tram' | 'tomato_train' | 'board_broken' | 'neon_lighthouse' | PowerupKind | PropKind | LampKind | FlameKind | Exclude<NinjaKind, 'ninja'> | ThugKind | PassengerKind | 'tagger_spray' | TreeKind | StationAssetKind | NeonCarKind | NeonStreetPropKind | 'neon_dealership' | HighriseKind | SkylineKind | FillerSkylineKind>;
export const SHEET: Record<SheetKind, SheetRow> = sheetJson;
export const SHEET_CELL = 32;

export interface EnemyType {
  w: number;
  h: number;
  /** height above the ground */
  y: number;
  hp: number;
  /** own speed added to the scroll speed */
  own: number;
  pickup?: boolean;
  /** can't be destroyed – jump or slide */
  solid?: boolean;
}

/**
 * The tram is a full-length moving platform (new light-blue tram, 30.5 m at TRAM_PPM).
 * Its x is the nose (left end), which reaches the player's spot on the beat. If it hits the player she is
 * thrown up in the air; she can land on the roof and ride it until it leaves the screen.
 */
/** drawn at the trains' scale (game px per metre) */
export const TRAM_PPM = 10;
/** 30.5 m long (tram-new.png) */
export const TRAM_LEN = 305;
/** walkable roof height above the ground: the roof line is 3.84 m above the wheel bottoms (the roof boxes stick up a bit more) */
export const TRAM_ROOF = 38;
/** own speed on top of the scroll speed (px/s); lower = longer rides */
export const TRAM_OWN = 40;
/** a rider standing still is carried back to this screen x, then falls off when the tail passes */
export const TRAM_EDGE = 8;
/** seconds of «!» warning before the nose enters the screen */
export const TRAM_WARN = 1.2;
export const TOMATO_TRAIN = tomatoTrainJson;
export const BURNING_TRAM = burningTramJson;
export const BURNING_TRAM_PARALLAX = 0.7;
/** Distance from the train's wheel bottoms to the platform surface. */
export const TRAIN_WHEEL_OFFSET = TOMATO_TRAIN.ppm * 0.875;
export const TOMATO_TRAIN_WAIT = 2;

/** Solid, harmless scenery types for every entry of a props/lamps/trees JSON table. */
function scenery<K extends string>(table: Record<K, { w: number; h: number }>): Record<K, EnemyType> {
  return Object.fromEntries((Object.entries(table) as [K, { w: number; h: number }][])
    .map(([k, v]) => [k, { w: v.w, h: v.h, y: 0, hp: 0, own: 0, solid: true }])) as Record<K, EnemyType>;
}

/** Hitbox size (w, h) comes from the sprite's visible size in enemies.json. */
const fromSheet = (k: SheetKind, rest: Omit<EnemyType, 'w' | 'h'>): EnemyType => ({ w: SHEET[k].w, h: SHEET[k].h, ...rest });

export const TYPES: Record<EnemyKind, EnemyType> = {
  firecracker: { w: firecrackersJson.sprites.firecracker.w, h: firecrackersJson.sprites.firecracker.h, y: 30, hp: 0, own: 0, pickup: true },
  vice_thrower: { w: VICE.vice_thrower.w, h: VICE.vice_thrower.h, y: 0, hp: 2, own: 25 },
  vice_scooter: { w: VICE.vice_scooter.w, h: VICE.vice_scooter.h, y: 0, hp: 2, own: 80 },
  suitcase_fly: { w: VICE.suitcase_fly.w, h: VICE.suitcase_fly.h, y: 40, hp: 1, own: 90 },
  suitcase: fromSheet('suitcase', { y: 0, hp: 1, own: 0 }),
  snow: fromSheet('snow', { y: 0, hp: 1, own: 0 }),
  pigeon: fromSheet('pigeon', { y: 26, hp: 1, own: 40 }),
  ticket: fromSheet('ticket', { y: 34, hp: 0, own: 0, pickup: true }), // collected = one more throw
  blob: fromSheet('blob', { y: 0, hp: 1, own: 20 }),
  ghost: { w: GHOST.w, h: GHOST.h, y: 30, hp: 2, own: 0 },
  ghost_bedsheet: { w: GHOSTS.ghost_bedsheet.w, h: GHOSTS.ghost_bedsheet.h, y: 30, hp: 2, own: 0 },
  ghost_conductor: { w: GHOSTS.ghost_conductor.w, h: GHOSTS.ghost_conductor.h, y: 30, hp: 2, own: 0 },
  blob_hop: fromSheet('blob_hop', { y: 0, hp: 1, own: 40 * 5 / 8 }),
  board_broken: { w: BROKEN_BOARD.w, h: Math.max(...BROKEN_BOARD.top), y: 0, hp: 0, own: 0, solid: true },
  ninja: { ...NINJAS.kinds.ninja, y: 0, hp: 1, own: 35 },
  ninja_oni: { ...NINJAS.kinds.ninja_oni, y: 0, hp: 2, own: 30 },
  ninja_kasa: { ...NINJAS.kinds.ninja_kasa, y: 0, hp: 1, own: 40 },
  thug: { ...THUGS.kinds.thug, y: 0, hp: 2, own: 30 },
  punk: { ...THUGS.kinds.punk, y: 0, hp: 1, own: 40 },
  tagger: { ...THUGS.kinds.tagger, y: 0, hp: 1, own: 35 },
  /** the tagger in spray mode, painting the subway: stands still */
  tagger_spray: { w: THUGS.kinds.tagger.w, h: THUGS.kinds.tagger.h, y: 0, hp: 1, own: 0 },
  adult: { ...PASSENGERS.kinds.adult, y: 0, hp: 2, own: 20 },
  child: { ...PASSENGERS.kinds.child, y: 0, hp: 1, own: 5 },
  senior: { ...PASSENGERS.kinds.senior, y: 0, hp: 2, own: 10 },
  student: { ...PASSENGERS.kinds.student, y: 0, hp: 2, own: 15 },
  drone: fromSheet('drone', { y: 30, hp: 1, own: 30 }),
  gull: fromSheet('gull', { y: 30, hp: 1, own: 30 }),
  tram: { w: TRAM_LEN, h: TRAM_ROOF, y: 0, hp: 99, own: TRAM_OWN, solid: true },
  burning_tram: { w: BURNING_TRAM.w, h: BURNING_TRAM.h, y: 0, hp: 0, own: 0, solid: true },
  tomato_train: { w: TOMATO_TRAIN.w, h: TOMATO_TRAIN.h, y: 0, hp: 0, own: 0, solid: true },
  bot: fromSheet('bot', { y: 0, hp: 2, own: 25 }),
  terminal: fromSheet('terminal', { y: 30, hp: 0, own: 0, pickup: true }),
  fire: fromSheet('fire', { y: 0, hp: 99, own: 0, solid: true }),
  coin: fromSheet('coin', { y: 38, hp: 0, own: 0, pickup: true }),
  shot: fromSheet('shot', { y: 6, hp: 1, own: 120 }),
  fireball: fromSheet('fireball', { y: 28, hp: 1, own: 120 }),
  // Props, lamps, flame overlays and trees are non-attackable scenery.
  ...scenery(PROPS), ...scenery(LAMPS), ...scenery(FLAMES), ...scenery(TREES), ...scenery(STATION_ASSETS), ...scenery(NEON_CARS), ...scenery(NEON_STREET_PROPS),
  ...scenery({ neon_lighthouse: { w: NEON_LIGHTHOUSE.w, h: NEON_LIGHTHOUSE.h } }),
  ...scenery({ neon_dealership: DEALERSHIP }), ...scenery(HIGHRISES),
  ...scenery(SKYLINES),
  ...scenery(FILLER_SKYLINES),
  ...Object.fromEntries((Object.keys(POWERUPS) as PowerupKind[]).map(kind =>
    [kind, { w: POWERUPS[kind].w, h: POWERUPS[kind].h, y: 30, hp: 0, own: 0, pickup: true }])) as Record<PowerupKind, EnemyType>,
};

export interface ScheduledEvent {
  /** time it reaches the player's spot */
  arr: number;
  type: EnemyKind;
  y?: number;
  label?: string;
  fromBoss?: boolean;
  /** Fixed relative speed for manually positioned items. */
  rel?: number;
  /** Tree depth: 0 is farthest away, 1 is nearest. */
  depth?: number;
  hop?: 'low' | 'high' | 'double';
  /** Song time at which a placed tomato train starts departing. */
  departAt?: number;
  /** Duration of the stop used to anchor the placed train. */
  trainWait?: number;
  /** Screen position and background scroll at placement. */
  trainX?: number;
  trainScroll?: number;
  /** Screen position and background scroll at placement for the burning tram. */
  anchorX?: number;
  anchorScroll?: number;
  /** Animation variation, independent of subsequent placement changes. */
  burningPhase?: number;
}

export function treeDepth(e: ScheduledEvent): number {
  if (e.depth !== undefined) return e.depth;
  const seed = Math.imul(Math.round(e.arr * 1000), 73856093) ^ Math.imul(Math.round((e.y ?? 0) * 1000), 19349663)
    ^ Math.imul(isTree(e.type) ? TREES[e.type].row + 1 : 0, 83492791);
  return (seed >>> 0) / 0xffffffff;
}
