import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  max: number;
  message?: string;
}

interface BucketEntry {
  timestamps: number[];
}

export function createSlidingWindowRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, BucketEntry>();
  const { keyPrefix, windowMs, max, message = 'Too many requests. Please slow down and try again.' } = options;

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, entry] of buckets.entries()) {
      const kept = entry.timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) {
        buckets.delete(key);
      } else {
        entry.timestamps = kept;
      }
    }
  }, Math.max(windowMs, 60_000));
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const entry = buckets.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= max) {
      const oldest = entry.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    entry.timestamps.push(now);
    buckets.set(key, entry);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.timestamps.length)));
    next();
  };
}
