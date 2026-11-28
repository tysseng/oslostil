You are the ART side of the Oslo-stil project (repo on my Mac: ~/git/tysseng/oslostil; ask for folder access). Keep replies short. Show me ONE contact sheet per batch, at 3× nearest-neighbour, on the game's neon sky, with the landmark skylines in front for context. Don't send one image per variant.

## Task: a pixelated 80s synthwave sun for the Neon Oslo background

The sun is the furthest layer of Neon Oslo: it sits behind every skyline and in front of the sky gradient.

- **What's in the game now:** a procedural placeholder in `src/render/scenes.ts` (the `name === 'neon' || name === 'boss'` branch, around line 341).
  - It's a circle of radius 30 at (160, 55), clipped. Solid bands of `#ff7ad9` (`#ff3366` in the boss scene) at rows 25–52, then 4 px bands at 53, 59, 66 and 74, with the sky gradient showing through the gaps.
  - It's flat: one colour, no gradient, no AA, no glow. That's what we're replacing.
- **The new sun is pixel art:** 1 image px = 1 game px, drawn unsmoothed at integer coordinates (screen 320 × 180, ground y = 150).
  - Start from about 60 px across so it keeps the current place in the composition, but propose sizes. The landmark skylines are 70–104 px tall and the filler skylines 40–60 px, so the sun should rise clearly above the fillers and sit behind or between the landmarks.
- **Look (synthwave / 80s outrun):**
  - A vertical gradient: warm top, through orange and pink, into deep magenta at the bottom. The title logo's sun is a good starting palette: `#ffe96a #ffa04a #ff5a8a #ff2bb0 #e0169c #a00c7a` in `tools/logo/title_logo.py` (`SUN`, `draw_sun`, `GAPROWS`). ART_BRIEF says: «Sun: pink-heavy gradient with stripes starting near the top.»
  - Horizontal stripes cut out of the lower part: bands get thinner and gaps get wider going down (the classic outrun slats). The gaps are transparent, so the sky shows through them.
  - Gradient tones in clean steps (posterised bands, not a smooth ramp). Optionally 1–2 rows of ordered dither between tones, but ask me first: other light sheets in this project use no dither.
  - Round edge: hand-placed AA tones on the circle outline, mixed toward the sky colour, as `draw_sun` does with `SKYAA`. Solid pixels only, no semi-transparent edge pixels in the sun itself.
  - No yellow-heavy top: the windows palette bans yellow. A warm peach or orange top is fine for the sun, but keep it pink-heavy overall.
- **Glow:** a separate padded light layer, e.g. `sun-light.png`, with 16 px padding on each side, drawn behind the sun disc. Try both styles and show them side by side:
  1. The window-glow style from `SKYLINES.md` (stepped rings in the nearest pixel's colour, no blur).
  2. A soft halo, which is how other light sheets in the project are done (smooth gradient, blurred edges, no dither).
- **Variants to show on the first sheet:**
  - 2–3 sizes
  - 2 stripe patterns
  - the neon version plus a boss version: redder, to match `#ff3366` and the boss sky `#160012 → #5a0d2d`
- **Sky colours for previews:** neon `#12002b → #5b0f6e` (top → ground), boss `#160012 → #5a0d2d`. Neon floor grid lines are `#ff4fd8`.

## Outputs (follow the skyline conventions)

- `assets/backgrounds/sun.png`: the disc with transparent stripe gaps.
- `assets/backgrounds/sun-light.png`: the glow, padded.
- `assets/backgrounds/sun-boss.png` and `sun-boss-light.png`, if we keep a boss variant.
- `assets/backgrounds/sun.json`: `{"file", "w", "h", "light": {"file", "padding": 16, "layer": "behind the sun"}, "centre": [x, y]}`.
- **Generator:** `tools/landmarks/sun_pixel.py`, seeded and rebuildable. The shared helpers are in `tools/landmarks/skyline_pixel.py` (palette, `window_glow`, `sunset`).
- **Preview** to `Claude outputs/sun-preview.png`: the sun on the neon sky, with `filler-skyline-*.png` and the landmark skylines (Rådhuset, Plaza, Postgiro with its eyes, Barcode) in front, plus the boss variant.
- **Wiring** (replacing the procedural sun in `scenes.ts`) is a code task. Don't do it unless I ask. When I do, it's a small, targeted read-modify-write edit to that branch only.

## Read first

1. `tools/landmarks/SKYLINES.md`: the pixel-skyline method, palette, glow algorithm, file contracts and working method.
2. `ART_BRIEF.md`: style rules, especially the «Title logo» section about the sun. Also `ASSETS.md`: the Backgrounds table, where the row «Sun, barcode skyline, Holmenkollen jump, neon grid floor» is still ⬜.
3. `tools/logo/title_logo.py`: the existing pixel sun on the title screen. The new sun should feel like the same family.
4. The synthwave references in `inspiration/synthwave/`: `skyline1.jpg`, `skyline 2.jpg`, `sw1.avif`, `sw2.jpg`–`sw7.JPG`.

## What exists around it (made 28 Nov)

All in `assets/backgrounds/`, black silhouettes on transparent, bottom-aligned on the ground line:

| Asset | Size | Notes |
|---|---|---|
| `barcode-skyline` | 406 × 100 | windows + glow, editor-placeable |
| `radhuset-skyline` | 92 × 70 | windows + glow; the clock on the window layer |
| `plaza-skyline` | 11 × 100 | windows + glow |
| `postgiro-skyline` | 55 × 104 | windows + glow; two glowing «eyes» on the roof; the pupil is a separate sprite, `postgiro-skyline-pupil.png`, and the json `eyes` block gives the centres and how far it moves |
| `filler-skyline-1/2/3` | 170 × 40, 230 × 50, 290 × 60 | silhouette only, generic rooftops for the gaps |

Skylines scroll at 15 % of foreground speed. The sun should probably stay fixed, or move even slower: ask me.

## Working method (short version; full version in SKYLINES.md §7)

- **Where to work:** in the cloud workspace (Pillow and Playwright are installed). Write to the Mac with `device_commit_files`, staging each round in a new folder (`/mnt/user-data/outputs/bNN/`).
- **Before overwriting a file on the Mac,** check its md5 still matches what you staged. **After committing,** verify: md5 for scripts and json; md5 of `Image.open(f).convert('RGBA').tobytes()` for PNGs.
- **Don't** delete on the Mac (move unwanted files to `_to_delete/`), and don't run generators on the Mac.
- **When done:** update the Backgrounds row in `ASSETS.md`, and add any new rules I give to `ART_BRIEF.md`.

## Start by

Read the briefs and `title_logo.py`, look at the synthwave references, then send ONE contact sheet with the variants above before polishing one.
