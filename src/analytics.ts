// Anonymous usage analytics, sent to PostHog's capture API (no SDK, no cookies, no storage).
// Each page load gets a random id, and events are sent with `$process_person_profile: false`, so PostHog
// keeps no person profiles. Nothing typed by the player (initials) is ever sent. Without a project key,
// with Do Not Track / Global Privacy Control on, or in dev builds (unless allowed), nothing is sent.
import type { Mode } from './game';

export const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';
const REQUEST_TIMEOUT_MS = 10_000;

export type Properties = Record<string, string | number | boolean | null | undefined>;

export interface AnalyticsOptions {
  /** PostHog project key (phc_…); without it analytics is off */
  key?: string;
  /** ingestion host, e.g. https://eu.i.posthog.com */
  host?: string;
  /** false turns analytics off even with a key (dev builds, Do Not Track) */
  allowed?: boolean;
  /** properties sent with every event; called per event, so values can change */
  context?: () => Properties;
  fetchFn?: typeof fetch;
  now?: () => number;
}

/** A UUIDv7 (time-ordered), which PostHog expects for `$session_id`. */
export function uuidv7(now = Date.now(), random: () => Uint8Array = () => crypto.getRandomValues(new Uint8Array(16))): string {
  const b = random();
  let ms = now;
  for (let i = 5; i >= 0; i--) { b[i] = ms % 256; ms = Math.floor(ms / 256); }
  b[6] = 0x70 | (b[6] & 0x0f);
  b[8] = 0x80 | (b[8] & 0x3f);
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The visitor asked not to be tracked. */
export function trackingRefused(nav: Partial<Navigator> & { globalPrivacyControl?: boolean } = navigator): boolean {
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1';
}

export class Analytics {
  readonly enabled: boolean;
  /** random per page load; used both as distinct id and session id */
  readonly id: string;
  private readonly url: string;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly options: AnalyticsOptions) {
    this.enabled = !!options.key && options.allowed !== false;
    this.now = options.now ?? Date.now;
    this.id = uuidv7(this.now());
    this.url = (options.host || DEFAULT_POSTHOG_HOST).replace(/\/+$/, '') + '/i/v0/e/';
    this.fetchFn = options.fetchFn ?? ((...args) => fetch(...args));
  }

  capture(event: string, properties: Properties = {}): void {
    if (!this.enabled) return;
    const body = JSON.stringify({
      api_key: this.options.key,
      event,
      distinct_id: this.id,
      timestamp: new Date(this.now()).toISOString(),
      properties: { ...this.options.context?.(), ...properties, $process_person_profile: false, $session_id: this.id },
    });
    try {
      // text/plain avoids a CORS preflight; keepalive lets events sent while the page closes arrive
      this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body,
        keepalive: true,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }).catch(() => undefined);
    } catch {
      // analytics must never break the game
    }
  }
}

type Value = Properties[string];

/** Reads a set of values once per frame and reports each one that changed since the last frame. */
export class ChangeTracker {
  private last: Properties;

  constructor(private readonly read: () => Properties, private readonly changed: (key: string, value: Value, from: Value) => void) {
    this.last = read();
  }

  tick(): void {
    const now = this.read();
    for (const [key, value] of Object.entries(now)) {
      if (value !== this.last[key]) this.changed(key, value, this.last[key]);
    }
    this.last = now;
  }
}

/** The parts of a Game the tracker reads. */
export interface TrackedGame {
  mode: Mode;
  s: { score: number; kills: number; tickets: number; continues: number; lastT: number };
}

export interface TrackerHost {
  top: TrackedGame;
  /** player 2's game (two-player mode) */
  bottom?: TrackedGame | null;
  /** players in the current run */
  players(): 1 | 2;
  /** place the score would get in the selected top-ten table */
  place(score: number): number;
  /** the top-ten table size */
  limit: number;
}

type Outcome = 'completed' | 'quit' | 'closed';
const FINISHED: readonly Mode[] = ['celebrate', 'win', 'highscore'];

/**
 * Watches the game modes once per frame and reports intro views, run starts and run ends.
 * Events: `intro_viewed`, `game_started`, `game_ended` (one per run) and `player_score` (one per player, with the
 * same properties in single player and duel, so scores from both modes count alike and segment by `game_mode`).
 */
export class RunTracker {
  private last: Mode;
  private run: { id: string; started: number; players: 1 | 2; pauses: number } | null = null;

  constructor(private readonly analytics: Analytics, private readonly host: TrackerHost, private readonly now: () => number = () => performance.now()) {
    this.last = host.top.mode;
  }

  /** Call once per frame, after both games have been updated. */
  tick(): void {
    const mode = this.host.top.mode, last = this.last;
    if (mode === last) return;
    this.last = mode;
    // the idle intro ↔ top-ten cycle is not a new view
    if (mode === 'title' && last !== 'scores') this.analytics.capture('intro_viewed', { from: last });
    if (this.run) {
      if (last === 'play' && mode === 'pause') this.run.pauses++;
      if (FINISHED.includes(mode)) this.end('completed');
      else if (mode === 'title' || mode === 'editor') this.end('quit');
    }
    if (mode === 'play' && (last === 'title' || last === 'loading')) this.start();
  }

  /** The page is closing; reports a run still going. */
  leave(): void {
    if (this.run) this.end('closed');
  }

  private start(): void {
    const players = this.host.players();
    this.run = { id: uuidv7(), started: this.now(), players, pauses: 0 };
    this.analytics.capture('game_started', { run_id: this.run.id, game_mode: players === 2 ? 'duel' : 'single', players });
  }

  private end(outcome: Outcome): void {
    const run = this.run!;
    this.run = null;
    const { top, bottom } = this.host;
    const games = run.players === 2 && bottom ? [top, bottom] : [top];
    const shared: Properties = {
      run_id: run.id,
      game_mode: games.length === 2 ? 'duel' : 'single',
      players: games.length,
      outcome,
    };
    const scores = games.map((game) => game.s.score);
    const best = Math.max(...scores);
    const tie = scores.every((score) => score === best);
    const duel = games.length === 2 ? {
      winner: tie ? 'tie' : scores[0] > scores[1] ? 'p1' : 'p2',
      score_diff: Math.abs(scores[0] - scores[1]),
    } : {};
    this.analytics.capture('game_ended', {
      ...shared,
      duration_s: Math.round((this.now() - run.started) / 1000),
      song_time_s: Math.round(top.s.lastT),
      pauses: run.pauses,
      ...duel,
    });
    games.forEach((game, index) => {
      const { score, kills, tickets, continues } = game.s;
      const properties: Properties = { ...shared, player: index + 1, score, kills, tickets, deaths: continues };
      if (games.length === 2) properties.result = tie ? 'tie' : score === best ? 'win' : 'loss';
      // only a completed run can enter the top-ten table
      if (outcome === 'completed') {
        const place = this.host.place(score);
        properties.top_ten = place <= this.host.limit;
        properties.place = place <= this.host.limit ? place : null;
      }
      this.analytics.capture('player_score', properties);
    });
  }
}
