import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
function makeContext(canvas) {
  const stack = [];
  return new Proxy({
    canvas, globalAlpha: 1, globalCompositeOperation: 'source-over',
    transform: { a: 4, d: 4, e: 0, f: 0 },
    setTransform(a, _b, _c, d, e, f) { this.transform = { a, d, e, f }; },
    getTransform() { return this.transform; },
    translate(x, y) {
      this.transform = { ...this.transform, e: this.transform.e + x * this.transform.a, f: this.transform.f + y * this.transform.d };
    },
    save() { stack.push({ transform: { ...this.transform }, globalAlpha: this.globalAlpha, globalCompositeOperation: this.globalCompositeOperation }); },
    restore() { Object.assign(this, stack.pop()); },
    fillRect(...args) { calls.push({ kind: 'rect', canvas, args, color: this.fillStyle }); },
    fillText(label, x, y) { calls.push({ kind: 'text', canvas, label, x, y, color: this.fillStyle, font: this.font, transform: { ...this.transform } }); },
    strokeText(label, x, y) { calls.push({ kind: 'stroke', canvas, label, x, y, color: this.strokeStyle, width: this.lineWidth, font: this.font }); },
    drawImage(image, ...args) { calls.push({ kind: 'image', canvas, image, args }); },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    createConicGradient() { return { addColorStop() {} }; },
    measureText(text) { return { width: text.length * 4 }; },
  }, { get(target, key) { return key in target ? target[key] : () => {}; } });
}
const main = { width: 1280, height: 720 };
const context = makeContext(main);
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  createElement: () => {
    const canvas = { width: 0, height: 0 };
    const context = makeContext(canvas);
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.Image = class { complete = false; naturalWidth = 0; };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { drawGame, drawCelebration } = await server.ssrLoadModule('/src/render/screens.ts');
const { BOSS_KILL_POP_LIFE, createState } = await server.ssrLoadModule('/src/state.ts');
const { FINAL_HIT } = await server.ssrLoadModule('/src/config.ts');
const { VALKYRIEN_CAMERA, VALKYRIEN_FLOOR } = await server.ssrLoadModule('/src/valkyrien.ts');

test('score and pickup popups render above Valkyrien darkness and effects, but below the HUD', () => {
  const s = createState([]);
  s.valkyrien = { phase: 'underground', camera: VALKYRIEN_CAMERA };
  s.p.y = VALKYRIEN_FLOOR;
  s.pops = [
    { x: 90, y: VALKYRIEN_FLOOR - 20, txt: '+200', life: 0.8, c: '#fff2b0' },
    { x: 120, y: VALKYRIEN_FLOOR - 30, txt: '+1000 x2', life: 0.7, c: '#fff' },
  ];
  s.rainbowBoosts = [{ x: 90, y: VALKYRIEN_FLOOR - 20, age: 0.1 }];
  calls.length = 0;
  drawGame({ s, audio: {} }, 90.25, false);

  const darkness = calls.find(call => call.kind === 'rect' && call.color === 'rgba(0, 0, 0, 0.82)');
  assert.ok(darkness);
  const darknessDraw = calls.findIndex(call => call.kind === 'image' && call.canvas === main && call.image === darkness.canvas);
  const effect = calls.findIndex(call => call.kind === 'text' && call.label === 'Tailstrike!');
  const hud = calls.findIndex(call => call.kind === 'text' && call.label.startsWith('SCORE '));
  assert.ok(darknessDraw >= 0);
  assert.ok(effect > darknessDraw);
  for (const pop of s.pops) {
    const index = calls.findIndex(call => call.kind === 'text' && call.label === pop.txt && call.color === pop.c);
    assert.ok(index > effect && index < hud);
    assert.equal(calls[index].x, pop.x);
    assert.equal(calls[index].y, pop.y);
    assert.equal(calls[index].transform.f, -VALKYRIEN_CAMERA * 4);
  }
  assert.equal(calls[hud].transform.f, 0);
});

test('celebration popups stay above the celebration scene and retain their rising motion', () => {
  const s = createState([]);
  s.celebration = {
    elapsed: 0.25, bgx: 0,
    victoria: { x: 160, y: 145 }, friend: { x: 134, y: 145 }, machine: { x: 186, y: 145 },
  };
  s.pops = [
    { x: 100, y: 80, txt: '+3000', life: 1, c: '#ffe14a' },
    { x: 110, y: 80, txt: '+100', life: 0.1, c: '#fff' },
  ];
  s.shake = 1;
  calls.length = 0;
  const random = Math.random;
  Math.random = () => 0.75;
  try { drawCelebration({ s, audio: {} }); }
  finally { Math.random = random; }
  const pop = calls.findIndex(call => call.kind === 'text' && call.label === '+3000' && call.color === '#ffe14a');
  assert.ok(pop > calls.findIndex(call => call.kind === 'text' && call.label === 'OSLOSTIL!'));
  assert.equal(calls[pop].y, 75);
  assert.equal(calls[pop].transform.e, 24);
  assert.equal(calls[pop].transform.f, 24);
  assert.equal(context.transform.f, 0);
  assert.ok(!calls.some(call => call.kind === 'text' && call.label === '+100'));
  assert.ok(!calls.slice(pop + 1).some(call => call.canvas === main && call.kind !== 'text'));
});

test('boss kill points flash with a larger outline in gameplay and celebration', () => {
  const s = createState([]);
  const pop = { x: 319, y: 80, txt: '+1000000', life: BOSS_KILL_POP_LIFE, c: '#ffe14a', bossKill: { startsAt: 90.25 } };
  s.pops = [pop, { x: 100, y: 80, txt: '+30', life: 1, c: '#ffe14a' }];
  const draw = t => {
    calls.length = 0;
    drawGame({ s, audio: {} }, t, false);
    return calls.filter(call => call.label === pop.txt);
  };
  assert.deepEqual(draw(90.249), []);
  let boss = draw(90.25);
  assert.deepEqual(boss.map(call => call.kind), ['stroke', 'text']);
  assert.equal(boss[0].color, '#51033c');
  assert.equal(boss[0].width, 2);
  assert.match(boss[1].font, /^bold 14px /);
  assert.equal(boss[1].color, '#ffe14a');
  assert.ok(boss[1].x < pop.x);
  assert.match(calls.find(call => call.label === '+30' && call.color === '#ffe14a').font, /^6px /);
  boss = draw(90.4);
  assert.equal(boss[1].color, '#fff');

  s.celebration = {
    elapsed: 1.49, bgx: 0,
    victoria: { x: 160, y: 145 }, friend: { x: 134, y: 145 }, machine: { x: 186, y: 145 },
  };
  s.lastT = FINAL_HIT;
  pop.bossKill.startsAt = FINAL_HIT + 1.5;
  calls.length = 0;
  drawCelebration({ s, audio: {} });
  assert.equal(calls.some(call => call.label === pop.txt), false);
  s.celebration.elapsed = 1.5;
  calls.length = 0;
  drawCelebration({ s, audio: {} });
  boss = calls.filter(call => call.label === pop.txt);
  assert.deepEqual(boss.map(call => call.kind), ['stroke', 'text']);
  assert.equal(boss[1].color, '#ffe14a');
  assert.equal(boss[1].y, 80);
  s.celebration.elapsed = 1.65;
  calls.length = 0;
  drawCelebration({ s, audio: {} });
  boss = calls.filter(call => call.label === pop.txt);
  assert.deepEqual(boss.map(call => call.kind), ['stroke', 'text']);
  assert.equal(boss[1].color, '#fff');
  assert.equal(boss[1].y, 77);
  s.celebration.elapsed = 1.5 + BOSS_KILL_POP_LIFE + 0.01;
  calls.length = 0;
  drawCelebration({ s, audio: {} });
  assert.equal(calls.some(call => call.label === pop.txt), false);
});
