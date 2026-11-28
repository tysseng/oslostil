import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const gradient = { addColorStop() {} };
const context = new Proxy({
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  drawImage(image) { calls.push(image); },
}, {
  get(target, key) { return key in target ? target[key] : () => {}; },
});
let captured = false;
const canvas = {
  width: 1280, height: 720, offsetWidth: 320, offsetHeight: 180,
  clientWidth: 320, clientHeight: 180, clientLeft: 0, clientTop: 0,
  getContext: () => context,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 180 }),
  focus() {},
  setPointerCapture() { captured = true; },
  hasPointerCapture() { return captured; },
  releasePointerCapture() { captured = false; },
};
context.canvas = canvas;
globalThis.document = {
  getElementById: () => canvas,
  createElement: () => ({ getContext: () => context }),
};
globalThis.Image = class { complete = false; naturalWidth = 0; };
globalThis.localStorage = { setItem() {} };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { LevelEditor } = await server.ssrLoadModule('/src/ui/editor.ts');
const { createEnemy, enemyX, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { FILLER_SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/filler-skyline.ts');
const { SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/barcode.ts');

function pointer(x, y, pointerId = 1) {
  return { clientX: x, clientY: y, pointerId, button: 0, preventDefault() {} };
}

test('dragging across a higher-layer item keeps the original item visible and moving', () => {
  const t = 67;
  const filler = { type: 'filler_skyline_1', arr: t };
  filler.arr = eventArrival(filler, t, 80);
  const landmark = { type: 'plaza_skyline', arr: t };
  landmark.arr = eventArrival(landmark, t, 180);
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [filler, landmark], s: { lastT: t, bgx: 0, p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: null, showOutlines: true,
  });
  const fillerImage = FILLER_SKYLINE_IMAGES.filler_skyline_1;
  const landmarkImage = SKYLINE_IMAGES.plaza_skyline.silhouette;
  for (const image of [fillerImage, landmarkImage]) {
    image.complete = true;
    image.naturalWidth = 170;
  }

  editor.pointerDown(pointer(80, 110));
  assert.equal(editor.drag.event, filler);
  editor.pointerMove(pointer(180, 110));
  assert.equal(editor.drag.event, filler);
  assert.equal(editor.hovered, filler);
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 180) < 1e-8);
  calls.length = 0;
  editor.draw();
  assert.ok(calls.indexOf(landmarkImage) >= 0);
  assert.ok(calls.indexOf(fillerImage) > calls.indexOf(landmarkImage));

  editor.pointerMove(pointer(230, 115));
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 230) < 1e-8);
  assert.equal(filler.y, 0);
  editor.finishDrag(pointer(230, 115), false);
  assert.equal(editor.drag, null);
  assert.equal(captured, false);
  calls.length = 0;
  editor.draw();
  assert.ok(calls.indexOf(fillerImage) < calls.indexOf(landmarkImage));

  const before = { ...filler };
  editor.pointerDown(pointer(230, 115));
  editor.pointerMove(pointer(260, 120));
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 260) < 1e-8);
  editor.finishDrag(pointer(260, 120), true);
  assert.deepEqual(filler, before);
  assert.equal(editor.position({ type: 'filler_skyline_1', arr: t }, 100, 160), false);
});
