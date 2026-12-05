import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
const offscreens = [];
const translations = [];
const context = {
  setTransform() {}, save() {}, restore() {}, translate(...args) { translations.push(args); }, scale() {},
  beginPath() {}, rect() {}, clip() {},
  drawImage(image, ...args) { calls.push({ image, args }); },
};
globalThis.document = {
  getElementById: () => ({ getContext: () => context }),
  createElement: () => {
    const draws = [];
    const canvas = { draws, getContext: () => ({
      clearRect(...args) { draws.push({ clear: args }); },
      drawImage(image, ...args) { draws.push({ image, args }); },
    }) };
    offscreens.push(canvas);
    return canvas;
  },
};
globalThis.Image = class { complete = true; naturalWidth = 100; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { BEAT, GROUND, barT } = await server.ssrLoadModule('/src/config.ts');
const { scrollAt } = await server.ssrLoadModule('/src/timeline.ts');
const { ACTORS, ACTOR_MONSTER, KAOS_PARALLAX, KAOS_START, KAOS_END, MONSTER_HP, SINK, SINK_DURATION, cellRect, climbingPose, collapseAt, damageAt, fallingFeet, hitsThrough, monsterPose } = await server.ssrLoadModule('/src/kaos.ts');
const { MONSTER_STATS } = await server.ssrLoadModule('/src/asset-stats.ts');
const { drawKaos, drawKaosDust } = await server.ssrLoadModule('/src/render/kaos.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');

function encounter(actor) {
  for (let t = KAOS_START + 0.13; t < KAOS_END; t += 0.1) {
    const scroll = scrollAt(t), pose = monsterPose(actor, t, scroll);
    const x = pose.x + 24, y = pose.y + 24;
    if (x < 10 || x > 300 || y < 5 || y > GROUND - 5) continue;
    if (ACTORS.some(other => {
      if (other === actor) return false;
      const p = monsterPose(other, t, scroll);
      return x >= p.x + 4 && x <= p.x + 44 && y >= p.y + 1 && y <= p.y + 48;
    })) continue;
    return { t, scroll, x, y };
  }
  throw new Error(`No unobstructed encounter for ${actor}`);
}

function gameAt(t, scroll) {
  const game = new Game({ sfx() {}, play() {} });
  game.mode = 'play';
  game.s.ev = [];
  game.s.lastT = t;
  game.s.bgx = scroll;
  return game;
}

function star(x, y, vx = 300, vy = 0, firecracker = false) {
  return { x, y, vx, vy, a: 0, ninja: true, firecracker };
}

const stars = (x, y, count = MONSTER_HP) => Array.from({ length: count }, () => star(x, y));

test('damage follows beat hits, clamps at three and reproduces identically after seeking', () => {
  assert.equal(hitsThrough(KAOS_START - 0.01).length, 0);
  const first = hitsThrough(KAOS_START);
  assert.equal(first.length, 3);
  for (const hit of first) {
    assert.equal(damageAt(hit.building, hit.at).get(`${hit.col},${hit.row}`), 1);
    assert.equal(climbingPose(hit.actor, hit.at).column, 9);
  }
  const later = damageAt('munch', barT(64));
  assert.ok([...later.values()].some(n => n === 3));
  assert.ok([...later.values()].every(n => n >= 1 && n <= 3));
  damageAt('munch', barT(58));
  assert.deepEqual(damageAt('munch', barT(64)), later);
  assert.deepEqual(cellRect('postgiro', 8, 15), [64, 120, 2, 2]);
  assert.deepEqual(cellRect('radhuset', 15, 12), [120, 96, 5, 2]);
});

test('collapse sinks completely before the dust fades and leaves grounded rubble', () => {
  assert.equal(collapseAt(SINK - BEAT).sink, 0);
  assert.equal(collapseAt(SINK - 0.01).dust, null);
  assert.equal(collapseAt(SINK).dust, 0);
  assert.equal(collapseAt(SINK + 4 / 6 + 0.001).rubble, true);
  assert.equal(collapseAt(SINK + SINK_DURATION).sink, 122);
  assert.equal(collapseAt(SINK + 7 / 6 + 0.001).sink, 122);
  assert.equal(collapseAt(SINK + 7 / 6 + 0.001).dust, 7);
  assert.equal(fallingFeet(SINK + 3), GROUND);
});

test('defeating the ape before the sink saves Postgiro, including its dust and rubble', () => {
  const { t, scroll, x, y } = encounter('ape');
  const game = gameAt(t, scroll);
  game.s.stars = stars(x, y);
  game.update(t, 0);
  const states = game.s.monsters;
  assert.equal(states.ape.defeatedAt, t);
  const saved = { shake: 0, sink: 0, dust: null, rubble: false };
  for (const later of [SINK - BEAT / 2, SINK, SINK + 0.8, KAOS_END - 0.01]) {
    assert.deepEqual(collapseAt(later, states), saved);
  }
  assert.deepEqual(damageAt('postgiro', SINK + 0.8, states), damageAt('postgiro', t));
  calls.length = 0;
  drawKaos(SINK + 0.8, scrollAt(SINK + 0.8), states);
  drawKaosDust(SINK + 0.8, scrollAt(SINK + 0.8), states);
  const building = calls.find(c => c.image.width === 66 && c.image.height === 122);
  assert.ok(building);
  assert.equal(building.args[1], GROUND - 122);
  assert.equal(calls.some(c => c.image.src?.includes('kaos-postgiro-rubble.png')), false);
  assert.equal(calls.some(c => c.image.src?.includes('kaos-dust.png')), false);
});

test('collapse remains time-consistent and cannot be undone after the sink begins', () => {
  const savedDuringShake = { ape: { hp: 0, defeatedAt: SINK - BEAT / 2 } };
  assert.deepEqual(collapseAt(SINK - BEAT * 0.75, savedDuringShake), collapseAt(SINK - BEAT * 0.75));
  assert.deepEqual(collapseAt(SINK, savedDuringShake), { shake: 0, sink: 0, dust: null, rubble: false });
  const savedAtSink = { ape: { hp: 0, defeatedAt: SINK } };
  assert.equal(collapseAt(SINK + 0.8, savedAtSink).sink, 0);
  const tooLate = { ape: { hp: 0, defeatedAt: SINK + 0.01 } };
  assert.deepEqual(collapseAt(SINK + 0.8, tooLate), collapseAt(SINK + 0.8));
  const otherMonster = { munch_kaiju: { hp: 0, defeatedAt: KAOS_START } };
  assert.deepEqual(collapseAt(SINK + 0.8, otherMonster), collapseAt(SINK + 0.8));
});

test('renderer caches cells, restores damage after backward seeks, and draws dust last', () => {
  const draw = t => { calls.length = 0; drawKaos(t, scrollAt(t)); };
  draw(barT(62));
  assert.equal(offscreens.length, 3);
  const initial = offscreens.map(c => c.draws.length);
  draw(barT(62));
  assert.deepEqual(offscreens.map(c => c.draws.length), initial);
  draw(barT(64));
  assert.ok(offscreens.some((c, i) => c.draws.length > initial[i]));
  const beforeSeek = offscreens.map(c => c.draws.length);
  draw(barT(62));
  assert.ok(offscreens.some((c, i) => c.draws.length > beforeSeek[i]));
  draw(SINK + 0.8);
  drawKaosDust(SINK + 0.8, scrollAt(SINK + 0.8));
  const dust = calls.findIndex(c => c.image.src?.includes('kaos-dust.png'));
  const rubble = calls.findIndex(c => c.image.src?.includes('kaos-postgiro-rubble.png'));
  const monster = calls.findLastIndex(c => c.image.src?.includes('kaos-monsters.png'));
  assert.ok(rubble >= 0 && monster > rubble && dust > monster);
  const d = calls[dust].args;
  assert.equal(d[5] + d[7], GROUND + 8);
  draw(KAOS_END);
  assert.equal(calls.length, 0);
});

test('town hall kaiju starts at the left base and climbs without reaching the roof', () => {
  const start = climbingPose('townhall_kaiju', barT(65));
  const middle = climbingPose('townhall_kaiju', barT(67));
  const end = climbingPose('townhall_kaiju', KAOS_END - 0.01);
  assert.equal(start.y + 48, 98);
  assert.ok(start.mirror);
  assert.ok(middle.y < start.y && end.y < middle.y);
  assert.ok(end.y + 48 > 38);
  assert.ok(hitsThrough(barT(68)).some(hit => hit.actor === 'townhall_kaiju' && hit.at >= barT(67)));
  assert.ok(hitsThrough(barT(68)).some(hit => hit.actor === 'munch_kaiju' && hit.at >= barT(67)));
  assert.equal(hitsThrough(barT(68)).some(hit => hit.actor === 'wolf'), false);
});

test('two kaiju and a stationary tower wolf remain through the final wave', () => {
  const poses = [];
  for (const t of [barT(66), barT(68), KAOS_END - 0.01]) {
    calls.length = 0;
    translations.length = 0;
    drawKaos(t, scrollAt(t));
    const monsters = calls.filter(c => c.image.src?.includes('kaos-monsters.png'));
    assert.equal(monsters.length, 4);
    assert.equal(monsters.filter(c => c.args[1] === 0).length, 2);
    const wolf = monsters.find(c => c.args[1] === 96);
    poses.push({ args: wolf.args, translation: translations.at(-1), scroll: scrollAt(t) });
  }
  assert.ok(poses.every(p => p.translation[1] === GROUND - 98 + 9 - 48));
  assert.ok(poses.every(p => p.args[0] === 13 * 48 || p.args[0] === 14 * 48));
  assert.ok(Math.abs((poses[0].translation[0] - poses[2].translation[0]) - (poses[2].scroll - poses[0].scroll) * 0.35) < 2);
});

test('each monster is defeated after MONSTER_HP projectiles and awards points only once', () => {
  for (const actor of ACTORS) {
    const { t, scroll, x, y } = encounter(actor);
    const game = gameAt(t, scroll);
    game.s.stars = stars(x, y, MONSTER_HP - 1);
    game.update(t, 0);
    assert.equal(game.s.monsters[actor].hp, 1, actor);
    assert.equal(game.s.monsters[actor].defeatedAt, undefined, actor);
    assert.equal(game.s.kills, 0, actor);
    assert.equal(game.s.score, 0, actor);
    const projectile = star(x, y);
    game.s.stars = [projectile];
    game.update(t, 0);
    assert.equal(projectile.gone, true, actor);
    assert.equal(game.s.monsters[actor].hp, 0, actor);
    assert.equal(game.s.kills, 1, actor);
    assert.equal(game.s.score, MONSTER_STATS[ACTOR_MONSTER[actor]].points, actor);
    assert.match(game.s.pops.at(-1).txt, new RegExp(`\\+${game.s.score}$`), actor);
    assert.equal(game.s.monsters[actor].defeatedAt, t);
    const score = game.s.score;
    game.s.stars = [star(x, y)];
    game.update(t, 0);
    assert.equal(game.s.score, score, actor);
    assert.equal(game.s.kills, 1, actor);
  }
});

test('a firecracker deals triple damage to rampage monsters', () => {
  const { t, scroll, x, y } = encounter('wolf');
  const game = gameAt(t, scroll);
  game.s.monsters.wolf = { hp: 4 };
  game.s.stars = [star(x, y, 300, 0, true)];
  game.update(t, 0);
  assert.equal(game.s.monsters.wolf.hp, 1);
  assert.equal(game.s.monsters.wolf.defeatedAt, undefined);
  assert.equal(game.s.firecrackerBlasts.length, 1);
  game.s.stars = [star(x, y, 300, 0, true)];
  game.update(t, 0);
  assert.equal(game.s.monsters.wolf.hp, 0);
  assert.equal(game.s.monsters.wolf.defeatedAt, t);
  assert.equal(game.s.kills, 1);
});

test('rampage firecracker impacts scroll with the building layer, even after a kill', () => {
  for (const hp of [4, 3]) {
    const { t, scroll, x, y } = encounter('wolf');
    const game = gameAt(t, scroll);
    game.s.monsters.wolf = { hp };
    game.s.stars = [star(x, y, 300, 0, true)];
    game.update(t, 0);
    const blast = game.s.firecrackerBlasts[0];
    assert.ok(blast);
    assert.equal(game.s.monsters.wolf.hp, hp - 3);
    const initialX = blast.x, initialY = blast.y, initialScroll = game.s.bgx;
    const initialPose = monsterPose('wolf', t, initialScroll);
    const dt = 0.1, next = t + dt;
    game.update(next, dt);
    const scrollDelta = game.s.bgx - initialScroll;
    assert.ok(Math.abs(blast.x - (initialX - scrollDelta * KAOS_PARALLAX)) < 1e-8);
    assert.ok(Math.abs((blast.x - initialX) - (monsterPose('wolf', next, game.s.bgx).x - initialPose.x)) <= 1);
    assert.equal(blast.y, initialY);
    assert.equal(blast.age, dt);
    game.update(next + 0.5, 0.5);
    assert.equal(game.s.firecrackerBlasts.length, 0);
  }
});

test('monster kill points are configurable and the award popup shows the actual score', () => {
  const { t, scroll, x, y } = encounter('wolf');
  const game = gameAt(t, scroll);
  MONSTER_STATS.wolf.points = 4321;
  game.s.stars = stars(x, y);
  game.update(t, 0);
  assert.equal(game.s.score, 4321);
  assert.match(game.s.pops.at(-1).txt, new RegExp(`\\+${game.s.score}$`));
  MONSTER_STATS.wolf.points = 1000;
});

test('a powered ticket throw hits a monster with only one of its projectiles', () => {
  const { t, scroll, x, y } = encounter('wolf');
  const game = gameAt(t, scroll);
  game.s.monsters.wolf = { hp: 1 };
  game.s.power = t + 1;
  game.s.ammo = 1;
  game.s.p.x = x - 8;
  game.s.p.y = y + 14;
  game.keyDown({ code: 'KeyC', repeat: false });
  assert.equal(game.s.stars.length, 3);
  assert.equal(game.s.ammo, 0);
  game.update(t, 0);
  assert.equal(game.s.monsters.wolf.hp, 0);
  assert.equal(game.s.kills, 1);
  assert.equal(game.s.stars.filter(projectile => projectile.gone).length, 1);
});

test('swept shots hit moving monsters, including when a projectile exits the screen', () => {
  const { t, scroll, x, y } = encounter('munch_kaiju');
  const game = gameAt(t, scroll);
  game.s.monsters.munch_kaiju = { hp: 1 };
  const projectile = star(x - 70, y, 1000);
  game.s.stars = [projectile];
  game.update(t + 0.4, 0.4);
  assert.equal(projectile.gone, true);
  assert.equal(game.s.monsters.munch_kaiju.hp, 0);
});

test('monster hits are disabled underground and outside the scene, and seeking resets health', () => {
  const { t, scroll, x, y } = encounter('ape');
  const game = gameAt(t, scroll);
  game.s.valkyrien.phase = 'underground';
  game.s.stars = [star(x, y)];
  game.update(t, 0);
  assert.equal(game.s.monsters.ape, undefined);
  game.s.valkyrien.phase = 'surface';
  game.update(t, 0);
  assert.equal(game.s.monsters.ape.hp, MONSTER_HP - 1);
  game.seek(t);
  assert.deepEqual(game.s.monsters, {});
  game.s.ev = [];
  game.s.stars = [star(x, y)];
  game.update(KAOS_END, 0);
  assert.deepEqual(game.s.monsters, {});
});

test('defeated monsters disappear and stop causing new damage without undoing old hits', () => {
  const defeatedAt = barT(61) + 0.1, later = barT(64);
  const states = { munch_kaiju: { hp: 0, defeatedAt } };
  const before = damageAt('munch', defeatedAt);
  assert.deepEqual(damageAt('munch', later, states), before);
  assert.ok(hitsThrough(later, states).every(hit => hit.actor !== 'munch_kaiju' || hit.at <= defeatedAt));
  drawKaos(later, scrollAt(later));
  const draws = offscreens.map(canvas => canvas.draws.length);
  calls.length = 0;
  drawKaos(later, scrollAt(later), states);
  assert.equal(calls.filter(c => c.image.src?.includes('kaos-monsters.png')).length, 3);
  assert.ok(offscreens.some((canvas, index) => canvas.draws.length > draws[index]));
  calls.length = 0;
  drawKaos(later, scrollAt(later));
  assert.equal(calls.filter(c => c.image.src?.includes('kaos-monsters.png')).length, 4);
});
