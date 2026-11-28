import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { LEVEL_JUMPS, JUMPS, COLOR_T, sectionAt } = await server.ssrLoadModule('/src/timeline.ts');
const { barT } = await server.ssrLoadModule('/src/config.ts');

test('level buttons jump to exact scene changes rather than music lead-ins', () => {
  const expected = [
    ['Sandvika', 0, 'station'],
    ['Glitch', barT(26), 'glitch'],
    ['Neon Oslo', barT(34), 'neon'],
    ['British Oslo', barT(42), 'map'],
    ['Tokyoslo', COLOR_T, 'map'],
    ['Kollektivkaos', barT(58), 'chaos'],
    ['Boss', barT(74), 'boss'],
  ];
  assert.deepEqual(LEVEL_JUMPS, expected.map(([name, time]) => [name, time]));
  for (const [, time, scene] of expected) assert.equal(sectionAt(time).scene, scene);
  assert.equal(JUMPS.find(([name]) => name === 'Chorus 1')[1], barT(34) - 1);
});
