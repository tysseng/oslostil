import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = { setTransform() {}, drawImage(image, ...args) { calls.push({ image, args }); } };
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { NEON_STREET_PROPS, TYPES, isNeonStreetProp, itemLayer } = await server.ssrLoadModule('/src/schedule.ts');
const { NEON_STREET_PROP_IMAGES, drawNeonStreetProp } = await server.ssrLoadModule('/src/render/neon-street-props.ts');
const { drawEnemy } = await server.ssrLoadModule('/src/render/sprites.ts');
const { createEnemy, enemyX, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');

const names = {
  neon_lamp_post: 'neon-lamp-post',
  neon_bench: 'neon-bench',
  neon_tram_shelter: 'neon-tram-shelter',
  neon_bollards: 'neon-bollards',
  neon_trashcan: 'neon-trashcan',
};

test('all five props are placeable, harmless scenery with correctly sized image layers', () => {
  assert.deepEqual(Object.keys(NEON_STREET_PROPS), Object.keys(names));
  for (const [kind, { w, h, padding }] of Object.entries(NEON_STREET_PROPS)) {
    const event = { type: kind, arr: 60, y: 0 };
    assert.equal(isNeonStreetProp(kind), true);
    assert.equal(parseLevel([event])[0].type, kind);
    assert.deepEqual([TYPES[kind].w, TYPES[kind].h, TYPES[kind].solid, TYPES[kind].hp], [w, h, true, 0]);
    assert.equal(itemLayer(kind), 0);
    const moved = { ...event, arr: eventArrival(event, 60, 200) };
    assert.ok(Math.abs(enemyX(createEnemy(moved), 60) - 200) < 1e-8);
    for (const [suffix, pad] of [['', 0], ['-glow', padding], ...(kind === 'neon_tram_shelter' ? [['-sign-light', padding]] : [])]) {
      const png = readFileSync(new URL(`../assets/sprites/${names[kind]}${suffix}.png`, import.meta.url));
      assert.equal(png.readUInt32BE(16), w + 2 * pad);
      assert.equal(png.readUInt32BE(20), h + 2 * pad);
    }
  }
});

test('glow, sprite and shelter sign are drawn in order at their padded origins', () => {
  for (const [kind, { w, h, padding }] of Object.entries(NEON_STREET_PROPS)) {
    const { sprite, glow, sign } = NEON_STREET_PROP_IMAGES[kind];
    for (const image of [sprite, glow, ...(sign ? [sign] : [])]) {
      image.complete = true;
      image.naturalWidth = 1;
    }
    calls.length = 0;
    drawNeonStreetProp(kind, 200, 150);
    const left = 200 - w / 2, top = 150 - h;
    assert.deepEqual(calls, [
      { image: glow, args: [left - padding, top - padding] },
      { image: sprite, args: [left, top] },
      ...(sign ? [{ image: sign, args: [left - padding, top - padding] }] : []),
    ]);
    calls.length = 0;
    drawEnemy(createEnemy({ type: kind, arr: 60, y: 7 }), 200, 60);
    assert.deepEqual(calls.map(call => call.image), [glow, sprite, ...(sign ? [sign] : [])]);
    assert.equal(calls[1].args[1], GROUND - 7 - h);
  }
});

test('walkable tops support the player, including the bollards', () => {
  const game = new Game({ sfx() {} });
  for (const [kind, { top }] of Object.entries(NEON_STREET_PROPS)) {
    const enemy = createEnemy({ type: kind, arr: 60 });
    game.s.enemies = [enemy];
    game.s.p.x = PX;
    game.s.p.y = GROUND - top;
    game.s.p.vy = 0;
    game.s.p.propRide = undefined;
    game.props(60, 60, game.s.p.y);
    assert.equal(game.s.p.propRide, enemy, kind);
  }
});

test('props do not damage the player on contact', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  for (const kind of Object.keys(NEON_STREET_PROPS)) {
    game.s.enemies = [createEnemy({ type: kind, arr: 60 })];
    const hp = game.s.hp;
    game.update(60, 0);
    assert.equal(game.s.hp, hp, kind);
  }
});
