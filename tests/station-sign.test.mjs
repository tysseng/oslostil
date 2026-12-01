import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const gradient = { addColorStop() {} };
const context = new Proxy({
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  drawImage(image, ...args) { calls.push({ image, args, composite: this.globalCompositeOperation }); },
}, {
  get(target, key) { return key in target ? target[key] : () => {}; },
});
const canvas = { width: 1280, height: 720, getContext: () => context };
context.canvas = canvas;
globalThis.document = { getElementById: () => canvas };
globalThis.Image = class {
  complete = true;
  get naturalWidth() { return /\/props(?:-light)?\.png/.test(this.src) ? 1 : 0; }
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { drawScene } = await server.ssrLoadModule('/src/render/scenes.ts');
const { PROPS, TYPES, PROP_CELL_W, PROP_CELL_H } = await server.ssrLoadModule('/src/schedule.ts');
const { parseLevel, loadDefaultLevel } = await server.ssrLoadModule('/src/level.ts');
const { barT, W } = await server.ssrLoadModule('/src/config.ts');
const { STATION_ROOF_PARALLAX } = await server.ssrLoadModule('/src/timeline.ts');
const { default: metadata } = await server.ssrLoadModule('/assets/sprites/props.json');

test('one sign and its light remain centered and attached to each station roof section', () => {
  const start = 110 * barT(10) * STATION_ROOF_PARALLAX + W;
  const sign = metadata.sign_next_train;
  for (const roofX of [40, 10]) {
    calls.length = 0;
    drawScene('station', 20, (start - roofX) / STATION_ROOF_PARALLAX, 0);
    const signCalls = calls.filter(({ image, args }) =>
      /\/props(?:-light)?\.png/.test(image.src) && args[1] === sign.row * PROP_CELL_H);
    assert.equal(signCalls.length, 2);
    assert.match(signCalls[0].image.src, /\/props\.png/);
    assert.match(signCalls[1].image.src, /\/props-light\.png/);
    assert.equal(signCalls[1].composite, 'screen');
    for (const { args } of signCalls) {
      assert.deepEqual(args, [0, sign.row * PROP_CELL_H, PROP_CELL_W, PROP_CELL_H,
        roofX + 125 - PROP_CELL_W / 2, 86 + sign.h - PROP_CELL_H, PROP_CELL_W, PROP_CELL_H]);
    }
  }
  calls.length = 0;
  drawScene('glitch', 55, (start + 40) / STATION_ROOF_PARALLAX, 0);
  const signs = calls.filter(({ image, args }) =>
    /\/props\.png/.test(image.src) && args[1] === sign.row * PROP_CELL_H);
  assert.deepEqual(signs.map(({ args }) => args[4]), [-40 + 125 - PROP_CELL_W / 2, 280 + 125 - PROP_CELL_W / 2]);

  calls.length = 0;
  drawScene('station', 0, 0, 0);
  assert.equal(calls.filter(({ image }) => /\/props(?:-light)?\.png/.test(image.src)).length, 0);
});

test('sign is not placeable and legacy layouts retain their other items', () => {
  assert.equal(Object.hasOwn(PROPS, 'sign_next_train'), false);
  assert.equal(Object.hasOwn(TYPES, 'sign_next_train'), false);
  assert.equal(loadDefaultLevel().some(item => item.type === 'sign_next_train'), false);
  const item = { type: 'flexus', arr: 70, y: 32 };
  assert.deepEqual(parseLevel([{ type: 'sign_next_train', arr: 33.15, rel: 120, y: 10 }, item]).map(({ type, arr, y }) => ({ type, arr, y })), [item]);
  assert.throws(() => parseLevel([{ type: 'sign_next_train', arr: 'invalid' }]));
});
