import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { LOCAL_KEY, MODE_KEY, Scoreboard } = await server.ssrLoadModule('/src/scoreboard.ts');

const API = 'https://scores.example/';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); } };
}

/** A fake score server that records calls; `respond` decides each reply. */
function fakeFetch(respond = () => ({ status: 204 })) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const call = { url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined, contentType: init.headers?.['Content-Type'] };
    calls.push(call);
    const { status = 200, body, throws } = await respond(call);
    if (throws) throw new TypeError('Failed to fetch');
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  };
  return { fetch, calls };
}

function scoreServer(id = '0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1') {
  return fakeFetch(({ url, method }) => {
    if (url === 'https://scores.example/sessions') return { status: 201, body: { id, scores: [{ initials: 'TOP', score: 9000 }] } };
    if (url.endsWith('/score')) return { status: 201, body: { rank: 2, scores: [{ initials: 'TOP', score: 9000 }, { initials: 'JOA', score: 500 }] } };
    if (url.endsWith('/scores') && method === 'GET') return { body: { scores: [{ initials: 'NEW', score: 9500 }] } };
    return { status: 204 };
  });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('defaults to the global table when a server is configured', () => {
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch: fakeFetch().fetch });
  assert.equal(board.globalAvailable, true);
  assert.equal(board.mode, 'global');
});

test('the choice is saved in local storage', () => {
  const storage = memoryStorage();
  const board = new Scoreboard({ apiUrl: API, storage, fetch: fakeFetch().fetch });
  board.setMode('local');
  assert.equal(storage.data.get(MODE_KEY), 'local');
  assert.equal(new Scoreboard({ apiUrl: API, storage, fetch: fakeFetch().fetch }).mode, 'local');
  board.setMode('global');
  assert.equal(new Scoreboard({ apiUrl: API, storage, fetch: fakeFetch().fetch }).mode, 'global');
});

test('without a server, or where global is not allowed, only the local table exists', () => {
  for (const options of [{}, { apiUrl: API, allowGlobal: false }]) {
    const board = new Scoreboard({ ...options, storage: memoryStorage({ [MODE_KEY]: 'global' }) });
    assert.equal(board.globalAvailable, false);
    assert.equal(board.mode, 'local');
    board.setMode('global');
    assert.equal(board.mode, 'local');
  }
});

test('local scoring never calls the API', async () => {
  const { fetch, calls } = fakeFetch();
  const storage = memoryStorage({ [MODE_KEY]: 'local', [LOCAL_KEY]: JSON.stringify([{ initials: 'OLD', score: 100 }]) });
  const board = new Scoreboard({ apiUrl: API, storage, fetch });
  board.started();
  board.paused();
  board.resumed();
  board.finished();
  const result = await board.submit({ initials: 'JOA', score: 300 });
  await settle();
  assert.equal(calls.length, 0);
  assert.equal(board.runMode, 'local');
  assert.deepEqual(result, { scores: [{ initials: 'JOA', score: 300 }, { initials: 'OLD', score: 100 }], rank: 1, message: '' });
  assert.deepEqual(JSON.parse(storage.data.get(LOCAL_KEY)), result.scores);
});

test('a global run opens a session, sends pauses in order and submits with the session id', async () => {
  const { fetch, calls } = scoreServer();
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch });
  board.started();
  board.paused();
  board.resumed();
  await settle();
  assert.deepEqual(board.scores(), [{ initials: 'TOP', score: 9000 }]);
  assert.equal(board.place(500), 2);
  const result = await board.submit({ initials: 'JOA', score: 500 });
  assert.deepEqual(calls.map(({ method, url }) => `${method} ${url}`), [
    'POST https://scores.example/sessions',
    'POST https://scores.example/sessions/0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1/pause',
    'POST https://scores.example/sessions/0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1/resume',
    'POST https://scores.example/sessions/0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1/score',
  ]);
  assert.ok(calls.every(({ contentType }) => contentType === 'application/json'));
  assert.deepEqual(calls[3].body, { initials: 'JOA', score: 500 });
  assert.equal(result.rank, 2);
  assert.equal(result.message, '');
});

test('the mode is fixed for a run when it starts', async () => {
  const { fetch, calls } = scoreServer();
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch });
  board.started();
  board.setMode('local');
  await board.submit({ initials: 'JOA', score: 500 });
  assert.equal(calls.at(-1).url.endsWith('/score'), true);
  board.started();
  assert.equal(board.runMode, 'local');
});

test('the end of the song refreshes the global table', async () => {
  const { fetch } = scoreServer();
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch });
  board.started();
  await settle();
  board.finished();
  await settle();
  assert.deepEqual(board.scores(), [{ initials: 'NEW', score: 9500 }]);
});

test('the intro table is the selected one, loaded fresh when global and kept if the server is gone', async () => {
  const storage = memoryStorage({ [LOCAL_KEY]: JSON.stringify([{ initials: 'OLD', score: 100 }]) });
  let down = false;
  const { fetch, calls } = fakeFetch(() => (down ? { throws: true } : { body: { scores: [{ initials: 'NEW', score: 9500 }] } }));
  const board = new Scoreboard({ apiUrl: API, storage, fetch });
  assert.deepEqual(board.tableScores(), []);
  assert.equal(await board.loadTable(), '');
  assert.deepEqual(board.tableScores(), [{ initials: 'NEW', score: 9500 }]);
  down = true;
  assert.match(await board.loadTable(), /Ingen kontakt/);
  assert.deepEqual(board.tableScores(), [{ initials: 'NEW', score: 9500 }]);
  board.setMode('local');
  const before = calls.length;
  assert.equal(await board.loadTable(), '');
  assert.deepEqual(board.tableScores(), [{ initials: 'OLD', score: 100 }]);
  assert.equal(calls.length, before);
});

test('an unreachable server is reported and not mixed into the local table', async () => {
  const { fetch } = fakeFetch(() => ({ throws: true }));
  const storage = memoryStorage();
  const board = new Scoreboard({ apiUrl: API, storage, fetch });
  board.started();
  await settle();
  assert.equal(board.place(100), Infinity);
  assert.match(board.unavailable(), /Ingen kontakt/);
  const result = await board.submit({ initials: 'JOA', score: 100 });
  assert.equal(result.rank, null);
  assert.equal(storage.data.get(LOCAL_KEY), undefined);
});

test('a late submission is explained', async () => {
  const { fetch } = fakeFetch(({ url }) => url.endsWith('/sessions')
    ? { status: 201, body: { id: '0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1', scores: [] } }
    : { status: 422, body: { error: 'too-late' } });
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch });
  board.started();
  const result = await board.submit({ initials: 'JOA', score: 100 });
  assert.equal(result.rank, null);
  assert.match(result.message, /For sent/);
});

test('in a duel each player has an own global session', async () => {
  let sessions = 0;
  const { fetch, calls } = fakeFetch(({ url }) => {
    if (url.endsWith('/sessions')) return { status: 201, body: { id: `0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f${++sessions}`, scores: [] } };
    if (url.endsWith('/score')) return { status: 201, body: { rank: 1, scores: [] } };
    return { status: 204 };
  });
  const board = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch });
  const partner = board.partner();
  board.started();
  partner.started();
  await partner.submit({ initials: 'TWO', score: 100 });
  await board.submit({ initials: 'ONE', score: 50 });
  assert.deepEqual(calls.filter(({ url }) => url.endsWith('/score')).map(({ url, body }) => `${url.split('/')[4]} ${body.initials}`), [
    '0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f2 TWO',
    '0b5e8c84-91f0-4bb1-9c1a-3d4c37e3a6f1 ONE',
  ]);
});

test('in a duel both players share the local table and the selected mode', async () => {
  const storage = memoryStorage({ [MODE_KEY]: 'local' });
  const board = new Scoreboard({ storage });
  const partner = board.partner();
  board.started();
  partner.started();
  await board.submit({ initials: 'ONE', score: 50 });
  const result = await partner.submit({ initials: 'TWO', score: 100 });
  assert.equal(result.rank, 1);
  assert.deepEqual(board.scores(), [{ initials: 'TWO', score: 100 }, { initials: 'ONE', score: 50 }]);
  assert.deepEqual(JSON.parse(storage.data.get(LOCAL_KEY)), board.scores());
  assert.equal(partner.place(75), 2);
  const global = new Scoreboard({ apiUrl: API, storage: memoryStorage(), fetch: fakeFetch().fetch });
  const other = global.partner();
  global.setMode('local');
  assert.equal(other.mode, 'local');
});
