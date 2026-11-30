import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, enemyBodyHeight, enemyHeight, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { TYPES } = await server.ssrLoadModule('/src/schedule.ts');

test('stomping a suitcase crushes it and bounces the player without damage', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const event = { type: 'suitcase', arr: 60 };
  const enemy = createEnemy({ ...event, arr: eventArrival(event, 60, PX) });
  game.s.enemies = [enemy];
  game.s.p.y = GROUND - TYPES.suitcase.h - 2;
  game.s.p.vy = 30;
  const hp = game.s.hp;

  game.update(60.05, 0.05);

  assert.equal(enemy.dead, true);
  assert.equal(game.s.hp, hp);
  assert.equal(game.s.knocked.length, 1);
  assert.equal(game.s.knocked[0].squash, 0.6);
  assert.equal(game.s.p.vy, -300);
  assert.ok(game.s.score > 0);
});

test('unarmed stomps damage the player without killing or scoring the enemy', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const enemy = createEnemy({ type: 'suitcase_fly', arr: eventArrival({ type: 'suitcase_fly', arr: 60 }, 60, PX + 8), y: 20 });
  enemy.flight = { x: PX + 8, y: GROUND - 20, vx: -100, vy: 0, at: 60, floor: GROUND };
  game.s.enemies = [enemy];
  game.s.p.y = GROUND - 35;
  game.s.p.vy = 160;
  const hp = game.s.hp;

  game.update(60.05, 0.05);

  assert.ok(game.s.hp < hp);
  assert.notEqual(enemy.dead, true);
  assert.equal(game.s.score, 0);
});

test('stomping a bird kills it and bounces the player without damage', () => {
  for (const type of ['pigeon', 'gull']) {
    const game = new Game({ sfx() {} });
    game.mode = 'play';
    game.s.ev = [];
    game.s.lastT = 60;
    const event = { type, arr: 60, y: 80 };
    const enemy = createEnemy({ ...event, arr: eventArrival(event, 60, PX) });
    game.s.enemies = [enemy];
    game.s.p.y = GROUND - enemyHeight(enemy, 60) - enemyBodyHeight(enemy, 60) - 1;
    game.s.p.vy = 100;
    const hp = game.s.hp;

    game.update(60.05, 0.05);

    assert.equal(enemy.dead, true, type);
    assert.equal(game.s.hp, hp, type);
    assert.equal(game.s.knocked.length, 1, type);
    assert.equal(game.s.knocked[0].splash, true, type);
    assert.equal(game.s.p.vy, -300, type);
    assert.equal(game.s.p.jumps, 1, type);
    assert.ok(game.s.score > 0, type);
  }
});

test('attacks still score when they defeat an enemy', () => {
  const game = new Game({ sfx() {} });
  game.s.lastT = 60;
  game.s.p.x = PX;
  game.s.p.y = GROUND;
  const enemy = createEnemy({ type: 'thug', arr: eventArrival({ type: 'thug', arr: 60 }, 60, PX + 10) });
  game.s.enemies = [enemy];

  game.attack();

  assert.equal(enemy.dead, true);
  assert.ok(game.s.score > 0);
});
