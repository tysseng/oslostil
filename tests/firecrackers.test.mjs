import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const labels = [];
const gradient = { addColorStop() {} };
const context = new Proxy({
  globalCompositeOperation: 'source-over',
  canvas: { width: 1280, height: 720 },
  getTransform: () => ({ a: 4, d: 4, e: 0, f: 0 }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createConicGradient: () => gradient,
  fillText(label, x, y) { labels.push({ label, x, y }); },
  setTransform() {},
  save() { this.savedBlend = this.globalCompositeOperation; },
  restore() { this.globalCompositeOperation = this.savedBlend; },
  drawImage(image, ...args) { calls.push({ image, args, blend: this.globalCompositeOperation }); },
}, {
  get(target, key) { return key in target ? target[key] : () => {}; },
});
const canvas = {
  offsetWidth: 320, offsetHeight: 180, clientWidth: 320, clientHeight: 180, clientLeft: 0, clientTop: 0,
  getContext: () => context,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 180 }),
  focus() {},
};
globalThis.document = { getElementById: () => canvas, createElement: () => ({ getContext: () => context }) };
globalThis.localStorage = { setItem() {} };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { createEnemy, enemyX, eventArrival } = await server.ssrLoadModule('/src/state.ts');
const { GROUND, PX, BAR, barT } = await server.ssrLoadModule('/src/config.ts');
const { BOSS_AT, bossX, sectionAt } = await server.ssrLoadModule('/src/timeline.ts');
const { ASSET_KINDS, ASSET_STATS, assetGroup } = await server.ssrLoadModule('/src/asset-stats.ts');
const { parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { FIRECRACKERS, FIRECRACKER_SHEET, FIRECRACKER_LIGHT_SHEET, drawFirecracker } = await server.ssrLoadModule('/src/firecrackers.ts');
const { drawEnemy } = await server.ssrLoadModule('/src/render/sprites.ts');
const { drawGame } = await server.ssrLoadModule('/src/render/screens.ts');
const { LevelEditor } = await server.ssrLoadModule('/src/ui/editor.ts');
for (const image of [FIRECRACKER_SHEET, FIRECRACKER_LIGHT_SHEET]) {
  image.complete = true;
  image.naturalWidth = 1;
}
const audio = { sfx() {}, play() {}, pause() {} };
const projectile = (x, y, firecracker = true) => ({ x, y, vx: 300, vy: 0, a: 0, ninja: false, firecracker });
const key = (game, code) => {
  game.keyDown({ code, preventDefault() {} });
  game.keyUp({ code });
};
function gameAt(t = 5) {
  const game = new Game(audio, false);
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = t;
  return game;
}

test('firecracker is a placeable pickable asset with separate collected ammo', () => {
  assert.ok(ASSET_KINDS.includes('firecracker'));
  assert.equal(assetGroup('firecracker'), 'Pickable assets');
  const event = { type: 'firecracker', arr: 5, y: 0 };
  assert.equal(parseLevel([event])[0].type, 'firecracker');
  const game = gameAt();
  game.s.ammo = 7;
  game.s.enemies = [createEnemy(event)];
  game.update(5, 0);
  assert.equal(game.s.firecrackers, ASSET_STATS.firecracker.ammo);
  assert.equal(game.s.ammo, 7);
  assert.equal(game.s.tickets, 0);
  assert.equal(game.s.enemies[0].dead, true);
  game.update(5, 0);
  assert.equal(game.s.firecrackers, ASSET_STATS.firecracker.ammo);
});

test('editor placement survives saving, renders the pickup, and HUD shows fireable ammo in the top row', () => {
  const game = gameAt();
  game.mode = 'editor';
  game.level = [];
  const editor = Object.create(LevelEditor.prototype);
  Object.assign(editor, {
    game, panel: { querySelector: () => ({ hidden: false }) },
    hopInput: { value: '' }, status: { textContent: '' },
    cameraY: 0, drag: null, hovered: null, selected: 'firecracker', showOutlines: false,
  });
  editor.pointerDown({ clientX: 160, clientY: GROUND - 30, pointerId: 1, button: 0, preventDefault() {} });
  assert.equal(game.level.length, 1);
  const event = parseLevel(JSON.parse(JSON.stringify(game.level)))[0];
  assert.equal(event.type, 'firecracker');
  calls.length = 0;
  editor.draw();
  assert.ok(calls.some(call => call.image === FIRECRACKER_SHEET
    && call.args[1] === FIRECRACKERS.sprites.firecracker.row * FIRECRACKERS.cell[1]));
  game.s.firecrackers = 2;
  calls.length = 0;
  labels.length = 0;
  drawGame(game, 5, false);
  assert.ok(labels.some(({ label, y }) => label === 'V ×2' && y < 14));
  assert.ok(calls.some(call => call.image === FIRECRACKER_SHEET && call.args[1] === FIRECRACKERS.sprites.firecracker.row * FIRECRACKERS.cell[1]
    && call.args.at(-1) === FIRECRACKERS.cell[1] / 2));
});

test('V/L fire one cracker without ticket ammo, respect cooldown and reset on seek', () => {
  const game = gameAt();
  key(game, 'KeyV');
  assert.equal(game.s.stars.length, 0);
  assert.equal(game.s.pops.at(-1).txt, 'TOM!');
  game.s.p.star = 0;
  game.s.firecrackers = 2;
  key(game, 'KeyV');
  assert.equal(game.s.firecrackers, 1);
  assert.equal(game.s.ammo, 0);
  assert.equal(game.s.stars.length, 1);
  assert.equal(game.s.stars[0].firecracker, true);
  key(game, 'KeyL');
  assert.equal(game.s.firecrackers, 1);
  game.update(5.31, 0.31);
  key(game, 'KeyL');
  assert.equal(game.s.firecrackers, 0);
  assert.equal(game.s.stars.length, 2);
  game.s.p.star = 0;
  key(game, 'KeyV');
  assert.equal(game.s.stars.length, 2);
  game.seek(5);
  assert.equal(game.s.firecrackers, 0);
  assert.deepEqual(game.s.firecrackerBlasts, []);
});

test('a fast firecracker defeats an enemy once and plays a finite explosion at impact', () => {
  const game = gameAt();
  const event = { type: 'bot', arr: 5, y: 0 };
  event.arr = eventArrival(event, 5, PX + 60);
  const enemy = createEnemy(event);
  game.s.enemies = [enemy];
  game.s.stars = [projectile(PX + 10, GROUND - 10)];
  game.update(5, 0.4);
  assert.equal(enemy.dead, true);
  assert.equal(game.s.kills, 1);
  assert.equal(game.s.stars.length, 0);
  assert.equal(game.s.firecrackerBlasts.length, 1);
  const blast = game.s.firecrackerBlasts[0];
  assert.ok(blast.x > PX + 10 && blast.x < PX + 60);
  assert.equal(blast.y, GROUND - 10);
  assert.equal(blast.age, 0);
  const duration = FIRECRACKERS.sprites.firecracker_blow.frames / FIRECRACKERS.sprites.firecracker_blow.fps;
  game.update(5 + duration, duration);
  assert.equal(game.s.firecrackerBlasts.length, 0);
  assert.equal(game.s.kills, 1);
});

test('Kaos-trikken takes exactly three normal shots of damage per firecracker', () => {
  const t = BOSS_AT + BAR;
  const game = gameAt(t);
  const hit = firecracker => {
    game.s.stars = [projectile(bossX(t), GROUND - 50, firecracker)];
    game.update(t, 0);
  };
  hit(false);
  const normalDamage = game.s.boss.max - game.s.boss.hp;
  hit(true);
  assert.equal(game.s.boss.max - normalDamage - game.s.boss.hp, normalDamage * 3);
  assert.equal(game.s.firecrackerBlasts.length, 1);
  game.s.boss.hp = 1;
  game.s.stars = [projectile(bossX(t), GROUND - 50), projectile(bossX(t), GROUND - 50)];
  const score = game.s.score;
  game.update(t, 0);
  assert.equal(game.s.boss.hp, 0);
  assert.equal(game.s.score - score, 30 + 1000);
});

test('explosions keep pace with foreground objects across a section speed change', () => {
  const boundary = barT(34);
  const t = boundary - 0.1, dt = 0.2;
  assert.notEqual(sectionAt(t).speed, sectionAt(t + dt).speed);
  const game = gameAt(t);
  const event = { type: 'bot', arr: t, y: 0 };
  game.s.enemies = [createEnemy(event)];
  const foreground = createEnemy({ type: 'firecracker', arr: t, y: 0 });
  game.s.stars = [projectile(PX, GROUND - 10)];
  game.update(t, 0);
  const blast = game.s.firecrackerBlasts[0];
  assert.ok(blast);
  const offset = blast.x - enemyX(foreground, t);
  const y = blast.y;
  game.update(t + dt, dt);
  assert.ok(Math.abs(blast.x - enemyX(foreground, t + dt) - offset) < 1e-8);
  assert.equal(blast.y, y);
  assert.equal(blast.age, dt);
});

test('thrown and explosion frames use sprite anchors and matching screen-blended lights', () => {
  for (const [kind, anchor] of [['firecracker_throw', FIRECRACKERS.spin], ['firecracker_blow', FIRECRACKERS.blast]]) {
    calls.length = 0;
    drawFirecracker(kind, 100, 80, 3 / 16);
    const row = FIRECRACKERS.sprites[kind].row;
    const [w, h] = FIRECRACKERS.cell;
    const args = [3 * w, row * h, w, h, 100 - anchor[0], 80 - anchor[1], w, h];
    assert.deepEqual(calls, [
      { image: FIRECRACKER_SHEET, args, blend: 'source-over' },
      { image: FIRECRACKER_LIGHT_SHEET, args, blend: 'screen' },
    ]);
    assert.equal(context.globalCompositeOperation, 'source-over');
  }
  calls.length = 0;
  drawFirecracker('firecracker_blow', 100, 80, 0.5);
  assert.equal(calls.length, 0);
  drawFirecracker('firecracker_throw', 100, 80, 0.5);
  assert.equal(calls[0].args[0], 0);
});

test('pickable firecrackers bob vertically with the unlit sprite', () => {
  const enemy = createEnemy({ type: 'firecracker', arr: 5, y: 0 });
  const sprite = FIRECRACKERS.sprites.firecracker;
  const [w, h] = FIRECRACKERS.cell;
  for (const [t, offset] of [[0, 0], [Math.PI / 8, 2], [Math.PI / 4, 0], [3 * Math.PI / 8, -2], [Math.PI / 2, 0]]) {
    calls.length = 0;
    drawEnemy(enemy, 100, t);
    assert.deepEqual(calls, [{
      image: FIRECRACKER_SHEET,
      args: [0, sprite.row * h, w, h, 100 - w / 2, GROUND - h + offset, w, h],
      blend: 'source-over',
    }]);
  }
});
