import { Candle } from './technicalIndicators';
import { PAIR_CONFIGS, canonicalSymbolKey } from './marketDataProvider';

export interface HistoricalDataset {
  symbol: string;
  timeframe: string;
  candles: Candle[];
  startTime: number;
  endTime: number;
  barCount: number;
  isValid: boolean;
  validationError?: string;
  fetchedAt?: number;
  source?: 'BINANCE_LIVE_OHLCV' | 'YAHOO_FINANCE_OHLCV' | 'OFFLINE_SYNTHETIC_FALLBACK';
  stale?: boolean;
  lastError?: string;
}

const BINANCE_INTERVAL_MAP: Record<string, string> = {
  M1: '1m',
  M5: '5m',
  M15: '15m',
  M30: '30m',
  H1: '1h',
  H4: '4h',
  D1: '1d',
  W1: '1w',
};

const BINANCE_SYMBOLS: Record<string, string> = {
  BTCUSD: 'BTCUSDT',
  ETHUSD: 'ETHUSDT',
  SOLUSD: 'SOLUSDT',
};

const YAHOO_CHART_SYMBOLS: Record<string, string> = {
  XAUUSD: 'GC=F',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'JPY=X',
  AUDUSD: 'AUDUSD=X',
  USDCAD: 'CAD=X',
};

const YAHOO_INTERVAL_MAP: Record<string, { interval: string; range: string }> = {
  M1: { interval: '1m', range: '1d' },
  M5: { interval: '5m', range: '5d' },
  M15: { interval: '15m', range: '5d' },
  M30: { interval: '30m', range: '1mo' },
  H1: { interval: '1h', range: '1mo' },
  H4: { interval: '1h', range: '3mo' },
  D1: { interval: '1d', range: '2y' },
  W1: { interval: '1wk', range: '5y' },
};

const CORE_SIGNAL_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'BTCUSD', 'ETHUSD'];
const CORE_SIGNAL_TIMEFRAMES = ['H1', 'H4', 'M15'];

/**
 * Institutional Historical & Live Market Data Repository
 * Fetches REAL chronological OHLCV bars from Binance Spot & Yahoo Finance,
 * validates strict monotonicity and high/low integrity, and caches by TTL.
 */
export class HistoricalDataRepository {
  private cache = new Map<string, { candles: Candle[]; fetchedAt: number; source: HistoricalDataset['source'] }>();
  private inFlightFetches = new Map<string, Promise<HistoricalDataset>>();
  private warmupInFlight: Promise<void> | null = null;
  private syncTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.seedDefaultHistoricalDatasets();
    if (!process.env.VITEST) {
      this.startBackgroundSync();
    }
  }

  /**
   * Generates a deterministic offline fallback dataset ONLY for unit test workers or offline resilience.
   */
  private generateInstitutionalHistoricalBars(
    symbol: string,
    timeframe: string,
    barsCount = 500
  ): Candle[] {
    const config = PAIR_CONFIGS[symbol] || PAIR_CONFIGS.EURUSD;
    const digits = config.digits;
    const pipMultiplier = config.pipMultiplier;

    const basePrice =
      symbol === 'XAUUSD'
        ? 3580.0
        : symbol === 'BTCUSD'
        ? 60500.0
        : symbol === 'ETHUSD'
        ? 2050.0
        : symbol === 'SOLUSD'
        ? 140.0
        : symbol === 'USDJPY'
        ? 159.0
        : symbol === 'GBPUSD'
        ? 1.305
        : symbol === 'AUDUSD'
        ? 0.657
        : symbol === 'USDCAD'
        ? 1.425
        : 1.093;

    const timeframeMinutes: Record<string, number> = {
      M1: 1,
      M5: 5,
      M15: 15,
      M30: 30,
      H1: 60,
      H4: 240,
      D1: 1440,
      W1: 10080,
    };

    const tfMins = timeframeMinutes[timeframe] || 60;
    const intervalMs = tfMins * 60 * 1000;
    const endTime = Date.now();
    const startTime = endTime - barsCount * intervalMs;

    const candles: Candle[] = [];
    let currentPrice = basePrice;
    let trendDirection = 1;

    let seed = 0;
    for (let i = 0; i < symbol.length; i++) {
      seed = (seed * 31 + symbol.charCodeAt(i)) >>> 0;
    }

    const prng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const typicalBarPips = Math.max(2, (config.typicalDailyRangePips || 60) * (Math.sqrt(tfMins / 1440) * 0.4));
    const stepSize = typicalBarPips / pipMultiplier;

    for (let i = 0; i < barsCount; i++) {
      const timestamp = startTime + i * intervalMs;
      if (i % 80 === 0) {
        const r = prng();
        trendDirection = r < 0.4 ? 1 : r < 0.8 ? -1 : 0;
      }

      const deltaFactor = prng() - 0.48 + trendDirection * 0.15;
      const barDelta = deltaFactor * stepSize;

      const open = currentPrice;
      const close = parseFloat((open + barDelta).toFixed(digits));
      const upperWick = prng() * stepSize * 0.8;
      const lowerWick = prng() * stepSize * 0.8;
      const high = parseFloat((Math.max(open, close) + upperWick).toFixed(digits));
      const low = parseFloat((Math.min(open, close) - lowerWick).toFixed(digits));
      const baseVol = symbol.includes('USD') && !symbol.includes('BTC') ? 1500 : 800;
      const volume = Math.floor(baseVol * (0.6 + prng() * 1.2));

      candles.push({ timestamp, open, high, low, close, volume });
      currentPrice = close;
    }

    return candles;
  }

  private seedDefaultHistoricalDatasets() {
    const symbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD', 'SOLUSD', 'AUDUSD', 'USDCAD'];
    const timeframes = ['M5', 'M15', 'H1', 'H4', 'D1'];

    for (const sym of symbols) {
      for (const tf of timeframes) {
        const key = `${sym}_${tf}`;
        const bars = this.generateInstitutionalHistoricalBars(sym, tf, 500);
        this.cache.set(key, { candles: bars, fetchedAt: 0, source: 'OFFLINE_SYNTHETIC_FALLBACK' });
      }
    }
  }

  private getTtlMs(timeframe: string): number {
    if (timeframe === 'M1' || timeframe === 'M5') return 15_000;
    if (timeframe === 'M15' || timeframe === 'M30') return 30_000;
    return 60_000;
  }

  /**
   * Fetches REAL live OHLCV bars from Binance (Crypto) or Yahoo Finance (Forex/Gold)
   * Uses single-flight deduplication so concurrent requests share one upstream fetch.
   */
  public async getLiveCandles(symbol: string, timeframe: string): Promise<HistoricalDataset> {
    const sym = canonicalSymbolKey(symbol);
    const tf = timeframe.toUpperCase();
    const key = `${sym}_${tf}`;
    const existing = this.cache.get(key);
    const now = Date.now();
    const ttl = this.getTtlMs(tf);

    if (
      existing &&
      existing.source !== 'OFFLINE_SYNTHETIC_FALLBACK' &&
      now - existing.fetchedAt < ttl &&
      existing.candles.length >= 30
    ) {
      return this.buildDataset(sym, tf, existing.candles, existing.source, existing.fetchedAt);
    }

    const inFlight = this.inFlightFetches.get(key);
    if (inFlight) {
      return inFlight;
    }

    const promise = this.fetchLiveCandlesInternal(sym, tf, key, now).finally(() => {
      this.inFlightFetches.delete(key);
    });
    this.inFlightFetches.set(key, promise);
    return promise;
  }

  private async fetchLiveCandlesInternal(
    sym: string,
    tf: string,
    key: string,
    now: number
  ): Promise<HistoricalDataset> {
    let lastError: string | undefined;
    if (!process.env.VITEST) {
      // 1. Binance Real Klines for Crypto
      const binanceSym = BINANCE_SYMBOLS[sym];
      if (binanceSym) {
        const interval = BINANCE_INTERVAL_MAP[tf] || '1h';
        try {
          const r = await fetch(
            `https://api.binance.com/api/v3/klines?symbol=${binanceSym}&interval=${interval}&limit=250`,
            { signal: AbortSignal.timeout(3500) }
          );
          if (r.ok) {
            const raw = await r.json();
            if (Array.isArray(raw)) {
              const candles: Candle[] = raw
                .map((row: any[]) => ({
                  timestamp: Number(row[0]),
                  open: parseFloat(row[1]),
                  high: parseFloat(row[2]),
                  low: parseFloat(row[3]),
                  close: parseFloat(row[4]),
                  volume: parseFloat(row[5]),
                }))
                .filter(c => !isNaN(c.open) && !isNaN(c.close) && c.high >= c.low);

              const val = this.validateDataset(candles);
              if (val.isValid) {
                this.cache.set(key, { candles, fetchedAt: now, source: 'BINANCE_LIVE_OHLCV' });
                return this.buildDataset(sym, tf, candles, 'BINANCE_LIVE_OHLCV', now);
              }
            }
          } else {
            lastError = `BINANCE_HTTP_${r.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || 'BINANCE_FETCH_FAILED';
        }
      }

      // 2. Yahoo Finance Real Chart OHLCV for Forex & Gold
      const yahooSym = YAHOO_CHART_SYMBOLS[sym];
      if (yahooSym) {
        const cfg = PAIR_CONFIGS[sym] || PAIR_CONFIGS.EURUSD;
        const yCfg = YAHOO_INTERVAL_MAP[tf] || { interval: '1h', range: '1mo' };
        try {
          const r = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${yCfg.interval}&range=${yCfg.range}`,
            {
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(3500),
            }
          );
          if (r.ok) {
            const json = await r.json();
            const result = json?.chart?.result?.[0];
            const timestamps: number[] = result?.timestamp || [];
            const quote = result?.indicators?.quote?.[0] || {};
            const opens: Array<number | null> = quote.open || [];
            const highs: Array<number | null> = quote.high || [];
            const lows: Array<number | null> = quote.low || [];
            const closes: Array<number | null> = quote.close || [];
            const volumes: Array<number | null> = quote.volume || [];

            const rawCandles: Candle[] = [];
            for (let i = 0; i < timestamps.length; i++) {
              const o = opens[i];
              const h = highs[i];
              const l = lows[i];
              const c = closes[i];
              if (o == null || h == null || l == null || c == null || o <= 0 || c <= 0) continue;

              const open = parseFloat(o.toFixed(cfg.digits));
              const close = parseFloat(c.toFixed(cfg.digits));
              const high = parseFloat(Math.max(h, open, close).toFixed(cfg.digits));
              const low = parseFloat(Math.min(l, open, close).toFixed(cfg.digits));
              const ts = timestamps[i] * 1000;
              if (rawCandles.length > 0 && ts <= rawCandles[rawCandles.length - 1].timestamp) continue;

              rawCandles.push({
                timestamp: ts,
                open,
                high,
                low,
                close,
                volume: Math.max(100, Number(volumes[i] || 1000)),
              });
            }

            // Aggregate 1h bars into H4 cleanly when H4 is requested
            let finalCandles = rawCandles;
            if (tf === 'H4' && rawCandles.length >= 120) {
              const aggregated: Candle[] = [];
              for (let i = 0; i + 3 < rawCandles.length; i += 4) {
                const slice = rawCandles.slice(i, i + 4);
                aggregated.push({
                  timestamp: slice[0].timestamp,
                  open: slice[0].open,
                  high: Math.max(...slice.map(x => x.high)),
                  low: Math.min(...slice.map(x => x.low)),
                  close: slice[slice.length - 1].close,
                  volume: slice.reduce((acc, x) => acc + x.volume, 0),
                });
              }
              finalCandles = aggregated;
            }

            const sliced = finalCandles.slice(-260);
            const val = this.validateDataset(sliced);
            if (val.isValid) {
              this.cache.set(key, { candles: sliced, fetchedAt: now, source: 'YAHOO_FINANCE_OHLCV' });
              return this.buildDataset(sym, tf, sliced, 'YAHOO_FINANCE_OHLCV', now);
            }
          } else {
            lastError = `YAHOO_HTTP_${r.status}`;
          }
        } catch (err: any) {
          lastError = err?.message || 'YAHOO_FETCH_FAILED';
        }
      }
    }

    const fallback = this.getHistoricalData(sym, tf);
    return {
      ...fallback,
      stale: fallback.source === 'OFFLINE_SYNTHETIC_FALLBACK' || (fallback.fetchedAt ? now - fallback.fetchedAt > this.getTtlMs(tf) : true),
      lastError,
    };
  }

  private buildDataset(
    symbol: string,
    timeframe: string,
    candles: Candle[],
    source?: HistoricalDataset['source'],
    fetchedAt?: number
  ): HistoricalDataset {
    const validation = this.validateDataset(candles);
    return {
      symbol,
      timeframe,
      candles,
      startTime: candles[0]?.timestamp || 0,
      endTime: candles[candles.length - 1]?.timestamp || 0,
      barCount: candles.length,
      isValid: validation.isValid,
      validationError: validation.error,
      fetchedAt,
      source,
      stale: source === 'OFFLINE_SYNTHETIC_FALLBACK',
    };
  }

  /**
   * Validates dataset integrity according to quantitative finance standards.
   */
  public validateDataset(candles: Candle[]): { isValid: boolean; error?: string } {
    if (!candles || candles.length < 30) {
      return { isValid: false, error: 'INSUFFICIENT_DATA: Minimum 30 valid chronological bars required.' };
    }

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];

      if (isNaN(c.open) || isNaN(c.high) || isNaN(c.low) || isNaN(c.close) || isNaN(c.timestamp)) {
        return { isValid: false, error: `CORRUPT_DATA: NaN price detected at bar index ${i}` };
      }

      if (c.high < c.low) {
        return { isValid: false, error: `CORRUPT_DATA: High < Low at timestamp ${c.timestamp}` };
      }

      if (c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close)) {
        return { isValid: false, error: `CORRUPT_DATA: High/Low outside Open/Close range at timestamp ${c.timestamp}` };
      }

      if (i > 0 && c.timestamp <= candles[i - 1].timestamp) {
        return { isValid: false, error: `CHRONOLOGY_ERROR: Timestamps must be strictly monotonically increasing at bar ${i}` };
      }
    }

    return { isValid: true };
  }

  /**
   * Synchronous retrieval for backtestEngine / signalService (uses cached real OHLCV if already synced!)
   */
  public getHistoricalData(symbol: string, timeframe: string): HistoricalDataset {
    const sym = symbol.toUpperCase();
    const tf = timeframe.toUpperCase();
    const key = `${sym}_${tf}`;

    let entry = this.cache.get(key);
    if (!entry || entry.candles.length === 0) {
      const bars = this.generateInstitutionalHistoricalBars(sym, tf, 500);
      entry = { candles: bars, fetchedAt: 0, source: 'OFFLINE_SYNTHETIC_FALLBACK' };
      this.cache.set(key, entry);
    }

    return this.buildDataset(sym, tf, entry.candles, entry.source, entry.fetchedAt);
  }

  /**
   * Ingests external historical CSV or JSON bar data
   */
  public ingestHistoricalBars(symbol: string, timeframe: string, candles: Candle[]): { success: boolean; error?: string } {
    const validation = this.validateDataset(candles);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
    this.cache.set(key, { candles, fetchedAt: Date.now(), source: 'YAHOO_FINANCE_OHLCV' });
    return { success: true };
  }

  public needsWarmup(symbol?: string, timeframe = 'H1'): boolean {
    if (symbol) {
      const entry = this.cache.get(`${canonicalSymbolKey(symbol)}_${timeframe.toUpperCase()}`);
      return !entry || entry.source === 'OFFLINE_SYNTHETIC_FALLBACK';
    }
    return CORE_SIGNAL_SYMBOLS.some(sym => {
      const entry = this.cache.get(`${sym}_H1`);
      return !entry || entry.source === 'OFFLINE_SYNTHETIC_FALLBACK';
    });
  }

  public getSyncStatus(): {
    liveCount: number;
    fallbackCount: number;
    totalCoreDatasets: number;
    inProgress: boolean;
  } {
    let liveCount = 0;
    let fallbackCount = 0;
    for (const sym of CORE_SIGNAL_SYMBOLS) {
      for (const tf of CORE_SIGNAL_TIMEFRAMES) {
        const entry = this.cache.get(`${sym}_${tf}`);
        if (entry && entry.source !== 'OFFLINE_SYNTHETIC_FALLBACK') {
          liveCount++;
        } else {
          fallbackCount++;
        }
      }
    }
    return {
      liveCount,
      fallbackCount,
      totalCoreDatasets: CORE_SIGNAL_SYMBOLS.length * CORE_SIGNAL_TIMEFRAMES.length,
      inProgress: Boolean(this.warmupInFlight),
    };
  }

  public async warmUpCoreDatasets(): Promise<void> {
    if (process.env.VITEST) return;
    if (this.warmupInFlight) {
      return this.warmupInFlight;
    }

    this.warmupInFlight = (async () => {
      // Prioritize H1 first so signals & structure align immediately, then H4 and M15
      const tasks: Array<{ symbol: string; timeframe: string }> = [];
      for (const tf of CORE_SIGNAL_TIMEFRAMES) {
        for (const sym of CORE_SIGNAL_SYMBOLS) {
          tasks.push({ symbol: sym, timeframe: tf });
        }
      }

      const maxConcurrency = 3;
      let cursor = 0;
      const worker = async () => {
        while (cursor < tasks.length) {
          const item = tasks[cursor++];
          if (!item) break;
          await this.getLiveCandles(item.symbol, item.timeframe).catch(() => null);
        }
      };

      await Promise.all(Array.from({ length: maxConcurrency }, () => worker()));
    })().finally(() => {
      this.warmupInFlight = null;
    });

    return this.warmupInFlight;
  }

  public startBackgroundSync() {
    if (process.env.VITEST || this.syncTimer) return;
    // Trigger immediate async warmup without blocking constructor
    const bootTimer = setTimeout(() => {
      this.warmUpCoreDatasets().catch(() => {});
    }, 150);
    bootTimer.unref?.();

    // Refresh core OHLCV bars every 55s with bounded concurrency
    this.syncTimer = setInterval(() => {
      this.warmUpCoreDatasets().catch(() => {});
    }, 55_000);
    this.syncTimer.unref?.();
  }

  public stopBackgroundSync() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }
}

export const historicalDataRepository = new HistoricalDataRepository();
