import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Stick } = await server.ssrLoadModule('/src/ui/touch-controls.ts');

const keys = (set) => [...set].sort();

test('the centre is wherever the thumb lands', () => {
  const s = new Stick();
  s.start(5, 5);
  assert.deepEqual(keys(s.move(5, 5)), []);
  assert.deepEqual(keys(s.move(5.5, 5)), ['ArrowRight']);
});

test('reversing after a long push needs only a short counter-movement', () => {
  const s = new Stick();
  s.start(0, 0);
  s.move(4, 0); // thumb far right drags the centre to 3
  assert.deepEqual(keys(s.move(3.85, 0)), ['ArrowRight']);
  assert.deepEqual(keys(s.move(3.7, 0)), []);
  assert.deepEqual(keys(s.move(3.4, 0)), []);
  assert.deepEqual(keys(s.move(3.3, 0)), ['ArrowLeft']);
});

test('a second jump only needs a small dip and push', () => {
  const s = new Stick();
  s.start(0, 0);
  assert.deepEqual(keys(s.move(0, -2)), ['ArrowUp']);
  assert.deepEqual(keys(s.move(0, -1.7)), []);
  assert.deepEqual(keys(s.move(0, -2.15)), ['ArrowUp']);
});

test('hysteresis keeps a key held near the threshold', () => {
  const s = new Stick();
  s.start(0, 0);
  assert.deepEqual(keys(s.move(0.4, 0)), ['ArrowRight']);
  assert.deepEqual(keys(s.move(0.3, 0)), ['ArrowRight']);
  assert.deepEqual(keys(s.move(0.15, 0)), []);
  assert.deepEqual(keys(s.move(0.3, 0)), []);
});

test('a jump flick does not let go of running', () => {
  const s = new Stick();
  s.start(0, 0);
  assert.deepEqual(keys(s.move(0.6, -0.6)), ['ArrowRight', 'ArrowUp']);
  assert.deepEqual(keys(s.move(0.6, -0.3)), ['ArrowRight']);
  assert.deepEqual(keys(s.move(0.6, -0.75)), ['ArrowRight', 'ArrowUp']);
});

test('diagonals run and jump together', () => {
  const s = new Stick();
  s.start(0, 0);
  assert.deepEqual(keys(s.move(0.7, -0.7)), ['ArrowRight', 'ArrowUp']);
});
