import { EventEmitter } from 'events';
import {
  MarketQuote,
  PairConfig,
  DataMode,
  FeedStatus,
  MarketDepth,
  MarketGatewayHealth,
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

export function normalizeSymbolPair(symbol: string): string {
  const clean = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cfg = PAIR_CONFIGS[clean];
  if (cfg) {
    return `${cfg.baseAsset}/${cfg.quoteAsset}`;
  }
  if (clean.length === 6) {
    return `${clean.slice(0, 3)}/${clean.slice(3, 6)}`;
  }
  return symbol.toUpperCase();
}

export function validateIncomingTick(params: {
  symbol: string;
  bid: number;
  ask: number;
  previousMid?: number;
}): { valid: boolean; reason?: string } {
  const { symbol, bid, ask, previousMid } = params;
  const cfg = PAIR_CONFIGS[symbol.toUpperCase()];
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
  // Reject absurd spreads > 5% on major pairs/crypto
  if (spreadRatio > 0.05) {
    return { valid: false, reason: 'EXCESSIVE_SPREAD' };
  }
  // Reject extreme single-tick fat-finger outlier (>25% move in one tick vs prior valid mid)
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
 * Strictly separates LIVE and DEMO registries.
 * Enforces canonical normalization, tick validation, deduplication, and freshness decay.
 */
export class InstitutionalMarketDataProvider extends EventEmitter {
  private liveQuotes = new Map<string, MarketQuote>();
  private demoQuotes = new Map<string, MarketQuote>();
  private sequenceCounters = new Map<string, number>();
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
  private isFetchingCrypto = false;
  private isFetchingForex = false;
  private activeForceRefreshPromise: Promise<void> | null = null;
  private cachedErRates: { rates: Record<string, number>; fetchedAt: number } | null = null;
  private lastCryptoRestSyncMs = 0;
  private rejectedTicksCount = 0;
  private deduplicatedTicksCount = 0;
  private stopped = false;

  // Initial reference baselines ONLY for initial synchronous DEMO state before first live sync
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
    this.initializeQuotes();
    this.startFeedEngine();
  }

  public isForexMarketOpen(): boolean {
    const now = new Date();
    const day = now.getUTCDay(); // 0 = Sunday, 5 = Friday, 6 = Saturday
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
        provider: isForex ? 'NONE' : 'NONE',
        broker: 'NONE',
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
        receivedAt: now,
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
        receivedAt: now,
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
   * Evaluates tick staleness for all LIVE quotes and degrades feedStatus when no fresh ticks arrive.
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
          changed = true;
        }
        continue;
      }

      if (quote.bid <= 0 || quote.ask <= 0) {
        continue;
      }

      if (
        quote.feedStatus === 'LIVE' ||
        quote.feedStatus === 'DELAYED' ||
        quote.feedStatus === 'STALE'
      ) {
        const lastUpdate = quote.receivedAt || quote.timestamp;
        const ageMs = Math.max(0, now - lastUpdate);

        let nextStatus: FeedStatus = 'LIVE';
        let nextConn: MarketQuote['connectionStatus'] = 'CONNECTED';
        if (ageMs > FRESHNESS_THRESHOLDS_MS.disconnectedAfterMs) {
          nextStatus = 'DISCONNECTED';
          nextConn = 'DISCONNECTED';
        } else if (ageMs > FRESHNESS_THRESHOLDS_MS.staleAfterMs) {
          nextStatus = 'STALE';
          nextConn = 'DEGRADED';
        } else if (ageMs > FRESHNESS_THRESHOLDS_MS.delayedAfterMs) {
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
   * Canonical ingestion path with validation, deduplication, and sequence numbering.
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
    depth?: MarketDepth;
    providerTimestamp?: number;
    regime?: MarketQuote['regime'];
  }): MarketQuote | null {
    const symbol = params.symbol.toUpperCase();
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
    const rawMid = params.mid && Number.isFinite(params.mid) ? params.mid : (roundedBid + roundedAsk) / 2;
    const mid = parseFloat(rawMid.toFixed(config.digits));
    const lastPrice = parseFloat((params.lastPrice && Number.isFinite(params.lastPrice) ? params.lastPrice : mid).toFixed(config.digits));
    const spread = parseFloat((roundedAsk - roundedBid).toFixed(config.digits));
    const spreadPips = parseFloat(Math.max(0.1, (roundedAsk - roundedBid) * config.pipMultiplier).toFixed(1));

    // Deduplicate identical consecutive ticks arriving within 800ms
    if (
      existing &&
      existing.feedStatus === 'LIVE' &&
      existing.bid === roundedBid &&
      existing.ask === roundedAsk &&
      existing.dataSource === params.dataSource &&
      now - (existing.receivedAt || existing.timestamp) < 800
    ) {
      this.deduplicatedTicksCount++;
      existing.receivedAt = now;
      existing.timestamp = params.providerTimestamp || now;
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
      broker: params.broker || 'DIRECT_FEED',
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
      timestamp: params.providerTimestamp || now,
      receivedAt: now,
      sequence,
      dataMode: 'LIVE',
      feedStatus: 'LIVE',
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
   * Deduplicated force refresh for foreground resume / network recovery / user manual refresh
   */
  public async forceRefresh(): Promise<void> {
    if (this.activeForceRefreshPromise) {
      return this.activeForceRefreshPromise;
    }
    this.activeForceRefreshPromise = (async () => {
      try {
        await Promise.allSettled([
          this.fetchExternalLiveCryptoQuotes(),
          this.fetchExternalLiveForexAndGoldQuotes(),
        ]);
        this.evaluateFreshness(Date.now());
      } finally {
        this.activeForceRefreshPromise = null;
      }
    })();
    return this.activeForceRefreshPromise;
  }

  /**
   * Fetches real live ticker prices + real Level-2 Order Book depth from Binance Spot API
   */
  private async fetchExternalLiveCryptoQuotes(): Promise<void> {
    if (this.isFetchingCrypto) return;
    this.isFetchingCrypto = true;

    try {
      const now = Date.now();
      if (this.isCryptoWsConnected && now - this.lastCryptoRestSyncMs < 5000) {
        return;
      }
      this.lastCryptoRestSyncMs = now;

      const tickerPromise = fetch('https://api.binance.com/api/v3/ticker/24hr?symbols=["BTCUSDT","ETHUSDT","SOLUSDT"]', {
        headers: { 'User-Agent': 'ForexAI-InstitutionalEngine/3.0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      });

      const [tickerRes, btcDepthRes, ethDepthRes, solDepthRes] = this.isCryptoWsConnected
        ? [await tickerPromise, null, null, null]
        : await Promise.all([
            tickerPromise,
            fetch('https://api.binance.com/api/v3/depth?symbol=BTCUSDT&limit=8', { cache: 'no-store', signal: AbortSignal.timeout(2200) }).catch(() => null),
            fetch('https://api.binance.com/api/v3/depth?symbol=ETHUSDT&limit=8', { cache: 'no-store', signal: AbortSignal.timeout(2200) }).catch(() => null),
            fetch('https://api.binance.com/api/v3/depth?symbol=SOLUSDT&limit=8', { cache: 'no-store', signal: AbortSignal.timeout(2200) }).catch(() => null),
          ]);

      if (!tickerRes.ok) {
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
                // Keep unavailable if malformed
              }
            }
          })
        );
      }

      const data = await tickerRes.json();
      if (Array.isArray(data)) {
        this.isCryptoLiveConnected = true;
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
              depth: depthMap.get(sym) || existing?.depth,
            });
            if (ingested) updatedAny = true;
          }
        }
        if (updatedAny) {
          this.emit('quoteBatch', { timestamp: Date.now() });
        }
      }
    } catch {
      if (!this.isCryptoWsConnected) {
        this.isCryptoLiveConnected = false;
        this.markCryptoDisconnected();
      }
    } finally {
      this.isFetchingCrypto = false;
    }
  }

  /**
   * Fetches REAL live Spot Forex & Gold market prices from Yahoo Finance + Gold-API + Open-ER API
   */
  private async fetchExternalLiveForexAndGoldQuotes(): Promise<void> {
    if (this.brokerLiveFeedConnected || this.isFetchingForex) return;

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
        }
      }
      return;
    }

    this.isFetchingForex = true;
    try {
      const symbols = Object.entries(YAHOO_FX_SYMBOLS);
      const shouldRefreshEr = !this.cachedErRates || now - this.cachedErRates.fetchedAt > 60000;

      const [yahooResults, erRes, goldRes] = await Promise.all([
        Promise.all(
          symbols.map(async ([sym, yahooSym]) => {
            try {
              const r = await fetch(
                `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1m&range=1d`,
                {
                  headers: { 'User-Agent': 'Mozilla/5.0' },
                  cache: 'no-store',
                  signal: AbortSignal.timeout(2200),
                }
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
        ),
        shouldRefreshEr
          ? fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store', signal: AbortSignal.timeout(2200) })
              .then(r => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        fetch('https://api.gold-api.com/price/XAU', { cache: 'no-store', signal: AbortSignal.timeout(2200) })
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (erRes?.rates) {
        this.cachedErRates = { rates: erRes.rates, fetchedAt: now };
      }

      let updatedAny = false;

      for (const entry of yahooResults) {
        if (!entry) continue;
        const { sym, meta } = entry;
        const config = PAIR_CONFIGS[sym];
        if (!config) continue;

        let mid = Number(meta.regularMarketPrice);
        if (sym === 'XAUUSD' && typeof goldRes?.price === 'number' && goldRes.price > 0) {
          mid = Number(goldRes.price);
        }

        const prevClose = Number(meta.chartPreviousClose || meta.previousClose || mid);
        const high24h = Number(meta.regularMarketDayHigh || Math.max(mid, prevClose));
        const low24h = Number(meta.regularMarketDayLow || Math.min(mid, prevClose));
        const change24h = parseFloat((mid - prevClose).toFixed(config.digits));
        const change24hPercent = prevClose > 0 ? parseFloat((((mid - prevClose) / prevClose) * 100).toFixed(2)) : 0;

        this.applySpotForexQuote(sym, mid, high24h, low24h, change24h, change24hPercent, now, 'YAHOO_FINANCE');
        updatedAny = true;
      }

      // Cross-fill any missing FX symbol using real Open-ER API rates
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
          if (rate && rate > 0 && (!existing || existing.feedStatus !== 'LIVE' || now - (existing.receivedAt || existing.timestamp) > 8000)) {
            this.applySpotForexQuote(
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

      if (goldRes?.price) {
        const p = Number(goldRes.price);
        if (p > 0) {
          const existingGold = this.liveQuotes.get('XAUUSD');
          this.applySpotForexQuote(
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
        this.emit('quoteBatch', { timestamp: now });
      }
    } catch {
      // Leave status honest if network unreachable
    } finally {
      this.isFetchingForex = false;
    }
  }

  private applySpotForexQuote(
    symbol: string,
    midPrice: number,
    high24h: number,
    low24h: number,
    change24h: number,
    change24hPercent: number,
    timestamp: number,
    dataSource: NonNullable<MarketQuote['dataSource']>
  ) {
    const config = PAIR_CONFIGS[symbol];
    if (!config || midPrice <= 0) return;

    const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
    const mid = parseFloat(midPrice.toFixed(config.digits));
    const bid = parseFloat((mid - spreadUnits / 2).toFixed(config.digits));
    const ask = parseFloat((mid + spreadUnits / 2).toFixed(config.digits));

    this.ingestValidatedTick({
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
      broker: 'SPOT_FX_AGGREGATOR',
      dataSource,
      providerTimestamp: timestamp,
    });
  }

  private markCryptoDisconnected() {
    const cryptoSymbols = ['BTCUSD', 'ETHUSD', 'SOLUSD'];
    const now = Date.now();
    for (const sym of cryptoSymbols) {
      const existing = this.liveQuotes.get(sym);
      if (existing) {
        existing.feedStatus = 'DISCONNECTED';
        existing.connectionStatus = 'DISCONNECTED';
        existing.volume24hSource = 'NOT_AVAILABLE';
        existing.timestamp = now;
      }
    }
  }

  /**
   * Updates real live Forex quote from an authenticated broker adapter stream
   */
  public updateBrokerLiveQuote(quote: Partial<MarketQuote> & { symbol: string; bid: number; ask: number }) {
    const symbol = quote.symbol.toUpperCase();
    const config = PAIR_CONFIGS[symbol];
    if (!config) return;

    this.brokerLiveFeedConnected = true;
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
      dataSource: 'BROKER_STREAM',
      depth: quote.depth,
      regime: quote.regime,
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

    const scheduleReconnect = () => {
      if (this.stopped || reconnectScheduled) return;
      reconnectScheduled = true;
      this.isCryptoWsConnected = false;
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

        // Idle watchdog: if WS yields zero ticks for 15s, recycle cleanly
        this.binanceWsWatchdogTimer = setInterval(() => {
          if (this.stopped) return;
          if (this.isCryptoWsConnected && Date.now() - this.lastCryptoTickMs > 15000) {
            try {
              ws.close();
            } catch {
              scheduleReconnect();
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
        scheduleReconnect();
      };

      ws.onclose = () => {
        scheduleReconnect();
      };
    } catch {
      scheduleReconnect();
    }
  }

  private startFeedEngine() {
    // Avoid network background polling inside unit test workers unless explicitly desired
    const isTestEnv = Boolean(process.env.VITEST);
    if (isTestEnv) return;

    this.startBinanceWebSocketStream();
    this.fetchExternalLiveCryptoQuotes().catch(() => {});
    this.fetchExternalLiveForexAndGoldQuotes().catch(() => {});

    this.cryptoPollInterval = setInterval(() => {
      this.fetchExternalLiveCryptoQuotes().catch(() => {});
    }, 1500);
    this.cryptoPollInterval.unref?.();

    this.fxPollInterval = setInterval(() => {
      this.fetchExternalLiveForexAndGoldQuotes().catch(() => {});
    }, 1500);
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
    let liveCount = 0;
    let delayedCount = 0;

    for (const [sym, quote] of this.liveQuotes.entries()) {
      const lastTs = quote.receivedAt || quote.timestamp;
      const ageMs = quote.bid > 0 ? Math.max(0, now - lastTs) : -1;
      if (quote.feedStatus === 'LIVE') liveCount++;
      if (quote.feedStatus === 'DELAYED') delayedCount++;

      symbols[sym] = {
        feedStatus: quote.feedStatus,
        provider: quote.provider || 'NONE',
        ageMs,
        sequence: quote.sequence || 0,
        bid: quote.bid,
        ask: quote.ask,
        spreadPips: quote.spreadPips,
      };
    }

    let overallStatus: MarketGatewayHealth['overallStatus'] = 'DISCONNECTED';
    if (!isFxOpen && liveCount === 0) {
      overallStatus = 'WEEKEND_CLOSED';
    } else if (liveCount >= 3) {
      overallStatus = delayedCount > 0 ? 'DEGRADED' : 'LIVE';
    } else if (liveCount > 0 || delayedCount > 0) {
      overallStatus = delayedCount > 0 && liveCount === 0 ? 'DELAYED' : 'DEGRADED';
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
      freshnessThresholdsMs: { ...FRESHNESS_THRESHOLDS_MS },
      symbols,
    };
  }

  public getQuote(symbol: string, mode: DataMode = 'LIVE'): MarketQuote | undefined {
    const sym = symbol.toUpperCase();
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
    const config = PAIR_CONFIGS[symbol];
    if (!config) return lots * 10;

    if (symbol === 'XAUUSD' || config.quoteAsset === 'USD') {
      return lots * 10;
    }

    if (symbol === 'USDJPY') {
      const quote = this.getQuote('USDJPY', mode);
      const jpyRate = quote?.mid && quote.mid > 0 ? quote.mid : 159.0;
      return parseFloat(((1000 / jpyRate) * lots).toFixed(2));
    }

    if (symbol === 'USDCAD') {
      const quote = this.getQuote('USDCAD', mode);
      const cadRate = quote?.mid && quote.mid > 0 ? quote.mid : 1.42;
      return parseFloat(((10 / cadRate) * lots).toFixed(2));
    }

    return lots * 10;
  }

  public calculateMargin(symbol: string, lots: number, leverage: number, mode: DataMode = 'LIVE'): number {
    const config = PAIR_CONFIGS[symbol];
    const quote = this.getQuote(symbol, mode);
    const price = quote?.mid && quote.mid > 0 ? quote.mid : (this.demoReferencePrices[symbol] || 1.0);
    const lev = Math.max(1, leverage);

    if (!config) return (lots * 100000 * price) / lev;

    const notionalUSD = lots * config.contractSize * price;
    return parseFloat((notionalUSD / lev).toFixed(2));
  }
}

export const marketDataProvider = new InstitutionalMarketDataProvider();
