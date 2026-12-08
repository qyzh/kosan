// Simple fixed-window in-memory rate limiter.
// NOTE: state lives in this server process only. Limits are per server
// instance (each serverless instance / replica counts separately and a restart
// resets them), so this is a best-effort brake against bots, not a hard guarantee.

export interface RateLimitResult {
  limited: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Returns whether the key is already at/over its limit (does not count). */
  check(key: string): RateLimitResult;
  /** Records one attempt for the key. */
  hit(key: string): void;
  reset(key: string): void;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
  maxKeys?: number;
}): RateLimiter {
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 10_000;
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function live(key: string) {
    const bucket = buckets.get(key);
    if (!bucket) return undefined;
    if (bucket.resetAt <= now()) {
      buckets.delete(key);
      return undefined;
    }
    return bucket;
  }

  function prune() {
    const t = now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= t) buckets.delete(key);
    }
    // Still full of live keys: drop the oldest so memory stays bounded.
    while (buckets.size >= maxKeys) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  return {
    check(key) {
      const bucket = live(key);
      if (!bucket || bucket.count < limit) return { limited: false, retryAfterSeconds: 0 };
      return {
        limited: true,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now()) / 1000)),
      };
    },
    hit(key) {
      const bucket = live(key);
      if (bucket) {
        bucket.count += 1;
        return;
      }
      if (buckets.size >= maxKeys) prune();
      buckets.set(key, { count: 1, resetAt: now() + windowMs });
    },
    reset(key) {
      buckets.delete(key);
    },
  };
}

/** Best-effort client IP from proxy headers; 'unknown' if none are present. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return 'unknown';
}
