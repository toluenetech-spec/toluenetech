/**
 * Small in-memory rate limiter (per Worker isolate).
 * D8: supports burst window + optional daily cap.
 */
interface Bucket { hits: number[]; }
const buckets = new Map<string, Bucket>();

export interface RateLimitOpts {
  windowMs: number;
  max: number;
  dailyMax?: number;
}

export function rateLimit(key: string, opts: RateLimitOpts): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const b = buckets.get(key) ?? { hits: [] };
  const maxAge = opts.dailyMax ? Math.max(opts.windowMs, 24*60*60*1000) : opts.windowMs;
  b.hits = b.hits.filter(t => now - t < maxAge);
  if (b.hits.length >= opts.max) {
    const oldest = b.hits[0];
    return { ok: false, retryAfter: Math.max(1, Math.ceil((opts.windowMs - (now - oldest)) / 1000)) };
  }
  if (opts.dailyMax) {
    const dayHits = b.hits.filter(t => now - t < 24*60*60*1000).length;
    if (dayHits >= opts.dailyMax) return { ok: false, retryAfter: 60 };
  }
  b.hits.push(now);
  buckets.set(key, b);
  return { ok: true, retryAfter: 0 };
}

export function clientIp(req: Request): string {
  return (req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'unknown').slice(0, 64);
}
