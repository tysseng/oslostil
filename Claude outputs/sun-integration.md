# Neon Oslo sun: integration (28 Nov)

Replace the procedural sun in Neon Oslo and the boss fight with the pixel-art sun.

## Assets (already in the repo; don't regenerate)

- `assets/backgrounds/sun.png` (70 × 70): pink disc. Its stripes are transparent, so the sky shows through.
- `assets/backgrounds/sun-light.png` (102 × 102): smooth glow, padded 16 px on every side. Draw it BEHIND the disc.
- `assets/backgrounds/sun-boss.png` + `sun-boss-light.png`: the red version for the boss fight. Same sizes.
- `assets/backgrounds/sun.json`: `w`, `h`, `light.padding` (16) and `centre` ([160, 62] in game px).
- Generator: `python3 tools/landmarks/sun_pixel.py` (don't run it as part of the build).

## Code (`src/render/scenes.ts`)

1. Add these imports beside the other asset imports:
   ```ts
   import sunUrl from '../../assets/backgrounds/sun.png';
   import sunLightUrl from '../../assets/backgrounds/sun-light.png';
   import sunBossUrl from '../../assets/backgrounds/sun-boss.png';
   import sunBossLightUrl from '../../assets/backgrounds/sun-boss-light.png';
   import sunMeta from '../../assets/backgrounds/sun.json';
   ```
2. Add this above `export function sky(...)`:
   ```ts
   /** The pixel synthwave sun (tools/landmarks/sun_pixel.py): pink for Neon Oslo, red for the boss fight. Fixed on screen
    * (no parallax), behind every skyline. The padded glow is drawn first, behind the disc. */
   export const SUN_IMAGES = {
     neon: { disc: loadImage(sunUrl), light: loadImage(sunLightUrl) },
     boss: { disc: loadImage(sunBossUrl), light: loadImage(sunBossLightUrl) },
   };

   function drawSun(name: 'neon' | 'boss'): void {
     const { disc, light } = SUN_IMAGES[name];
     const x = Math.round(W / 2 - sunMeta.w / 2), y = Math.round(sunMeta.centre[1] - sunMeta.h / 2);
     const pad = sunMeta.light.padding;
     ctx.save();
     ctx.imageSmoothingEnabled = false;
     if (ready(light)) ctx.drawImage(light, x - pad, y - pad);
     if (ready(disc)) ctx.drawImage(disc, x, y);
     ctx.restore();
   }
   ```
3. In the `name === 'neon' || name === 'boss'` branch of `drawScene`, replace the whole procedural sun with `drawSun(name);`. The procedural sun is the block from `ctx.save(); ctx.beginPath(); ctx.arc(W / 2, 55, 30, ...)` through its `ctx.restore();`. Keep `drawFarBackgroundItems?.()` and everything after it unchanged.

Rules:
- Draw the sun right after the sky and before `drawFarBackgroundItems`, so it sits behind the filler skylines and the landmark skylines. Draw order: sky → sun glow → sun disc → far items / skylines.
- The sun is fixed on screen (no parallax). The disc's top-left is (125, 27), the glow's is (109, 11).
- Always draw at whole-pixel coordinates with smoothing off.
- Draw nothing until the images have loaded (`ready`).

## Test (`tests/barcode-skyline.test.mjs`, the test «far skyline draws after the sun…»)

The sun used to be found as `rect y === 25 && h === 27`. It is now two `drawImage` calls. Mark the neon sun images as loaded around `drawScene`, then find the calls by their `src`:
```js
for (const img of Object.values(SUN_IMAGES.neon)) { img.complete = true; img.naturalWidth = 1; }
drawScene('neon', 60, 0, 0, undefined, () => calls.push({ kind: 'near' }), () => calls.push({ kind: 'far' }));
for (const img of Object.values(SUN_IMAGES.neon)) { img.complete = false; img.naturalWidth = 0; }
const glow = calls.findIndex(c => c.kind === 'image' && c.image.src.includes('sun-light.png'));
const sun = calls.findIndex(c => c.kind === 'image' && c.image.src.includes('sun.png') && !c.image.src.includes('light'));
assert.ok(glow !== -1 && glow < sun);
assert.deepEqual([calls[sun].x, calls[sun].y], [W / 2 - 35, 62 - 35]);
```
Also import `SUN_IMAGES` from `/src/render/scenes.ts`.

Known, not caused by the sun: the same test's last line, `assert.equal(calls.at(-1).kind, 'near')`, already fails. The neon shade draws a rect after the near layer on purpose (see `neon-background-shade.test.mjs`), so that line needs updating.

## Status

Done in the repo on 28 Nov. `tsc --noEmit` passes. All tests pass except the old `calls.at(-1)` line above.
