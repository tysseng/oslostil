# Analytics

The game sends anonymous usage events to [PostHog](https://posthog.com). Code: `src/analytics.ts` (client and run tracker), wired up in `src/main.ts`.

## Privacy

- No PostHog SDK, no cookies, no localStorage. Every page load gets a new random id (UUIDv7), so visits cannot be linked together.
- Every event has `$process_person_profile: false`, so PostHog creates no person profiles.
- Nothing the player types (highscore initials) is sent.
- When the game runs from disk (`file://`), the URL is left out, so no local file paths are sent.
- Nothing is sent when Do Not Track or Global Privacy Control is on in the browser.

## Setup

| Variable | Meaning |
|---|---|
| `VITE_POSTHOG_KEY` | PostHog project key (`phc_…`). Without it nothing is sent. |
| `VITE_POSTHOG_HOST` | Ingestion host. Default: `https://eu.i.posthog.com` (EU Cloud). US Cloud: `https://us.i.posthog.com`. |
| `VITE_POSTHOG_ALLOW_DEV` | `true` lets the dev server and dev build send events. Otherwise only the release build sends. |

GitHub Pages reads these from the repository variables `POSTHOG_KEY` and `POSTHOG_HOST` (Settings → Secrets and variables → Actions → Variables). The project key is public by design: it can only send events.

Locally: set the variables in `.env.local` in the repo root (ignored by Git), or on the command line: `VITE_POSTHOG_KEY=phc_… VITE_POSTHOG_ALLOW_DEV=true pnpm dev`.

Events go to `POST {host}/i/v0/e/` as `text/plain` JSON with `keepalive`. `text/plain` avoids a CORS preflight, and `keepalive` lets an event sent while the page closes still arrive. Failed requests are ignored.

## Properties on every event

| Property | Type | Meaning |
|---|---|---|
| `$session_id` | string | Random UUIDv7 for this page load. It is also the `distinct_id`. |
| `$process_person_profile` | `false` | Anonymous event, no person profile. |
| `$current_url`, `$host`, `$pathname` | string | Page URL (only over http/https). `$current_url` includes the query, e.g. `?twoplayer`. |
| `$referrer` | string | `document.referrer`, or `$direct`. |
| `$screen_width`, `$screen_height` | number | Screen size in CSS pixels. |
| `$lib` | `'oslostil'` | Marks events from this client. |
| `version` | string | `version` from `package.json`. |
| `build` | `'release'` \| `'dev'` | Which build sent the event. |
| `two_player_setup` | boolean | The page runs in two-player mode (`?twoplayer`). |
| `maximize` | boolean | Two-player mode with `?maximize`. |
| `scoreboard` | `'global'` \| `'local'` | Selected highscore table. |
| `input_mode` | `'keyboard'` \| `'mobile'` \| `'touch'` | Keyboard, or which touch layout is in use. |
| `gamepads` | number | Connected game controllers. |
| `music` | `'on'` \| `'off'` | Music on or off (M). |
| `fullscreen` | boolean | The page is in fullscreen. |

## Events

### `$pageview`

Sent once when the page loads. It has no extra properties. PostHog's web analytics uses it.

### `intro_viewed`

The intro (title) screen is shown: after loading, or after going back from a game. The idle switch between the intro and the top-ten table is not counted.

| Property | Type | Meaning |
|---|---|---|
| `from` | game mode | The screen before: `loading` (first view after load), `pause` (quit with Esc/Home), `highscore` (after initials entry), `editor` (dev only). |

### `game_started`

A run starts (Enter/Space on the intro, or when the duel countdown ends).

| Property | Type | Meaning |
|---|---|---|
| `run_id` | string | Random id for this run (UUIDv7). The run's `game_ended` and `player_score` events have the same id. |
| `game_mode` | `'single'` \| `'duel'` | Single player or a two-player duel. |
| `players` | `1` \| `2` | Number of players. |

### `game_ended`

A run ends. Sent once per run, in single player and duel alike. Use it to count runs, completion rate and duration. Scores are in `player_score`.

| Property | Type | Meaning |
|---|---|---|
| `run_id`, `game_mode`, `players` | | As in `game_started`. |
| `outcome` | `'completed'` \| `'quit'` \| `'closed'` | `completed`: reached the final hit. `quit`: went back to the intro (Esc from pause, Home) or into the editor. `closed`: the page was closed or left during the run. |
| `duration_s` | number | Wall-clock seconds from start to end, pauses included. |
| `song_time_s` | number | How far into the song the run got, in seconds. |
| `pauses` | number | Times the run was paused. This includes the pause when the window loses focus. |
| `winner` | `'p1'` \| `'p2'` \| `'tie'` | Duel only: the higher score wins. |
| `score_diff` | number | Duel only: difference between the two scores. |

### `player_score`

One player's result, sent right after `game_ended`: once in single player, twice in a duel (once per player). The properties are the same in both modes, so scores from single player and duel count alike (average, max, distribution of `score`). Break down or filter by `game_mode` to split them. To look only at finished games, filter on `outcome = completed`.

| Property | Type | Meaning |
|---|---|---|
| `run_id`, `game_mode`, `players`, `outcome` | | As in `game_ended`. |
| `player` | `1` \| `2` | `1`: single player, or the top screen in a duel. `2`: the bottom screen. |
| `score` | number | Final score. |
| `kills` | number | Enemies defeated. |
| `tickets` | number | Tickets collected. |
| `deaths` | number | Times the player died (continues used). |
| `result` | `'win'` \| `'loss'` \| `'tie'` | Duel only. |
| `top_ten` | boolean | Only when `completed`: the score makes the selected top-ten table. |
| `place` | number \| null | Only when `completed`: place in the table (1–10), or `null` outside it. In a duel each score is placed in the table on its own, so both players can get the same place. |

### `setting_changed`

The player changed a setting or choice. Sent once per change, not for the starting values. Each setting is also sent as a common property on every event, so any event can be split by its current value.

| Property | Type | Meaning |
|---|---|---|
| `setting` | string | Which setting, see below. |
| `value` | string \| number \| boolean | The new value. |
| `from` | string \| number \| boolean | The value before. |

| `setting` | Values | Changed by |
|---|---|---|
| `players` | `'single'` \| `'duel'` | ↑/↓ (W/S) on the intro, in two-player mode (`?twoplayer`) only. |
| `scoreboard` | `'global'` \| `'local'` | The «Toppliste: global/lokal» button. |
| `input_mode` | `'keyboard'` \| `'mobile'` \| `'touch'` | The input mode button (touch controls). |
| `music` | `'on'` \| `'off'` | M. |
| `fullscreen` | boolean | The fullscreen button, Esc, or the first tap in touch mode. |
| `gamepads` | number | A game controller is connected or disconnected. |

### `screen_opened`

A side screen was opened.

| Property | Type | Meaning |
|---|---|---|
| `screen` | `'audio_test'` \| `'gamepad_mapping'` \| `'home_screen_hint'` | `audio_test` and `gamepad_mapping` are opened by the player. `home_screen_hint` (add the game to the home screen) shows by itself once on phones that cannot go fullscreen (iPhone). |

## Example: a completed duel

```text
game_ended    { run_id: "019b0b…", game_mode: "duel", players: 2, outcome: "completed",
                duration_s: 156, song_time_s: 148, pauses: 0, winner: "p1", score_diff: 1110 }
player_score  { run_id: "019b0b…", game_mode: "duel", players: 2, outcome: "completed",
                player: 1, score: 8420, kills: 61, tickets: 40, deaths: 1, result: "win",  top_ten: true,  place: 4 }
player_score  { run_id: "019b0b…", game_mode: "duel", players: 2, outcome: "completed",
                player: 2, score: 7310, kills: 55, tickets: 35, deaths: 3, result: "loss", top_ten: false, place: null }
```

Every event also has the common properties listed above. The full request body for one event:

```json
{
  "api_key": "phc_…",
  "event": "player_score",
  "distinct_id": "019b0a3e-…",
  "timestamp": "2026-12-09T15:30:00.000Z",
  "properties": {
    "$session_id": "019b0a3e-…",
    "$process_person_profile": false,
    "$current_url": "https://tysseng.github.io/oslostil/",
    "version": "0.4.0", "build": "release", "two_player_setup": false, "maximize": false,
    "scoreboard": "global", "input_mode": "keyboard", "gamepads": 0, "music": "on", "fullscreen": false,
    "run_id": "019b0b…", "game_mode": "single", "players": 1, "outcome": "completed",
    "player": 1, "score": 8420, "kills": 61, "tickets": 40, "deaths": 1, "top_ten": true, "place": 4
  }
}
```
