import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { advanceBossDeath, bossDeathMeta, createBossDeath } = await server.ssrLoadModule('/src/kaostrikken-death.ts');
const { BOSS_AT } = await server.ssrLoadModule('/src/timeline.ts');
const { BAR } = await server.ssrLoadModule('/src/config.ts');

test('Kaos-trikken death launches every part from the JSON and removes them off screen', () => {
  const death = createBossDeath(BOSS_AT + BAR);
  advanceBossDeath(death, death.partsAt);
  const expected = bossDeathMeta.parts.list.reduce((count, part) => count + ('count' in part ? part.count : 1), 0);
  assert.equal(death.parts.length, expected);

  advanceBossDeath(death, death.partsAt + 5);
  assert.equal(death.parts.length, 0);
});
