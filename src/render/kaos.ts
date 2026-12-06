import { GROUND } from '../config';
import { scrollAt } from '../timeline';
import { ACTORS, ACTOR_MONSTER, ANCHOR, BUILDINGS, KAOS_END, KAOS_START, SIDE, buildingX, cellRect, collapseAt, damageAt, defeatedMonsterPose, hitsThrough, monsterPose, type Building, type Monster, type MonsterStates } from '../kaos';
import buildingMeta from '../../assets/backgrounds/kaos-buildings.json';
import monsterMeta from '../../assets/sprites/kaos-monsters.json';
import fxMeta from '../../assets/sprites/kaos-fx.json';
import postgiroUrl from '../../assets/backgrounds/kaos-postgiro.png';
import radhusetUrl from '../../assets/backgrounds/kaos-radhuset.png';
import munchUrl from '../../assets/backgrounds/kaos-munch.png';
import rubbleUrl from '../../assets/backgrounds/kaos-postgiro-rubble.png';
import monstersUrl from '../../assets/sprites/kaos-monsters.png';
import monstersSilhouetteUrl from '../../assets/sprites/kaos-monsters-silhouette.png';
import dustUrl from '../../assets/sprites/kaos-dust.png';
import fxUrl from '../../assets/sprites/kaos-fx.png';
import { ctx, loadImage, onPreload, ready } from './draw';

const images: Record<Building, HTMLImageElement> = {
  postgiro: loadImage(postgiroUrl), radhuset: loadImage(radhusetUrl), munch: loadImage(munchUrl),
};
const rubble = loadImage(rubbleUrl), monsters = loadImage(monstersUrl), dust = loadImage(dustUrl), fx = loadImage(fxUrl);
const monstersSilhouette = loadImage(monstersSilhouetteUrl);
const anchors = Object.fromEntries(BUILDINGS.map(b => [b, scrollAt(ANCHOR[b])])) as Record<Building, number>;

interface Cache { canvas: HTMLCanvasElement; damage: Map<string, number> }
const cache = new Map<Building, Cache>();

function composed(building: Building, t: number, states: MonsterStates): HTMLCanvasElement | null {
  const image = images[building];
  if (!ready(image)) return null;
  const data = buildingMeta[building], next = damageAt(building, t, states);
  let entry = cache.get(building);
  const first = !entry;
  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = data.w; canvas.height = data.h;
    entry = { canvas, damage: new Map() };
    cache.set(building, entry);
  }
  const c = entry.canvas.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  for (let row = 0; row * data.cell < data.h; row++) {
    for (let col = 0; col * data.cell < data.w; col++) {
      const key = `${col},${row}`, stage = next.get(key) ?? 0;
      if (!first && stage === (entry.damage.get(key) ?? 0)) continue;
      const [x, y, w, h] = cellRect(building, col, row);
      c.clearRect(x, y, w, h);
      c.drawImage(image, stage * data.w + x, y, w, h, x, y, w, h);
    }
  }
  entry.damage = next;
  return entry.canvas;
}
// compose the undamaged buildings up front; later frames only redraw the cells whose damage changed
onPreload(() => { for (const building of BUILDINGS) composed(building, KAOS_START, {}); });

function sprite(monster: Monster, x: number, y: number, column: number, mirror: boolean, flash: boolean): void {
  const image = flash ? monstersSilhouette : monsters;
  if (!ready(image)) return;
  const [w, h] = monsterMeta.cell, row = monsterMeta.monsters[monster].row;
  x = Math.round(x); y = Math.round(y);
  ctx.save();
  if (mirror) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
  ctx.drawImage(image, column * w, row * h, w, h, x, y, w, h);
  ctx.restore();
}

export function drawKaos(t: number, scroll: number, states: MonsterStates = {}): void {
  if (t < KAOS_START || t >= KAOS_END) return;
  const xs = Object.fromEntries(BUILDINGS.map(b => [b, buildingX(b, scroll, anchors[b])])) as Record<Building, number>;
  const collapse = collapseAt(t, states);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-10000, 0, 20000, GROUND);
  ctx.clip();
  for (const building of BUILDINGS) {
    const data = buildingMeta[building], image = composed(building, t, states);
    if (!image) continue;
    const x = xs[building] + (building === 'postgiro' ? collapse.shake : 0);
    const y = GROUND - data.h + (building === 'postgiro' ? collapse.sink : 0);
    ctx.drawImage(image, x, y);
  }
  ctx.restore();
  if (collapse.rubble && ready(rubble)) ctx.drawImage(rubble, Math.round(xs.postgiro + buildingMeta.postgiro.w / 2 - 39), GROUND - 18);
  for (const actor of ACTORS) {
    const defeatedAt = states[actor]?.defeatedAt;
    if (defeatedAt !== undefined && t - defeatedAt >= 0.75) continue;
    const pose = defeatedAt !== undefined && defeatedAt <= t
      ? defeatedMonsterPose(actor, defeatedAt, t, scroll)
      : monsterPose(actor, t, scroll);
    const hitAt = states[actor]?.hitAt;
    sprite(ACTOR_MONSTER[actor], pose.x, pose.y, pose.column, pose.mirror,
      hitAt !== undefined && t - hitAt >= 0 && t - hitAt < 0.12);
  }

  if (ready(fx)) for (const hit of hitsThrough(t, states)) {
    const age = t - hit.at;
    if (age < 0 || age > 0.8) continue;
    const x = xs[hit.building] + hit.x, y = GROUND - buildingMeta[hit.building].h + hit.y;
    const impact = fxMeta.fx.impact, frame = Math.floor(age * impact.fps);
    if (frame < impact.frames) ctx.drawImage(fx, frame * 16, impact.row * 16, 16, 16, Math.round(x - 8), Math.round(y - 8), 16, 16);
    for (let i = 0; i < 2; i++) {
      const kinds = fxMeta.debris[hit.building], kind = kinds[i] as keyof typeof fxMeta.fx, meta = fxMeta.fx[kind];
      const direction = SIDE[hit.actor] === 'left' ? -1 : 1;
      const dx = direction * (20 + i * 18) * age, dy = -(35 + i * 20) * age + 150 * age * age;
      if (y + dy >= GROUND) continue;
      ctx.drawImage(fx, (Math.floor(age * meta.fps) % meta.frames) * 16, meta.row * 16, 16, 16,
        Math.round(x + dx - 8), Math.round(y + dy - 8), 16, 16);
    }
  }
  ctx.restore();
}

export function drawKaosDust(t: number, scroll: number, states: MonsterStates = {}): void {
  if (t < KAOS_START || t >= KAOS_END || !ready(dust)) return;
  const frame = collapseAt(t, states).dust;
  if (frame === null) return;
  const d = fxMeta.dust;
  const x = buildingX('postgiro', scroll, anchors.postgiro);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(dust, frame * d.w, 0, d.w, d.h,
    Math.round(x + buildingMeta.postgiro.w / 2 - d.w / 2), GROUND - d.h + 8, d.w, d.h);
  ctx.restore();
}
