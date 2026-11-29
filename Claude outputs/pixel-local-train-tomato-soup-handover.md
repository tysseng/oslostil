# Pixel tomato soup train: hand-over (29 Nov)

The tomato soup local train (NSB type 69) is now a pixel sprite in the game, at Sandvika stasjon in verse 1.

## Files

- **Generator:** `tools/vehicles/pixel_trains.py --tomato` (run in the cloud copy, not on the Mac). It builds variant C, the approved one. `--variant A B C` builds study copies.
- **Output:** `assets/vehicles/pixel/`
  - `local-train-tomato-soup.png`: the 1× sprite, **548 × 48**, front on the right, wheel bottoms on the last row.
  - `local-train-tomato-soup@2x.png`: the 2× master.
  - `local-train-tomato-soup-light.png`: 676 × 176, padding 64, drawn with `screen`. It holds two warm head lights on the right nose, each with a long horizontal beam: one out of the roof lamp box, one low where the grey band meets the red. There is one red tail glow, low on the left nose only.
  - `local-train-tomato-soup-glow.png`: 676 × 176, padding 64, drawn with `screen`. It is a warm glow round the lit side and door windows; the small cab windows stay dark.
  - `local-train-tomato-soup.json`: `w`, `h`, `ppm` 10, `front` right, `roof` 46, plus `light` and `glow` (`file`, `cell`, `padding`).

## Code (`src/render/scenes.ts`)

- The tomato train imports now point at the pixel PNG, the light and glow PNGs, and the json, instead of `hires/local-train-tomato-soup.png`.
- Its `TRAIN_RUNS` entry has a `pixel` block: `w` and `h` from the json, plus `light`, `glow` and `pad`.
- `PixelTrain` has an optional `glow`. `drawTrains` draws the glow and then the light with `screen`, right after the train, so both sit behind the platform roof and the girls.
- The width passed to `stoppingTrain` is now the json's 548, which was about 550 before. The nose still stops at `NOSE_STOP`.

## Checks

- `npx tsc --noEmit` passes.
- `node --test tests/*.mjs` gives 57 pass and 3 fail: skyline tests 15, 23 and 29. All three fail without this change too.
- The game was snapped at t 19, 22.5 and 24.5 (`pixel-local-train-tomato-soup-b05-ingame.png`).
