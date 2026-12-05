import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const client = await server.ssrLoadModule('/src/config.ts');
const rules = await server.ssrLoadModule('/server/src/rules.ts');

test('the score server and the game agree on the play time and end-screen limits', () => {
  assert.equal(rules.GAME_SECONDS, client.FINAL_HIT);
  assert.equal(rules.CELEBRATE_SECONDS, client.CELEBRATE_SECONDS);
  assert.equal(rules.WIN_SECONDS, client.WIN_SECONDS);
  assert.equal(rules.INITIALS_SECONDS, client.INITIALS_SECONDS);
});
