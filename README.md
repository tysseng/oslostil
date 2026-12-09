# oslostil
A game based music video for a 80s freestyle hit

**OSLO-STIL** is a side-scrolling rhythm game in the browser, built around the song «Oslostil» (122 BPM, E minor). Victoria, her friend and the ticket machine «Automat Victoria» run from Sandvika stasjon through a glitching, neon Oslo. Halfway through they turn into ninjas, and the game ends with a boss fight against Kaos-trikken. Everything is synced to the song clock.

TypeScript + [Vite](https://vite.dev), managed with [pnpm](https://pnpm.io) (`corepack enable` picks the pinned version). No game framework: Canvas 2D at 320×180 and the Web Audio API.

## Art and code

Art and game code are worked on separately:

- **`ART_BRIEF.md`:** style rules, tools, scale and file contract for everything in `assets/` and `tools/`.
- **`ASSETS.md`:** what has been converted, plus the **Requests** table where the code side asks for new assets.
- **`CODE_BRIEF.md`:** architecture, timing system, story beats, rules and open tasks for the game code.

The code side only touches `src/` and the config files.

## Develop

```sh
pnpm install
pnpm dev           # http://localhost:5173 – reloads instantly when you save
```

After a code change the page reloads and comes back **paused at the same point in the song**. Press P to continue (the browser needs a key press before it plays sound).

```sh
pnpm typecheck     # tsc --noEmit
```

## Build

```sh
pnpm build
```

This typechecks and writes two self-contained single files, with the JS, CSS and song inlined. They work offline and straight from disk:

| File | Dev mode at start |
|---|---|
| `dist/dev/index.html` | on |
| `dist/release/index.html` | off |

Next to each `index.html` the build copies `public/`: the web app manifest and home-screen icons (regenerate the icons with `python3 tools/logo/app_icons.py`). The game runs without them; they only matter when it is added to a home screen.

You can also build just one with `pnpm build:dev` or `pnpm build:release`. `pnpm preview` serves the release build.

## Play online (GitHub Pages)

The game is published at **https://tysseng.github.io/oslostil/** (the dev build, with the dev panel on, is at `/dev/`). The static QR-code landing page in `qrlanding/` is copied as-is to `/qrlanding/`.

- `.github/workflows/pages.yml` builds both single-file builds and deploys them on every push to `main` (or by hand: Actions → «Deploy to GitHub Pages» → Run workflow).
- One-time setup: in the repo on GitHub, **Settings → Pages → Build and deployment → Source: GitHub Actions**. Pages needs a public repo on a free plan.
- Everything (code, sprites, the song) is inlined in one `index.html`, so no base path or asset setup is needed. The manifest and icons from `public/` sit next to it and are linked with relative paths. Only the Press Start 2P font is loaded from Google Fonts.

## Analytics

Anonymous usage events (intro views, game starts and ends, one score event per player in both single player and duel, setting changes) go to PostHog when `VITE_POSTHOG_KEY` is set (for GitHub Pages: the repository variable `POSTHOG_KEY`). No cookies, no person profiles. See [`ANALYTICS.md`](ANALYTICS.md) for setup and every event with its payload.

## Highscore server

The top-ten table is either **global** (on the score server in [`server/`](server/README.md), Cloud Run + Firestore) or **local** (this browser only). **Toppliste: global / Toppliste: lokal** on the startup screen switches between them; the choice is saved in the browser and applies from the next game. Global is the default. In local mode the game never calls the server.

After 20 seconds on the intro without a key press or click, the selected table shows for 10 seconds (the global one is fetched fresh each time), then the intro comes back; any key on the table returns to the intro at once (`INTRO_SECONDS` / `SCORES_SECONDS` in `src/config.ts`).

The global table needs the server's URL at build time:

```sh
VITE_SCORE_API_URL=https://<score-server> pnpm build
```

Without it, only the local table exists and the toggle is hidden. The Pages workflow reads it from the repository variable `SCORE_API_URL`. Dev builds (dev server and `dist/dev`) start with extra ammo and can seek, so they keep to the local table unless built with `VITE_SCORE_API_ALLOW_DEV=true` (useful against a local `pnpm dev` score server). How the server keeps scores honest is described in [`server/README.md`](server/README.md).

## Dev mode

The panel and its shortcuts are available only in `pnpm dev` and the dev build, not in the release build. It starts visible; press **1** to toggle it. It shows:

- a seek slider that jumps the song and the game to any point, with the time and bar number;
- jump buttons for the story beats (Verse 1, Ninja, Farge, Boss …);
- time marks: press **2** while playing, paused or editing to note the current song time (with the panel enabled), which is handy for timing lyrics and events by ear;
- a small DEV tag in the HUD.

Dev games start with 100 tickets and 100 firecrackers, including after a position jump. Release games start with none.

## Controls

| Key | Action |
|---|---|
| E | leave the audio-test page (in dev builds, E on the startup screen also opens it) |
| Enter | start / play again |
| Space / ↑ | jump (double jump) |
| ↓ | slide (or fast fall in the air) |
| X | hit |
| C | throw a ticket, or a shuriken in ninja mode. Every throw uses a ticket: collect them at Sandvika stasjon. |
| V / L | fire a collected firecracker (shown in the top row). It tumbles, explodes on impact and deals three times normal shot damage to Kaos-trikken and the Kollektivkaos monsters. Place pickups from the editor's Power-ups palette; their Ammo stat sets the firecrackers collected. |
| ← → | move |
| P / Esc | pause; P or Enter resumes, Esc returns to the intro |
| M | soundtrack on/off (starts off in dev mode, on in release; sound effects always play) |
| 1 | toggle dev panel (dev builds only) |
| 2 | mark the current time with the dev panel enabled (dev builds only) |
| 3 / 4 | nudge the audio/visual sync -/+50 ms, saved in the browser (dev builds only) |
| 5 | toggle clean pause without dimming or pause text; keeps subtitles visible (dev builds only) |

Add `?volume=0`–`100` to the URL to set the overall volume (soundtrack, sound effects and the audio test) as a percentage of the normal level, e.g. `?volume=40`. Without it, or with an invalid value, the volume is 100. Values outside 0–100 are clamped. When the URL sets it, the intro screen shows the level (e.g. “VOLUM 40%”) on the right, also in touch mode.

In two-player mode (`?twoplayer`) both screens are always shown, one above the other. Add `&maximize` (`?twoplayer&maximize`, or `?twoplayer=maximize`) to keep one full-size screen on the intro and in one-player runs: the split screen only appears when **DUELL** is started. Both screens then show an empty pink frame with a 3-2-1 countdown before the duel begins (Esc cancels it), and the page goes back to one screen when the duel returns to the intro.

After a duel both players enter their initials at the same time, each on their own screen, whoever won: player 1 with the arrow keys and Enter, player 2 with W/S (letter), A/D (slot) and F (next / save). Each player is placed against the table and the other player's higher score, gets an own session on the score server, and the game returns to the intro once both tables have been shown for seven seconds (Enter or F skips this once both have saved). In a one-player run both key sets enter player 1's initials.

### Touch mode (phones and tablets)

Mobile mode starts automatically on touch-first devices; the **Modus** button cycles through **tastatur** (keyboard), **mobil** and **touch**, and the choice is saved in the browser (`?input=keyboard|mobile|touch` forces one). In mobile and touch mode the picture fills the part of the screen the browser leaves visible, and the first tap enters fullscreen (and locks landscape where supported).

Browsers on iPhone cannot go fullscreen, so their tabs and address bar stay on screen. There, the first page opens a dialog with two choices: **Legg til på Hjem-skjerm for fullskjerm** (add to home screen) shows the steps, and **Spill i nettleseren** (play in the browser) closes it for the rest of the browser session. Started from the home-screen icon, the game opens without browser bars and the dialog does not appear (`src/ui/home-screen-hint.ts`). On Android, "Add to home screen" / "Install app" opens it in fullscreen landscape.

The two on-screen layouts:

- **mobil**: the left thumb has a row of three buttons: **SLÅ** (X), **KAST** (C) and **FYR** (V). The right thumb has a floating joystick: put the thumb anywhere in the lower right and the stick centres there, then left/right runs, up jumps and down slides. Pulling back a little from the furthest point lets go of that direction and re-centres it, so a short flick reverses or double-jumps without returning to the middle.
- **touch**: the left thumb has the three buttons in a triangle, **FYR** on top, **SLÅ** bottom left and **KAST** bottom right. The right thumb has four arrow keys laid out like a keyboard, ▲ on top and ◀ ▼ ▶ below; the thumb can slide from key to key without lifting.

In both layouts double-tap and pinch zoom are blocked. To start, tap anywhere on the picture or the **START** button at the top; the on-screen controls are hidden until the game runs. The top button pauses during play (**II**) and otherwise acts as Enter (**FORTSETT**, **OK**, or **TILBAKE** on the audio-test page); tapping the picture also continues. On the initials screen the joystick or arrow keys cycle letters and slots. The controls send the same key events as the keyboard, so the game logic has no touch-specific code (`src/ui/touch-controls.ts`).

### Game controller (Nintendo Switch over USB)

Plug a Nintendo Switch Pro Controller (or a wired Switch-style pad such as HORI or PowerA) into a USB port and use Chrome, Edge or Safari. **Firefox on macOS does not work with the Pro Controller over USB:** it skips the Nintendo handshake, so the controller's timer shows up as buttons that switch on and off by themselves. The game ignores a newly connected pad for one second and switches off any pad whose buttons change by themselves (several at once in repeated frames, or one faster than anyone can press), with a note telling you to change browser. A “Kontroller tilkoblet” note shows in the lower left, and while a controller is connected the intro screen and the help line under the picture show the controller buttons instead of the keys (in two-player mode the controller line replaces player 1's keys, and player 2 stays on the keyboard until a second controller is plugged in). In two-player mode (`?twoplayer`) the controller with the lowest browser index is player 1 and the next one is player 2. While playing, the second controller sends player 2's keys (WASD + F/G/H), and on the initials screen it sends player 2's entry keys (WASD, with A, B and + as F). In the other menus both controllers act the same. If player 1's controller is unplugged, the other one becomes player 1. With more than two controllers, the extra ones also steer player 2. Outside two-player mode every connected controller steers the same player. Browsers do not count controller buttons as a user gesture, so click the picture or press a key once before starting, otherwise there is no sound; until then the intro keeps asking for Enter, afterwards it asks for A. Pressing a button whose key is already held (B while holding down, ZL while holding Y) triggers it again.

| Button | Playing (default) | Menus, pause, highscore |
|---|---|---|
| D-pad / left stick | run, ↑ jump, ↓ slide (fast fall in the air) | ← → ↑ ↓ (initials: cycle letters and slots) |
| A | jump (Space) | Enter |
| B | slide (↓; also works while the stick holds down) | Enter |
| Y / ZL | hit (X) | – |
| ZR | throw (C) | – |
| R | fire firecracker (V) | – |
| X / L | – | – |
| + | pause (P) | Enter (P in pause) |
| − | music on/off (M) | music on/off |

The **Kontroller** button on the intro screen opens the controller mapping page. It lists the connected controllers (and which player each one is) and has a drop-down per button to pick what it does while playing: jump, slide, hit, throw, fire, pause, music or nothing. The mapping applies to every controller, is saved in the browser (`oslostil-gamepad-mapping` in localStorage), and **Tilbakestill til standard** restores the table above. Pressing a button on the controller highlights its row. The D-pad and stick, and the menu buttons, cannot be remapped. The help text on the intro screen and under the picture follows the mapping (`src/gamepad-layouts.ts`, `src/ui/gamepad-mapping.ts`).

On the audio-test page A, B and + act as E. The stick needs a firmer push up than sideways, so running does not jump by accident. Like the touch controls, the controller sends the same key events as the keyboard (`src/ui/gamepad-controls.ts`). Pads the browser does not map to the standard layout are read in the Switch HID order (Y, B, A, X …) with the D-pad as a hat switch.

To debug a controller, open **http://localhost:5173/gamepad-test.html** on the dev server. It shows the raw buttons and axes, how often each one changes (inputs changing by themselves are outlined), and the key events the game would get in the selected mode. **Kopier rapport** copies it all as JSON.

Use **Fullskjerm** to enter fullscreen and **Avslutt fullskjerm** or Esc to leave it. Esc exits fullscreen before it acts as a game control. The button is disabled if the browser does not support fullscreen. In fullscreen (keyboard mode, outside the level editor) the page shows only the game, **Intro** (while a run is going) and **Avslutt fullskjerm** in a row right under it; the help text, dev panel, controller note and other buttons are hidden, and the screen (both screens in two-player mode) scales to fill the rest.

The **Testlyd** button next to **Fullskjerm** on the startup screen opens the audio-test page: a framed **E** with **test audio** beneath it, which loops the supplied four-bar “No Limit” melody at 120 BPM using pitched orchestra hits, starting on the first note without the opening rest. The screen flashes on every note. It uses the same unity gain as the unmuted soundtrack, without the gameplay sound-effect attenuation. **stop** ends the test; pressing E also stops it and returns to the startup screen. In dev mode, **E** on the startup screen also opens the page.

The game opens directly on the startup screen. The startup prompt reads “Trykk enter for å aktivere tekst-til-tale.” (“Trykk for å aktivere tekst-til-tale.” in touch mode). The win summary shows your leaderboard place, or “NEW HIGHSCORE!” for first. After seven seconds (or Enter), qualifying top-ten runs automatically enter three initials, saved with Enter. Initials entry shows placement without repeating the announcement; tied scores follow existing runs. Non-qualifying runs go directly to the list. All ten places are shown, with `---` / `------` for unplayed slots, and no placement announcement above the list. The game returns to startup automatically seven seconds after submission or viewing a non-qualifying result, without a return message or button. Initials entry times out after 60 seconds (a `TID` countdown is shown) and then saves the initials as they stand; storage and server failures are shown on screen.

Initials start as **A__**, with the first letter selected and flashing between its letter and `_`; a slot becomes **A** when it is selected. Enter initials by typing, or use **↑ / ↓** to cycle A–Z and **← / →** to move between the three slots. **Enter** (or the controller's A button) moves to the next slot; Enter on the third slot saves. Entry uses an arcade control, not a browser login/form input. Both screens retain the startup frame position and use canvas-scaled typography.

Landing on a pigeon or drone bounces you upward without damage; it falls and splashes on the ground. Landing on a suitcase squashes it and bounces you safely. Each stomp awards 100 base points, with the usual combo bonus. Sliding into a suitcase launches it in your slide direction. Walking into a suitcase still causes ordinary collision damage.

Moving backward uses the current scroll speed plus 80 px/s, so you can move left faster than the scenery in every section. Movement stops at the left screen edge.

At Sandvika you can land on the ticket-machine tops, walk across them, and jump off. They carry you with the platform scroll. Victoria stops being a platform when she wakes and joins the group.

Buses and trains at Sandvika are shaded, with their normal colors showing through cones of light from the terminal and station canopy lamps.

Consecutive airborne stomps multiply the stomp award by ×1, ×2, ×3, and so on, including mixed suitcase/pigeon/drone chains. This stacks with combo bonuses. Landing on the ground or a tram roof, or taking damage, resets the bounce multiplier; sliding and ordinary attacks do not receive it.

One ticket or shuriken defeats ordinary enemies; Kollektivkaos background monsters take three hits and Kaos-trikken takes 30. Monsters default to 1,000 base points, configurable in the Asset dashboard, with the usual combo bonus. Defeat the ape before Postgiro starts sinking to save the building.

## Level editor

Click **Level editor** on the title screen to edit the bundled layout. Scrub **Song position** to reach any part of the level; the scene stays frozen while editing.

Use the **Asset placement** and **Asset dashboard** tabs to switch tools. The centered **Download**, **Import** and **Use default** action group applies to the selected tab, between the tabs and **Play level** / **Exit**. **Valkyrien** is in the placement tab's **Levels** row.

The timeline's **LEVELS** row and the editor's **Levels** buttons jump to exact scene transitions (Sandvika, Glitch, Neon Oslo, British Oslo, Tokyoslo, Kollektivkaos and Boss). The original music jump buttons keep their lead-in timings.

- Drag an existing item to move it, or right-click it to delete it.
- Select a sprite in the visual palette, then click empty space to place copies. The selected tool stays active; **Move** or **Esc** stops placing. Existing items remain draggable with any tool selected.
- The **Vehicles** palette includes the neon Countach and Testarossa as harmless, non-standable scenery, with their glow rendered behind them.
- The tomato soup train is harmless scenery fixed relative to the station canopy. It scrolls with the canopy and receives its ceiling lighting.
- The **Backgrounds** palette includes the SHORTSH/FT dealership and the Knowit, Entur and Bekk buildings. The dealership has a walkable roof and spotlights that shine over the players; the other buildings scroll more slowly and sit behind it.
- **Play level** starts the edited level from the beginning. **Back to editor** returns to the editing position.
- Changes save automatically in this browser and are used for subsequent games, including after reload. They do not change the repository or other browsers.
- **Download level** exports the current layout as `level.json`. **Import level** opens a previously downloaded JSON layout, validates it, and asks before replacing your draft.
- To make a downloaded layout the default for everyone, replace **`src/level.json`** with that file, then rebuild/deploy. The file contains all 350 original items with their exact timings and ships bundled with both builds (no server needed). The layout is a JSON array; `[]` means an empty level.
- **Use default level** discards your browser-local draft and loads the bundled default. Use this after publishing a new default if your browser still has an older draft; existing drafts otherwise take precedence.

**Asset dashboard** switches the palette to editable tables for enemies/hazards, pickable assets, stationary assets, scripted monsters and the boss. Enemy walking speed, base kill points and contact damage apply immediately to all instances. Monster kill points can be tuned per monster type; defeating one shows the actual awarded points, including combo bonuses. Defeating Kaos-trikken awards 1,000 configurable points without a combo bonus, separately from the per-hit and end-of-song awards. Own speed is added to world scrolling and speed changes also affect manually positioned items; zero own speed still scrolls with the world. Ghost speed controls their pursuit limit and drift adjustment. Friend assists retain their reduced awards. Pickups expose points, healing, ammo and triple-throw duration; health-pickup points are awarded at full health, and neon hearts collected on a beat retain full healing. Stationary assets expose own speed, contact damage and a once-per-item contact reward (the vintage scale awards on landing).

Each dashboard row shows the matching sprite preview beside its name, using the same artwork as the editor palette. Assets with no damage or reward (points, healing, ammo or power-up duration) are hidden, including decorative backgrounds and harmless platforms. This only filters the dashboard; the level palette and saved stats remain unchanged.

Stats automatically save in this browser independently of the level layout. **Download asset stats** / **Import asset stats** export and validate `asset-stats.json`; **Use default asset stats** discards only the stats draft. To publish stats, replace **`src/asset-stats.json`** and rebuild/deploy. Its format includes `"assets"` for placed assets, `"monsters"` for scripted monster kill-point values and `"boss"` for the boss kill award; omitted entries or fields inherit gameplay defaults. Boss hit and end-of-song awards and seagull-dropping damage are unchanged.

The editor covers enemies, pickups, hazards, vehicles and selected scenery, but not companions or the scripted boss.

## Layout

```
index.html                 page shell
src/main.ts                entry: wiring, frame loop, resume-after-reload
src/config.ts              screen size, tempo, bar grid, seeded RNG
src/timeline.ts            song sections, lyric timings, banners, ninja/colour-change moments, boss timing
src/schedule.ts            enemy types and sprite metadata
src/level.ts               shared level validation and bundled-default loading
src/level.json             complete published level layout
src/asset-stats.ts          shared asset tuning, defaults and JSON validation
src/asset-stats.json        published asset-stat overrides
src/state.ts               game state types
src/game.ts                rules: physics, combat, scoring, keyboard
src/audio.ts               song playback (the master clock) and sound effects
src/render/draw.ts         canvas primitives
src/render/sprites.ts      girls, Automat Victoria and enemies (sprite sheets), boss
src/render/scenes.ts       backgrounds
src/render/screens.ts      game frame + HUD, title, pause and win screens
src/ui/subtitles.ts        HTML lyric layer over the canvas
src/ui/devpanel.ts         dev mode panel
src/ui/editor.ts           level editor, item palette and browser-local layout saving
src/ui/asset-dashboard.ts  runtime asset tables and browser-local stats saving
src/ui/highscores.ts       three-letter initials entry and the top-ten table screen
src/scoreboard.ts          local/global table choice, browser-local scores, score-server client
server/                    score server (Cloud Run + Firestore), its own package; see server/README.md
src/ui/touch-controls.ts   mobile/touch modes: buttons, joystick, arrow keys, start/pause and input-mode toggle
src/ui/gamepad-controls.ts game controller (Switch Pro Controller over USB) polled per frame into key events
src/ui/gamepad-mapping.ts  controller mapping page (button -> action), saved in localStorage
src/ui/home-screen-hint.ts first-page dialog on iPhone: add to home screen for fullscreen, or play in the browser
public/                    web app manifest and home-screen icons, copied next to index.html by the build
assets/oslostil.mp3        the song (final mix v8, first 150 s, 128 kbps)
assets/sprites/            pixel-art sprite sheets (girls, automat, enemies.png + enemies.json)
tools/sprites/girls.py     generator for the girls' sprite sheets
tools/logo/app_icons.py    generator for the home-screen icons in public/
tools/timing/              Whisper-based measurement of when each lyric line is sung
```

## How timing works

- **Song clock:** `songTime = audioContext.currentTime − start − outputLatency + syncOffset`. Every position in the game is a function of that clock, so nothing drifts.
- **Bar grid:** `barT(bar, step)` gives the time of any bar or 16th step (bar 1 starts at 0.038 s, one bar = 1.967 s). Enemies are scheduled to arrive exactly on beats.
- **Sections:** the backing-track sections (`SECTIONS`) drive the scene changes and enemy waves.
- **Lyric timing:** the subtitles, ninja mode (`NINJA_T`, 1:40.15) and the screen colour change (`COLOR_T`, 1:42.0) use times measured from the vocal rather than the bar grid, because Suno's phrasing doesn't follow the grid. The colour change time was set by ear.

## Sprites

The girls are sprite sheets in `assets/sprites/`. Each is 10 columns × 2 rows of 24×32 frames:

- **Rows:** normal clothes, then ninja.
- **Columns:** `idle0 idle1 run0 run1 run2 run3 jumpUp jumpDown slide attack`.
- **Alignment:** feet are on the bottom row and the body is centred on x = 12.

You can edit the PNGs directly in any pixel editor (Aseprite, Piskel …). `tools/sprites/girls.py` made the first version from ASCII parts. If you re-run it, it overwrites the PNGs.
