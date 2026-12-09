import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const images = [];
function makeContext(canvas, name) {
  const stack = [];
  return {
    canvas, filter: 'none', globalCompositeOperation: 'source-over',
    setTransform() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}, getTransform: () => ({ a: 4, e: 0 }),
    save() { stack.push({ filter: this.filter, globalCompositeOperation: this.globalCompositeOperation }); },
    restore() { Object.assign(this, stack.pop()); },
    clearRect() {},
    moveTo() {}, lineTo() {}, stroke() {}, fill() {}, roundRect() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createConicGradient(angle, x, y) {
      const gradient = { angle, x, y, stops: [], addColorStop(offset, color) { this.stops.push([offset, color]); } };
      calls.push({ kind: 'gradient', name, gradient });
      return gradient;
    },
    fillRect(x, y, w, h) { calls.push({ kind: 'rect', name, x, y, w, h, color: this.fillStyle }); },
    fillText() {},
    drawImage(image, ...args) {
      calls.push({ kind: 'image', name, image, args, filter: this.filter, composite: this.globalCompositeOperation });
    },
    getImageData: () => ({ data: new Uint8ClampedArray([255, 255, 255, 255]) }),
  };
}
const canvas = { width: 1280, height: 720 };
const context = makeContext(canvas, 'main');
let nextCanvas = 0;
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  createElement: () => {
    const layer = { width: 300, height: 150 };
    const layerContext = makeContext(layer, `offscreen-${nextCanvas++}`);
    layer.getContext = () => layerContext;
    return layer;
  },
};
globalThis.Image = class {
  complete = false;
  naturalWidth = 0;
  naturalHeight = 1;
  constructor() { images.push(this); }
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { drawScene, drawPlacedTrains } = await server.ssrLoadModule('/src/render/scenes.ts');
const { createEnemy, eventArrival, enemyX } = await server.ssrLoadModule('/src/state.ts');
const { barT, GROUND, W } = await server.ssrLoadModule('/src/config.ts');
const { SECTIONS, scrollAt, STATION_ROOF_PARALLAX } = await server.ssrLoadModule('/src/timeline.ts');
const { ENTRANCE_SPRITE_WIDTH, stationEntryX, VALKYRIEN_ENTRY } = await server.ssrLoadModule('/src/valkyrien.ts');
const stationBx = (SECTIONS[0].speed * barT(10) * 0.6 + W) / 0.6;
const isImage = (call, file) => call.kind === 'image' && call.image.src?.endsWith(`/${file}`);

function enable(...names) {
  for (const image of images) {
    image.complete = names.some(name => image.src.endsWith(`/${name}`));
    image.naturalWidth = image.complete ? 1 : 0;
  }
}

test('all Sandvika trains use shaded sprites and a softly masked normal-color layer', () => {
  for (const [file, scene, time] of [
    ['local-train-tomato-soup.png', 'station', 30],
    ['airport-express.png', 'station', 41.34],
    ['local-train-green.png', 'glitch', barT(26) + 6],
  ]) {
    enable(file);
    calls.length = 0;
    drawScene(scene, time, stationBx, 0);
    const train = calls.filter(c => isImage(c, file)).slice(-2);
    assert.equal(train.length, 2, file);
    assert.equal(train[0].name, 'main');
    assert.equal(train[0].filter, 'brightness(55%)');
    assert.notEqual(train[1].name, 'main');
    assert.equal(train[1].filter, 'brightness(100%)');
    assert.deepEqual(train[1].args, train[0].args);
    assert.ok(calls.some(c => c.kind === 'image' && c.composite === 'destination-in'));
    assert.ok(calls.some(c => c.kind === 'image' && c.name === 'main' && !c.image.src));
    assert.equal(context.filter, 'none');
  }
});

test('five wider soft cones per station section follow the lamps and canopy scroll', () => {
  enable('local-train-tomato-soup.png');
  for (const [scroll, start] of [[stationBx, 0], [stationBx + 20 / 0.6, -20]]) {
    calls.length = 0;
    drawScene('station', 30, scroll, 0);
    const gradients = calls.filter(c => c.kind === 'gradient').map(c => c.gradient);
    assert.deepEqual(gradients.filter(g => g.x < start + 250).map(g => g.x), [12, 60, 108, 156, 204].map(x => x + start));
    for (const g of gradients) {
      assert.equal(g.y, 87);
      assert.deepEqual(g.stops, [[0, 'transparent'], [0.19, 'transparent'], [0.235, '#fff'], [0.265, '#fff'], [0.31, 'transparent'], [1, 'transparent']]);
    }
    const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.y === 86 && c.w === 4 && c.h === 1 && c.x < start + 250);
    assert.deepEqual(lamps.map(c => c.x), [10, 58, 106, 154, 202].map(x => x + start));
    assert.ok(calls.some(c => c.kind === 'rect' && c.name !== 'main' && c.y === 87 && c.h === GROUND + 8.75 - 87));
  }
});

test('terminal buses are shaded and relit under fewer lamps, preserving the driving bus brightness and glow', () => {
  enable('bus-green.png', 'bus-red-left.png', 'bus-red-left-light.png');
  calls.length = 0;
  drawScene('station', 1.7, 0, 0);
  for (const [file, shaded, lit] of [['bus-green.png', 'brightness(55%)', 'brightness(100%)'], ['bus-red-left.png', 'brightness(44%)', 'brightness(80%)']]) {
    const layers = calls.filter(c => isImage(c, file));
    assert.equal(layers.length, 2, file);
    assert.deepEqual(layers.map(c => c.filter), [shaded, lit]);
    assert.equal(layers[0].name, 'main');
    assert.notEqual(layers[1].name, 'main');
  }
  const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.y === 94 && c.w === 4 && c.h === 1);
  assert.deepEqual(lamps.filter(c => c.x < 220).map(c => c.x), [40, 88, 136, 184]);
  const gradients = calls.filter(c => c.kind === 'gradient' && c.gradient.y === 95).map(c => c.gradient.x);
  for (const x of [42, 90, 138, 186]) assert.ok(gradients.includes(x));
  const glow = calls.findIndex(c => isImage(c, 'bus-red-left-light.png'));
  const waitingBus = calls.findIndex(c => isImage(c, 'bus-green.png') && c.name === 'main');
  assert.ok(glow > 0 && glow < waitingBus);
  assert.equal(calls[glow].composite, 'screen');
});

test('right-facing buses scroll slightly slower than the terminal roof', () => {
  for (const [file, initialX, scrolls] of [
    ['bus-green.png', 120, [0, 100]],
    ['bus-red.png', 560, [600, 700]],
  ]) {
    enable(file);
    for (const bx of scrolls) {
      calls.length = 0;
      drawScene('station', 1.7, bx, 0);
      const bus = calls.find(c => isImage(c, file) && c.name === 'main');
      assert.equal(bus.args[0], Math.round(initialX - bx * 0.55));
      if (file === 'bus-green.png') {
        const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.y === 94 && c.w === 4 && c.h === 1);
        assert.ok(lamps.some(c => c.x === 40 - bx * 0.6));
      }
    }
  }
});

test('the raised terminal section lights arriving trains using its own lamp positions', () => {
  const stationStart = SECTIONS[0].speed * barT(10) * 0.6 + W;
  const terminalCount = Math.floor((stationStart - 30 + 60) / 250);
  const bx = ((terminalCount - 1) * 250 + 30) / 0.6;
  enable('local-train-tomato-soup.png');
  calls.length = 0;
  drawScene('station', 20, bx, 0);
  const gradients = calls.filter(c => c.kind === 'gradient').map(c => c.gradient);
  assert.deepEqual(gradients.filter(g => g.x < 190).map(g => [g.x, g.y]), [[12, 87], [60, 87], [108, 87], [156, 87]]);
  const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.y === 86 && c.w === 4 && c.h === 1 && c.x >= 0 && c.x < 190);
  assert.deepEqual(lamps.map(c => c.x), [10, 58, 106, 154]);
});

test('pixel train glow layers remain above the shaded and relit sprite', () => {
  enable('local-train-tomato-soup.png', 'local-train-tomato-soup-glow.png', 'local-train-tomato-soup-light.png');
  calls.length = 0;
  drawScene('station', 30, stationBx, 0);
  const layers = calls.filter(c => c.kind === 'image' && c.name === 'main');
  const glow = layers.findIndex(c => isImage(c, 'local-train-tomato-soup-glow.png'));
  const light = layers.findIndex(c => isImage(c, 'local-train-tomato-soup-light.png'));
  const restored = layers.findIndex(c => !c.image.src);
  assert.ok(restored > 0 && restored < glow && glow < light);
  assert.deepEqual([layers[glow].composite, layers[light].composite], ['screen', 'screen']);
});

test('placed trains follow the canopy and receive station lighting', () => {
  enable('local-train-tomato-soup.png', 'local-train-tomato-soup-glow.png', 'local-train-tomato-soup-light.png');
  const event = { type: 'tomato_train', arr: 30, departAt: 32, trainWait: 2, rel: 120, y: 0 };
  event.arr = eventArrival(event, 30, 160);
  const train = createEnemy(event);
  assert.ok(Math.abs(enemyX(train, 30) - 160) < 1e-8);
  assert.ok(Math.abs(enemyX(train, 33) - (160 - (scrollAt(33) - scrollAt(30)) * STATION_ROOF_PARALLAX)) < 1e-8);
  assert.ok(Math.abs(enemyX(train, 34) - (160 - (scrollAt(34) - scrollAt(30)) * STATION_ROOF_PARALLAX)) < 1e-8);
  calls.length = 0;
  drawScene('station', 33, stationBx, 0, undefined, undefined, undefined, undefined,
    station => drawPlacedTrains([train], 33, stationBx, station));
  const trainLayers = calls.filter(c => isImage(c, 'local-train-tomato-soup.png')).slice(-2);
  assert.deepEqual(trainLayers.map(c => c.filter), ['brightness(55%)', 'brightness(100%)']);
  assert.equal(trainLayers[0].name, 'main');
  assert.notEqual(trainLayers[1].name, 'main');
  const light = calls.findLastIndex(c => isImage(c, 'local-train-tomato-soup-light.png'));
  const canopyLamp = calls.findIndex((c, i) => i > light && c.kind === 'rect' && c.name === 'main' && c.y === 86 && c.w === 4 && c.h === 1);
  assert.ok(canopyLamp > light);
});

test('a placed station train follows the roof and does not replace the scripted train', () => {
  enable('local-train-tomato-soup.png');
  const event = { type: 'tomato_train', arr: 30, departAt: 32, trainWait: 2, rel: 120, y: 0 };
  event.arr = eventArrival(event, 30, 160);
  const train = createEnemy(event);
  for (let t = 20; t <= 40; t += 0.1) {
    const x = enemyX(train, t);
    assert.ok(Math.abs(x + scrollAt(t) * STATION_ROOF_PARALLAX - (160 + scrollAt(30) * STATION_ROOF_PARALLAX)) < 1e-8, `drifted at ${t}`);
  }
  calls.length = 0;
  drawScene('station', 30, stationBx, 0, undefined, undefined, undefined, undefined,
    station => drawPlacedTrains([train], 30, stationBx, station));
  const trainLayers = calls.filter(c => isImage(c, 'local-train-tomato-soup.png'));
  assert.equal(trainLayers.length, 4);
});

test('the subway roof and its lights scroll together above the shaded subway', () => {
  enable('subway-new.png', 'subway-new-glow.png');
  const start = scrollAt(barT(42));
  for (const [bx, shift] of [[start, 0], [start + 25, -20]]) {
    calls.length = 0;
    drawScene('map', barT(42) + 0.25, bx, 0);
    const train = calls.filter(c => isImage(c, 'subway-new.png'));
    assert.deepEqual(train.map(c => c.filter), ['brightness(55%)', 'brightness(100%)']);
    const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.color === '#ffe9a8');
    const gradients = calls.filter(c => c.kind === 'gradient').map(c => c.gradient);
    assert.ok(lamps.length > 0);
    assert.ok(lamps.every(lamp => lamp.y === 107 && lamp.w === 4 && lamp.h === 1));
    assert.ok(lamps.some(lamp => lamp.x === 10 + shift));
    assert.deepEqual(gradients.map(g => [g.x, g.y]), lamps.map(lamp => [lamp.x + 2, lamp.y + 1])
      .filter(([x]) => x + 29 > 0 && x - 29 < W));
    const roof = calls.findIndex(c => c.kind === 'rect' && c.name === 'main' && c.color === '#4b5c55');
    const glow = calls.findIndex(c => isImage(c, 'subway-new-glow.png'));
    assert.equal(calls[roof].y, 99);
    assert.ok(roof > glow);
    assert.equal(calls[glow].composite, 'screen');
  }
});

test('the subway roof and its lamps end at the Valkyrien entrance as it scrolls past', () => {
  enable('subway-new.png');
  for (const entranceX of [450, 200, -100]) {
    const t = VALKYRIEN_ENTRY + (80 - entranceX) / 145;
    const end = Math.round(stationEntryX(t) - ENTRANCE_SPRITE_WIDTH / 2);
    calls.length = 0;
    drawScene('map', t, scrollAt(t), 0);
    const roof = calls.find(c => c.kind === 'rect' && c.name === 'main' && c.color === '#4b5c55');
    if (end <= 0) assert.equal(roof, undefined);
    else {
      assert.equal(Math.abs(roof.x), 0);
      assert.equal(roof.w, Math.min(W, end));
    }
    const lamps = calls.filter(c => c.kind === 'rect' && c.name === 'main' && c.color === '#ffe9a8');
    assert.ok(lamps.every(lamp => lamp.x + lamp.w <= end));
    const gradients = calls.filter(c => c.kind === 'gradient').map(c => c.gradient);
    assert.deepEqual(gradients.map(g => g.x), lamps.map(lamp => lamp.x + 2)
      .filter(x => x + 29 > 0 && x - 29 < W));
    if (end <= -100) assert.equal(gradients.length, 0);
  }
});
