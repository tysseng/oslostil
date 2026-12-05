# Oslostil score server

Global highscore API for the game: Node 24 + [Hono](https://hono.dev), scores in Firestore. Built for Cloud Run, but any container host with access to Firestore works. Separate package from the game; nothing here is bundled into it.

```sh
pnpm install
pnpm dev          # http://localhost:8080, in-memory store, CORS for the Vite dev/preview ports
pnpm test         # node:test against the in-memory store
pnpm typecheck
```

To play against it locally: in the repo root, `VITE_SCORE_API_URL=http://localhost:8080 VITE_SCORE_API_ALLOW_DEV=true pnpm dev`. Note that the dev server's seek and 100-ammo start make scores there meaningless.

## API

All `POST`s must send `Content-Type: application/json` (an empty `{}` body where nothing else is needed). Errors are `{ "error": "<code>" }`.

| Request | Success | Errors |
|---|---|---|
| `POST /sessions` – the game started | `201 { id, scores }` (`id` is a random v4 UUID; `scores` is the current top ten) | `429 rate-limited` |
| `POST /sessions/:id/pause` | `204` (no-op while already paused) | `404 not-found`, `409 closed`, `410 expired`, `429 too-many-pauses` |
| `POST /sessions/:id/resume` | `204` (no-op while not paused) | `404`, `409`, `410` |
| `POST /sessions/:id/score` `{ initials, score }` | `201 { rank, scores }` | `400 invalid`, `404`, `409 closed`, `422 too-early` / `422 too-late` |
| `GET /scores` | `200 { scores }` (top ten, `{ initials, score }`) | |
| `GET /healthz` | `200 ok` | |

`initials` is three letters A–Z; `score` is an integer 0–999 999. Requests with an `Origin` that is not in `ALLOWED_ORIGINS` get `403 origin`.

## How it keeps scores honest

A game always lasts the whole song: dying only adds a continue. So the server can tell how long a real run takes, and it times the run itself (`src/rules.ts`):

1. **Session on start.** `POST /sessions` stores the server's start time and returns an unguessable v4 UUID. Every later call needs it.
2. **Pauses are reported.** The game sends `pause` / `resume` in order; the server adds up the paused time. At most `MAX_PAUSES` (100) pauses and 30 minutes of paused time are credited. Beyond that, paused time counts as play, so a session cannot be kept alive forever.
3. **A time window for the score.** Active time is wall time since start minus paused time. A score is accepted only when the active time is between:
   - **earliest:** song length to the final hit (≈147.6 s) − 5 s tolerance for request latency and audio start-up;
   - **latest:** song length + celebration (7 s) + win screen (7 s) + initials entry (60 s, after which the game submits on its own) + 10 s buffer.
4. **One attempt per session.** The first submission closes the session, whether it is accepted or rejected (too early or too late). The score document's id is the session id and is written with `create()` inside a transaction, so two simultaneous submissions cannot both succeed. Invalid input (bad initials or score) is rejected before this and does not use up the session.

The game's `CELEBRATE_SECONDS`, `WIN_SECONDS`, `INITIALS_SECONDS` and `FINAL_HIT` (`src/config.ts`) must match the rules here; `tests/score-rules.test.mjs` in the repo root checks that.

Abuse protection that is also in place:

- **Rate limits per client IP:** 30 new sessions and 600 requests per 10 minutes (`SESSION_LIMIT`, `REQUEST_LIMIT`). They are kept in memory, so they hold per instance. Run with `--max-instances=1`, or put Cloud Armor in front, for a global limit. The IP is the last `X-Forwarded-For` entry (the one Cloud Run's front end adds). It is not stored.
- **JSON-only POSTs** force a CORS preflight, so other websites cannot make their visitors' browsers open sessions. Unknown `Origin`s are refused.
- **Strict input:** UUID format is checked before any database read, unknown body fields are rejected, bodies are capped at 1 kB, and scores are capped at 999 999.
- **No direct database access:** `firestore.rules` denies all client reads and writes; only the server's service account can use the database.
- **Cleanup:** sessions carry `expiresAt`, used by a Firestore TTL policy.

### Not covered (ideas for later)

The client is public code, so a determined cheater can still post any score that is plausible in a real-time run. Ideas, roughly by value per effort:

- **Score plausibility.** Calibrate `MAX_SCORE` to the real maximum (all enemies, the boss, the 2000-point final hit), not just six digits.
- **Score checkpoints.** Send the running score with each pause and with a heartbeat every bar or section. The server rejects scores that grow faster than the level allows, or that do not match the final score.
- **Input replay.** The level is seeded and driven by the song clock, so a run could be replayed on the server from the recorded inputs. This is the only real proof, but it means running the game logic headless in Node.
- **Bot and abuse protection:** Firebase App Check (reCAPTCHA Enterprise) or Cloudflare Turnstile on `POST /sessions`, and Cloud Armor rate limiting in front of Cloud Run.
- **Hide `window.__oslo` in release builds.** `seek` lets anyone jump to the end. The time window rejects such runs, but there is no reason to ship the hook.
- **Initials filter:** a small blocklist of offensive three-letter words.
- **Moderation:** an authenticated admin endpoint, or the Firestore console, to delete scores. Store the session's pause count with each score, so suspicious runs are easy to find.

## Data

| Collection | Document id | Fields |
|---|---|---|
| `sessions` | session UUID | `createdAt`, `pausedMs`, `pausedAt`, `pauseCount`, `status` (`open` / `submitted` / `rejected`), `closedAt`, `reason`, `expiresAt` (Timestamp, TTL) |
| `scores` | session UUID | `initials`, `score`, `createdAt` |

Times are milliseconds since the epoch, server clock. The top list needs the composite index in `firestore.indexes.json` (`score` desc, `createdAt` asc).

## Deploy to GCP (Cloud Run + Firestore)

```sh
PROJECT=<project-id>; REGION=europe-north1
gcloud config set project $PROJECT
gcloud services enable run.googleapis.com firestore.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Firestore (Native mode), index and TTL
gcloud firestore databases create --location=$REGION
gcloud firestore indexes composite create --collection-group=scores \
  --field-config=field-path=score,order=descending --field-config=field-path=createdAt,order=ascending
gcloud firestore fields ttls update expiresAt --collection-group=sessions --enable-ttl

# Service account that can only use Firestore
gcloud iam service-accounts create oslostil-scores
gcloud projects add-iam-policy-binding $PROJECT \
  --member=serviceAccount:oslostil-scores@$PROJECT.iam.gserviceaccount.com --role=roles/datastore.user

# Build from this directory (Dockerfile) and deploy
gcloud run deploy oslostil-scores --source . --region=$REGION \
  --service-account=oslostil-scores@$PROJECT.iam.gserviceaccount.com \
  --allow-unauthenticated --max-instances=1 --memory=256Mi \
  --set-env-vars=ALLOWED_ORIGINS=https://tysseng.github.io
```

Lock client access with the rules in `firestore.rules`, using the Firebase console or `firebase deploy --only firestore:rules`. Then set the service URL as the repository variable `SCORE_API_URL` (Settings → Secrets and variables → Actions → Variables) so the Pages build picks it up.

### Configuration

| Variable | Default | |
|---|---|---|
| `PORT` | `8080` | set by Cloud Run |
| `ALLOWED_ORIGINS` | `https://tysseng.github.io` | comma-separated |
| `SCORE_STORE` | Firestore | `memory` for local development (lost on restart) |
| `SESSION_LIMIT` | `30` | new sessions per IP per 10 min |
| `REQUEST_LIMIT` | `600` | requests per IP per 10 min |
| `FIRESTORE_EMULATOR_HOST` | | use the Firestore emulator |
