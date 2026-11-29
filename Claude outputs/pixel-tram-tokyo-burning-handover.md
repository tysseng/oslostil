# Burning Tokyoslo tram in Kollektivkaos: hand-over (29 Nov)

The tilted vector burning trams are gone. Kollektivkaos now has **two** upright pixel burning Tokyoslo trams in the background.

## Assets (`assets/vehicles/pixel/`, `tools/vehicles/pixel_trams.py` → `build_tokyo_burning`)

| File | Size | Notes |
|---|---|---|
| `tram-tokyo-burning.png` | 304 × 42 | static body, wheel bottoms on the last row, roof 38 |
| `tram-tokyo-burning-flames.png` | 8 cells × 304 × 68 (stacked vertically) | 12 fps; the sprite's origin is at (0, 26) in each cell |
| `tram-tokyo-burning-glow.png` | 8 cells × 336 × 100 (stacked vertically) | `screen`; cell origin = sprite origin − (16, 26 + 16) |
| `tram-tokyo-burning.json` | | `w`, `h`, `flames` {file, frames, fps, cell, top}, `glow` {…, padding, top}, `smoke` [[x, y], …] (tips of the roof flames, relative to the sprite's top-left) |

## Code (`src/render/scenes.ts`)
- The imports now point to the pixel files. `BT_SET`, `darkTram`, `fireSprite` and the hi-res `tram-burning` imports are removed.
- `drawBurningTrams(t, bx)`: two trams, `BT_AT = [barT(59.5), barT(66.5)]`. Each is centred on screen at its time and scrolls with `BT_PARALLAX` 0.7, with its wheels on GROUND (`BT_LIFT` 0). The drawing order is body, flame frame, glow (`screen`), then smoke puffs from `fire.png` at the json anchors. The second tram starts 3 frames later in the flame loop.
- The times sit between the tram obstacles (117.1, 125.0 and 132.8 s) and before the boss intro.

## Checks
- `tsc --noEmit`: clean. `node --test`: 72 pass, 3 fail; the failing tests are the existing skyline tests.
- Snapshots at 115.1 s and 128.9 s: both trams are crisp and burning.

## Not removed
- `assets/vehicles/hires/tram-burning.*` and `tools/vehicles/burning_tram.py` are no longer used by the game. They are kept on disk.
