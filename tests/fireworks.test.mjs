import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const rectangles = [];
const gradient = { addColorStop() {} };
const context = new Proxy({
  canvas: { width: 1280, height: 720 },
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createConicGradient: () => gradient,
  measureText: text => ({ width: text.length * 8 }),
  fillRect(x, y, w, h) { rectangles.push([x, y, w, h, this.fillStyle]); },
}, { get: (target, key) => key in target ? target[key] : () => {} });
const canvas = { getContext: () => context };
globalThis.document = { getElementById: () => canvas, createElement: () => canvas };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Image = class { complete = false; naturalWidth = 0; };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { FINAL_HIT, BAR } = await server.ssrLoadModule('/src/config.ts');
const { BOSS_AT } = await server.ssrLoadModule('/src/timeline.ts');
const { drawFireworks } = await server.ssrLoadModule('/src/render/fireworks.ts');
const { drawGame, drawCelebration, drawWin } = await server.ssrLoadModule('/src/render/screens.ts');

function display(t, start, end) {
  rectangles.length = 0;
  drawFireworks(t, start, end);
  return rectangles.map(rect => JSON.stringify(rect));
}

function containsDisplay(expected) {
  const actual = rectangles.map(rect => JSON.stringify(rect));
  assert.ok(expected.length > 0);
  assert.ok(expected.every(rect => actual.includes(rect)));
}

test('fireworks are deterministic and stop exactly at the song end', () => {
  assert.deepEqual(display(9.9, 10, 15), []);
  const frame = display(12.3, 10, 15);
  assert.ok(frame.length > 0);
  assert.deepEqual(display(12.3, 10, 15), frame);
  assert.ok(display(14.99, 10, 15).length > 0);
  assert.deepEqual(display(15, 10, 15), []);
});

test('defeating the boss triggers fireworks through gameplay, celebration, and early win', () => {
  let time = BOSS_AT + BAR;
  const end = FINAL_HIT + 2.5;
  const audio = { sfx() {}, play() {}, pause() {}, time: () => time, duration: () => end };
  const game = new Game(audio, false);
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = time;
  const beforeDefeat = display(time, time, end);
  rectangles.length = 0;
  drawGame(game, time, false);
  assert.ok(!beforeDefeat.every(rect => rectangles.map(item => JSON.stringify(item)).includes(rect)));
  game.s.boss.hp = 0;
  game.update(time, 0);
  assert.equal(game.s.bossDeath.startedAt, time);

  time += 0.3;
  const playFrame = display(time, game.s.bossDeath.startedAt, end);
  rectangles.length = 0;
  drawGame(game, time, false);
  containsDisplay(playFrame);

  time = FINAL_HIT;
  game.update(time, 0);
  assert.equal(game.mode, 'celebrate');
  time += 0.5;
  const celebrationFrame = display(time, game.s.bossDeath.startedAt, end);
  rectangles.length = 0;
  drawCelebration(game);
  containsDisplay(celebrationFrame);
  game.keyDown({ code: 'Enter', preventDefault() {} });
  assert.equal(game.mode, 'win');
  rectangles.length = 0;
  drawWin(game, 0, 1);
  containsDisplay(celebrationFrame);

  time = end;
  const expiredFrame = display(time, game.s.bossDeath.startedAt, end + 1);
  rectangles.length = 0;
  drawWin(game, 0, 1);
  assert.ok(!expiredFrame.every(rect => rectangles.map(item => JSON.stringify(item)).includes(rect)));
  game.seek(0);
  assert.equal(game.s.bossDeath, undefined);
});
