# Pixel tram in the game: hand-over (28 Nov)

The new light-blue tram and its Neon Oslo recolour are now pixel sprites, wired into the game.

## Assets (`assets/vehicles/pixel/`, made by `tools/vehicles/pixel_trams.py`)

| File | Size | Notes |
|---|---|---|
| `tram-new.png` | 305 × 42 | 1 image px = 1 game px; wheel bottoms on the last row; front (head lamp, «13» sign) on the **left** |
| `tram-new-light.png` | 337 × 74 | light layer, 16 px padding on all sides; draw with `screen` |
| `tram-new.json` | | `w`, `h`, `front`, `roof` (38), `sign` [19, 9, 12, 9], `light` {file, cell, padding} |
| `tram-neon*.png/.json` | same | Neon Oslo: cyan body, pink rails and sign, cyan head lamp, pink tail lamp |
| `*@2x.png` | 610 × 88 | the 2× masters (for editing and checks only, not used by the game) |

Physics unchanged: `TRAM_LEN` 305 and `TRAM_ROOF` 38 still match.

## Code changes (small, targeted)

**`src/render/sprites.ts`**
- Imports the pixel `tram-new.png` / `tram-neon.png`, their `-light.png` layers and `tram-new.json` instead of the hi-res masters.
- `drawTram`: classic and Neon Oslo trams are drawn **unsmoothed at whole game px**: `ctx.drawImage(img, round(x), round(y) - h)`. The Tokyoslo tram (after 1:42, `isTokyoTram`) still uses the hi-res `tram-tokyo.png` through `drawVehicle`.
- New `drawTramLight`: screen-blends the tram's light layer at `(round(x) - 16, round(GROUND - enemyHeight) - h - 16)`. Called from `drawLampLights` **after** its clip is restored, so the tram's own lamps aren't clipped away. Not drawn for Tokyoslo trams.
- `drawLampLights`: the clip that keeps street-lamp light off the tram's side now uses the pixel size from `tram-new.json` instead of the hi-res `meta()` box. `meta` and `HIRES_PPM` are no longer imported there.

**`src/ui/editor.ts`**
- The editor's tram icon uses the pixel `tram-new.png`, with `image-rendering: pixelated`.

## Checks (cloud copy of the current Mac tree)
- `tsc --noEmit`: clean.
- `node --test tests/*.mjs`: 44 pass, 1 fail. The failure was there before this change: «far skyline draws after the sun and before ground and near assets, with generated skyline hidden» (from the sun/skyline work).
- Game snapshots at 69.6 s (Neon Oslo) and 90.4 / 91.6 s (British Oslo): the tram is crisp, the head lamp leads, the light layer shows.

## Not done
- `assets/vehicles/hires/tram-neon.png` (from `neon_tram.py`) and the hi-res `tram-new.png` are no longer used by `drawTram` or the editor. They're kept as masters.
- The other vehicles are still hi-res. Next up: the two local trains.
