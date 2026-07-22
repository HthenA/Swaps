import type { Request, Response, NextFunction } from "express";

interface RateLimitOptions {
  windowMs: number;
  max: number;
}

// Simple in-memory fixed-window limiter, keyed by IP. Good enough for a
// single-process deployment; swap for a shared store (e.g. Redis) if this
// ever runs behind multiple instances.
export function rateLimit({ windowMs, max }: RateLimitOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of Array.from(hits.entries())) {
      if (now > entry.resetAt) hits.delete(key);
    }
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      return res.status(429).json({ message: "Too many requests, please slow down" });
    }

    entry.count++;
    next();
  };
}
