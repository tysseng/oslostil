import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, enemyHeight, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { BAR, FINAL_HIT, GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { BOSS_AT, bossX } = await server.ssrLoadModule('/src/timeline.ts');
const { BOSS_STATS } = await server.ssrLoadModule('/src/asset-stats.ts');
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
  assert.equal(game.s.score, 30 * game.s.boss.max / 2 + 1000);
  const killPop = game.s.pops.find(pop => pop.txt === '+1000' && pop.bossKill);
  assert.equal(killPop.bossKill.startsAt, game.s.bossDeath.boomAt);
  hit();
  assert.equal(game.s.score, 30 * game.s.boss.max / 2 + 1000);
  game.update(FINAL_HIT, 0);
  assert.equal(game.s.score, 30 * game.s.boss.max / 2 + 1000 + 2000);
});

test('a boss killed at the finale schedules its reward for the explosion', () => {
  const game = new Game(audio, false);
  game.mode = 'play'; game.s.ev = []; game.s.lastT = FINAL_HIT; game.s.boss.hp = 2;
  game.s.stars = [projectile(bossX(FINAL_HIT), GROUND - 50)];
  game.update(FINAL_HIT, 0);
  const kill = game.s.pops.find(pop => pop.bossKill);
  const finale = game.s.pops.find(pop => pop.txt === '+2000');
  assert.equal(kill.txt, '+1000');
  assert.equal(kill.bossKill.startsAt, game.s.bossDeath.boomAt);
  assert.ok(kill.bossKill.startsAt > FINAL_HIT);
  assert.ok(finale);
});

test('the delayed reward survives until the explosion and expires after its full display time', () => {
  const game = new Game(audio, false);
  const t = BOSS_AT + BAR;
  game.mode = 'play'; game.s.ev = []; game.s.lastT = t; game.s.boss.hp = 2;
  game.s.stars = [projectile(bossX(t), GROUND - 50)];
  game.update(t, 0);
  const popup = game.s.pops.find(pop => pop.bossKill);
  game.update(popup.bossKill.startsAt - 0.01, 1.49);
  assert.ok(game.s.pops.includes(popup));
  assert.equal(popup.y, GROUND - 90);
  game.update(popup.bossKill.startsAt + popup.life - 0.01, 1.79);
  assert.ok(game.s.pops.includes(popup));
  game.update(popup.bossKill.startsAt + popup.life, 0.01);
  assert.ok(!game.s.pops.includes(popup));
});

test('boss kill reward uses live configuration and is not awarded if it survives', () => {
  const previous = BOSS_STATS.points;
  try {
    BOSS_STATS.points = 2345;
    const t = BOSS_AT + BAR;
    const game = new Game(audio, false);
    game.mode = 'play'; game.s.ev = []; game.s.lastT = t; game.s.boss.hp = 2; game.s.combo = 20;
    game.s.stars = [projectile(bossX(t), GROUND - 50), projectile(bossX(t), GROUND - 50)];
    game.update(t, 0);
    assert.equal(game.s.score, 30 + 2345);
    assert.ok(game.s.pops.some(pop => pop.txt === '+2345'));
    game.update(t, 0);
    assert.equal(game.s.score, 30 + 2345);
    const survivor = new Game(audio, false);
    survivor.mode = 'play'; survivor.s.ev = []; survivor.s.lastT = FINAL_HIT;
    survivor.update(FINAL_HIT, 0);
    assert.equal(survivor.s.score, 2000);
  } finally {
    BOSS_STATS.points = previous;
  }
});
