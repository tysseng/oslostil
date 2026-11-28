import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

globalThis.document = { getElementById: () => ({ getContext: () => ({}) }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { DEALERSHIP, FILLER_SKYLINES, HIGHRISES, TYPES, isBackgroundBuilding, itemLayer } =
  await server.ssrLoadModule('/src/schedule.ts');
const { createEnemy, enemyExitX, eventSpeed } = await server.ssrLoadModule('/src/state.ts');
const { sectionAt } = await server.ssrLoadModule('/src/timeline.ts');
const { GROUND, PX, barT } = await server.ssrLoadModule('/src/config.ts');
const { loadDefaultLevel } = await server.ssrLoadModule('/src/level.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');

test('downsized dealership shares the HQ rendering layer and parallax', () => {
  const speed = sectionAt(60).speed;
  assert.deepEqual([DEALERSHIP.w, DEALERSHIP.h], [132, 45]);
  assert.equal('top' in DEALERSHIP, false);
  assert.equal(itemLayer('neon_dealership'), itemLayer('neon_highrise_1'));
  assert.equal(createEnemy({ type: 'neon_dealership', arr: 60 }).rel, speed * 0.35);
  assert.equal(createEnemy({ type: 'neon_dealership', arr: 60, rel: speed * 0.75 }).rel, speed * 0.35);
  assert.equal(createEnemy({ type: 'neon_dealership', arr: 60, rel: speed * 0.35 }).rel, speed * 0.35);
});

test('filler skylines are editor-placeable behind landmark skylines at 10% parallax', () => {
  for (const [kind, asset] of Object.entries(FILLER_SKYLINES)) {
    assert.equal(isBackgroundBuilding(kind), true);
    assert.deepEqual([TYPES[kind].w, TYPES[kind].h], [asset.w, asset.h]);
    assert.equal(TYPES[kind].solid, true);
    assert.equal(asset.parallax, 0.1);
    assert.equal(asset.layer, 'behind landmark skylines');
    assert.equal(itemLayer(kind), -4);
    assert.ok(itemLayer(kind) < itemLayer('barcode_skyline'));
    assert.equal(eventSpeed({ type: kind, arr: 60 }), sectionAt(60).speed * 0.1);
    assert.equal(enemyExitX({ type: kind, arr: 60 }), -asset.w / 2);
  }
});

test('default level fills the Neon horizon with all three filler skyline assets', () => {
  const fillers = loadDefaultLevel().filter(event => event.type.startsWith('filler_skyline_'));
  assert.deepEqual(fillers.map(({ type }) => type), [
    'filler_skyline_1',
    'filler_skyline_2',
    'filler_skyline_3',
    'filler_skyline_1',
  ]);
  for (const [i, offset] of [-1, 15, 31, 47].entries()) {
    assert.ok(Math.abs(fillers[i].arr - (barT(34) + offset)) < 1e-9);
  }
});

test('landmark skyline retains its established 15% parallax', () => {
  assert.equal(eventSpeed({ type: 'barcode_skyline', arr: 60 }), sectionAt(60).speed * 0.15);
  assert.ok(itemLayer('barcode_skyline') < itemLayer('neon_highrise_1'));
  assert.ok(HIGHRISES.neon_highrise_1.w > 0);
});

test('player cannot land on the dealership fascia', () => {
  const game = new Game({ sfx() {} });
  game.s.enemies = [createEnemy({ type: 'neon_dealership', arr: 60 })];
  game.s.lastT = 60;
  game.s.p.x = PX;
  game.s.p.y = GROUND - 32;
  game.s.p.vy = 0;
  game.props(60, 60, game.s.p.y);
  assert.equal(game.s.p.propRide, undefined);
  assert.equal(game.s.p.y, GROUND - 32);
});
