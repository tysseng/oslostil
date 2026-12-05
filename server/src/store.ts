import type { Score, Session } from './rules.ts';

/** What a transaction wants written. `result` is returned to the caller. */
export interface Mutation<T> {
  result: T;
  /** replaces the session document */
  session?: Session;
  /** creates the score document (id = session id, so a session can never have two scores) */
  score?: Score;
}

export interface Store {
  /** Creates a session; fails if the id already exists. */
  createSession(session: Session): Promise<void>;
  /**
   * Reads the session and applies the mutation atomically. `fn` must be pure: it may run more than once
   * when the database retries a contended transaction.
   */
  transact<T>(id: string, fn: (session: Session | undefined) => Mutation<T>): Promise<T>;
  /** Best scores first; equal scores in the order they were set. */
  top(limit: number): Promise<Score[]>;
  /** Number of scores at or above `score`, i.e. the place of a score that was just stored. */
  countAtLeast(score: number): Promise<number>;
}

export const byRank = (a: Score, b: Score): number => b.score - a.score || a.createdAt - b.createdAt;

/** In-process store for tests and local development. */
export class MemoryStore implements Store {
  readonly sessions = new Map<string, Session>();
  readonly scores = new Map<string, Score>();

  async createSession(session: Session): Promise<void> {
    if (this.sessions.has(session.id)) throw new Error(`Session ${session.id} already exists`);
    this.sessions.set(session.id, structuredClone(session));
  }

  async transact<T>(id: string, fn: (session: Session | undefined) => Mutation<T>): Promise<T> {
    const current = this.sessions.get(id);
    const { result, session, score } = fn(current && structuredClone(current));
    if (score && this.scores.has(score.sessionId)) throw new Error(`Score for ${score.sessionId} already exists`);
    if (session) this.sessions.set(id, structuredClone(session));
    if (score) this.scores.set(score.sessionId, structuredClone(score));
    return result;
  }

  async top(limit: number): Promise<Score[]> {
    return [...this.scores.values()].sort(byRank).slice(0, limit);
  }

  async countAtLeast(score: number): Promise<number> {
    return [...this.scores.values()].filter((entry) => entry.score >= score).length;
  }
}
