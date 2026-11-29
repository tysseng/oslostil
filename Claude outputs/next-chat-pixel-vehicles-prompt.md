You are the ART side of the Oslo-stil project. The repo is on my Mac at `~/git/tysseng/oslostil`; ask for access to that folder. Keep replies short. Show me ONE contact sheet per batch, at 3× nearest-neighbour, with the vehicle on the scene it appears in and a girl sprite for scale. Don't send one image per variant.

## Task: pixel versions of the game's vehicles

Today the game draws the vehicles from their hi-res vector masters, scaled down and smoothed. I want real pixel art instead.

- **Reinterpret, don't render.** Take proportions, colours and features from the vector master and its photo references, then redraw on the pixel grid.
  - Simplify where the grid demands it.
  - Give each detail a deliberate pixel size: windows, doors, wheels, light strips, the destination sign.
  - A plain downscale of the SVG/PNG is not acceptable. `tools/vehicles/pixelate.py` is for quick comparisons only.
- **Drawn at 2×, delivered at 1×.** Each vehicle is drawn at twice the in-game width and height (4× the pixels). It is then reduced 2:1 to the in-game size, which gives a little antialiasing.
  - **Everything on a 2 px grid in the 2× master.** Every edge of a horizontal or vertical shape starts and ends on an even coordinate. Outlines, panel lines, window frames and the like are **2 px wide**, so each becomes exactly one solid 1 px line after the reduction.
  - Only curves and diagonals (wheels, sloped noses, rounded corners) produce in-between tones when reduced. That is the antialiasing we want.
  - **The smallest detail is 2 × 2 px** in the 2× master (1 game px). Nothing smaller, or it turns into mush.
  - **Reduction:** a 2 × 2 box average with premultiplied alpha. Pixels on the silhouette edge come out half-transparent. That's OK, but check that no pixel has alpha between 1 and 63 (stray haze).
  - **Outline colour:** the masters' `INK` `#151a22`. No pure black unless a vehicle-specific rule asks for it.
- **This replaces the old pixel rule.** ART_BRIEF rule 4 (exactly 1 px outlines, no blending) and the parked `tools/vehicles/pixel_trains.py` (1× drawing, no antialiasing) are superseded. Update ART_BRIEF when the first vehicle is approved.

## Vehicles and their in-game sizes

`assets/vehicles/hires/*.png` are 100 px per metre. Ground line = the wheel bottoms (the last row of the trimmed image). The game draws them at these scales (game px per metre); the 2× masters are double these sizes:

| Vehicle | Master | Used in | ppm | 1× size (w × h) |
|---|---|---|---|---|
| Tram, new light-blue (5 sections) | `tram-new` | tram obstacle (`drawTram`, `src/render/sprites.ts`); also the editor icon | 10 (`TRAM_PPM`) | 305 × 43 |
| Tram, Neon Oslo (cyan recolour of tram-new) | `tram-neon` (`tools/vehicles/neon_tram.py`) | tram obstacle in Neon Oslo | 10 | 305 × 43 |
| Tram, Tokyoslo (2 identical cars) | `tram-tokyo` | tram obstacle after 1:42 | 10 | 304 × 42 |
| Burning tram (3 sections, damaged) | `tram-burning` (+ `.json` flame/smoke anchors in SVG units, 50 per m) | chaos background, tilted, darkened, parallax 0.35 | 6 (`BT_PPM`) | 109 × 27 |
| Local train, tomato soup (3 cars) | `local-train-tomato-soup` | Sandvika stasjon (verse 1: brakes and stops by the machines) | 10 (`TRAIN_PPM`) | 550 × 49 |
| Local train, green (3 cars) | `local-train-green` | Sandvika stasjon (pre-chorus 1) | 10 | 607 × 52 |
| Airport express (3 cars) | `airport-express` | Sandvika stasjon | 10 | 608 × 50 |
| Subway, new (3 cars) | `subway-new` | level 4, «LANGUAGE CHANGED» (`drawSubway`) | 10 | 549 × 46 |
| Subway, old (3 cars) | `subway-old` | Valkyrien station (`src/render/valkyrien.ts`, `SUBWAY_PPM`) | 10 | 528 × 44 |
| Bus, green (3 axles) | `bus-green` | intro bus terminal | 13.2 (`BUS_PPM`) | 201 × 49 |
| Bus, red | `bus-red` | intro: waiting, and one driving through mirrored at 0.8 × `BUS_PPM` (about 129 × 39) | 13.2 | 161 × 49 |
| Bus, red, articulated | `bus-red-articulated` | not in the game yet | 13.2 | 242 × 49 |

Ask me which ones come first. My suggestion: the new tram (the main gameplay obstacle), then the two local trains and the buses.

## How the game draws vehicles now (for the code hand-over, not for you to change)

- The canvas is 320 × 180 game px, at `RES = 4` canvas px per game px. `drawVehicle(img, x, y, ppm, flip)` in `src/render/draw.ts`:
  - trims the image to its alpha box (`meta()`);
  - draws it **smoothed** with its left end at x and its wheel bottoms on y;
  - when `flip` is set (the red bus driving through), redraws the destination sign the right way round. It finds the sign by its **amber text pixels** (R > 200, 130 < G < 210, B < 90) plus 14 hi-res px of padding.
- Pixel sprites must instead be drawn unsmoothed, at whole game px and 1 image px = 1 game px. That is a code change: say so in the hand-over, don't wire it yourself.
  - A mirrored bus needs its sign handled. Either deliver the sign's rectangle in the json, or keep the sign symmetric and readable.
- **Trains:** the wheel *tops* are level with the platform (GROUND). `WHEEL_M = 0.875` m from wheel bottoms to wheel tops, which is 8.75 px at 10 ppm. The platform strip covers the wheels. Keep that geometry.
- **Tram physics:** `TRAM_LEN = 305` px long. The walkable roof is `TRAM_ROOF = 38` px above the wheel bottoms; roof boxes may stick up a little. Keep the roof line where it is, or tell the code side the new numbers.
- **Burning tram:** the code places flames and smoke from the json anchors (SVG units, 50 per m) and tilts the tram. A pixel version needs the anchors in its own pixel coordinates.

## Style rules (read ART_BRIEF.md «Vehicles» and «Vehicle-specific fixes» in full)

- No logos or company marks at all: no Vy, Ruter, Flytoget or Sporveien, no «#», no «VT».
- Side views only. A sloped nose is fine in profile.
- Buses: wheels **in front** of the body, sitting in dark wheel arches. Trains, subways and trams: bogies **behind** the body.
- No pantographs.
- Destination signs: amber text. Green bus «230 ILA», red bus «130 SKØYEN», new tram «13 LILLEAKER». Hand-place the text as a pixel font that fits the sign at 1×. Draw it at 2× on the 2 px grid, so each letter stroke is 1 game px.
- Subways: all windows lit warm yellow from inside. New subway: steep slanted ends in body colour, no black cab end. Old subway: square ends, black window frames, blue panels, single-car units with no gangways.
- Articulated bus: the body extends about 2.5 m behind the rear wheel.
- Tokyoslo tram: green and cream, identical cars joined by a coupler, vertical end walls, small rounded corners, single doors.
- The approved pixel neon cars (`assets/sprites/neon-countach*.png`, `neon-testarossa*.png`, from `tools/sprites/neon_cars_preview.py`) show the project's pixel-vehicle look in Neon Oslo, including a separate light layer padded 16 px. If a vehicle gets lit windows or headlights that glow, ask whether it should get a light layer the same way.

## Outputs (proposal; confirm with me in your first reply)

- `assets/vehicles/pixel/<name>@2x.png`: the 2× master (kept, so it can be edited and checked).
- `assets/vehicles/pixel/<name>.png`: the in-game 1× sprite, trimmed, wheel bottoms on the last row.
- `assets/vehicles/pixel/<name>.json`: `{"file", "w", "h", "ppm", "source", "sign": [x, y, w, h] or null, …}`, plus anchors where needed (burning tram flames and smoke, tram roof line).
- **Generators:**
  - `tools/vehicles/pixel2x.py`: shared helpers, i.e. the 2 px grid canvas, rect/line/arc on the grid, the 2:1 reduce, a check that every straight edge is on an even coordinate, and the alpha-haze check.
  - One script per family: `pixel_trams.py`, `pixel_trains.py` (replacing the parked one; move the old one to `_to_delete/`), `pixel_buses.py`, `pixel_subways.py`.
  - Deterministic or seeded, and rebuildable.
- **Previews** in `Claude outputs/`:
  - the 1× sprite on its scene, at 3× nearest-neighbour;
  - beside it, the hi-res master scaled to the same size;
  - the 2× master at 2×, to show the grid.

## Working method

- **Where to work:** in the cloud workspace (Pillow and Playwright are installed). Read the vector generators in `tools/vehicles/` (`common.py`, `trams.py`, `trains.py`, `road.py`, `subways.py`) for exact proportions and colours. Stage them, the hi-res PNGs and the reference photos in `inspiration/vehicles/<type>/`.
- **Writing to the Mac:** use `device_commit_files`, staging each round in a new folder (`/mnt/user-data/outputs/bNN/`).
  - Before overwriting a file on the Mac, check that its md5 still matches what you staged.
  - After committing, verify: md5 for scripts and json, and md5 of `Image.open(f).convert('RGBA').tobytes()` for PNGs.
- **Don't** delete on the Mac (move unwanted files to `_to_delete/`), and don't run generators on the Mac.
- **Wiring into the game** is a code task. Don't do it unless I ask. When I do:
  - make a small, targeted edit in the Mac copy;
  - type-check and run the tests in the cloud. The Mac VM can't run the project's native node binaries, so tar `src tests assets package.json pnpm-lock.yaml tsconfig.json vite.config.ts index.html`, stage it, then `pnpm install` + `tsc --noEmit` + `node --test tests/*.mjs`;
  - write me pasteable hand-over notes in `Claude outputs/`.
  - Known stale assertion: `tests/barcode-skyline.test.mjs` expects `calls.at(-1).kind === 'near'`, but the neon shade now draws after the near layer.
- **When done:** update the Vehicles table in `ASSETS.md`. Add my new rules to `ART_BRIEF.md` (Vehicles) and replace rule 4 there with the 2× method.

## Start by

1. Read ART_BRIEF.md (Vehicles sections), the vehicle part of ASSETS.md, `tools/vehicles/common.py`, and the generator for the first vehicle.
2. Look at that vehicle's hi-res master and photo references.
3. Send ONE contact sheet of the first vehicle in 2–3 interpretations (for example outline weight, or how much detail to keep), each at 1× on its scene and as the 2× master. Do this before doing the rest.
