# Art brief: how art is made for Oslo-stil

This is the handover for anyone (human or AI) making art for the game. Read it fully before drawing anything. It holds the style rules Joakim has given so far; follow them even when a reference photo shows something different.

## The game in one paragraph

**Oslo-stil** is a side-scrolling rhythm game and music video in the browser, built around the song «Oslostil» (122 BPM, late-80s freestyle).

- **The story:** two girls, Victoria and her friend, and the ticket machine «Automat Victoria» run from Sandvika stasjon through a glitching neon Oslo. They become ninjas and finish with a boss fight against Kaos-trikken.
- **The screen:** 320 × 180 pixels, scaled up with hard pixel edges. A girl is about 30 px tall.
- **The code:** TypeScript + Vite + Canvas 2D in `src/`, served with `pnpm dev`.

## Who owns what

| Area | Owner | Notes |
|---|---|---|
| `assets/` (sprites, vehicles, audio) | art | |
| `tools/sprites/`, `tools/vehicles/` | art | the generators that make the art |
| `ASSETS.md` | art | keep the status tables current |
| `ART_BRIEF.md` | art | add new rules here when Joakim gives them |
| `src/`, `index.html`, config files, `README.md` | code | the art side never edits these |
| `inspiration/` | Joakim | reference photos; read only |

The two sides meet in `ASSETS.md`:
- The code side adds rows to **Requests** with a file name, size and frame layout.
- The art side delivers the file and ticks the row off.

When a PNG in `assets/` changes, the running dev server reloads it straight away, with no code change.

## How to make sprites for this game

This chapter is the quick guide for anyone (human or AI) starting on new art. The rules below it give the details and the history.

### Scale and pixels

- **Screen:** 320 × 180 game px; the ground (walking surface) is at y = 150. The canvas is 4× bigger, but pixel sprites are drawn unscaled with no smoothing: 1 sprite pixel = 1 game pixel.
- **Never scale a sprite to make it.** Draw on the pixel grid. To trace something from a photo, take the majority coverage per game pixel (hard edges) and pick tones from the photo's own shading.
- **Girl scale:** the girls are 24 × 32 frames, the visible figure 30 px tall and 16–18 px wide, at about 19 px per metre. Everything that stands next to them is made at that scale.
- **Heights so far:** bins 13–17, benches 17–18, recycling bin 36, phone booth 44, vending machines 43, kiosks/konbini 59–61, lamps 46–74, trees 63–97 px.
- **Vehicles** are at other scales on purpose (hi-res SVG masters at 50 units/m, drawn smoothly at 10 px/m). Don't use them as the scale reference for sprites.

### Jumping and standing

- **Jump heights:** a single jump reaches about 50 px and a double jump about 85 px. Keep one-jump tops at 45 px or lower.
- **`top`:** every prop has `top` in its JSON, the height of its walkable surface above the base. `top` 0 means not standable (lantern strings, neon signs, railings, bike racks).
- **`top_span`:** lamps also have `top_span`, where on the lamp you can stand, relative to the pole.

### Style

- **Look:** cartoon pixel art like the girls: a 1 px outline tinted per material (a dark version of the colour it surrounds, not flat black), 3–4 tone shading lit from the top left, rich colour.
- **Hand anti-aliasing:** in-between tones placed by hand on curves and corners, all opaque. Semi-transparent pixels only for water, spray, steam and smoke.
- **Views:** props are seen from the front, vehicles from the side; statues and bikes may be in profile.
- **Classic Oslo (level 4) is at night:** dark, low-contrast stone and iron, dim colours. Only lit things (lamps, windows, signs) are bright, and their light goes on the light sheet.
- **Tokyoslo (after 1:42):** red lacquer, black, gold, paper lanterns, wood, and pink/cyan neon with invented glyph shapes (no real words).
- **No real marks:** no company names or logos (Narvesen, Ruter, Vy, 7-Eleven, Red Cross …); invent a name drawn in pixels. The only exceptions are ones Joakim allows, such as the Entur logo.
- **No font text:** any text is drawn in the pixels (3 × 5 pixel font) or as dots that read as writing.
- **Characters:**
  - enemies face left (they come towards the girls);
  - enemy ninjas must look clearly different from the girls in ninja mode (navy, pink or purple scarf, ponytail).
- **Animals and organic shapes:** ask Joakim for a reference photo and trace it; free-hand horses failed. Reference photos go in `tools/sprites/ref/`.

### Light

- **Separate sheet:** anything that glows gets its light on a separate sheet with the same grid (`lamps-light.png`, `props-light.png`). The game draws it in front of the characters with `screen` blending.
- **Smooth, never dithered:** a gradient with softly blurred edges (Gaussian blur, no dither, no bands). The kinds so far: cones down from lamps, a radial glow round lanterns and globes, light rising from water, a pool on the ground.
- **Room for the glow:** make the sprite's canvas wide enough that the glow isn't cut off at the edges.

### Sheets and JSON

- **Layout:** one kind per row and one column per animation frame, in fixed cells:
  - enemies 32 × 32;
  - ninjas, thugs and passengers 40 × 32;
  - props 112 × 64;
  - lamps 96 × 80, with the pole centred on x = 48;
  - trees 100 × 100.
- **Alignment:** sprites are bottom-aligned (base or feet on the bottom row) and horizontally centred.
- **JSON fields:** per kind: `row`, `frames`, `fps`, and `w`, `h` (the visible size, used as the hitbox). Some kinds add `top`, `top_span`, `heads`, `dy`, `label` or `anims` (named lists of columns).
- **No code needed:** a new prop, lamp or tree added to its JSON shows up in the game and the level editor automatically, and animated props play their frames. Anything else needs a code change.
- **Colours:** transparent background; only the design's own colours, plus semi-transparent pixels for water and spray.

### Workflow

1. **Preview:** build and look at the result yourself before showing anyone.
2. **Contact sheet:** send one per batch: the sprites ×3–4 with nearest-neighbour scaling and a girl for scale. Use a light background, plus a dark night strip with the light sheet composited for anything lit or night-coloured.
3. **Copying from the cloud workspace to the Mac (AI sessions):**
   - stage the outputs under a new, unique folder every time; re-using a staged path can silently write an old copy;
   - after copying, verify on the Mac by comparing an MD5 of the pixel data (`Image.convert('RGBA').tobytes()`);
   - don't run a generator on the Mac right after a copy, because the transfer may not have finished.
4. **Paperwork:** update the status rows in `ASSETS.md` and add any new rules from Joakim to this file.

## Style rules (from Joakim's feedback)

### Everywhere

1. **No real company marks.** No Vy, Ruter, Flytoget, Sporveien or similar logos, and no «#» Ruter mark. Our own «VT» mark was also dropped because it doesn't scale. Vehicles carry **no logos at all**.
2. **Side views only.** The front of a vehicle is never seen head-on, though a sloping or slanted nose is fine in profile.
3. **Cartoon look:** clean shapes, a dark outline (`#151a22`) and simple two- or three-tone shading. Every detail should survive shrinking.
4. **Pixel vehicles are drawn at 2× and delivered at 1×** (Joakim, 28 Nov; replaces the old «1 px outlines, no blending» rule and the parked `pixel_trains.py`). The first one is the new tram (`tools/vehicles/pixel_trams.py`); vehicles without a pixel version still use their hi-res masters, drawn smoothly.
   - **Reinterpret, don't render:** take proportions, colours and features from the vector master and the photos, then redraw on the grid. Every detail (windows, doors, wheels, lamps, sign) gets a deliberate pixel size. `tools/vehicles/pixelate.py` is a plain downscale, for quick comparisons only.
   - **2× master on a 2 px grid** (`tools/vehicles/pixel2x.py`): twice the in-game width and height; every horizontal and vertical edge on an even coordinate; outlines, panel lines and frames 2 px wide (one solid 1 px line after the reduction); smallest detail 2 × 2. Only curves and diagonals (wheels, noses, rounded corners, reflections) may cut a 2 × 2 block; `check_grid` enforces it.
   - **Reduction:** 2 × 2 box average with premultiplied alpha, which gives the slight antialiasing on curves. No pixel may have alpha 1–63 (`check_haze`). Outline colour `INK` `#151a22`.
   - **Files:** `assets/vehicles/pixel/<name>@2x.png` (master), `<name>.png` (1× game sprite, trimmed, wheel bottoms on the last row), `<name>.json` (`file`, `w`, `h`, `ppm`, `source`, `front`, `sign` [x, y, w, h], `roof`, `light`), and `<name>-light.png` when it has lamps.
   - **Previews:** `tools/vehicles/pixel_preview.py` puts the 1× sprite (and its light layer) on a game snapshot of its scene at 3×, beside the hi-res master and the 2× master.
   - The approved Neon Oslo cars are separate, hand-drawn pixel sprites; see their style below.

### Vehicles

5. **Wheels:**
   - **Buses:** wheels are drawn **in front of** the body, sitting in dark wheel arches.
   - **Trains, subways and trams:** wheel sets (bogies) are drawn **behind** the body.
6. **Doors** must never overlap a wheel or wheel arch, and **windows** must never sit behind a door or overlap each other. The generators check this with `check_clear`; keep using it.
7. **No pantographs** on trains or trams for now, because they didn't look good.
8. **Destination signs** use amber text: green buses display «230 ILA», red buses «130 SKØYEN». The new tram's pixel version shows **only «13»**, one line, on a small sign hung from the underside of the blue roof stripe (the vector master still says «13 LILLEAKER»). Sign text is hand-placed in the 3 × 5 pixel font, each stroke 1 game px.

**Pixel vehicle details (Joakim, 28 Nov, from the new tram):**

- **Front leads:** a vehicle that drives left has its front (head lamp, sign) on the left.
- **Lamps** (from the photos): round-ish lamps low on each nose, **oval, taller than wide**, close to the ends: warm white at the front, red at the rear. They glow on a separate light layer (padded 16 px, `screen` blending), and the **rear glow is as strong as the front**; only the front gets a short beam ahead.
- **Window reflections all lean the same way** along the whole vehicle (mirrored modules get their reflections flipped back).
- **Neon Oslo recolour** (like `tools/vehicles/neon_tram.py`): blues become cyan `#2bf0ff`, yellow/amber accents (door rails, sign text) become pink `#ff2bd6`; the **front lamp is cyan and the rear lamp pink**, with matching light.

### Vehicle-specific fixes

| Vehicle | Rule |
|---|---|
| New subway | **Steeply** slanted front and back in **body colour**, with no black cab end (see `inspiration/vehicles/subway new/tbane7.JPG`). The dark window band stops before the cab. All windows, cab windows included, are lit warm yellow from inside (`lit_window`). **Pixel (29 Nov):** every lit pane glows (`subway-new-glow.png`, `screen`, drawn right after the train); side and cab panes have all corners rounded, doors rounded top corners; **door panes** (from the photo): top level with the side windows' top, bottom level with the side windows' bottom at the door edge and slanting down towards the door's centre line, 7 game px wide with equal padding (1 px) to the door edge and the centre line, a flat top with only the corners rounded (not domed); the black outline runs down the vertical lower nose at both ends. No lamps or sign (the master has none). |
| Old subway | Square ends, not a curved roof start or end. Window frames are black, not white. Blue window panels fill the space right up to the doors, and the single cab-end windows have blue panels too. These are **single-carriage units**: no gangways or connections between the cars. Windows, including those in the doors, are lit warm yellow like the new subway. |
| Green local train | **Cab ends** (29 Nov): a dark grey area that keeps a constant distance from the nose outline (measured at right angles), flat top and bottom on the side-window band, rounded on the nose side; one small cab window, as tall as the side windows, starting where the curve ends, with reflections at the side windows' angle. **Doors** (pixel): the dark surround, the leaves and the panes have rounded top corners, and the panes are rounded at the bottom too. Oval lamps low on the noses (from the photos) with a light layer. Full recipe: `assets/vehicles/hires/local-train-green-pixel.md`. |
| Articulated bus | The body extends about 2.5 m behind the rear wheel. |
| Red and green buses (pixel, 29 Nov) | Continuous dark glazing with the vector's slanted reflections (no separate panes), amber pixel-font destination signs («130 SKØYEN» / «230 ILA»), and roof pods and doors (frame and each pane) with **rounded top corners**. The bus driving left is its own drawing of the **other side**: no doors, the window band runs on where they were, front on the left, at 0.8 × `BUS_PPM`; its sign remains readable. It has a head-lamp **light cone** ahead (down onto the road) and a red tail glow; its light layer is drawn right after the bus, **behind the other buses and all sprites**. |
| Burning Tokyoslo tram (29 Nov) | The pixel Tokyoslo tram on fire, for the Kollektivkaos background: **upright, not slanted**, only **two in the whole level**, closer to the player than the old wrecks. Glass gone, fire inside every pane, some tongues lick out of windows over the roof, flames on the roof. Flames are animated on a separate frame sheet with a flickering glow layer. **No flame may have a flat underside** (roof flames and the thin tongues in front of the windows): undersides are rounded and ragged. |
| Old bus | Dropped. |

### Enemies and pickups

- **Ticket:** a classic **yellow tear-off ticket**, almost one colour, with rounded notches on both sides and a perforation line. It's not a modern paper ticket with a red band and barcode.
- **Glitch blob:** loose pink and cyan 2 × 2 pixel squares that jump around, with no outline and no face, like the first version.
- **Size:** all enemies are a bit bigger and clearer than the original rectangles.

### Enemy ninjas and the seagull (Joakim, 23 Nov)

- **Enemy ninjas are the girls' height (30 px)** and must look **clearly different from the girls in ninja mode** (navy, pink or purple scarf, ponytail): different colours, headgear and silhouettes, no ponytail. Three kinds: Shadow (ash grey, black hood, red headband, yellow eyes), Oni (crimson, white horned mask, katana), Wanderer (teal, straw kasa hat, ochre scarf, short sword). They face left.
- **Elaborate animation:** idle ×2, run ×6, crouch, jump up, jump down, attack ×3 (`tools/sprites/ninjas.py`, 40 × 32 cells, layout in `ninjas.json`).
- **Seagull** replaces the drone: bigger than the pigeon, about drone size in body, white with grey wings and black tips, an 8-frame flap.

### Thugs and zombie passengers (Joakim, 23 Nov)

- **Before ninja mode** the enemies are street thugs, not ninjas: a classic thug, a punk and a tagger. The tagger has a spray mode for the subway: pink spray, slightly transparent.
- **The passengers** (they replace the ticket bot and its label) are ordinary people in normal clothes with **red glowing eyes**, like zombies or robots: an adult woman with yellow hair, a small child in a red cap, an old man with a rolled-up newspaper, and a teenager smoking a joint.
- All are drawn by `tools/sprites/people.py` on the ninjas' skeleton (40 × 32 cells, facing left).

### Miami-Vice enemies (Joakim, 28 Nov)

Two enemies in white suits, Miami Vice style: pastel tee under an open white jacket, pale trousers (a shade darker than the jacket so the legs read), loafers with no socks, aviators. One rides a pink neon electric scooter (black body, pink neon tubes, glow on the light sheet); the other walks carrying a cyan hard-shell suitcase in his left (near) hand, in front of him, swinging it back and forth with the stride; he throws it with the same hand, throws it overhead, and the case flies spinning (8 frames, shading fixed to the screen). Sleeves stop near the wrist: pushed-up sleeves with long bare forearms read as stains at this scale. `tools/sprites/vice.py`.

### Tokyoslo tram (Joakim, 23 Nov)

Green and cream like the Japanese references. **Identical cars chained** with a coupler (no bellows), **vertical end walls**, only small rounded corners, **single doors** split cream/green like the body. Two cars match `tram-new` in length and roof height. No pantograph.

**Pixel (29 Nov):** the body (not the glass, lamps or signs) is toned down for night (mixed 30 % towards `#1a1830`); every window and door pane is lit warm yellow and glows (`tram-tokyo-glow.png`, `screen`, right after the tram); windows and door panes are 13 game px tall with all corners rounded; door frames have rounded top corners and a dark-green outline, a little softer than `INK`; **no destination signs**; oval head (warm white) and tail (red) lamps at the outer ends with a light layer like `tram-new`, the lamps at the coupled ends unlit.

### Celebration sprites (ending)

Front-facing frames for both girls in ninja outfits (turn from side to front, idle, a 4-frame wave, a jump: takeoff, rise, fall, land) and for Automat Victoria (her cheer frames raise both arms, so a one-arm wave and a squash/stretch jump were added). Separate sheets; existing frames and indices are unchanged.

### Ticket machines

Automat Victoria and the platform machines are seen from the front. They have **plain blue edges and no white side light strip**: that strip is only visible from the side.

### Characters (the girls)

9. **No headbands.**
10. **Before ninja mode** (1:40) they look like normal girls, with nothing martial-arts about them. Victoria is blonde with a ponytail, an indigo jacket with a pink zip, light jeans and a teal backpack. Her friend has brown hair, a cream jacket and a purple scarf.
11. **Ninja look:** hood and mask with the ponytail sticking out, coloured sash and scarf, a katana on the back and wraps.
12. **Rich colour:** use varied colours and shading. Flat, simplistic sprites were rejected.

### Street props (from Joakim, 23 Nov 2026)

- **Front view only**, flat 2D, in the girls' style: dark outlines tinted per material (not one flat black), 3–4 tone shading, rich colour.
- **Hand anti-aliasing:** curves and corners get hand-placed in-between tones (opaque pixels), never a scaled-down or blurred image. This replaces the «no blended edge pixels» rule for props only.
- **The kiosk is at dusk** (Joakim, 23 Nov): darker outside, lit windows and name plate, and a light cone each side of the centre. The light is in `props-light.png` (same grid as `props.png`), made like the lamp light.
- **Tokyoslo props** (`tools/sprites/tokyo_props.py`, drawn into the same props sheet): lacquer red, black and gold, paper lanterns, neon in pink and cyan with invented glyphs (no real words). Props can now animate (one sheet column per frame, `frames`/`fps` in the JSON), and `top` 0 means not standable.
- **Trees** (Joakim, 23 Nov): leaf trees in the dark for classic Oslo (one bare, two in leaf), cherry blossom trees for Tokyoslo.
- **Burning trees** (Joakim, 29 Nov): the two cherry trees on fire, no pink. The tree itself burns: scorched brown foliage with a rising heat field (char → ember → orange → yellow-white), holes burned through showing glowing branches, charred bark with pulsing cracks, flame tongues and sparks out of the crown (FIRE palette, no outline on flames). 8 looping frames.
- **Props note (scale):** props and trees are girl scale (≈ 19 px/m, girl ≈ 30 px), 1 sprite px = 1 game px, never scaled; base on the bottom row of a bottom-centred cell. Trees: `trees.png` 100 × 100 cells, one row per tree, one column per frame; `trees.json` {row, frames, fps, w, h, top} (+ `light_pad` when there is a glow in `trees-light.png`). `top` 0 = not standable.
- **Heights relative to a girl (30 px):** round trash bin ≈ 55 % (17 px), recycling bin > girl (36 px), phone booth between recycling and kiosk (44 px), kiosk ≈ 2 × girl (61 px).
- No real marks: the kiosk is a generic «KIOSK» (after narvesen 3, colours from the other kiosk photos); the textile bin is plain red with dots for writing, no Red Cross logo.

### Batch of 1 Dec (Joakim)

- **Flexus logo is allowed** (an exception to «no real marks», like the Entur logo): the round logo from the old Flexus card reader, as a spinning pickup the size of the food power-ups (`flexus`, a full circle face-on, not an oval), drawn by hand on an 18 × 18 grid (`tools/sprites/flexus.py`). A tombstone with a curved top and «FLEXUS» in the 3 × 5 font goes under it (`tomb_flexus`, a standable prop).
- **Firecrackers** («kinaputter», for a later weapon): **one single cracker, drawn diagonally** (not a bundle) with a **curvy, wavy fuse** (a thin 1 px line, no outline); a static frame, a sparking-fuse loop, a **thrown** loop (tumbling 45° a frame with the lit fuse, used before the explosion when it's thrown at enemies) and an explosion (`tools/sprites/firecrackers.py`). It does triple damage to Kaos-trikken (`boss_damage` 3 in `firecrackers.json`).
- **Gum bubble:** the zombie child blows a pink bubble that floats away and bursts when hit (`tools/sprites/gum.py`). It attaches at the child's mouth (`gum.json` `child_mouth`), so the child's sprites stay unchanged.
- **Sandvika hanging sign** «NEXT TRAIN: / OSLO S»: hangs from the platform roof on two rods, in the departure board's amber dot-matrix style (`tools/sprites/hanging_signs.py`). The 3 × 5 font has no good N, so N is 4 px wide.
- **Entur «Tavla» on the Sandvika platform:** a reduced Tavla on a big TV with two legs (`tools/sprites/tavla.py`, prop `tavla`). Keep: «TAVLA» in red on top and a clock; blue/pink line boxes at the start of each row (no writing in them); pretend letters in **three visibly separate columns** (destination, track, time). Leave out the white station heading and the wide black gap, so it stays narrow.
- **Ninja fencing:** extra frames for the approach (`fence` ×4, `feint`, `parry`), appended after the old 14 columns so nothing else moves (`ninjas.py` `FENCE_COLS`). The thugs keep the old 14.
- **Neon lighthouse** (Dyna fyr, Joakim's photo): neon style, a little taller than the tram shelter (84 vs 68 px), with **cyan light** in the lantern, its glow and the turning beam (`tools/sprites/neon_lighthouse.py`).
- **Neon Trafikanten tower** (Joakim's photos, 1 Dec): 48 × 124, twice the neon lamp post. Clock on the top-left panel, pink (photo: red) lit rungs on the lower shaft, the top rungs unlit and drawn black, pale cyan posts, base building after the Oslo S photo without the «Ruter#» text or railway logo. Pink light over the rungs and clock is a separate front layer (`-front.png`, `screen`) because the opaque shaft hides the back glow (`tools/sprites/neon_trafikanten.py`).

### Glitch level (Joakim, 24 Nov)

- In level 2 Automat Victoria goes rainbow (Joakim, 24 Nov): she flies free on a rubber band tied to the player, trailing a stepped six-band pixel rainbow with sparkles, and returns to normal at Neon Oslo. Our own design: plain rainbow ribbon, no cat or other borrowed character.
- Level 2 (Sandvika, glitching) gets animated glitched copies of the ticket machines to stand on (`tools/sprites/glitch_props.py`, drawn into the props sheet). Built from the real «plain» machine frame so they match; glitch = slipping row slices, pink `#ff2bd6` / cyan `#2bf0ff` channel split, screen static, «A-A-A», magenta/black missing-texture checker. Solid pixels only; the base and the top row never move, so `top` stays valid in every frame.

### Neon Oslo (synthwave)

- The scene is late-80s synthwave: saturated pink is the main colour, cyan is secondary, with yellow and dark-purple accents.
- Use dark surfaces, bright neon edges and high-shine highlights. The background has a striped sun, a far skyline, well-known Oslo landmarks on middle layers and scenery/props in the foreground.
- The main atmosphere reference is `inspiration/synthwave/sw3.JPG`; use the other `sw*.jpg`, `sw*.jpeg` and `sw*.avif` references for supporting palette and composition.
- **Approved neon asset style:** use near-black opaque surfaces with bright pink linework and darker pink shades for form and hand-placed pixel antialiasing. Use cyan for selective accents and separate pink/cyan glow behind the sharp artwork, not baked into it. Keep silhouettes recognisable from their references.
- Neon buildings should be mostly black, with pink toward the top and cyan toward the bottom. Keep the pixel artwork crisp while using glow and softened corners to give the neon a soft appearance.
- The SHORTSH/FT dealership is in `assets/backgrounds/neon-dealership.png` (132 × 45), with a non-standable fascia and unchanged 43 × 11 rooftop sign, a 16 px padded exterior glow and an aligned, separate spotlight-beam image. It shares the HQ buildings' rendering layer and 35% parallax; the beams draw over the players. See `ASSETS.md` for the layer contract.
- The approved Knowit highrise is in `assets/backgrounds/neon-highrise-1.png` (117 × 76), with a separate 16 px padded glow. It shares its rendering layer and 35% parallax with the dealership.
- The approved Entur highrise is in `assets/backgrounds/neon-highrise-2.png` (108 × 85 including its sign), with a separate 16 px padded glow. It shares the Knowit highrise's background layer and speed.
- The approved Bekk building is in `assets/backgrounds/neon-highrise-3.png` (153 × 45), with a separate 16 px padded glow including its left-side light. It shares the highrises' background layer and speed.
- The approved Countach and Testarossa are examples in `assets/sprites/neon-countach*.png` and `neon-testarossa*.png`, generated by `python3 tools/sprites/neon_cars_preview.py`. Each has a separate pink/cyan light image padded by 16 px on every side; draw it behind the sprite at `(x - 16, y - 16)`. Use `inspiration/cars/silhouettes/` for profiles and `inspiration/cars/synthwave/` for line style.
- The cars have dark windows and are shortened horizontally for a cartoon-like game scale while keeping their height and round wheels. Their solid dark tires have cyan lower outlines and no hubcaps; cyan lines along the lower body stop short of the ends and tires. The Countach's rear underside slopes upward; the Testarossa's underside is flat and black.

### Gullwing car (Joakim, 2 Dec)

- **What:** an 80s gullwing sports car after the DeLorean (`inspiration/cars/delorean*`), nose **left**, with three animations: the door opening upwards, the wheels folding (bottom in under the car, top out, like hover mode) and a person getting out (the person, slightly bigger than the girls because he is an adult, comes later from Joakim's bitmoji).
- **Silhouette first:** the shape must be recognisable, so it is a **vector master** first (`tools/sprites/delorean.py`, traced from `delorean1.avif`, checked against `silhouettes/delorean-black.png` and `delorean.gif`), then a pixel version. Pixel sizes are tried next to the girls, always shown beside a girl.
- **Look:** colours from «delorean doors2»: brushed stainless steel, bright above the black beltline molding and darker below, black rocker and bumpers, dark glass. The door window has the **small inner window** inside the big one (its defining feature). No badges, no «DMC».
- **Lines follow each other (Joakim, 2 Dec):** the rear top line runs straight from the roof to the tail, parallel to the quarter window's top, with a rounded end onto a darker grey vertical rear plate; the door's front edge follows the windshield line exactly and its top follows the roof; the door window's front edge and top are parallel to those; the bonnet bulges very slightly upwards (as in `delorean.gif`).
- **Layers:** wheel wells, wheels, body, door are separate (`<g id>` in every SVG; `door-only-N.svg` is the door alone). The open body shows the cabin (seat, dash, steering wheel) through the door opening and keeps a thin roof spine.
- **Door:** hinged at the roof centre line; turned about the long axis with a three-band cross-section (roof skin, glass, lower door), so past about 60° its inside (trim panel, headliner, glass) shows above the roof. Frames 0, 18, 36, 54, 72, 90, 104°.
- **Wheels:** turned about the long axis, 0 → 90° (`wheels-0…4`); the tread shows as the wheel tips and a flat band remains at axle height when folded.
- **Hub glow (Joakim, 2 Dec):** the hubcaps glow bright white when they point down (wheels folded) and fade out as the wheels turn back upright (strength sin²φ): the rim goes pale blue → white in the sprite, and when folded flat a white edge-on line shows under each tyre. The soft light is on `delorean-light.png` (same rows/cols, padded 16, `screen`): a glow round each hub, light falling to the ground and a pool there. Only the wheel rows have light. Contact sheet with a night strip: `delorean_glow_contact.py`.
- **Pixel version** (`tools/sprites/delorean_pixel.py`): each layer is rendered from the vector at 16 × game scale, reduced to a 4 × master (`delorean@4x.png`) and from that to the 1 × sprite (`delorean.png`), keeping only palette colours (nearest colour, majority per 4 × 4 block, hard alpha; outline/frame colours win a block at ≥ ¼ cover). Sheet: cells 128 × 64, tyre bottoms on the bottom row; rows `car_door` (7), `car_wheels` (5), then the layers `layer_body` (closed, open), `layer_door` (7), `layer_wheels` (5), `layer_wells`; stack wells, wheels, body, (person), door. `delorean.json` has `row, frames, fps, w, h, x`. Contact sheet: `delorean_pixel_contact.py`.
- **The driver (Joakim, 2 Dec)** (`tools/sprites/joakim.py`, after `inspiration/joakim/`): bald, brown beard, dark blue down jacket over a pink polo, lighter blue chinos, white shoes; ASCII parts and selective outline like the girls, standing ≈ 34 px (an adult, a bit bigger than the girls at 30). Frames sit on the car's 128 × 64 grid (`joakim.png`), drawn between the body and the door layers; while he is inside, the parts in the cabin are clipped to the door opening, so with the door closed he is hidden. Anims: `sit`, `exit` (near leg out and down to the ground, lean out, second leg out in a crouch, rise, stand), `turn` (3/4, front), `wave` (front, right hand swinging in a wide arc round the elbow, 6 frames at 10 fps, loop; the raised arm is no longer than the hanging one: upper arm ≈ 5 px, forearm ≈ 5 px, and the hand never covers the head).
- **Scale (Joakim, 2 Dec):** the car is **at least 50 % larger than girl scale**: 1.5 × (28.5 px/m, `CAR_SCALE` in the script), ≈ 120 × 33 game px, a little taller than a girl (30). The contact sheet's last row compares 1.5, 1.75 and 2 ×. Vector units: 187 per metre, ground y = 427.5. Contact sheet: `python3 tools/sprites/delorean_contact.py` (×4, girls for scale). Needs `pip install shapely` and `rsvg-convert`.

### Kaos level: Rampage homage (Joakim, 29 Nov)

- **What:** a middle-background homage to Rampage for Kollektivkaos and the final wave. Simplified, chunky versions of Postgirobygget, Rådhuset and MUNCH that the monsters climb and smash. The monsters are our own designs, inspired by the arcade game but not copies of its characters: a teal kaiju with orange back spikes and a cream belly, a chimp (dark brown, pale face mask, big ears, long arms) and an upright grey wolf. References: `inspiration/rampage/` (read only).
- **Scale:** about 1.1 px per metre on the middle layer (Postgiro 122 px, Rådhuset 125 × 98, MUNCH 76 × 116); monsters are about 41–44 px tall, so one covers about 7 storeys, like in Rampage. This is deliberately not girl scale.
- **Buildings:** flat front elevations, `#151a22` outline, 3-tone shading lit from the top left, dark glass with a few warm lit windows, no signs or text. Rådhuset follows `radhuset.v2` and the photos: a blank upper brick wall, one row of big windows over a stone balcony rail, a row of small stone-framed windows, a pale stone ground floor with tall windows, and the towers windowed only near the top (west: long slit, spire; east: clock over four tall windows); Postgiro is two bronze slabs with ribbon windows and a glazed core; MUNCH has a leaning top and ribbed aluminium.
- **Colours (Joakim, 29 Nov):** graded for Kollektivkaos, not daylight: dusk materials a step lighter than the plum Tokyoslo street, glass reflecting the orange sky, amber lit windows `#b07438`. MUNCH's aluminium reflects the fire sky (mauve-brown), not cool grey.
- **Dust (Joakim, 29 Nov):** the collapse cloud must hide everything down to the ground: every column it covers is opaque to the bottom row while the building sinks; only the upper rim is soft.
- **Damage:** four frames of the same building (intact, cracked, broken glass, holes with embers). The game damages 8 × 8 cells and draws each cell from the matching frame. Stage-3 cells on the silhouette have transparent bites. Only Postgiro falls: shake, sink clipped at the base line, a separate dust cloud in front, then a rubble heap.
- **Monsters:** 48 × 48 cells, facing left, drawn from shaded capsules rasterised straight on the grid, with dark internal contours, hand-placed faces and a tinted outer outline. No light sheet.
- **Files and contract:** `tools/kaos/` (`buildings.py`, `monsters.py`, `fx.py`, `contact.py`), with the code-side guide in `tools/kaos/IMPLEMENTATION.md`.

### Power-ups (Joakim, 24 Nov)

- Pickups must be large enough to read clearly, so they are NOT in proportion to the girls, but not huge either: 66 % of the first version, ≈ 13–21 px against 30. One health item per part: hot chocolate (Sandvika), neon heart (Neon Oslo), skolebolle (British Oslo), salmon nigiri and bubble tea (Tokyoslo). No brands.

### Landmarks (Joakim, 24 Nov)

- Flat elevations: flat colour, no outlines, 3–4 tones per material, windows and details on their own layers so silhouettes, night versions and lit windows can be derived.
- No flags on any building. No inscriptions (blank plaques).
- Follow the reference photos closely; when a shape is iconic (ski jump, opera) trace it rather than invent it.
- Approved landmarks are frozen as `<name>.v1.*`; never overwrite a versioned file.

### Karl Johan street, British Oslo and Tokyoslo (Joakim, 4 Dec)

- One row of buildings, the same shapes in both styles (British colours, then Tokyoslo with a Chinese/Japanese touch). Landmarks in this order: Slottet, Nationaltheatret, Universitetet, Grand Hotel, Stortinget (all existing `.v1` masters), with generic Karl Johan houses between them.
- Generic houses from `inspiration/landmarks/karl johan/kj1–kj5` (kj4 and kj5 are the same corner house), drawn first as neutral daytime vector elevations in the landmark style (`tools/landmarks/karljohan_houses.py` → `kj-*.svg/.png`); placement and the two colour styles come later.
- Every window must be lightable: every visible pane is in the window map (`kj-*.windows.json/.png`), shopfronts tagged separately.
- Night versions like the current street art: clearer colours and clearer lines (trim lighter than the wall, dark outline), several shades of yellow for lit windows, and a mix of lit and unlit windows. The five street landmarks get the same night treatment, with copper kept green.
- Stortinget slightly bigger (1.15 ×) with a low pointed roof on the middle section, only twice the height of the old roof; at night all the windows in the arches at the centre of the middle section are lit in the same colour. Universitetet taller: ground-floor windows as tall as the first-floor ones.
- Street layout (v2): a dark green ground band like the old street's, for the playfield, with the buildings standing on it and scaled down to fit. Slottet · wide air (30 m) · Nationaltheatret · air · Universitetet · air (the same 18 m) · corner house · Paleet · salmon, red-awnings and ochre houses · Grand · air · Stortinget. The air is filled later with black background silhouettes or trees.
- British night a little darker green (4 Dec); windows unchanged.
- Tokyoslo street (v3, 4 Dec): every building in a Tokyoslo version with exactly the same shape, position and window map (same lit/unlit pattern) as the British one, in plum with amber windows, and an Asian touch on top in the style of `tokyoslo-v2-buildings.png`: curved black tile roofs with upturned ends and a gold eave line over every roof line; pagoda tiers with a spire instead of towers, domes and the landmarks' central pediments (Grand's clock tower, the corner house's dome, the centres of Slottet, Nationaltheatret, Universitetet and Stortinget); red paper lanterns on strings; vertical neon signs with invented glyphs, no real words (pink, cyan, yellow, green, purple); the TOKYOSLO billboard (pink 5×7 pixel letters, cyan frame, a row of yellow glyphs) on Paleet's roof. Everything dark and low in contrast; Grand at most ~48 m so the street fits in 150 px. Same street layout, band in plum (`#4a1c2a` line, `#14050c` plinth), dark doors; the two streets swap in place at 1:42.0.
- Pixel skylines (Joakim, 28 Nov): black silhouette + separate hand-redrawn window layer, tallest building 100 px, windows cyan/pink/purple (never yellow), front facades only. Full method: `tools/landmarks/SKYLINES.md`.
- Single-landmark pixel skylines (Joakim, 28 Nov): Plaza 100 px, Rådhuset ~70 px, Postgirobygget 90 px tall. Rådhuset has the clock tower on the right, with the clock visible on the window layer. Postgirobygget gets two glowing «eyes» standing on top of the right tower (two semicircles each, no text: left dark cyan over pink, right bright cyan over dark cyan) with a separate black pupil sprite that will follow the player.

### Title logo (Joakim, 27 Nov)

- Pixel art at 1 image px = 1 game px, about 212 × 70; drawn unsmoothed at integer coordinates. Light (lamp glow) is a separate padded layer.
- Lettering: chrome «Oslostil» in a thick, upright 80s-game face (Russo One style, rebuilt by hand on the grid with AA tones on the curves), slightly squashed (cap 24, x-height 18). No italic, no pink edge; black fills the counters and the gaps between letters, reaching 1 px below the baseline (into the outline row). The chrome goes cyan → darker blue and then switches sharply to pink: no light-blue or white line at the split.
- Sun: pink-heavy gradient with stripes starting near the top.
- Skyline in front of the sun is a pure black silhouette (no outlines), with single-colour lit window dots; MUNCH is part of it as the tallest block (tower only, top leaning left, both edges stepping identically) and carries no windows.
- Street lamps: the arm and head form one line tilted up toward the centre, with a rounded bend from the pole into the arm; the lens faces along the beam, which falls diagonally across the letters almost to their bottom. Warm yellow light (a pink-light variant was tried and not chosen). The light only goes down out of the lens, never up onto the lamp itself.

### Neon Oslo sun (Joakim, 28 Nov)

- Pixel art, 60 px across (the original placeholder size), centre at (160, 62); the landmark skylines overlap its lower part.
- Strong neon pink (no yellow or orange top) with a smooth vertical gradient, not posterised bands. The boss level gets a red version.
- Five transparent stripes, starting above the centre, getting thicker going down; the lowest one runs all the way to the bottom of the disc. The sky gradient shows through the stripes untinted (no glow inside the circle).
- Pronounced glow on a separate 16 px padded layer behind the disc, smooth (no rings, no dither).
- Soft edge: the outer ~3 px of the disc blend toward the glow just outside it, so the rim melts into the halo instead of stopping hard (the stripe edges stay crisp).

## Technical contract

### Scale

- **Hi-res masters:** about **50 SVG units per metre**. PNGs are rendered at 2×, so 100 px per metre. The ground or rail line is `y = H = 262`.
- **Background vehicles in the game:** **8 game px per metre**. The canvas has 4 canvas pixels per game pixel, so the HD images are 32 px per metre. A local train is about 42 game px tall.
- **Foreground:** the girls' scale is about 19 px per metre, though they are stylised and not to scale.

### Files

- **Hi-res vehicles:** `assets/vehicles/hires/<name>.svg` plus `.png`, with transparent backgrounds.
- **Pixel vehicles:** `assets/vehicles/pixel/<name>@2x.png`, `<name>.png`, `<name>.json`, `<name>-light.png` (see rule 4).
- **Hi-res landmarks:** `assets/landmarks/hires/<name>.svg` plus `.png` (approved: `<name>.v1.*`), drawn in metres, 10 SVG px/m, PNG 20 px/m, ground at the bottom, transparent background. Made by `python3 tools/landmarks/landmarks.py`.
- **Game sprites:** `assets/sprites/<name>.png` with transparent backgrounds, using only the design's own colours (no blended edge pixels).

### Props (`assets/sprites/props.png` + `props.json`)

- **Made by** `python3 tools/sprites/props.py`. Drawn 1:1 on the pixel grid at girl scale (≈ 19 px per metre); the game draws them unscaled.
- **Cells:** 112 × 64, one prop per row, one column per frame; each prop bottom-centred (base on the bottom row, centre on x = 56).
- **JSON:** `{name: {row, frames, fps, w, h, top}}`. `w × h` is the visible size; `top` is the walkable top surface above the base, in px.
- **Jumps:** a single jump reaches about 50 px, a double about 85 px. Keep `top` ≤ 45 for one-jump props; the kiosk (61) needs a double jump.
- **Props from other scripts:** `props.py` also draws the lists `TOKYO`, `OSLO`, `GLITCH`, `BOARDS`, `TOMB` (`flexus.py`), `SIGNS` (`hanging_signs.py`) and `TAVLA` (`tavla.py`), each `(name, frames(), fps, top, light)`; `top` None = the visible height. A hanging prop (the station sign) is still bottom-centred: the editor raises it with `y`.
- **Scale rule:** girl scale (≈ 19 px/m, girl ≈ 30 px), 1 sprite px = 1 game px, never scaled, no smoothing, base on the bottom row.

### Flames (`assets/sprites/flames.png` + `flames-light.png` + `flames.json`)

- **Made by** `python3 tools/sprites/flames.py`; overlays that set Tokyoslo props (and anything else) on fire. Same palette and teardrop recipe as `fire.py`, which stays unchanged for the burning trams. 1:1 game px at girl scale, no outline (the darkest red is the edge).
- **Cells:** 48 × 48, one sprite per row, 8 looping frames per row; bottom-centred (base on the bottom row, centre x = 24). Put the base on a surface of the prop: its `top`, a counter, a sill, the ground.
- **JSON:** `{cell: [48, 48], light_pad: 12, sprites: {name: {row, frames, fps, w, h, light}}}`. `light` true → `flames-light.png` has a soft orange glow for that frame in a 72 × 72 cell (12 px padding); draw it with `screen` right after the flame.
- **Scale rule:** as the props (≈ 19 px/m); never scale. A `column` (44) is about 1.5 girls, `blaze` (45) covers a yatai or a shop roof, `lick`/`flicker` sit on edges and benches.

### Street lamps (`assets/sprites/lamps.png` + `lamps-light.png` + `lamps.json`)

- **Made by** `python3 tools/sprites/lamps.py` (imports the drawing helpers from `props.py`). Same scale and style as the props, front view.
- **Two sheets with the same grid:** the lamps (draw *behind* the characters) and their light (semi-transparent cones, head glow and a ground pool; draw *in front* at the same position). The light is a **smooth gradient with softly blurred edges, no dither or bands** (Joakim, 23 Nov): roadside and subway lamps cast downward cones; the round globe shines radially, strongest downwards; the vintage lantern shines sideways and down from its yellow panes, and its roof stops the light going up.
- **Cells:** 96 × 80, one lamp per row. The **pole** (not the bounding box) is centred on x = 48, base on the bottom row.
- **JSON:** `{name: {row, frames, fps, w, h, top, top_span, heads}}`. `top_span` = `[dx0, dx1]` of the walkable lamp head relative to the pole; `heads` = `[[dx, height], …]` light sources relative to the pole base.
- **Heights (girl 30):** roadside 62 (≈ 2 ×), round 58, vintage 46 (≈ phone booth), subway 74. All tops need a double jump.

### Sprite sheets for characters

- **Grid:** fixed-size frames with no padding between them.
- **The girls:** 24 × 32 frames, 10 columns × 2 rows. Row 0 is normal clothes, row 1 is ninja.
- **Columns:** `idle0 idle1 run0 run1 run2 run3 jumpUp jumpDown slide attack`.
- **Alignment:** feet on the bottom row, body centred on x = 12.
- **Changing the layout** is a code change as well. Add a request note in `ASSETS.md` so the code side follows.

### Vehicle sprites

- **One image per vehicle**, for example a whole 3-car train.
- **Orientation:** nose or front on the left for the first car.
- **Alignment:** wheel bottoms on the last row.

## Tools

You need Python 3 with Pillow, plus Playwright with Chromium for the SVG → PNG renders. In the cloud workspace these are already installed. On a Mac:

```sh
pip install pillow playwright && python -m playwright install chromium
```

| Command | Makes |
|---|---|
| `python3 tools/vehicles/trains.py` | green local train, tomato soup, airport express |
| `python3 tools/vehicles/subways.py` | new and old subway |
| `python3 tools/vehicles/road.py` | red bus, articulated bus and green 3-axle bus |
| `python3 tools/vehicles/trams.py` | new light-blue tram |
| `python3 tools/vehicles/game_hd.py` | in-game HD images `train-green-hd.png`, `train-tomato-hd.png` (used now) |
| `python3 tools/vehicles/pixel_trains.py` | game sprites `train-green.png`, `train-tomato.png` (pixel redraw) |
| `python3 tools/vehicles/pixelate.py --ppm 8` | quick downscaled previews only |
| `python3 tools/sprites/enemies.py` | enemy/obstacle/pickup sheet + JSON (rows, frames, fps, visible size) |
| `python3 tools/sprites/automat.py` | Automat Victoria sheet (7 frames of 24 × 32; the last is the plain platform machine) |
| `python3 tools/sprites/props.py` | street props sheet + JSON: trash bin, recycling bin, phone booth, kiosk |
| `python3 tools/sprites/flames.py` | flame overlays for burning props + light sheet + JSON; `flames_contact.py` makes the contact sheet |
| `python3 tools/sprites/lamps.py` | street lamps + separate light sheet: roadside (1 and 2 arms), round globe, vintage lantern, subway |
| `python3 tools/sprites/ninjas.py` | enemy ninjas sheet + JSON (three kinds, 14 frames each) |
| `python3 tools/sprites/people.py` | thugs (+ tagger spray row) and zombie passengers, sheets + JSON |
| `python3 tools/sprites/vice.py` | Miami-Vice enemies: suitcase thrower, scooter rider (+ light sheet), flying suitcase, `vice.json` |
| `python3 tools/sprites/trees.py` | trees: three night trees for classic Oslo, two cherry trees and two burning cherry trees (`burning_trees.py`) for Tokyoslo, + `trees-light.png` |
| `python3 tools/sprites/burning_trees_contact.py OUT.png` | contact sheet + GIF of the burning trees |
| `python3 tools/sprites/celebrate.py` | celebration sheets for the ending (girls in ninja outfits + Automat), from the girls' and Automat's own parts and palettes; never touches victoria.png/friend.png/automat.png |
| `python3 tools/kaos/buildings.py`, `monsters.py`, `fx.py`, `contact.py out.png` | Kaos Rampage homage: smashable landmarks (4 damage stages + JSON), monsters, dust/impact/debris, contact sheet |
| `python3 tools/sprites/firecrackers.py` | firecracker (static, lit, explosion) + light sheet + JSON |
| `python3 tools/sprites/gum.py` | the child's gum bubble (blow, float, pop) + JSON |
| `python3 tools/sprites/neon_lighthouse.py` | neon lighthouse sprite, glow, beam frames + JSON |
| `python3 tools/sprites/neon_trafikanten.py` | neon Trafikanten tower sprite, back glow, front light + JSON |
| `python3 tools/sprites/powerups.py` | health power-ups + the Flexus coin (`flexus.py`) |
| `python3 tools/sprites/girls.py` | the girls' sheets (**overwrites** any hand edits to the PNGs) |

All generators run from the repo root and write into `assets/`.

**Shared helpers** live in `tools/vehicles/common.py`: `Svg`, `rect`, `window`, `wheel`, `bogie`, `bellows`, `check_clear` and `render`.

**Pattern for a new vehicle type:**
1. Copy the closest existing function.
2. Lay out doors and windows explicitly in hi-res units.
3. Call `check_clear` for doors against windows and wheel arches.
4. Draw wheels behind the body, or in front for buses.
5. Add the file to the generator's `__main__` call to `render`.

## Working loop

1. **Look at the photos** in `inspiration/…`. `.avif`, `.webp` and `.HEIC` can be converted with ffmpeg; make a contact sheet to see them.
2. **Build the hi-res master,** render it, and look at the PNG yourself before showing anyone.
3. **Show Joakim a preview image** on a light background. Expect concrete feedback, apply it, and add any new rule to this file.
4. **Pixel versions:** redraw at 2× on the 2 px grid with the helpers in `pixel2x.py` (rule 4), one script per family (`pixel_trams.py`, then `pixel_trains.py`, `pixel_buses.py`, `pixel_subways.py`), and show a `pixel_preview.py` contact sheet.
5. **Update `ASSETS.md`:** set the status and fill in the file name and size.

## Where things stand (22 Nov 2026)

- **Hi-res masters done:** green local train, tomato soup, airport express, red bus, articulated bus, green 3-axle bus, new tram, new subway and old subway.
- **In the game:** the two girls (sprite sheets), Automat Victoria (sprite sheet) and the two local trains. The trains are pixel sprites in the Sandvika stasjon background, running alongside the walking platform with their wheels hidden behind its edge.
- **Not started:**
  - vehicles: tram SL79, old tram, Italian tram (photos in `inspiration/vehicles/`);
  - characters: the Kaos-trikken boss, and the effects in `ASSETS.md`.
- **Enemies, obstacles, pickups and projectiles:** made as pixel sprites in `assets/sprites/enemies.png` + `enemies.json` (`tools/sprites/enemies.py`; 32 × 32 bottom-centred cells). Joakim asked for them bigger and clearer than the old rectangles, especially the ticket. Wiring them in is the code side's job. The tram obstacle is not in the sheet.
- **Ideas from `IDEAS.md`** that need art:
  - Eplehuset with a tram crashing into it (`inspiration/eplehusetkrasj*.jpg`);
  - a pixelated Entur logo billboard (this is Joakim's own company, so his explicit wish overrides rule 1 here);
  - tickets as ammo, shown at the top of the screen.

### Kaos-trikken death (1 Dec 2026)

- `tools/sprites/boss_death.py` cuts the idle boss into its parts (head, jaw, chest, pelvis, shoulders, upper arms, forearms, thighs, shins, feet, hip plates, joint wheels) plus small `bit_*` debris (bolt, glass, plate, handrail, lamp), each re-outlined in `#080a10` like the boss. Same scale as the boss (no scaling).
- `kaostrikken-parts.png`: one row per part, 62 × 62 cells, part centred; column k = turned k × 90° clockwise (exact pixel turns, so tumbling stays crisp). Drawn at their `cx, cy` (centre in the 144 × 128 boss cell) in `z` order they rebuild the idle frame exactly.
- `kaostrikken-boom.png` (128², 12 frames, centred) and `kaostrikken-pops.png` (40², 7 frames × 3 rows): fireball → smoke, firecracker palette; `-light.png` with `screen`.
- `kaostrikken-death.json`: `parts {cell, turns, gravity, list: [{name, row, w, h, cx, cy, z, vx, vy, spin} | {name, row, count, vx:[min,max], vy:[min,max], spin}]}`, `boom {…, at, parts_fly_on_frame}`, `pops {…}`. The flight itself is code.
- `die` (4 frames) is appended to kaostrikken.png; frames 0–15 are untouched.
