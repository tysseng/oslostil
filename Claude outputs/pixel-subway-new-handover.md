# Pixel new subway: hand-over (29 Nov)

The new T-bane (light grey, 3 cars) is now a pixel sprite in level 4 (bar 42, Valkyrien), variant B (lit windows + window glow).

## Files

- **Generator:** `tools/vehicles/pixel_subways.py` (run in the cloud copy). `--no-glow` builds variant A.
- **Output:** `assets/vehicles/pixel/`
  - `subway-new.png`: 1× sprite, **548 × 45** (was ≈ 549 × 46 from the hi-res master), front on the right, wheel bottoms on the last row.
  - `subway-new@2x.png`: the 2× master.
  - `subway-new-glow.png`: 580 × 77, padding 16, `screen`: warm glow round every lit pane (cab, side and door windows).
  - `subway-new.json`: `w`, `h`, `ppm` 10, `front` right, `sign` null, `roof` 42, `glow` {file, cell, padding}. No lamps, so no light layer.

## Code (`src/render/scenes.ts`)

- `subwayUrl` now points at `pixel/subway-new.png`; new imports `subwayGlowUrl` and `subwayMeta`.
- `drawSubway` draws the sprite unsmoothed at `(round(nose − w), round(GROUND + TRAIN_WHEEL_OFFSET) − h)` with `w`/`h` from the json (replaces `meta()` / `HIRES_PPM` sizing), then the glow with `screen` at `(left − pad, top − pad)`. The tagger paint and tagger are unchanged.

## Checks

- `npx tsc --noEmit` passes.
- `node --test tests/*.mjs`: 68 pass, 3 fail (tests 15, 23, 32: skyline), same as without this change.
- Snapped at t 82.5, 86, 89: `Claude outputs/pixel-subway-new-ingame.png`.
