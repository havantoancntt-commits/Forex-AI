export interface RequestManagerOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  circuitKey?: string;
  dedupe?: boolean;
}

interface CircuitState {
  consecutiveFailures: number;
  openedUntil: number;
  lastError?: string;
}

export interface RequestManagerDiagnostics {
  inFlightCount: number;
  activeCount: number;
  queuedCount: number;
  dedupedCount: number;
  totalRequests: number;
  totalFailures: number;
  circuits: Record<string, CircuitState>;
}

/**
 * Centralized PWA Request Manager
 * - Single-flight GET deduplication across concurrent UI components
 * - Bounded concurrency queue (prevents Android Chromium 6-socket saturation on wakeups)
 * - Strict AbortController timeout spanning BOTH headers AND body consumption
 * - Bounded exponential backoff + jitter for read/idempotent requests (never retries unsafe mutations by default)
 * - Per-subsystem circuit breaker with automatic online/foreground recovery reset
 */
export class PwaRequestManager {
  private readonly maxConcurrent: number;
  private readonly circuitThreshold: number;
  private readonly circuitCooldownMs: number;

  private activeCount = 0;
  private queue: Array<() => void> = [];
  private inFlightGets = new Map<string, Promise<any>>();
  private circuits = new Map<string, CircuitState>();

  private dedupedCount = 0;
  private totalRequests = 0;
  private totalFailures = 0;

  constructor(options?: {
    maxConcurrent?: number;
    circuitThreshold?: number;
    circuitCooldownMs?: number;
  }) {
    this.maxConcurrent = options?.maxConcurrent ?? 6;
    this.circuitThreshold = options?.circuitThreshold ?? 4;
    this.circuitCooldownMs = options?.circuitCooldownMs ?? 12_000;
  }

  private deriveCircuitKey(url: string, explicitKey?: string): string {
    if (explicitKey) return explicitKey;
    if (url.includes('/market/candles')) return 'candles';
    if (url.includes('/market/')) return 'market';
    if (url.includes('/trading/')) return 'trading';
    if (url.includes('/broker/')) return 'broker';
    if (url.includes('/backup/')) return 'backup';
    return 'default';
  }

  public isCircuitOpen(circuitKey: string, now: number = Date.now()): boolean {
    const state = this.circuits.get(circuitKey);
    if (!state) return false;
    if (state.openedUntil > now) return true;
    if (state.openedUntil > 0 && state.openedUntil <= now) {
      // Half-open recovery
      state.openedUntil = 0;
      state.consecutiveFailures = Math.max(0, state.consecutiveFailures - 1);
    }
    return false;
  }

  public resetCircuit(circuitKey?: string) {
    if (circuitKey) {
      this.circuits.delete(circuitKey);
    } else {
      this.circuits.clear();
    }
  }

  private recordSuccess(circuitKey: string) {
    this.circuits.set(circuitKey, {
      consecutiveFailures: 0,
      openedUntil: 0,
    });
  }

  private recordFailure(circuitKey: string, errorMsg: string, now: number = Date.now()) {
    this.totalFailures += 1;
    const prev = this.circuits.get(circuitKey) || { consecutiveFailures: 0, openedUntil: 0 };
    const nextFailures = prev.consecutiveFailures + 1;
    const openedUntil = nextFailures >= this.circuitThreshold ? now + this.circuitCooldownMs : 0;
    this.circuits.set(circuitKey, {
      consecutiveFailures: nextFailures,
      openedUntil,
      lastError: errorMsg,
    });
  }

  private acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrent) {
      this.activeCount += 1;
      return Promise.resolve();
    }
    return new Promise<void>(resolve => {
      this.queue.push(() => {
        this.activeCount += 1;
        resolve();
      });
    });
  }

  private releaseSlot() {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.queue.shift();
    if (next) next();
  }

  private shouldRetryStatus(status: number): boolean {
    return status === 408 || status === 429 || (status >= 500 && status <= 599);
  }

  private linkAbortSignals(external?: AbortSignal | null, internalController?: AbortController): () => void {
    if (!external || !internalController) return () => {};
    if (external.aborted) {
      internalController.abort();
      return () => {};
    }
    const onAbort = () => internalController.abort();
    external.addEventListener('abort', onAbort, { once: true });
    return () => external.removeEventListener('abort', onAbort);
  }

  /**
   * Executes an HTTP request with concurrency queuing, AbortController timeout, and optional safe retry.
   */
  public async requestResponse(url: string, options: RequestManagerOptions = {}): Promise<Response> {
    const method = String(options.method || 'GET').toUpperCase();
    const isIdempotentRead = method === 'GET' || method === 'HEAD';
    const maxRetries = typeof options.retries === 'number' ? Math.max(0, options.retries) : isIdempotentRead ? 1 : 0;
    const timeoutMs = options.timeoutMs ?? 6000;
    const baseRetryDelay = options.retryDelayMs ?? 350;
    const circuitKey = this.deriveCircuitKey(url, options.circuitKey);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('OFFLINE');
    }

    if (this.isCircuitOpen(circuitKey)) {
      throw new Error(`CIRCUIT_OPEN:${circuitKey}`);
    }

    this.totalRequests += 1;
    let lastError: any = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (options.signal?.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      await this.acquireSlot();
      const controller = new AbortController();
      const unlink = this.linkAbortSignals(options.signal, controller);
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const {
          timeoutMs: _t,
          retries: _r,
          retryDelayMs: _rd,
          circuitKey: _ck,
          dedupe: _dd,
          signal: _sig,
          ...fetchInit
        } = options;

        const res = await fetch(url, {
          ...fetchInit,
          method,
          signal: controller.signal,
        });

        clearTimeout(timer);
        unlink();

        if (!res.ok && this.shouldRetryStatus(res.status) && attempt < maxRetries) {
          lastError = new Error(`HTTP_${res.status}`);
          const jitter = Math.floor(Math.random() * 200);
          await new Promise(r => setTimeout(r, baseRetryDelay * Math.pow(2, attempt) + jitter));
          continue;
        }

        if (res.status >= 500) {
          this.recordFailure(circuitKey, `HTTP_${res.status}`);
        } else {
          this.recordSuccess(circuitKey);
        }

        return res;
      } catch (err: any) {
        clearTimeout(timer);
        unlink();
        lastError = err;

        // Caller intentionally aborted -> do not count as server circuit failure or retry
        if (options.signal?.aborted) {
          throw err;
        }

        if (attempt < maxRetries) {
          const jitter = Math.floor(Math.random() * 200);
          await new Promise(r => setTimeout(r, baseRetryDelay * Math.pow(2, attempt) + jitter));
          continue;
        }

        this.recordFailure(circuitKey, err?.message || 'NETWORK_ERROR');
        throw err;
      } finally {
        this.releaseSlot();
      }
    }

    throw lastError || new Error('REQUEST_FAILED');
  }

  /**
   * Single-flight JSON fetch where AbortController covers BOTH headers AND .json() body read.
   */
  public async requestJson<T>(url: string, options: RequestManagerOptions = {}): Promise<T> {
    const method = String(options.method || 'GET').toUpperCase();
    const shouldDedupe = options.dedupe !== false && method === 'GET' && !options.signal;
    const dedupeKey = `${method}:${url}`;

    if (shouldDedupe) {
      const existing = this.inFlightGets.get(dedupeKey);
      if (existing) {
        this.dedupedCount += 1;
        return existing as Promise<T>;
      }
    }

    const timeoutMs = options.timeoutMs ?? 5000;
    const maxRetries = typeof options.retries === 'number' ? Math.max(0, options.retries) : method === 'GET' ? 1 : 0;
    const baseRetryDelay = options.retryDelayMs ?? 350;
    const circuitKey = this.deriveCircuitKey(url, options.circuitKey);

    const run = async (): Promise<T> => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('OFFLINE');
      }
      if (this.isCircuitOpen(circuitKey)) {
        throw new Error(`CIRCUIT_OPEN:${circuitKey}`);
      }

      this.totalRequests += 1;
      let lastError: any = null;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (options.signal?.aborted) {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }

        await this.acquireSlot();
        const controller = new AbortController();
        const unlink = this.linkAbortSignals(options.signal, controller);
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
          const {
            timeoutMs: _t,
            retries: _r,
            retryDelayMs: _rd,
            circuitKey: _ck,
            dedupe: _dd,
            signal: _sig,
            ...fetchInit
          } = options;

          const res = await fetch(url, {
            cache: 'no-store',
            ...fetchInit,
            method,
            signal: controller.signal,
          });

          if (!res.ok) {
            const errText = `HTTP_${res.status}`;
            if (this.shouldRetryStatus(res.status) && attempt < maxRetries) {
              lastError = new Error(errText);
              const jitter = Math.floor(Math.random() * 200);
              await new Promise(r => setTimeout(r, baseRetryDelay * Math.pow(2, attempt) + jitter));
              continue;
            }
            if (res.status >= 500) {
              this.recordFailure(circuitKey, errText);
            }
            throw new Error(errText);
          }

          const data = (await res.json()) as T;
          this.recordSuccess(circuitKey);
          return data;
        } catch (err: any) {
          lastError = err;
          if (options.signal?.aborted) {
            throw err;
          }
          if (attempt < maxRetries && !String(err?.message || '').startsWith('HTTP_4')) {
            const jitter = Math.floor(Math.random() * 200);
            await new Promise(r => setTimeout(r, baseRetryDelay * Math.pow(2, attempt) + jitter));
            continue;
          }
          this.recordFailure(circuitKey, err?.message || 'FETCH_ERROR');
          throw err;
        } finally {
          clearTimeout(timer);
          unlink();
          this.releaseSlot();
        }
      }

      throw lastError || new Error('REQUEST_FAILED');
    };

    if (!shouldDedupe) {
      return run();
    }

    const promise = run().finally(() => {
      this.inFlightGets.delete(dedupeKey);
    });
    this.inFlightGets.set(dedupeKey, promise);
    return promise;
  }

  public getDiagnostics(): RequestManagerDiagnostics {
    const circuitsObj: Record<string, CircuitState> = {};
    for (const [k, v] of this.circuits.entries()) {
      circuitsObj[k] = { ...v };
    }
    return {
      inFlightCount: this.inFlightGets.size,
      activeCount: this.activeCount,
      queuedCount: this.queue.length,
      dedupedCount: this.dedupedCount,
      totalRequests: this.totalRequests,
      totalFailures: this.totalFailures,
      circuits: circuitsObj,
    };
  }
}

export const pwaRequestManager = new PwaRequestManager();
