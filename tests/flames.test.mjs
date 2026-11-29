import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const images = [];
const blendStack = [];
const context = {
  setTransform() {},
  save() { blendStack.push(this.globalCompositeOperation); },
  restore() { this.globalCompositeOperation = blendStack.pop(); },
  drawImage(image, ...args) { calls.push({ image, args, blend: this.globalCompositeOperation }); },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class {
  complete = false;
  naturalWidth = 0;
  src = '';
  constructor() { images.push(this); }
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { FLAMES, TYPES, isFlame, itemLayer } = await server.ssrLoadModule('/src/schedule.ts');
const { drawEnemy } = await server.ssrLoadModule('/src/render/sprites.ts');
const { createEnemy, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const flameImage = images.find(image => image.src.endsWith('/assets/sprites/flames.png'));
const lightImage = images.find(image => image.src.endsWith('/assets/sprites/flames-light.png'));

test('all flame variants are placeable scenery with correct metadata and render depth', () => {
  assert.ok(flameImage);
  assert.ok(lightImage);
  assert.deepEqual(Object.keys(FLAMES), Object.keys(TYPES).filter(isFlame));
  for (const [kind, flame] of Object.entries(FLAMES)) {
    assert.equal(isFlame(kind), true);
    assert.equal(parseLevel([{ type: kind, arr: 60, y: 0 }])[0].type, kind);
    assert.deepEqual([TYPES[kind].w, TYPES[kind].h, TYPES[kind].solid, TYPES[kind].hp], [flame.w, flame.h, true, 0]);
    assert.equal(itemLayer(kind), 1);
  }
});

test('flames animate in place and use the matching padded screen-blend glow', () => {
  for (const image of images) {
    image.complete = true;
    image.naturalWidth = 1;
  }
  const flame = FLAMES.flame_lick, pad = 12, cellW = 48, cellH = 48, lightCell = cellW + pad * 2;
  calls.length = 0;
  drawEnemy(createEnemy({ type: 'flame_lick', arr: 60, y: 7 }), 200, 60.125);

  assert.deepEqual(calls, [
    { image: flameImage, args: [5 * cellW, flame.row * cellH, cellW, cellH, 176, GROUND - 7 - cellH, cellW, cellH], blend: undefined },
    { image: lightImage, args: [5 * lightCell, flame.row * lightCell, lightCell, lightCell, 164, GROUND - 7 - cellH - pad, lightCell, lightCell], blend: 'screen' },
  ]);

  calls.length = 0;
  drawEnemy(createEnemy({ type: 'flame_embers', arr: 60, y: 7 }), 200, 60.125);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].image, flameImage);
});

function flameGame(y, vy, jumps) {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const event = { type: 'flame_blaze', arr: 60 };
  const enemy = createEnemy({ ...event, arr: eventArrival(event, 60, PX) });
  game.s.enemies = [enemy];
  game.s.p.x = PX;
  game.s.p.y = y;
  game.s.p.vy = vy;
  game.s.p.jumps = jumps;
  return game;
}

test('flames hurt on landing or ground contact, but not during a jump-through', () => {
  const { h } = FLAMES.flame_blaze;
  const landing = flameGame(GROUND - h - 1, 100, 1);
  const landingHp = landing.s.hp;
  landing.update(60.02, 0.02);
  assert.equal(landing.s.hp, landingHp - 1);

  const walking = flameGame(GROUND, 0, 0);
  const walkingHp = walking.s.hp;
  walking.update(60.01, 0.01);
  assert.equal(walking.s.hp, walkingHp - 1);

  const jumping = flameGame(GROUND - h / 2, -200, 1);
  const jumpingHp = jumping.s.hp;
  jumping.update(60.01, 0.01);
  assert.equal(jumping.s.hp, jumpingHp);
});
