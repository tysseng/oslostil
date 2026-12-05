import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { GAME_SECONDS, MAX_ACTIVE_MS, MAX_PAUSE_SECONDS, MAX_PAUSES, MAX_SCORE, MIN_ACTIVE_MS } from '../src/rules.ts';
import { MemoryStore } from '../src/store.ts';

const ORIGIN = 'https://tysseng.github.io';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let clock: number;
let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let ip: string;

beforeEach(() => {
  clock = 1_700_000_000_000;
  store = new MemoryStore();
  ip = '203.0.113.7';
  app = createApp({ store, allowedOrigins: [ORIGIN], now: () => clock, clientIp: () => ip, sessionLimit: 5, requestLimit: 1000 });
});

function post(path: string, body: unknown = {}, headers: Record<string, string> = {}) {
  return app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers }, body: JSON.stringify(body) });
}

async function start(): Promise<string> {
  const response = await post('/sessions');
  assert.equal(response.status, 201);
  const { id } = await response.json() as { id: string };
  return id;
}

const submit = (id: string, initials = 'ABC', score = 1234) => post(`/sessions/${id}/score`, { initials, score });
const advance = (ms: number) => { clock += ms; };
const atEndOfSong = () => advance(GAME_SECONDS * 1000);

describe('sessions', () => {
  test('init returns a v4 uuid and the current top list', async () => {
    const response = await post('/sessions');
    assert.equal(response.status, 201);
    const body = await response.json() as { id: string; scores: unknown[] };
    assert.match(body.id, UUID);
    assert.deepEqual(body.scores, []);
    assert.equal(store.sessions.get(body.id)?.createdAt, clock);
  });

  test('ids are random, not sequential', async () => {
    const ids = new Set([await start(), await start(), await start()]);
    assert.equal(ids.size, 3);
  });

  test('a finished game can submit once and gets its rank and the table', async () => {
    const id = await start();
    atEndOfSong();
    const response = await submit(id, 'JOA', 5000);
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { rank: 1, scores: [{ initials: 'JOA', score: 5000 }] });
    assert.equal(store.sessions.get(id)?.status, 'submitted');
  });

  test('registering twice with the same id fails', async () => {
    const id = await start();
    atEndOfSong();
    assert.equal((await submit(id)).status, 201);
    const second = await submit(id, 'XYZ', 99999);
    assert.equal(second.status, 409);
    assert.equal(store.scores.size, 1);
  });

  test('submitting before the song can have ended fails and burns the session', async () => {
    const id = await start();
    advance(MIN_ACTIVE_MS - 1);
    const early = await submit(id);
    assert.equal(early.status, 422);
    assert.deepEqual(await early.json(), { error: 'too-early' });
    advance(10_000);
    assert.equal((await submit(id)).status, 409);
    assert.equal(store.scores.size, 0);
  });

  test('submitting after the end screens and initials time out fails', async () => {
    const id = await start();
    advance(MAX_ACTIVE_MS + 1);
    const late = await submit(id);
    assert.equal(late.status, 422);
    assert.deepEqual(await late.json(), { error: 'too-late' });
  });

  test('the last moment inside the window is accepted', async () => {
    const id = await start();
    advance(MAX_ACTIVE_MS);
    assert.equal((await submit(id)).status, 201);
  });

  test('unknown or malformed ids are not found', async () => {
    advance(GAME_SECONDS * 1000);
    assert.equal((await submit(randomUUID())).status, 404);
    assert.equal((await submit('1')).status, 404);
    assert.equal((await post('/sessions/1/pause')).status, 404);
  });
});

describe('pauses', () => {
  test('paused time extends the window and delays the earliest submission', async () => {
    const id = await start();
    advance(60_000);
    assert.equal((await post(`/sessions/${id}/pause`)).status, 204);
    advance(120_000);
    assert.equal((await post(`/sessions/${id}/resume`)).status, 204);
    advance(GAME_SECONDS * 1000 - 60_000 - 10_000);
    assert.equal((await submit(id)).status, 422, 'too early: two minutes of it were paused');

    const second = await start();
    advance(30_000);
    await post(`/sessions/${second}/pause`);
    advance(MAX_ACTIVE_MS);
    await post(`/sessions/${second}/resume`);
    advance(GAME_SECONDS * 1000);
    assert.equal((await submit(second)).status, 201, 'a long pause keeps the session alive');
  });

  test('pause and resume are idempotent', async () => {
    const id = await start();
    await post(`/sessions/${id}/pause`);
    advance(5000);
    await post(`/sessions/${id}/pause`);
    advance(5000);
    await post(`/sessions/${id}/resume`);
    await post(`/sessions/${id}/resume`);
    const session = store.sessions.get(id)!;
    assert.equal(session.pausedMs, 10_000);
    assert.equal(session.pauseCount, 1);
    assert.equal(session.pausedAt, null);
  });

  test('a pause still open at submission counts as paused', async () => {
    const id = await start();
    advance(GAME_SECONDS * 1000);
    await post(`/sessions/${id}/pause`);
    advance(MAX_ACTIVE_MS);
    assert.equal((await submit(id)).status, 201);
  });

  test('credited pause time is capped', async () => {
    const id = await start();
    await post(`/sessions/${id}/pause`);
    advance(MAX_PAUSE_SECONDS * 1000 + MAX_ACTIVE_MS + 1);
    assert.equal((await post(`/sessions/${id}/resume`)).status, 410);
    assert.equal((await submit(id)).status, 422);
  });

  test('the number of pauses is capped', async () => {
    const id = await start();
    for (let index = 0; index < MAX_PAUSES; index++) {
      assert.equal((await post(`/sessions/${id}/pause`)).status, 204);
      assert.equal((await post(`/sessions/${id}/resume`)).status, 204);
    }
    assert.equal((await post(`/sessions/${id}/pause`)).status, 429);
  });

  test('a closed session cannot be paused', async () => {
    const id = await start();
    atEndOfSong();
    await submit(id);
    assert.equal((await post(`/sessions/${id}/pause`)).status, 409);
  });
});

describe('validation and abuse', () => {
  test('initials must be three capital letters and the score a bounded integer', async () => {
    const id = await start();
    atEndOfSong();
    for (const body of [
      { initials: 'ab', score: 1 }, { initials: 'abc', score: 1 }, { initials: 'ÆØÅ', score: 1 }, { initials: 'ABCD', score: 1 },
      { initials: 'ABC', score: -1 }, { initials: 'ABC', score: 1.5 }, { initials: 'ABC', score: MAX_SCORE + 1 }, { initials: 'ABC', score: '5' },
      { initials: 'ABC', score: 5, extra: true }, [], null,
    ]) {
      assert.equal((await post(`/sessions/${id}/score`, body)).status, 400, JSON.stringify(body));
    }
    assert.equal(store.sessions.get(id)?.status, 'open', 'invalid input does not burn the session');
    assert.equal((await submit(id, 'ABC', MAX_SCORE)).status, 201);
  });

  test('posts must be JSON so cross-site forms cannot open sessions', async () => {
    const response = await app.request('/sessions', { method: 'POST', headers: { 'content-type': 'text/plain', origin: ORIGIN }, body: '{}' });
    assert.equal(response.status, 415);
    assert.equal(store.sessions.size, 0);
  });

  test('requests from other origins are refused', async () => {
    const response = await post('/sessions', {}, { origin: 'https://evil.example' });
    assert.equal(response.status, 403);
    assert.equal(store.sessions.size, 0);
  });

  test('CORS preflight allows the game origin', async () => {
    const response = await app.request('/sessions', { method: 'OPTIONS', headers: { origin: ORIGIN, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
    assert.equal(response.headers.get('access-control-allow-origin'), ORIGIN);
  });

  test('large bodies are refused', async () => {
    const id = await start();
    const response = await post(`/sessions/${id}/score`, { initials: 'ABC', score: 1, pad: 'x'.repeat(2000) });
    assert.equal(response.status, 413);
  });

  test('session creation is rate limited per client', async () => {
    for (let index = 0; index < 5; index++) await start();
    assert.equal((await post('/sessions')).status, 429);
    ip = '198.51.100.1';
    assert.equal((await post('/sessions')).status, 201);
  });
});

describe('table', () => {
  test('lists the ten best, ties in the order they were set, without session ids', async () => {
    const results: Array<[string, number]> = [['AAA', 100], ['BBB', 300], ['CCC', 300], ['DDD', 50]];
    for (let index = 0; index < 12; index++) results.push([`X${String.fromCharCode(65 + index)}X`, 10 + index]);
    const ids: string[] = [];
    ip = '10.0.0.1';
    app = createApp({ store, allowedOrigins: [ORIGIN], now: () => clock, clientIp: () => ip, sessionLimit: 100 });
    for (const _ of results) ids.push(await start());
    atEndOfSong();
    for (const [index, [initials, score]] of results.entries()) {
      advance(1);
      assert.equal((await submit(ids[index], initials, score)).status, 201);
    }
    const response = await app.request('/scores', { headers: { origin: ORIGIN } });
    const { scores } = await response.json() as { scores: Array<{ initials: string; score: number }> };
    assert.equal(scores.length, 10);
    assert.deepEqual(scores.slice(0, 4), [{ initials: 'BBB', score: 300 }, { initials: 'CCC', score: 300 }, { initials: 'AAA', score: 100 }, { initials: 'DDD', score: 50 }]);
    assert.deepEqual(Object.keys(scores[0]).sort(), ['initials', 'score']);
  });
});
