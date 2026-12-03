import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  setTransform() {},
  fillRect(...args) { calls.push(['rect', this.fillStyle, ...args]); },
  fillText(...args) { calls.push(['text', this.fillStyle, this.textAlign, ...args]); },
};
class Element {
  children = [];
  listeners = {};
  attributes = {};
  disabled = false;
  textContent = '';
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
}
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  createElement: () => new Element(),
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { FrontPage } = await server.ssrLoadModule('/src/front-page.ts');

function key(code, options = {}) {
  return { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() { this.prevented = true; }, ...options };
}

function setup(open = true) {
  const screen = new Element();
  const audio = {
    time: null,
    stops: 0,
    async startAudioTest() { this.time = 0; return true; },
    stopAudioTest() { this.time = null; this.stops++; },
    audioTestTime() { return this.time; },
  };
  const page = new FrontPage(audio, screen);
  if (open) page.open();
  const controls = screen.children[0];
  const [start, stop, status] = controls.children;
  return { page, audio, controls, start, stop, status };
}

test('audio-test page draws a black canvas and centered E with controls below', () => {
  const { page, controls, start, stop } = setup();
  assert.equal(page.active, true);
  assert.equal(controls.hidden, false);
  assert.equal(start.textContent, 'test audio');
  assert.equal(stop.textContent, 'stop');
  assert.equal(stop.disabled, true);
  calls.length = 0;
  page.draw();
  assert.deepEqual(calls, [
    ['rect', '#000', 0, 0, 320, 180],
    ['text', '#fff', 'center', 'E', 160, 82],
  ]);
});

test('only an unmodified E dismisses the audio-test page once', () => {
  const { page, controls, audio } = setup();
  for (const event of [key('Enter'), key('Home'), key('KeyE', { repeat: true }), key('KeyE', { ctrlKey: true })]) {
    assert.equal(page.keyDown(event), true);
    assert.equal(page.active, true);
  }
  const event = key('KeyE');
  assert.equal(page.keyDown(event), true);
  assert.equal(event.prevented, true);
  assert.equal(page.active, false);
  assert.equal(controls.hidden, true);
  assert.equal(audio.stops, 1);
  assert.equal(page.keyDown(key('KeyE')), false);
});

test('the game starts without the audio-test page, which does not intercept keys', () => {
  const { page, controls } = setup(false);
  assert.equal(page.active, false);
  assert.equal(controls.hidden, true);
  assert.equal(page.keyDown(key('KeyE')), false);
  assert.equal(page.keyDown(key('Enter')), false);
});

test('audio test flashes on melody notes including eighth notes, and stop resets it', async () => {
  const { page, audio, start, stop } = setup();
  start.listeners.click();
  await Promise.resolve();
  assert.equal(start.disabled, true);
  assert.equal(start.attributes['aria-pressed'], 'true');
  assert.equal(stop.disabled, false);
  for (const [time, color] of [[-0.01, '#000'], [0, '#fff'], [0.09, '#000'], [0.25, '#000'], [0.5, '#fff'], [1, '#fff'], [1.25, '#fff'], [1.5, '#fff'], [1.75, '#fff'], [2, '#fff'], [7.75, '#fff'], [8, '#fff']]) {
    audio.time = time;
    calls.length = 0;
    page.draw();
    assert.equal(calls[0][1], color, `at ${time}s`);
  }
  stop.listeners.click();
  assert.equal(audio.time, null);
  assert.equal(start.disabled, false);
  assert.equal(stop.disabled, true);
  assert.equal(start.attributes['aria-pressed'], 'false');
});

test('E opens the audio-test page from the dev startup screen, but not gameplay or release', () => {
  const { page, controls } = setup(false);
  for (const [event, mode, dev] of [
    [key('KeyE'), 'play', true], [key('KeyE'), 'pause', true],
    [key('KeyE'), 'editor', true], [key('KeyE'), 'loading', true],
    [key('KeyE'), 'title', false], [key('KeyE', { repeat: true }), 'title', true],
    [key('KeyE', { ctrlKey: true }), 'title', true], [key('Enter'), 'title', true],
  ]) {
    assert.equal(page.openFromTitle(event, mode, dev), false);
    assert.equal(page.active, false);
  }
  const event = key('KeyE');
  assert.equal(page.openFromTitle(event, 'title', true), true);
  assert.equal(event.prevented, true);
  assert.equal(page.active, true);
  assert.equal(controls.hidden, false);
  page.keyDown(key('KeyE'));
  assert.equal(page.active, false);
  assert.equal(controls.hidden, true);
  assert.equal(page.openFromTitle(key('KeyE'), 'title', true), true);
});

test('pressing E stops an active test and hides its controls', async () => {
  const { page, audio, start, controls } = setup();
  start.listeners.click();
  page.keyDown(key('KeyE'));
  await Promise.resolve();
  assert.equal(audio.time, null);
  assert.equal(controls.hidden, true);
  assert.equal(start.attributes['aria-pressed'], 'false');
});

test('stopping while audio loads prevents a late start from updating controls', async () => {
  const { audio, start, stop } = setup();
  let finish;
  audio.startAudioTest = () => new Promise(resolve => { finish = resolve; });
  start.listeners.click();
  stop.listeners.click();
  finish(true);
  await Promise.resolve();
  assert.equal(start.disabled, false);
  assert.equal(stop.disabled, true);
  assert.equal(start.attributes['aria-pressed'], 'false');
});

test('audio failures display an error and allow retry', async () => {
  const { audio, start, stop, status } = setup();
  audio.startAudioTest = async () => { throw new Error('test failure'); };
  const original = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);
  try {
    start.listeners.click();
    await Promise.resolve();
    assert.match(status.textContent, /Kunne ikke spille testlyd/);
    assert.equal(start.disabled, false);
    assert.equal(stop.disabled, true);
    assert.equal(errors.length, 1);
  } finally {
    console.error = original;
  }
});
