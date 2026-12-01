import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

globalThis.document = { getElementById: () => ({ getContext: () => ({ setTransform() {} }) }) };
globalThis.Image = class { complete = true; naturalWidth = 100; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { BAR, BEAT, GROUND } = await server.ssrLoadModule('/src/config.ts');
const { NINJAS, ninjaColumn } = await server.ssrLoadModule('/src/ninjas.ts');
const { createEnemy } = await server.ssrLoadModule('/src/state.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');

test('ninja sprite sheet contains the fencing, feint and parry poses', () => {
  const png = readFileSync(new URL('../assets/sprites/ninjas.png', import.meta.url));
  assert.equal(png.readUInt32BE(16), NINJAS.cell[0] * 20);
  assert.equal(png.readUInt32BE(20), NINJAS.cell[1] * 3);
  assert.deepEqual(NINJAS.anims.fence, [14, 15, 16, 17]);
  assert.deepEqual(NINJAS.anims.feint, [18]);
  assert.deepEqual(NINJAS.anims.parry, [19]);
});

test('grounded ninjas fence within striking distance and use feint/parry sprites', () => {
  const seed = 1, u = -0.45, x = 150, playerX = 80;
  const duel = { x, playerX, playerGrounded: true, enemyGrounded: true };
  const t = Array.from({ length: 100 }, (_, i) => i / 50)
    .find(time => ((time + seed * 0.37) % (BAR * 2)) >= BEAT);
  assert.ok(t !== undefined);
  assert.ok(NINJAS.anims.fence.includes(ninjaColumn('ninja', u, t, seed, duel)));
  assert.equal(ninjaColumn('ninja', u, 0.1, seed, duel), NINJAS.anims.feint[0]);
  assert.equal(ninjaColumn('ninja', u, 0, seed, { ...duel, parryUntil: 0.2 }), NINJAS.anims.parry[0]);
  assert.ok(!NINJAS.anims.fence.includes(ninjaColumn('ninja', u, t, seed, { ...duel, x: 181 })));
});

test('ninja slows down while fencing distance is reached, then runs normally outside it', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 100.4;
  game.s.p.x = 80;
  game.s.p.y = GROUND;
  const ninja = createEnemy({ type: 'ninja', arr: 101, rel: 100 });
  ninja.fighter = { x: 170, at: 100.4 };
  game.s.enemies = [ninja];
  game.update(100.5, 0.1);
  assert.ok(Math.abs(ninja.fighter.x - (170 - 100 * 0.35 * 0.1)) < 1e-8);

  ninja.fighter.x = 191;
  ninja.fighter.at = 100.5;
  game.update(100.6, 0.1);
  assert.ok(Math.abs(ninja.fighter.x - (191 - 100 * 0.1)) < 1e-8);
});
