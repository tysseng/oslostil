import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const images = [];
function makeContext(canvas, name) {
  const stack = [];
  return new Proxy({
    canvas, globalAlpha: 1, globalCompositeOperation: 'source-over',
    getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
    save() { stack.push({ globalAlpha: this.globalAlpha, globalCompositeOperation: this.globalCompositeOperation }); },
    restore() { Object.assign(this, stack.pop()); },
    drawImage(image, ...args) {
      calls.push({ name, image, args, composite: this.globalCompositeOperation, alpha: this.globalAlpha });
    },
  }, { get(target, key) { return key in target ? target[key] : () => {}; } });
}
const canvas = { width: 1280, height: 720 };
const context = makeContext(canvas, 'main');
let layer = 0;
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  createElement: () => {
    const canvas = { width: 0, height: 0 };
    const context = makeContext(canvas, `layer-${layer++}`);
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.Image = class {
  complete = false;
  naturalWidth = 0;
  constructor() { images.push(this); }
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { drawEnemy, drawLampLights } = await server.ssrLoadModule('/src/render/sprites.ts');
const { drawValkyrienDarkness } = await server.ssrLoadModule('/src/render/valkyrien.ts');
const { createEnemy, enemyX, enemyHeight } = await server.ssrLoadModule('/src/state.ts');
const { GROUND } = await server.ssrLoadModule('/src/config.ts');
for (const image of images) if (/\/(?:flexus-light|powerups)\.png$/.test(image.src)) {
  image.complete = true;
  image.naturalWidth = 1;
}

test('Flexus glow follows the spinning sprite and skips collected pickups', () => {
  const t = 90.25, coin = createEnemy({ type: 'flexus', arr: t, y: -70 });
  const x = enemyX(coin, t), base = GROUND - enemyHeight(coin, t);
  calls.length = 0;
  drawEnemy(coin, x, t);
  drawLampLights([coin, { ...coin, dead: true }], t);
  const sprite = calls.find(c => c.image.src?.endsWith('/powerups.png'));
  const lights = calls.filter(c => c.image.src?.endsWith('/flexus-light.png'));
  assert.equal(lights.length, 1);
  assert.equal(lights[0].composite, 'screen');
  assert.deepEqual(lights[0].args, [3 * 64, 0, 64, 64,
    Math.round(x - 16) - 16, Math.round(base) - 48, 64, 64]);
  assert.equal(sprite.args[0], 3 * 32);
  assert.equal(sprite.args[4] - 16, lights[0].args[4]);
  assert.equal(sprite.args[5] - 16, lights[0].args[5]);
});

test('Flexus light cuts through Valkyrien darkness and is screen blended above it', () => {
  const t = 90.25, coin = createEnemy({ type: 'flexus', arr: t, y: -70 });
  calls.length = 0;
  drawValkyrienDarkness(t, () => {}, [coin, { ...coin, dead: true }]);
  const lights = calls.filter(c => c.image.src?.endsWith('/flexus-light.png'));
  assert.equal(lights.length, 2);
  assert.notEqual(lights[0].name, 'main');
  assert.equal(lights[0].composite, 'destination-out');
  assert.equal(lights[1].name, 'main');
  assert.equal(lights[1].composite, 'screen');
  assert.equal(lights[1].alpha, 0.5);
  assert.deepEqual(lights[0].args, lights[1].args);
});
