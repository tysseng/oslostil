# SHORTSH/FT dealership: lower-resolution redraw handover

## Task

Make the car dealership smaller by redrawing everything except the raised rooftop SHORTSH/FT sign at a smaller native pixel size. Preserve the sign's current size, lettering, colours and border. Reposition it above the smaller building; do not shrink it with the building.

The user approved a 2/3-size showroom with the rooftop sign preserved at 1:1, and approved antialiased reductions of the existing display cars and screens. Production assets have been updated.

Read `NEON_ART_INSTRUCTIONS.md`, then the relevant dealership entries in `ART_BRIEF.md` and `ASSETS.md`.

## Authoritative source and outputs

- Generator: `tools/sprites/neon_dealership_preview.py`.
- Sprite: `assets/backgrounds/neon-dealership.png`, 132 x 45 game pixels.
- Exterior glow: `assets/backgrounds/neon-dealership-light.png`, 164 x 77 pixels, with 16 pixels of padding on each side.
- Foreground beams: `assets/backgrounds/neon-dealership-beams.png`, 132 x 45 pixels.
- Geometry: `assets/backgrounds/neon-dealership.json`.
- Car references: `assets/sprites/neon-countach.png` and `neon-testarossa.png`, with their corresponding `-light.png` files.
- Rendering contract: `src/render/neon-dealership.ts`.

The generator builds the body at native 132 x 45 resolution. The dealership is decorative and has no walkable collision surface.

Running the existing generator writes production assets as well as previews. Do not run it merely to inspect a draft.

## Final approved design to preserve

- Flat front elevation, not isometric or perspective.
- Near-black showroom with two glass display bays and three structural columns.
- A mirrored Countach in the left bay and a Testarossa in the right bay.
- Left car stands on a low raised display platform.
- Two cyan information screens: a slanted side-view screen on the left and a front-facing screen on the right.
- Subtle glass reflections; cars remain clearly visible.
- Fascia with a pink top edge, pink dotted detail and cyan lower edge.
- Raised SHORTSH/FT sign above the fascia, not lettering inside the fascia.
- Sign has a bright pink rectangular border, dark interior, pink lettering and a cyan slash.
- Sign is raised one pixel relative to the earlier version; retain the small separation/support arrangement.
- Cyan base edges and selective pink/cyan column highlights.
- Two pink ceiling fixtures with cyan lenses and soft downward cyan beams.
- Exterior glow and foreground beams remain distinct outputs.

The generator reads the original sprite, glow and beams from `tools/sprites/references/neon-dealership-original*.png`; these tracked references keep clean-checkout regeneration independent of replaced production assets. It crops the sign's 43 x 11 pixels from the original sprite. The sign is centred over the reduced building and remains unchanged at 1:1; its glow is regenerated at the new position.

## How to recreate smaller shapes

The building is redrawn on a native pixel grid, not scaled as a whole sprite. Antialiased reductions are intentionally limited to the approved car and screen components.

1. Keep the approved body at 132 x 45 native pixels and separate the unchanged 43 x 11 rooftop sign from the body layout.
2. Redraw the fascia, columns, bays, floor, platform, screen positions and lamps on the smaller integer grid.
3. Use antialiased reductions of the approved standalone car sprites and screen artwork, retaining their separate car glow and cyan screen halos. Do not overwrite the standalone approved assets.
4. Generate fresh exterior glow with the existing `glow_layer()` helper and recreate aligned beams from the reduced lamp positions.

Maintain one-pixel sharp edges where appropriate. Do not blindly scale line widths, glow padding or tiny details by the body reduction factor. Hand-placed intermediate colour pixels are appropriate for slanted screen edges and curves.

Avoid arbitrary edits to the design: preserve the approved arrangement, colours, recognizable cars and sign. Where a detail cannot survive at the requested size, explain the necessary simplification.

## Layering and geometry contract

- Sprite and beams share the same unpadded canvas and base alignment.
- Exterior glow is padded by 16 pixels on every side and drawn behind the sprite.
- Foreground beams draw over the characters.
- Internal showroom lighting is clipped to the glass/interior rather than spilling across structural elements.
- Neither the sign nor the fascia is walkable.
- Update exported `w`, `h`, glow dimensions and beam alignment consistently.
- The dealership shares the HQ rendering layer and 35% foreground parallax.
- The dealership remains editor-placeable and harmless, but is not standable.

## Low-cost preview and approval workflow

The approved comparison sheet remains under `previews/neon-dealership-small/`; its original source capture lets the canonical generator reproduce the comparison.

Produce one contact sheet showing:

- Original and smaller dealership, with bases aligned.
- Victoria from a single 24 x 32 frame of `assets/sprites/victoria.png` for scale.
- Light-background artwork and dark-background artwork with glow and beams.
- A player standing under a beam to demonstrate the foreground light.
- Native dimensions, enlarged x4 with nearest-neighbour.

Approval is complete. The reproducible generator, production images, metadata and related documentation are now updated together.

## Acceptance checklist

- Smaller native building, platform and fixtures; antialiased reduced cars/screens; rooftop sign remains exactly its original native size.
- Both display cars remain recognizable and fit inside their bays.
- Glow padding, beams and metadata agree with the final geometry.
- Existing production assets and unrelated worktree changes remain untouched during preview.

## Updating this handover

Record the agreed target dimensions and any approved simplifications here as the next chat progresses. Replace obsolete measurements after final approval, and keep shared style rules in `NEON_ART_INSTRUCTIONS.md` rather than duplicating new general rules here.
