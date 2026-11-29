import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  canvas: { width: 1280 },
  setTransform() {}, getTransform: () => ({ a: 4, e: 0 }),
  save() {}, restore() {}, beginPath() {}, arc() {}, clip() {},
  moveTo() {}, lineTo() {}, stroke() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect(x, y, w, h) { calls.push({ kind: 'rect', x, y, w, h }); },
  drawImage(image, x, y) {
    if (image.src.includes('postgiro-skyline-pupil.png')) assert.equal(this.imageSmoothingEnabled, false);
    calls.push({ kind: 'image', image, x, y });
  },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { BARCODE, SKYLINES, TYPES, itemLayer, isBackgroundBuilding } = await server.ssrLoadModule('/src/schedule.ts');
const { createEnemy, enemyX, enemyExitX, eventArrival, eventSpeed, spawnTime } = await server.ssrLoadModule('/src/state.ts');
const { parseLevel, loadDefaultLevel } = await server.ssrLoadModule('/src/level.ts');
const { sectionAt } = await server.ssrLoadModule('/src/timeline.ts');
const { GROUND, PX, W } = await server.ssrLoadModule('/src/config.ts');
const { drawBarcode, drawSkyline, BARCODE_IMAGES, SKYLINE_IMAGES, POSTGIRO_PUPIL } = await server.ssrLoadModule('/src/render/barcode.ts');
const { drawScene, neonBackgroundsVisible, SUN_IMAGES } = await server.ssrLoadModule('/src/render/scenes.ts');
const { COLOR_T } = await server.ssrLoadModule('/src/timeline.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const event = { type: 'barcode_skyline', arr: 60, y: 10 };

test('neon backgrounds are hidden in glitch and British Oslo, not Tokyoslo or Neon Oslo', () => {
  assert.equal(neonBackgroundsVisible('glitch', 50), false);
  assert.equal(neonBackgroundsVisible('map', COLOR_T - 0.001), false);
  assert.equal(neonBackgroundsVisible('map', COLOR_T), true);
  assert.equal(neonBackgroundsVisible('map2', COLOR_T), true);
  assert.equal(neonBackgroundsVisible('neon', 60), true);
});

test('skyline is placeable, harmless scenery at the farthest authored depth', () => {
  assert.deepEqual(parseLevel([event])[0].type, event.type);
  assert.equal(isBackgroundBuilding(event.type), true);
  assert.deepEqual([TYPES[event.type].w, TYPES[event.type].h], [406, 100]);
  assert.equal(TYPES[event.type].solid, true);
  assert.equal(TYPES[event.type].hp, 0);
  assert.ok(itemLayer(event.type) < itemLayer('neon_highrise_1'));
  assert.ok(itemLayer(event.type) < itemLayer('oslo_leafy'));
  assert.throws(() => parseLevel([{ ...event, y: -10 }]));
  assert.ok(loadDefaultLevel().every(e => e.type !== event.type));
});

test('15% parallax survives explicit editor speed and position round-trips', () => {
  const speed = sectionAt(event.arr).speed * 0.15;
  assert.equal(eventSpeed(event), speed);
  assert.equal(createEnemy(event).rel, speed);
  const placed = { ...event, rel: eventSpeed(event) };
  placed.arr = eventArrival(placed, 60, 200);
  assert.ok(Math.abs(enemyX(createEnemy(placed), 60) - 200) < 1e-8);
  assert.equal(createEnemy(parseLevel([placed])[0]).rel, speed);
});

test('wide skyline spawns at its left edge and remains until its right edge exits', () => {
  assert.ok(Math.abs(enemyX(createEnemy(event), spawnTime(event)) - BARCODE.w / 2 - 16 - W) < 1e-8);
  assert.equal(enemyX(createEnemy(event), event.arr), PX);
  assert.equal(enemyExitX(event), -BARCODE.w / 2 - 16);
  assert.ok(-150 > enemyExitX(event));
});

test('game keeps a partially visible skyline without collisions and removes it offscreen', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const placed = { ...event, rel: eventSpeed(event) };
  placed.arr = eventArrival(placed, 60, -150);
  const skyline = createEnemy(placed);
  game.s.enemies = [skyline];
  const hp = game.s.hp;
  game.update(60, 0);
  assert.ok(game.s.enemies.includes(skyline));
  assert.equal(game.s.hp, hp);
  assert.equal(game.s.p.propRide, undefined);
  skyline.arr = eventArrival(placed, 60, -220);
  game.update(60, 0);
  assert.ok(!game.s.enemies.includes(skyline));
});

test('renders silhouette then aligned windows at native pixel size', () => {
  for (const image of Object.values(BARCODE_IMAGES)) { image.complete = true; image.naturalWidth = BARCODE.w; }
  calls.length = 0;
  drawBarcode(200.4, GROUND - 10);
  assert.deepEqual(calls, [
    { kind: 'image', image: BARCODE_IMAGES.silhouette, x: -3, y: 40 },
    { kind: 'image', image: BARCODE_IMAGES.light, x: -19, y: 24 },
    { kind: 'image', image: BARCODE_IMAGES.windows, x: -3, y: 40 },
  ]);
  for (const image of Object.values(BARCODE_IMAGES)) { image.complete = false; image.naturalWidth = 0; }
});

test('all landmark skylines use their premade glow between silhouette and windows', () => {
  for (const [kind, asset] of Object.entries(SKYLINES)) {
    const placed = { type: kind, arr: 60, y: 0 };
    assert.equal(parseLevel([placed])[0].type, kind);
    assert.equal(createEnemy(placed).rel, sectionAt(60).speed * 0.15);
    assert.equal(itemLayer(kind), -3);
    const images = SKYLINE_IMAGES[kind];
    for (const image of Object.values(images)) { image.complete = true; image.naturalWidth = asset.w; }
    calls.length = 0;
    drawSkyline(kind, 200, 150);
    const x = Math.round(200 - asset.w / 2), y = 150 - asset.h;
    assert.deepEqual(calls, [
      { kind: 'image', image: images.silhouette, x, y },
      { kind: 'image', image: images.light, x: x - 16, y: y - 16 },
      { kind: 'image', image: images.windows, x, y },
    ]);
    assert.ok(images.light.src.includes(`${asset.file.replace('.png', '')}-windows-light.png`));
    for (const image of Object.values(images)) { image.complete = false; image.naturalWidth = 0; }
  }
});

test('HQ buildings move at 35% speed including saved former 60% placements', () => {
  const speed = sectionAt(60).speed;
  for (const type of ['neon_highrise_1', 'neon_highrise_2', 'neon_highrise_3']) {
    assert.equal(createEnemy({ type, arr: 60 }).rel, speed * 0.35);
    assert.equal(createEnemy({ type, arr: 60, rel: speed * 0.6 }).rel, speed * 0.35);
    assert.equal(createEnemy({ type, arr: 60, rel: speed * 0.35 }).rel, speed * 0.35);
  }
});

test('Postgiro pupils track the player from parallax-adjusted eye positions without smoothing', () => {
  POSTGIRO_PUPIL.complete = true;
  POSTGIRO_PUPIL.naturalWidth = 4;
  const asset = SKYLINES.postgiro_skyline;
  const x = 200, base = 150;
  const left = Math.round(x - asset.w / 2), top = base - asset.h;
  context.imageSmoothingEnabled = true;
  calls.length = 0;
  drawSkyline('postgiro_skyline', x, base);
  assert.deepEqual(calls.map(c => [c.x - left, c.y - top]), [[33, 4], [46, 4]]);
  assert.equal(context.imageSmoothingEnabled, true);
  for (const target of [
    { x: left + 100, y: top + 6 },
    { x: left - 100, y: top + 6 },
    { x: left + 35, y: top + 100 },
    { x: left + 35, y: top + 6 },
  ]) {
    calls.length = 0;
    drawSkyline('postgiro_skyline', x, base, target);
    for (let i = 0; i < asset.eyes.centres.length; i++) {
      const [cx, cy] = asset.eyes.centres[i];
      const dx = target.x - left - cx, dy = target.y - top - cy;
      const length = Math.hypot(dx, dy);
      const scale = length ? Math.min(1, asset.eyes.travel / length) : 0;
      assert.equal(calls[i].x, left + cx - 2 + Math.round(dx * scale));
      assert.equal(calls[i].y, top + cy - 2 + Math.round(dy * scale));
    }
  }
  POSTGIRO_PUPIL.complete = false;
});

test('far skyline draws after the sun and before ground and near assets, with generated skyline hidden', () => {
  calls.length = 0;
  for (const img of Object.values(SUN_IMAGES.neon)) { img.complete = true; img.naturalWidth = 1; }
  drawScene('neon', 60, 0, 0, undefined,
    () => calls.push({ kind: 'near' }), () => calls.push({ kind: 'far' }));
  for (const img of Object.values(SUN_IMAGES.neon)) { img.complete = false; img.naturalWidth = 0; }
  const far = calls.findIndex(c => c.kind === 'far');
  const glow = calls.findIndex(c => c.kind === 'image' && c.image.src.includes('sun-light.png'));
  const sun = calls.findIndex(c => c.kind === 'image' && c.image.src.includes('sun.png') && !c.image.src.includes('light'));
  assert.ok(glow !== -1 && glow < sun);
  assert.deepEqual([calls[sun].x, calls[sun].y], [W / 2 - 30, 62 - 30]);
  const skyline = calls.findIndex(c => c.kind === 'rect' && c.w === 26);
  const ground = calls.findIndex(c => c.kind === 'rect' && c.y === GROUND && c.h === 30);
  assert.equal(skyline, -1);
  assert.ok(sun < far && far < ground);
  assert.equal(calls.at(-1).kind, 'near');
});
