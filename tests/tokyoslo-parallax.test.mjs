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
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  // offscreen layers (the sky subway map) draw nothing the test looks at
  createElement: () => {
    const layer = { src: '' };
    layer.getContext = () => new Proxy({ canvas: layer }, { get: (t, k) => k in t ? t[k] : () => {} });
    return layer;
  },
};
globalThis.Image = class {
  complete = true;
  get naturalWidth() {
    return /(?:oslo-classic-v2-buildings|tokyoslo-v3-buildings)\.png/.test(this.src) ? 4096 : 0;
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

const SCENES = [['map2', COLOR_T], ['chaos', barT(62)], ['boss', barT(74)]];

test('Tokyoslo street scrolls slower than Kaos landmarks in each scene', () => {
  const image = 'tokyoslo-v3-buildings.png';
  const scroll = scrollAt(COLOR_T) + 20;
  for (const [scene, time] of SCENES) {
    const first = positions(scene, time, scroll, image);
    const second = positions(scene, time, scroll + 100, image);
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.equal(first[0] - second[0], 25);
    assert.equal(buildingX('munch', scroll, scroll) - buildingX('munch', scroll + 100, scroll), 100 * KAOS_PARALLAX);
    assert.ok(first[0] - second[0] < 100 * KAOS_PARALLAX);
    assert.equal(positions(scene, time, scroll, 'oslo-classic-v2-buildings.png').length, 0, scene);
  }
});

test('Karl Johan v2 and its Tokyoslo v3 are drawn at the same x at the colour change', () => {
  const scroll = scrollAt(COLOR_T);
  const classic = positions('map', COLOR_T - 0.001, scroll, 'oslo-classic-v2-buildings.png');
  const tokyo = positions('map', COLOR_T, scroll, 'tokyoslo-v3-buildings.png');
  assert.equal(classic.length, 1);
  assert.deepEqual(classic, tokyo);
  assert.equal(positions('map', COLOR_T, scroll, 'oslo-classic-v2-buildings.png').length, 0);
  assert.equal(positions('map', COLOR_T - 0.001, scroll, 'tokyoslo-v3-buildings.png').length, 0);
});
