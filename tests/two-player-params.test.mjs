import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { maximizeRequested, twoPlayerRequested } = await server.ssrLoadModule('/src/two-player-params.ts');

test('?twoplayer turns on two-player mode unless it is switched off', () => {
  assert.equal(twoPlayerRequested(''), false);
  assert.equal(twoPlayerRequested('?twoplayer'), true);
  assert.equal(twoPlayerRequested('?twoplayer=maximize'), true);
  assert.equal(twoPlayerRequested('?twoplayer=0'), false);
});

test('maximize only applies in two-player mode', () => {
  assert.equal(maximizeRequested('?twoplayer'), false);
  assert.equal(maximizeRequested('?twoplayer&maximize'), true);
  assert.equal(maximizeRequested('?twoplayer&maximize=true'), true);
  assert.equal(maximizeRequested('?twoplayer=maximize'), true);
  assert.equal(maximizeRequested('?twoplayer&maximize=0'), false);
  assert.equal(maximizeRequested('?maximize'), false);
  assert.equal(maximizeRequested('?twoplayer=0&maximize'), false);
});
