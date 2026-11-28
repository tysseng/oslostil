# Oslostil: reusable neon art instructions

You are the ART side of Oslostil, a side-scrolling pixel-art rhythm game.

Repository: `~/git/tysseng/oslostil`.

Read `ART_BRIEF.md` first, then the relevant parts of `ASSETS.md`. Use this file for the Neon Oslo workflow. The user will specify which sprites to make; do not choose or generate a batch before receiving those instructions.

## Setting

These assets belong to Neon Oslo, specifically Barcode/Bjorvika: the financial district beside the fjord. Think glass offices, stylish waterfront life, promenade infrastructure and harbour details, not a generic cyberpunk city.

## Style

- Late-80s synthwave, matching the approved Entur, Bekk and Knowit buildings.
- Near-black opaque surfaces; bright pink is dominant, cyan secondary, with restrained yellow and purple accents.
- Recognisable silhouettes, selective illuminated edges, darker shades for form and hand-placed pixel antialiasing.
- Buildings generally favour pink toward the top and cyan toward the bottom.
- Flat front elevations for buildings and street props; side profiles for vehicles. No isometric perspective.
- Keep artwork crisp. Softness belongs primarily in separate glow/light layers.
- Do not outline every detail brightly: preserve dark areas and readable silhouettes.
- Existing approved company signs are references, not permission to add new brands without the user's instruction.
- Dark-background contrast rule: sprite borders and structural silhouettes must use pink, cyan or another neon
  edge colour when needed. Near-black can remain inside openings and recesses, but it must not be the only visible boundary.
- Sign frames use 1 px neon outlines with a 1 px gap between the frame and lettering. The lettering itself is
  pink. Keep corners square and include the padding row above the lettering.
- Deliver sign glow as a separate foreground light image, drawn after the entire shelter sprite,
  including its lettering. Do not bake the halo into a purple sign face or hide it behind the shelter.
- The whole sign glows: use a broad, low-intensity halo from both frame and lettering,
  extending outside the sign borders without blurring the sharp artwork.
- Shelter roofs stay flat and front-elevation: no 3D perspective, stepped underside or rib-depth effect.
  Roofs use colored pink/cyan edges rather than black borders.

## Neon street lighting

- Modern neon poles use their own separate downward light cone in cyan.
- The cone starts at the lens/head and extends uninterrupted to the ground/base of the sprite.

## Scale

The game is 320 x 180 game pixels. One source-image pixel equals one game pixel. The girls are approximately 30-32 pixels tall.

| Approved asset | Native dimensions |
|---|---|
| Entur | 108 x 85 pixels, including sign |
| Bekk | 153 x 45 pixels |
| Knowit | 117 x 76 pixels |
| SHORTSH/FT dealership | 132 x 45 pixels, rooftop sign unchanged at 43 x 11 |

Choose dimensions appropriate to the asset and its intended depth, rather than forcing everything into one cell size.

## How assets are made

Use reproducible Python/Pillow generators under `tools/sprites/`. Study:

- `tools/sprites/neon_cars_preview.py`: shared palette and `glow_layer()`.
- `tools/sprites/neon_highrise_preview.py`: building style.
- `tools/sprites/neon_bekk_preview.py`: approved Bekk geometry, windows and lighting.
- `tools/sprites/neon_dealership_preview.py`: native-size showroom redraw with antialiased reduced cars/screens, a preserved rooftop sign, separate exterior glow and spotlight beams.

Draw directly at native game-pixel resolution using explicit polygons, lines and pixels. Do not create a large illustration and shrink it into a sprite.

Deliver:

1. Transparent RGBA sprite PNG.
2. Separate aligned glow PNG where appropriate.
3. JSON metadata describing dimensions, anchor/base, glow padding and any animation layout.
4. The generator and its exact run command.

Existing neon assets commonly use 16 pixels of glow padding on every side. A padded glow is drawn at sprite position minus that padding. Reuse the existing glow helper where suitable. Keep coloured glow separate from opaque artwork; separate spotlight beams when they need their own rendering layer.

For animated assets, keep frame dimensions and anchors identical. Document frame count and suggested fps. Only animate details that benefit from it.

## Workflow

Start with drafts under `previews/<batch-name>/`.

Do not overwrite approved assets or run existing generators blindly: some also rewrite production assets. Preserve unrelated worktree changes and never overwrite versioned approved artwork.

Do not modify gameplay, editor registration, collisions or the default level unless the user explicitly asks.

After approval, put final scenery in `assets/backgrounds/` and smaller props in `assets/sprites/`, following the relevant existing conventions. Update the relevant asset entries in `ASSETS.md`.

## Previews

Show ONE contact sheet per batch, not one image per asset.

- Enlarge x4 using nearest-neighbour.
- Include Victoria from `assets/sprites/victoria.png` for scale, using a single appropriate frame rather than the whole sheet.
- Show each asset on a light background and on a dark background with its glow composited.
- Align bases and label native dimensions.
- Include a small scene composition when useful to judge overlap and depth.

## Parallax intent

Entur/Bekk/Knowit occupy the background at 35% foreground speed, ahead of the far landmark silhouettes at 15%.

New street structures can sit between those buildings and gameplay. Close decorative foreground pieces should be sparse, with most obstruction below knee height. Leave gaps that reveal the fjord. Avoid hiding enemies, jump trajectories or landing surfaces.

These are art composition guidelines, not instructions to change scrolling or collision code. Record the intended layer in the handover for the code side.

## Communication

Keep replies short. Wait for the user's asset instructions after reading this file.

## Keeping these instructions current

As work progresses, add durable, user-approved style decisions and workflow rules to the relevant sections of this file. Do not turn tentative suggestions, rejected drafts or individual task status into permanent instructions.

Replace superseded guidance instead of accumulating contradictory rules. Keep general art rules in `ART_BRIEF.md`, asset dimensions/status in `ASSETS.md`, and this file focused on the reusable Neon Oslo workflow. Update the related documents when an approved change affects them.

Keep generator paths, examples and delivery conventions aligned with the actual repository. Preserve earlier approved decisions unless the user explicitly changes them. If instructions conflict and the intended rule is unclear, ask before drawing.

At the end of an art session, incorporate any newly approved reusable guidance so the next chat can start by reading this file.
