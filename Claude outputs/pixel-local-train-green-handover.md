# Green local train in the game: hand-over (29 Nov)

The green local train (Vy FLIRT, 3 cars) is now a pixel sprite with a lamp light layer, wired into Sandvika stasjon.

## Assets (`assets/vehicles/pixel/`, made by `tools/vehicles/pixel_trains.py`)

| File | Size | Notes |
|---|---|---|
| `local-train-green.png` | 608 × 51 | 1 image px = 1 game px; wheel bottoms on the last row; front (head lamp) on the **left** |
| `local-train-green-light.png` | 640 × 83 | light layer, 16 px padding on all sides; draw with `screen` |
| `local-train-green.json` | | `w`, `h`, `ppm` 10, `front`, `sign` null, `roof` 47, `light` {file, cell, padding} |
| `local-train-green@2x.png` | 1216 × 102 | the 2× master (for editing and checks only, not used by the game) |

The recipe for redoing it is next to the vector master: `assets/vehicles/hires/local-train-green-pixel.md`.

## Code change (`src/render/scenes.ts`, small and targeted)

- **Imports** the pixel PNG, its light PNG and its json instead of `hires/local-train-green.png`.
- **`TrainRun`** gets an optional `pixel` {w, h, light, pad}; the green run sets it from the json.
- **`drawTrains`**, for a pixel run:
  - uses `pixel.w` as the train's width for its path (instead of `meta(img).box[2] * TRAIN_PPM / HIRES_PPM`);
  - draws the sprite unsmoothed at `(round(x), round(GROUND + WHEEL_M * TRAIN_PPM) - h)`;
  - screen-blends the light at `(round(x) - 16, top - 16)`, right after the train, so it sits behind the platform roof and the girls.
- **Other trains:** the tomato soup train and the airport express are unchanged (hi-res, `drawVehicle`).

## Checks (cloud copy of the current Mac tree)

- **`tsc --noEmit`:** clean.
- **`node --test tests/*.mjs`:** 45 pass, 3 fail. The same 3 fail without this change; they come from the skyline work:
  - «skyline is placeable…»;
  - «far skyline draws after the sun…»;
  - «default level fills the Neon horizon…».
- **Game snapshots** at 50.4, 51.2, 53.0 and 54.6 s: the train is crisp, the head lamp leads with its beam, the red tail glow shows, and the train is gone by 54.6 s.
