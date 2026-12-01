import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  setTransform() {},
  fillRect(...args) { calls.push(['rect', this.fillStyle, ...args]); },
  fillText(...args) { calls.push(['text', this.fillStyle, this.textAlign, ...args]); },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { FrontPage } = await server.ssrLoadModule('/src/front-page.ts');

function key(code, options = {}) {
  return { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() { this.prevented = true; }, ...options };
}

test('release front page draws only a black canvas and centered E', () => {
  const page = new FrontPage(false);
  assert.equal(page.active, true);
  calls.length = 0;
  page.draw();
  assert.deepEqual(calls, [
    ['rect', '#000', 0, 0, 320, 180],
    ['text', '#fff', 'center', 'E', 160, 82],
  ]);
});

test('only an unmodified E dismisses the release front page once', () => {
  const page = new FrontPage(false);
  for (const event of [key('Enter'), key('Home'), key('KeyE', { repeat: true }), key('KeyE', { ctrlKey: true })]) {
    assert.equal(page.keyDown(event), true);
    assert.equal(page.active, true);
  }
  const event = key('KeyE');
  assert.equal(page.keyDown(event), true);
  assert.equal(event.prevented, true);
  assert.equal(page.active, false);
  assert.equal(page.keyDown(key('KeyE')), false);
});

test('dev mode skips the front page and does not intercept keys', () => {
  const page = new FrontPage(true);
  assert.equal(page.active, false);
  assert.equal(page.keyDown(key('KeyE')), false);
  assert.equal(page.keyDown(key('Enter')), false);
});
