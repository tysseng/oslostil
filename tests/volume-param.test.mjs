import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { volumeFromUrl } = await server.ssrLoadModule('/src/audio.ts');

test('?volume sets the master gain as a percentage of the default level', () => {
  assert.equal(volumeFromUrl(''), 1);
  assert.equal(volumeFromUrl('?volume=100'), 1);
  assert.equal(volumeFromUrl('?volume=0'), 0);
  assert.equal(volumeFromUrl('?volume=40'), 0.4);
  assert.equal(volumeFromUrl('?twoplayer&volume=25%25'), 0.25);
});

test('out-of-range values are clamped and invalid ones keep the default', () => {
  assert.equal(volumeFromUrl('?volume=150'), 1);
  assert.equal(volumeFromUrl('?volume=-5'), 0);
  assert.equal(volumeFromUrl('?volume='), 1);
  assert.equal(volumeFromUrl('?volume=loud'), 1);
});
