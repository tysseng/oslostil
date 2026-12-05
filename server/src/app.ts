// HTTP API for the global highscore table. See ../README.md for the contract.
import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { RateLimiter } from './rate-limit.ts';
import { MAX_PAUSES, isExpired, isSessionId, newSession, parseEntry, pausedTime, submissionTiming, type Score, type Session } from './rules.ts';
import type { Store } from './store.ts';

export const TOP_LIMIT = 10;

export interface AppOptions {
  store: Store;
  /** browser origins allowed to call the API (CORS); requests with another Origin header are refused */
  allowedOrigins: string[];
  now?: () => number;
  newId?: () => string;
  clientIp?: (c: Context) => string;
  /** new sessions per client IP per window */
  sessionLimit?: number;
  /** requests of any kind per client IP per window */
  requestLimit?: number;
  rateWindowMs?: number;
}

type Outcome = { status: ContentfulStatusCode | 204; error?: string };

const publicScore = ({ initials, score }: Score) => ({ initials, score });

/** Client IP: the last X-Forwarded-For entry, which Cloud Run's front end appends (earlier entries can be forged). */
export function forwardedIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean);
  return forwarded?.at(-1) ?? 'unknown';
}

export function createApp(options: AppOptions): Hono {
  const { store, allowedOrigins } = options;
  const now = options.now ?? Date.now;
  const newId = options.newId ?? randomUUID;
  const clientIp = options.clientIp ?? forwardedIp;
  const windowMs = options.rateWindowMs ?? 10 * 60_000;
  const sessionLimiter = new RateLimiter(options.sessionLimit ?? 30, windowMs);
  const requestLimiter = new RateLimiter(options.requestLimit ?? 600, windowMs);
  const app = new Hono();

  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: 'internal' }, 500);
  });
  app.notFound((c) => c.json({ error: 'not-found' }, 404));
  app.use(secureHeaders());
  app.use(cors({ origin: allowedOrigins, allowMethods: ['GET', 'POST'], allowHeaders: ['Content-Type'], maxAge: 600 }));
  app.use(async (c, next) => {
    const origin = c.req.header('origin');
    if (origin && !allowedOrigins.includes(origin)) return c.json({ error: 'origin' }, 403);
    if (c.req.path !== '/healthz' && !requestLimiter.take(clientIp(c), now())) return c.json({ error: 'rate-limited' }, 429);
    if (c.req.method === 'POST' && !c.req.header('content-type')?.startsWith('application/json')) {
      // forces a CORS preflight, so other sites cannot make visitors' browsers open sessions
      return c.json({ error: 'content-type' }, 415);
    }
    await next();
  });
  app.use(bodyLimit({ maxSize: 1024, onError: (c) => c.json({ error: 'too-large' }, 413) }));

  app.get('/healthz', (c) => c.text('ok'));

  app.get('/scores', async (c) => {
    const scores = (await store.top(TOP_LIMIT)).map(publicScore);
    c.header('Cache-Control', 'public, max-age=5');
    return c.json({ scores });
  });

  /** The game starts: open a session and hand out its id with the current top list. */
  app.post('/sessions', async (c) => {
    if (!sessionLimiter.take(clientIp(c), now())) return c.json({ error: 'rate-limited' }, 429);
    const session = newSession(newId(), now());
    await store.createSession(session);
    const scores = (await store.top(TOP_LIMIT)).map(publicScore);
    return c.json({ id: session.id, scores }, 201);
  });

  const reply = (c: Context, { status, error }: Outcome) => status === 204 ? c.body(null, 204) : c.json({ error }, status);

  const openSession = (session: Session | undefined, at: number): Outcome | null => {
    if (!session) return { status: 404, error: 'not-found' };
    if (session.status !== 'open') return { status: 409, error: 'closed' };
    if (isExpired(session, at)) return { status: 410, error: 'expired' };
    return null;
  };

  app.post('/sessions/:id/pause', async (c) => {
    const id = c.req.param('id');
    if (!isSessionId(id)) return c.json({ error: 'not-found' }, 404);
    const at = now();
    const outcome = await store.transact<Outcome>(id, (session) => {
      const refused = openSession(session, at);
      if (refused) return { result: refused };
      if (session!.pausedAt !== null) return { result: { status: 204 } };
      if (session!.pauseCount >= MAX_PAUSES) return { result: { status: 429, error: 'too-many-pauses' } };
      return { result: { status: 204 }, session: { ...session!, pausedAt: at, pauseCount: session!.pauseCount + 1 } };
    });
    return reply(c, outcome);
  });

  app.post('/sessions/:id/resume', async (c) => {
    const id = c.req.param('id');
    if (!isSessionId(id)) return c.json({ error: 'not-found' }, 404);
    const at = now();
    const outcome = await store.transact<Outcome>(id, (session) => {
      const refused = openSession(session, at);
      if (refused) return { result: refused };
      if (session!.pausedAt === null) return { result: { status: 204 } };
      return { result: { status: 204 }, session: { ...session!, pausedMs: pausedTime(session!, at), pausedAt: null } };
    });
    return reply(c, outcome);
  });

  /** The player entered initials: accept the score once, and only inside the session's time window. */
  app.post('/sessions/:id/score', async (c) => {
    const id = c.req.param('id');
    if (!isSessionId(id)) return c.json({ error: 'not-found' }, 404);
    const entry = parseEntry(await c.req.json().catch(() => null));
    if (!entry) return c.json({ error: 'invalid' }, 400);
    const at = now();
    const outcome = await store.transact<Outcome>(id, (session) => {
      if (!session) return { result: { status: 404, error: 'not-found' } };
      if (session.status !== 'open') return { result: { status: 409, error: 'closed' } };
      const closed = { ...session, pausedMs: pausedTime(session, at), pausedAt: null, closedAt: at };
      const timing = submissionTiming(session, at);
      // a session gets exactly one attempt, so a rejected one cannot be retried later
      if (timing !== 'ok') return { result: { status: 422, error: timing }, session: { ...closed, status: 'rejected', reason: timing } };
      return {
        result: { status: 201 },
        session: { ...closed, status: 'submitted' },
        score: { sessionId: id, initials: entry.initials, score: entry.score, createdAt: at },
      };
    });
    if (outcome.status !== 201) return reply(c, outcome);
    const [rank, top] = await Promise.all([store.countAtLeast(entry.score), store.top(TOP_LIMIT)]);
    return c.json({ rank, scores: top.map(publicScore) }, 201);
  });

  return app;
}
