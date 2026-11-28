# Pixel skylines from landmarks: handover guide

This guide explains how to turn an Oslo landmark, or a row of them, into a **pixel background skyline** for the game. Each skyline has two layers: a black silhouette and a separate layer of lit windows. The first one made this way is the Barcode skyline (`assets/backgrounds/barcode-skyline*`); copy it.

Read these first: `ART_BRIEF.md` (section «Landmarks») and the Landmarks and Backgrounds tables in `ASSETS.md`.

## 1. The pipeline

```
reference photo ──► vector master (SVG, metres) ──► window map ──► pixel skyline (silhouette + windows)
inspiration/landmarks/   assets/landmarks/hires/      <name>.windows.*   assets/backgrounds/<name>-skyline*
```

1. **Vector master:** one function per landmark or skyline in `tools/landmarks/landmarks.py`. It is flat, layered, in metres, and traced from one reference image.
2. **Window map:** the vector code also records every *front-facing* window with `b.light(...)`. This writes `<name>.windows.json` and `<name>.windows.png`.
3. **Pixel skyline:** a small script per skyline (template: `tools/landmarks/barcode_pixel.py`). It renders the vector silhouette to a black/transparent bitmap and **redraws** the windows by hand on the pixel grid.

## 2. Where things are

| What | Where |
|---|---|
| Reference photos | `inspiration/landmarks/<landmark>/`, for example `barcode/barcode3.JPG` (the Barcode row seen straight on from the fjord) |
| Synthwave style references for pixel windows | `inspiration/synthwave/skyline1.jpg`, `skyline 2.jpg` (also `sw*.jpg`) |
| Vector generator | `tools/landmarks/landmarks.py` (class `B`, one function per landmark, list `LANDMARKS`) |
| Vector masters | `assets/landmarks/hires/<name>.svg` + `.png` (PNG at 20 px/m) |
| Approved vector versions (never overwrite) | `assets/landmarks/hires/<name>.vN.svg/.png` |
| Window maps | `assets/landmarks/hires/<name>.windows.json` + `.windows.png` |
| Pixel skyline script | `tools/landmarks/<name>_pixel.py`; new ones import the shared helpers in `skyline_pixel.py` (silhouette, `Win`, palette, save, outside-pixel count), see `plaza_pixel.py` for the smallest example |
| Pixel skyline output (game assets) | `assets/backgrounds/<name>-skyline.png`, `<name>-skyline-windows.png`, `<name>-skyline.json` |
| Contact sheets and previews for Joakim | `Claude outputs/` |
| Status | `ASSETS.md`: the Landmarks table for vectors, the Backgrounds table for pixel skylines |

**Landmarks you can build skylines from:** see the Landmarks table in `ASSETS.md`. At the time of writing these vectors exist:

- Approved and frozen: MUNCH, Plaza, Tryvannstårnet, Rådhuset (v2), Slottet, Stortinget, Nationaltheatret, Universitetet, Monolitten, Domkirken, Grand, Postgirobygget.
- Waiting for review: the opera and the Barcode row.
- To redo: Holmenkollen, from Joakim's trace in `assets/landmarks/hires/holmenkollen-siluett.ai` (Illustrator saved PDF-compatible, so it can be read as a PDF).
- Reference folders not drawn yet: `barcode/` (more angles plus Deloitte), `karl johan/` (Freia and others), `tjuvholmen/`. Start these only when Joakim asks.

## 3. The vector master (style and method)

- **Units and scale:** metres, y up, ground at y = 0. The SVG is written at 10 px/m and the PNG at 20 px/m. Every landmark shares this scale, so their sizes compare correctly.
- **Layers** (use these names exactly):
  - `base`: masses. The union of everything is the silhouette.
  - `shade`: shading and side faces.
  - `trim`: slabs, bands, frames.
  - `win`: glass.
  - `detail`: mullions and fine lines.
- **Look:**
  - Flat colour, no outlines, 3–4 tones per material, no gradients.
  - Rich but believable colours.
  - No flags, no lettering, no logos or signs.
- **Trace, don't invent:**
  - Use one straight-on reference. Map photo pixels to metres with `X = lambda x: (x - x0) * K` and `Y = lambda y: (ground_y - y) * K`, with `K` taken from one known height.
  - Read the corners from 3–5× crops with a pixel grid drawn on them.
  - Draw the result next to the reference at the same scale and compare before you go further.
- **Rows of buildings** (as in `barcode()`):
  - One function, with one commented block per building, left to right.
  - Keep the real gaps between buildings, and leave out the background buildings.
  - Use one common scale for the whole row; Barcode used 0.23 m per photo px.
- **Clean silhouette:**
  - Shapes that touch must overlap by about 0.3 m.
  - A window or slab must never stick out past the outline.
  - Check this on the sunset silhouette strip of the contact sheet.
- **Draw order:** everything in `base` is drawn before any `shade`, `trim`, `win` or `detail`. A building that stands in front of another therefore cannot hide the other one's windows. Clip them (`mark()` / `clip_since()` in `barcode()`), or don't draw them.
- **Random patterns:** use one seeded `random.Random` per landmark. If you add or remove calls on it, every pattern drawn after that point changes. When you change one building, keep the number of `rnd` calls the same (call `rnd.random()` and then ignore the result if needed).

## 4. The window map (vector)

- Call `b.light(pts_in_metres, tag)` for every window that should light up at night. In `barcode()`, the helper `L(x0, y0, x1, y1, tag, cuts)` takes photo pixels and splits the window at the mullions.
- **Map only windows on the forward-facing facades**, never on the side faces.
- Leave out windows hidden behind a building in front.
- Tag each window with its building (`b1`, `b2`, … from the left).
- The generator writes both map files automatically and clips the mask to the building's outline.

## 5. The pixel skyline (game asset)

- **Height:** the tallest building is **100 px** from its top to the ground line (Barcode: 1.2788 px/m). Ask Joakim whether a new skyline should use 100 px for its own tallest building, or the same px/m as Barcode so the skylines match in scale.
- **Silhouette:**
  - Render the vector SVG at 8× supersampling and reduce by coverage (`Image.BOX`).
  - Threshold the alpha at 50%.
  - Crop so the tallest top is row 0 and the ground is the last row.
  - Remove isolated pixels and one-pixel nubs.
  - Output pure black `#000000` on transparent, with no anti-aliasing.
- **Windows:** **redraw them, don't scale them.**
  - Scaled vector windows turn into mush. Rebuild each building's window *style* on the pixel grid, with its own rhythm:
    - ribbons of strip windows
    - 1 × 2 upright windows
    - grids of 2 × 2 panes
    - random 1 px «barcode» strips
    - pixel triangles (Deloitte)
    - full-width glazed storeys
    - paired windows
    - vertical bar stripes
    - full-width terrace rows
  - Place them from the photo coordinates (`X = round((x - x_left) / s)`, `Y = round((y - y_top) / s)`; Barcode used s = 3.4 photo px per pixel).
  - Keep every window pixel at least 1 px inside the silhouette (`Win.inside(..., inset=1)`).
  - Front facades only.
- **Palette** (synthwave, **no yellow**):
  - Cyan `#5ef2ff` `#9ffaff` `#33c9e8`
  - Pink `#ff4fd8` `#ff8be6` `#e0359f`
  - Purple `#a66bff` `#c9a2ff` `#7d4ae0`
  - Blue `#4f8bff` `#7fb0ff`
  - Unlit glass: dim `#22163a`, so the pattern still reads faintly.
  - Give each building one main hue and vary the tones. Light about 50–75% of the windows, often in runs or whole floors rather than at random. Some rows can be lit in full: Joakim asked for this on the terraces.
- **Window glow:** `<name>-skyline-windows-light.png`, padded 16 px on every side. The game draws it over the silhouette and under the sharp windows.
  - It is pixel art, not a blur. Every pixel within about 4 px of a lit window takes the colour of the *nearest* lit window pixel.
  - Its alpha steps down with distance: `GLOW_RINGS = ((1.5, 105), (2.3, 60), (3.2, 30), (4.2, 12))`.
  - So the glow follows each window's outline and colour, and neighbouring colours don't mix into mud.
  - Unlit (dim) windows don't glow. See `window_glow()` in `barcode_pixel.py`; `--glow-only` rebuilds just the glow from the current windows layer.
- **Glow algorithm (copy as is):**

  ```python
  GLOW_PAD = 16
  GLOW_RINGS = ((1.5, 105), (2.3, 60), (3.2, 30), (4.2, 12))       # distance in px -> alpha

  def window_glow(win):                                            # win = the RGBA windows layer
      W, H = win.width + 2 * GLOW_PAD, win.height + 2 * GLOW_PAD
      lit = {(x + GLOW_PAD, y + GLOW_PAD): px[:3]
             for y in range(win.height) for x in range(win.width)
             for px in [win.getpixel((x, y))] if px[3] and max(px[:3]) >= 100}   # dim glass doesn't glow
      R = int(GLOW_RINGS[-1][0])
      offs = sorted((math.hypot(dx, dy), dx, dy) for dx in range(-R, R + 1) for dy in range(-R, R + 1))
      offs = [o for o in offs if o[0] <= GLOW_RINGS[-1][0]]
      glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
      for y in range(H):
          for x in range(W):
              for d, dx, dy in offs:                               # nearest lit pixel wins
                  c = lit.get((x + dx, y + dy))
                  if c:
                      a = 255 if d == 0 else next(al for lim, al in GLOW_RINGS if d <= lim)
                      glow.putpixel((x, y), c + (a,))
                      break
      return glow
  ```

  Add to the json under `windows`: `"light": {"file": "<name>-skyline-windows-light.png", "padding": 16, "layer": "over silhouette, beneath sharp windows"}`. Draw order in the game: silhouette, then glow at (left − 16, top − 16), then windows.
  - Don't use `GaussianBlur`. A blur mixes the colours of neighbouring windows and loses their shapes, and Joakim rejected it.
- **Outputs** in `assets/backgrounds/`:
  - `<name>-skyline.png`: the silhouette.
  - `<name>-skyline-windows.png`: same size and alignment.
  - `<name>-skyline-windows-light.png`: the glow (see above).
  - `<name>-skyline.json`: `{"file", "w", "h", "windows": {"file", "light": {"file", "padding": 16, "layer"}}, "source", "px_per_m"}`.
  - Wiring the skyline into the game is a code task. Don't do it unless asked.
- **Preview for Joakim:** at 3× nearest-neighbour, showing the silhouette on the sunset, then silhouette with windows on the sunset, then the windows alone on black. Check that no window pixel falls outside the silhouette (count it).

## 6. Rules Joakim has given (Barcode, 28 Nov)

- Follow the reference closely. Iconic shapes and window patterns must be traced, not invented. Fewer windows are fine as long as the style is kept.
- Leave gaps between buildings where real life has gaps. Remove the background and any foreground clutter (low buildings, cranes, reflections).
- Map windows on front facades only. On the rightmost Barcode tower:
  - The top three terrace storeys were removed.
  - Every terrace window row is as wide as the white block below it and ends at the stepped right edge.
  - The top row is shifted left by one step.
  - Whole rows light up.
  - The grey mass ends where the rows end.
  - The dark stepped motif is a symmetric staircase, and the grey's left edge follows it.
- Windows in the pixel version are cyan, pink and purple, never yellow.

## 6b. Rules Joakim has given (Rådhuset, Plaza, Postgiro, 28 Nov)

- Single-landmark skylines get their own height, not the Barcode scale: Plaza 100 px, Rådhuset about 70 px, Postgirobygget 90 px.
- Rådhuset: the clock tower is on the right, and the clock must be visible, drawn on the same layer as the windows.
- Filler skylines: generic silhouette-only strips (no windows, no glow), 40–60 px, lower than the landmarks, to fill the gaps between and behind them (`filler_pixel.py`).
- Postgirobygget: two «eyes» on round boards standing on posts on top of the right tower (not on the facade); the canvas grows upwards for them while the building stays 90 px. Each eye is two semicircles, no text: left dark cyan over pink, right bright cyan over dark cyan, on the window layer so they glow. The black pupil is a single separate sprite (`postgiro-skyline-pupil.png`) that the game moves to look at the player; the json `eyes` block gives the centres and travel.

## 7. Working method (cloud plus Mac)

- **Mac copy first:** the repo is on Joakim's Mac (`~/git/tysseng/oslostil`); ask for access to that folder.
  - The Mac copy is the source of truth. Stage `landmarks.py` (and the pixel script) and check its md5 before editing.
  - Do the work in the cloud workspace (Python, Pillow, Playwright/Chromium are installed).
- **Committing:**
  - Write with `device_commit_files`, staging each round under a new folder (`/mnt/user-data/outputs/bNN/`).
  - Before overwriting a script, check that its md5 on the Mac still matches what you staged.
  - Afterwards, verify on the Mac: md5 of the scripts, and md5 of the PNGs via `Image.open(f).convert('RGBA').tobytes()`.
  - SVG md5s differ after transfer, so check the `viewBox` instead.
- **Rules on the Mac:**
  - Never write to a `.vN` file. Freeze a version only when Joakim approves it: copy it to the next free `.vN` with `cp -n` on the Mac.
  - Don't delete on the Mac; move unwanted files to `assets/landmarks/_to_delete/`.
  - Don't run the generator on the Mac right after committing.
- **When done:**
  - Update the row in `ASSETS.md`.
  - Add any new rule from Joakim to `ART_BRIEF.md` (Landmarks) and to section 6 above.
  - Send ONE contact sheet and a few lines on what changed. Keep replies short.
