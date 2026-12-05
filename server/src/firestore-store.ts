import { Firestore, Timestamp } from '@google-cloud/firestore';
import type { Score, Session } from './rules.ts';
import type { Mutation, Store } from './store.ts';

const SESSIONS = 'sessions';
const SCORES = 'scores';

/**
 * Firestore-backed store. Uses Application Default Credentials (the Cloud Run service account),
 * or the emulator when FIRESTORE_EMULATOR_HOST is set.
 * `expiresAt` is written as a Timestamp so a Firestore TTL policy on sessions.expiresAt can clean up.
 */
export class FirestoreStore implements Store {
  private readonly db: Firestore;

  constructor(db = new Firestore({ ignoreUndefinedProperties: true })) {
    this.db = db;
  }

  async createSession(session: Session): Promise<void> {
    await this.db.collection(SESSIONS).doc(session.id).create(toSessionDoc(session));
  }

  async transact<T>(id: string, fn: (session: Session | undefined) => Mutation<T>): Promise<T> {
    const sessionRef = this.db.collection(SESSIONS).doc(id);
    return this.db.runTransaction(async (tx) => {
      const snapshot = await tx.get(sessionRef);
      const { result, session, score } = fn(snapshot.exists ? fromSessionDoc(id, snapshot.data()!) : undefined);
      if (session) tx.set(sessionRef, toSessionDoc(session));
      // create() fails the whole transaction if a score for this session already exists
      if (score) tx.create(this.db.collection(SCORES).doc(score.sessionId), toScoreDoc(score));
      return result;
    });
  }

  async top(limit: number): Promise<Score[]> {
    const snapshot = await this.db.collection(SCORES).orderBy('score', 'desc').orderBy('createdAt', 'asc').limit(limit).get();
    return snapshot.docs.map((doc) => fromScoreDoc(doc.id, doc.data()));
  }

  async countAtLeast(score: number): Promise<number> {
    const snapshot = await this.db.collection(SCORES).where('score', '>=', score).count().get();
    return snapshot.data().count;
  }
}

function toSessionDoc(session: Session): Record<string, unknown> {
  const { id: _id, expiresAt, ...rest } = session;
  return { ...rest, expiresAt: Timestamp.fromMillis(expiresAt) };
}

function fromSessionDoc(id: string, data: FirebaseFirestore.DocumentData): Session {
  return {
    id,
    createdAt: data.createdAt,
    pausedMs: data.pausedMs,
    pausedAt: data.pausedAt ?? null,
    pauseCount: data.pauseCount,
    status: data.status,
    closedAt: data.closedAt ?? null,
    reason: data.reason ?? null,
    expiresAt: (data.expiresAt as Timestamp).toMillis(),
  };
}

function toScoreDoc(score: Score): Record<string, unknown> {
  const { sessionId: _sessionId, ...rest } = score;
  return rest;
}

function fromScoreDoc(id: string, data: FirebaseFirestore.DocumentData): Score {
  return { sessionId: id, initials: data.initials, score: data.score, createdAt: data.createdAt };
}
