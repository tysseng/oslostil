# Pixel Tokyoslo tram in the game: hand-over (29 Nov)

The two-car green-and-cream Tokyoslo tram (trams due after 1:42) is now a pixel sprite.

## Assets (`assets/vehicles/pixel/`, made by `tools/vehicles/pixel_trams.py`, `build_tokyo`)

| File | Size | Notes |
|---|---|---|
| `tram-tokyo.png` | 304 × 42 | 1 image px = 1 game px; wheel bottoms on the last row; front (head lamp) on the **left**; roof 38 |
| `tram-tokyo-glow.png` | 336 × 74 | warm window glow, padding 16; `screen`, drawn right after the tram (behind the characters) |
| `tram-tokyo-light.png` | 336 × 74 | head/tail lamp light, padding 16; `screen`, in front of the characters |
| `tram-tokyo.json` | | `w`, `h`, `front`, `roof` (38), `sign` null, `glow`, `light` |
| `tram-tokyo@2x.png` | 608 × 84 | the 2× master (editing and checks only) |

Physics unchanged: 304 vs `TRAM_LEN` 305, `TRAM_ROOF` 38.

## Code changes (`src/render/sprites.ts`)
- Imports the pixel `tram-tokyo.png`, `-glow.png`, `-light.png` and `tram-tokyo.json` instead of the hi-res `tram-tokyo.png`.
- `drawTram` (tokyo): draws the sprite unsmoothed at whole game px, then the glow with `screen`.
- `drawTramLight`: no longer skips Tokyoslo trams; uses the Tokyoslo light layer and json size for them.
- `drawLampLights`: the street-lamp clip uses the Tokyoslo json size for Tokyoslo trams.
- Unused imports `drawVehicle` and `TRAM_PPM` removed.

## Checks
- `tsc --noEmit`: clean.
- `node --test tests/*.mjs`: 69 pass, 3 fail; the same 3 fail without this change (skyline tests).
- Game snapshots at 104.6, 105.4 and 116.4 s: crisp tram, glowing windows, head lamp leads.
