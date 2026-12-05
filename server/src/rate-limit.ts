/** Fixed-window request counter per key, kept in memory (per server instance). */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private nextPrune = 0;
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  /** Counts a hit; false when the key is over the limit for the current window. */
  take(key: string, now: number): boolean {
    if (now >= this.nextPrune) this.prune(now);
    let entry = this.hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, entry);
    }
    entry.count++;
    return entry.count <= this.limit;
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) if (now >= entry.resetAt) this.hits.delete(key);
    this.nextPrune = now + this.windowMs;
  }
}
