// Characters and enemies from sprite sheets; the boss and the tram are still drawn rectangle by rectangle.
import { BEAT, GROUND, PH, W } from '../config';
import { POWERUPS, isSkyline, isFillerSkyline, isDealership, isHighrise, isGhost, isNeonCar, isNeonLighthouse, isNeonStreetProp, isPowerup, BLOB_POP, BROKEN_BOARD, TREES, TREE_CELL_W, TREE_CELL_H, isTree, LAMPS, LAMP_CELL_W, LAMP_CELL_H, isLamp, FLAMES, FLAME_CELL_W, FLAME_CELL_H, isFlame, PROPS, PROP_CELL_W, PROP_CELL_H, isProp, SHEET, SHEET_CELL, TOMATO_TRAIN, type SheetKind, type TreeKind } from '../schedule';
import { drawDealership } from './neon-dealership';
import { drawHighrise } from './neon-highrise';
import { drawSkyline } from './barcode';
import { drawFillerSkyline } from './filler-skyline';
import { boardFrame, enemyHeight, enemyX, gumBubblePosition, hopPose, type BlobPop, type Enemy, type GumBubble, type RainbowState } from '../state';
import { ribbonLength, ribbonPoints } from '../rainbow';
import { NINJA_CELL_W, NINJA_CELL_H, THUGS, fighterRow, isFighter, isNinjaKind, ninjaColumn, ninjaJump } from '../ninjas';
import { PASSENGER_CELL_W, PASSENGER_CELL_H, PASSENGERS, isPassenger, passengerColumn } from '../passengers';
import { GUM, GUM_BLOW_DURATION } from '../gum';
import { R, canvas, ctx, horizontalBounds, loadImage, onPreload, ready, text } from './draw';

import friendUrl from '../../assets/sprites/friend.png';
import victoriaUrl from '../../assets/sprites/victoria.png';
import automatUrl from '../../assets/sprites/automat.png';
import enemiesUrl from '../../assets/sprites/enemies.png';
import { drawGhost } from './ghost';
import { drawFlexusLight } from './flexus';
import { isStationAsset } from '../schedule';
import { drawStationAsset } from './station-assets';
import { drawNeonCar } from './neon-cars';
import { drawNeonStreetProp } from './neon-street-props';
import { drawBurningTram } from './burning-tram';
import { isVice } from '../schedule';
import { drawVice } from './vice';
import propsUrl from '../../assets/sprites/props.png';
import lampsUrl from '../../assets/sprites/lamps.png';
import lightsUrl from '../../assets/sprites/lamps-light.png';
import ninjasUrl from '../../assets/sprites/ninjas.png';
import thugsUrl from '../../assets/sprites/thugs.png';
import passengersUrl from '../../assets/sprites/passengers.png';
import propLightsUrl from '../../assets/sprites/props-light.png';
import treesUrl from '../../assets/sprites/trees.png';
import treeLightsUrl from '../../assets/sprites/trees-light.png';
import boardUrl from '../../assets/sprites/board-broken.png';
import boardLightUrl from '../../assets/sprites/board-broken-light.png';
import powerupsUrl from '../../assets/sprites/powerups.png';
import powerupLightsUrl from '../../assets/sprites/powerups-light.png';
import tramUrl from '../../assets/vehicles/pixel/tram-new.png';
import tramLightUrl from '../../assets/vehicles/pixel/tram-new-light.png';
import tramMeta from '../../assets/vehicles/pixel/tram-new.json';
import neonTramUrl from '../../assets/vehicles/pixel/tram-neon.png';
import neonTramLightUrl from '../../assets/vehicles/pixel/tram-neon-light.png';
import tokyoTramUrl from '../../assets/vehicles/pixel/tram-tokyo.png';
import tokyoTramGlowUrl from '../../assets/vehicles/pixel/tram-tokyo-glow.png';
import tokyoTramLightUrl from '../../assets/vehicles/pixel/tram-tokyo-light.png';
import tokyoTramMeta from '../../assets/vehicles/pixel/tram-tokyo.json';
import tomatoTrainUrl from '../../assets/vehicles/pixel/local-train-tomato-soup.png';
import tomatoTrainGlowUrl from '../../assets/vehicles/pixel/local-train-tomato-soup-glow.png';
import tomatoTrainLightUrl from '../../assets/vehicles/pixel/local-train-tomato-soup-light.png';
import { COLOR_T, bossX, neonBackgroundsVisible, sectionAt } from '../timeline';
import bossUrl from '../../assets/sprites/kaostrikken.png';
import bossMeta from '../../assets/sprites/kaostrikken.json';
import bossPartsUrl from '../../assets/sprites/kaostrikken-parts.png';
import bossBoomUrl from '../../assets/sprites/kaostrikken-boom.png';
import bossBoomLightUrl from '../../assets/sprites/kaostrikken-boom-light.png';
import bossPopsUrl from '../../assets/sprites/kaostrikken-pops.png';
import bossPopsLightUrl from '../../assets/sprites/kaostrikken-pops-light.png';
import { bossDeathMeta, bossDeathPartPosition, type BossDeath } from '../kaostrikken-death';
import celebrationUrl from '../../assets/sprites/celebrate.png';
import automatCelebrationUrl from '../../assets/sprites/automat-celebrate.png';
import celebrationMeta from '../../assets/sprites/celebrate.json';
import rainbowUrl from '../../assets/sprites/automat-rainbow.png';
import rainbowTailUrl from '../../assets/sprites/rainbow-tail.png';
import { RAINBOW_LIGHT } from './rainbow-light';
import rainbowSparkleUrl from '../../assets/sprites/rainbow-sparkle.png';
import rainbowMeta from '../../assets/sprites/rainbow.json';
import flamesUrl from '../../assets/sprites/flames.png';
import flamesLightUrl from '../../assets/sprites/flames-light.png';
import flamesMeta from '../../assets/sprites/flames.json';
import gumUrl from '../../assets/sprites/gum.png';
import { drawNeonLighthouse, drawNeonLighthouseBeam } from './neon-lighthouse';
export { FIRECRACKERS, FIRECRACKER_LIGHT_SHEET, FIRECRACKER_SHEET, firecrackerMeta } from '../firecrackers';
import { drawFirecracker, FIRECRACKER_PICKUP_SPRITE } from '../firecrackers';
export type { FirecrackerKind } from '../firecrackers';

// The girls are pixel-art sprite sheets (made by tools/sprites/girls.py, editable in any pixel editor):
// 24×32 frames, row 0 = normal clothes, row 1 = ninja; feet on the bottom row, body centred on x = 12.
const FRAME_W = 24, FRAME_H = 32;
const FRAMES = ['idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'jumpUp', 'jumpDown', 'slide', 'attack'] as const;
type FrameName = (typeof FRAMES)[number];

export type Girl = 'victoria' | 'friend';
const CELEBRATION = loadImage(celebrationUrl), AUTOMAT_CELEBRATION = loadImage(automatCelebrationUrl);

export function drawCelebrating(member: Girl | 'machine', x: number, y: number, t: number): void {
  const machine = member === 'machine', data = machine ? celebrationMeta.automat : celebrationMeta.girls;
  const img = machine ? AUTOMAT_CELEBRATION : CELEBRATION;
  if (!ready(img)) return;
  const [w, h] = data.frame, turn = celebrationMeta.girls.anims.turn;
  const turnTime = turn.frames.length / turn.fps;
  const takeoff = data.anims.jump.durations[0]!, land = data.anims.jump.durations[3]!, air = 0.6;
  let col: number, lift = 0;
  if (!machine && t < turnTime) col = turn.frames[Math.min(turn.frames.length - 1, Math.floor(Math.max(0, t) * turn.fps))];
  else {
    const elapsed = Math.max(0, t - turnTime);
    if (elapsed < 1.2 || elapsed >= 1.2 + takeoff + air + land) {
      const wave = data.anims.wave;
      col = wave.frames[Math.floor(elapsed * wave.fps) % wave.frames.length];
    } else {
      const jump = elapsed - 1.2, frames = data.anims.jump.frames;
      col = jump < takeoff ? frames[0] : jump < takeoff + air / 2 ? frames[1]
        : jump < takeoff + air ? frames[2] : jump < takeoff + air + land ? frames[3] : data.anims.idle.frames[0];
      if (jump >= takeoff && jump < takeoff + air) {
        const u = (jump - takeoff) / air;
        lift = 4 * 22 * u * (1 - u);
      }
    }
  }
  const row = member === 'machine' ? 0 : celebrationMeta.girls.rows[member];
  ctx.drawImage(img, col * w, row * h, w, h, Math.round(x - w / 2), Math.round(y - lift - h), w, h);
}
const SHEETS: Record<Girl, HTMLImageElement> = { victoria: loadImage(victoriaUrl), friend: loadImage(friendUrl) };
/** ninja trim colour, used for the second line of the katana slash */
const TRIM: Record<Girl, string> = { victoria: '#ff3b6b', friend: '#a64dff' };

export interface Pose { white?: boolean; ninja: boolean; air?: boolean; rising?: boolean; slide?: boolean; atk?: boolean; idle?: boolean }

function frameFor(t: number, st: Pose): FrameName {
  if (st.slide) return 'slide';
  if (st.atk) return 'attack';
  if (st.air) return st.rising ? 'jumpUp' : 'jumpDown';
  if (st.idle) return Math.floor(t * 2) % 2 ? 'idle1' : 'idle0';
  return FRAMES[2 + (Math.floor(t * 12) % 4)];
}

/** All-white copies of the girls' sheets, for the respawn flashing (made once the sheet has loaded). */
const WHITE: Partial<Record<Girl, HTMLCanvasElement>> = {};
function whiteSheet(girl: Girl): HTMLCanvasElement {
  let c = WHITE[girl];
  if (!c) {
    const img = SHEETS[girl];
    c = WHITE[girl] = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  }
  return c;
}
onPreload(() => { for (const girl of Object.keys(SHEETS) as Girl[]) if (ready(SHEETS[girl])) whiteSheet(girl); });

/** One of the girls, feet at (x, y). */
export function drawGirl(girl: Girl, x: number, y: number, t: number, st: Pose): void {
  const sheetImg = SHEETS[girl];
  if (!sheetImg.complete || !sheetImg.naturalWidth) return;
  const img = st.white ? whiteSheet(girl) : sheetImg;
  const col = FRAMES.indexOf(frameFor(t, st)), row = st.ninja ? 1 : 0;
  ctx.drawImage(img, col * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H, Math.round(x - 12), Math.round(y - FRAME_H), FRAME_W, FRAME_H);
  if (st.atk && st.ninja && !st.slide) { // katana slash
    ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 3, y - 14, 16, -1.2, 1.0); ctx.stroke();
    ctx.strokeStyle = TRIM[girl]; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + 3, y - 14, 13, -1.0, 0.8); ctx.stroke();
  }
}

/** Automat Victoria, the ticket-machine companion (sprite sheet from tools/sprites/automat.py). */
const AUTOMAT = loadImage(automatUrl);
const AUTOMAT_FRAMES = ['idle0', 'idle1', 'talk0', 'talk1', 'cheer0', 'cheer1', 'plain'] as const;
export type Mood = 'idle' | 'talk' | 'cheer';

/** An ordinary ticket machine on the platform (same style as Victoria, no face, no arms), base at (x, y). */
export function drawPlatformMachine(x: number, y: number): void {
  if (!ready(AUTOMAT)) return;
  ctx.drawImage(AUTOMAT, AUTOMAT_FRAMES.indexOf('plain') * 24, 0, 24, 32, Math.round(x - 12), Math.round(y) - 32, 24, 32);
}

/** Draws her with the base at (x, y), bobbing gently (bob = amplitude in px). */
export function drawMachine(x: number, y: number, t: number, mood: Mood = 'idle', bob = 2, flying = false): void {
  if (!ready(AUTOMAT)) return;
  const oy = Math.round(y + Math.sin(t * 3) * bob);
  if (flying) {
    for (const [i, offset] of [-5, 5].entries()) {
      const length = 7 + Math.floor((Math.sin(t * 39 + i * 2.4) + 1) * 2);
      R(x + offset - 2, oy - 1, 5, 4, '#ff5a24');
      R(x + offset - 1, oy + 3, 3, length - 4, '#ff5a24');
      R(x + offset, oy + length - 1, 1, 2, '#ff5a24');
      R(x + offset - 1, oy - 1, 3, 4, '#ffb52e');
      R(x + offset, oy + 3, 1, length - 4, '#ffb52e');
      R(x + offset, oy - 1, 1, 3, '#fff3a1');
    }
  }
  let frame: (typeof AUTOMAT_FRAMES)[number];
  if (mood === 'talk') frame = Math.floor(t * 8) % 2 ? 'talk0' : 'talk1';
  else if (mood === 'cheer') frame = Math.floor(t * 6) % 2 ? 'cheer0' : 'cheer1';
  else frame = t % 3.2 < 0.15 ? 'idle1' : 'idle0'; // blink every few seconds
  const col = AUTOMAT_FRAMES.indexOf(frame);
  ctx.drawImage(AUTOMAT, col * 24, 0, 24, 32, Math.round(x - 12), oy - 32, 24, 32);
}

const RAINBOW_MACHINE = loadImage(rainbowUrl), RAINBOW_TAIL = loadImage(rainbowTailUrl);
const RAINBOW_SPARKLE = loadImage(rainbowSparkleUrl);

export function drawRainbowMachine(r: RainbowState, t: number, mood: Mood): void {
  const points = ribbonPoints(r, ribbonLength(r, t));
  const parity = Math.floor((t - PH) / BEAT) & 1;
  ctx.save();
  ctx.globalAlpha = r.blend * 0.75;
  if (ready(RAINBOW_LIGHT)) {
    ctx.globalCompositeOperation = 'screen';
    const { w, h, centre } = rainbowMeta.tail_light;
    for (const p of points) ctx.drawImage(RAINBOW_LIGHT, Math.round(p.x) - centre[0], Math.round(p.y) - centre[1], w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (ready(RAINBOW_TAIL)) {
    const { w, h, centre_y } = rainbowMeta.tail;
    for (let i = points.length - 1; i >= 0; i--) {
      const col = i === points.length - 1 ? 3 : i === points.length - 2 ? 2 : (i + parity) % 2;
      const p = points[i];
      ctx.drawImage(RAINBOW_TAIL, col * w, 0, w, h, Math.round(p.x) - w / 2, Math.round(p.y) - centre_y, w, h);
    }
  }
  ctx.globalAlpha = r.blend;
  if (ready(RAINBOW_MACHINE)) {
    const { w, h, anchor, fps } = rainbowMeta.fly;
    const sinceBeat = ((t - PH) % BEAT + BEAT) % BEAT;
    const col = sinceBeat < 0.16 ? 2 + Math.floor(sinceBeat / 0.08) : Math.floor(t * fps) % 2;
    const x = Math.round(r.x), y = Math.round(r.y);
    if (r.vx < -20) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(RAINBOW_MACHINE, col * w, 0, w, h, -anchor[0], y - anchor[1], w, h);
      ctx.restore();
    } else ctx.drawImage(RAINBOW_MACHINE, col * w, 0, w, h, x - anchor[0], y - anchor[1], w, h);
  }
  ctx.globalAlpha = 1 - r.blend;
  drawMachine(r.x, r.y, t, mood, 0, true);
  ctx.globalAlpha = r.blend;
  if (ready(RAINBOW_SPARKLE)) {
    const { w, h, centre, fps } = rainbowMeta.sparkle;
    for (const p of r.sparkles) {
      const frame = Math.floor(p.age * fps);
      ctx.drawImage(RAINBOW_SPARKLE, frame * w, 0, w, h, Math.round(p.x) - centre[0], Math.round(p.y) - centre[1], w, h);
    }
  }
  ctx.restore();
}

/**
 * The light-blue tram as a pixel sprite (tools/vehicles/pixel_trams.py, assets/vehicles/pixel/): 1 image px =
 * 1 game px, drawn unsmoothed at whole game px, front (head lamp, «13» sign) on the left.
 * x = leading end (left end), wheels on y. Neon Oslo uses the cyan/pink recolour of the same sprite.
 * Each has a light layer (head and tail lamps), padded tramMeta.light.padding px, drawn with `screen`.
 */
const TRAM_IMG = loadImage(tramUrl), TRAM_LIGHT = loadImage(tramLightUrl);
const NEON_TRAM_IMG = loadImage(neonTramUrl), NEON_TRAM_LIGHT = loadImage(neonTramLightUrl);
/** Tokyoslo's two-car green-and-cream tram as a pixel sprite (pixel_trams.py `tram-tokyo`, 304 × 42, roof 38): same size,
 * so the same physics. Lit windows glow (`-glow.png`, `screen`, right after the tram, behind the characters); its
 * head/tail lamp light layer is drawn in front of the characters like the other trams'. */
const TOKYO_TRAM_IMG = loadImage(tokyoTramUrl), TOKYO_TRAM_GLOW = loadImage(tokyoTramGlowUrl), TOKYO_TRAM_LIGHT = loadImage(tokyoTramLightUrl);
const TOMATO_TRAIN_IMG = loadImage(tomatoTrainUrl), TOMATO_TRAIN_GLOW = loadImage(tomatoTrainGlowUrl), TOMATO_TRAIN_LIGHT = loadImage(tomatoTrainLightUrl);

export function drawTomatoTrain(e: Enemy, x: number, t: number, lights = false): void {
  const left = Math.round(x - TOMATO_TRAIN.w / 2), top = Math.round(GROUND - enemyHeight(e, t)) - TOMATO_TRAIN.h;
  ctx.save();
  ctx.translate(2 * left + TOMATO_TRAIN.w, 0);
  ctx.scale(-1, 1);
  if (lights) {
    ctx.globalCompositeOperation = 'screen';
    if (ready(TOMATO_TRAIN_GLOW)) ctx.drawImage(TOMATO_TRAIN_GLOW, left - TOMATO_TRAIN.glow.padding, top - TOMATO_TRAIN.glow.padding);
    if (ready(TOMATO_TRAIN_LIGHT)) ctx.drawImage(TOMATO_TRAIN_LIGHT, left - TOMATO_TRAIN.light.padding, top - TOMATO_TRAIN.light.padding);
  } else if (ready(TOMATO_TRAIN_IMG)) ctx.drawImage(TOMATO_TRAIN_IMG, left, top);
  ctx.restore();
}
const isTokyoTram = (e: Enemy): boolean => e.arr >= COLOR_T; // trams due after 1:42 are Tokyoslo trams

function drawTram(x: number, y: number, t: number, tokyo = false): void {
  if (x > W && Math.floor(t * 8) % 2) text('!', W - 12, GROUND - 52, '#ff4040', 16); // warning before it rolls in
  if (tokyo) {
    const left = Math.round(x), top = Math.round(y) - tokyoTramMeta.h, pad = tokyoTramMeta.glow.padding;
    if (ready(TOKYO_TRAM_IMG)) ctx.drawImage(TOKYO_TRAM_IMG, left, top);
    if (ready(TOKYO_TRAM_GLOW)) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(TOKYO_TRAM_GLOW, left - pad, top - pad);
      ctx.restore();
    }
    return;
  }
  const img = sectionAt(t).scene === 'neon' ? NEON_TRAM_IMG : TRAM_IMG;
  if (ready(img)) ctx.drawImage(img, Math.round(x), Math.round(y) - img.naturalHeight);
}

/** The pixel tram's lamp light, in front of the characters (screen blend). */
function drawTramLight(e: Enemy, x: number, t: number): void {
  const tokyo = isTokyoTram(e), m = tokyo ? tokyoTramMeta : tramMeta;
  const img = tokyo ? TOKYO_TRAM_LIGHT : sectionAt(t).scene === 'neon' ? NEON_TRAM_LIGHT : TRAM_LIGHT, pad = m.light.padding;
  if (!ready(img)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(img, Math.round(x) - pad, Math.round(GROUND - enemyHeight(e, t)) - m.h - pad);
  ctx.restore();
}

/** Enemies, obstacles, pickups and boss shots: one sheet row per kind (tools/sprites/enemies.py). */
const ENEMIES = loadImage(enemiesUrl);
const BOARD_IMAGE = loadImage(boardUrl), BOARD_LIGHT = loadImage(boardLightUrl);
const POWERUP_IMAGE = loadImage(powerupsUrl), POWERUP_LIGHT = loadImage(powerupLightsUrl);
const PROP_IMAGE = loadImage(propsUrl);
const LAMP_IMAGE = loadImage(lampsUrl), LIGHT_IMAGE = loadImage(lightsUrl);
const FLAME_IMAGE = loadImage(flamesUrl), FLAME_LIGHT_IMAGE = loadImage(flamesLightUrl);
const GUM_IMAGE = loadImage(gumUrl);

export function drawLampLights(enemies: Enemy[], t: number): void {
  ctx.save();
  const bounds = horizontalBounds(), transform = ctx.getTransform(), top = -transform.f / transform.d;
  for (const e of enemies) { // street-lamp light doesn't fall on the tram's side (pixel and Tokyoslo trams are the same size)
    if (e.dead || e.type !== 'tram') continue;
    ctx.beginPath();
    ctx.rect(bounds.left, top, bounds.right - bounds.left, canvas.height / transform.d);
    const m = isTokyoTram(e) ? tokyoTramMeta : tramMeta;
    ctx.rect(Math.round(enemyX(e, t)), Math.round(GROUND - e.y) - m.h, m.w, m.h);
    ctx.clip('evenodd');
  }
  for (const e of enemies) if (!e.dead) {
    if (isNeonLighthouse(e.type)) {
      if (neonBackgroundsVisible(sectionAt(t).scene, t)) drawNeonLighthouseBeam(enemyX(e, t), GROUND - enemyHeight(e, t), t);
    } else drawLampLight(e, enemyX(e, t), t);
  }
  ctx.restore();
  for (const e of enemies) if (!e.dead && e.type === 'tram') drawTramLight(e, enemyX(e, t), t);
}
const NINJA_IMAGE = loadImage(ninjasUrl), THUG_IMAGE = loadImage(thugsUrl), PASSENGER_IMAGE = loadImage(passengersUrl);
const PROP_LIGHT_IMAGE = loadImage(propLightsUrl), TREE_IMAGE = loadImage(treesUrl);
const TREE_LIGHT_IMAGE = loadImage(treeLightsUrl);

function treeFrame(kind: TreeKind, t: number, arr: number): number {
  const tree = TREES[kind];
  return Math.floor(t * tree.fps + arr * 3) % tree.frames;
}

/** Light from lamps and lit props (the dusk kiosk), drawn in front of the characters. */
export function drawLampLight(e: Enemy, x: number, t = 0): void {
  if (e.type === 'vice_scooter') {
    drawVice(e.type, e, x, GROUND - enemyHeight(e, t), t, true);
    return;
  }
  if (isPowerup(e.type)) {
    if (e.type === 'flexus') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      drawFlexusLight(x, GROUND - enemyHeight(e, t), t);
      ctx.restore();
      return;
    }
    if (!ready(POWERUP_LIGHT)) return;
    const sp = POWERUPS[e.type], C = SHEET_CELL, frame = Math.floor(t * sp.fps) % sp.frames;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(POWERUP_LIGHT, frame * C, sp.row * C, C, C, Math.round(x - C / 2), Math.round(GROUND - enemyHeight(e, t)) - C, C, C);
    ctx.restore();
    return;
  }
  if (e.type === 'board_broken') {
    if (!ready(BOARD_LIGHT)) return;
    const [w, h] = BROKEN_BOARD.cell;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(BOARD_LIGHT, boardFrame(e, t) * w, 0, w, h, Math.round(x - w / 2), Math.round(GROUND - e.y - h), w, h);
    ctx.restore();
    return;
  }
  if (isTree(e.type)) {
    const tree = TREES[e.type];
    if ('light_pad' in tree && typeof tree.light_pad === 'number' && ready(TREE_LIGHT_IMAGE)) {
      const pad = tree.light_pad, cell = TREE_CELL_W + pad * 2, frame = treeFrame(e.type, t, e.arr);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(TREE_LIGHT_IMAGE, frame * cell, tree.row * cell, cell, cell,
        Math.round(x - TREE_CELL_W / 2 - pad), Math.round(GROUND - e.y - TREE_CELL_H - pad), cell, cell);
      ctx.restore();
    }
    return;
  }
  if (isProp(e.type) && ready(PROP_LIGHT_IMAGE)) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(PROP_LIGHT_IMAGE, 0, PROPS[e.type].row * PROP_CELL_H, PROP_CELL_W, PROP_CELL_H,
      Math.round(x - PROP_CELL_W / 2), Math.round(GROUND - e.y - PROP_CELL_H), PROP_CELL_W, PROP_CELL_H);
    ctx.restore();
    return;
  }
  if (!isLamp(e.type) || !ready(LIGHT_IMAGE)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(LIGHT_IMAGE, 0, LAMPS[e.type].row * LAMP_CELL_H, LAMP_CELL_W, LAMP_CELL_H,
    Math.round(x - LAMP_CELL_W / 2), Math.round(GROUND - e.y - LAMP_CELL_H), LAMP_CELL_W, LAMP_CELL_H);
  ctx.restore();
}

/** Draw one frame of an enemy-sheet sprite with its base at (x, y) (also used for the HUD ticket icon). */
export function drawEnemySprite(kind: SheetKind, x: number, y: number, t: number, frame?: number): void {
  if (!ready(ENEMIES)) return;
  const sp = SHEET[kind], f = frame ?? Math.floor(t * sp.fps) % sp.frames, C = SHEET_CELL;
  ctx.drawImage(ENEMIES, f * C, sp.row * C, C, C, Math.round(x - C / 2), Math.round(y) - C, C, C);
}

export function drawBlobPop(pop: BlobPop): void {
  if (!ready(ENEMIES)) return;
  const C = SHEET_CELL, frame = Math.floor(pop.age * BLOB_POP.fps);
  ctx.drawImage(ENEMIES, frame * C, BLOB_POP.row * C, C, C, Math.round(pop.x - C / 2), Math.round(pop.y) - C, C, C);
}

export function drawEnemy(e: Enemy, x: number, t: number, player?: { x: number; y: number }): void {
  const y = GROUND - enemyHeight(e, t);
  if (e.type === 'firecracker') {
    drawFirecracker(FIRECRACKER_PICKUP_SPRITE, x, y + 2 * Math.sin(t * 4), t);
    return;
  }
  if (e.type === 'burning_tram') {
    drawBurningTram(x, y, t, e.burningPhase);
    return;
  }
  if (e.type === 'tomato_train') {
    drawTomatoTrain(e, x, t);
    drawTomatoTrain(e, x, t, true);
    return;
  }
  if (isVice(e.type)) {
    drawVice(e.type, e, x, y, t);
    return;
  }
  if (isDealership(e.type)) {
    drawDealership(x, y);
    return;
  }
  if (isSkyline(e.type)) {
    drawSkyline(e.type, x, y, player);
    return;
  }
  if (isFillerSkyline(e.type)) {
    drawFillerSkyline(e.type, x, y);
    return;
  }
  if (isHighrise(e.type)) {
    drawHighrise(e.type, x, y);
    return;
  }
  if (isNeonCar(e.type)) {
    drawNeonCar(e.type, x, y);
    return;
  }
  if (isNeonStreetProp(e.type)) {
    if (e.type !== 'neon_trafikanten' || neonBackgroundsVisible(sectionAt(t).scene, t)) drawNeonStreetProp(e.type, x, y);
    return;
  }
  if (isNeonLighthouse(e.type)) {
    if (neonBackgroundsVisible(sectionAt(t).scene, t)) drawNeonLighthouse(x, y);
    return;
  }
  if (isStationAsset(e.type)) {
    drawStationAsset(e.type, x, y);
    return;
  }
  if (isGhost(e.type)) {
    ctx.save();
    ctx.globalAlpha = 0.8;
    drawGhost(e, x, y, t);
    ctx.restore();
    return;
  }
  if (isPowerup(e.type)) {
    const sp = POWERUPS[e.type], C = SHEET_CELL, frame = Math.floor(t * sp.fps) % sp.frames;
    if (ready(POWERUP_IMAGE)) ctx.drawImage(POWERUP_IMAGE, frame * C, sp.row * C, C, C, Math.round(x - C / 2), Math.round(y) - C, C, C);
    return;
  }
  if (e.type === 'tram') { drawTram(x, y, t, isTokyoTram(e)); return; }
  if (e.type === 'board_broken') {
    const [w, h] = BROKEN_BOARD.cell;
    if (ready(BOARD_IMAGE)) ctx.drawImage(BOARD_IMAGE, boardFrame(e, t) * w, 0, w, h, Math.round(x - w / 2), Math.round(y - h), w, h);
    return;
  }
  if (e.type === 'blob_hop') {
    drawEnemySprite('blob_hop', x, y, t, hopPose(e, t).frame);
    return;
  }
  if (isLamp(e.type)) {
    if (ready(LAMP_IMAGE)) ctx.drawImage(LAMP_IMAGE, 0, LAMPS[e.type].row * LAMP_CELL_H, LAMP_CELL_W, LAMP_CELL_H,
      Math.round(x - LAMP_CELL_W / 2), Math.round(y - LAMP_CELL_H), LAMP_CELL_W, LAMP_CELL_H);
    return;
  }
  if (isFlame(e.type)) {
    const flame = FLAMES[e.type], frame = Math.floor(t * flame.fps + e.arr * 3) % flame.frames;
    const left = Math.round(x - FLAME_CELL_W / 2), top = Math.round(y - FLAME_CELL_H);
    if (ready(FLAME_IMAGE)) {
      ctx.drawImage(FLAME_IMAGE, frame * FLAME_CELL_W, flame.row * FLAME_CELL_H, FLAME_CELL_W, FLAME_CELL_H,
        left, top, FLAME_CELL_W, FLAME_CELL_H);
    }
    if (flame.light && ready(FLAME_LIGHT_IMAGE)) {
      const pad = flamesMeta.light_pad, w = FLAME_CELL_W + pad * 2, h = FLAME_CELL_H + pad * 2;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(FLAME_LIGHT_IMAGE, frame * w, flame.row * h, w, h, left - pad, top - pad, w, h);
      ctx.restore();
    }
    return;
  }
  if (isFighter(e.type)) { // ninjas and thugs: run, crouch, jump and attack frames (src/ninjas.ts)
    const img = isNinjaKind(e.type) ? NINJA_IMAGE : THUG_IMAGE;
    const jump = ninjaJump(e.type, t - e.arr);
    const duel = player ? {
      x,
      playerX: player.x,
      playerGrounded: player.y >= GROUND - 0.5,
      enemyGrounded: e.y === (e.y0 ?? e.y) && jump.lift === 0,
      parryUntil: e.parryUntil,
    } : undefined;
    if (ready(img)) ctx.drawImage(img, ninjaColumn(e.type, t - e.arr, t, e.arr, duel) * NINJA_CELL_W,
      fighterRow(e.type) * NINJA_CELL_H, NINJA_CELL_W, NINJA_CELL_H,
      Math.round(x - NINJA_CELL_W / 2), Math.round(y - NINJA_CELL_H), NINJA_CELL_W, NINJA_CELL_H);
    return;
  }
  if (e.type === 'tagger_spray') { // the tagger painting the subway; his body sits at spray.body_x in the cell
    const sp = THUGS.spray, f = Math.floor(t * sp.fps + e.arr * 3) % sp.frames;
    if (ready(THUG_IMAGE)) ctx.drawImage(THUG_IMAGE, f * NINJA_CELL_W, sp.row * NINJA_CELL_H, NINJA_CELL_W, NINJA_CELL_H,
      Math.round(x - sp.body_x), Math.round(y - NINJA_CELL_H), NINJA_CELL_W, NINJA_CELL_H);
    return;
  }
  if (isPassenger(e.type)) { // zombie travellers; the label (ADULT, CHILD …) stays above them
    const gumStart = e.gumStart ?? Infinity;
    const gumAge = t - gumStart, blowing = e.type === 'child' && gumAge >= 0 && gumAge < GUM_BLOW_DURATION;
    const idleFrame = blowing ? Math.floor(gumAge * PASSENGERS.fps.idle) % PASSENGERS.anims.idle.length : undefined;
    const cellX = Math.round(x - PASSENGER_CELL_W / 2), cellY = Math.round(y - PASSENGER_CELL_H);
    if (ready(PASSENGER_IMAGE)) ctx.drawImage(PASSENGER_IMAGE, passengerColumn(t - e.arr, t, e.arr, idleFrame) * PASSENGER_CELL_W,
      PASSENGERS.kinds[e.type].row * PASSENGER_CELL_H, PASSENGER_CELL_W, PASSENGER_CELL_H,
      cellX, cellY, PASSENGER_CELL_W, PASSENGER_CELL_H);
    if (blowing && ready(GUM_IMAGE)) {
      const idleName = `idle${idleFrame ?? 0}` as keyof typeof GUM.child_mouth;
      const [mouthX, mouthY] = GUM.child_mouth[idleName];
      const [anchorX, anchorY] = GUM.mouth, { gum_blow: blow } = GUM.sprites;
      const frame = Math.floor(gumAge * blow.fps);
      ctx.drawImage(GUM_IMAGE, frame * GUM.cell[0], blow.row * GUM.cell[1], GUM.cell[0], GUM.cell[1],
        cellX + mouthX - anchorX, cellY + mouthY - anchorY, GUM.cell[0], GUM.cell[1]);
    }
    text(e.label ?? PASSENGERS.kinds[e.type].label, x, y - PASSENGERS.kinds[e.type].h - 6, '#ff4040', 4, 'center');
    return;
  }
  if (e.type === 'gull') { // each gull flaps out of step with the others
    drawEnemySprite('gull', x, y + (SHEET.gull.dy ?? 0), t + (e.arr * 0.37) % 1);
    return;
  }
  if (isTree(e.type)) {
    const tree = TREES[e.type], frame = treeFrame(e.type, t, e.arr);
    if (ready(TREE_IMAGE)) ctx.drawImage(TREE_IMAGE, frame * TREE_CELL_W, tree.row * TREE_CELL_H, TREE_CELL_W, TREE_CELL_H,
      Math.round(x - TREE_CELL_W / 2), Math.round(y - TREE_CELL_H), TREE_CELL_W, TREE_CELL_H);
    return;
  }
  if (isProp(e.type)) { // animated props (lanterns, neon, steam) have one column per frame
    const pr = PROPS[e.type], f = Math.floor(t * pr.fps + e.arr * 3) % pr.frames;
    if (ready(PROP_IMAGE)) ctx.drawImage(PROP_IMAGE, f * PROP_CELL_W, pr.row * PROP_CELL_H, PROP_CELL_W, PROP_CELL_H,
      Math.round(x - PROP_CELL_W / 2), Math.round(y - PROP_CELL_H), PROP_CELL_W, PROP_CELL_H);
    return;
  }
  if (e.type === 'ticket') { // tickets spin out of step with each other and bob gently
    drawEnemySprite('ticket', x, y + Math.round(Math.sin(t * 4 + e.arr * 3)), t + (e.arr * 1.7) % 1);
    return;
  }
  drawEnemySprite(e.type, x, y, t);
  if (e.type === 'bot' && e.label) text(e.label, x, y - SHEET.bot.h - 6, '#ffb000', 4, 'center');
}

export function drawGumBubble(bubble: GumBubble, t: number): void {
  if (t < bubble.bornAt || !ready(GUM_IMAGE)) return;
  const poppedAt = bubble.poppedAt, popped = poppedAt !== undefined;
  const animation = popped ? GUM.sprites.gum_pop : GUM.sprites.gum_float;
  const age = popped ? t - poppedAt : t - bubble.bornAt;
  const frame = Math.floor(age * animation.fps);
  if (popped && frame >= animation.frames) return;
  const position = popped
    ? { x: bubble.popX ?? bubble.x, y: bubble.popY ?? bubble.y }
    : gumBubblePosition(bubble, t);
  const [anchorX, anchorY] = GUM.centre;
  ctx.drawImage(GUM_IMAGE, (frame % animation.frames) * GUM.cell[0], animation.row * GUM.cell[1],
    GUM.cell[0], GUM.cell[1], Math.round(position.x - anchorX), Math.round(position.y - anchorY),
    GUM.cell[0], GUM.cell[1]);
}

/**
 * Kaos-trikken: the new light-blue tram transformed into a robot, facing left (sprite sheet + animation
 * table from tools/sprites/boss.py). Cells are bossMeta.w × bossMeta.h, feet on the bottom row,
 * the body centred on bossMeta.anchorX.
 */
const BOSS = loadImage(bossUrl);
const BOSS_PARTS = loadImage(bossPartsUrl);
const BOSS_BOOM = loadImage(bossBoomUrl), BOSS_BOOM_LIGHT = loadImage(bossBoomLightUrl);
const BOSS_POPS = loadImage(bossPopsUrl), BOSS_POPS_LIGHT = loadImage(bossPopsLightUrl);
export type BossAnim = keyof typeof bossMeta.anims;

// Upper-body offsets baked into each frame by tools/sprites/boss.py.
const BOSS_HEAD_OFFSETS: Record<BossAnim, readonly (readonly [number, number])[]> = {
  walk: [[0, -1], [0, 0], [0, 0], [0, -1], [0, 0], [0, 0]],
  idle: [[0, 0], [0, 0], [0, 1], [0, 1]],
  attack: [[1, 0], [2, 0], [3, 0], [1, 0]],
  hit: [[3, 0], [2, 1]],
  die: [[0, 0], [0, 0], [0, 0], [0, 0]],
};

export function drawBoss(x: number, hit: boolean, hp: number, max: number, anim: BossAnim = 'idle', at = 0): void {
  const y = GROUND, shake = hit ? Math.round((Math.random() - 0.5) * 3) : 0;
  const pose = hit ? 'hit' : anim;
  const { w, h, anchorX } = bossMeta, a = bossMeta.anims[pose];
  const frame = Math.min(a.count - 1, Math.max(0, Math.floor(at * a.count)));
  const f = a.start + frame, [headX, headY] = BOSS_HEAD_OFFSETS[pose][frame];
  if (ready(BOSS)) ctx.drawImage(BOSS, f * w, 0, w, h, Math.round(x) - anchorX + shake, y - h, w, h);
  if (pose === 'die') return;
  const center = Math.round(x) + shake - 9 + headX, barY = y - h - 7 + headY, barWidth = 64;
  R(center - barWidth / 2 - 1, barY, barWidth + 2, 7, '#64b8f2');
  R(center - barWidth / 2, barY + 1, barWidth, 5, '#300');
  R(center - barWidth / 2, barY + 1, barWidth * Math.max(0, Math.min(1, hp / max)), 5, '#ff3366');
}

export function drawBossDeath(death: BossDeath, at: number): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const { boom, pops, parts } = bossDeathMeta, originY = GROUND - bossMeta.h;
  const boomElapsed = at - death.boomAt;
  const boomFrame = Math.floor(boomElapsed * boom.fps);
  const bodyVisible = at < death.partsAt;
  const bossXAt = at < death.boomAt ? bossX(at) : bossX(death.boomAt);
  if (bodyVisible) {
    const dieAt = at < death.boomAt ? Math.floor((at - death.startedAt) * 8) % 4 : 3;
    drawBoss(bossXAt, false, 0, 1, 'die', dieAt / 4);
  }
  for (const pop of death.pops) {
    const frame = Math.floor((at - pop.at) * pops.fps);
    if (frame < 0 || frame >= pops.frames) continue;
    const x = Math.round(pop.x) - pops.centre[0], y = Math.round(pop.y) - pops.centre[1];
    if (ready(BOSS_POPS)) ctx.drawImage(BOSS_POPS, frame * pops.w, pop.row * pops.h, pops.w, pops.h, x, y, pops.w, pops.h);
    if (ready(BOSS_POPS_LIGHT)) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(BOSS_POPS_LIGHT, frame * pops.w, pop.row * pops.h, pops.w, pops.h, x, y, pops.w, pops.h);
      ctx.restore();
    }
  }
  if (boomFrame >= 0 && boomFrame < boom.frames) {
    const left = Math.round(bossX(death.boomAt) - bossMeta.anchorX + boom.at[0] - boom.centre[0]);
    const top = Math.round(originY + boom.at[1] - boom.centre[1]);
    if (ready(BOSS_BOOM)) ctx.drawImage(BOSS_BOOM, boomFrame * boom.w, 0, boom.w, boom.h, left, top, boom.w, boom.h);
    if (ready(BOSS_BOOM_LIGHT)) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(BOSS_BOOM_LIGHT, boomFrame * boom.w, 0, boom.w, boom.h, left, top, boom.w, boom.h);
      ctx.restore();
    }
  }
  if (ready(BOSS_PARTS)) {
    const ordered = death.parts.slice().sort((a, b) => a.z - b.z);
    for (const part of ordered) {
      const position = bossDeathPartPosition(part, at, death.mirrored);
      const left = Math.round(position.x - parts.cell / 2), top = Math.round(position.y - parts.cell / 2);
      ctx.drawImage(BOSS_PARTS, position.turn * parts.cell, part.row * parts.cell, parts.cell, parts.cell,
        left, top, parts.cell, parts.cell);
    }
  }
  ctx.restore();
}
