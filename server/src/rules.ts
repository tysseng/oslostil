// Timing and validation rules for a scoring session. Pure functions, no I/O.
//
// A game always runs the whole song (dying only adds a continue), so the play time is fixed. The server
// measures "active" time = wall time since the session started minus the time the game reported as paused,
// and only accepts a score while the active time lies inside the window the game can actually produce:
//
//   GAME_SECONDS - EARLY_TOLERANCE  <=  active  <=  GAME_SECONDS + CELEBRATE + WIN + INITIALS + LATE_BUFFER
//
// The client constants live in ../../src/config.ts; tests/score-rules.test.mjs checks that they match.

/** Song time of the final hit (src/config.ts FINAL_HIT = barT(76) = PH + 75 bars at 122 BPM). */
export const GAME_SECONDS = 0.038 + 75 * 4 * 60 / 122;
/** Max seconds of the celebration after the final hit (Enter skips it). */
export const CELEBRATE_SECONDS = 7;
/** Max seconds of the win screen (Enter skips it). */
export const WIN_SECONDS = 7;
/** Max seconds on the initials screen before the game submits automatically. */
export const INITIALS_SECONDS = 60;
/** Allowance for the init request arriving after the song has started and for audio start-up lag. */
export const EARLY_TOLERANCE_SECONDS = 5;
/** Allowance for network latency and frame hiccups after the last screen times out. */
export const LATE_BUFFER_SECONDS = 10;
/** Total pause time that is credited; beyond this, paused time counts as active time. */
export const MAX_PAUSE_SECONDS = 30 * 60;
/** Pause signals accepted per session. */
export const MAX_PAUSES = 100;
/** Hard ceiling for a submitted score (six digits on the table). */
export const MAX_SCORE = 999_999;

export const MIN_ACTIVE_MS = Math.floor((GAME_SECONDS - EARLY_TOLERANCE_SECONDS) * 1000);
export const MAX_ACTIVE_MS = Math.ceil((GAME_SECONDS + CELEBRATE_SECONDS + WIN_SECONDS + INITIALS_SECONDS + LATE_BUFFER_SECONDS) * 1000);
/** After this the session can never be submitted and may be deleted (Firestore TTL). */
export const SESSION_LIFETIME_MS = MAX_ACTIVE_MS + MAX_PAUSE_SECONDS * 1000;

export type SessionStatus = 'open' | 'submitted' | 'rejected';

export interface Session {
  id: string;
  /** server time (ms since epoch) when the game started */
  createdAt: number;
  /** completed pauses, in ms */
  pausedMs: number;
  /** start of the current pause, or null while playing */
  pausedAt: number | null;
  pauseCount: number;
  status: SessionStatus;
  /** when the session was closed (submitted or rejected) */
  closedAt: number | null;
  /** why a submission was rejected */
  reason: string | null;
  /** createdAt + SESSION_LIFETIME_MS; used as the Firestore TTL field */
  expiresAt: number;
}

export interface Score {
  sessionId: string;
  initials: string;
  score: number;
  createdAt: number;
}

export function newSession(id: string, now: number): Session {
  return { id, createdAt: now, pausedMs: 0, pausedAt: null, pauseCount: 0, status: 'open', closedAt: null, reason: null, expiresAt: now + SESSION_LIFETIME_MS };
}

/** Paused time credited to the session at `now`, including a pause still in progress. */
export function pausedTime(session: Session, now: number): number {
  const open = session.pausedAt === null ? 0 : Math.max(0, now - session.pausedAt);
  return Math.min(MAX_PAUSE_SECONDS * 1000, session.pausedMs + open);
}

export function activeTime(session: Session, now: number): number {
  return now - session.createdAt - pausedTime(session, now);
}

export function isExpired(session: Session, now: number): boolean {
  return activeTime(session, now) > MAX_ACTIVE_MS;
}

export type TimingVerdict = 'ok' | 'too-early' | 'too-late';

export function submissionTiming(session: Session, now: number): TimingVerdict {
  const active = activeTime(session, now);
  if (active < MIN_ACTIVE_MS) return 'too-early';
  if (active > MAX_ACTIVE_MS) return 'too-late';
  return 'ok';
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isSessionId = (value: string): boolean => UUID_V4.test(value);

export function parseEntry(body: unknown): { initials: string; score: number } | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { initials, score, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length) return null;
  if (typeof initials !== 'string' || !/^[A-Z]{3}$/.test(initials)) return null;
  if (typeof score !== 'number' || !Number.isSafeInteger(score) || score < 0 || score > MAX_SCORE) return null;
  return { initials, score };
}
