import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  globalCompositeOperation: 'source-over',
  imageSmoothingEnabled: false,
  setTransform() {},
  save() { this.savedState = [this.globalCompositeOperation, this.imageSmoothingEnabled]; },
  restore() { [this.globalCompositeOperation, this.imageSmoothingEnabled] = this.savedState; },
  drawImage(image, ...args) {
    calls.push({ image, args, blend: this.globalCompositeOperation, smoothing: this.imageSmoothingEnabled });
  },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { NEON_STREET_PROPS, TYPES, itemLayer } = await server.ssrLoadModule('/src/schedule.ts');
const { NEON_STREET_PROP_IMAGES, drawNeonStreetProp } = await server.ssrLoadModule('/src/render/neon-street-props.ts');
const { drawEnemy } = await server.ssrLoadModule('/src/render/sprites.ts');
const { createEnemy, enemyX, eventArrival, eventSpeed } = await server.ssrLoadModule('/src/state.ts');
const { loadDefaultLevel, parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { GROUND, PX, barT } = await server.ssrLoadModule('/src/config.ts');
const { COLOR_T } = await server.ssrLoadModule('/src/timeline.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');

const kind = 'neon_trafikanten';
const { sprite, glow, front } = NEON_STREET_PROP_IMAGES[kind];
for (const image of [sprite, glow, front]) {
  image.complete = true;
  image.naturalWidth = 1;
}

test('tower is editor-placeable scenery with correctly sized untouched asset layers', () => {
  const asset = NEON_STREET_PROPS[kind];
  assert.deepEqual([asset.w, asset.h, asset.top, asset.pad], [48, 124, 0, 16]);
  assert.deepEqual([TYPES[kind].w, TYPES[kind].h, TYPES[kind].hp, TYPES[kind].solid], [48, 124, 0, true]);
  assert.ok(itemLayer(kind) < itemLayer('neon_bench'));
  assert.equal(eventSpeed({ type: kind, arr: 70 }), eventSpeed({ type: 'neon_bench', arr: 70 }) * 0.8);
  const event = { type: kind, arr: 70, y: 0 };
  event.arr = eventArrival(event, 70, 200);
  assert.equal(parseLevel(JSON.parse(JSON.stringify([event])))[0].type, kind);
  assert.ok(Math.abs(enemyX(createEnemy(event), 70) - 200) < 1e-8);
  assert.ok(!loadDefaultLevel().some(event => event.type === kind));
  for (const [suffix, w, h] of [['', 48, 124], ['-light', 80, 156], ['-front', 80, 156]]) {
    const png = readFileSync(new URL(`../assets/sprites/neon-trafikanten${suffix}.png`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w, h]);
  }
});

test('tower draws snapped unscaled layers in order with screen compositing restored', () => {
  calls.length = 0;
  context.globalCompositeOperation = 'multiply';
  context.imageSmoothingEnabled = true;
  drawNeonStreetProp(kind, 200.4, GROUND);
  assert.deepEqual(calls, [
    { image: glow, args: [160, 10], blend: 'source-over', smoothing: false },
    { image: sprite, args: [176, 26], blend: 'source-over', smoothing: false },
    { image: front, args: [160, 10], blend: 'screen', smoothing: false },
  ]);
  assert.equal(context.globalCompositeOperation, 'multiply');
  assert.equal(context.imageSmoothingEnabled, true);
  context.globalCompositeOperation = 'source-over';
  context.imageSmoothingEnabled = false;
});

test('tower visibility follows neon backgrounds in glitch and British Oslo', () => {
  const enemy = createEnemy({ type: kind, arr: 70 });
  for (const [t, visible] of [[barT(26), false], [barT(34), true], [barT(42), false], [COLOR_T, true]]) {
    calls.length = 0;
    drawEnemy(enemy, 200, t);
    assert.equal(calls.length, visible ? 3 : 0, `time ${t}`);
  }
});

test('tower is harmless and has no walkable surface', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 70;
  const enemy = createEnemy({ type: kind, arr: 70 });
  game.s.enemies = [enemy];
  game.s.p.x = PX;
  game.s.p.y = GROUND;
  game.s.p.vy = 0;
  game.props(70, 70, GROUND);
  assert.equal(game.s.p.propRide, undefined);
  const hp = game.s.hp, score = game.s.score;
  game.update(70, 0);
  assert.equal(game.s.hp, hp);
  assert.equal(game.s.score, score);
});
