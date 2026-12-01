import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, createState, enemyX, gumBubblePosition, spawnTime } = await server.ssrLoadModule('/src/state.ts');
const { GUM_BLOW_DURATION } = await server.ssrLoadModule('/src/gum.ts');
const { GROUND, PLAYER_MAX_HP, PX, W } = await server.ssrLoadModule('/src/config.ts');

function createGame(t = 60) {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s = createState([]);
  game.s.lastT = t;
  return game;
}

test('children start blowing as they enter the screen and emit a bubble after the blow', () => {
  const event = { type: 'child', arr: 60 };
  const child = createEnemy(event);
  const start = spawnTime(event);
  const screenEntry = start + 100 / child.rel;
  const game = createGame(start - 0.01);
  game.s.enemies.push(child);

  game.update(start, 0.01);
  assert.equal(child.gumStart, undefined);
  game.update(screenEntry + 0.01, screenEntry + 0.01 - start);
  assert.equal(child.gumStart, screenEntry + 0.01);
  const bubbleAt = screenEntry + 0.01 + GUM_BLOW_DURATION;

  game.update(bubbleAt + 0.01, GUM_BLOW_DURATION + 0.01);
  assert.equal(game.s.gums.length, 1);
  assert.equal(game.s.gums[0].bornAt, bubbleAt);
  assert.ok(enemyX(child, bubbleAt) < W);
});

test('an unpopped bubble damages on contact without awarding points', () => {
  const game = createGame();
  const speed = 150;
  game.s.gums.push({
    x: PX + speed * 0.1 - 2 * Math.sin(0.1 * 2.8),
    y: GROUND - 12,
    bornAt: 59.9,
    speed,
  });

  game.update(60.02, 0.02);

  assert.ok(game.s.hp < PLAYER_MAX_HP);
  assert.equal(game.s.score, 0);
  assert.equal(game.s.gums[0].poppedAt, undefined);
});

test('bubbles travel left slightly faster than the child and melee and star hits pop them for points', () => {
  const child = createEnemy({ type: 'child', arr: 60 });
  const bubble = { x: PX + 30, y: GROUND - 12, bornAt: 59.9, speed: child.rel * 1.1 };
  assert.ok(bubble.speed > child.rel);
  assert.ok(gumBubblePosition(bubble, bubble.bornAt + 1).x < bubble.x);

  const melee = createGame();
  melee.s.gums.push({ ...bubble });
  melee.keyDown({ code: 'KeyX', repeat: false, preventDefault() {} });
  assert.equal(melee.s.gums[0].poppedAt, 60);
  assert.equal(melee.s.score, 25);

  const shot = createGame();
  shot.s.ammo = 1;
  shot.s.gums.push({ ...bubble });
  shot.keyDown({ code: 'KeyC', repeat: false, preventDefault() {} });
  shot.update(60.1, 0.1);
  assert.notEqual(shot.s.gums[0].poppedAt, undefined);
  assert.equal(shot.s.score, 25);
});
