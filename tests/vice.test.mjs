import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const context = {
  setTransform() {}, save() {}, restore() {},
  drawImage(image, ...args) { calls.push({ image, args, blend: this.globalCompositeOperation, smoothing: this.imageSmoothingEnabled }); },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { VICE, TYPES } = await server.ssrLoadModule('/src/schedule.ts');
const { createEnemy, createState, enemyX, enemyHeight, eventArrival, eventSpeed } = await server.ssrLoadModule('/src/state.ts');
const { updateVice, viceColumn } = await server.ssrLoadModule('/src/vice.ts');
const { VICE_IMAGES, SCOOTER_LIGHT } = await server.ssrLoadModule('/src/render/vice.ts');
const { drawEnemy, drawLampLight } = await server.ssrLoadModule('/src/render/sprites.ts');
const { parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { GROUND, PX } = await server.ssrLoadModule('/src/config.ts');

function setup(distance = 110) {
  const s = createState([]);
  s.lastT = 60;
  const event = { type: 'vice_thrower', arr: 60 };
  const e = createEnemy({ ...event, arr: eventArrival(event, 60, PX + distance) });
  s.enemies = [e];
  return { s, e };
}

test('all vice assets are placeable, use metadata hitboxes, and scooter is faster than walkers', () => {
  for (const [kind, sp] of Object.entries(VICE)) {
    const event = { type: kind, arr: 60, y: TYPES[kind].y };
    assert.equal(parseLevel([event])[0].type, kind);
    assert.deepEqual([TYPES[kind].w, TYPES[kind].h], [sp.w, sp.h]);
    const moved = { ...event, arr: eventArrival(event, 60, 200) };
    assert.ok(Math.abs(enemyX(createEnemy(moved), 60) - 200) < 1e-8);
    const png = readFileSync(new URL(`../assets/sprites/${sp.file}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), sp.cell[0] * (kind === 'vice_thrower' ? 13 : kind === 'vice_scooter' ? 4 : 8));
    assert.equal(png.readUInt32BE(20), sp.cell[1]);
  }
  for (const kind of ['vice_thrower', 'thug', 'punk', 'adult']) {
    assert.ok(eventSpeed({ type: 'vice_scooter', arr: 60 }) > eventSpeed({ type: kind, arr: 60 }));
  }
});

test('throw stops movement, releases once exactly on column 8, aims at player and resumes empty-handed', () => {
  const { s, e } = setup();
  updateVice(s, 60);
  assert.equal(viceColumn(e.type, e, 60), 6);
  updateVice(s, 60.125);
  assert.equal(viceColumn(e.type, e, 60.125), 7);
  assert.equal(s.enemies.length, 1);
  updateVice(s, 60.25);
  assert.equal(viceColumn(e.type, e, 60.25), 8);
  const shot = s.enemies[1];
  assert.equal(shot.type, 'suitcase_fly');
  assert.equal(enemyX(e, 60.25), e.vice.x);
  assert.equal(enemyX(shot, 60.25), e.vice.x - 18);
  assert.equal(GROUND - enemyHeight(shot, 60.25) - VICE.suitcase_fly.h / 2, GROUND - 23);
  assert.ok(shot.flight.vx < 0);
  const arrival = (s.p.x - shot.flight.x) / shot.flight.vx;
  const cy = GROUND - enemyHeight(shot, shot.flight.at + arrival) - VICE.suitcase_fly.h / 2;
  assert.ok(Math.abs(cy - (s.p.y - 12)) < 1e-8);
  updateVice(s, 60.375);
  assert.equal(viceColumn(e.type, e, 60.375), 9);
  assert.equal(s.enemies.length, 2);
  assert.ok(enemyX(e, 60.475) < e.vice.x);
});

test('throw begins at the longer 180 px range with a flatter arc that still reaches the player', () => {
  const { s, e } = setup(180);
  s.p.x = enemyX(e, 60) - 180;
  updateVice(s, 60);
  assert.ok(e.vice);
  updateVice(s, 60.25);
  const shot = s.enemies[1], flight = shot.flight;
  const arrival = (s.p.x - flight.x) / flight.vx;
  assert.ok(arrival <= 0.5);
  const rise = flight.vy < 0 ? flight.vy ** 2 / (2 * 900) : 0;
  assert.ok(rise < 20, `arc rises ${rise} px above release`);
  const cy = GROUND - enemyHeight(shot, flight.at + arrival) - VICE.suitcase_fly.h / 2;
  assert.ok(Math.abs(cy - (s.p.y - 12)) < 1e-8);
});

test('throw is not triggered for distant, passed, dead or underground player', () => {
  for (const distance of [181, -30]) {
    const { s, e } = setup(distance);
    updateVice(s, 60);
    assert.equal(e.vice, undefined);
  }
  const { s, e } = setup();
  s.down = 1;
  updateVice(s, 60);
  assert.equal(e.vice, undefined);
  s.down = 0;
  s.valkyrien.phase = 'underground';
  updateVice(s, 60);
  assert.equal(e.vice, undefined);
});

test('large time steps still release exactly one case and landed/offscreen cases are removed', () => {
  const { s, e } = setup();
  updateVice(s, 60);
  updateVice(s, 60.5);
  assert.equal(s.enemies.length, 2);
  assert.equal(s.enemies[1].flight.at, 60.25);
  assert.ok(viceColumn(e.type, e, 60.5) >= 9);
  updateVice(s, 62);
  assert.equal(s.enemies.length, 2);
  assert.equal(s.enemies[1].gone, true);
  const standalone = createEnemy({ type: 'suitcase_fly', arr: 60, y: 40 });
  s.enemies = [standalone];
  updateVice(s, 60);
  assert.ok(standalone.flight);
  updateVice(s, 62);
  assert.equal(standalone.gone, true);
});

test('tickets can shoot a flying case and the case damages on contact', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const shot = () => {
    const e = createEnemy({ type: 'suitcase_fly', arr: 60, y: 8 });
    e.flight = { x: PX, y: GROUND - 8, vx: -100, vy: -120, at: 60, floor: GROUND };
    return e;
  };
  const e = shot();
  game.s.enemies = [e];
  game.s.stars = [{ x: PX, y: GROUND - 14, vx: 300, vy: 0, a: 0, ninja: false }];
  game.update(60, 0);
  assert.equal(e.dead, true);
  assert.equal(game.s.stars[0].gone, true);
  game.s.enemies = [shot()];
  game.s.stars = [];
  const hp = game.s.hp;
  game.update(60, 0);
  assert.ok(game.s.hp < hp);
});

test('flying cases can be sliced, damage on unarmed contact, and defeated throwers never release a case', () => {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = 60;
  const shot = () => {
    const e = createEnemy({ type: 'suitcase_fly', arr: 60, y: 20 });
    e.flight = { x: PX + 8, y: GROUND - 20, vx: -100, vy: 0, at: 60, floor: GROUND };
    return e;
  };
  const sliced = shot();
  game.s.enemies = [sliced];
  game.attack();
  assert.equal(sliced.dead, true);
  const stomped = shot();
  game.s.enemies = [stomped];
  game.s.p.y = GROUND - 35;
  game.s.p.vy = 160;
  const hp = game.s.hp;
  game.update(60.05, 0.05);
  assert.notEqual(stomped.dead, true);
  assert.ok(game.s.hp < hp);
  assert.notEqual(game.s.p.vy, -300);
  const { s, e } = setup();
  updateVice(s, 60);
  e.dead = true;
  updateVice(s, 60.25);
  assert.equal(s.enemies.length, 1);
});

test('sheets draw unmirrored at integer anchors and scooter light matches its column with screen blending', () => {
  for (const image of [...Object.values(VICE_IMAGES), SCOOTER_LIGHT]) {
    image.complete = true;
    image.naturalWidth = 1;
  }
  for (const kind of Object.keys(VICE)) {
    const e = createEnemy({ type: kind, arr: 60, y: 0 });
    calls.length = 0;
    drawEnemy(e, 200.2, 60.125);
    const [w, h] = VICE[kind].cell;
    const top = Math.round(GROUND - (kind === 'vice_thrower' ? 31 : kind === 'suitcase_fly' ? 13.5 : 40));
    assert.deepEqual(calls[0].args.slice(4), [Math.round(200.2 - w / 2), top, w, h]);
    assert.equal(calls[0].smoothing, false);
    if (kind === 'vice_scooter') {
      drawLampLight(e, 200.2, 60.125);
      assert.deepEqual(calls[1].args, [calls[0].args[0] / 112 * 144, 0, 144, 72, calls[0].args[4] - 16, top - 16, 144, 72]);
      assert.equal(calls[1].blend, 'screen');
    }
  }
});
