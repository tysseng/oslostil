# Kaos level: Rampage homage, implementation guide

For the code side. The art side delivers the files below; this explains how to draw and drive them. Nothing here needs new art to work; tuning numbers are suggestions.

**What it is:** In Kollektivkaos and the final wave, a middle background layer shows three smashable landmarks (Postgirobygget, Rådhuset, MUNCH). Giant monsters climb them and punch holes in them, Rampage style. Postgiro shakes, sinks into the ground in a dust cloud and leaves a rubble heap on its scripted timeline unless the ape is defeated before the sink. Monsters don't hurt the girls, but can be defeated with one projectile for 1,000 base points; defeated monsters stop damaging buildings.

## Files

Regenerate everything with `python3 tools/kaos/buildings.py && python3 tools/kaos/monsters.py && python3 tools/kaos/fx.py`. The contact sheet comes from `python3 tools/kaos/contact.py out.png`; it composes buildings cell by cell exactly as described below, so `contact.py` is a working reference for the drawing code.

| File | What | Size |
|---|---|---|
| `assets/backgrounds/kaos-postgiro.png` | 4 damage stages side by side (0 intact, 1 cracked, 2 broken, 3 holes) | 4 × 66 × 122 |
| `assets/backgrounds/kaos-radhuset.png` | same | 4 × 125 × 98 |
| `assets/backgrounds/kaos-munch.png` | same | 4 × 76 × 116 |
| `assets/backgrounds/kaos-postgiro-rubble.png` | heap left after the collapse, base on the bottom row | 78 × 18 |
| `assets/backgrounds/kaos-buildings.json` | per building: cells, hp, climb edges, roofs, collapse | |
| `assets/sprites/kaos-monsters.png` + `.json` | 3 rows (kaiju, ape, wolf) × 16 columns of 48 × 48 cells | 768 × 144 |
| `assets/sprites/kaos-monsters-silhouette.png` | White silhouettes on transparency, matching every colored monster pixel | 768 × 144 |
| `assets/sprites/kaos-dust.png` | collapse dust cloud, 10 frames | 10 × 144 × 64 |
| `assets/sprites/kaos-fx.png` | 16 × 16 cells × 4 frames: impact, bronze / brick / aluminium chunks, glass | 64 × 80 |
| `assets/sprites/kaos-hpbar.png` | optional building damage meter frame | 42 × 7 |
| `assets/sprites/kaos-fx.json` | fx rows, dust and hp-bar layout, debris kinds per building | |

All of it is pixel art at 1 image px = 1 game px. Draw it unscaled and unsmoothed, at integer positions. Everything is opaque except the dust (semi-transparent rim and fade-out).

## Scale and layer

- **Layer:** a middle background layer, behind the girls and the foreground props and **in front of the Tokyoslo street** that the chaos scene draws. The colours are graded for Kollektivkaos (orange fire sky, dark plum street, amber windows), a step lighter than the street so the buildings read in front of it. Put the buildings and the monsters on the same layer with the same parallax, because a monster has to stay glued to its wall. The HQ layer's 35 % is a good start.
- **Base line:** each building stands with its bottom row on the layer's base line. `GROUND` (y = 150) works, or a few px higher if a street strip runs in front.
- **Scale:** about 1.1 px per metre. Postgiro is 122 px tall and a monster about 41 px, so a monster covers about 7 storeys, like in Rampage. This is not girl scale, on purpose: they are giants in the background.

## Buildings: damage cell by cell

`kaos-buildings.json` gives, per building (`postgiro`, `radhuset`, `munch`):

| Field | Meaning |
|---|---|
| `file`, `w`, `h` | the strip; one stage frame is `w × h`, and stage `s` starts at x = `s × w` |
| `stages` | 4 |
| `cell` | 8: damage works on 8 × 8 squares of the image |
| `cells` | `[[col, row], …]`: the hittable cells (at least 35 % building). Cell (c, r) covers x `c×8 … c×8+7`, y `r×8 … r×8+7` |
| `hits_per_cell`, `hp` | 3 hits take a cell from 0 to 3; `hp` = cells × 3 |
| `falls`, `collapse_at` | only Postgiro falls (`true`): collapse when the total damage (sum of the cell stages) reaches `collapse_at` (55 % of hp) |
| `edges` | `[[y, xl, xr], …]` every 2 px of height: the left and right silhouette x at that y. Used for climbing; MUNCH's top leans, so its edges slope |
| `roofs` | `[[x0, x1, y], …]`: flat tops at least 6 px wide that a monster can stand on (Rådhuset has the block roof and both tower tops) |
| `rubble` | Postgiro only: the heap file and size |

**Drawing:** keep a `damage[cell] = 0…3` map per building. Draw it cell by cell, taking each cell from the frame that matches its damage:

```ts
for each cell (c, r) in the w×h grid (all of them, not just `cells`):
  s = damage.get(c, r) ?? 0
  ctx.drawImage(img, s*w + c*8, r*8, 8, 8, bx + c*8, by + r*8, 8, 8)   // clamp the 8 at the right/bottom edge
```

Cells outside `cells` are always stage 0 (they're mostly air). Stage 3 cells on the silhouette have transparent bites, so the outline gets chewed. That's why this has to be done per cell and not by swapping the whole image. Cache the composed building in an offscreen canvas and redraw only when a cell changes.

**Hits:** a hit raises one cell by one stage (max 3). The building's damage is the sum of all stages. To make holes cluster like in Rampage, a hit on a cell that is already at 3 can raise its weakest 4-neighbour instead.

**Damage meter (optional):** frame `kaos-hpbar.png`; fill the rect `fill` = [2, 2, 38, 3] with `colors.high/mid/low` in proportion to the remaining hp (or, for Postgiro, the distance to `collapse_at`).

## Postgiro collapse

When the damage reaches `collapse_at` (or on a scripted beat, see below):

1. **Shake**, 1 beat (0.49 s at 122 BPM): offset the building ±1 px in x, switching every 2 frames. The damage stays as it is.
2. **Sink**, about 2 beats: move it down with `dy += v·dt` and `v += 240 px/s²` until `dy ≥ h`. Keep shaking ±1 px. **Clip at the base line** (`ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, baseY); ctx.clip()`) so it sinks into the ground instead of sliding over the street. If you like, raise every cell's damage by 1 at the start of the sink so it looks more broken as it goes.
3. **Dust:** at the start of the sink, play `kaos-dust.png` once (10 frames, 6 fps). Centre it on the building and put its bottom row on the base line (`x = bx + w/2 − 72`, `y = baseY − 64`). Draw it **in front of** the building and the monsters on its layer, on the same parallax. The cloud grows and billows up to about 50 px. Frames 0–6 (`opaque_until`) are fully opaque from the cloud down to the ground across about 124 px, so they hide the building's base and the sinking edge completely. Only the outer rim of the upper puffs is semi-transparent. Frames 7–9 fade out, so the building must be fully sunk by dust frame 7 (≈ 1.1 s; the 2-beat sink takes ≈ 1 s). Draw it with normal alpha (no `screen`).
4. **Rubble:** from frame 4 of the dust, draw `kaos-postgiro-rubble.png` centred on the building, base on the base line, behind the dust. It stays.
5. **Monsters on it** switch to `fall` and drop with gravity to the base line, then `idle`.

Rådhuset and MUNCH don't fall (`falls: false`); they just end up full of holes. The same shake-and-sink code would work for them if wanted later.

## Monsters

`kaos-monsters.json`:

- **`cell` [48, 48]**: feet on the bottom row, body centred near x = 24, **facing left**. Draw at `(feetX − 24, feetY − 48)`. Mirror (`scale(-1, 1)`) for facing right, which also mirrors `fist` and `grip_x` (x → 47 − x).
- **`columns`**: `idle0 idle1 walk0–3 climb0 climb1 cpunch0 cpunch1 punch0 punch1 jump roar0 roar1 fall`.
- **`anims`** (column lists) and **`fps`**: idle [0, 1] @ 3, walk [2–5] @ 8, climb [6, 7] @ 6, climb_punch [8, 9], punch [10, 11], jump [12], roar [13, 14] @ 6, fall [15].
- **`monsters.{kaiju, ape, wolf}`**: `row`, the visible idle size `w × h` (about 41–44 px tall), `fist` (cell coordinates of the fist in `cpunch1` and `punch1`, facing left), `grip_x` 11 (the cell column that touches the wall while climbing).

**Climbing:** a monster on a building's **right** edge faces left (unmirrored); on the **left** edge it faces right (mirrored). Put the cell so that `grip_x` sits on the edge x for the monster's chest height, `y ≈ feetY − 28`, taken from `edges`. For MUNCH's leaning top, look the edge up again as the monster climbs, so it follows the slope. Climb at about 12 px/s, alternating `climb0`/`climb1` at 6 fps. At the top, put it on the nearest `roofs` segment, standing (`idle`/`walk`).

**Punching on the beat:** show `cpunch0` (wind-up) on the off-beat and `cpunch1` (hit) on the beat. On the hit frame, convert the `fist` point to building coordinates and hit the cell it falls in. If that cell isn't in `cells`, use the nearest cell in the same row. Then:
- **impact** fx (`kaos-fx.png` row `impact`, 4 frames at 16 fps) centred on the fist;
- 1–2 **debris** pieces from `debris[building]` (for example `chunk_bronze` + `glass` for Postgiro), launched away from the wall (vx 20–40 px/s outwards, vy −30…−60 px/s, gravity 300 px/s²), tumbling through their 4 frames at 12 fps, removed at the base line or off screen. Draw the fx on the building layer, in front of the monsters.

Standing punches (`punch0/punch1`) are for a monster on a roof or on the ground hitting the bottom storeys. The `punch1` fist works the same way.

**Roar** (`roar0/roar1`) on the chorus calls, or after the collapse. **Jump** to move from one building to the next.

## Suggested choreography (STAGE_DESIGN 5–6)

| When | What |
|---|---|
| Bar 58 (Kollektivkaos starts) | The three buildings scroll in on the middle layer. The kaiju walks in from the right and climbs MUNCH, the ape is already on Postgiro's left edge, and the wolf comes up onto Rådhuset |
| Bars 58–65 | Punches on every beat, damage builds up; roars on the «Kaos» calls |
| Bar 65, beat 1 | Postgiro shakes for one beat, then sinks in dust on beat 2. The ape falls with it unless defeated before the sink; damage only sets the building's look. |
| Bars 66–69 (final wave) | The kaiju roars on Rådhuset, then jumps off and walks off to the right, together with the others |
| Before bar 70 | All monsters gone (STAGE_DESIGN: «the monster leaves before bar 70») |

## Notes

- **Own designs:** these are original monsters, not the arcade's characters: a teal kaiju with orange spikes, a chimp with a pale face and big ears, and a grey wolf. The buildings are simplified versions of the real landmarks in this game's style. There's no text or logo anywhere.
- **No light sheet** this time; the lit windows are part of the building art. A fire glow behind the holes could be added later as a separate `screen` layer if Joakim wants it.
- **Changing the cell size** (8) or the column order is a code change too. Add a row in `ASSETS.md`.
