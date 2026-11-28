import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  canvas: { width: 1600 },
  setTransform() {}, getTransform: () => ({ a: 4, e: 160 }),
  save() {}, restore() {}, beginPath() {}, arc() {}, clip() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect(x, y, w, h) { calls.push({ kind: 'rect', color: this.fillStyle, x, y, w, h }); },
  drawImage(image, x, y) { calls.push({ kind: 'image', image, x, y }); },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { BACKGROUND_BUILDING_LIFT, GROUND } = await server.ssrLoadModule('/src/config.ts');
const { createEnemy, enemyHeight } = await server.ssrLoadModule('/src/state.ts');
const { DEALERSHIP, FILLER_SKYLINES, HIGHRISES, SKYLINES } = await server.ssrLoadModule('/src/schedule.ts');
const { drawEnemy } = await server.ssrLoadModule('/src/render/sprites.ts');
const { HIGHRISE_IMAGES } = await server.ssrLoadModule('/src/render/neon-highrise.ts');
const { SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/barcode.ts');
const { FILLER_SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/filler-skyline.ts');
const { DEALERSHIP_IMAGES, drawDealershipBeams } = await server.ssrLoadModule('/src/render/neon-dealership.ts');
const { drawScene } = await server.ssrLoadModule('/src/render/scenes.ts');

test('HQ buildings and dealership are raised 7 pixels and other background buildings 15 pixels', () => {
  assert.equal(BACKGROUND_BUILDING_LIFT, 15);
  const buildings = [
    ...Object.entries(HIGHRISES).map(([kind, asset]) => [kind, asset, HIGHRISE_IMAGES[kind].building]),
    ...Object.entries(SKYLINES).map(([kind, asset]) => [kind, asset, SKYLINE_IMAGES[kind].silhouette]),
    ...Object.entries(FILLER_SKYLINES).map(([kind, asset]) => [kind, asset, FILLER_SKYLINE_IMAGES[kind]]),
    ['neon_dealership', DEALERSHIP, DEALERSHIP_IMAGES.building],
  ];
  for (const [kind, asset, image] of buildings) {
    image.complete = true;
    image.naturalWidth = asset.w;
    const enemy = createEnemy({ type: kind, arr: 60, y: 8 });
    const lift = Object.hasOwn(HIGHRISES, kind) || kind === 'neon_dealership' ? 7 : 15;
    assert.equal(enemyHeight(enemy, 60), 8 + lift);
    calls.length = 0;
    drawEnemy(enemy, 200, 60);
    assert.ok(calls.some(c => c.kind === 'image' && c.image === image && c.y === GROUND - 8 - lift - asset.h), kind);
    image.complete = false;
  }
  DEALERSHIP_IMAGES.beams.complete = true;
  DEALERSHIP_IMAGES.beams.naturalWidth = 1;
  calls.length = 0;
  drawDealershipBeams(200, GROUND - enemyHeight(createEnemy({ type: 'neon_dealership', arr: 60 }), 60));
  assert.equal(calls[0].y, GROUND - 7 - DEALERSHIP.h + DEALERSHIP.beams.offset[1]);
  DEALERSHIP_IMAGES.beams.complete = false;
});

test('neon level has a black 15-pixel strip spanning the full transformed viewport', () => {
  calls.length = 0;
  drawScene('neon', 60, 0, 0, undefined,
    () => calls.push({ kind: 'near' }), () => calls.push({ kind: 'far' }), () => calls.push({ kind: 'filler' }));
  const strip = calls.findIndex(c => c.kind === 'rect' && c.color === '#000' && c.y === GROUND - 15);
  assert.deepEqual(calls[strip], { kind: 'rect', color: '#000', x: -40, y: GROUND - 15, w: 400, h: 15 });
  assert.ok(calls.findIndex(c => c.kind === 'filler') < calls.findIndex(c => c.kind === 'far'));
  assert.ok(calls.findIndex(c => c.kind === 'far') < strip);
  assert.ok(strip < calls.findIndex(c => c.kind === 'near'));
});
