import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { FirestoreStore } from './firestore-store.ts';
import { MemoryStore, type Store } from './store.ts';

const env = process.env;
const store: Store = env.SCORE_STORE === 'memory' ? new MemoryStore() : new FirestoreStore();
const allowedOrigins = (env.ALLOWED_ORIGINS ?? 'https://tysseng.github.io').split(',').map((origin) => origin.trim()).filter(Boolean);
const number = (value: string | undefined) => value === undefined ? undefined : Number(value);

const app = createApp({
  store,
  allowedOrigins,
  sessionLimit: number(env.SESSION_LIMIT),
  requestLimit: number(env.REQUEST_LIMIT),
});

const port = Number(env.PORT ?? 8080);
const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`Score server on :${port} (${env.SCORE_STORE === 'memory' ? 'memory' : 'firestore'} store, origins: ${allowedOrigins.join(', ')})`);
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
