import type { NextFunction, Request, Response } from "express";

/**
 * Sets baseline production security headers without requiring external packages.
 */
export function securityHeadersMiddleware(isProd: boolean) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (isProd) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  };
}

/**
 * Lightweight per-IP sliding window HTTP rate limiter.
 * Periodically prunes expired buckets to avoid unbounded memory growth.
 */
export function createHttpRateLimiter(opts: {
  readonly maxRequests: number;
  readonly windowMs: number;
  readonly keyPrefix?: string;
}) {
  const buckets = new Map<string, { windowStartMs: number; count: number }>();
  const prefix = opts.keyPrefix ?? "global";
  let lastPruneMs = Date.now();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();

    if (now - lastPruneMs > 60_000) {
      lastPruneMs = now;
      for (const [k, v] of buckets.entries()) {
        if (now - v.windowStartMs >= opts.windowMs) {
          buckets.delete(k);
        }
      }
    }

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${prefix}:${ip}`;
    const entry = buckets.get(key);

    if (!entry || now - entry.windowStartMs >= opts.windowMs) {
      buckets.set(key, { windowStartMs: now, count: 1 });
      next();
      return;
    }

    if (entry.count >= opts.maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil((opts.windowMs - (now - entry.windowStartMs)) / 1000)));
      res.status(429).json({ error: "Too many requests — please retry shortly." });
      return;
    }

    entry.count++;
    next();
  };
}
