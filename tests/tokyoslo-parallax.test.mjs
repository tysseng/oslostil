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
    return /(?:oslo-classic-buildings|tokyoslo-v2-buildings|tokyoslo-far)\.png/.test(this.src) ? 4096 : 0;
  }
  naturalHeight = 150;
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { drawScene } = await server.ssrLoadModule('/src/render/scenes.ts');
const { KAOS_PARALLAX, buildingX } = await server.ssrLoadModule('/src/kaos.ts');
const { COLOR_T, scrollAt } = await server.ssrLoadModule('/src/timeline.ts');
const { barT } = await server.ssrLoadModule('/src/config.ts');

function positions(scene, time, scroll, imageName) {
  calls.length = 0;
  drawScene(scene, time, scroll, 0);
  return calls.filter(call => call.image.src.includes(imageName)).map(call => call.x);
}

test('Tokyoslo street scrolls slower than Kaos landmarks in each scene', () => {
  const scroll = scrollAt(COLOR_T) + 20;
  for (const [scene, time] of [['map2', COLOR_T], ['chaos', barT(62)], ['boss', barT(74)]]) {
    const first = positions(scene, time, scroll, 'tokyoslo-v2-buildings.png');
    const second = positions(scene, time, scroll + 100, 'tokyoslo-v2-buildings.png');
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.equal(first[0] - second[0], 25);
    assert.equal(buildingX('munch', scroll, scroll) - buildingX('munch', scroll + 100, scroll), 100 * KAOS_PARALLAX);
    assert.ok(first[0] - second[0] < 100 * KAOS_PARALLAX);
    const farFirst = positions(scene, time, scroll, 'tokyoslo-far.png');
    const farSecond = positions(scene, time, scroll + 100, 'tokyoslo-far.png');
    assert.equal(farFirst[0] - farSecond[0], 15);
  }
});

test('British Oslo and Tokyoslo streets stay aligned at the colour change', () => {
  const scroll = scrollAt(COLOR_T);
  const classic = positions('map', COLOR_T - 0.001, scroll, 'oslo-classic-buildings.png');
  const tokyo = positions('map', COLOR_T, scroll, 'tokyoslo-v2-buildings.png');
  assert.equal(classic.length, 1);
  assert.deepEqual(classic, tokyo);
});
