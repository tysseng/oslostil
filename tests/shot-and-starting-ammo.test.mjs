import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, enemyHeight, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { BAR, GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { BOSS_AT, bossX } = await server.ssrLoadModule('/src/timeline.ts');
const { VALKYRIEN_CAMERA, VALKYRIEN_CEILING } = await server.ssrLoadModule('/src/valkyrien.ts');
const { TYPES } = await server.ssrLoadModule('/src/schedule.ts');

const audio = { sfx() {}, play() {}, pause() {} };
const projectile = (x, y) => ({ x, y, vx: 300, vy: 0, a: 0, ninja: false });

test('starts and seeks reset ammo according to game mode, not the collected ticket counter', () => {
  for (const [debug, expected] of [[false, 0], [true, 100]]) {
    const game = new Game(audio, debug);
    assert.equal(game.s.ammo, expected);
    assert.equal(game.s.firecrackers, expected);
    game.s.ammo = 17;
    game.s.firecrackers = 17;
    game.start();
    assert.equal(game.s.ammo, expected);
    assert.equal(game.s.firecrackers, expected);
    assert.equal(game.s.tickets, 0);
    game.s.ammo = 7;
    game.s.firecrackers = 7;
    game.seek(60);
    assert.equal(game.s.ammo, expected);
    assert.equal(game.s.firecrackers, expected);
    assert.equal(game.s.tickets, 0);
    game.s.firecrackers = 7;
    game.edit(80);
    assert.equal(game.s.ammo, expected);
    assert.equal(game.s.firecrackers, expected);
  }
});

test('one shot defeats multi-health enemies and scores only once', () => {
  for (const type of ['thug', 'bot', 'ghost', 'vice_scooter']) {
    const game = new Game(audio, false);
    game.mode = 'play';
    game.s.ev = [];
    game.s.lastT = 60;
    const event = type === 'ghost'
      ? { type, arr: 60, y: GROUND - VALKYRIEN_CEILING - TYPES.ghost.h - 10 }
      : { type, arr: 60 };
    if (type === 'ghost') {
      game.s.valkyrien.phase = 'underground';
      game.s.valkyrien.camera = VALKYRIEN_CAMERA;
    }
    const enemy = createEnemy({ ...event, arr: eventArrival(event, 60, PX + 50) });
    const y = GROUND - enemyHeight(enemy, 60) - 5;
    assert.ok(enemy.hp > 1, type);
    game.s.enemies = [enemy];
    game.s.stars = [projectile(PX + 50, y), projectile(PX + 50, y)];
    game.update(60, 0);
    assert.equal(enemy.dead, true, type);
    assert.equal(game.s.kills, 1, type);
    assert.equal(game.s.stars.filter(star => star.gone).length, 1, type);
  }
});

test('boss takes thirty hits and cannot score after defeat', () => {
  const game = new Game(audio, false);
  const t = BOSS_AT + BAR;
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = t;
  const hit = () => {
    game.s.stars = [projectile(bossX(t), GROUND - 50)];
    game.update(t, 0);
  };
  hit();
  assert.equal(game.s.boss.hp, 58);
  assert.equal(game.s.score, 30);
  for (let i = 1; i < game.s.boss.max / 2; i++) hit();
  assert.equal(game.s.boss.hp, 0);
  assert.equal(game.s.score, 30 * game.s.boss.max / 2);
  hit();
  assert.equal(game.s.score, 30 * game.s.boss.max / 2);
});
