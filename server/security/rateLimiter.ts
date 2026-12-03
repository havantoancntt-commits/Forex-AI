import { Request, Response, NextFunction } from 'express';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

export class MemoryRateLimiter {
  private store = new Map<string, RateLimitRecord>();
  private windowMs: number;
  private maxRequests: number;
  private maxEntries: number;

  constructor(windowMs = 60000, maxRequests = 120, maxEntries = 10000) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxEntries = Math.max(100, maxEntries);

    // Periodic cleanup every 5 minutes
    const cleanupTimer = setInterval(() => this.cleanup(), 300000);
    cleanupTimer.unref?.();
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, record] of this.store.entries()) {
      if (record.resetAt <= now) {
        this.store.delete(key);
      }
    }
  }

  private enforceCapacity() {
    if (this.store.size < this.maxEntries) return;
    this.cleanup();
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  public resolveClientIp(req: Request): string {
    // Express resolves req.ip safely according to `app.set('trust proxy', 1)`
    // Never read spoofable raw X-Forwarded-For headers directly.
    const rawIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
    return rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
  }

  public checkLimit(key: string, customMax?: number, customWindowMs?: number): boolean {
    const limit = customMax || this.maxRequests;
    const windowTime = customWindowMs || this.windowMs;
    const now = Date.now();

    let record = this.store.get(key);
    if (!record || record.resetAt <= now) {
      this.enforceCapacity();
      record = { count: 1, resetAt: now + windowTime };
      this.store.set(key, record);
      return true;
    }

    record.count++;
    return record.count <= limit;
  }

  public middleware(customMax?: number, customWindowMs?: number) {
    const limit = customMax || this.maxRequests;
    const windowTime = customWindowMs || this.windowMs;

    return (req: Request, res: Response, next: NextFunction): void => {
      if (req.path.endsWith('/stream') || req.headers.accept?.includes('text/event-stream')) {
        next();
        return;
      }
      const clientIp = this.resolveClientIp(req);
      const endpointKey = `${req.baseUrl || ''}${req.path || ''}` || '/api';
      const key = `${clientIp}:${endpointKey}`;
      const now = Date.now();

      let record = this.store.get(key);
      if (!record || record.resetAt <= now) {
        this.enforceCapacity();
        record = { count: 1, resetAt: now + windowTime };
        this.store.set(key, record);
      } else {
        record.count++;
      }

      const remaining = Math.max(0, limit - record.count);
      const resetSecs = Math.ceil((record.resetAt - now) / 1000);

      res.setHeader('X-RateLimit-Limit', limit.toString());
      res.setHeader('X-RateLimit-Remaining', remaining.toString());
      res.setHeader('X-RateLimit-Reset', resetSecs.toString());

      if (record.count > limit) {
        res.status(429).json({
          error: 'Rate limit exceeded. Too many requests, please slow down.',
          retryAfterSeconds: resetSecs,
          status: 429,
        });
        return;
      }

      next();
    };
  }
}

export const generalRateLimiter = new MemoryRateLimiter(60000, 300); // 300 req / min general
export const tradingOrderRateLimiter = new MemoryRateLimiter(60000, 60); // 60 order actions / min
export const authRateLimiter = new MemoryRateLimiter(60000, 20); // 20 auth attempts / min
export const paymentRateLimiter = new MemoryRateLimiter(60000, 30); // 30 payment checks / min
export const backtestRateLimiter = new MemoryRateLimiter(60000, 15); // 15 backtest computations / min
export const aiAdvisorRateLimiter = new MemoryRateLimiter(60000, 25); // 25 AI queries / min

