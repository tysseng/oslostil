// Highscore tables: the local one in this browser, or the global one on the score server (server/).
// A global run opens a session when the game starts, reports pauses, and submits once at the end;
// the server checks the timing. In local mode the API is never called.
import type { RunEvents } from './game';

export interface Highscore { initials: string; score: number }
export type ScoreMode = 'local' | 'global';
export const SCORE_LIMIT = 10;
export const MODE_KEY = 'oslostil-scoreboard';
export const LOCAL_KEY = 'oslostil-highscores-v1';
const REQUEST_TIMEOUT_MS = 10_000;

export function isHighscore(row: unknown): row is Highscore {
  if (!row || typeof row !== 'object') return false;
  const entry = row as Record<string, unknown>;
  return typeof entry.initials === 'string' && /^[A-Z]{3}$/.test(entry.initials)
    && typeof entry.score === 'number' && Number.isSafeInteger(entry.score) && entry.score >= 0;
}

function highscores(value: unknown): Highscore[] {
  if (!Array.isArray(value) || !value.every(isHighscore)) throw new Error('Invalid highscores');
  return value.map(({ initials, score }) => ({ initials, score }));
}

export class ScoreError extends Error {
  constructor(readonly code: string, readonly status = 0, options?: ErrorOptions) {
    super(`Score server: ${code}`, options);
  }
}

/** HTTP client for the score server. */
export class ScoreApi {
  private readonly base: string;

  constructor(baseUrl: string, private readonly fetchFn: typeof fetch = (...args) => fetch(...args)) {
    this.base = baseUrl.replace(/\/+$/, '');
  }

  private async request(path: string, body?: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchFn(this.base + path, body === undefined ? { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) } : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new ScoreError('offline', 0, { cause: error });
    }
    if (!response.ok) {
      const error = await response.json().then((data: { error?: unknown }) => data.error, () => undefined);
      throw new ScoreError(typeof error === 'string' ? error : `http-${response.status}`, response.status);
    }
    return response.status === 204 ? undefined : response.json();
  }

  async start(): Promise<{ id: string; scores: Highscore[] }> {
    const data = await this.request('/sessions', {}) as { id?: unknown; scores?: unknown };
    if (typeof data?.id !== 'string') throw new ScoreError('bad-response');
    return { id: data.id, scores: highscores(data.scores) };
  }

  async signal(id: string, what: 'pause' | 'resume'): Promise<void> {
    await this.request(`/sessions/${encodeURIComponent(id)}/${what}`, {});
  }

  async submit(id: string, entry: Highscore): Promise<{ rank: number; scores: Highscore[] }> {
    const data = await this.request(`/sessions/${encodeURIComponent(id)}/score`, entry) as { rank?: unknown; scores?: unknown };
    if (typeof data?.rank !== 'number') throw new ScoreError('bad-response');
    return { rank: data.rank, scores: highscores(data.scores) };
  }

  async top(): Promise<Highscore[]> {
    const data = await this.request('/scores') as { scores?: unknown };
    return highscores(data?.scores);
  }
}

/** One game against the score server. Signals go out in order, and the score waits for them. */
export class GlobalRun {
  scores: Highscore[] = [];
  failed = false;
  private readonly id: Promise<string | null>;
  private queue: Promise<unknown>;

  constructor(private readonly api: ScoreApi) {
    this.id = api.start().then(({ id, scores }) => {
      this.scores = scores;
      return id;
    }, (error) => {
      console.error('Could not start a score session', error);
      this.failed = true;
      return null;
    });
    this.queue = this.id;
  }

  private enqueue<T>(task: (id: string) => Promise<T>): Promise<T> {
    const result = this.queue.then(() => this.id).then((id) => {
      if (id === null) throw new ScoreError('no-session');
      return task(id);
    });
    this.queue = result.catch(() => undefined);
    return result;
  }

  signal(what: 'pause' | 'resume'): void {
    this.enqueue((id) => this.api.signal(id, what)).catch((error) => console.error(`Could not send ${what} to the score server`, error));
  }

  refresh(): void {
    this.api.top().then((scores) => { this.scores = scores; }, (error) => console.error('Could not refresh highscores', error));
  }

  submit(entry: Highscore): Promise<{ rank: number; scores: Highscore[] }> {
    return this.enqueue((id) => this.api.submit(id, entry));
  }
}

export interface SubmitResult {
  scores: Highscore[];
  /** 1-based place of the new entry, or null when it was not stored */
  rank: number | null;
  message: string;
}

export interface ScoreboardOptions {
  /** score server base URL; without it only the local table exists */
  apiUrl?: string;
  /** false in dev builds, which start with extra ammo and can seek */
  allowGlobal?: boolean;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  fetch?: typeof fetch;
}

function errorMessage(error: unknown): string {
  const code = error instanceof ScoreError ? error.code : '';
  if (code === 'too-late') return 'For sent – poengsummen ble ikke registrert.';
  if (code === 'too-early') return 'Poengsummen ble avvist.';
  if (code === 'closed') return 'Denne runden er allerede registrert.';
  if (code === 'rate-limited') return 'For mange forsøk. Prøv igjen senere.';
  return 'Ingen kontakt med poengserveren. Poengsummen ble ikke lagret.';
}

/** What both players' boards share in a duel: the selected table and the scores loaded for it. */
interface Tables { mode: ScoreMode; loadError: string; local: Highscore[]; globalTop: Highscore[] }

export class Scoreboard implements RunEvents {
  readonly globalAvailable: boolean;
  private readonly tables: Tables;
  private run: GlobalRun | null = null;
  private readonly api: ScoreApi | null;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;

  /** `partnerOf`: make a board for the other player in a duel (see partner()). */
  constructor(options: ScoreboardOptions = {}, partnerOf?: Scoreboard) {
    if (partnerOf) {
      this.api = partnerOf.api;
      this.globalAvailable = partnerOf.globalAvailable;
      this.storage = partnerOf.storage;
      this.tables = partnerOf.tables;
      return;
    }
    const { apiUrl = '', allowGlobal = true } = options;
    this.api = apiUrl && allowGlobal ? new ScoreApi(apiUrl, options.fetch) : null;
    this.globalAvailable = this.api !== null;
    let storage: Pick<Storage, 'getItem' | 'setItem'> | null = null;
    try { storage = options.storage ?? localStorage; } catch { /* storage blocked */ }
    this.storage = storage;
    let stored: string | null = null;
    try { stored = storage?.getItem(MODE_KEY) ?? null; } catch { /* storage blocked */ }
    this.tables = { mode: this.globalAvailable && stored !== 'local' ? 'global' : 'local', loadError: '', local: [], globalTop: [] };
    try {
      const saved = storage?.getItem(LOCAL_KEY) ?? null;
      if (saved !== null) this.tables.local = highscores(JSON.parse(saved)).sort((a, b) => b.score - a.score).slice(0, SCORE_LIMIT);
    } catch (error) {
      console.error('Could not load highscores', error);
      this.tables.loadError = 'Kunne ikke laste lagrede poengsummer.';
    }
  }

  /** A board for the second player in a duel: an own score server session, but the same tables and mode. */
  partner(): Scoreboard {
    return new Scoreboard({}, this);
  }

  get mode(): ScoreMode { return this.tables.mode; }
  get loadError(): string { return this.tables.loadError; }

  setMode(mode: ScoreMode): void {
    if (mode === 'global' && !this.globalAvailable) return;
    this.tables.mode = mode;
    try { this.storage?.setItem(MODE_KEY, mode); } catch { /* not persisted */ }
  }

  /** The table the current (or last) run is scored against. */
  get runMode(): ScoreMode { return this.run ? 'global' : 'local'; }

  scores(): Highscore[] { return this.run ? this.run.scores : this.tables.local; }

  /** The selected table (the one the next run is scored against), as last loaded. */
  tableScores(): Highscore[] { return this.tables.mode === 'global' ? this.tables.globalTop : this.tables.local; }

  /** Fetches the global table if it is selected; resolves to a message for the player (empty when fine). */
  async loadTable(): Promise<string> {
    if (this.tables.mode !== 'global' || !this.api) return this.tables.loadError;
    try {
      this.tables.globalTop = await this.api.top();
      return '';
    } catch (error) {
      console.error('Could not load highscores', error);
      return 'Ingen kontakt med poengserveren.';
    }
  }

  /** Place a score would get; Infinity when the global table could not be reached. */
  place(score: number): number {
    if (this.run?.failed) return Infinity;
    return 1 + this.scores().filter((entry) => entry.score >= score).length;
  }

  /** Why the run cannot be submitted, if it cannot. */
  unavailable(): string {
    return this.run?.failed ? 'Ingen kontakt med poengserveren.' : '';
  }

  started(): void {
    this.run = this.tables.mode === 'global' && this.api ? new GlobalRun(this.api) : null;
  }
  paused(): void { this.run?.signal('pause'); }
  resumed(): void { this.run?.signal('resume'); }
  finished(): void { this.run?.refresh(); }

  async submit(entry: Highscore): Promise<SubmitResult> {
    if (this.run) {
      const run = this.run;
      try {
        const { rank, scores } = await run.submit(entry);
        run.scores = scores;
        return { scores, rank, message: '' };
      } catch (error) {
        console.error('Could not submit score', error);
        return { scores: run.scores, rank: null, message: errorMessage(error) };
      }
    }
    const scores = [...this.tables.local, entry].sort((a, b) => b.score - a.score).slice(0, SCORE_LIMIT);
    this.tables.local = scores;
    const index = scores.indexOf(entry);
    let message = '';
    try {
      if (!this.storage) throw new Error('No storage');
      this.storage.setItem(LOCAL_KEY, JSON.stringify(scores));
      this.tables.loadError = '';
    } catch (error) {
      console.error('Could not save highscores', error);
      message = 'Kunne ikke lagre. Poengsummene er midlertidige.';
    }
    return { scores, rank: index < 0 ? null : index + 1, message };
  }
}
