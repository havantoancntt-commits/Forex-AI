export type DataMode = 'LIVE' | 'DEMO' | 'SIMULATED';

export type QuoteSourceClassification =
  | 'BROKER_BID_ASK'
  | 'CRYPTO_EXCHANGE'
  | 'AGGREGATED_REFERENCE'
  | 'DEMO'
  | 'SIMULATED';

export type FeedStatus =
  | 'LIVE'
  | 'DELAYED'
  | 'STALE'
  | 'DISCONNECTED'
  | 'INVALID'
  | 'UNAVAILABLE'
  | 'REFERENCE_DATA'
  | 'DEMO'
  | 'SIMULATED'
  | 'DATA_UNAVAILABLE'
  | 'WEEKEND_CLOSED';

export type VolumeSource =
  | 'REAL_TICK_VOLUME'
  | 'BROKER_VOLUME'
  | 'AGGREGATED_VOLUME'
  | 'NOT_AVAILABLE';

export interface MarketDepth {
  status: 'AVAILABLE' | 'UNAVAILABLE';
  bids: Array<{ price: number; volume: number }>;
  asks: Array<{ price: number; volume: number }>;
}

export interface MarketQuote {
  symbol: string;
  normalizedSymbol?: string;
  provider?: string;
  broker?: string;
  sourceClassification: QuoteSourceClassification;
  isSyntheticSpread: boolean;
  isAuthoritativeExecutionPrice: boolean;
  bid: number;
  ask: number;
  mid: number;
  lastPrice?: number;
  spread?: number;
  spreadPips: number;
  high24h: number;
  low24h: number;
  change24h: number;
  change24hPercent: number;
  volume24h: number;
  volume24hSource: VolumeSource;
  timestamp: number;
  providerTimestamp?: number;
  receivedAt?: number;
  dataAgeMs?: number;
  sequence?: number;
  dataMode: DataMode;
  feedStatus: FeedStatus;
  connectionStatus?: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED' | 'DEGRADED';
  dataSource?: 'BINANCE_WS' | 'BINANCE_REST' | 'YAHOO_FINANCE' | 'OPEN_ER_API' | 'GOLD_API' | 'BROKER_STREAM' | 'OANDA_STREAM' | 'DEMO_BASELINE' | 'NONE';
  depth: MarketDepth;
  regime: 'Strong Bullish Trend' | 'Strong Bearish Trend' | 'Range / Consolidation' | 'High Volatility Spike' | 'Market Closed';
}

export interface ProviderHealthState {
  name: string;
  classification: QuoteSourceClassification;
  status: 'HEALTHY' | 'DEGRADED' | 'CIRCUIT_OPEN' | 'DISABLED';
  consecutiveFailures: number;
  circuitOpenUntil: number;
  lastSuccessAt: number;
  lastFailureAt: number;
  lastError: string | null;
  requestCount: number;
  errorCount: number;
  rateLimitIntervalMs: number;
}

export interface MarketGatewayHealth {
  overallStatus: 'LIVE' | 'DELAYED' | 'DEGRADED' | 'DISCONNECTED' | 'WEEKEND_CLOSED' | 'REFERENCE_ONLY';
  cryptoWsConnected: boolean;
  cryptoLiveConnected: boolean;
  brokerLiveConnected: boolean;
  lastCryptoTickAt: number;
  lastForexTickAt: number;
  rejectedTicksCount: number;
  deduplicatedTicksCount: number;
  reconnectAttempts: number;
  pollingIntervalsMs: {
    cryptoRestMs: number;
    forexRefMs: number;
  };
  freshnessThresholdsMs: {
    delayedAfterMs: number;
    staleAfterMs: number;
    disconnectedAfterMs: number;
  };
  providers: Record<string, ProviderHealthState>;
  symbols: Record<
    string,
    {
      feedStatus: FeedStatus;
      sourceClassification: QuoteSourceClassification;
      isSyntheticSpread: boolean;
      isAuthoritativeExecutionPrice: boolean;
      provider: string;
      dataSource?: string;
      ageMs: number;
      lastProviderTickAt: number;
      lastServerReceiveAt: number;
      sequence: number;
      bid: number;
      ask: number;
      spreadPips: number;
    }
  >;
}

export interface PairConfig {
  symbol: string;
  pipMultiplier: number;
  digits: number;
  contractSize: number;
  baseAsset: string;
  quoteAsset: string;
  minLot: number;
  maxLot: number;
  lotStep: number;
  baseSpreadPips: number;
  typicalDailyRangePips: number;
  isForex: boolean;
}
