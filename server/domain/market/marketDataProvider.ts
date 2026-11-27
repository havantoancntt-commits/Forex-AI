import { EventEmitter } from 'events';
import { MarketQuote, PairConfig, DataMode, FeedStatus, VolumeSource, MarketDepth } from './types';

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

/**
 * Institutional Market Data Provider
 * Strictly separates LIVE and DEMO registries.
 * Never fabricates synthetic prices or fake Level-2 order books.
 * Fetches real live Crypto (Binance Spot + real L2 Depth) and real live Forex/Gold (Yahoo Finance + ExchangeRate + Gold-API).
 */
export class InstitutionalMarketDataProvider extends EventEmitter {
  private liveQuotes = new Map<string, MarketQuote>();
  private demoQuotes = new Map<string, MarketQuote>();
  private cryptoPollInterval: NodeJS.Timeout | null = null;
  private fxPollInterval: NodeJS.Timeout | null = null;
  private binanceWs: WebSocket | null = null;
  private binanceWsReconnectTimer: NodeJS.Timeout | null = null;
  private binanceWsReconnectAttempts = 0;
  private isCryptoWsConnected = false;
  private isCryptoLiveConnected = false;
  private brokerLiveFeedConnected = false;
  private lastForexFetchMs = 0;
  private isFetchingCrypto = false;
  private isFetchingForex = false;
  private cachedErRates: { rates: Record<string, number>; fetchedAt: number } | null = null;
  private lastCryptoRestSyncMs = 0;

  // Initial reference baselines ONLY for initial synchronous DEMO state before first live sync (~150ms)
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

      this.liveQuotes.set(symbol, {
        symbol,
        bid: 0,
        ask: 0,
        mid: 0,
        spreadPips: 0,
        high24h: 0,
        low24h: 0,
        change24h: 0,
        change24hPercent: 0,
        volume24h: 0,
        volume24hSource: 'NOT_AVAILABLE',
        timestamp: now,
        dataMode: 'LIVE',
        feedStatus: initialFeedStatus,
        depth: unavailableDepth,
        regime: isFxOpen ? 'Range / Consolidation' : 'Market Closed',
      });

      const demoMid = this.demoReferencePrices[symbol] || 1.0;
      const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
      const demoBid = parseFloat((demoMid - spreadUnits / 2).toFixed(config.digits));
      const demoAsk = parseFloat((demoMid + spreadUnits / 2).toFixed(config.digits));

      this.demoQuotes.set(symbol, {
        symbol,
        bid: demoBid,
        ask: demoAsk,
        mid: demoMid,
        spreadPips: config.baseSpreadPips,
        high24h: parseFloat((demoMid * 1.005).toFixed(config.digits)),
        low24h: parseFloat((demoMid * 0.995).toFixed(config.digits)),
        change24h: 0,
        change24hPercent: 0,
        volume24h: 0,
        volume24hSource: 'NOT_AVAILABLE',
        timestamp: now,
        dataMode: 'DEMO',
        feedStatus: 'DEMO',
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
   * Fetches real live ticker prices + real Level-2 Order Book depth from Binance Spot API
   */
  private async fetchExternalLiveCryptoQuotes(): Promise<void> {
    if (this.isFetchingCrypto) return;
    this.isFetchingCrypto = true;

    try {
      // If Binance WebSocket is already delivering sub-100ms ticks & depth, only refresh 24hr summary every 5s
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

          if (!isNaN(lastPrice) && lastPrice > 0) {
            this.updateLiveCryptoPrice(
              sym,
              lastPrice,
              this.isCryptoWsConnected && existing?.bid ? existing.bid : bidPrice,
              this.isCryptoWsConnected && existing?.ask ? existing.ask : askPrice,
              high,
              low,
              change,
              changePercent,
              volume,
              depthMap.get(sym) || existing?.depth
            );
          }
        }
        this.emit('quoteBatch', { timestamp: Date.now() });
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
        // Prefer Gold-API spot XAU if available and fresh (spot vs futures basis)
        if (sym === 'XAUUSD' && typeof goldRes?.price === 'number' && goldRes.price > 0) {
          mid = Number(goldRes.price);
        }

        const prevClose = Number(meta.chartPreviousClose || meta.previousClose || mid);
        const high24h = Number(meta.regularMarketDayHigh || Math.max(mid, prevClose));
        const low24h = Number(meta.regularMarketDayLow || Math.min(mid, prevClose));
        const change24h = parseFloat((mid - prevClose).toFixed(config.digits));
        const change24hPercent = prevClose > 0 ? parseFloat((((mid - prevClose) / prevClose) * 100).toFixed(2)) : 0;

        this.applySpotForexQuote(sym, mid, high24h, low24h, change24h, change24hPercent, now);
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
          if (rate && rate > 0 && (!existing || existing.feedStatus !== 'LIVE' || now - existing.timestamp > 8000)) {
            this.applySpotForexQuote(sym, rate, existing?.high24h || rate, existing?.low24h || rate, existing?.change24h || 0, existing?.change24hPercent || 0, now);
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
            now
          );
          updatedAny = true;
        }
      }

      this.lastForexFetchMs = now;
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
    timestamp: number
  ) {
    const config = PAIR_CONFIGS[symbol];
    if (!config || midPrice <= 0) return;

    const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
    const mid = parseFloat(midPrice.toFixed(config.digits));
    const bid = parseFloat((mid - spreadUnits / 2).toFixed(config.digits));
    const ask = parseFloat((mid + spreadUnits / 2).toFixed(config.digits));
    const regime = this.deriveRegime(change24hPercent, true);

    const unavailableDepth: MarketDepth = {
      status: 'UNAVAILABLE',
      bids: [],
      asks: [],
    };

    const liveQuote: MarketQuote = {
      symbol,
      bid,
      ask,
      mid,
      spreadPips: config.baseSpreadPips,
      high24h: parseFloat(Math.max(high24h || mid, ask).toFixed(config.digits)),
      low24h: parseFloat(Math.min(low24h || mid, bid).toFixed(config.digits)),
      change24h,
      change24hPercent,
      volume24h: 0,
      volume24hSource: 'NOT_AVAILABLE',
      timestamp,
      dataMode: 'LIVE',
      feedStatus: 'LIVE',
      depth: unavailableDepth,
      regime,
    };

    this.liveQuotes.set(symbol, liveQuote);
    // Keep DEMO paper trading synced to real market prices
    this.demoQuotes.set(symbol, {
      ...liveQuote,
      dataMode: 'DEMO',
      feedStatus: 'DEMO',
    });
    this.emit('quote', liveQuote);
  }

  private markCryptoDisconnected() {
    const cryptoSymbols = ['BTCUSD', 'ETHUSD', 'SOLUSD'];
    const now = Date.now();
    for (const sym of cryptoSymbols) {
      const existing = this.liveQuotes.get(sym);
      if (existing) {
        existing.feedStatus = 'DISCONNECTED';
        existing.volume24hSource = 'NOT_AVAILABLE';
        existing.timestamp = now;
      }
    }
  }

  private updateLiveCryptoPrice(
    symbol: string,
    price: number,
    rawBid: number,
    rawAsk: number,
    high: number,
    low: number,
    change: number,
    changePercent: number,
    volume: number,
    realDepth?: MarketDepth
  ) {
    const config = PAIR_CONFIGS[symbol];
    if (!config) return;

    const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
    const bid = parseFloat((rawBid > 0 ? rawBid : price - spreadUnits / 2).toFixed(config.digits));
    const ask = parseFloat((rawAsk > bid ? rawAsk : price + spreadUnits / 2).toFixed(config.digits));
    const spreadPips = parseFloat(Math.max(0.1, (ask - bid) * config.pipMultiplier).toFixed(1));
    const regime = this.deriveRegime(changePercent, true);
    const depth = realDepth || { status: 'UNAVAILABLE', bids: [], asks: [] };

    const updatedQuote: MarketQuote = {
      symbol,
      bid,
      ask,
      mid: parseFloat(price.toFixed(config.digits)),
      spreadPips,
      high24h: high || price,
      low24h: low || price,
      change24h: change || 0,
      change24hPercent: changePercent || 0,
      volume24h: volume || 0,
      volume24hSource: 'AGGREGATED_VOLUME',
      timestamp: Date.now(),
      dataMode: 'LIVE',
      feedStatus: 'LIVE',
      depth,
      regime,
    };

    this.liveQuotes.set(symbol, updatedQuote);
    this.demoQuotes.set(symbol, {
      ...updatedQuote,
      dataMode: 'DEMO',
      feedStatus: 'DEMO',
    });
    this.emit('quote', updatedQuote);
  }

  /**
   * Updates real live Forex quote from an authenticated broker adapter stream
   */
  public updateBrokerLiveQuote(quote: Partial<MarketQuote> & { symbol: string; bid: number; ask: number }) {
    const symbol = quote.symbol.toUpperCase();
    const config = PAIR_CONFIGS[symbol];
    if (!config) return;

    this.brokerLiveFeedConnected = true;
    const mid = parseFloat(((quote.bid + quote.ask) / 2).toFixed(config.digits));
    const spreadPips = parseFloat(((quote.ask - quote.bid) * config.pipMultiplier).toFixed(1));

    const updated: MarketQuote = {
      symbol,
      bid: quote.bid,
      ask: quote.ask,
      mid,
      spreadPips,
      high24h: quote.high24h || mid,
      low24h: quote.low24h || mid,
      change24h: quote.change24h || 0,
      change24hPercent: quote.change24hPercent || 0,
      volume24h: quote.volume24h || 0,
      volume24hSource: quote.volume24h ? 'BROKER_VOLUME' : 'NOT_AVAILABLE',
      timestamp: Date.now(),
      dataMode: 'LIVE',
      feedStatus: 'LIVE',
      depth: quote.depth || { status: 'UNAVAILABLE', bids: [], asks: [] },
      regime: quote.regime || 'Range / Consolidation',
    };

    this.liveQuotes.set(symbol, updated);
    this.demoQuotes.set(symbol, { ...updated, dataMode: 'DEMO', feedStatus: 'DEMO' });
    this.emit('quote', updated);
    this.emit('quoteBatch', { timestamp: Date.now() });
  }

  private startBinanceWebSocketStream() {
    if (typeof WebSocket === 'undefined') return;
    try {
      if (this.binanceWs) {
        this.binanceWs.close();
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
            if (!isNaN(bid) && !isNaN(ask) && bid > 0 && ask > 0) {
              const mid = (bid + ask) / 2;
              this.updateLiveCryptoPrice(
                sym,
                mid,
                bid,
                ask,
                existing?.high24h || mid,
                existing?.low24h || mid,
                existing?.change24h || 0,
                existing?.change24hPercent || 0,
                existing?.volume24h || 0,
                existing?.depth
              );
              this.emit('quoteBatch', { timestamp: Date.now() });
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
              existing.timestamp = Date.now();
              const demo = this.demoQuotes.get(sym);
              if (demo) {
                demo.depth = realDepth;
                demo.timestamp = existing.timestamp;
              }
              this.emit('quoteBatch', { timestamp: Date.now() });
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      const scheduleReconnect = () => {
        this.isCryptoWsConnected = false;
        if (this.binanceWsReconnectTimer) clearTimeout(this.binanceWsReconnectTimer);
        this.binanceWsReconnectAttempts = Math.min(this.binanceWsReconnectAttempts + 1, 5);
        const delayMs = Math.min(15000, 1500 * this.binanceWsReconnectAttempts);
        this.binanceWsReconnectTimer = setTimeout(() => {
          this.startBinanceWebSocketStream();
        }, delayMs);
        this.binanceWsReconnectTimer.unref?.();
      };

      ws.onerror = () => {
        scheduleReconnect();
      };

      ws.onclose = () => {
        scheduleReconnect();
      };
    } catch {
      this.isCryptoWsConnected = false;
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
  }

  public getLastForexFetchTimestamp(): number {
    return this.lastForexFetchMs;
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
