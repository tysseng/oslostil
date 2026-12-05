import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const images = [];
const gradient = { addColorStop() {} };
const context = new Proxy({
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createConicGradient: () => gradient,
  drawImage(image) { calls.push(image); },
}, {
  get(target, key) { return key in target ? target[key] : () => {}; },
});
let captured = false;
const canvas = {
  width: 1280, height: 720, offsetWidth: 320, offsetHeight: 180,
  clientWidth: 320, clientHeight: 180, clientLeft: 0, clientTop: 0,
  getContext: () => context,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 180 }),
  focus() {},
  setPointerCapture() { captured = true; },
  hasPointerCapture() { return captured; },
  releasePointerCapture() { captured = false; },
};
context.canvas = canvas;
globalThis.document = {
  getElementById: () => canvas,
  createElement: () => ({ getContext: () => context }),
};
globalThis.Image = class { complete = false; naturalWidth = 0; constructor() { images.push(this); } };
globalThis.localStorage = { setItem() {} };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { LevelEditor } = await server.ssrLoadModule('/src/ui/editor.ts');
const { createEnemy, enemyHeight, enemyX, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { FILLER_SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/filler-skyline.ts');
const { NEON_STREET_PROP_IMAGES } = await server.ssrLoadModule('/src/render/neon-street-props.ts');
const { SKYLINE_IMAGES } = await server.ssrLoadModule('/src/render/barcode.ts');
const { ASSET_STATS, applyAssetStats, loadDefaultAssetStats } = await server.ssrLoadModule('/src/asset-stats.ts');
const { parseLevel, loadDefaultLevel } = await server.ssrLoadModule('/src/level.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { drawGame } = await server.ssrLoadModule('/src/render/screens.ts');
const { createState, spawnTime } = await server.ssrLoadModule('/src/state.ts');
const { TOMATO_TRAIN, TOMATO_TRAIN_WAIT } = await server.ssrLoadModule('/src/schedule.ts');
const { GROUND, barT } = await server.ssrLoadModule('/src/config.ts');
const { scrollAt, STATION_ROOF_PARALLAX } = await server.ssrLoadModule('/src/timeline.ts');

function pointer(x, y, pointerId = 1) {
  return { clientX: x, clientY: y, pointerId, button: 0, preventDefault() {} };
}

test('Trafikanten can be placed, dragged, saved and rendered in the editor and game', () => {
  const t = barT(34), editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [], s: { lastT: t, bgx: scrollAt(t), p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: 'neon_trafikanten', showOutlines: false,
  });
  editor.pointerDown(pointer(160, GROUND - 62));
  const event = editor.game.level[0];
  assert.equal(event.type, 'neon_trafikanten');
  assert.equal(event.y, 0);
  assert.equal(editor.hit(160, GROUND - 62), event);
  editor.pointerDown(pointer(160, GROUND - 62));
  editor.pointerMove(pointer(200, GROUND - 62));
  editor.finishDrag(pointer(200, GROUND - 62), false);
  assert.ok(Math.abs(enemyX(createEnemy(event), t) - 200) < 1e-8);
  assert.equal(parseLevel(JSON.parse(JSON.stringify([event])))[0].type, event.type);
  const { sprite, glow, front } = NEON_STREET_PROP_IMAGES.neon_trafikanten;
  for (const image of [sprite, glow, front]) {
    image.complete = true;
    image.naturalWidth = 1;
  }
  calls.length = 0;
  editor.draw();
  assert.deepEqual(calls.filter(image => [sprite, glow, front].includes(image)), [glow, sprite, front]);
  const game = new Game({ sfx() {} });
  game.s = createState([event]);
  game.s.enemies = [createEnemy(event)];
  calls.length = 0;
  drawGame(game, t, false);
  assert.deepEqual(calls.filter(image => [sprite, glow, front].includes(image)), [glow, sprite, front]);
});

test('burning trams retain their original placements and background parallax', () => {
  const trams = loadDefaultLevel().filter(event => event.type === 'burning_tram');
  assert.equal(trams.length, 2);
  const placements = [
    { x: 160, scroll: scrollAt(barT(59.5)) },
    { x: 278.6606800099508, scroll: 18752.005171450775 },
  ];
  for (const [index, { x, scroll }] of placements.entries()) {
    const event = trams[index];
    assert.equal(event.burningPhase ?? 0, index);
    for (const t of [event.arr - 2, event.arr, event.arr + 2, barT(66)]) {
      const expected = x - (scrollAt(t) - scroll) * 0.7;
      assert.ok(Math.abs(enemyX(createEnemy(event), t) - expected) < 1e-8);
    }
    assert.deepEqual(parseLevel(JSON.parse(JSON.stringify([event])))[0], event);
  }
  assert.throws(() => parseLevel([{ type: 'burning_tram', arr: 60 }]));
  assert.throws(() => parseLevel([{ ...trams[0], y: -1 }]));
});

test('burning tram can be placed, dragged, cancelled and rendered as harmless scenery', () => {
  const t = barT(59.5);
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [], s: { lastT: t, bgx: scrollAt(t), p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: 'burning_tram', showOutlines: true,
  });
  editor.pointerDown(pointer(160, 129));
  const event = editor.game.level[0];
  assert.equal(event.y, 0);
  assert.equal(editor.hit(160, 129), event);
  editor.pointerDown(pointer(160, 129));
  editor.pointerMove(pointer(200, 119));
  editor.finishDrag(pointer(200, 119), false);
  assert.equal(event.anchorX, 200);
  assert.equal(event.y, 10);
  assert.equal(enemyX(createEnemy(event), t), 200);
  const before = { ...event };
  editor.pointerDown(pointer(200, 119));
  editor.pointerMove(pointer(220, 119));
  editor.finishDrag(pointer(220, 119), true);
  assert.deepEqual(event, before);
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify([event])))[0].anchorX, 200);

  for (const image of images.filter(image => image.src?.includes('tram-tokyo-burning') || image.src?.endsWith('/sprites/fire.png'))) {
    image.complete = true;
    image.naturalWidth = 1;
  }
  calls.length = 0;
  editor.draw();
  for (const suffix of ['tram-tokyo-burning.png', 'tram-tokyo-burning-flames.png', 'tram-tokyo-burning-glow.png', 'fire.png'])
    assert.ok(calls.some(image => image.src?.endsWith(suffix)), suffix);

  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s = createState([event]);
  game.s.lastT = t;
  game.s.bgx = scrollAt(t);
  game.s.p.x = 200;
  const hp = game.s.hp, score = game.s.score;
  game.update(t, 0);
  assert.equal(game.s.enemies.length, 1);
  assert.equal(game.s.hp, hp);
  assert.equal(game.s.score, score);
  calls.length = 0;
  drawGame(game, t, false);
  assert.equal(calls.filter(image => image.src?.endsWith('/tram-tokyo-burning.png')).length, 1);
});

test('dragging across a higher-layer item keeps the original item visible and moving', () => {
  const t = 67;
  const filler = { type: 'filler_skyline_1', arr: t };
  filler.arr = eventArrival(filler, t, 80);
  const landmark = { type: 'plaza_skyline', arr: t };
  landmark.arr = eventArrival(landmark, t, 180);
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [filler, landmark], s: { lastT: t, bgx: 0, p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: null, showOutlines: true,
  });

  const fillerImage = FILLER_SKYLINE_IMAGES.filler_skyline_1;
  const landmarkImage = SKYLINE_IMAGES.plaza_skyline.silhouette;
  for (const image of [fillerImage, landmarkImage]) {
    image.complete = true;
    image.naturalWidth = 170;
  }

  editor.pointerDown(pointer(80, 110));
  assert.equal(editor.drag.event, filler);
  editor.pointerMove(pointer(180, 110));
  assert.equal(editor.drag.event, filler);
  assert.equal(editor.hovered, filler);
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 180) < 1e-8);
  calls.length = 0;
  editor.draw();
  assert.ok(calls.indexOf(landmarkImage) >= 0);
  assert.ok(calls.indexOf(fillerImage) > calls.indexOf(landmarkImage));

  editor.pointerMove(pointer(230, 115));
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 230) < 1e-8);
  assert.equal(filler.y, 0);
  editor.finishDrag(pointer(230, 115), false);
  assert.equal(editor.drag, null);
  assert.equal(captured, false);
  calls.length = 0;
  editor.draw();
  assert.ok(calls.indexOf(fillerImage) < calls.indexOf(landmarkImage));

  const before = { ...filler };
  editor.pointerDown(pointer(230, 115));
  editor.pointerMove(pointer(260, 120));
  assert.ok(Math.abs(enemyX(createEnemy(filler), t) - 260) < 1e-8);
  editor.finishDrag(pointer(260, 120), true);
  assert.deepEqual(filler, before);
  assert.equal(editor.position({ type: 'filler_skyline_1', arr: t }, 100, 160), false);
});

test('dashboard speed tuning survives repeated drags without compounding or changing parallax', () => {
  const t = 60;
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, { game: { s: { lastT: t } }, status: { textContent: '' } });
  try {
    for (const kind of ['thug', 'filler_skyline_1', 'neon_highrise_1', 'tram']) {
      const event = { type: kind, arr: t };
      ASSET_STATS[kind].speed += 60;
      const initialSpeed = createEnemy(event).rel;
      for (const x of [110, 180, 220, 140]) {
        assert.equal(editor.position(event, x, 150), true);
        assert.ok(Math.abs(enemyX(createEnemy(event), t) - x) < 1e-8, kind);
        assert.equal(createEnemy(event).rel, initialSpeed, kind);
      }
    }
  } finally { applyAssetStats(loadDefaultAssetStats()); }
});

test('placed tomato train follows canopy scroll when played, dragged and saved', () => {
  const t = 60;
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [], s: { lastT: t, bgx: scrollAt(t), p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: 'tomato_train', showOutlines: true,
  });
  editor.pointerDown(pointer(160, 110));
  const event = editor.game.level[0];
  assert.equal(event.trainX, 160);
  const x = time => enemyX(createEnemy(event), time);
  for (const time of [0, t - 10, t, t + 2, t + 4, t + 100])
    assert.ok(Math.abs(x(time) - (160 - (scrollAt(time) - scrollAt(t)) * STATION_ROOF_PARALLAX)) < 1e-8);
  assert.ok(spawnTime(event) < t);
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify([event])))[0], parseLevel([event])[0]);
  assert.throws(() => parseLevel([{ type: 'tomato_train', arr: 60 }]));
  assert.throws(() => parseLevel([{ ...event, y: -1 }]));
  const legacy = { ...event, departAt: t + 3 };
  delete legacy.trainWait;
  delete legacy.trainX;
  delete legacy.trainScroll;
  const migrated = parseLevel([legacy])[0];
  assert.equal(migrated.departAt, t + 2);
  assert.equal(migrated.trainWait, 2);
  assert.ok(Math.abs(enemyX(createEnemy(migrated), t) - 160) < 1e-8);
  assert.equal(parseLevel([migrated])[0].departAt, t + 2);

  editor.game.s.lastT = t + TOMATO_TRAIN_WAIT + 0.5;
  editor.game.s.bgx = scrollAt(editor.game.s.lastT);
  assert.equal(editor.position(event, 200, 150), true);
  assert.ok(Math.abs(x(editor.game.s.lastT) - 200) < 1e-8);
  assert.equal(event.departAt, t + TOMATO_TRAIN_WAIT);
  assert.ok(Math.abs(x(editor.game.s.lastT + 1) - (200 - (scrollAt(editor.game.s.lastT + 1) - editor.game.s.bgx) * STATION_ROOF_PARALLAX)) < 1e-8);

  for (const image of images.filter(image => image.src?.includes('local-train-tomato-soup'))) {
    image.complete = true;
    image.naturalWidth = 1;
  }
  calls.length = 0;
  editor.draw();
  const trainImages = calls.filter(image => image.src?.includes('local-train-tomato-soup')).map(image => image.src.split('/').pop());
  assert.ok(trainImages.includes('local-train-tomato-soup.png'));
  assert.ok(trainImages.includes('local-train-tomato-soup-glow.png'));
  assert.ok(trainImages.includes('local-train-tomato-soup-light.png'));
});

test('tomato train follows the canopy without damaging the player or despawning', () => {
  const t = 60;
  const event = { type: 'tomato_train', arr: t, departAt: t + TOMATO_TRAIN_WAIT, rel: 165, y: 0 };
  event.arr = eventArrival(event, t, 80);
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s = createState([event]);
  game.s.lastT = t;
  const hp = game.s.hp;
  game.update(t, 0);
  assert.equal(game.s.enemies.length, 1);
  assert.equal(game.s.hp, hp);
  assert.equal(game.s.score, 0);
  game.update(t + 30, 0);
  assert.equal(game.s.enemies.length, 1);
  assert.ok(Math.abs(enemyX(game.s.enemies[0], t + 30, scrollAt(t)) - 80) < 1e-8);

  event.arr = eventArrival(event, t, 1000);
  assert.ok(spawnTime(event) <= t);
  game.s = createState([event]);
  game.s.lastT = t;
  game.update(t, 0);
  assert.equal(game.s.enemies.length, 1);
  game.update(t + 30, 0);
  assert.ok(Math.abs(enemyX(game.s.enemies[0], t + 30, scrollAt(t)) - 1000) < 1e-8);
});

test('placed tomato train aligns with the station train and remains draggable at its visible height', () => {
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game: { mode: 'editor', level: [], s: { lastT: 60, bgx: scrollAt(60), p: {} } },
    panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: 'tomato_train', showOutlines: true,
  });
  const top = Math.round(GROUND + 8.75) - TOMATO_TRAIN.h;
  editor.pointerDown(pointer(160, GROUND + 8.75 - TOMATO_TRAIN.h / 2));
  const event = editor.game.level[0];
  assert.equal(event.y, 0);
  assert.equal(Math.round(GROUND - enemyHeight(createEnemy(event), 60)) - TOMATO_TRAIN.h, top);
  assert.equal(editor.hit(160, top + 1), event);
  editor.pointerDown(pointer(160, top + 1));
  editor.pointerMove(pointer(180, top + 1));
  editor.finishDrag(pointer(180, top + 1), false);
  assert.equal(event.y, 0);
  assert.ok(Math.abs(enemyX(createEnemy(event), 60) - 180) < 1e-8);
});
