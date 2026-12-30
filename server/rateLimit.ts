interface RateLimitOptions {
  namespace: string;
  key: string;
  maxRequests: number;
  windowSeconds: number;
}

const MAX_BUCKETS = 600;
const memoryBuckets = new Map<string, number[]>();

function pruneMemoryBuckets(now: number, windowMs: number) {
  if (memoryBuckets.size <= MAX_BUCKETS) return;
  for (const [k, list] of memoryBuckets.entries()) {
    const alive = list.filter((t) => now - t < windowMs);
    if (alive.length === 0) memoryBuckets.delete(k);
    else memoryBuckets.set(k, alive);
  }
}

function checkMemoryRateLimit(opts: RateLimitOptions): boolean {
  const now = Date.now();
  const windowMs = opts.windowSeconds * 1000;
  pruneMemoryBuckets(now, windowMs);
  const bucketKey = `${opts.namespace}:${opts.key.slice(0, 120)}`;
  const alive = (memoryBuckets.get(bucketKey) || []).filter((t) => now - t < windowMs);
  if (alive.length >= opts.maxRequests) {
    memoryBuckets.set(bucketKey, alive);
    return false;
  }
  alive.push(now);
  memoryBuckets.set(bucketKey, alive);
  return true;
}

/**
 * Shared rate limiter compatible with serverless environments.
 * Uses Upstash Redis REST (INCR + EXPIRE pipeline) when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are configured, and falls back to a bounded in-memory bucket.
 */
export async function checkDistributedRateLimit(opts: RateLimitOptions): Promise<boolean> {
  const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

  if (!redisUrl || !redisToken) {
    return checkMemoryRateLimit(opts);
  }

  const safeKey = `rl:${opts.namespace}:${opts.key.slice(0, 120).replace(/[^a-zA-Z0-9._:-]/g, '_')}`;

  try {
    const res = await fetch(`${redisUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(2500),
      body: JSON.stringify([
        ['INCR', safeKey],
        ['EXPIRE', safeKey, String(Math.max(1, Math.round(opts.windowSeconds))), 'NX'],
      ]),
    });

    if (!res.ok) {
      return checkMemoryRateLimit(opts);
    }

    const data = (await res.json()) as Array<{ result?: number | string }>;
    const count = Number(data?.[0]?.result ?? 0);
    if (!Number.isFinite(count) || count <= 0) {
      return checkMemoryRateLimit(opts);
    }
    return count <= opts.maxRequests;
  } catch {
    // Graceful fallback if Upstash is temporarily unreachable
    return checkMemoryRateLimit(opts);
  }
}
