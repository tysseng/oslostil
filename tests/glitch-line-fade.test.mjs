import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const lines = [];
const context = {
  canvas: { width: 1280 },
  globalAlpha: 1,
  setTransform() {},
  getTransform: () => ({ a: 4, e: 0 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  fillRect(x, y, w, h) {
    if (this.fillStyle === '#ff2bd6' || this.fillStyle === '#2bf0ff') {
      lines.push({ y, alpha: this.globalAlpha, x, w, h });
    }
  },
};
globalThis.document = { getElementById: () => ({ getContext: () => context }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { GROUND, H, W } = await server.ssrLoadModule('/src/config.ts');
const { drawScene } = await server.ssrLoadModule('/src/render/scenes.ts');

test('glitch lines smoothly weaken below one-third screen height without changing their geometry', () => {
  for (let frame = 0; frame < 120; frame++) {
    drawScene('glitch', 60 + frame / 60, 0, 0);
    assert.equal(context.globalAlpha, 1);
  }
  assert.equal(lines.length, 120 * 6);
  const upper = lines.filter(line => line.y < H / 3);
  const lower = lines.filter(line => line.y >= H / 3);
  assert.ok(upper.length > 0 && lower.length > 0);
  assert.ok(upper.every(line => line.alpha === 0.35));
  for (const line of lines) {
    // Rectangles snap to pixels, so the original position is within half a pixel.
    const alphaAt = y => {
      const fade = Math.max(0, Math.min(1, (y - H / 3) / (GROUND - H / 3)));
      return 0.35 - 0.30 * fade * fade * (3 - 2 * fade);
    };
    assert.ok(line.alpha <= alphaAt(line.y - 0.5) + 1e-12);
    assert.ok(line.alpha >= alphaAt(line.y + 0.5) - 1e-12);
    assert.equal(Math.abs(line.x), 0);
    assert.equal(line.w, W);
    assert.ok(line.h >= 2 && line.h < 6);
  }
  assert.ok(lower.some(line => line.y === H / 3 && line.alpha > 0.349));
  assert.ok(lower.some(line => line.y > GROUND - 2 && line.alpha < 0.051));
});
