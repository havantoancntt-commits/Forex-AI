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

/**
 * Institutional Market Data Provider
 * Strictly separates LIVE, DEMO, and SIMULATED data streams.
 * Live mode does NOT generate synthetic prices or fake Level-2 books.
 */
export class InstitutionalMarketDataProvider extends EventEmitter {
  private liveQuotes = new Map<string, MarketQuote>();
  private demoQuotes = new Map<string, MarketQuote>();
  private pollInterval: NodeJS.Timeout | null = null;
  private isCryptoLiveConnected = false;
  private brokerLiveFeedConnected = false;

  // Static reference baselines exclusively for DEMO / Paper training sandbox
  private demoReferencePrices: Record<string, number> = {
    XAUUSD: 2738.50,
    EURUSD: 1.08450,
    GBPUSD: 1.29820,
    USDJPY: 155.350,
    AUDUSD: 0.65920,
    USDCAD: 1.38250,
    BTCUSD: 94250.00,
    ETHUSD: 3120.00,
    SOLUSD: 185.50,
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

    // Forex closes Friday 22:00 UTC and opens Sunday 22:00 UTC
    if (day === 5 && hour >= 22) return false;
    if (day === 6) return false;
    if (day === 0 && hour < 22) return false;
    return true;
  }

  private initializeQuotes() {
    const now = Date.now();
    const isFxOpen = this.isForexMarketOpen();

    for (const [symbol, config] of Object.entries(PAIR_CONFIGS)) {
      // 1. Initialize LIVE quote state
      // For Crypto, start with pending live lookup; for Forex, unless broker attached, mark DATA_UNAVAILABLE
      const isForex = config.isForex;
      const initialFeedStatus: FeedStatus = isForex
        ? (!isFxOpen ? 'WEEKEND_CLOSED' : 'DATA_UNAVAILABLE')
        : 'DISCONNECTED';

      const initialVolumeSource: VolumeSource = 'NOT_AVAILABLE';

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
        volume24hSource: initialVolumeSource,
        timestamp: now,
        dataMode: 'LIVE',
        feedStatus: initialFeedStatus,
        depth: unavailableDepth,
        regime: isFxOpen ? 'Range / Consolidation' : 'Market Closed',
      });

      // 2. Initialize DEMO quote state (explicitly labeled as DEMO)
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
        high24h: parseFloat((demoMid * 1.01).toFixed(config.digits)),
        low24h: parseFloat((demoMid * 0.99).toFixed(config.digits)),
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

  /**
   * Fetches real live ticker prices from Binance public endpoint
   */
  private async fetchExternalLiveCryptoQuotes(): Promise<void> {
    try {
      const res = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbols=["BTCUSDT","ETHUSDT","SOLUSDT"]', {
        headers: { 'User-Agent': 'ForexAI-InstitutionalEngine/2.0' },
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          this.isCryptoLiveConnected = true;
          for (const item of data) {
            const sym = item.symbol === 'BTCUSDT' ? 'BTCUSD' : item.symbol === 'ETHUSDT' ? 'ETHUSD' : 'SOLUSD';
            const price = parseFloat(item.lastPrice);
            const high = parseFloat(item.highPrice);
            const low = parseFloat(item.lowPrice);
            const change = parseFloat(item.priceChange);
            const changePercent = parseFloat(item.priceChangePercent);
            const volume = parseFloat(item.volume);

            if (!isNaN(price) && price > 0) {
              this.updateLiveCryptoPrice(sym, price, high, low, change, changePercent, volume);
            }
          }
        }
      } else {
        this.isCryptoLiveConnected = false;
        this.markCryptoDisconnected();
      }
    } catch {
      this.isCryptoLiveConnected = false;
      this.markCryptoDisconnected();
    }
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
    high: number,
    low: number,
    change: number,
    changePercent: number,
    volume: number
  ) {
    const config = PAIR_CONFIGS[symbol];
    if (!config) return;

    const spreadUnits = config.baseSpreadPips / config.pipMultiplier;
    const bid = parseFloat((price - spreadUnits / 2).toFixed(config.digits));
    const ask = parseFloat((price + spreadUnits / 2).toFixed(config.digits));

    const updatedQuote: MarketQuote = {
      symbol,
      bid,
      ask,
      mid: price,
      spreadPips: config.baseSpreadPips,
      high24h: high || price,
      low24h: low || price,
      change24h: change || 0,
      change24hPercent: changePercent || 0,
      volume24h: volume || 0,
      volume24hSource: 'AGGREGATED_VOLUME', // Real Binance 24h aggregated volume
      timestamp: Date.now(),
      dataMode: 'LIVE',
      feedStatus: 'LIVE',
      depth: {
        status: 'UNAVAILABLE', // Real L2 requires institutional FIX gateway / full book feed
        bids: [],
        asks: [],
      },
      regime: changePercent > 1.5 ? 'Strong Bullish Trend' : changePercent < -1.5 ? 'Strong Bearish Trend' : 'Range / Consolidation',
    };

    this.liveQuotes.set(symbol, updatedQuote);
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
    this.emit('quote', updated);
  }

  private startFeedEngine() {
    this.fetchExternalLiveCryptoQuotes().catch(() => {});

    this.pollInterval = setInterval(() => {
      this.fetchExternalLiveCryptoQuotes().catch(() => {});

      // Maintain status for unconfigured Forex in LIVE mode
      const isFxOpen = this.isForexMarketOpen();
      const fxSymbols = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD'];

      for (const sym of fxSymbols) {
        const live = this.liveQuotes.get(sym);
        if (live && !this.brokerLiveFeedConnected) {
          live.feedStatus = !isFxOpen ? 'WEEKEND_CLOSED' : 'DATA_UNAVAILABLE';
          live.volume24hSource = 'NOT_AVAILABLE';
        }
      }
    }, 4000);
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
      const jpyRate = quote?.mid && quote.mid > 0 ? quote.mid : 155.0;
      return parseFloat(((1000 / jpyRate) * lots).toFixed(2));
    }

    if (symbol === 'USDCAD') {
      const quote = this.getQuote('USDCAD', mode);
      const cadRate = quote?.mid && quote.mid > 0 ? quote.mid : 1.38;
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
