import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { Analytics, ChangeTracker, RunTracker, trackingRefused, uuidv7 } = await server.ssrLoadModule('/src/analytics.ts');

function client(options = {}) {
  const sent = [];
  const fetchFn = async (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return new Response(null); };
  return { sent, analytics: new Analytics({ key: 'phc_test', fetchFn, now: () => 1_700_000_000_000, ...options }) };
}

const game = (score = 0, extra = {}) => ({ mode: 'title', s: { score, kills: 0, tickets: 0, continues: 0, lastT: 0, ...extra } });

test('uuidv7 is time ordered and well formed', () => {
  const id = uuidv7(0x0123456789ab, () => new Uint8Array(16).fill(0xff));
  assert.equal(id, '01234567-89ab-7fff-bfff-ffffffffffff');
});

test('Do Not Track and Global Privacy Control turn analytics off', () => {
  assert.equal(trackingRefused({ doNotTrack: '1' }), true);
  assert.equal(trackingRefused({ globalPrivacyControl: true }), true);
  assert.equal(trackingRefused({ doNotTrack: '0' }), false);
});

test('nothing is sent without a key or when not allowed', () => {
  for (const options of [{ key: '' }, { allowed: false }]) {
    const { sent, analytics } = client(options);
    analytics.capture('x');
    assert.equal(analytics.enabled, false);
    assert.equal(sent.length, 0);
  }
});

test('events are anonymous and go to the capture endpoint without a preflight', () => {
  const { sent, analytics } = client({ host: 'https://ph.example/', context: () => ({ build: 'release' }) });
  analytics.capture('game_started', { players: 1 });
  const [{ url, init, body }] = sent;
  assert.equal(url, 'https://ph.example/i/v0/e/');
  assert.equal(init.headers['Content-Type'], 'text/plain');
  assert.equal(init.keepalive, true);
  assert.equal(body.api_key, 'phc_test');
  assert.equal(body.event, 'game_started');
  assert.equal(body.distinct_id, analytics.id);
  assert.deepEqual(body.properties, { build: 'release', players: 1, $process_person_profile: false, $session_id: analytics.id });
});

test('defaults to PostHog EU and never throws when sending fails', () => {
  const urls = [];
  const analytics = new Analytics({ key: 'k', fetchFn: (url) => { urls.push(url); throw new Error('offline'); } });
  assert.doesNotThrow(() => analytics.capture('x'));
  assert.deepEqual(urls, ['https://eu.i.posthog.com/i/v0/e/']);
});

function setup({ bottom = null, players = 1 } = {}) {
  const { sent, analytics } = client();
  const top = game();
  top.mode = 'loading';
  let clock = 0;
  const host = { top, bottom, players: () => players, place: (score) => (score >= 1000 ? 3 : 11), limit: 10 };
  const tracker = new RunTracker(analytics, host, () => clock);
  const events = () => sent.splice(0).map(({ body }) => [body.event, body.properties]);
  const go = (mode, seconds = 0) => { clock += seconds * 1000; top.mode = mode; if (bottom && mode !== 'title') bottom.mode = mode; tracker.tick(); };
  return { top, tracker, events, go };
}

test('intro views are reported, but not the idle top-ten cycle', () => {
  const { events, go } = setup();
  go('title');
  go('scores');
  go('title');
  assert.deepEqual(events().map(([name, p]) => [name, p.from]), [['intro_viewed', 'loading']]);
});

const own = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith('$')));

test('a completed single-player run reports the run and one player score', () => {
  const { top, events, go } = setup();
  go('title');
  events();
  go('play');
  go('pause', 10);
  go('play');
  Object.assign(top.s, { score: 1234, kills: 5, tickets: 7, continues: 2, lastT: 180.4 });
  go('celebrate', 170);
  go('win');
  go('highscore');
  const [[start, startProps], [end, endProps], [score, scoreProps], ...rest] = events();
  const run_id = startProps.run_id;
  assert.match(run_id, /^[0-9a-f-]{36}$/);
  assert.equal(start, 'game_started');
  assert.deepEqual(own(startProps), { run_id, game_mode: 'single', players: 1 });
  assert.equal(end, 'game_ended');
  assert.deepEqual(own(endProps), { run_id, game_mode: 'single', players: 1, outcome: 'completed', duration_s: 180, song_time_s: 180, pauses: 1 });
  assert.equal(score, 'player_score');
  assert.deepEqual(own(scoreProps), {
    run_id, game_mode: 'single', players: 1, outcome: 'completed',
    player: 1, score: 1234, kills: 5, tickets: 7, deaths: 2, top_ten: true, place: 3,
  });
  assert.equal(rest.length, 0);
});

test('a duel reports the winner and one player score per player, with the same properties as single player', () => {
  const bottom = game();
  const { top, events, go } = setup({ bottom, players: 2 });
  go('title');
  go('play');
  top.s.score = 500;
  bottom.s.score = 1500;
  go('celebrate', 60);
  const [, [, start], [, end], [, p1], [, p2], ...rest] = events();
  assert.equal(rest.length, 0);
  assert.equal(start.game_mode, 'duel');
  assert.deepEqual([end.game_mode, end.winner, end.score_diff, end.score], ['duel', 'p2', 1000, undefined]);
  for (const p of [end, p1, p2]) assert.equal(p.run_id, start.run_id);
  assert.deepEqual(own(p1), {
    run_id: start.run_id, game_mode: 'duel', players: 2, outcome: 'completed',
    player: 1, score: 500, kills: 0, tickets: 0, deaths: 0, result: 'loss', top_ten: false, place: null,
  });
  assert.deepEqual([p2.player, p2.score, p2.result, p2.place], [2, 1500, 'win', 3]);
});

test('a tied duel is a tie for both players', () => {
  const bottom = game(800);
  const { top, events, go } = setup({ bottom, players: 2 });
  go('title');
  go('play');
  top.s.score = 800;
  go('celebrate');
  const all = events();
  assert.equal(all.find(([name]) => name === 'game_ended')[1].winner, 'tie');
  assert.deepEqual(all.filter(([name]) => name === 'player_score').map(([, p]) => p.result), ['tie', 'tie']);
});

test('quitting to the intro and closing the page end the run without a place', () => {
  const { tracker, events, go } = setup();
  go('title');
  go('play');
  go('pause', 5);
  go('title');
  const quit = events().find(([name]) => name === 'player_score')[1];
  assert.equal(quit.outcome, 'quit');
  assert.equal('place' in quit, false);
  go('play');
  tracker.leave();
  tracker.leave();
  const closed = events().filter(([name]) => name === 'game_ended' || name === 'player_score');
  assert.deepEqual(closed.map(([name, p]) => [name, p.outcome]), [['game_ended', 'closed'], ['player_score', 'closed']]);
});

test('ChangeTracker reports each changed value once, not the starting values', () => {
  const state = { music: 'on', scoreboard: 'global', gamepads: 0 };
  const changes = [];
  const tracker = new ChangeTracker(() => ({ ...state }), (key, value, from) => changes.push([key, value, from]));
  tracker.tick();
  state.music = 'off';
  state.gamepads = 1;
  tracker.tick();
  tracker.tick();
  state.music = 'on';
  tracker.tick();
  assert.deepEqual(changes, [['music', 'off', 'on'], ['gamepads', 1, 0], ['music', 'on', 'off']]);
});
