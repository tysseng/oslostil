import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const gradient = { addColorStop() {} };
const stack = [];
const context = new Proxy({
  canvas: { width: 1280, height: 720 },
  imageSmoothingEnabled: false,
  globalAlpha: 1,
  globalCompositeOperation: 'source-over',
  save() { stack.push({ globalAlpha: this.globalAlpha, globalCompositeOperation: this.globalCompositeOperation }); },
  restore() { Object.assign(this, stack.pop()); },
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createConicGradient: () => gradient,
  measureText: text => ({ width: text.length * 4 }),
  drawImage(image, ...args) { calls.push({ image, args, smoothing: this.imageSmoothingEnabled, composite: this.globalCompositeOperation }); },
}, { get: (target, key) => key in target ? target[key] : () => {} });
const canvas = { getContext: () => context };
globalThis.document = { getElementById: () => canvas, createElement: () => canvas };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.Image = class { complete = true; naturalWidth = 1024; };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { deloreanPose, drawDelorean, DELOREAN_LANDING, DELOREAN_X } = await server.ssrLoadModule('/src/render/delorean.ts');
const { drawWin } = await server.ssrLoadModule('/src/render/screens.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { JUMPS } = await server.ssrLoadModule('/src/timeline.ts');
const { FINAL_HIT, GROUND, W } = await server.ssrLoadModule('/src/config.ts');
const carMeta = (await server.ssrLoadModule('/assets/sprites/delorean/delorean.json')).default;
const driverMeta = (await server.ssrLoadModule('/assets/sprites/delorean/joakim.json')).default;

test('flies in folded, unfolds before a soft landing, then opens and exits at the specified frame rates', () => {
  const start = deloreanPose(0);
  assert.ok(start.x >= W && start.lift > 0);
  assert.equal(start.wheels, 4);
  assert.equal(start.door, 0);
  assert.equal(deloreanPose(0.5).x, start.x);
  assert.ok(deloreanPose(0.6).x < start.x);
  assert.ok(deloreanPose(1).lift > start.lift);
  for (let frame = 0; frame < 5; frame++) {
    assert.equal(deloreanPose(DELOREAN_LANDING - 1 + (frame + 0.25) / 8).wheels, 4 - frame);
  }
  const approaching = deloreanPose(DELOREAN_LANDING - 0.01);
  const landed = deloreanPose(DELOREAN_LANDING);
  assert.equal(DELOREAN_LANDING, 2.8);
  assert.ok(approaching.lift < 0.1);
  assert.equal(DELOREAN_X, W - carMeta.cell[0] - 24);
  assert.equal(landed.x, DELOREAN_X);
  assert.equal(landed.lift, 0);
  assert.equal(landed.wheels, 0);
  for (let frame = 0; frame < 7; frame++) {
    assert.equal(deloreanPose(DELOREAN_LANDING + (frame + 0.25) / 8).door, frame);
  }
  const exitStart = DELOREAN_LANDING + 7 / 8;
  for (let frame = 0; frame < 6; frame++) {
    assert.equal(deloreanPose(exitStart + (frame + 0.25) / 6).driver, driverMeta.anims.exit.cols[frame]);
  }
  const turnStart = exitStart + 6 / 6;
  for (let frame = 0; frame < 2; frame++) {
    assert.equal(deloreanPose(turnStart + (frame + 0.25) / 6).driver, driverMeta.anims.turn.cols[frame]);
  }
  const waveStart = turnStart + 2 / 6;
  for (let frame = 0; frame < 12; frame++) {
    assert.equal(deloreanPose(waveStart + (frame + 0.25) / 10).driver, driverMeta.anims.wave.cols[frame % 6]);
  }
});

test('draws unscaled, aligned layers in order with the driver hidden until the door opens', () => {
  calls.length = 0;
  drawDelorean(DELOREAN_LANDING);
  assert.deepEqual(calls.filter(call => !call.image.src.includes('delorean-light.png')).map(call => call.args[1] / 64), [5, 4, 2, 3]);
  assert.ok(calls.every(call => !call.smoothing));
  calls.length = 0;
  drawDelorean(DELOREAN_LANDING + 1 / 8 + 0.01);
  const layers = calls.filter(call => !call.image.src.includes('delorean-light.png'));
  assert.deepEqual(layers.map(call => call.args[1] / 64), [5, 4, 2, 0, 3]);
  assert.ok(layers[3].image.src.includes('joakim.png'));
  assert.equal(layers[2].args[0], 128);
  assert.equal(layers[4].args[0], 128);
  for (const call of layers) {
    assert.deepEqual(call.args.slice(2), [128, 64, DELOREAN_X, GROUND - 64, 128, 64]);
  }
  assert.equal(carMeta.sprites.layer_body.row, 2);
});

test('hub glow uses the wheel frame and padded cell immediately after the wheels', () => {
  for (const t of [1.3, 1.94, DELOREAN_LANDING, 5]) {
    calls.length = 0;
    drawDelorean(t);
    const pose = deloreanPose(t), x = Math.round(pose.x), y = Math.round(GROUND - 64 - pose.lift);
    const index = calls.findIndex(call => call.image.src.includes('delorean-light.png'));
    assert.equal(index, 2);
    assert.equal(calls[index - 1].args[1], carMeta.sprites.layer_wheels.row * 64);
    assert.deepEqual(calls[index].args, [pose.wheels * 160, 4 * 96, 160, 96, x - 16, y - 16, 160, 96]);
    assert.equal(calls[index].composite, 'screen');
    assert.equal(calls[index + 1].composite, 'source-over');
  }
});

test('ending jump starts celebration and an early score screen continues the sequence', () => {
  let time = JUMPS.find(([name]) => name === 'Ending')[1];
  assert.ok(time >= FINAL_HIT);
  const audio = { play(t) { time = t; }, pause() {}, time: () => time, duration: () => null, sfx() {} };
  const game = new Game(audio, true);
  game.seek(time);
  game.update(time, 0);
  assert.equal(game.mode, 'celebrate');
  game.tickWin(0, 1);
  game.keyDown({ code: 'Enter', preventDefault() {} });
  assert.equal(game.mode, 'win');
  game.tickWin(1000, 1);
  assert.equal(game.s.celebration.elapsed, 2);
  calls.length = 0;
  drawWin(game, 0, 1);
  assert.ok(calls.some(call => call.image.src?.includes('delorean.png')));
  game.tickWin(2000, 3.5);
  calls.length = 0;
  drawWin(game, 0, 1);
  const driver = calls.find(call => call.image.src?.includes('joakim.png'));
  assert.ok(driver);
  assert.ok(driverMeta.anims.wave.cols.includes(driver.args[0] / 128));
});
