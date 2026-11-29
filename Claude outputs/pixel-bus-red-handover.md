# Pixel red and green buses in the game: hand-over (29 Nov)

The red city bus is now a pixel sprite in two drawn versions, and the green regional bus a pixel sprite in the same style, all wired into the intro bus terminal.

**Update (later, 29 Nov):** `bus-green.png` (198 × 48, front right, 3 axles, BUS_PPM 13.2, `.json`, `@2x.png`) added and used for both waiting green buses; the roof pods on all buses now have rounded top corners (`POD_R` in `pixel_buses.py`). `drawBuses` now draws every bus with `drawPixelBus`; `WAITING_BUSES` carries each sprite's json size, and the unused `BUS_PPM` constant became a comment (the scale is baked into the sprites). No bus uses `drawVehicle` any more.

**Update 2 (29 Nov):** the doors of `bus-red` and `bus-green` have rounded top corners on the frame and on both panes (`DOOR_R` in `pixel_buses.py`). Sprite sizes and json are unchanged, so no code change.

## Assets (`assets/vehicles/pixel/`, made by `tools/vehicles/pixel_buses.py`)

| File | Size | Notes |
|---|---|---|
| `bus-red.png` | 158 × 48 | door side, front on the **right**; 1 image px = 1 game px at `BUS_PPM` 13.2; wheel bottoms on the last row; no light layer |
| `bus-red-left.png` | 127 × 38 | the **other side** (no doors), front on the **left**; its own drawing at 0.8 × `BUS_PPM` (10.56), for the bus driving through |
| `bus-red-left-light.png` | 207 × 118 | light layer, 40 px padding on all sides: warm head-lamp halo + a long light cone ahead, tilted down so it reaches the road, red tail glow as strong; everything clipped at road level; draw with `screen` |
| `bus-red*.json` | | `w`, `h`, `ppm`, `front`, `roof` (43 / 35), `sign` destination-sign bounds, `light` {file, cell, padding} or null |
| `*@2x.png` | | the 2× masters (editing and checks only) |

Look chosen from contact sheet b01: variant A (continuous glazing, slanted reflections), no panes. Destination signs use the existing 3 × 5 pixel font and amber «130 SKØYEN» / «230 ILA» text; `bus-red-left` gets the same route, drawn after mirroring so it stays readable.
The hi-res vector masters (`assets/vehicles/hires/bus-red.svg`, new `bus-red-left.svg`) keep a blank black sign
box; `tools/vehicles/pixel_buses.py` paints the pixel-font route on each pixel sprite and records its bounds in JSON.

## Code changes (`src/render/scenes.ts`, `drawBuses` only)

- Imports `pixel/bus-red.png` + `.json`, `pixel/bus-red-left.png` + `-light.png` + `.json`; the hi-res `bus-red.png` import is gone.
- New `drawPixelBus(img, x, y, w, h)`: unsmoothed at whole game px, `drawImage(img, round(x), round(y) - h)`, culled with `horizontalBounds()`.
- Driving bus: `bus-red-left` instead of the mirrored hi-res bus (no `flip`, no `ppm` in `DRIVING_BUS` any more). Same path, speed and `brightness(80%)` filter. The ±0.35 px bounce now rounds away at whole px.
- Its light layer is drawn **right after it** with `screen` at `(round(x) - pad, round(y) - h - pad)`, pad from the json (now 40), so the light stays **behind the waiting buses, the girls and the enemies** (Joakim, 29 Nov).
- Waiting buses: the red and green pixel sprites use `drawPixelBus`; their destination signs are baked into the sprites.

## Checks (cloud copy of the current Mac tree)
- `tsc --noEmit`: clean.
- `node --test tests/*.mjs`: 58 pass, 5 fail. The same 5 fail without this change (skyline/filler tests and two Sandvika train/cone tests from other work).
- Game snapshots at 2.2 s, 3.0 s, 4.0 s (driving bus with cone and tail glow, behind the green bus, pillars and enemies) and 9.0 s (waiting red bus).

## Not done
- `drawVehicle`'s `flip` / amber-sign logic in `draw.ts` is no longer used by the buses; left as it is.
- The articulated red bus is still hi-res only (not in the game).
