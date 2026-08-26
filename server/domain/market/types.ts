export type DataMode = 'LIVE' | 'DEMO' | 'SIMULATED';

export type FeedStatus =
  | 'LIVE'
  | 'DEMO'
  | 'SIMULATED'
  | 'STALE'
  | 'DISCONNECTED'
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
  bid: number;
  ask: number;
  mid: number;
  spreadPips: number;
  high24h: number;
  low24h: number;
  change24h: number;
  change24hPercent: number;
  volume24h: number;
  volume24hSource: VolumeSource;
  timestamp: number;
  dataMode: DataMode;
  feedStatus: FeedStatus;
  depth: MarketDepth;
  regime: 'Strong Bullish Trend' | 'Strong Bearish Trend' | 'Range / Consolidation' | 'High Volatility Spike' | 'Market Closed';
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
