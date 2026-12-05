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
  connected: true, id: 'Pro Controller', mapping, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
});
let controls;
beforeEach(() => { sent.length = 0; host.m = 'play'; host.front = false; pads = []; controls = new GamepadControls(host); });
const frame = (...p) => { pads = p; controls.tick(); return sent.splice(0); };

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
  assert.deepEqual(frame(pad('standard', [1])), ['+KeyC']);
  assert.deepEqual(frame(pad('standard', [1, 5])), []);
  assert.deepEqual(frame(pad('standard', [5])), []);
  assert.deepEqual(frame(pad('standard', [])), ['-KeyC']);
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
