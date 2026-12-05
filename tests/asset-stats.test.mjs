import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { createServer } from 'vite';

class Element {
  children = [];
  listeners = {};
  attributes = {};
  value = '';
  hidden = false;
  validity = { valid: true };
  append(...children) { this.children.push(...children); }
  prepend(child) {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = this;
    this.children.unshift(child);
  }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(key, listener) { this.listeners[key] = listener; }
  get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); }
  click() { this.listeners.click?.(); }
  remove() {}
}
const storage = new Map();
globalThis.document = { createElement: () => new Element() };
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
globalThis.confirm = () => true;
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { ASSET_KINDS, ASSET_STATS, BOSS_STATS, MONSTER_STATS, applyAssetStats, applyMonsterStats, assetGroup, defaultAssetStats, loadDefaultAssetStats, loadDefaultBossStats, loadDefaultMonsterStats, parseAssetStats, parseAssetStatsDocument, statsDocument } = await server.ssrLoadModule('/src/asset-stats.ts');
const { TYPES, isFlame, isGhost } = await server.ssrLoadModule('/src/schedule.ts');
const { updateGhosts } = await server.ssrLoadModule('/src/ghosts.ts');
const { createEnemy, createState, enemyX, eventArrival, eventSpeed, authoredEventSpeed, spawnTime } = await server.ssrLoadModule('/src/state.ts');
const { Game } = await server.ssrLoadModule('/src/game.ts');
const { AssetDashboard } = await server.ssrLoadModule('/src/ui/asset-dashboard.ts');
const { GROUND, PX, PLAYER_MAX_HP, BAR } = await server.ssrLoadModule('/src/config.ts');
afterEach(() => {
  applyAssetStats(loadDefaultAssetStats());
  applyMonsterStats(loadDefaultMonsterStats());
  Object.assign(BOSS_STATS, loadDefaultBossStats());
  storage.clear();
});

function gameWith(kind, y = TYPES[kind].y) {
  const game = new Game({ sfx() {} });
  game.mode = 'play';
  game.s = createState([]);
  game.s.lastT = 60;
  const enemy = createEnemy({ type: kind, arr: 60, y });
  game.s.enemies = [enemy];
  game.s.p.y = GROUND - y;
  return { game, enemy };
}

test('defaults cover every asset and retain existing rewards, speed and damage', () => {
  assert.deepEqual(Object.keys(ASSET_STATS), ASSET_KINDS);
  for (const kind of ASSET_KINDS) {
    assert.equal(ASSET_STATS[kind].speed, isGhost(kind) ? 65 : TYPES[kind].own, kind);
    assert.equal(eventSpeed({ type: kind, arr: 60 }), authoredEventSpeed({ type: kind, arr: 60 }), kind);
    if (assetGroup(kind) === 'Stationary assets' && !isFlame(kind)) assert.equal(ASSET_STATS[kind].damage, 0, kind);
  }
  assert.equal(ASSET_STATS.thug.points, 120);
  assert.equal(ASSET_STATS.ninja.points, 150);
  assert.equal(ASSET_STATS.adult.points, 200);
  assert.equal(ASSET_STATS.ticket.points, 50);
  assert.equal(ASSET_STATS.neon_heart.points, 200);
  assert.equal(ASSET_STATS.vintage_scale.points, 200);
  assert.equal(ASSET_STATS.tram.damage, PLAYER_MAX_HP);
  for (const kind of ASSET_KINDS.filter(isFlame)) assert.equal(ASSET_STATS[kind].damage, 1, kind);
  assert.equal(ASSET_STATS.terminal.powerSeconds, 8 * BAR);
  assert.equal(BOSS_STATS.points, 1000);
});

test('JSON round trips, inherits missing assets and rejects invalid imports atomically', () => {
  const custom = parseAssetStats({ version: 1, assets: { thug: { speed: 70, points: 456, damage: 2.5 } } });
  assert.deepEqual(custom.thug, { ...defaultAssetStats('thug'), speed: 70, points: 456, damage: 2.5 });
  assert.deepEqual(custom.ticket, defaultAssetStats('ticket'));
  assert.deepEqual(parseAssetStats(JSON.parse(JSON.stringify(statsDocument(custom)))), custom);
  const before = structuredClone(ASSET_STATS);
  for (const bad of [
    null, [], {}, { version: 2, assets: {} }, { version: 1, assets: [] },
    { version: 1, assets: { unknown: {} } }, { version: 1, assets: { thug: { points: 1.5 } } },
    { version: 1, assets: { thug: { speed: -1 } } }, { version: 1, assets: { thug: { speed: Infinity } } },
    { version: 1, assets: { thug: { damage: '2' } } }, { version: 1, assets: { thug: { speed: 501 } } },
    { version: 1, assets: { thug: { hp: 4 } } }, { version: 1, assets: { thug: { ammo: 0.5 } } },
    { version: 1, assets: {}, monsters: { dragon: { points: 100 } } },
    { version: 1, assets: {}, monsters: { wolf: { points: -1 } } },
    { version: 1, assets: {}, monsters: { wolf: { points: 1.5 } } },
    { version: 1, assets: {}, boss: null },
    { version: 1, assets: {}, boss: { points: -1 } },
    { version: 1, assets: {}, boss: { points: 1.5 } },
    { version: 1, assets: {}, boss: { points: 1000001 } },
    { version: 1, assets: {}, boss: { hp: 4 } },
  ]) assert.throws(() => parseAssetStats(bad));
  assert.deepEqual(ASSET_STATS, before);
  assert.equal(parseAssetStatsDocument({ version: 1, assets: {} }).boss.points, 1000);
  assert.equal(parseAssetStatsDocument({ version: 1, assets: {}, boss: {} }).boss.points, 1000);
  const document = parseAssetStatsDocument({ version: 1, assets: {}, boss: { points: 4321 } });
  assert.deepEqual(parseAssetStatsDocument(JSON.parse(JSON.stringify(statsDocument(document.assets, document.monsters, document.boss)))), document);
});

test('speed edits immediately affect default, manual and underground placements and spawn timing', () => {
  for (const event of [
    { type: 'thug', arr: 60 }, { type: 'thug', arr: 60, rel: 160 },
    { type: 'thug', arr: 90, rel: 145, y: -90 },
  ]) {
    applyAssetStats(loadDefaultAssetStats());
    const before = createEnemy(event), entry = spawnTime(event);
    ASSET_STATS.thug.speed += 30;
    const after = createEnemy(event);
    assert.equal(after.rel, before.rel + 30);
    assert.ok(spawnTime(event) > entry);
    assert.equal(enemyX(after, event.arr), PX);
    const positioned = { ...event, arr: eventArrival(event, event.arr, 170) };
    assert.ok(Math.abs(enemyX(createEnemy(positioned), event.arr) - 170) < 1e-8);
    assert.deepEqual(event.rel, event.rel === undefined ? undefined : before.rel);
  }
  ASSET_STATS.blob_hop.speed = 0;
  const event = { type: 'blob_hop', arr: 60, rel: 180 };
  const moved = { ...event, arr: eventArrival(event, 60, 170) };
  assert.ok(Math.abs(enemyX(createEnemy(moved), 60) - 170) < 1e-8);
});

test('live enemies read new kill points and damage without restarting', () => {
  const { game, enemy } = gameWith('thug', 0);
  ASSET_STATS.thug.damage = 2.5;
  game.update(60, 0);
  assert.equal(game.s.hp, PLAYER_MAX_HP - 2.5);
  ASSET_STATS.thug.points = 321;
  game.hitEnemy(enemy, PX, GROUND, 2);
  assert.equal(enemy.dead, true);
  assert.equal(game.s.score, 321);
  assert.equal(game.s.pops.at(-1).txt, '+321');
  const harmless = gameWith('snow', 0);
  ASSET_STATS.snow.damage = 0;
  harmless.game.update(60, 0);
  assert.equal(harmless.game.s.hp, PLAYER_MAX_HP);
  assert.equal(harmless.game.s.inv, 0);
});

test('ghost walking speed controls live pursuit as well as authored drift', () => {
  const s = createState([]);
  s.valkyrien.phase = 'underground';
  s.p.x = PX;
  s.p.y = GROUND + 90;
  const ghost = createEnemy({ type: 'ghost', arr: 90, y: -90 });
  ghost.ghost = { x: PX - 50, base: s.p.y - 8, vx: 0, following: true };
  s.enemies = [ghost];
  ASSET_STATS.ghost.speed = 0;
  updateGhosts(s, 90, 0.1);
  assert.equal(ghost.ghost.vx, 0);
  ASSET_STATS.ghost.speed = 100;
  updateGhosts(s, 90, 0.1);
  assert.ok(ghost.ghost.vx > 0);
});

test('pickup points, healing, ammo and power duration take effect immediately', () => {
  const { game } = gameWith('ticket');
  Object.assign(ASSET_STATS.ticket, { points: 123, ammo: 4, healing: 2, powerSeconds: 3 });
  game.s.hp = 5;
  game.update(60, 0);
  assert.equal(game.s.score, 123);
  assert.equal(game.s.ammo, 4);
  assert.equal(game.s.hp, 7);
  assert.equal(game.s.power, 63);
  assert.equal(game.s.tickets, 1);
  assert.equal(game.s.kills, 0);
  assert.ok(game.s.pops.some(pop => pop.txt === '+123'));
  assert.ok(game.s.pops.every(pop => !pop.txt.includes('TICKET') && pop.txt !== '+4'));
  ASSET_STATS.cocoa.healing = 3;
  ASSET_STATS.cocoa.points = 456;
  game.collectHealth('cocoa', PX, GROUND);
  assert.equal(game.s.hp, PLAYER_MAX_HP);
  game.collectHealth('cocoa', PX, GROUND);
  assert.equal(game.s.score, 123 + 456);
  const terminal = gameWith('terminal').game;
  ASSET_STATS.terminal.powerSeconds = 2;
  terminal.update(60, 0);
  assert.equal(terminal.s.power, 62);
  assert.equal(terminal.s.ammo, 0);
});

test('stationary contact points award once and configurable damage and tram damage work', () => {
  const { game } = gameWith('neon_trashcan', 0);
  Object.assign(ASSET_STATS.neon_trashcan, { points: 150, damage: 2 });
  game.update(60, 0);
  assert.equal(game.s.score, 150);
  assert.equal(game.s.hp, PLAYER_MAX_HP - 2);
  game.update(60, 0);
  assert.equal(game.s.score, 150);
  assert.equal(game.s.kills, 0);
  const tram = gameWith('tram', 0).game;
  ASSET_STATS.tram.damage = 3;
  tram.update(60, 0);
  assert.equal(tram.s.hp, PLAYER_MAX_HP - 3);
  assert.equal(tram.s.deathFlight, undefined);
  const fatal = gameWith('tram', 0).game;
  ASSET_STATS.tram.damage = PLAYER_MAX_HP;
  fatal.update(60, 0);
  assert.equal(fatal.s.hp, 0);
  assert.ok(fatal.s.deathFlight);
});

test('dashboard exposes asset and monster tables, applies inputs immediately, saves and restores drafts', () => {
  const dashboard = new AssetDashboard();
  const tables = dashboard.element.children.filter(element => element.children.some(child => child.textContent === 'Pickable assets' || child.textContent === 'Stationary assets' || child.textContent === 'Enemies & hazards'));
  assert.equal(tables.length, 3);
  assert.ok(dashboard.element.children.some(table => table.children.some(child => child.textContent === 'Monsters and boss')));
  assert.equal(dashboard.bossInput.attributes['aria-label'], 'Kaos-trikken: Kill points');
  dashboard.bossInput.value = '2345';
  dashboard.bossInput.listeners.input();
  assert.equal(BOSS_STATS.points, 2345);
  assert.equal(JSON.parse(storage.get('oslostil-asset-stats-v1')).boss.points, 2345);
  dashboard.bossInput.value = '-1';
  dashboard.bossInput.listeners.input();
  assert.equal(BOSS_STATS.points, 2345);
  const monsterPoints = dashboard.monsterInputs.find(row => row.kind === 'kaiju').input;
  monsterPoints.value = '4321';
  monsterPoints.listeners.input();
  assert.equal(MONSTER_STATS.kaiju.points, 4321);
  assert.equal(JSON.parse(storage.get('oslostil-asset-stats-v1')).monsters.kaiju.points, 4321);
  assert.equal(dashboard.monsterRows.get('kaiju').hidden, false);
  const speed = dashboard.inputs.find(row => row.kind === 'thug' && row.field === 'speed').input;
  assert.equal(speed.attributes['aria-label'], 'thug: Walking speed (px/s)');
  speed.value = '88';
  speed.listeners.input();
  assert.equal(ASSET_STATS.thug.speed, 88);
  const saved = storage.get('oslostil-asset-stats-v1');
  assert.equal(JSON.parse(saved).assets.thug.speed, 88);
  speed.value = '';
  speed.listeners.input();
  assert.equal(ASSET_STATS.thug.speed, 88);
  assert.match(dashboard.status.textContent, /Invalid/);
  applyAssetStats(loadDefaultAssetStats());
  const reloaded = new AssetDashboard();
  assert.equal(ASSET_STATS.thug.speed, 88);
  assert.equal(reloaded.inputs.find(row => row.kind === 'thug' && row.field === 'speed').input.value, '88');
  assert.equal(MONSTER_STATS.kaiju.points, 4321);
  assert.equal(reloaded.monsterInputs.find(row => row.kind === 'kaiju').input.value, '4321');
  assert.equal(BOSS_STATS.points, 2345);
  assert.equal(reloaded.bossInput.value, '2345');
  reloaded.actions.children.find(button => button.textContent === 'Use default').click();
  assert.equal(ASSET_STATS.thug.speed, TYPES.thug.own);
  assert.equal(MONSTER_STATS.kaiju.points, loadDefaultMonsterStats().kaiju.points);
  assert.equal(BOSS_STATS.points, 1000);
  assert.equal(storage.has('oslostil-asset-stats-v1'), false);
});

test('dashboard shows the matching palette preview before each asset name and restores it on close', () => {
  const dashboard = new AssetDashboard();
  const tools = new Map();
  for (const kind of ASSET_KINDS) {
    const tool = new Element(), preview = new Element();
    preview.kind = kind;
    tool.prepend(preview);
    tool.querySelector = () => preview;
    tools.set(kind, tool);
  }
  dashboard.setPreviews(tools);
  dashboard.setVisible(true);
  assert.equal(dashboard.element.hidden, false);
  assert.equal(dashboard.actions.hidden, false);
  assert.deepEqual(dashboard.actions.children.filter(child => child.textContent).map(child => child.textContent),
    ['Download', 'Import', 'Use default']);
  for (const kind of ASSET_KINDS) {
    const name = dashboard.names.get(kind);
    assert.equal(name.children[0].kind, kind);
    assert.equal(name.children[1].textContent, kind.replaceAll('_', ' '));
    assert.equal(tools.get(kind).children.length, 0);
  }
  const preview = dashboard.names.get('thug').children[0];
  preview.loaded = true;
  dashboard.setVisible(false);
  assert.equal(dashboard.element.hidden, true);
  assert.equal(dashboard.actions.hidden, true);
  assert.equal(tools.get('thug').children[0], preview);
  dashboard.setVisible(true);
  assert.equal(dashboard.names.get('thug').children[0].loaded, true);
});

test('dashboard excludes assets without damage or rewards, including scenery and platforms', async () => {
  const dashboard = new AssetDashboard();
  for (const kind of ASSET_KINDS) {
    const stats = ASSET_STATS[kind];
    assert.equal(dashboard.rows.get(kind).hidden,
      !(stats.damage || stats.points || stats.healing || stats.ammo || stats.powerSeconds), kind);
  }
  for (const kind of ['filler_skyline_1', 'neon_highrise_1', 'board_broken', 'neon_trashcan']) {
    assert.equal(dashboard.rows.get(kind).hidden, true, kind);
  }
  for (const kind of ['thug', 'tram', 'ticket', 'terminal', 'cocoa', 'vintage_scale']) {
    assert.equal(dashboard.rows.get(kind).hidden, false, kind);
  }
  await dashboard.import({ name: 'stats.json', text: async () => JSON.stringify({
    version: 1, assets: { neon_trashcan: { damage: 2 }, vintage_scale: { points: 0 } }, monsters: { wolf: { points: 321 } }, boss: { points: 765 },
  }) });
  assert.equal(MONSTER_STATS.wolf.points, 321);
  assert.equal(BOSS_STATS.points, 765);
  assert.equal(dashboard.bossInput.value, '765');
  assert.equal(dashboard.rows.get('neon_trashcan').hidden, false);
  assert.equal(dashboard.rows.get('vintage_scale').hidden, true);
  const damage = dashboard.inputs.find(row => row.kind === 'neon_trashcan' && row.field === 'damage').input;
  damage.value = '0';
  damage.listeners.input();
  assert.equal(dashboard.rows.get('neon_trashcan').hidden, true);
  assert.equal(dashboard.rows.get('flame_lick').hidden, false);
  assert.equal(dashboard.tables.get('Stationary assets').hidden, false);
});

test('dashboard validates imports before replacing values and reports persistence failure', async () => {
  const dashboard = new AssetDashboard();
  const errors = [];
  const previousError = console.error;
  console.error = (...args) => errors.push(args);
  const setItem = localStorage.setItem;
  try {
    await dashboard.import({ name: 'invalid.json', text: async () => JSON.stringify({ version: 1, assets: { thug: { damage: -1 } } }) });
    assert.equal(ASSET_STATS.thug.damage, 1);
    assert.match(dashboard.status.textContent, /Import failed/);
    await dashboard.import({ name: 'invalid-boss.json', text: async () => JSON.stringify({ version: 1, assets: { thug: { damage: 9 } }, boss: { points: -1 } }) });
    assert.equal(ASSET_STATS.thug.damage, 1);
    assert.equal(BOSS_STATS.points, 1000);
    await dashboard.import({ name: 'stats.json', text: async () => JSON.stringify({ version: 1, assets: { thug: { damage: 4 } } }) });
    assert.equal(ASSET_STATS.thug.damage, 4);
    localStorage.setItem = () => { throw new Error('Storage denied'); };
    const input = dashboard.inputs.find(row => row.kind === 'thug' && row.field === 'damage').input;
    input.value = '5';
    input.listeners.input();
    assert.equal(ASSET_STATS.thug.damage, 5);
    assert.match(dashboard.status.textContent, /saving failed/);
    assert.equal(errors.length, 3);
  } finally {
    console.error = previousError;
    localStorage.setItem = setItem;
  }
});

test('older saved drafts inherit the default boss award', () => {
  storage.set('oslostil-asset-stats-v1', JSON.stringify({ version: 1, assets: { thug: { points: 321 } } }));
  const dashboard = new AssetDashboard();
  assert.equal(ASSET_STATS.thug.points, 321);
  assert.equal(BOSS_STATS.points, 1000);
  assert.equal(dashboard.bossInput.value, '1000');
});
