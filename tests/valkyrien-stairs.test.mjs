import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const calls = [];
function makeContext(canvas) {
  return {
    canvas,
    setTransform() {}, save() {}, restore() {}, beginPath() {}, clip() {},
    rect(...args) { calls.push({ kind: 'clip', canvas, args }); },
    fillRect(...args) {
      calls.push({ kind: 'fill', canvas, args, color: this.fillStyle, composite: this.globalCompositeOperation });
    },
    drawImage(image, ...args) { calls.push({ kind: 'image', image, args }); },
  };
}
const main = {};
const mainContext = makeContext(main);
globalThis.document = {
  getElementById: () => ({ getContext: () => mainContext }),
  createElement: () => {
    const canvas = {};
    const context = makeContext(canvas);
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.Image = class {};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { drawValkyrienBalustrade } = await server.ssrLoadModule('/src/render/valkyrien.ts');
const { GROUND } = await server.ssrLoadModule('/src/config.ts');
const {
  STAIRS_WIDTH, VALKYRIEN_CEILING, VALKYRIEN_DEPTH, VALKYRIEN_FLOOR, VALKYRIEN_HEIGHT,
  VALKYRIEN_ENTRY, exitX, stationEntryX,
} = await server.ssrLoadModule('/src/valkyrien.ts');

test('both stair walls use native-pixel concrete panels with the original slope and dimensions', () => {
  for (const [side, t] of [['entry', VALKYRIEN_ENTRY], ['exit', VALKYRIEN_ENTRY + 10]]) {
    const anchor = side === 'entry' ? stationEntryX(t) : exitX(t);
    const minX = side === 'entry' ? anchor - 50 : anchor - STAIRS_WIDTH;
    const width = STAIRS_WIDTH + (side === 'entry' ? 50 : 45);
    calls.length = 0;
    drawValkyrienBalustrade(t, minX, minX + width);
    const image = calls.find(call => call.kind === 'image');
    assert.ok(image);
    assert.deepEqual(image.args, [Math.round(minX), VALKYRIEN_CEILING]);
    assert.equal(image.image.width, width);
    assert.equal(image.image.height, VALKYRIEN_HEIGHT + 6);
    assert.ok(calls.some(call => call.kind === 'clip'
      && call.args.join(',') === [minX, VALKYRIEN_CEILING, width, VALKYRIEN_HEIGHT + 6].join(',')));
    const fills = calls.filter(call => call.kind === 'fill' && call.canvas === image.image);
    assert.ok(fills.some(call => call.color === '#93989a'));
    assert.ok(fills.some(call => call.color === '#707577' && call.composite === 'source-atop'));
    assert.ok(fills.some(call => call.color === '#b2b7b6' && call.composite === 'source-atop'));
    const rampLeft = side === 'entry' ? 50 : 0;
    const insets = fills.filter(call => call.composite === 'source-atop');
    assert.ok(insets.every(call => call.args[0] >= rampLeft
      && call.args[0] + call.args[2] <= rampLeft + STAIRS_WIDTH));
    const border = insets.filter(call => call.color === '#707577');
    assert.equal(border.length, 5 * 24);
    for (const [index, call] of border.entries()) {
      const panel = Math.floor(index / 24);
      assert.equal(call.args[0], rampLeft + 4 + panel * 27 + index % 24);
      const localX = call.args[0] - rampLeft;
      const top = (side === 'entry' ? GROUND + VALKYRIEN_DEPTH * localX / STAIRS_WIDTH
        : VALKYRIEN_FLOOR - VALKYRIEN_DEPTH * localX / STAIRS_WIDTH) - 12 - VALKYRIEN_CEILING;
      assert.equal(call.args[1], Math.round(top) + 4);
    }
    assert.notEqual(border[0].args[1], border[23].args[1]);
    const x = 70;
    const rampX = x + (side === 'entry' ? 50 : 0);
    const y = (side === 'entry' ? GROUND + VALKYRIEN_DEPTH * x / STAIRS_WIDTH
      : VALKYRIEN_FLOOR - VALKYRIEN_DEPTH * x / STAIRS_WIDTH) - 12 - VALKYRIEN_CEILING;
    assert.ok(fills.some(call => call.color === '#d1d3d2'
      && call.args.join(',') === [rampX, Math.round(y - 1.5), 1, 3].join(',')));
  }
});
