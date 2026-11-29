# Green local train: pixel version, recipe

How the pixel train (`assets/vehicles/pixel/local-train-green*`) was made from this vector master (`local-train-green.svg`), so it can be redrawn later. The generator is `tools/vehicles/pixel_trains.py`. It is deterministic: rerunning it gives the same files.

```
python3 tools/vehicles/pixel_trains.py                    # local-train-green.* with the light layer (variant B, in the game)
python3 tools/vehicles/pixel_trains.py --no-light         # the same without the light layer (variant A)
python3 tools/vehicles/pixel_trains.py <dir> --variant A B  # both, into <dir> (A as local-train-green.*, B as local-train-green-B.*)
```

Run it in the cloud copy, not on the Mac, as with all generators.

## 1. Method (ART_BRIEF rule 4, as for the tram)

- **Reinterpret, don't render.** Every shape is redrawn on the pixel grid from the numbers in `tools/vehicles/trains.py` (`flirt_car`, `flirt_cab_window`, `common.bogie`, `common.bellows`). Nothing is downscaled from the SVG or PNG. `pixelate.py` is only for comparisons.
- **2× master, 1× sprite.** The master `local-train-green@2x.png` is 1216 × 102. `reduce()` (a 2 × 2 premultiplied box average) turns it into the game sprite `local-train-green.png`, 608 × 51.
- **2 px grid.**
  - Every straight edge is on an even coordinate.
  - Outlines and frames are 2 px of `INK` `#151a22`.
  - The smallest detail is 2 × 2.
  - Only curves and diagonals (`Canvas2x.poly` / `circle` / `ellipse`) may cut a 2 × 2 block: the nose, the cab mask, rounded corners, reflections, wheels and lamps.
- **Checks** run on every build and must pass: `check_grid() == 0` (no mixed blocks outside curves) and `check_haze() == 0` (no alpha 1–63). The script also asserts that no window overlaps a door or another window (rule 6), and that the cab mask, cab-door panel line and first side window keep clear of each other.

## 2. Scale and coordinates

- **Scale:** the SVG has 50 units per metre, and the game draws trains at `TRAIN_PPM` = 10 game px per metre. One SVG unit is therefore 1/2.5 master px.
- **x:** car-local SVG units ÷ 2.5.
- **y:** SVG units ÷ 2.5 − 2.4. This shift puts the body top (SVG y 26) exactly on 8 and the body bottom (226) on 88. The wheel bottoms (262) land on 102.4, which becomes the canvas bottom, 102.
- **Rounding:** every straight edge is rounded to the nearest even number. Curves keep their exact (fractional) points.

## 3. Layout (2× master px)

**Whole train**

| Item | SVG units | 2× px | Notes |
|---|---|---|---|
| Car length | 1000 | 400 | 3 cars |
| Gap between cars | 18 | 8 (7.2 rounded) | total width 3 × 400 + 2 × 8 = 1216 → 608 game px |
| Canvas height | 8 … 262 | 0 … 102 | roof units at the top, wheel bottoms at the bottom → 51 game px |
| Body top / bottom | 26 / 226 | 8 / 88 | |
| Roof grey | 26–60 | 8–22 | `#c6cbd0` |
| Roof shadow | 60–66 | 22–24 | `#9aa1a8` |
| Light edge under the roof | 66–76 | 24–28 | `#1f7d6b` |
| Thin light line | 158–162 | 60–62 | `#5fa898` at 0.7 over the green, as a solid colour |
| Dark lower edge | 204–226 | 80–88 | `#0a4339` |
| Body green | | | `#0f6153` |

**Side windows** (`common.window` with a frame)

- **Glass:** 78 × 66 units at y 74 → **32 × 26 px at y 28–54**, with a 2 px ink outline. The inside is 28 × 22.
- **Frame:** 2 px of `#24363a` around the glass, band **y 26–56**. Its corners are cut 2 × 2 so they look rounded, in `#1f7d6b` at the top (the light edge) and in green at the bottom.
- **Reflections:** the same two diagonal streaks as `common.window`, at 0.75 and 0.45 opacity of `#4b6b78` over `#1d2a33`, as solid colours. They are proportioned to the pane's inside and lean top-right to bottom-left.

**Doors** (`flirt_car`)

- **Surround:** 104 units → **42 px** wide, `#2b3a3e`, y 20–86.
- **Leaves:** 41 + 41 units → two 18 px leaves at +4 and +20. They share the 2 px ink line in the middle, are `#17725f` with ink outlines, and run y 24–86.
- **Door panes:** 27 × 74 units → 10 × 28 px slots at y 30–58, with one 2 px streak each.
- **Button strip:** 24 × 8 units → 10 × 4 px, `#d8f3ea`, at y 66, across the middle line.
- **Rounded corners** (Joakim, 29 Nov): the surround, both leaves and both panes have rounded top corners; the surround and leaves have square bottoms (`round_top()`, drawn with `Canvas2x.poly`, so the curves are antialiased by the reduction). The radii are in `DOOR_R`: surround 6, leaves 5, panes 4 (2× px). The vector's rx values (6, 5, 5 units = 2–2.4 px) were too small to show at 1×. The panes are rounded at the bottom too (same radius 4; `round_top(..., rb=4)`). The panes are drawn after both leaves, and each pane's streak is clipped to its pane.

**Positions** (fractions of L from `flirt_car`, × 1000 ÷ 2.5, made even; window x is the glass's left edge and door x the surround's left edge)

| Car | Windows x | Doors x | Roof AC x | Underfloor boxes x | Skirt x |
|---|---|---|---|---|---|
| Cab (nose left) | 176, 312, 356 | 244 | 200 | 160 | 24–388 |
| Middle | 20, 148, 192, 236, 344 | 84, 284 | 120, 248 | 140, 220 | 12–388 |
| Tail (nose right) | mirrored cab: 12, 56, 192 | mirrored cab: 114 | 128 | 160 | 12–376 |

**The tail car is the cab car mirrored.** In the vector master its layout is about 1–3 units off a mirror image (windows 20, 64, 192 and door 116). On the grid an exact mirror is simpler and reads the same.

**Roof, skirt and underfloor**

- **Roof AC units:** 150 × 20 units → **60 × 10 px** at y 0–10, overlapping the body's top outline. `#9aa1a8` with an ink outline, and two 18 × 2 slots (`#7d848c`) at +6 and +36, y 4.
- **Skirt:** y 86–92, `#1f2a2e`, ink outline.
- **Underfloor boxes:** 110 × 16 units → **44 × 8 px** at y 90–98, `#3a3f48`, ink outline.

**Bogies** (behind the body; `common.bogie`)

- **Frame:** 64 × 10 px at y 84–94.
- **Wheels:** r 21 → **r 8** at ±20 px from the bogie centre, centred on y 94 so their bottoms are on the last row. Tyre `#2b2e36`, hub r 3 `#8b919c`.
- **End bogies:** 240 units (96 px) in from each nose.
- **Shared (Jacobs) bogies:** under the joints, at 404 and 812.
- **In the game,** the platform strip covers the wheels: the wheel tops are about at `GROUND`, because the image's bottom is drawn at `GROUND + WHEEL_M × TRAIN_PPM` = 150 + 8.75.

**Bellows** between the cars: from 2 px before the car end, `GAP + 4` = 12 px wide, y 14–86, `#2a2d34` with an ink outline. Three 2 px lines (`#4a4e58`) at y 32, 50 and 68.

## 4. Body shapes

- **Cab nose:** `flirt_car`'s path, nose on the left, converted point by point:
  - the roof starts at SVG x 170 (→ 68);
  - the curve `Q(52,48)` runs from (14,144) up to (170,26);
  - a straight lower part runs to (4,196);
  - a rounded bottom corner `Q(2,226)` finishes at (34,226).
  - The rear end has a 6 px rounded roof corner (14 units) and a square bottom corner.
- **Middle car:** rounded roof corners (6 px) at both ends, square bottom corners.
- **Outline:** `Canvas2x.outline_mask` paints a 2 px ink ring inside the body shape. It is exact on straight edges and approximate on the curved nose, the same as on the tram.

## 5. Cab end (Joakim's cab-window rules, 29 Nov)

These rules come from the vector fixes made just before the pixel version. `cab_mask()` repeats the maths of `trains.py` `flirt_cab_window`; keep the two in step if either changes.

1. **Dark grey mask** `#2b3237` with a 2 px ink outline. Its nose-side edge stays **36 units from the nose outline, measured at right angles to the curve**: three times the old cab window's distance of about 12. It is built by offsetting the nose outline (lower straight + curve + flat roof) along its inward normal.
2. **Flat top and bottom.**
   - Vector: the side windows' frame band (69–145).
   - Pixel: **y 24–58**, one 2 px step outside the side-window frame band (26–56). This makes a 2 px grey gap show between the mask's outline and the cab pane's outline, as in the vector.
3. **Rounded corners** (12 units → 4.8 px) where the nose-side edge meets the top and the bottom.
4. **Cab pane** (the single window):
   - It starts **where the mask's curve ends at the top** (curve top + corner radius: 158 units → **x 64**).
   - It is **60 % of 82 units** = 49 units wide (→ **x 64–82**, 18 px).
   - It has the same height and outline as the side windows (glass y 28–54).
   - **Its reflections use the side windows' angle:** they are laid out for a 32 px pane and clipped to the narrow one (`glass(..., ref_w=32)`), so they lean exactly like the side windows'.
5. **Mask end:** 8 units behind the pane, +2 px for the mask's own outline → **x 88**.
6. **Cab-door panel line:** `#0a4339`, 2 px at **x 104**, y 24–86. The vector's second line (the one that crossed the old cab window) was removed with the vector fix.
7. **Lamps** (from the Vy photos; the vector master has none): an oval, taller than wide, the same as the tram's. INK bezel 5 × 7, core 3 × 5 and a 2 × 2 glint, centred 12 px from the nose end at y 74 (low on the nose).
   - **Front:** warm white `#ffe9a8`.
   - **Rear:** red `#e0262f`.

## 6. Mirroring and reflections

- **No mirroring overall.** The train drives left (`src/render/scenes.ts`: `passing(barT(26) + 0.5, W + 10, -210)`), and the vector master already has the cab, so the front, on the left. It is drawn as it stands.
- **The tail car** is the cab car drawn nose-left and then mirrored with `Canvas2x.mirror()`.
- **Drawn after the flip** (with mirrored x), so every reflection and door streak along the train leans and sits the same way:
  - side windows;
  - doors;
  - the cab pane.
- **Mirrored with the car:** the mask, the panel line and the lamp. They are symmetric enough. The lamp's glint moves to the other side, as on the tram.
- **No sign:** this train has no destination sign, so `sign` is null in the json.

## 7. Outputs (`assets/vehicles/pixel/`)

| File | Size | Notes |
|---|---|---|
| `local-train-green@2x.png` | 1216 × 102 | master, for editing and checks only |
| `local-train-green.png` | 608 × 51 | game sprite: 1 px = 1 game px; wheel bottoms on the last row; front on the **left** |
| `local-train-green.json` | | `w` 608, `h` 51, `ppm` 10, `front` "left", `sign` null, `roof` 47 (the body top, 47 px above the wheel bottoms), `light` {file, cell [640, 83], padding 16} |
| `local-train-green-light.png` | 640 × 83 | light layer, 16 px padding on every side; drawn with `screen`. Left out with `--no-light` (variant A), and the json then has no `light` |

**Size change.** The hi-res master was drawn smoothly at about 607 × 52. The pixel sprite is **608 × 51**; the game takes the width from the json. The body top is 47 px above the wheel bottoms, and the roof AC units add 4 px more.

## 8. Light layer (variant B; approved by Joakim, 29 Nov, in the game)

This is the tram's `light_layer` recipe:
- smooth Gaussian glow, no dither;
- 16 px padding;
- warm head-lamp halo and a hot core on the left nose, with a short beam ahead that fades out before the canvas edge;
- an equally strong red halo and core on the right nose, with no beam;
- drawn by the game with `screen` blending at `(round(x) − 16, top − 16)`.

## 9. Preview (contact sheet)

The scene is Sandvika stasjon, pre-chorus 1. The green train enters from the right at `barT(26) + 0.5` ≈ 49.72 s. `window.__oslo.snap(49.6)` is the background without the train.

`tools/vehicles/pixel_preview.py` now takes options for long vehicles. The tram defaults are unchanged.

```
python3 tools/vehicles/pixel_preview.py bg.png out.png assets/vehicles/hires/local-train-green.png 10 \
  "A (lamps painted, no glow):<dir>/local-train-green.png:<dir>/local-train-green@2x.png:note" \
  --ground 159 --y0 76 --y1 166 --roof 47 --girl-ground 150 --xat 14,-302 --cover 150
```

| Option | Value | Why |
|---|---|---|
| `--ground` | 159 | the sprite bottom (150 + 8.75, rounded) |
| `--cover` | 150 | pastes the platform back over the wheels, as in the game |
| `--xat` | 14,-302 | one row for the front and one for the rear, since the train is wider than the 320 px screen |
| `--girl-ground` | 150 | the front girl stands on the platform |

## 10. In the game (29 Nov)

- **`src/render/scenes.ts`:**
  - imports `assets/vehicles/pixel/local-train-green.png`, its `-light.png` and its json, instead of `hires/local-train-green.png`;
  - `TrainRun` has an optional `pixel` {w, h, light, pad}, set from the json for the green train;
  - `drawTrains` uses `pixel.w` as the width for the train path. It draws the sprite unsmoothed at whole game px, `ctx.drawImage(img, round(x), round(GROUND + WHEEL_M * TRAIN_PPM) - h)`. Then it screen-blends the light layer at `(round(x) − pad, top − pad)`, right after the train, so the glow sits behind the platform roof and the girls.
  - The tomato soup train and the airport express still use their hi-res masters through `drawVehicle`.
- **Checks:**
  - `tsc --noEmit` is clean.
  - `node --test`: 45 pass, 3 fail. The same 3 fail without this change (skyline work): «skyline is placeable…», «far skyline draws after the sun…» and «default level fills the Neon horizon…».
  - Game snapshots at 50.4–54.6 s show the train crisp, the head lamp leading and the red tail glow.
- **Not done:**
  - The hi-res `local-train-green.png` and `.svg` stay as masters.
  - The old parked 1× version (`assets/sprites/train-green.png`) is untouched.
  - **No Neon Oslo recolour:** the green train runs only in Sandvika stasjon.
