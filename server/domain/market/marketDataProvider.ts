import { EventEmitter } from 'events';
import {
  MarketQuote,
  PairConfig,
  DataMode,
  FeedStatus,
  MarketDepth,
  MarketGatewayHealth,
  QuoteSourceClassification,
  ProviderHealthState,
} from './types';

export const PAIR_CONFIGS: Record<string, PairConfig> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    pipMultiplier: 10, // 0.10 = 1 pip
    digits: 2,
    contractSize: 100, // 100 oz per lot
    baseAsset: 'XAU',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 1.8,
    typicalDailyRangePips: 280,
    isForex: true,
  },
  EURUSD: {
    symbol: 'EURUSD',
    pipMultiplier: 10000, // 0.0001 = 1 pip
    digits: 5,
    contractSize: 100000,
    baseAsset: 'EUR',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 0.8,
    typicalDailyRangePips: 65,
    isForex: true,
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    pipMultiplier: 10000,
    digits: 5,
    contractSize: 100000,
    baseAsset: 'GBP',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 1.2,
    typicalDailyRangePips: 85,
    isForex: true,
  },
  USDJPY: {
    symbol: 'USDJPY',
    pipMultiplier: 100, // 0.01 = 1 pip
    digits: 3,
    contractSize: 100000,
    baseAsset: 'USD',
    quoteAsset: 'JPY',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 0.9,
    typicalDailyRangePips: 90,
    isForex: true,
  },
  AUDUSD: {
    symbol: 'AUDUSD',
    pipMultiplier: 10000,
    digits: 5,
    contractSize: 100000,
    baseAsset: 'AUD',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 1.0,
    typicalDailyRangePips: 55,
    isForex: true,
  },
  USDCAD: {
    symbol: 'USDCAD',
    pipMultiplier: 10000,
    digits: 5,
    contractSize: 100000,
    baseAsset: 'USD',
    quoteAsset: 'CAD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 1.3,
    typicalDailyRangePips: 60,
    isForex: true,
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    pipMultiplier: 1, // $1 = 1 pip
    digits: 2,
    contractSize: 1,
    baseAsset: 'BTC',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 50,
    lotStep: 0.01,
    baseSpreadPips: 12.0,
    typicalDailyRangePips: 2200,
    isForex: false,
  },
  ETHUSD: {
    symbol: 'ETHUSD',
    pipMultiplier: 10,
    digits: 2,
    contractSize: 10,
    baseAsset: 'ETH',
    quoteAsset: 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    baseSpreadPips: 1.5,
    typicalDailyRangePips: 120,
    isForex: false,
  },
  SOLUSD: {
    symbol: 'SOLUSD',
    pipMultiplier: 100,
    digits: 3,
    contractSize: 100,
    baseAsset: 'SOL',
    quoteAsset: 'USD',
    minLot: 0.1,
    maxLot: 500,
    lotStep: 0.1,
    baseSpreadPips: 2.0,
    typicalDailyRangePips: 15,
    isForex: false,
  },
};

const YAHOO_FX_SYMBOLS: Record<string, string> = {
  XAUUSD: 'GC=F',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'JPY=X',
  AUDUSD: 'AUDUSD=X',
  USDCAD: 'CAD=X',
};

export const FRESHNESS_THRESHOLDS_MS = {
  delayedAfterMs: 5000,
  staleAfterMs: 15000,
  disconnectedAfterMs: 45000,
} as const;

const CRYPTO_REST_POLL_MS = Math.max(3000, Number(process.env.CRYPTO_REST_POLL_MS || 5000));
const CRYPTO_WS_SUPPLEMENT_MS = Math.max(8000, Number(process.env.CRYPTO_WS_SUPPLEMENT_MS || 12000));
const FX_REF_POLL_MS = Math.max(5000, Number(process.env.FX_REF_POLL_MS || 10000));
const FX_ER_CACHE_MS = Math.max(30000, Number(process.env.FX_ER_CACHE_MS || 60000));
const PROVIDER_CIRCUIT_THRESHOLD = 3;
const MAX_PROVIDER_BACKOFF_MS = 120000;
const FX_FETCH_CONCURRENCY = 3;

export function canonicalSymbolKey(symbol: string): string {
  return String(symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeSymbolPair(symbol: string): string {
  const clean = canonicalSymbolKey(symbol);
  const cfg = PAIR_CONFIGS[clean];
  if (cfg) {
    return `${cfg.baseAsset}/${cfg.quoteAsset}`;
  }
  if (clean.length === 6) {
    return `${clean.slice(0, 3)}/${clean.slice(3, 6)}`;
  }
  return symbol.toUpperCase();
}

export function classifyDataSource(
  dataSource: NonNullable<MarketQuote['dataSource']>
): {
  sourceClassification: QuoteSourceClassification;
  isSyntheticSpread: boolean;
  isAuthoritativeExecutionPrice: boolean;
} {
  switch (dataSource) {
    case 'BROKER_STREAM':
    case 'OANDA_STREAM':
      return {
        sourceClassification: 'BROKER_BID_ASK',
        isSyntheticSpread: false,
        isAuthoritativeExecutionPrice: true,
      };
    case 'BINANCE_WS':
    case 'BINANCE_REST':
      return {
        sourceClassification: 'CRYPTO_EXCHANGE',
        isSyntheticSpread: false,
        isAuthoritativeExecutionPrice: true,
      };
    case 'YAHOO_FINANCE':
    case 'OPEN_ER_API':
    case 'GOLD_API':
      return {
        sourceClassification: 'AGGREGATED_REFERENCE',
        isSyntheticSpread: true,
        isAuthoritativeExecutionPrice: false,
      };
    case 'DEMO_BASELINE':
      return {
        sourceClassification: 'DEMO',
        isSyntheticSpread: true,
        isAuthoritativeExecutionPrice: false,
      };
    default:
      return {
        sourceClassification: 'AGGREGATED_REFERENCE',
        isSyntheticSpread: true,
        isAuthoritativeExecutionPrice: false,
      };
  }
}

export function validateIncomingTick(params: {
  symbol: string;
  bid: number;
  ask: number;
  previousMid?: number;
}): { valid: boolean; reason?: string } {
  const { symbol, bid, ask, previousMid } = params;
  const cfg = PAIR_CONFIGS[canonicalSymbolKey(symbol)];
  if (!cfg) {
    return { valid: false, reason: `UNSUPPORTED_SYMBOL:${symbol}` };
  }
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) {
    return { valid: false, reason: 'NON_FINITE_PRICE' };
  }
  if (bid <= 0 || ask <= 0) {
    return { valid: false, reason: 'NON_POSITIVE_PRICE' };
  }
  if (ask < bid) {
    return { valid: false, reason: 'CROSSED_SPREAD' };
  }
  const mid = (bid + ask) / 2;
  const spreadRatio = (ask - bid) / mid;
  if (spreadRatio > 0.05) {
    return { valid: false, reason: 'EXCESSIVE_SPREAD' };
  }
  if (previousMid && previousMid > 0) {
    const deltaRatio = Math.abs(mid - previousMid) / previousMid;
    if (deltaRatio > 0.25) {
      return { valid: false, reason: 'OUTLIER_SPIKE' };
    }
  }
  return { valid: true };
}

/**
 * Institutional Centralized Market Data Gateway
 * Strictly classifies BROKER_BID_ASK vs CRYPTO_EXCHANGE vs AGGREGATED_REFERENCE vs DEMO.
 * Enforces single-flight fetching, rate limits, circuit breakers, AbortController cancellation,
 * tick validation, deduplication, and freshness decay.
 */
export class InstitutionalMarketDataProvider extends EventEmitter {
  private liveQuotes = new Map<string, MarketQuote>();
  private demoQuotes = new Map<string, MarketQuote>();
  private sequenceCounters = new Map<string, number>();
  private providerHealth = new Map<string, ProviderHealthState>();
  private lastProviderAttemptMs = new Map<string, number>();
  private activeAbortControllers = new Set<AbortController>();

  private cryptoPollInterval: NodeJS.Timeout | null = null;
  private fxPollInterval: NodeJS.Timeout | null = null;
  private freshnessInterval: NodeJS.Timeout | null = null;
  private binanceWs: WebSocket | null = null;
  private binanceWsReconnectTimer: NodeJS.Timeout | null = null;
  private binanceWsWatchdogTimer: NodeJS.Timeout | null = null;
  private binanceWsReconnectAttempts = 0;

  private isCryptoWsConnected = false;
  private isCryptoLiveConnected = false;
  private brokerLiveFeedConnected = false;
  private lastCryptoTickMs = 0;
  private lastForexFetchMs = 0;

  private activeCryptoFetchPromise: Promise<void> | null = null;
  private activeForexFetchPromise: Promise<void> | null = null;
  private activeForceRefreshPromise: Promise<void> | null = null;

  private cachedErRates: { rates: Record<string, number>; fetchedAt: number } | null = null;
  private lastCryptoRestSyncMs = 0;
  private rejectedTicksCount = 0;
  private deduplicatedTicksCount = 0;
  private stopped = false;

  // Initial reference baselines ONLY for initial synchronous DEMO state before first sync
  private demoReferencePrices: Record<string, number> = {
    XAUUSD: 3584.20,
    EURUSD: 1.08500,
    GBPUSD: 1.26500,
    USDJPY: 151.500,
    AUDUSD: 0.65690,
    USDCAD: 1.38580,
    BTCUSD: 60690.00,
    ETHUSD: 2050.00,
    SOLUSD: 140.00,
  };

  constructor() {
    super();
    this.initializeProviderHealth();
    this.initializeQuotes();
    this.startFeedEngine();
  }

  private initializeProviderHealth() {
    const providers: Array<[string, QuoteSourceClassification, number]> = [
      ['BINANCE_WS', 'CRYPTO_EXCHANGE', 0],
      ['BINANCE_REST', 'CRYPTO_EXCHANGE', CRYPTO_REST_POLL_MS],
      ['YAHOO_FINANCE', 'AGGREGATED_REFERENCE', FX_REF_POLL_MS],
      ['OPEN_ER_API', 'AGGREGATED_REFERENCE', FX_ER_CACHE_MS],
      ['GOLD_API', 'AGGREGATED_REFERENCE', FX_REF_POLL_MS],
      ['BROKER_STREAM', 'BROKER_BID_ASK', 0],
    ];
    for (const [name, classification, rateLimitIntervalMs] of providers) {
      this.providerHealth.set(name, {
        name,
        classification,
        status: name === 'BROKER_STREAM' ? 'DISABLED' : 'HEALTHY',
        consecutiveFailures: 0,
        circuitOpenUntil: 0,
        lastSuccessAt: 0,
        lastFailureAt: 0,
        lastError: null,
        requestCount: 0,
        errorCount: 0,
        rateLimitIntervalMs,
      });
    }
  }

  public isProviderCircuitOpen(providerName: string, now: number = Date.now()): boolean {
    const state = this.providerHealth.get(providerName);
    if (!state) return false;
    if (state.circuitOpenUntil > now) {
      return true;
    }
    if (state.status === 'CIRCUIT_OPEN' && state.circuitOpenUntil <= now) {
      state.status = 'DEGRADED';
    }
    return false;
  }

  public canPollProvider(providerName: string, force = false, now: number = Date.now()): boolean {
    if (this.isProviderCircuitOpen(providerName, now)) {
      return false;
    }
    if (force) return true;
    const state = this.providerHealth.get(providerName);
    if (!state || state.rateLimitIntervalMs <= 0) return true;
    const lastAttempt = this.lastProviderAttemptMs.get(providerName) || 0;
    return now - lastAttempt >= state.rateLimitIntervalMs;
  }

  public recordProviderSuccess(providerName: string, now: number = Date.now()): void {
    const state = this.providerHealth.get(providerName);
    if (!state) return;
    state.status = 'HEALTHY';
    state.consecutiveFailures = 0;
    state.circuitOpenUntil = 0;
    state.lastSuccessAt = now;
    state.lastError = null;
  }

  public recordProviderFailure(providerName: string, errorMessage: string, now: number = Date.now()): void {
    const state = this.providerHealth.get(providerName);
    if (!state) return;
    state.consecutiveFailures += 1;
    state.errorCount += 1;
    state.lastFailureAt = now;
    state.lastError = errorMessage;

    if (state.consecutiveFailures >= PROVIDER_CIRCUIT_THRESHOLD) {
      const backoffMs = Math.min(
        MAX_PROVIDER_BACKOFF_MS,
        15000 * Math.pow(2, state.consecutiveFailures - PROVIDER_CIRCUIT_THRESHOLD)
      );
      state.status = 'CIRCUIT_OPEN';
      state.circuitOpenUntil = now + backoffMs;
    } else {
      state.status = 'DEGRADED';
    }
  }

  public getProviderHealth(providerName: string): ProviderHealthState | undefined {
    const state = this.providerHealth.get(providerName);
    return state ? { ...state } : undefined;
  }

  private async fetchWithManagedTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number
  ): Promise<Response> {
    const controller = new AbortController();
    this.activeAbortControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    timer.unref?.();
    try {
      return await fetch(url, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      this.activeAbortControllers.delete(controller);
    }
  }

  public isForexMarketOpen(): boolean {
    const now = new Date();
    const day = now.getUTCDay();
    const hour = now.getUTCHours();

    if (day === 5 && hour >= 22) return false;
    if (day === 6) return false;
    if (day === 0 && hour < 22) return false;
    return true;
  }

  private nextSequence(symbol: string): number {
    const next = (this.sequenceCounters.get(symbol) || 0) + 1;
    this.sequenceCounters.set(symbol, next);
    return next;
  }

  private initializeQuotes() {
    const now = Date.now();
    const isFxOpen = this.isForexMarketOpen();

    for (const [symbol, config] of Object.entries(PAIR_CONFIGS)) {
      const isForex = config.isForex;
      const initialFeedStatus: FeedStatus = isForex
        ? (!isFxOpen ? 'WEEKEND_CLOSED' : 'DATA_UNAVAILABLE')
        : 'DISCONNECTED';

      const unavailableDepth: MarketDepth = {
        status: 'UNAVAILABLE',
        bids: [],
        asks: [],
      };

      const normalizedSymbol = normalizeSymbolPair(symbol);

      this.liveQuotes.set(symbol, {
        symbol,
        normalizedSymbol,
        provider: 'NONE',
        broker: 'NONE',
        sourceClassification: isForex ? 'AGGREGATED_REFERENCE' : 'CRYPTO_EXCHANGE',
        isSyntheticSpread: false,
        isAuthoritativeExecutionPrice: false,
        bid: 0,
        ask: 0,
        mid: 0,
        lastPrice: 0,
        spread: 0,
        spreadPips: 0,
        high24h: 0,
        low24h: 0,
        change24h: 0,
        change24hPercent: 0,
        volume24h: 0,
        volume24hSource: 'NOT_AVAILABLE',
        timestamp: now,
        providerTimestamp: 0,
        receivedAt: now,
        dataAgeMs: -1,
        sequence: 0,
        dataMode: 'LIVE',
        feedStatus: initialFeedStatus,
        connectionStatus: 'DISCONNECTED',
        dataSource: 'NONE',
        depth: unavailableDepth,
        regime: isFxOpen ? 'Range / Consolidation' : 'Market Closed',
      });

      const demoMid = this.demoReferencePrices[symbol] || 1.0;
      const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
      const demoBid = parseFloat((demoMid - spreadUnits / 2).toFixed(config.digits));
      const demoAsk = parseFloat((demoMid + spreadUnits / 2).toFixed(config.digits));

      this.demoQuotes.set(symbol, {
        symbol,
        normalizedSymbol,
        provider: 'DEMO_ENGINE',
        broker: 'PAPER_SIMULATOR',
        sourceClassification: 'DEMO',
        isSyntheticSpread: true,
        isAuthoritativeExecutionPrice: false,
        bid: demoBid,
        ask: demoAsk,
        mid: demoMid,
        lastPrice: demoMid,
        spread: parseFloat((demoAsk - demoBid).toFixed(config.digits)),
        spreadPips: config.baseSpreadPips,
        high24h: parseFloat((demoMid * 1.005).toFixed(config.digits)),
        low24h: parseFloat((demoMid * 0.995).toFixed(config.digits)),
        change24h: 0,
        change24hPercent: 0,
        volume24h: 0,
        volume24hSource: 'NOT_AVAILABLE',
        timestamp: now,
        providerTimestamp: now,
        receivedAt: now,
        dataAgeMs: 0,
        sequence: 0,
        dataMode: 'DEMO',
        feedStatus: 'DEMO',
        connectionStatus: 'CONNECTED',
        dataSource: 'DEMO_BASELINE',
        depth: unavailableDepth,
        regime: 'Range / Consolidation',
      });
    }
  }

  private deriveRegime(changePercent: number, isOpen = true): MarketQuote['regime'] {
    if (!isOpen) return 'Market Closed';
    if (Math.abs(changePercent) >= 2.2) return 'High Volatility Spike';
    if (changePercent > 0.45) return 'Strong Bullish Trend';
    if (changePercent < -0.45) return 'Strong Bearish Trend';
    return 'Range / Consolidation';
  }

  /**
   * Evaluates tick staleness for all quotes and degrades feedStatus when no fresh ticks arrive.
   */
  public evaluateFreshness(now: number = Date.now()): boolean {
    let changed = false;
    const isFxOpen = this.isForexMarketOpen();

    for (const [symbol, quote] of this.liveQuotes.entries()) {
      const cfg = PAIR_CONFIGS[symbol];
      if (!cfg) continue;

      if (cfg.isForex && !isFxOpen) {
        if (quote.feedStatus !== 'WEEKEND_CLOSED') {
          quote.feedStatus = 'WEEKEND_CLOSED';
          quote.regime = 'Market Closed';
          quote.connectionStatus = 'DISCONNECTED';
          quote.isAuthoritativeExecutionPrice = false;
          changed = true;
        }
        continue;
      }

      if (quote.bid <= 0 || quote.ask <= 0) {
        continue;
      }

      const lastUpdate = quote.receivedAt || quote.timestamp;
      const ageMs = Math.max(0, now - lastUpdate);
      quote.dataAgeMs = ageMs;

      if (
        quote.feedStatus === 'LIVE' ||
        quote.feedStatus === 'DELAYED' ||
        quote.feedStatus === 'STALE' ||
        quote.feedStatus === 'REFERENCE_DATA'
      ) {
        const isRef = quote.sourceClassification === 'AGGREGATED_REFERENCE';
        let nextStatus: FeedStatus = isRef ? 'REFERENCE_DATA' : 'LIVE';
        let nextConn: MarketQuote['connectionStatus'] = 'CONNECTED';

        if (ageMs > FRESHNESS_THRESHOLDS_MS.disconnectedAfterMs) {
          nextStatus = 'DISCONNECTED';
          nextConn = 'DISCONNECTED';
          if (quote.isAuthoritativeExecutionPrice) {
            quote.isAuthoritativeExecutionPrice = false;
            changed = true;
          }
        } else if (ageMs > FRESHNESS_THRESHOLDS_MS.staleAfterMs) {
          nextStatus = 'STALE';
          nextConn = 'DEGRADED';
          if (quote.isAuthoritativeExecutionPrice) {
            quote.isAuthoritativeExecutionPrice = false;
            changed = true;
          }
        } else if (!isRef && ageMs > FRESHNESS_THRESHOLDS_MS.delayedAfterMs) {
          nextStatus = 'DELAYED';
          nextConn = 'DEGRADED';
        }

        if (quote.feedStatus !== nextStatus || quote.connectionStatus !== nextConn) {
          quote.feedStatus = nextStatus;
          quote.connectionStatus = nextConn;
          changed = true;
        }
      }
    }

    if (changed) {
      this.emit('quoteBatch', { timestamp: now });
    }
    return changed;
  }

  /**
   * Canonical ingestion path with strict classification, validation, deduplication, and sequence numbering.
   */
  public ingestValidatedTick(params: {
    symbol: string;
    bid: number;
    ask: number;
    mid?: number;
    lastPrice?: number;
    high24h?: number;
    low24h?: number;
    change24h?: number;
    change24hPercent?: number;
    volume24h?: number;
    volume24hSource?: MarketQuote['volume24hSource'];
    provider: string;
    broker?: string;
    dataSource: NonNullable<MarketQuote['dataSource']>;
    sourceClassification?: QuoteSourceClassification;
    isSyntheticSpread?: boolean;
    isAuthoritativeExecutionPrice?: boolean;
    depth?: MarketDepth;
    providerTimestamp?: number;
    regime?: MarketQuote['regime'];
  }): MarketQuote | null {
    const symbol = canonicalSymbolKey(params.symbol);
    const config = PAIR_CONFIGS[symbol];
    if (!config) {
      this.rejectedTicksCount++;
      return null;
    }

    const existing = this.liveQuotes.get(symbol);
    const roundedBid = parseFloat(params.bid.toFixed(config.digits));
    const roundedAsk = parseFloat(params.ask.toFixed(config.digits));

    const check = validateIncomingTick({
      symbol,
      bid: roundedBid,
      ask: roundedAsk,
      previousMid: existing && existing.mid > 0 ? existing.mid : undefined,
    });

    if (!check.valid) {
      this.rejectedTicksCount++;
      return null;
    }

    const now = Date.now();
    const derivedClass = classifyDataSource(params.dataSource);
    const sourceClassification = params.sourceClassification || derivedClass.sourceClassification;
    const isSyntheticSpread =
      typeof params.isSyntheticSpread === 'boolean'
        ? params.isSyntheticSpread
        : sourceClassification === 'AGGREGATED_REFERENCE' || sourceClassification === 'DEMO' || sourceClassification === 'SIMULATED';
    const isAuthoritativeExecutionPrice =
      typeof params.isAuthoritativeExecutionPrice === 'boolean'
        ? params.isAuthoritativeExecutionPrice
        : !isSyntheticSpread && (sourceClassification === 'BROKER_BID_ASK' || sourceClassification === 'CRYPTO_EXCHANGE');

    const expectedFeedStatus: FeedStatus =
      sourceClassification === 'AGGREGATED_REFERENCE'
        ? 'REFERENCE_DATA'
        : sourceClassification === 'DEMO'
        ? 'DEMO'
        : sourceClassification === 'SIMULATED'
        ? 'SIMULATED'
        : 'LIVE';

    const rawMid = params.mid && Number.isFinite(params.mid) ? params.mid : (roundedBid + roundedAsk) / 2;
    const mid = parseFloat(rawMid.toFixed(config.digits));
    const lastPrice = parseFloat((params.lastPrice && Number.isFinite(params.lastPrice) ? params.lastPrice : mid).toFixed(config.digits));
    const spread = parseFloat((roundedAsk - roundedBid).toFixed(config.digits));
    const spreadPips = parseFloat(Math.max(0.1, (roundedAsk - roundedBid) * config.pipMultiplier).toFixed(1));
    const providerTimestamp = params.providerTimestamp || now;

    // Reject stale out-of-order ticks from the same provider
    if (
      existing &&
      existing.provider === params.provider &&
      params.providerTimestamp &&
      existing.providerTimestamp &&
      params.providerTimestamp < existing.providerTimestamp
    ) {
      this.rejectedTicksCount++;
      return null;
    }

    // Deduplicate identical consecutive ticks arriving within 800ms
    if (
      existing &&
      existing.feedStatus === expectedFeedStatus &&
      existing.bid === roundedBid &&
      existing.ask === roundedAsk &&
      existing.dataSource === params.dataSource &&
      now - (existing.receivedAt || existing.timestamp) < 800
    ) {
      this.deduplicatedTicksCount++;
      existing.receivedAt = now;
      existing.providerTimestamp = providerTimestamp;
      existing.timestamp = providerTimestamp;
      existing.dataAgeMs = 0;
      return existing;
    }

    const sequence = this.nextSequence(symbol);
    const changePct = Number.isFinite(params.change24hPercent) ? Number(params.change24hPercent) : existing?.change24hPercent || 0;
    const regime = params.regime || this.deriveRegime(changePct, true);
    const depth = params.depth || existing?.depth || { status: 'UNAVAILABLE', bids: [], asks: [] };

    const updated: MarketQuote = {
      symbol,
      normalizedSymbol: normalizeSymbolPair(symbol),
      provider: params.provider,
      broker: params.broker || (sourceClassification === 'AGGREGATED_REFERENCE' ? 'REFERENCE_AGGREGATOR' : 'DIRECT_FEED'),
      sourceClassification,
      isSyntheticSpread,
      isAuthoritativeExecutionPrice,
      bid: roundedBid,
      ask: roundedAsk,
      mid,
      lastPrice,
      spread,
      spreadPips,
      high24h: parseFloat(Math.max(params.high24h || existing?.high24h || mid, roundedAsk).toFixed(config.digits)),
      low24h: parseFloat(
        Math.min(
          params.low24h && params.low24h > 0 ? params.low24h : existing?.low24h && existing.low24h > 0 ? existing.low24h : roundedBid,
          roundedBid
        ).toFixed(config.digits)
      ),
      change24h: Number.isFinite(params.change24h) ? Number(params.change24h) : existing?.change24h || 0,
      change24hPercent: changePct,
      volume24h: Number.isFinite(params.volume24h) ? Number(params.volume24h) : existing?.volume24h || 0,
      volume24hSource: params.volume24hSource || existing?.volume24hSource || 'NOT_AVAILABLE',
      timestamp: providerTimestamp,
      providerTimestamp,
      receivedAt: now,
      dataAgeMs: 0,
      sequence,
      dataMode: 'LIVE',
      feedStatus: expectedFeedStatus,
      connectionStatus: 'CONNECTED',
      dataSource: params.dataSource,
      depth,
      regime,
    };

    this.liveQuotes.set(symbol, updated);
    this.demoQuotes.set(symbol, {
      ...updated,
      dataMode: 'DEMO',
      feedStatus: 'DEMO',
      sourceClassification: 'DEMO',
      isAuthoritativeExecutionPrice: false,
    });

    if (config.isForex) {
      this.lastForexFetchMs = now;
    } else {
      this.lastCryptoTickMs = now;
    }

    this.emit('quote', updated);
    return updated;
  }

  /**
   * Deduplicated force refresh for foreground resume / network recovery / manual refresh
   */
  public async forceRefresh(): Promise<void> {
    if (this.activeForceRefreshPromise) {
      return this.activeForceRefreshPromise;
    }
    this.activeForceRefreshPromise = (async () => {
      try {
        await Promise.allSettled([
          this.fetchExternalLiveCryptoQuotes(true),
          this.fetchExternalLiveForexAndGoldQuotes(true),
        ]);
        this.evaluateFreshness(Date.now());
      } finally {
        this.activeForceRefreshPromise = null;
      }
    })();
    return this.activeForceRefreshPromise;
  }

  /**
   * Single-flight Crypto Spot Exchange REST fetcher (Binance Spot API) with circuit breaker
   */
  private async fetchExternalLiveCryptoQuotes(force = false): Promise<void> {
    if (this.stopped) return;
    if (this.activeCryptoFetchPromise) {
      return this.activeCryptoFetchPromise;
    }

    const now = Date.now();
    if (!force && this.isCryptoWsConnected && now - this.lastCryptoRestSyncMs < CRYPTO_WS_SUPPLEMENT_MS) {
      return;
    }
    if (!this.canPollProvider('BINANCE_REST', force, now)) {
      return;
    }

    this.activeCryptoFetchPromise = (async () => {
      this.lastCryptoRestSyncMs = now;
      this.lastProviderAttemptMs.set('BINANCE_REST', now);
      const pState = this.providerHealth.get('BINANCE_REST');
      if (pState) pState.requestCount += 1;

      try {
        const tickerPromise = this.fetchWithManagedTimeout(
          'https://api.binance.com/api/v3/ticker/24hr?symbols=["BTCUSDT","ETHUSDT","SOLUSDT"]',
          {
            headers: { 'User-Agent': 'ForexAI-InstitutionalEngine/3.0' },
            cache: 'no-store',
          },
          3000
        );

        const [tickerRes, btcDepthRes, ethDepthRes, solDepthRes] = this.isCryptoWsConnected
          ? [await tickerPromise, null, null, null]
          : await Promise.all([
              tickerPromise,
              this.fetchWithManagedTimeout('https://api.binance.com/api/v3/depth?symbol=BTCUSDT&limit=8', { cache: 'no-store' }, 2500).catch(() => null),
              this.fetchWithManagedTimeout('https://api.binance.com/api/v3/depth?symbol=ETHUSDT&limit=8', { cache: 'no-store' }, 2500).catch(() => null),
              this.fetchWithManagedTimeout('https://api.binance.com/api/v3/depth?symbol=SOLUSDT&limit=8', { cache: 'no-store' }, 2500).catch(() => null),
            ]);

        if (!tickerRes.ok) {
          this.recordProviderFailure('BINANCE_REST', `HTTP_${tickerRes.status}`);
          if (!this.isCryptoWsConnected) {
            this.isCryptoLiveConnected = false;
            this.markCryptoDisconnected();
          }
          return;
        }

        const depthMap = new Map<string, MarketDepth>();
        if (!this.isCryptoWsConnected) {
          const depthResponses: Array<[string, Response | null]> = [
            ['BTCUSD', btcDepthRes],
            ['ETHUSD', ethDepthRes],
            ['SOLUSD', solDepthRes],
          ];

          await Promise.all(
            depthResponses.map(async ([sym, res]) => {
              if (res && res.ok) {
                try {
                  const d = await res.json();
                  if (Array.isArray(d?.bids) && Array.isArray(d?.asks)) {
                    depthMap.set(sym, {
                      status: 'AVAILABLE',
                      bids: d.bids.slice(0, 6).map(([p, v]: [string, string]) => ({
                        price: parseFloat(p),
                        volume: parseFloat(parseFloat(v).toFixed(3)),
                      })),
                      asks: d.asks.slice(0, 6).map(([p, v]: [string, string]) => ({
                        price: parseFloat(p),
                        volume: parseFloat(parseFloat(v).toFixed(3)),
                      })),
                    });
                  }
                } catch {
                  // Ignore malformed depth
                }
              }
            })
          );
        }

        const data = await tickerRes.json();
        if (Array.isArray(data)) {
          this.isCryptoLiveConnected = true;
          this.recordProviderSuccess('BINANCE_REST');
          let updatedAny = false;

          for (const item of data) {
            const sym = item.symbol === 'BTCUSDT' ? 'BTCUSD' : item.symbol === 'ETHUSDT' ? 'ETHUSD' : 'SOLUSD';
            const existing = this.liveQuotes.get(sym);
            const bidPrice = parseFloat(item.bidPrice) || parseFloat(item.lastPrice);
            const askPrice = parseFloat(item.askPrice) || parseFloat(item.lastPrice);
            const lastPrice = parseFloat(item.lastPrice);
            const high = parseFloat(item.highPrice);
            const low = parseFloat(item.lowPrice);
            const change = parseFloat(item.priceChange);
            const changePercent = parseFloat(item.priceChangePercent);
            const volume = parseFloat(item.volume);

            if (Number.isFinite(lastPrice) && lastPrice > 0) {
              const bid = this.isCryptoWsConnected && existing?.bid ? existing.bid : bidPrice;
              const ask = this.isCryptoWsConnected && existing?.ask ? existing.ask : askPrice;
              const ingested = this.ingestValidatedTick({
                symbol: sym,
                bid,
                ask,
                lastPrice,
                high24h: high,
                low24h: low,
                change24h: change,
                change24hPercent: changePercent,
                volume24h: volume,
                volume24hSource: 'AGGREGATED_VOLUME',
                provider: 'BINANCE_SPOT',
                broker: 'BINANCE_ECN',
                dataSource: this.isCryptoWsConnected ? 'BINANCE_WS' : 'BINANCE_REST',
                sourceClassification: 'CRYPTO_EXCHANGE',
                isSyntheticSpread: false,
                isAuthoritativeExecutionPrice: true,
                depth: depthMap.get(sym) || existing?.depth,
                providerTimestamp: Number(item.closeTime) || Date.now(),
              });
              if (ingested) updatedAny = true;
            }
          }
          if (updatedAny) {
            this.emit('quoteBatch', { timestamp: Date.now() });
          }
        }
      } catch (err: any) {
        this.recordProviderFailure('BINANCE_REST', err?.message || 'FETCH_ERROR');
        if (!this.isCryptoWsConnected) {
          this.isCryptoLiveConnected = false;
          this.markCryptoDisconnected();
        }
      } finally {
        this.activeCryptoFetchPromise = null;
      }
    })();

    return this.activeCryptoFetchPromise;
  }

  /**
   * Single-flight bounded-concurrency fetcher for Forex/Gold Reference Providers.
   * Explicitly classifies aggregated external mid-prices as AGGREGATED_REFERENCE / REFERENCE_DATA
   * with isSyntheticSpread=true and isAuthoritativeExecutionPrice=false.
   */
  private async fetchExternalLiveForexAndGoldQuotes(force = false): Promise<void> {
    if (this.stopped || this.brokerLiveFeedConnected) return;
    if (this.activeForexFetchPromise) {
      return this.activeForexFetchPromise;
    }

    const isFxOpen = this.isForexMarketOpen();
    const now = Date.now();

    if (!isFxOpen) {
      for (const sym of Object.keys(YAHOO_FX_SYMBOLS)) {
        const live = this.liveQuotes.get(sym);
        if (live) {
          live.feedStatus = 'WEEKEND_CLOSED';
          live.connectionStatus = 'DISCONNECTED';
          live.regime = 'Market Closed';
          live.volume24hSource = 'NOT_AVAILABLE';
          live.isAuthoritativeExecutionPrice = false;
        }
      }
      return;
    }

    const canYahoo = this.canPollProvider('YAHOO_FINANCE', force, now);
    const canGold = this.canPollProvider('GOLD_API', force, now);
    const shouldRefreshEr =
      (!this.cachedErRates || now - this.cachedErRates.fetchedAt > FX_ER_CACHE_MS) &&
      this.canPollProvider('OPEN_ER_API', force, now);

    if (!canYahoo && !canGold && !shouldRefreshEr) {
      return;
    }

    this.activeForexFetchPromise = (async () => {
      try {
        const symbols = Object.entries(YAHOO_FX_SYMBOLS);
        const yahooResults: Array<{ sym: string; meta: any } | null> = [];

        if (canYahoo) {
          this.lastProviderAttemptMs.set('YAHOO_FINANCE', now);
          const yahooState = this.providerHealth.get('YAHOO_FINANCE');
          if (yahooState) yahooState.requestCount += 1;

          // Bounded concurrency batching instead of unbounded fanout
          for (let i = 0; i < symbols.length; i += FX_FETCH_CONCURRENCY) {
            const batch = symbols.slice(i, i + FX_FETCH_CONCURRENCY);
            const batchResults = await Promise.all(
              batch.map(async ([sym, yahooSym]) => {
                try {
                  const r = await this.fetchWithManagedTimeout(
                    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1m&range=1d`,
                    { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store' },
                    2500
                  );
                  if (!r.ok) return null;
                  const json = await r.json();
                  const meta = json?.chart?.result?.[0]?.meta;
                  if (!meta || typeof meta.regularMarketPrice !== 'number' || meta.regularMarketPrice <= 0) {
                    return null;
                  }
                  return { sym, meta };
                } catch {
                  return null;
                }
              })
            );
            yahooResults.push(...batchResults);
          }

          if (yahooResults.some(Boolean)) {
            this.recordProviderSuccess('YAHOO_FINANCE');
          } else {
            this.recordProviderFailure('YAHOO_FINANCE', 'NO_VALID_QUOTES');
          }
        }

        const [erRes, goldRes] = await Promise.all([
          shouldRefreshEr
            ? (() => {
                this.lastProviderAttemptMs.set('OPEN_ER_API', now);
                const s = this.providerHealth.get('OPEN_ER_API');
                if (s) s.requestCount += 1;
                return this.fetchWithManagedTimeout('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' }, 2500)
                  .then(r => (r.ok ? r.json() : null))
                  .catch(() => null);
              })()
            : Promise.resolve(null),
          canGold
            ? (() => {
                this.lastProviderAttemptMs.set('GOLD_API', now);
                const s = this.providerHealth.get('GOLD_API');
                if (s) s.requestCount += 1;
                return this.fetchWithManagedTimeout('https://api.gold-api.com/price/XAU', { cache: 'no-store' }, 2500)
                  .then(r => (r.ok ? r.json() : null))
                  .catch(() => null);
              })()
            : Promise.resolve(null),
        ]);

        if (shouldRefreshEr) {
          if (erRes?.rates) {
            this.cachedErRates = { rates: erRes.rates, fetchedAt: now };
            this.recordProviderSuccess('OPEN_ER_API');
          } else {
            this.recordProviderFailure('OPEN_ER_API', 'OPEN_ER_FETCH_FAILED');
          }
        }

        if (canGold) {
          if (typeof goldRes?.price === 'number' && goldRes.price > 0) {
            this.recordProviderSuccess('GOLD_API');
          } else {
            this.recordProviderFailure('GOLD_API', 'GOLD_API_FETCH_FAILED');
          }
        }

        let updatedAny = false;

        for (const entry of yahooResults) {
          if (!entry) continue;
          const { sym, meta } = entry;
          const config = PAIR_CONFIGS[sym];
          if (!config) continue;

          // If a real broker stream started while fetch was in flight, never overwrite broker quote with reference data
          const currentLive = this.liveQuotes.get(sym);
          if (currentLive?.sourceClassification === 'BROKER_BID_ASK' && currentLive.feedStatus === 'LIVE') {
            continue;
          }

          let mid = Number(meta.regularMarketPrice);
          let source: NonNullable<MarketQuote['dataSource']> = 'YAHOO_FINANCE';
          if (sym === 'XAUUSD' && typeof goldRes?.price === 'number' && goldRes.price > 0) {
            mid = Number(goldRes.price);
            source = 'GOLD_API';
          }

          const prevClose = Number(meta.chartPreviousClose || meta.previousClose || mid);
          const high24h = Number(meta.regularMarketDayHigh || Math.max(mid, prevClose));
          const low24h = Number(meta.regularMarketDayLow || Math.min(mid, prevClose));
          const change24h = parseFloat((mid - prevClose).toFixed(config.digits));
          const change24hPercent = prevClose > 0 ? parseFloat((((mid - prevClose) / prevClose) * 100).toFixed(2)) : 0;
          const providerTs = typeof meta.regularMarketTime === 'number' ? meta.regularMarketTime * 1000 : now;

          this.applyAggregatedReferenceForexQuote(sym, mid, high24h, low24h, change24h, change24hPercent, providerTs, source);
          updatedAny = true;
        }

        // Failover fill via Open-ER API when Yahoo failed or is missing symbols
        const rates = this.cachedErRates?.rates;
        if (rates) {
          const erFallbacks: Array<[string, number | undefined]> = [
            ['EURUSD', rates.EUR ? 1 / rates.EUR : undefined],
            ['GBPUSD', rates.GBP ? 1 / rates.GBP : undefined],
            ['AUDUSD', rates.AUD ? 1 / rates.AUD : undefined],
            ['USDJPY', rates.JPY],
            ['USDCAD', rates.CAD],
          ];
          for (const [sym, rate] of erFallbacks) {
            const existing = this.liveQuotes.get(sym);
            if (existing?.sourceClassification === 'BROKER_BID_ASK' && existing.feedStatus === 'LIVE') continue;
            if (rate && rate > 0 && (!existing || existing.bid <= 0 || now - (existing.receivedAt || existing.timestamp) > FX_REF_POLL_MS)) {
              this.applyAggregatedReferenceForexQuote(
                sym,
                rate,
                existing?.high24h || rate,
                existing?.low24h || rate,
                existing?.change24h || 0,
                existing?.change24hPercent || 0,
                now,
                'OPEN_ER_API'
              );
              updatedAny = true;
            }
          }
        }

        if (typeof goldRes?.price === 'number' && goldRes.price > 0) {
          const p = Number(goldRes.price);
          const existingGold = this.liveQuotes.get('XAUUSD');
          if (!(existingGold?.sourceClassification === 'BROKER_BID_ASK' && existingGold.feedStatus === 'LIVE')) {
            this.applyAggregatedReferenceForexQuote(
              'XAUUSD',
              p,
              existingGold?.high24h || p,
              existingGold?.low24h || p,
              existingGold?.change24h || 0,
              existingGold?.change24hPercent || 0,
              now,
              'GOLD_API'
            );
            updatedAny = true;
          }
        }

        if (updatedAny) {
          this.emit('quoteBatch', { timestamp: Date.now() });
        }
      } catch (err: any) {
        this.recordProviderFailure('YAHOO_FINANCE', err?.message || 'FOREX_REF_ERROR');
      } finally {
        this.activeForexFetchPromise = null;
      }
    })();

    return this.activeForexFetchPromise;
  }

  /**
   * Ingests aggregated reference mid prices.
   * Explicitly tags quote as AGGREGATED_REFERENCE / REFERENCE_DATA with synthetic spread warning
   * and blocks it from masquerading as an authoritative broker live execution quote.
   */
  public applyAggregatedReferenceForexQuote(
    symbol: string,
    midPrice: number,
    high24h: number,
    low24h: number,
    change24h: number,
    change24hPercent: number,
    timestamp: number,
    dataSource: 'YAHOO_FINANCE' | 'OPEN_ER_API' | 'GOLD_API'
  ) {
    const config = PAIR_CONFIGS[symbol];
    if (!config || midPrice <= 0) return;

    const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
    const mid = parseFloat(midPrice.toFixed(config.digits));
    const bid = parseFloat((mid - spreadUnits / 2).toFixed(config.digits));
    const ask = parseFloat((mid + spreadUnits / 2).toFixed(config.digits));

    return this.ingestValidatedTick({
      symbol,
      bid,
      ask,
      mid,
      lastPrice: mid,
      high24h,
      low24h,
      change24h,
      change24hPercent,
      volume24h: 0,
      volume24hSource: 'NOT_AVAILABLE',
      provider: dataSource === 'GOLD_API' ? 'GOLD_API' : dataSource === 'OPEN_ER_API' ? 'OPEN_ER' : 'YAHOO_FINANCE',
      broker: 'REFERENCE_PRICE_FEED',
      dataSource,
      sourceClassification: 'AGGREGATED_REFERENCE',
      isSyntheticSpread: true,
      isAuthoritativeExecutionPrice: false,
      providerTimestamp: timestamp,
    });
  }

  private markCryptoDisconnected() {
    const cryptoSymbols = ['BTCUSD', 'ETHUSD', 'SOLUSD'];
    const now = Date.now();
    let changed = false;
    for (const sym of cryptoSymbols) {
      const existing = this.liveQuotes.get(sym);
      if (existing) {
        if (existing.feedStatus !== 'DISCONNECTED' || existing.isAuthoritativeExecutionPrice) {
          changed = true;
        }
        existing.feedStatus = 'DISCONNECTED';
        existing.connectionStatus = 'DISCONNECTED';
        existing.volume24hSource = 'NOT_AVAILABLE';
        existing.isAuthoritativeExecutionPrice = false;
        existing.timestamp = now;
      }
    }
    if (changed) {
      this.emit('quoteBatch', { timestamp: now });
    }
  }

  /**
   * Updates real live Forex/CFD quote from an authenticated broker adapter stream (e.g. OANDA/MT5/FIX)
   */
  public updateBrokerLiveQuote(quote: Partial<MarketQuote> & { symbol: string; bid: number; ask: number }) {
    const symbol = canonicalSymbolKey(quote.symbol);
    const config = PAIR_CONFIGS[symbol];
    if (!config) return;

    this.brokerLiveFeedConnected = true;
    this.recordProviderSuccess('BROKER_STREAM');
    const ingested = this.ingestValidatedTick({
      symbol,
      bid: quote.bid,
      ask: quote.ask,
      high24h: quote.high24h,
      low24h: quote.low24h,
      change24h: quote.change24h,
      change24hPercent: quote.change24hPercent,
      volume24h: quote.volume24h,
      volume24hSource: quote.volume24h ? 'BROKER_VOLUME' : 'NOT_AVAILABLE',
      provider: quote.provider || 'BROKER_FIX_BRIDGE',
      broker: quote.broker || 'MT5_ECN_BRIDGE',
      dataSource: quote.dataSource || 'BROKER_STREAM',
      sourceClassification: 'BROKER_BID_ASK',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
      depth: quote.depth,
      regime: quote.regime,
      providerTimestamp: quote.providerTimestamp || quote.timestamp || Date.now(),
    });

    if (ingested) {
      this.emit('quoteBatch', { timestamp: Date.now() });
    }
  }

  private clearBinanceTimers() {
    if (this.binanceWsReconnectTimer) {
      clearTimeout(this.binanceWsReconnectTimer);
      this.binanceWsReconnectTimer = null;
    }
    if (this.binanceWsWatchdogTimer) {
      clearInterval(this.binanceWsWatchdogTimer);
      this.binanceWsWatchdogTimer = null;
    }
  }

  private startBinanceWebSocketStream() {
    if (this.stopped || typeof WebSocket === 'undefined') return;
    let reconnectScheduled = false;

    const scheduleReconnect = (reason = 'WS_CLOSED') => {
      if (this.stopped || reconnectScheduled) return;
      reconnectScheduled = true;
      this.isCryptoWsConnected = false;
      this.recordProviderFailure('BINANCE_WS', reason);
      this.clearBinanceTimers();
      this.binanceWsReconnectAttempts = Math.min(this.binanceWsReconnectAttempts + 1, 8);
      const baseDelay = Math.min(30000, 1000 * Math.pow(2, this.binanceWsReconnectAttempts - 1));
      const jitter = Math.floor(Math.random() * 500);
      this.binanceWsReconnectTimer = setTimeout(() => {
        this.startBinanceWebSocketStream();
      }, baseDelay + jitter);
      this.binanceWsReconnectTimer.unref?.();
    };

    try {
      this.clearBinanceTimers();
      if (this.binanceWs) {
        try {
          this.binanceWs.onopen = null;
          this.binanceWs.onmessage = null;
          this.binanceWs.onerror = null;
          this.binanceWs.onclose = null;
          this.binanceWs.close();
        } catch {
          // ignore close error
        }
        this.binanceWs = null;
      }

      const streamUrl =
        'wss://stream.binance.com:9443/stream?streams=btcusdt@bookTicker/ethusdt@bookTicker/solusdt@bookTicker/btcusdt@depth10@100ms/ethusdt@depth10@100ms/solusdt@depth10@100ms';
      const ws = new WebSocket(streamUrl);
      this.binanceWs = ws;

      ws.onopen = () => {
        this.isCryptoWsConnected = true;
        this.isCryptoLiveConnected = true;
        this.binanceWsReconnectAttempts = 0;
        this.lastCryptoTickMs = Date.now();
        this.recordProviderSuccess('BINANCE_WS');

        this.binanceWsWatchdogTimer = setInterval(() => {
          if (this.stopped) return;
          if (this.isCryptoWsConnected && Date.now() - this.lastCryptoTickMs > 15000) {
            try {
              ws.close();
            } catch {
              scheduleReconnect('WS_IDLE_TIMEOUT');
            }
          }
        }, 5000);
        this.binanceWsWatchdogTimer.unref?.();
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(String(event.data));
          const streamName: string = msg?.stream || '';
          const payload = msg?.data;
          if (!streamName || !payload) return;

          const rawSym = streamName.split('@')[0]?.toUpperCase();
          const sym = rawSym === 'BTCUSDT' ? 'BTCUSD' : rawSym === 'ETHUSDT' ? 'ETHUSD' : rawSym === 'SOLUSDT' ? 'SOLUSD' : null;
          if (!sym) return;

          const existing = this.liveQuotes.get(sym);

          if (streamName.endsWith('@bookTicker')) {
            const bid = parseFloat(payload.b);
            const ask = parseFloat(payload.a);
            if (Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0) {
              const mid = (bid + ask) / 2;
              const ingested = this.ingestValidatedTick({
                symbol: sym,
                bid,
                ask,
                mid,
                lastPrice: mid,
                high24h: existing?.high24h || mid,
                low24h: existing?.low24h || mid,
                change24h: existing?.change24h || 0,
                change24hPercent: existing?.change24hPercent || 0,
                volume24h: existing?.volume24h || 0,
                volume24hSource: 'AGGREGATED_VOLUME',
                provider: 'BINANCE_SPOT',
                broker: 'BINANCE_ECN',
                dataSource: 'BINANCE_WS',
                sourceClassification: 'CRYPTO_EXCHANGE',
                isSyntheticSpread: false,
                isAuthoritativeExecutionPrice: true,
                depth: existing?.depth,
              });
              if (ingested) {
                this.emit('quoteBatch', { timestamp: Date.now() });
              }
            }
          } else if (streamName.includes('@depth10') && Array.isArray(payload.bids) && Array.isArray(payload.asks)) {
            const realDepth: MarketDepth = {
              status: 'AVAILABLE',
              bids: payload.bids.slice(0, 6).map(([p, v]: [string, string]) => ({
                price: parseFloat(p),
                volume: parseFloat(parseFloat(v).toFixed(3)),
              })),
              asks: payload.asks.slice(0, 6).map(([p, v]: [string, string]) => ({
                price: parseFloat(p),
                volume: parseFloat(parseFloat(v).toFixed(3)),
              })),
            };
            if (existing) {
              existing.depth = realDepth;
              existing.receivedAt = Date.now();
              existing.timestamp = existing.receivedAt;
              this.lastCryptoTickMs = existing.receivedAt;
              const demo = this.demoQuotes.get(sym);
              if (demo) {
                demo.depth = realDepth;
                demo.receivedAt = existing.receivedAt;
                demo.timestamp = existing.receivedAt;
              }
              this.emit('quoteBatch', { timestamp: existing.receivedAt });
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        scheduleReconnect('WS_ERROR');
      };

      ws.onclose = () => {
        scheduleReconnect('WS_CLOSED');
      };
    } catch {
      scheduleReconnect('WS_INIT_ERROR');
    }
  }

  private startFeedEngine() {
    const isTestEnv = Boolean(process.env.VITEST);
    if (isTestEnv) return;

    this.startBinanceWebSocketStream();
    this.fetchExternalLiveCryptoQuotes(true).catch(() => {});
    this.fetchExternalLiveForexAndGoldQuotes(true).catch(() => {});

    this.cryptoPollInterval = setInterval(() => {
      this.fetchExternalLiveCryptoQuotes(false).catch(() => {});
    }, CRYPTO_REST_POLL_MS);
    this.cryptoPollInterval.unref?.();

    this.fxPollInterval = setInterval(() => {
      this.fetchExternalLiveForexAndGoldQuotes(false).catch(() => {});
    }, FX_REF_POLL_MS);
    this.fxPollInterval.unref?.();

    this.freshnessInterval = setInterval(() => {
      this.evaluateFreshness(Date.now());
    }, 1000);
    this.freshnessInterval.unref?.();
  }

  public stopFeedEngine() {
    this.stopped = true;
    this.clearBinanceTimers();
    if (this.cryptoPollInterval) clearInterval(this.cryptoPollInterval);
    if (this.fxPollInterval) clearInterval(this.fxPollInterval);
    if (this.freshnessInterval) clearInterval(this.freshnessInterval);

    for (const controller of this.activeAbortControllers) {
      try {
        controller.abort();
      } catch {
        // ignore abort error
      }
    }
    this.activeAbortControllers.clear();

    if (this.binanceWs) {
      try {
        this.binanceWs.close();
      } catch {
        // ignore
      }
      this.binanceWs = null;
    }
  }

  public getLastForexFetchTimestamp(): number {
    return this.lastForexFetchMs;
  }

  public getGatewayHealth(): MarketGatewayHealth {
    const now = Date.now();
    const isFxOpen = this.isForexMarketOpen();
    const symbols: MarketGatewayHealth['symbols'] = {};
    let liveAuthoritativeCount = 0;
    let referenceDataCount = 0;
    let delayedCount = 0;

    for (const [sym, quote] of this.liveQuotes.entries()) {
      const lastTs = quote.receivedAt || quote.timestamp;
      const ageMs = quote.bid > 0 ? Math.max(0, now - lastTs) : -1;
      if (quote.feedStatus === 'LIVE') liveAuthoritativeCount++;
      if (quote.feedStatus === 'REFERENCE_DATA') referenceDataCount++;
      if (quote.feedStatus === 'DELAYED') delayedCount++;

      symbols[sym] = {
        feedStatus: quote.feedStatus,
        sourceClassification: quote.sourceClassification,
        isSyntheticSpread: quote.isSyntheticSpread,
        isAuthoritativeExecutionPrice: quote.isAuthoritativeExecutionPrice,
        provider: quote.provider || 'NONE',
        dataSource: quote.dataSource,
        ageMs,
        lastProviderTickAt: quote.providerTimestamp || quote.timestamp || 0,
        lastServerReceiveAt: quote.receivedAt || 0,
        sequence: quote.sequence || 0,
        bid: quote.bid,
        ask: quote.ask,
        spreadPips: quote.spreadPips,
      };
    }

    let overallStatus: MarketGatewayHealth['overallStatus'] = 'DISCONNECTED';
    if (!isFxOpen && liveAuthoritativeCount === 0 && referenceDataCount === 0) {
      overallStatus = 'WEEKEND_CLOSED';
    } else if (liveAuthoritativeCount >= 3 && referenceDataCount === 0) {
      overallStatus = delayedCount > 0 ? 'DEGRADED' : 'LIVE';
    } else if (liveAuthoritativeCount > 0) {
      overallStatus = 'DEGRADED';
    } else if (referenceDataCount > 0) {
      overallStatus = 'REFERENCE_ONLY';
    } else if (delayedCount > 0) {
      overallStatus = 'DELAYED';
    }

    const providers: Record<string, ProviderHealthState> = {};
    for (const [name, pState] of this.providerHealth.entries()) {
      providers[name] = { ...pState };
    }

    return {
      overallStatus,
      cryptoWsConnected: this.isCryptoWsConnected,
      cryptoLiveConnected: this.isCryptoLiveConnected,
      brokerLiveConnected: this.brokerLiveFeedConnected,
      lastCryptoTickAt: this.lastCryptoTickMs,
      lastForexTickAt: this.lastForexFetchMs,
      rejectedTicksCount: this.rejectedTicksCount,
      deduplicatedTicksCount: this.deduplicatedTicksCount,
      reconnectAttempts: this.binanceWsReconnectAttempts,
      pollingIntervalsMs: {
        cryptoRestMs: CRYPTO_REST_POLL_MS,
        forexRefMs: FX_REF_POLL_MS,
      },
      freshnessThresholdsMs: { ...FRESHNESS_THRESHOLDS_MS },
      providers,
      symbols,
    };
  }

  public getQuote(symbol: string, mode: DataMode = 'LIVE'): MarketQuote | undefined {
    const sym = canonicalSymbolKey(symbol);
    if (mode === 'DEMO') {
      return this.demoQuotes.get(sym);
    }
    return this.liveQuotes.get(sym);
  }

  public getAllQuotes(mode: DataMode = 'LIVE'): Record<string, MarketQuote> {
    const sourceMap = mode === 'DEMO' ? this.demoQuotes : this.liveQuotes;
    const result: Record<string, MarketQuote> = {};
    for (const [sym, quote] of sourceMap.entries()) {
      result[sym] = quote;
    }
    return result;
  }

  public getPipValueInUSD(symbol: string, lots: number, mode: DataMode = 'LIVE'): number {
    const sym = symbol.toUpperCase();
    const config = PAIR_CONFIGS[sym];
    if (!config) return lots * 10;

    const rawPipInQuote = (1 / config.pipMultiplier) * config.contractSize * lots;

    if (config.quoteAsset === 'USD') {
      return parseFloat(rawPipInQuote.toFixed(2));
    }

    if (config.baseAsset === 'USD') {
      const quote = this.getQuote(sym, mode);
      const rate = quote?.mid && quote.mid > 0
        ? quote.mid
        : (mode === 'DEMO' ? this.demoReferencePrices[sym] : 0);
      if (!rate || rate <= 0) return 0;
      return parseFloat((rawPipInQuote / rate).toFixed(2));
    }

    const bridgeQuote = this.getQuote(`${config.quoteAsset}USD`, mode);
    if (bridgeQuote && bridgeQuote.mid > 0) {
      return parseFloat((rawPipInQuote * bridgeQuote.mid).toFixed(2));
    }

    const invBridgeQuote = this.getQuote(`USD${config.quoteAsset}`, mode);
    if (invBridgeQuote && invBridgeQuote.mid > 0) {
      return parseFloat((rawPipInQuote / invBridgeQuote.mid).toFixed(2));
    }

    if (mode === 'DEMO') {
      const demoDirect = this.demoReferencePrices[`${config.quoteAsset}USD`];
      if (demoDirect && demoDirect > 0) return parseFloat((rawPipInQuote * demoDirect).toFixed(2));
      const demoInv = this.demoReferencePrices[`USD${config.quoteAsset}`];
      if (demoInv && demoInv > 0) return parseFloat((rawPipInQuote / demoInv).toFixed(2));
    }

    return 0;
  }

  public calculateMargin(symbol: string, lots: number, leverage: number, mode: DataMode = 'LIVE'): number {
    const sym = symbol.toUpperCase();
    const config = PAIR_CONFIGS[sym];
    const quote = this.getQuote(sym, mode);
    const price = quote?.mid && quote.mid > 0 ? quote.mid : (mode === 'DEMO' ? (this.demoReferencePrices[sym] || 0) : 0);
    const lev = Math.max(1, leverage);

    if (!config) {
      if (price <= 0) return 0;
      return parseFloat(((lots * 100000 * price) / lev).toFixed(2));
    }

    let notionalUSD = 0;
    if (config.quoteAsset === 'USD') {
      if (price <= 0) return 0;
      notionalUSD = lots * config.contractSize * price;
    } else if (config.baseAsset === 'USD') {
      notionalUSD = lots * config.contractSize;
    } else {
      const baseUsd = this.getQuote(`${config.baseAsset}USD`, mode);
      const baseDirectRate = baseUsd?.mid && baseUsd.mid > 0
        ? baseUsd.mid
        : (mode === 'DEMO' ? this.demoReferencePrices[`${config.baseAsset}USD`] : 0);
      if (baseDirectRate && baseDirectRate > 0) {
        notionalUSD = lots * config.contractSize * baseDirectRate;
      } else {
        const usdBase = this.getQuote(`USD${config.baseAsset}`, mode);
        const invRate = usdBase?.mid && usdBase.mid > 0
          ? usdBase.mid
          : (mode === 'DEMO' ? this.demoReferencePrices[`USD${config.baseAsset}`] : 0);
        if (!invRate || invRate <= 0) return 0;
        notionalUSD = (lots * config.contractSize) / invRate;
      }
    }

    return parseFloat((notionalUSD / lev).toFixed(2));
  }
}

export const marketDataProvider = new InstitutionalMarketDataProvider();
