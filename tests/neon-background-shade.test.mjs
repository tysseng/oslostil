import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const state = [];
const context = {
  canvas: { width: 1600 },
  globalCompositeOperation: 'source-over',
  setTransform() {},
  getTransform: () => ({ a: 4, e: 160 }),
  save() { state.push({ fillStyle: this.fillStyle, globalCompositeOperation: this.globalCompositeOperation }); },
  restore() { Object.assign(this, state.pop()); },
  beginPath() {}, arc() {}, rect() {}, clip() {},
  createLinearGradient(x0, y0, x1, y1) {
    const gradient = { x0, y0, x1, y1, stops: [], addColorStop(offset, color) { this.stops.push([offset, color]); } };
    calls.push({ kind: 'gradient', gradient });
    return gradient;
  },
  fillRect(x, y, w, h) {
    calls.push({ kind: 'rect', style: this.fillStyle, composite: this.globalCompositeOperation, x, y, w, h });
  },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { BACKGROUND_BUILDING_LIFT, GROUND } = await server.ssrLoadModule('/src/config.ts');
const { drawScene } = await server.ssrLoadModule('/src/render/scenes.ts');

test('neon shade covers the skyline twice and the near background once', () => {
  calls.length = 0;
  drawScene('neon', 60, 0, 0, undefined,
    () => calls.push({ kind: 'near' }), () => calls.push({ kind: 'far' }), () => calls.push({ kind: 'filler' }));
  const shades = calls.flatMap((call, index) => call.kind === 'rect' && call.composite === 'multiply' ? [{ call, index }] : []);
  assert.equal(shades.length, 2);
  assert.ok(calls.findIndex(c => c.kind === 'filler') < calls.findIndex(c => c.kind === 'far'));
  assert.ok(calls.findIndex(c => c.kind === 'far') < shades[0].index);
  assert.ok(shades[0].index < calls.findIndex(c => c.kind === 'near'));
  assert.ok(calls.findIndex(c => c.kind === 'near') < shades[1].index);
  for (const [i, { call: shade }] of shades.entries()) {
    const top = GROUND - 52;
    const bottom = GROUND - (i === 0 ? BACKGROUND_BUILDING_LIFT : 5);
    assert.deepEqual([shade.x, shade.y, shade.w, shade.h],
      [-40, top, 400, bottom - top]);
    assert.deepEqual([shade.style.x0, shade.style.y0, shade.style.x1, shade.style.y1], [0, top, 0, bottom]);
    assert.deepEqual(shade.style.stops,
      [[0, 'rgba(80, 80, 80, 0)'], [1, 'rgba(80, 80, 80, 0.95)']]);
  }
  assert.equal(context.globalCompositeOperation, 'source-over');
});

test('other scenes do not receive the neon shade', () => {
  for (const scene of ['station', 'glitch', 'map', 'map2', 'chaos', 'boss']) {
    calls.length = 0;
    drawScene(scene, 60, 0, 0);
    assert.equal(calls.some(c => c.kind === 'rect' && c.composite === 'multiply'), false, scene);
  }
});
