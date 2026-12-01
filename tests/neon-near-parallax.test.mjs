import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

globalThis.document = { getElementById: () => ({ getContext: () => ({ setTransform() {} }) }) };
globalThis.Image = class { complete = false; naturalWidth = 0; };
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());

const { itemLayer } = await server.ssrLoadModule('/src/schedule.ts');
const { authoredEventSpeed, createEnemy, enemyX, eventArrival, eventSpeed } = await server.ssrLoadModule('/src/state.ts');
const { parseLevel } = await server.ssrLoadModule('/src/level.ts');
const { sectionAt, SECTIONS } = await server.ssrLoadModule('/src/timeline.ts');

for (const kind of ['neon_trafikanten', 'neon_lighthouse']) {
  test(`${kind} moves and sorts between HQ and foreground`, () => {
    const t = 70, event = { type: kind, arr: t };
    const speed = sectionAt(t).speed;
    const factor = kind === 'neon_lighthouse' ? 0.9 : 0.8;
    assert.equal(eventSpeed(event), speed * factor);
    assert.ok(itemLayer('neon_highrise_1') < itemLayer(kind));
    if (kind === 'neon_lighthouse') assert.equal(itemLayer(kind), 2);
    else assert.ok(itemLayer(kind) < itemLayer('neon_bench'));
    event.arr = eventArrival(event, t, 200);
    const enemy = createEnemy(event);
    assert.ok(Math.abs(enemyX(enemy, t) - 200) < 1e-8);
    assert.ok(Math.abs(enemyX(enemy, t + 1) - (200 - speed * factor)) < 1e-8);
    assert.equal(eventSpeed(parseLevel(JSON.parse(JSON.stringify([event])))[0]), speed * factor);
  });

  test(`${kind} updates legacy saved foreground speeds without changing custom speeds`, () => {
    for (const section of SECTIONS) {
      const event = { type: kind, arr: 70, y: 0, rel: section.speed };
      assert.equal(authoredEventSpeed(event), section.speed * (kind === 'neon_lighthouse' ? 0.9 : 0.8));
    }
    assert.equal(authoredEventSpeed({ type: kind, arr: 70, rel: 123 }), 123);
    assert.equal(authoredEventSpeed({ type: kind, arr: 70, y: -1, rel: 145 }), 145);
  });
}
