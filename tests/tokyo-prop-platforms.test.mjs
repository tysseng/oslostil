import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, enemyX } = await server.ssrLoadModule('/src/state.ts');
const { GROUND, PX } = await server.ssrLoadModule('/src/config.ts');
const { PROPS } = await server.ssrLoadModule('/src/schedule.ts');

function setup(type, y = 0) {
  const game = new Game({ sfx() {} });
  const enemy = createEnemy({ type, arr: 110, y });
  game.s.enemies = [enemy];
  return { game, enemy, p: game.s.p };
}

const ropeY = (base, offset) => base - 48 + 7 * (1 - (offset / 42) ** 2);

test('neon signs support landings on their top, but not from below', () => {
  const { game, enemy, p } = setup('neon', 8);
  const top = GROUND - 8 - PROPS.neon.top;
  p.x = PX;
  p.y = top + 2;
  p.vy = 100;
  game.props(110, 110, top - 2);
  assert.equal(p.propRide, enemy);
  assert.equal(p.y, top);
  assert.equal(p.jumps, 0);

  p.propRide = undefined;
  p.y = top + 5;
  p.vy = 100;
  game.props(110, 110, top + 2);
  assert.equal(p.propRide, undefined);
});

test('lantern landings follow the sagging rope at different positions and elevations', () => {
  const { game, enemy, p } = setup('lanterns', 12);
  for (const offset of [-42, -21, 0, 21, 42]) {
    const top = ropeY(GROUND - 12, offset);
    p.x = PX + offset;
    p.y = top + 3;
    p.vy = 100;
    p.propRide = undefined;
    game.props(110, 110, top - 3);
    assert.equal(p.propRide, enemy);
    assert.ok(Math.abs(p.y - top) < 1e-8);
  }
});

test('walking in either direction follows the rope and walking off its end falls', () => {
  const { game, enemy, p } = setup('lanterns');
  const time = 110;
  for (const [from, to] of [[-30, -10], [-10, -30], [10, 30], [30, 10]]) {
    const prevY = ropeY(GROUND, from);
    p.x = PX + to;
    p.y = prevY + 1;
    p.vy = 10;
    p.propRide = enemy;
    game.props(time, time, prevY, PX + from);
    assert.equal(p.propRide, enemy);
    assert.ok(Math.abs(p.y - ropeY(GROUND, to)) < 1e-8);
  }
  p.x = PX + 47;
  p.y = ropeY(GROUND, 42) + 1;
  p.vy = 10;
  p.propRide = enemy;
  game.props(time, time, ropeY(GROUND, 42), PX + 42);
  assert.equal(p.propRide, undefined);
});

test('riding a moving rope carries the player and jumping releases it', () => {
  const { game, enemy, p } = setup('lanterns');
  game.s.ev = [];
  game.s.lastT = 110;
  game.mode = 'play';
  p.x = PX;
  p.y = ropeY(GROUND, 0);
  p.vy = 0;
  p.propRide = enemy;
  game.update(110.05, 0.05);
  assert.equal(p.propRide, enemy);
  assert.ok(Math.abs(p.x - enemyX(enemy, 110.05)) < 1e-8);
  assert.ok(Math.abs(p.y - ropeY(GROUND, 0)) < 1e-8);

  game.keyDown({ code: 'Space', repeat: false, preventDefault() {} });
  game.update(110.1, 0.05);
  assert.equal(p.propRide, undefined);
  assert.ok(p.y < ropeY(GROUND, 0));
});
