import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { createServer } from 'vite';

// minimal DOM + Gamepad API stubs
const sent = [];
const target = { dispatchEvent: (e) => { sent.push(`${e.type === 'keydown' ? '+' : '-'}${e.code}`); return true; } };
globalThis.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
globalThis.document = {
  hidden: false,
  body: { append() {} },
  createElement: () => ({ setAttribute() {}, textContent: '' }),
  addEventListener() {},
};
globalThis.addEventListener = () => {};
let pads = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { GamepadControls } = await server.ssrLoadModule('/src/ui/gamepad-controls.ts');

const host = { m: 'play', front: false, mode: () => host.m, frontPage: () => host.front, keyTarget: () => target };
const pad = (mapping, pressed = [], axes = [0, 0, 0, 0]) => ({
  index: 0, connected: true, id: 'Pro Controller', mapping, axes,
  buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: pressed.includes(i) })),
});
let controls, now;
const frame = (...p) => { pads = p; now += 16; controls.tick(now); return sent.splice(0); };
beforeEach(() => {
  sent.length = 0; host.m = 'play'; host.front = false; pads = []; now = 0; controls = new GamepadControls(host);
  frame(pad('standard'));
  now += 1000; // past the settle time
});

test('a newly connected pad is ignored until it has settled', () => {
  controls = new GamepadControls(host);
  assert.deepEqual(frame(pad('standard', [0])), []);
  now += 500;
  assert.deepEqual(frame(pad('standard', [0])), []);
  now += 600;
  assert.deepEqual(frame(pad('standard', [0])), ['+Space']);
});

test('a pad whose buttons count in binary (Firefox + Pro Controller over USB) is switched off', () => {
  // buttons 1-8 carry the controller's timer byte, 9/13/15/16/17 stuck on, as recorded in Firefox on macOS
  const stuck = [9, 13, 15, 16, 17];
  const counter = (n) => [...stuck, ...[0, 1, 2, 3, 4, 5, 6, 7].filter((b) => n & (1 << b)).map((b) => b + 1)];
  const out = [];
  for (let n = 1; n < 10; n++) out.push(...frame(pad('standard', counter(n), [0.3, 0, 0, 0])));
  for (let n = 10; n < 400; n++) assert.deepEqual(frame(pad('standard', counter(n))), []);
  const balance = (code) => out.filter((k) => k === '+' + code).length - out.filter((k) => k === '-' + code).length;
  assert.ok(out.every((k) => balance(k.slice(1)) === 0), `every key pressed before detection is released: ${out}`);
  assert.match(controls.status.textContent, /ugyldige data/);

  // from the moment it is plugged in, nothing gets through
  controls = new GamepadControls(host);
  for (let n = 1; n < 400; n++) assert.deepEqual(frame(pad('standard', counter(n))), []);
});

test('fast human button mashing is not mistaken for garbage', () => {
  for (let i = 0; i < 60; i++) { // ~12 presses per second on two buttons for 5 s
    frame(pad('standard', [0, 2])); now += 40;
    frame(pad('standard', [])); now += 40;
  }
  assert.deepEqual(frame(pad('standard', [0])), ['+Space']);
});

test('Pro Controller (standard mapping): B jumps, Y hits, A throws, X fires', () => {
  assert.deepEqual(frame(pad('standard', [0])), ['+Space']);
  assert.deepEqual(frame(pad('standard', [0])), []);
  assert.deepEqual(frame(pad('standard', [])), ['-Space']);
  assert.deepEqual(frame(pad('standard', [2, 1, 3])), ['+KeyC', '+KeyX', '+KeyV']);
});

test('D-pad and left stick send arrow keys, with stick hysteresis', () => {
  assert.deepEqual(frame(pad('standard', [15])), ['+ArrowRight']);
  assert.deepEqual(frame(pad('standard', [], [-0.6, 0])), ['-ArrowRight', '+ArrowLeft']);
  assert.deepEqual(frame(pad('standard', [], [-0.35, 0])), []);
  assert.deepEqual(frame(pad('standard', [], [-0.2, 0])), ['-ArrowLeft']);
  assert.deepEqual(frame(pad('standard', [], [0, -0.6])), [], 'up needs a firmer push so running does not jump');
  assert.deepEqual(frame(pad('standard', [], [0, -0.7])), ['+ArrowUp']);
});

test('the same key from two sources is pressed once and released when both let go', () => {
  assert.deepEqual(frame(pad('standard', [3])), ['+KeyV']);
  assert.deepEqual(frame(pad('standard', [3, 7])), []);
  assert.deepEqual(frame(pad('standard', [7])), []);
  assert.deepEqual(frame(pad('standard', [])), ['-KeyV']);
});

test('R slides even while the stick holds down; L and ZL do nothing', () => {
  assert.deepEqual(frame(pad('standard', [], [0, 0.8])), ['+ArrowDown']);
  assert.deepEqual(frame(pad('standard', [5], [0, 0.8])), ['+KeyS']);
  assert.deepEqual(frame(pad('standard', [4, 6], [0, 0.8])), ['-KeyS']);
});

test('menus: A / B / + act as Enter, + resumes from pause, front page uses E', () => {
  host.m = 'title';
  assert.deepEqual(frame(pad('standard', [1])), ['+Enter']);
  host.m = 'play'; // the key held across the mode change is released as the same key
  assert.deepEqual(frame(pad('standard', [])), ['-Enter']);
  assert.deepEqual(frame(pad('standard', [9])), ['+KeyP']);
  host.m = 'pause';
  assert.deepEqual(frame(pad('standard', [])), ['-KeyP']);
  assert.deepEqual(frame(pad('standard', [9])), ['+KeyP']);
  frame(pad('standard', []));
  host.front = true;
  assert.deepEqual(frame(pad('standard', [0])), ['+KeyE']);
});

test('unmapped Switch-style USB pads: Y B A X order and hat-switch D-pad', () => {
  const hat = (v) => [0, 0, 0, 0, 0, 0, 0, 0, 0, v];
  assert.deepEqual(frame(pad('', [1], hat(3.2857))), ['+Space']);
  assert.deepEqual(frame(pad('', [], hat(-1))), ['-Space', '+ArrowUp']);
  assert.deepEqual(frame(pad('', [], hat(-1 + 3 * 2 / 7))), ['-ArrowUp', '+ArrowDown', '+ArrowRight']);
  assert.deepEqual(frame(pad('', [], hat(0))), ['-ArrowDown', '-ArrowRight'], 'a resting non-hat axis is ignored');
});

test('disconnecting releases every held key', () => {
  frame(pad('standard', [0, 14]));
  assert.deepEqual(frame().sort(), ['-ArrowLeft', '-Space']);
});
