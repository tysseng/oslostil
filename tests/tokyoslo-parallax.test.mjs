import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  canvas: { width: 1280 },
  setTransform() {}, getTransform: () => ({ a: 4, e: 0 }),
  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect() {},
  drawImage(image, x, y) { calls.push({ image, x, y }); },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class {
  complete = true;
  get naturalWidth() {
    return /(?:oslo-classic-buildings|oslo-classic-v2-buildings|tokyoslo-v2-buildings|tokyoslo-v3-buildings|tokyoslo-far)\.png/.test(this.src) ? 4096 : 0;
  }
  naturalHeight = 150;
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { drawScene, street } = await server.ssrLoadModule('/src/render/scenes.ts');
const { KAOS_PARALLAX, buildingX } = await server.ssrLoadModule('/src/kaos.ts');
const { COLOR_T, scrollAt } = await server.ssrLoadModule('/src/timeline.ts');
const { barT } = await server.ssrLoadModule('/src/config.ts');

function positions(scene, time, scroll, imageName) {
  calls.length = 0;
  drawScene(scene, time, scroll, 0);
  return calls.filter(call => call.image.src.includes(imageName)).map(call => call.x);
}

const SCENES = [['map2', COLOR_T], ['chaos', barT(62)], ['boss', barT(74)]];

for (const [version, image] of [[1, 'tokyoslo-v2-buildings.png'], [2, 'tokyoslo-v3-buildings.png']]) test(`Tokyoslo street (${image}) scrolls slower than Kaos landmarks in each scene`, () => {
  street.version = version;
  const scroll = scrollAt(COLOR_T) + 20;
  for (const [scene, time] of SCENES) {
    const first = positions(scene, time, scroll, image);
    const second = positions(scene, time, scroll + 100, image);
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.equal(first[0] - second[0], 25);
    assert.equal(buildingX('munch', scroll, scroll) - buildingX('munch', scroll + 100, scroll), 100 * KAOS_PARALLAX);
    assert.ok(first[0] - second[0] < 100 * KAOS_PARALLAX);
    const farFirst = positions(scene, time, scroll, 'tokyoslo-far.png');
    const farSecond = positions(scene, time, scroll + 100, 'tokyoslo-far.png');
    assert.equal(farFirst[0] - farSecond[0], 15);
  }
  street.version = 2;
});

test('British Oslo and Tokyoslo streets stay aligned at the colour change', () => {
  street.version = 1;                                   // the old street and its Tokyoslo version share one layout
  const scroll = scrollAt(COLOR_T);
  const classic = positions('map', COLOR_T - 0.001, scroll, 'oslo-classic-buildings.png');
  const tokyo = positions('map', COLOR_T, scroll, 'tokyoslo-v2-buildings.png');
  assert.equal(classic.length, 1);
  assert.deepEqual(classic, tokyo);
  street.version = 2;
});

test('Karl Johan v2 and its Tokyoslo v3 are drawn at the same x at the colour change', () => {
  street.version = 2;
  const scroll = scrollAt(COLOR_T);
  const classic = positions('map', COLOR_T - 0.001, scroll, 'oslo-classic-v2-buildings.png');
  const tokyo = positions('map', COLOR_T, scroll, 'tokyoslo-v3-buildings.png');
  assert.equal(classic.length, 1);
  assert.deepEqual(classic, tokyo);
  assert.equal(positions('map', COLOR_T, scroll, 'oslo-classic-v2-buildings.png').length, 0);
  assert.equal(positions('map', COLOR_T, scroll, 'tokyoslo-v2-buildings.png').length, 0);
});

test('Dev key 6 swaps the level 4 street: v2 shown and v1 hidden, or the other way round', () => {
  const scroll = scrollAt(COLOR_T) - 50;
  street.version = 2;
  assert.equal(positions('map', COLOR_T - 1, scroll, 'oslo-classic-v2-buildings.png').length, 1);
  assert.equal(positions('map', COLOR_T - 1, scroll, 'oslo-classic-buildings.png').length, 0);
  street.version = 1;
  assert.equal(positions('map', COLOR_T - 1, scroll, 'oslo-classic-buildings.png').length, 1);
  assert.equal(positions('map', COLOR_T - 1, scroll, 'oslo-classic-v2-buildings.png').length, 0);
  street.version = 2;
});

test('Dev key 6 swaps the Tokyoslo street too, in map2, chaos and boss', () => {
  const scroll = scrollAt(COLOR_T) + 20;
  for (const [scene, time] of SCENES) {
    street.version = 2;
    assert.equal(positions(scene, time, scroll, 'tokyoslo-v3-buildings.png').length, 1, scene);
    assert.equal(positions(scene, time, scroll, 'tokyoslo-v2-buildings.png').length, 0, scene);
    assert.equal(positions(scene, time, scroll, 'tokyoslo-far.png').length, 1, scene);
    street.version = 1;
    assert.equal(positions(scene, time, scroll, 'tokyoslo-v2-buildings.png').length, 1, scene);
    assert.equal(positions(scene, time, scroll, 'tokyoslo-v3-buildings.png').length, 0, scene);
  }
  street.version = 2;
});
