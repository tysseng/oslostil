# Assets

Status of every visual in the game: converted to a pixel-art sprite, or still drawn in code from rectangles.

✅ sprite in the game · 🎨 sprite made, not yet wired into the game · ⬜ drawn in code · — stays in code on purpose

**How the art and code sides work together:** see `ART_BRIEF.md`.
- **Code side:** adds a row under **Requests** when the game needs an asset.
- **Art side:** delivers it, updates the tables below and moves the row to **Done**.

## Requests

| # | Asset | File | Size / layout | For | Status |
|---|---|---|---|---|---|
| 1 | Remaining vehicle masters: tram SL79, old tram, Italian tram | `assets/vehicles/hires/tram-sl79.svg` … | hi-res, same scale as the others | later scenes | open |
| 2 | Tram obstacle, **full length** (rolls in fast; the players get thrown onto it or jump on and ride it) | `assets/sprites/tram-hd.png` | the 5-section new light-blue tram (`tram-new`) through `game_hd.py` (8 game px/m = 32 canvas px/m, ≈ 970 × 140 canvas px), side view, trimmed, wheel bottoms on the last row. The game treats the roof as walkable 31 game px above the wheel bottoms and the length as 242 game px; tell the code side if yours differs | chorus 1 → chorus 2 (`drawTram`) | withdrawn: the game now draws the `tram-new.png` master directly |
| 3 | **Code:** add standable props (`props.png`/`props.json`): solid top at `top` px above the base, place them in the stages. Today only trams have standing physics | `assets/sprites/props.png` + `.json` | cells 112 × 64, bottom-centred; trash 15×17, recycling 24×36, phone booth 21×44, kiosk 106×61 | level 4 street, stations | done: one-way standable tops use `top`; zero tops are not standable |
| 4 | **Code:** street lamps: draw `lamps.png` behind the characters and `lamps-light.png` (same grid, pole centred on x = 48) in front of them; heads are standable at `top` over `top_span` | `assets/sprites/lamps*.png` + `lamps.json` | cells 96 × 80 | level 4 street, subway stations | open (code side) |
| 5 | **Code:** before ninja mode use the thugs (`thug`, `punk`, `tagger`) where the ninjas are; same frame layout as `ninjas.png`, so `src/ninjas.ts` can drive them. The tagger's spray row (row 3, 4 frames, body at x = 32 in the cell) is for the subway scene | `assets/sprites/thugs.png` + `.json` | 40 × 32 cells | before 1:40 | done: wired in (`src/ninjas.ts`); the 16 ninjas before 1:40.15 are now thug/punk/tagger, and `tagger_spray` is an editor item for the subway |
| 6 | **Code:** replace the ticket bot + text label with the zombie passengers; `passengers.json` maps each kind to its label (ADULT, CHILD, SENIOR, STUDENT). Frames: idle ×2, walk ×4, attack ×2 | `assets/sprites/passengers.png` + `.json` | 40 × 32 cells | verse 2, chorus 2 | done: `src/passengers.ts`; the 25 labelled bots are now passengers (label kept above them, in red); the 9 KAOS bots stay bots |
| 7 | **Code:** Kaos level Rampage homage: smashable landmarks on a middle layer (draw per 8 × 8 cell from the damage-stage frame), three climbing/punching monsters, Postgiro shake → sink (clipped at the base line) → dust cloud → rubble. Full guide: `tools/kaos/IMPLEMENTATION.md` | `assets/backgrounds/kaos-*.png` + `kaos-buildings.json`, `assets/sprites/kaos-monsters.png`, `kaos-dust.png`, `kaos-fx.png`, `kaos-hpbar.png` + JSON | buildings 66×122, 125×98, 76×116 (×4 stages); monsters 48 × 48 cells facing left; dust 144 × 64 × 10 | Kollektivkaos + final wave (bars 58–69) | done: `src/kaos.ts`, `src/render/kaos.ts`; optional damage meter not used |
| 7 | **Code:** burning Tokyoslo props: draw `flames.png` sprites over props (after the prop), each anchored at its base (bottom-centre of the 48 × 48 cell) on a surface of the prop (roof = `top`, counter, sill, ground); then `flames-light.png` with `screen`, same frame, offset by −`light_pad` (12). Random start frame per flame. Editor item or a per-prop `burning` list is your call. (Standable props are still request 3.) | `assets/sprites/flames.png`, `flames-light.png`, `flames.json` | cells 48 × 48 (light 72 × 72), 8 frames, `{row, frames, fps, w, h, light}` | chaos, Tokyoslo | open (code side) |
| 8 | **Code:** burning trees `sakura_burning`, `sakura2_burning`: animate trees with `frames` > 1 (column = frame, `fps`, random start frame per tree); draw `trees-light.png` with `screen` after the tree, same row/frame, cell (100 + 2·`light_pad`)², offset by −`light_pad` (28). Place them where the cherry trees are (Tokyoslo, level.json `sakura`/`sakura2` around arr 104.6–109.8), as extra trees or replacing some | `assets/sprites/trees.png`, `trees-light.png`, `trees.json` | cells 100 × 100, 8 frames, 10 fps; new rows 5–6, old rows unchanged | Tokyoslo | open (code side) |
| 9 | **Code:** at the end of Valkyrien the pixel vintage teak subway arrives from the right, driving left, and stops at the platform; green ghost windows | `assets/vehicles/pixel/subway-vintage.png`, `-windows-yellow.png`, `-windows-green.png`, `-glow.png`, `-glow-green.png`, `-light.png`, `.json` | 325 × 45 game px at 10 px/m, front left, wheel bottoms on the last row; window layers same size and origin as the sprite; glow and light layers padded 16 (`screen`) | Valkyrien (`src/render/valkyrien.ts`) | done |
| 10 | **Code:** Flexus pickup (`flexus` in `powerups.json`, 8-frame spin, `hearts` 0) over a `tomb_flexus` prop (standable, `top` 32). Both show up in the editor with no code; decide what picking the logo up gives (points? an extra?) | `assets/sprites/powerups.png` + `.json`, `props.png` + `.json` | powerup cells 32 × 32 (coin 20 × 20); props cells 112 × 64 (tomb 37 × 32) | anywhere (joke) | done: 200 points, no healing; tombstone and Flexus coin in Neon Oslo |
| 11 | **Code:** firecracker weapon: floating unlit `firecracker` pickup, `firecracker_throw` tumbling around `spin`, then `firecracker_blow` once at impact; **triple damage to Kaos-trikken** (`boss_damage` 3); fuse and blast light layers use `screen` | `assets/sprites/firecrackers.png`, `firecrackers-light.png`, `firecrackers.json` | cells 64 × 64; pickup bottom-centred, `blast` and `spin` = cell centre | new weapon | done: editor Power-ups pickup, separate HUD ammo, V/L to fire, impact explosions scroll with the struck layer and triple boss damage |
| 12 | **Code:** the zombie child blows a gum bubble: play `gum_blow` (once) at the child's mouth while the child idles, then release a `gum_float` bubble that drifts up and away (hitbox = its `w × h`); when the player hits it, play `gum_pop` (once) and remove it | `assets/sprites/gum.png` + `gum.json` | cells 32 × 32; draw a `gum_blow` cell at child cell + `child_mouth[idle frame]` − `mouth`; float/pop centred on `centre` | verse 2, chorus 2 | done: child blow, drifting bubble, pop on melee/projectile/stomp, +25 |
| 13 | **Code:** ninjas fence with their swords while approaching: new columns 14–19 in `ninjas.png`, anims `fence` [14–17] (advance loop, 8 fps), `feint` [18], `parry` [19]. Old columns unchanged; thugs are unchanged | `assets/sprites/ninjas.png` + `.json` | 40 × 32 cells, now 20 columns | chorus 1 → end | done: slow fencing approach, occasional feint, and parry on nonlethal hits; thugs unchanged |
| 14 | **Code:** neon lighthouse as editor-placeable Neon Oslo scenery (like the neon street props): glow behind at (x − 16, y − 16), sprite, then the turning beam with `screen` in front, centred on `lamp`; not standable | `assets/sprites/neon-lighthouse.png`, `-light.png`, `-beam.png`, `neon-lighthouse.json` | 36 × 84 (glow pad 16; beam 8 frames of 240 × 40 at 6 fps) | Neon Oslo | done: editor-placeable, 90% foreground speed in front of the play field, animated screen-blended beam; hidden in glitch/British Oslo |
| 15 | **Code:** neon Trafikanten tower as editor-placeable Neon Oslo scenery (like the lighthouse): glow `-light.png` behind at (x − 16, y − 16), then the sprite (base on the ground, bottom-centred), then `-front.png` at (x − 16, y − 16) with `screen` in front of the sprite; not standable (`top` 0) | `assets/sprites/neon-trafikanten.png`, `-light.png`, `-front.png`, `neon-trafikanten.json` | 48 × 124 (pad 16 → light layers 80 × 156) | Neon Oslo | done: editor-placeable, 80% foreground speed between HQ and street props; hidden in glitch and British Oslo |
| 16 | **Code:** Kaos-trikken death: play the new `die` anim (kaostrikken.png frames 16–19, 8 fps) with `pops` at random body points, then `boom` centred on `at` (light layer with `screen`); on `parts_fly_on_frame` hide the boss and launch every part from its `cx, cy` (boss-cell coords, mirror x if flipped) with `vx, vy`, `gravity`, tumbling through the 4 turn columns at `spin` quarter-turns/s, drawn in `z` order; spawn `count` of each `bit_*` with random `vx, vy` in the ranges; remove parts once off screen. Old frame numbers unchanged | `assets/sprites/kaostrikken.png` + `.json` (`die`), `kaostrikken-parts.png`, `kaostrikken-boom.png` + `-light.png`, `kaostrikken-pops.png` + `-light.png`, `kaostrikken-death.json` | parts cell 62 × 62 (22 parts + 5 bits); boom 128 × 128 × 12 at 14 fps; pops 40 × 40 × 7 (3 variants) at 16 fps | boss defeated | done |
| 17 | **Code:** gullwing car + Joakim: stack the layers per cell (wells, wheels, body, Joakim, door); body col 0 = closed, col 1 = open (use it from door frame 1 on); door opens 0→6, Joakim `sit` → `exit` → `turn` → `wave` (loop); wheels fold 0→4 for hover mode (lift the car in code). Where and when in the level is Joakim's call | `assets/sprites/delorean/delorean.png` + `.json`, `delorean-light.png` (hub glow for the wheel rows: draw at x − 16, y − 16 with `screen` right after the car/wheels; json `light`), `joakim.png` + `.json` | cells 128 × 64, tyre bottoms / feet on the bottom row; car 120 × 35 at 1.5 × girl scale, nose left | ending | done: flies in, lands, and Joakim exits and waves through the score screen |

### Done

| Asset | File |
|---|---|
| The two girls | `assets/sprites/victoria.png`, `friend.png` |
| Local trains (pixel) | `assets/sprites/train-green.png`, `train-tomato.png` |
| Automat Victoria | `assets/sprites/automat.png` |
| Street props: trash bin, recycling bin, phone booth, kiosk | `assets/sprites/props.png` + `props.json` |
| Flexus coin, tombstone, firecrackers, gum bubble, «NEXT TRAIN: OSLO S» sign, ninja fencing frames, neon lighthouse, neon Trafikanten tower (1 Dec; wiring = requests 10–15) | see the rows below |
| Street lamps + light | `assets/sprites/lamps.png`, `lamps-light.png`, `lamps.json` |


Sizes are in game pixels; the screen is 320 × 180. For a code-drawn asset the size is how big it is drawn now, which is a sensible frame size for its sprite.

## Characters

| Asset | Status | Size | File / code | Notes |
|---|---|---|---|---|
| Victoria | ✅ | 24 × 32 frames | `assets/sprites/victoria.png` | idle ×2, run ×4, jump up/down, slide, attack; normal + ninja |
| Friend | ✅ | 24 × 32 frames | `assets/sprites/friend.png` | same layout as Victoria |
| Automat Victoria (companion) | ✅ | 24 × 32 frames | `assets/sprites/automat.png` (`tools/sprites/automat.py`) | idle0 idle1(blink) talk0 talk1 cheer0 cheer1 plain; talks when the lyrics are about her, cheers on the chorus calls and the win screen |
| Celebration (ending): both girls in ninja outfits, Automat Victoria | ✅ | 24 × 32 frames | `assets/sprites/celebrate.png` (rows Victoria, friend: turn ×3, front idle ×2, wave ×4, jump takeoff/rise/fall/land), `automat-celebrate.png` (front, wave ×4, jump ×4, blink) + `celebrate.json` (layout, fps, jump timing), from `tools/sprites/celebrate.py`; used for the centered ending celebration and score summary |
| Automat Victoria, rainbow mode (level 2) | ✅ | 28 × 32 frames + ribbon | `assets/sprites/automat-rainbow.png` (fly0 fly1 glitch0 glitch1), `rainbow-tail.png` (6 × 14 segments seg0 seg1 fade0 fade1), `rainbow-tail-light.png`, `rainbow-sparkle.png`, `rainbow.json` (`tools/sprites/rainbow.py`) | she flies on a rubber band above the player through bars 26–33 trailing a stepped rainbow, lands back at bar 34 |
| Kaos monsters (Rampage homage): `kaiju` (teal, orange spikes), `ape` (chimp), `wolf` | ✅ | 48 × 48 cells, ~41–44 px tall | `assets/sprites/kaos-monsters.png`, `kaos-monsters-silhouette.png` + `.json` (`tools/kaos/monsters.py`) | middle-background giants, facing left: idle ×2, walk ×4, climb ×2, climb punch ×2 (fist point in JSON), punch ×2, jump, roar ×2, fall; silhouette sheet matches every colored pixel; request 7 |
| Kaos-trikken (boss) | ✅ | 144 × 128 cells | `kaostrikken.png` + `.json` (`tools/sprites/boss.py`); death set `kaostrikken-parts/boom/pops.png` + `kaostrikken-death.json` (`tools/sprites/boss_death.py`) | walk, idle, attack, hit, `die` (shudder); breaks into 22 tumbling parts + bits under a big explosion; request 16 |

## Enemies and obstacles

New pixel sprites, bigger and clearer than before, are in `assets/sprites/enemies.png` with `enemies.json`, made by `tools/sprites/enemies.py`. The JSON gives row, frames, fps and visible size per type; the cells are 32 × 32 and bottom-centred. Wiring them into the game is the code side's first open task (see `CODE_BRIEF.md`).

All in `drawEnemy` (`src/render/sprites.ts`).

| Asset | Status | Size | Appears | Notes |
|---|---|---|---|---|
| Suitcase | 🎨 | 12 × 12 | intro, verse 1 | |
| Snow pile | 🎨 | 16 × 7 | intro, verse 1 | |
| Pigeon | 🎨 | 10 × 8 | verse 1, pre-chorus 1 | 2-frame wing flap |
| Glitch blob | 🎨 | 11 × 11 | pre-chorus 1 | flickering pixels |
| Hopping glitch (`blob_hop`, `blob_pop`) | ✅ | 16 × 14 hitbox | level 2: squash/stretch hop, 8 frames per beat (land on the beat), moves left in the air; `blob_pop` 5-frame burst; `enemies.png` rows 14–15; low/high/double variants in the editor |
| Enemy ninjas: Shadow (`ninja`), Oni (`ninja_oni`, katana, 2 hp), Wanderer (`ninja_kasa`, straw hat, short sword) | ✅ | 18 × 30 (40 × 32 cells) | chorus 1 → end | `assets/sprites/ninjas.png` + `.json` (`tools/sprites/ninjas.py`): idle, run ×6, crouch, jump up/down, attack ×3; facing left. Jumps and frame choice in `src/ninjas.ts`: Shadow hops once on the way in, Oni leaps and slashes, Wanderer keeps hopping. The level's 82 ninjas are spread evenly over the three kinds |
| Drone | ✖ | 18 × 8 | | replaced by the seagull (the sprite stays in the sheet) |
| Seagull (`gull`) | ✅ | 22 × 12 body (wings 26 × 31) | chorus 1 → end | `enemies.png` row 13: 8-frame flap at 14 fps, out of step per gull; JSON `dy` 11 draws the cell lower so the body sits on the base; stompable like the pigeon. All drones in `level.json` are now gulls |
| Ticket bot | 🎨 | 12 × 22 | verse 2, chorus 2 | label (CHILD/ADULT/STUDENT/SENIOR/KAOS) is text above it; to be replaced by the zombie passengers |
| Zombie passengers: adult (yellow bob, trench coat, handbag), child (red cap), senior (newspaper), student (beanie, joint) | ✅ | 18 × 30 / 25 / 27 / 30 | verse 2, chorus 2 | `assets/sprites/passengers.png` + `.json` (`tools/sprites/people.py`): pallid skin, red glowing eyes, ordinary clothes; idle ×2, shambling walk ×4 with arms out, attack ×2 (the senior swats with his paper); request 6 |
| Thugs: thug (leather jacket), punk (pink mohawk), tagger (orange hoodie, spray can) | ✅ | 18 × 30 (punk 32 with the mohawk) | before ninja mode | `assets/sprites/thugs.png` + `.json`: same 14 columns as the ninjas; row 3 = the tagger's spray mode, 4 frames with a slightly transparent pink mist (body at x = 32 so the mist fits); request 5 |
| Ninja fencing frames (`fence` ×4, `feint`, `parry`) | 🎨 | 40 × 32 cells | approach, chorus 1 → end | `ninjas.png` columns 14–19 (`tools/sprites/ninjas.py`): en-garde advance with the blade pointing forward-up and the back arm raised, a short thrust, a high parry; the Shadow ninja holds a short blade here; request 13 |
| Gum bubble (`gum_blow`, `gum_float`, `gum_pop`) | 🎨 | blow up to 15 × 15; float 18 × 16 | verse 2, chorus 2 | `gum.png` + `gum.json` (`tools/sprites/gum.py`): the zombie child blows it (attaches at the child's mouth), it drifts away wobbling, bursts into pink strands when hit; request 12 |
| Vice enemies: `vice_thrower` (white suit, pink tee, black aviators, cyan suitcase), `vice_scooter` (white suit, teal tee, blond mullet, black e-scooter with pink neon), flying case `suitcase_fly` | ✅ | 18 × 30; scooter 30 × 34; case 11 × 11 | editor: Enemies, Vehicles, Hazards; not placed in default level | `vice-thrower.png`, `vice-scooter.png` + `vice-scooter-light.png`, `suitcase-fly.png`; cells, animations, fps and hitboxes from `assets/sprites/vice.json`. `src/vice.ts` stops the approaching thrower within 180 px, releases once on column 8 at the authored point, then walks empty-handed. Cases follow a shallow gravity arc aimed at the player's position on release, reaching it in 0.25–0.5 seconds; shootable, sliceable and stompable, removed on landing/offscreen. Standalone editor cases launch left from their placed position. Scooter moves faster than walkers; matching padded light frame draws in front with screen blending. All sheets face left, unmirrored, unsmoothed and integer-aligned (`src/render/vice.ts`). |
| Tram | ⬜ | 92 × 33 | several times | jump over it; «!» warning is text |
| Fire | 🎨 | 14 × 9 | pre-chorus 2 | animated flames |
| Boss shot | 🎨 | 8 × 8 | boss phase | |
| Boss fireball | 🎨 | 12 × 8 | boss phase | |

## Pickups and projectiles

| Asset | Status | Size | Code | Notes |
|---|---|---|---|---|
| Health power-ups: `cocoa` (Sandvika +1), `neon_heart` (Neon Oslo +1, pulses, glow), `bun` (skolebolle, British Oslo +1), `nigiri` (salmon, Tokyoslo +2), `bubble_tea` (Tokyoslo +1) | ✅ | 14–19 × 12–21 (66 % of the first version; still larger than life) | `assets/sprites/powerups.png` + `powerups-light.png` + `powerups.json` (`tools/sprites/powerups.py`); available in the editor and placed in the default level; PERFECT neon heart heals fully |
| Flexus logo pickup (`flexus`) | 🎨 | 20 × 20 | `powerups.png` row 5 and padded `flexus-light.png` (`tools/sprites/flexus.py`, drawn in by `powerups.py`) | the round Flexus card-reader logo (ring blue over green, green arrow, blue dot, red arrow) on a white coin with a silver rim; 8-frame half turn at 12 fps with a ghost-like glow that illuminates Valkyrien's darkness; `hearts` 0; request 10 |
| Firecracker (`firecracker`, `firecracker_lit`, `firecracker_throw`, `firecracker_blow`) | ✅ | 19 × 17; lit 23 × 22; throw 43 × 37 (spin); blast 53 × 50, including debris | `firecrackers.png` + `-light.png` + `.json` (`tools/sprites/firecrackers.py`) | editor-placeable unlit pickup that floats gently; separate top-row ammo, V/L fires a tumbling cracker; impact explosion scrolls with the foreground or the Rampage monster's building layer, with unclipped burst and screen-blended light; 6 boss HP versus a normal shot's 2; request 11 |
| Paper ticket (pickup) | 🎨 | 8 × 6 | `drawEnemy` | will also be the ammo (see IDEAS.md) |
| Coin | 🎨 | 7 × 7 | `drawEnemy` | could spin |
| Ticket terminal (power-up) | ✅ | 21 × 26 | `enemies.png` row 8 (`tools/sprites/enemies.py`), `drawEnemy` | «Kort mot terminalen»; Verifone UX700-style bank terminal in three-quarter view: white shell, teal-to-blue wavy screen, card reader and the diagonal black card slot on the side; frame 1 pulses brighter; teal screen glow baked into the cell (hitbox excludes it) |
| Thrown ticket | ⬜ | 6 × 4 | `drawGame` in `src/render/screens.ts` | rotates in flight |
| Shuriken | ⬜ | 6 × 6 | `drawGame` | ninja-mode projectile |

## Effects and HUD

| Asset | Status | Size | Code | Notes |
|---|---|---|---|---|
| Katana slash arc | ⬜ | ~20 × 30 | `drawGirl` in `src/render/sprites.ts` | canvas strokes; could be a 3–4 frame sprite |
| Hit sparks / particles | ⬜ | 2 × 2 | `drawGame` | could be small burst sprites |
| Hearts (HUD) | ⬜ | 7 × 6 | `drawGame` | pixel hearts, or tickets if they become ammo |
| Power-up ★★★ (HUD) | ⬜ | text | `drawGame` | |
| Progress bar (HUD) | — | 30 × 4 | `drawGame` | |
| Screen flashes (scene cut, ninja, colour change, final hit) | — | full screen | `flash` in `src/render/draw.ts` | |
| Text: banners, score, pop-ups, title, win screen | — | | `text` in `src/render/draw.ts` | font: Press Start 2P |
| Lyric subtitles | — | | `src/ui/subtitles.ts` | HTML layer, not canvas |

## Street props

Pixel sprites at girl scale, front view, in `assets/sprites/props.png` + `props.json` (`tools/sprites/props.py`; 112 × 64 cells, bottom-centred; JSON adds `top`, the walkable height). Wiring them in is request 3.

| Prop | Status | Size | Notes |
|---|---|---|---|
| Round trash bin (dark green, slatted) | 🎨 | 15 × 17 | |
| Textile recycling bin (red, no logo) | 🎨 | 24 × 36 | |
| Phone booth (red «TELEFON») | 🎨 | 21 × 44 | top 44: one jump |
| Kiosk (freestanding, «KIOSK»), at dusk | ✅ | 106 × 61 | top 61: double jump; roof overhangs a pole on the left. Dark outside, lit windows and name plate, two downlights; its light (two warm cones + sign glow) is in `props-light.png` (same grid as `props.png`), drawn in front of the characters by `drawLampLight` |
| Street lamp, roadside, one arm | 🎨 | 31 × 62 | `lamps.png` row 0; arm points left, mirror for right; cool LED light |
| Street lamp, roadside, two arms | 🎨 | 53 × 62 | row 1 |
| Street lamp, round globe | 🎨 | 13 × 58 | row 2; warm light |
| Street lamp, vintage lantern | 🎨 | 17 × 46 | row 3; warm light |
| Subway platform lamp, two rising arms | 🎨 | 55 × 74 | row 4; cool light |
| Lamp light (smooth gradients: cones, radial glow, ground pool) | 🎨 | 96 × 80 cells | `lamps-light.png`, same grid as `lamps.png`; draw in front of the characters |
| Tokyoslo: red lacquer bin (`bin_tokyo`) | ✅ | 13 × 17 | `props.png`; one jump |
| Tokyoslo: two vending machines (`vending`) | ✅ | 31 × 43 | lit fronts, cool glow in `props-light.png`; one jump |
| Tokyoslo: lantern string between bamboo poles (`lanterns`) | ✅ | 92 × 51 | 2 frames sway/glow; warm-red glow; walkable rope follows the sagging curve |
| Tokyoslo: vertical neon sign (`neon`) | ✅ | 18 × 53 | 3 frames flicker (one glyph drops out); pink glow; invented glyphs; standable top |
| Tokyoslo: ramen cart (`yatai`) | ✅ | 48 × 37 | 3 frames (noren flutter, steam); lantern glow + counter light; one jump |
| Tokyoslo: konbini (`konbini`) | ✅ | 102 × 59 | bright windows, lit «KONBINI» band, two cool cones; double jump |
| Tokyoslo lamp: vermilion post with red paper lantern (`tokyo_lamp`) | ✅ | 24 × 62 | `lamps.png` row 5; warm-red radial light |
| Tokyoslo stone lantern (`toro`) | ✅ | 19 × 37 | `lamps.png` row 6; firelight sideways and down; flat top, one jump |
| Park bench, European (`bench_park`) | ✅ | 38 × 18 | dark green cast-iron ends, wooden slats; one jump |
| Station bench, Sandvika (`bench_station`) | ✅ | 43 × 17 | steel frame, light wood slats; one jump |
| Neon street props (`neon_lamp_post`, `neon_bench`, `neon_tram_shelter`, `neon_bollards`, `neon_trashcan`) | ✅ editor-placeable | 28 × 64, 52 × 18, 112 × 68, 36 × 20, 18 × 20 | Separate bottom-centred sprites and padded glow layers in `assets/sprites/neon-*.png`, metadata in `neon-street-props.json`; the shelter's sign light is drawn over its sprite. All have standable tops; generated as previews by `tools/sprites/neon_street_props_preview.py`. |
| Glitched machine clone (`glitch_machine`) | ✅ | 28 × 32 | level 2 glitch: the plain ticket machine breaking up, 8 frames @ 8 fps (slipping slices, pink/cyan split, screen static, «A-A-A», missing-texture blocks); top 31, one jump; screen glow in props-light |
| Copy-pasted machines (`glitch_machine_stack`) | ✅ | 32 × 64 | level 2: a clone pasted on top of another, the top copy slips sideways; top 63, double jump |
| Smeared machine (`glitch_machine_smear`) | ✅ | 66 × 32 | level 2: a clone dragging three echoes to the left; a long platform, top 31 |
| Departure board (`departure_board`) | ✅ | 54 × 46 | level 1: amber «OSLO S 21:04 / SPOR 2» board on two posts; top 45, one jump; amber glow in props-light (`tools/sprites/boards.py`) |
| Broken departure board | ✅ | 64 × 52 frames | level 2: `board-broken.png` + per-frame `board-broken-light.png` + `board-broken.json` (glitch ×3 loop → buckle, buckle, drop, impact, bounce → rest ×2 loop; per-frame top 45 … 20; taller screen so both text lines fit); landing on it triggers collapse, with impact half a beat later |
| Fountain, classic Oslo (`fountain`) | ✅ | 64 × 48 | tiered stone, darker for the night; 8 frames of pulsing semi-transparent water (centre jet + an arch to each side); lit from the water upwards (`props-light.png`); stand on the basin rim (`top` 13) |
| Advertising column, night (`ad_column`) | ✅ | 26 × 48 (48-px-wide canvas so the lamps' glow fits) | posters lit by two small lamps above them (light in `props-light.png`); top 46 = double jump |
| Cast-iron park railing, night (`railing`) | ✅ | 62 × 16 | spear tips; not standable |
| Tiger statue on a wide granite plinth, night (`statue`) | ✅ | 72 × 45 | a walking gilded-bronze tiger traced from Joakim's photo (`tools/sprites/ref/tiger.png`), facing left; the carved stripes come through as five bronze tones; stand on the plinth (`top` 17). Replaces the horse |
| Stone planter with flowers, night (`planter`) | ✅ | 28 × 16 | brighter flowers; `top` 9 |
| Bike rack with two bikes, night (`bikes`) | ✅ | 57 × 21 | red and blue bikes in profile, silver rims and spokes; not standable |
| Tea-house bench under a red parasol, Tokyoslo (`bench_asian`) | ✅ | 35 × 43 | red felt seat (`top` 13) |
| Old wooden shop, Tokyoslo (`shop_wood`) | ✅ | 84 × 54 | tiled roof, lattice, indigo noren, paper lanterns; warm light |
| Konbini light | ✅ | | sign band and light dimmed (Joakim: too bright) |
| Tombstone «FLEXUS» (`tomb_flexus`) | 🎨 | 37 × 32 | grey granite, curved top, «FLEXUS» cut in the 3 × 5 font, small cross and plinth; stand on the crown (`top` 32, one jump); the Flexus coin floats above it (`tools/sprites/flexus.py`) |
| Hanging sign «NEXT TRAIN: / OSLO S» (`sign_next_train`) | 🎨 | 53 × 29 | Sandvika station: amber dot-matrix screen in a dark steel housing on two rods, with amber glow in `props-light.png`; fixed at the center of each station canopy section, not placeable (`tools/sprites/hanging_signs.py`) |
| Entur «Tavla» screen, Sandvika (`tavla`) | 🎨 | 60 × 44 | a big TV on two legs: «TAVLA» in Entur red + white clock «08:32», four rows with blue/pink line boxes and pretend letters in three columns (destination, track, time); narrow, no station heading; soft blue screen light in `props-light.png`; stand on top (`top` 44, one jump); no code needed, place it in the editor (`tools/sprites/tavla.py`) |
| Neon lighthouse (Dyna fyr) | 🎨 | 36 × 84 | Neon Oslo: `neon-lighthouse.png`, glow `-light.png` (pad 16), turning cyan beam `-beam.png` (8 × 240 × 40, `screen`), `neon-lighthouse.json` (`tools/sprites/neon_lighthouse.py`); traced from Joakim's photo: caisson with tyres, tapering tower with a pink band, gallery, cyan lantern, pointed roof; taller than the tram shelter (68); not standable; request 14 |
| Neon Trafikanten tower | 🎨 | 48 × 124 | Neon Oslo: `neon-trafikanten.png`, glow behind `-light.png` (pad 16), pink front light over the lit rungs and clock `-front.png` (pad 16, `screen`, drawn after the sprite), `neon-trafikanten.json` (`tools/sprites/neon_trafikanten.py`; contact sheet `neon_trafikanten_contact.py`); from Joakim's photos: base building, lattice shaft with black unlit rungs on top and pink lit rungs below, clock box with the clock top left, mast; twice the neon lamp post; no logos; not standable; request 15 |
| Trees: `oslo_bare`, `oslo_leafy`, `oslo_leafy2` (night), `sakura`, `sakura2` | ✅ | 88 × 88, 80 × 97, 79 × 86, 89 × 70, 74 × 63 | `assets/sprites/trees.png` + `.json` (`tools/sprites/trees.py`), 100 × 100 cells, trunk centred; scenery behind the characters, not standable |
| Burning trees, Tokyoslo: `sakura_burning`, `sakura2_burning` | ✅ | 89 × 90, 74 × 82 | same sheet (`trees.png` rows 5–6, `tools/sprites/burning_trees.py` via `trees.py`), 8 frames at 10 fps; the cherry trees with scorched, glowing foliage (no pink), burned-through holes, charred bark with ember cracks, flames rising out of the crown, sparks. `sakura2_burning` burns from the left only. Glow in `trees-light.png` (`light_pad` 28, falloff fully inside the cell). Not standable |

## Vehicles

The hi-res masters are cartoon side views in `assets/vehicles/hires/`: SVG files plus PNGs rendered at 2×. All share one scale, about 50 SVG units per metre (100 px per metre in the PNGs), and stand on the same ground line.

| Vehicle type | Generator |
|---|---|
| Trains | `tools/vehicles/trains.py` |
| Subways | `tools/vehicles/subways.py` |
| Buses | `tools/vehicles/road.py` |
| Trams | `tools/vehicles/trams.py` |

Shared helpers are in `common.py`. The generators refuse to build a vehicle whose windows or wheel arches overlap a door.

**Pixel vehicles (28 Nov):** vehicles are being redrawn as pixel sprites, drawn at 2× on a 2 px grid and reduced 2:1 (ART_BRIEF rule 4; helpers in `tools/vehicles/pixel2x.py`, previews from `pixel_preview.py`). Output: `assets/vehicles/pixel/<name>@2x.png`, `<name>.png` (1×, drawn unsmoothed at whole game px), `<name>.json`, `<name>-light.png`. Done: the new tram and its Neon Oslo recolour (`pixel_trams.py`), the red and green buses (`pixel_buses.py`, 29 Nov), the green local train (`pixel_trains.py`; recipe in `assets/vehicles/hires/local-train-green-pixel.md`), the new subway (`pixel_subways.py`, 29 Nov) and the old subway (`build_old`, 30 Nov). Until then the other vehicles use their hi-res masters, drawn smoothly (`tools/vehicles/game_hd.py` can still render a master at a given size). The old 1× pixel trains (the previous `pixel_trains.py`, now in `_to_delete/old-pixel-trains/`) are superseded.

Quick previews (a plain downscale) come from `tools/vehicles/pixelate.py`:

- **`--ppm 8`:** 8 pixels per metre, which keeps relative sizes. Output goes to `assets/vehicles/ppm8/`.
- **`--height 36`:** every vehicle 36 px tall. Output goes to `assets/vehicles/px36/`.

`preview-pixelated.png` shows them at 8 px per metre. Every vehicle is seen from the side only.

No company marks or logos on the vehicles. References are in `inspiration/vehicles/`.

✅ sprite in the game · 🎨 hi-res master made · ⬜ not started · ✖ dropped

| Vehicle | Status | Files | Planned use |
|---|---|---|---|
| Neon Countach | ✅ | `assets/sprites/neon-countach.png` (80 × 24), `neon-countach-light.png` (112 × 56), `neon-countach.json` | editor-placeable scenery; not in the default level; nose left |
| Neon Testarossa | ✅ | `assets/sprites/neon-testarossa.png` (80 × 23), `neon-testarossa-light.png` (112 × 55), `neon-testarossa.json` | editor-placeable scenery; not in the default level; nose left |
| Gullwing car (DeLorean-style) | ✅ scripted ending | `assets/sprites/delorean/delorean.png` (1×, cells 128 × 64, car 120 × 35), `delorean@4x.png`, `delorean.json`, `preview-pixel.png`; `tools/sprites/delorean_pixel.py`; vector: `assets/sprites/delorean/vector/` (`delorean.svg`, `-open.svg`, `-hover.svg`, `frames/door-0…6`, `door-only-*`, `wheels-0…4`, `body-open`), `preview-vector.png`; `tools/sprites/delorean.py` | 1.5 × girl scale (28.5 px/m, ≈ 120 × 33 game px), nose left; flies in and lands in the ending |
| Joakim, the driver (bitmoji look) | ✅ scripted ending | `assets/sprites/delorean/joakim.png` + `joakim.json` (cells 128 × 64 on the car's grid; anims `sit` 1, `exit` 6, `turn` 2, `wave` 6), `preview-joakim.png`; `tools/sprites/joakim.py` | gets out of the gullwing car and waves; drawn after the body layer, before the door |
| Local train, green | ✅ | hi-res master: `local-train-green.svg` (3 cars), `-cab.svg` (2 cars) · **in game:** pixel `assets/vehicles/pixel/local-train-green.png` (608 × 51, front left), `-light.png` (640 × 83, head + tail lamps), `.json`, master `@2x.png`, from `pixel_trains.py`; recipe `assets/vehicles/hires/local-train-green-pixel.md` | Sandvika stasjon background (pre-chorus 1: passes right to left) |
| Local train, tomato soup (type 69) | ✅ | hi-res: `local-train-tomato-soup.svg` (3 cars), `-cab.svg` (2 cars) · **in game:** `assets/sprites/train-tomato-hd.png` · parked pixel version: `train-tomato.png` | Sandvika stasjon background (intro, pre-chorus 1) |
| Airport express train | 🎨 | `airport-express.svg` (3 cars), `-cab.svg` (2 cars) | |
| Bus, red | ✅ | hi-res: `bus-red.svg` (door side, front right), `bus-red-left.svg` (other side, no doors, front left); both with a blank black sign box, position in `bus-red*.json` · **in game (pixel, no sign):** `assets/vehicles/pixel/bus-red.png` (158 × 48, front right, BUS_PPM 13.2), `bus-red-left.png` (127 × 38, front left, 0.8 × BUS_PPM), `bus-red-left-light.png` (207 × 118, padding 40: long head-lamp cone ahead, tilted down to the road and clipped there, + red tail glow), `.json`, masters `@2x.png` (`tools/vehicles/pixel_buses.py`) | intro bus terminal: `bus-red` waits, `bus-red-left` drives through right to left (`drawBuses`) |
| Bus, red, articulated | 🎨 | `bus-red-articulated.svg` | burning buses in pre-chorus 2? |
| Bus, green (3 axles, lime) | ✅ | hi-res: `bus-green.svg` · **in game (pixel, no sign):** `assets/vehicles/pixel/bus-green.png` (198 × 48, front right, BUS_PPM 13.2), `.json`, master `@2x.png` (`tools/vehicles/pixel_buses.py`) | intro bus terminal: two wait at the stops (`drawBuses`) |
| Bus, old | ✖ | | dropped |
| Tram, new (light blue) | ✅ | hi-res: `tram-new.svg` (5 sections), `tram-new-short.svg` (3) · **in game (pixel):** `assets/vehicles/pixel/tram-new.png` (305 × 42, front left, roof 38 px), `tram-new-light.png` (337 × 74, padding 16), `tram-new.json`, master `tram-new@2x.png` (`tools/vehicles/pixel_trams.py`) | tram obstacle (`drawTram`) and editor icon. Sign «13» only; white head lamp + red tail lamp with light |
| Tram, new, Neon Oslo | ✅ | `assets/vehicles/pixel/tram-neon.png`, `tram-neon-light.png`, `tram-neon.json`, `tram-neon@2x.png` (same script; hi-res `tram-neon.png` from `neon_tram.py` no longer used in the game) | tram obstacle in Neon Oslo; cyan body, pink rails and sign, cyan head lamp, pink tail lamp |
| Subway, new (light grey) | ✅ pixel, in the game | `subway-new.svg` (3 cars), `subway-new-2.svg` (2 cars); pixel: `pixel/subway-new.png` (548 × 45, front right), `@2x`, `-glow.png` (window glow, pad 16, `screen`), `.json` (`tools/vehicles/pixel_subways.py`) | level 4 (`drawSubway`, `src/render/scenes.ts`) |
| Subway, old (red and blue) | ✅ pixel, in the game | `subway-old.svg` (3 cars), `subway-old-2.svg` (2 cars) (vector still has the old car layout) · pixel: `pixel/subway-old.png` (527 × 43, 3 identical cars W D WW D WW D W, front right), `@2x.png`, window layers `-windows-yellow.png` / `-windows-green.png` (same size and origin as the sprite) with `-glow.png` / `-glow-green.png` (pad 16, `screen`), `.json` (`tools/vehicles/pixel_subways.py`, `build_old`) | Valkyrien (`src/render/valkyrien.ts`), green ghost windows |
| Subway, vintage (teak) | ✅ pixel, in the game (request 9) | hi-res: `subway-vintage.svg` + `.png` (2 double-ended cars coupled, 15.8 m each, lamp housings at both ends of each car), from `tools/vehicles/subways.py` (`metro_vintage`); ref `inspiration/vehicles/subway vintage/hkb.JPG` · pixel: `assets/vehicles/pixel/subway-vintage.png` (325 × 45, front left, roof 44 px), `@2x.png`, `-glow.png` (warm window glow, pad 16, `screen`), window layers `-windows-yellow.png` / `-windows-green.png` (same size and origin as the sprite; draw one over it) with `-glow.png` / `-glow-green.png` (the ghost sprite's green glow, pad 16, `screen`), `-light.png` (lamp light, pad 16: warm head lamps with a short beam at the left end, red at the right end; coupled ends unlit), `.json` (`tools/vehicles/pixel_subways.py`, `build_vintage`) | Valkyrien: arrives around 1:33, stops along the platform and scrolls with the station |
| Tram, Tokyoslo (two identical green-and-cream cars, chained) | ✅ | hi-res: `tram-tokyo.svg/.png` (`tools/vehicles/trams.py`, `tokyo_tram()`) · **in game (pixel):** `assets/vehicles/pixel/tram-tokyo.png` (304 × 42, front left, roof 38 px), `tram-tokyo-glow.png` (window glow, 336 × 74, padding 16), `tram-tokyo-light.png` (lamps, 336 × 74, padding 16), `tram-tokyo.json`, master `tram-tokyo@2x.png` (`tools/vehicles/pixel_trams.py`, `build_tokyo`) | the tram obstacle for trams due after 1:42 (`drawTram`; glow right after the tram, lamp light in `drawTramLight`); same length and roof height as `tram-new`, so the physics are unchanged. Body toned for night, every pane lit and glowing, no destination signs, white head lamp + red tail lamp with light |
| Tram, SL79 | ⬜ | | |
| Tram, old | ⬜ | | |
| Tram, Italian | ⬜ | | |
| Tram in the game (enemy obstacle) | ✅ | `drawTram` / `drawTramLight` in `src/render/sprites.ts` | pixel tram (classic and Neon Oslo); Tokyoslo trams after 1:42 still use the hi-res `tram-tokyo.png` |
| Kaos-trikken (boss) | ⬜ | `drawBoss` | could build on one of the tram masters |

## Landmarks (hi-res masters, for the title logo, silhouettes and backgrounds)

Flat elevations from `tools/landmarks/landmarks.py` → `assets/landmarks/hires/<name>.svg` + `.png` (10 SVG px/m, PNG 20 px/m, one shared scale; layers `base`/`shade`/`trim`/`win`/`detail`). Approved versions are frozen as `<name>.v1.svg/.png`; the generator only rewrites the unversioned files. Contact sheet: `python3 tools/landmarks/contact.py <out.png>`. Landmarks that record windows with `b.light()` also get `<name>.windows.json` + `<name>.windows.png` (front-facing windows only).

| Landmark | Status | Size (m) | File | Notes |
|---|---|---|---|---|
| MUNCH | ✅ v1 | 67 × 60 | `munch.v1.*` | upper third leans left, both sides at the same angle; low wing to the left |
| Radisson Blu Plaza | ✅ v1 | 13 × 117 | `plaza.v1.*` | only the knife-edge sliver, slanted top to a sharp point |
| Tryvannstårnet | ✅ v1 | 16 × 118 | `tryvann.v1.*` | |
| Rådhuset | ✅ v2 | 96 × 73 | `radhuset.v2.*` (v1 superseded) | towers the same size (18 × 66 m), 12 m in from each end, each with its own face (west: slit + spire, east: clock); stone ground floor as wide as the brick block |
| Slottet | ✅ v1 | 110 × 31 | `slottet.v1.*` | no flag |
| Stortinget | ✅ v1 | 74 × 21 | `stortinget.v1.*` | no flag |
| Nationaltheatret | ✅ v1 | 55 × 32 | `nationaltheatret.v1.*` | no flag, blank name plaques |
| Universitetet | ✅ v1 | 81 × 24 | `universitetet.v1.*` | |
| Monolitten | ✅ v1 | 1.5 × life (51 × 33) | `monolitten.v1.*` | |
| Holmenkollbakken | 🎨 redo | | `holmenkollen.*` | to redo later (Joakim may trace the shape); current: constant-thickness S-curve, flat ends, no supports |
| Operahuset | 🎨 review | 207 × 36 | `opera.*` | traced from `inspiration/landmarks/opera 2/operasilhouette.png` (south facade drawing), textures from the photos there; foyer roof rises to the left, slanted glass gable, fly tower + step, office wing with louvres |
| Domkirken | ✅ v1 | 44 × 57 | `domkirken.v1.*` | west front: brick tower, clock, portal, copper spire; nave wings + stair turret |
| Grand Hotel | ✅ v1 | 96 × 47 | `grand.v1.*` | white facade, mansard with green dormers, corner turret, clock tower + copper cupola; grey annex right. No flags |
| Postgirobygget | ✅ v1 | 69 × 111 | `postgiro.v1.*` | two bronze/glass slabs, 32.4 m wide each (103 m / 111 m) + glazed core just below the left one; window bands stop at the same height on both, glass above; no signs |
| Barcode skyline | 🎨 review | 318 × 78 | `barcode.*` | traced from `inspiration/landmarks/barcode/barcode3.JPG` at 0.23 m/photo px: glass office, white block + cantilevered box, dark balcony tower, Deloitte (blue triangle windows, folded side volume), dark tower with blue strips, slim grey tower, blue glass tower, beige stepped tower, terraced tower on white «pixel» block (top three terrace storeys left out). Real gaps kept, background buildings removed, windows thinned. Window map for lit windows: `barcode.windows.json` (1014 windows, front facades only; on the rightmost building each terrace window row is as wide as the white block, ends at the stepped right edge (top row shifted left by one step) and is mapped in full; the grey side ends with the rows on the right and steps like the dark stepped motif on the left; the motif is a symmetric staircase (6 px steps on both sides), no slits on it, polygons in m and master px, tagged b1–b9 left→right) + `barcode.windows.png` (white mask aligned with `barcode.png`) |
| Oslostil title logo | ✅ in game | 212 × 70 game px | `assets/ui/title-logo-pixel.png` + `title-logo-pixel-light.png` (244 × 102, 16 px padding) | `python3 tools/logo/title_logo.py`. Pixel art 1:1, striped sun, Munch tower (tallest) in a black skyline with yellow lit windows (none on Munch), two neon lamps whose light falls diagonally across the word, chrome Russo One-style letters rebuilt on the grid (squashed, sharp blue→pink split), black behind/between the letters; light only downward from the lenses. Drawn unsmoothed at (54, 12) in `drawStartupBackdrop` (`src/render/screens.ts`), light in front at (38, −4). The old hi-res `title-logo.png` is no longer used. |

## Backgrounds

Existing in-game backgrounds are drawn in `drawScene` (`src/render/scenes.ts`); assets marked 🎨 are not yet wired in.

| Asset | Status | Scene | Notes |
|---|---|---|---|
| Sky gradients | — | all | |
| Falling snow | ⬜ | station, glitch | |
| Houses with lit windows | ⬜ | station, glitch | parallax layer |
| Platform roof + «NEXT TRAIN» signs | ⬜ | station, glitch | canopy sections with regular gaps, pillars and lamps; one centered sign per station section (`drawPlatformRoof`) |
| The three blue ticket machines | ✅ | verse 1 | «tre blå maskiner»: the `plain` frame of `automat.png` (same style as Victoria, no face or arms). The left one is Victoria; she wakes up and follows the girls when they reach her. |
| Glitch stripes + «A-A-A-AUTOMAT» | ⬜ | glitch | |
| Sun, barcode skyline, Holmenkollen jump, neon grid floor | ⬜ | neon, boss | Sun done and wired (fixed on screen, `drawSun()` in `src/render/scenes.ts`): `assets/backgrounds/sun.png` (60 × 60, pink, five transparent stripes, the lowest running to the bottom), `sun-light.png` (92 × 92, 16 px padding, smooth glow, drawn behind the disc), red boss variant `sun-boss.png` + `sun-boss-light.png`, `sun.json` (centre 160, 62); `python3 tools/landmarks/sun_pixel.py`. Generated middle skyline temporarily disabled. A transparent-to-grey multiply gradient darkens the skyline from 52 pixels above ground to its baseline 15 pixels above ground; a second pass runs from 52 to 5 pixels above ground over HQ buildings and dealership, behind foreground objects and players, in game and editor. Placeable Neon Oslo backgrounds (Barcode, HQ buildings and dealership, including its beams) are hidden during glitch and British Oslo in both game and editor; other scenery is unchanged. |
| SHORTSH/FT car dealership | ✅ | Neon Oslo, HQ background layer | `assets/backgrounds/neon-dealership.png` (132 × 45), `neon-dealership-light.png` (164 × 77, 16 px padding), `neon-dealership-beams.png` (132 × 45), `neon-dealership.json`; `python3 tools/sprites/neon_dealership_preview.py`. Editor-placeable under Backgrounds; harmless and non-standable, with an unchanged 43 × 11 rooftop sign. Shares the HQ buildings' 35% parallax and rendering layer. Glow is behind the building; aligned beams draw over the players. Not in the default level. |
| Knowit highrise | ✅ | Neon Oslo, HQ background layer shared with dealership | `assets/backgrounds/neon-highrise-1.png` (117 × 76), `neon-highrise-1-light.png` (149 × 108, 16 px padding), `neon-highrise-1.json`; `python3 tools/sprites/neon_highrise_preview.py`. Editor-placeable under Backgrounds; harmless and non-standable, with parallax at 35% of foreground speed. Glow is behind the building. Not in the default level. |
| Entur highrise | ✅ | Neon Oslo, HQ background layer shared with dealership | `assets/backgrounds/neon-highrise-2.png` (108 × 85), `neon-highrise-2-light.png` (140 × 117, 16 px padding), `neon-highrise-2.json`; `python3 tools/sprites/neon_entur_preview.py`. Editor-placeable under Backgrounds; harmless and non-standable, with parallax at 35% of foreground speed. Glow is behind the building. Not in the default level. |
| Bekk building | ✅ | Neon Oslo, HQ background layer shared with dealership | `assets/backgrounds/neon-highrise-3.png` (153 × 45), `neon-highrise-3-light.png` (185 × 77, 16 px padding), `neon-highrise-3.json`; `python3 tools/sprites/neon_bekk_preview.py`. Editor-placeable under Backgrounds; harmless and non-standable, with parallax at 35% of foreground speed. Glow and the left-side light are behind the building. Not in the default level. |
| Barcode skyline (pixel) | 🎨 review; editor-placeable | furthest background silhouette | `assets/backgrounds/barcode-skyline.png` (406 × 100, black on transparent), `barcode-skyline-windows.png` (same size, lit windows), `barcode-skyline-windows-light.png` (window glow, 438 × 132, 16 px padding: nearest-window colour in stepped rings, follows each window's shape), `barcode-skyline.json`; `python3 tools/landmarks/barcode_pixel.py`. Silhouette rendered from the vector master `barcode.svg` (tallest tower = 100 px, 1.28 px/m, coverage-thresholded, nubs removed); windows redrawn by hand on the pixel grid per building in cyan / pink / purple with a dim unlit tone (no yellow), front facades only. Editor-placeable as `barcode_skyline` under Backgrounds; bottom-centred, native size, harmless and non-standable. Windows draw over the aligned silhouette. Parallax is 15% of foreground speed, behind all authored scenery and in front of the sun. Not in the default level. |
| Rådhuset skyline (pixel) | 🎨 review; editor-placeable | furthest background silhouette | `assets/backgrounds/radhuset-skyline.png` (92 × 70), `radhuset-skyline-windows.png`, `radhuset-skyline-windows-light.png` (124 × 102), `radhuset-skyline.json`; `python3 tools/landmarks/radhuset_pixel.py`. Clock tower on the right; cyan clock on the window layer. Placeable as `townhall_skyline` under Backgrounds, bottom-centred, harmless and non-standable, at 15% foreground speed. Draws silhouette, supplied 16 px padded glow, then sharp windows. Hidden in glitch and British Oslo; not in the default level. |
| Plaza skyline (pixel) | 🎨 review; editor-placeable | furthest background silhouette | `assets/backgrounds/plaza-skyline.png` (11 × 100), `plaza-skyline-windows.png`, `plaza-skyline-windows-light.png` (43 × 132), `plaza-skyline.json`; `python3 tools/landmarks/plaza_pixel.py`. Blue/cyan window floors beneath the sharp top. Placeable as `plaza_skyline` under Backgrounds, bottom-centred, harmless and non-standable, at 15% foreground speed. Draws silhouette, supplied 16 px padded glow, then sharp windows. Hidden in glitch and British Oslo; not in the default level. |
| Postgirobygget skyline (pixel) | 🎨 review; editor-placeable | furthest background silhouette | `assets/backgrounds/postgiro-skyline.png` (55 × 104: building 90 px + roof eyes), `postgiro-skyline-windows.png`, `postgiro-skyline-windows-light.png` (87 × 136), `postgiro-skyline-pupil.png` (4 × 4), `postgiro-skyline.json`; `python3 tools/landmarks/postgiro_pixel.py`. Purple/pink ribbon windows and cyan core. Two «eyes» on round boards standing on posts on the right slab's roof: each a round disc of two semicircles (radius 4.7 px, edge pixels anti-aliased by mixing the colour with the black board by coverage) (left dark cyan over pink, right bright cyan over dark cyan) on the window layer, so they glow. The black pupil is one separate sprite; json `eyes` gives the eye centres (px, on pixel corners) and `travel` (2 px) so the game can draw one pupil per eye, over the windows, looking at the player (movement not wired yet). Placeable as `postgiro_skyline` under Backgrounds, bottom-centred, harmless and non-standable, at 15% foreground speed. Draws silhouette, supplied 16 px padded glow, then sharp windows. Hidden in glitch and British Oslo; not in the default level. |
| Filler skylines (pixel) | ✅ editor-placeable | furthest background, behind landmark skylines | `assets/backgrounds/filler-skyline-1.png` (170 × 40), `filler-skyline-2.png` (230 × 50), `filler-skyline-3.png` (290 × 60), each with a `.json`; `python3 tools/landmarks/filler_pixel.py` (seeded). Generic Oslo rooftops, silhouette only (no windows, no glow): flat blocks with rooftop boxes, gable and mansard roofs with chimneys, stepped offices, slanted-top slabs, a few 1 px masts. One unbroken silhouette per strip, rooflines lower towards both ends; lower than the landmarks so those stand out above. Pure black on transparent. Editor-placeable under Backgrounds at 10% foreground speed, behind the 15% landmark skyline layer; not in the default level. |
| Postgiro pupils | ✅ | furthest background silhouette | `assets/backgrounds/postgiro-skyline-pupil.png` (4 × 4). Drawn unsmoothed after windows at `eyes.centres` from `postgiro-skyline.json`, tracking the player's screen position with rounded offsets up to `eyes.travel` (2 px). Uses the skyline's parallax-adjusted position in gameplay and editor. |
| Cyan tram | ✅ | Neon Oslo | `assets/vehicles/hires/tram-neon.png`, recolored from `tram-new.png` by `python3 tools/vehicles/neon_tram.py`; same geometry and physics as the normal tram. |
| Map lines + place-name signs | ⬜ | map | Tjuvholmen, Kampen … |
| Burning trams, embers | ✅ editor-placeable | chaos | Two `burning_tram` scenery items in the default level, initially centred at `barT(59.5)` and `barT(66.5)`. Select **Burning tram** under Vehicles to place or move them; they scroll with the background at 0.7 parallax and do not collide with the player. `src/render/burning-tram.ts` draws the body, animated flames, screen-blended glow and smoke. `assets/vehicles/pixel/tram-tokyo-burning.png` (304 × 42, roof 38), `-flames.png` (8 frames × 304 × 68, 12 fps, sprite origin 26 px down in a cell), `-glow.png` (8 frames × 336 × 100, padding 16), `.json` (`flames`, `glow`, `smoke` anchors), master `@2x.png`; `tools/vehicles/pixel_trams.py` `build_tokyo_burning`. The old tilted vector trams (`hires/tram-burning.*`, `burning_tram.py`) are no longer used |
| Fire and smoke sprites | ✅ in game | chaos | `assets/sprites/fire.png` + `.json` from `tools/sprites/fire.py`: pixel-art flames big 20×30 and small 12×18 (8 frames, 12 fps), smoke puff 16×16 (8 frames) |
| Tokyoslo flames (overlays for burning props) | ✅ editor-placeable | chaos, Tokyoslo | `assets/sprites/flames.png` + `flames-light.png` + `flames.json` from `tools/sprites/flames.py` (contact sheet: `tools/sprites/flames_contact.py` → `previews/flames-contact.png`): 8-frame loops in fire.py's palette, girl scale. Select variants in the editor's **Flames** category; they animate with their soft `screen`-blend glow and render above props. They damage by default when touched while grounded or landed on from above; jumping through them is safe. Place the base on a prop's top, counter, sill or the ground. `lick` 8×15, `flicker` 20×14, `column` 14×44, `bank` 46×28, `bank_small` 28×20, `wind_r` 23×26, `wind_l` 21×25, `blaze` 32×45, `embers` 22×38, `plume` (smoke) 25×40. |
| Kaos smashable landmarks (Rampage homage): Postgirobygget, Rådhuset, MUNCH | ✅ | Kollektivkaos, final wave (middle layer) | `assets/backgrounds/kaos-postgiro.png` (4 × 66 × 122), `kaos-radhuset.png` (4 × 125 × 98, windows traced from `radhuset.v2`), `kaos-munch.png` (4 × 76 × 116): stages intact/cracked/broken/holes, damaged per 8 × 8 cell; `kaos-buildings.json` (cells, hp, climb edges, roofs, collapse); `kaos-postgiro-rubble.png` (78 × 18). `tools/kaos/buildings.py`. Only Postgiro falls; request 7 |
| Kaos effects: collapse dust cloud, punch impact, debris (bronze, brick, aluminium, glass), damage meter | ✅ effects; 🎨 meter | Kollektivkaos, final wave | `assets/sprites/kaos-dust.png` (10 × 144 × 64 @ 6 fps; frames 0–6 opaque down to the ground, then fade), `kaos-fx.png` (16 × 16 × 4 frames, 5 rows), `kaos-hpbar.png` (42 × 7; optional, not used), `kaos-fx.json`. `tools/kaos/fx.py`; contact sheet `tools/kaos/contact.py` |
| Burning buses | ⬜ | chaos | |
| Ground strip and beat line | — | all | |
| Eplehuset | ⬜ | (new) | idea: tram crashes into it |
| Entur logo billboard | ⬜ | (new) | idea: pixelated logo on a building or station |
| Tokyoslo street: Rådhuset, Stortinget, Slottet, Universitetet, Nationaltheatret with pagoda roofs, lanterns, neon signs, TOKYOSLO billboard | 🟡 kept (v1) | Tokyoslo (stage 4 from 1:42.0, stages 5–7) | `assets/backgrounds/tokyoslo-buildings.png` (902 × 150, transparent, bottom row on `GROUND`) from `tools/backgrounds/tokyoslo.py`; first draft, kept for comparison: set `TOKYO_VERSION = 1` in `scenes.ts` |
| Level 4 street, classic British-style Oslo | ✅ in game | map, bar 42 → 1:42.0 | `assets/backgrounds/oslo-classic-buildings.png` (1203 × 150) from `tools/backgrounds/karljohan.py`: Rådhuset, Stortinget, Slottet, Universitetet, Nationaltheatret and tall townhouses; dark, detail high up, quiet bottom 40 px |
| Tokyoslo street v2 | ✅ in game | map after 1:42.0, chaos, boss | `assets/backgrounds/tokyoslo-v2-buildings.png`, same script and the same layout as the classic street, so the buildings swap style in place at 1:42.0 |
| Tokyoslo far skyline | 🟡 draft | Tokyoslo | `assets/backgrounds/tokyoslo-far.png` (640 × 150, tiles horizontally, parallax 0.15), same script; to be made full level width |
