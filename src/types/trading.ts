export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1' | 'W1';

export type ExecutionMode = 'manual' | 'semi-auto' | 'full-auto';

export type AccountMode = 'paper' | 'demo' | 'live';

export type MarketRegimeType = 
  | 'Strong Bullish Trend' 
  | 'Strong Bearish Trend' 
  | 'Weak Trend' 
  | 'Range / Consolidation' 
  | 'High Volatility Spike' 
  | 'Low Liquidity' 
  | 'Breakout Expansion' 
  | 'News-Driven Market';

export interface Candle {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema20?: number;
  ema50?: number;
  ema200?: number;
  rsi?: number;
  atr?: number;
  upperBB?: number;
  lowerBB?: number;
}

export interface OrderBookLevel {
  price: number;
  lots: number;
  orders: number;
}

export type QuoteSourceClassification =
  | 'BROKER_BID_ASK'
  | 'CRYPTO_EXCHANGE'
  | 'AGGREGATED_REFERENCE'
  | 'DEMO'
  | 'SIMULATED';

export interface ForexPairQuote {
  symbol: string;
  baseCurrency: string;
  quoteCurrency: string;
  displayName: string;
  bid: number;
  ask: number;
  spreadPips: number;
  digits: number;
  pipSize: number;
  change24h: number;
  changePercent24h: number;
  high24h: number;
  low24h: number;
  volatilityPips: number;
  liquidityIndex: number; // 0-100
  regime: MarketRegimeType;
  primaryTrend: 'Bullish' | 'Bearish' | 'Neutral';
  h1Trend: 'Bullish' | 'Bearish' | 'Neutral';
  m15Trend: 'Bullish' | 'Bearish' | 'Neutral';
  m5Trend: 'Bullish' | 'Bearish' | 'Neutral';
  isSpreadAbnormal: boolean;
  isPriceSpike: boolean;
  session: 'London' | 'New York' | 'Tokyo' | 'Sydney' | 'London/NY Overlap' | 'Asian Session';
  lastUpdated: number;
  receivedAt?: number;
  providerTimestamp?: number;
  dataAgeMs?: number;
  sequence?: number;
  feedStatus?:
    | 'LIVE'
    | 'DELAYED'
    | 'STALE'
    | 'DISCONNECTED'
    | 'INVALID'
    | 'DEMO'
    | 'SIMULATED'
    | 'REFERENCE_DATA'
    | 'UNAVAILABLE'
    | 'DATA_UNAVAILABLE'
    | 'WEEKEND_CLOSED';
  sourceClassification?: QuoteSourceClassification;
  isSyntheticSpread?: boolean;
  isAuthoritativeExecutionPrice?: boolean;
  connectionStatus?: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED' | 'DEGRADED';
  dataSource?: string;
  provider?: string;
  normalizedSymbol?: string;
  tickDirection?: 'up' | 'down' | 'neutral';
  orderBook?: {
    bids: OrderBookLevel[];
    asks: OrderBookLevel[];
  };
}

export interface CurrencyStrength {
  currency: string;
  score: number; // -10.0 to +10.0
  bias: 'STRONGLY BULLISH' | 'BULLISH' | 'NEUTRAL' | 'BEARISH' | 'STRONGLY BEARISH';
  relativeStrength: number; // 0-100%
  color: string;
}

export interface MarketSessionInfo {
  name: string;
  city: string;
  country: string;
  openUtc: number; // hour in UTC (0-24)
  closeUtc: number; // hour in UTC (0-24)
  isOpen: boolean;
  progressPercent: number;
  volatilityMultiplier: number;
  status: 'OPEN' | 'CLOSED' | 'CLOSING SOON' | 'OPENING SOON';
  secondsRemaining: number;
  formattedCountdown: string;
  nextEvent: 'OPENS' | 'CLOSES';
  optimalPairs: string[];
  bestStrategies: string[];
  localTime: string;
  localTimezone: string;
  characteristic: string;
}

export interface GlobalForexMarketStatus {
  isMarketOpen: boolean;
  statusText: string;
  utcTime: string;
  utcTimestamp: number;
  isLondonNewYorkOverlap: boolean;
  activeSessionName: string;
  activeSessionsCount: number;
  totalMarketVolatilityScore: number;
  marketPhase: 'HIGH_LIQUIDITY' | 'PEAK_OVERLAP' | 'MEDIUM_LIQUIDITY' | 'LOW_LIQUIDITY' | 'WEEKEND_CLOSED' | 'ROLLOVER_SPREAD_EXPANSION';
  marketPhaseLabel: string;
  weekendCountdown: {
    isWeekend: boolean;
    secondsRemaining: number;
    formattedTime: string;
    eventLabel: string;
    targetUtcTime: string;
  };
  nextSessionEvent: {
    sessionName: string;
    action: 'OPENS' | 'CLOSES';
    secondsRemaining: number;
    formattedCountdown: string;
    label: string;
    city: string;
  };
  sessions: MarketSessionInfo[];
  worldClocks: {
    city: string;
    code: string;
    timezone: string;
    time: string;
    date: string;
    isDay: boolean;
  }[];
}

export interface TimeframeAnalysis {
  timeframe: Timeframe;
  trend: 'Bullish' | 'Bearish' | 'Neutral';
  structure: 'BOS (Break of Structure)' | 'CHoCH (Change of Character)' | 'Higher Highs' | 'Lower Lows' | 'Range';
  rsi: number;
  rsiState: 'Overbought' | 'Oversold' | 'Bullish Momentum' | 'Bearish Momentum' | 'Neutral';
  supportLevel: number;
  resistanceLevel: number;
  orderBlock?: {
    type: 'Demand' | 'Supply';
    top: number;
    bottom: number;
  };
  alignmentScore: number; // 0-100
}

export interface MultiTimeframeConfluence {
  symbol: string;
  primaryTimeframe: Timeframe;
  confluenceScore: number; // 0-100
  bias: 'STRONG BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG SELL' | 'NO TRADE';
  timeframes: {
    M5: TimeframeAnalysis;
    M15: TimeframeAnalysis;
    H1: TimeframeAnalysis;
    H4: TimeframeAnalysis;
    D1: TimeframeAnalysis;
  };
  conflictDetected: boolean;
  conflictReason?: string;
}

export type SignalAction = 'BUY' | 'SELL' | 'NO_TRADE';
export type SignalQualityTier = 'NO TRADE' | 'WEAK' | 'WATCH' | 'STRONG' | 'HIGH QUALITY' | 'EXTREME CONFLUENCE';
export type SignalStatus = 'WAITING' | 'ACTIVE' | 'INVALIDATED' | 'EXECUTED' | 'CLOSED';

export interface ScoreFactor {
  name: string;
  points: number;
  maxPoints: number;
  positive: boolean;
  description: string;
}

export interface AISignal {
  id: string;
  symbol: string;
  action: SignalAction;
  qualityTier: SignalQualityTier;
  confidenceScore: number | null; // 0-100 or null if unavailable
  entryZone: {
    min: number;
    max: number;
    optimal: number;
  };
  stopLoss: number;
  stopLossPips: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  riskRewardRatio: number;
  invalidationLevel: number;
  breakEvenLevel: number;
  trailingStopTriggerPips: number;
  marketRegime: MarketRegimeType;
  status: SignalStatus;
  createdAt: number;
  expiresAt: number;
  scoreBreakdown: ScoreFactor[];
  aiReasoning: string;
  strategyName: string;
  riskCheckPassed: boolean;
  riskCheckDetails: string[];
  ohlcvSource?: string;
  backtestWinRate?: number;
  backtestProfitFactor?: number;
}

export interface AutoTradeConfig {
  minScoreThreshold: number;
  autoTrailingStop: boolean;
  autoBreakEven: boolean;
  maxConcurrentAutoPositions: number;
  cooldownMinutesPerSymbol: number;
  activeSessions: Record<string, boolean>;
  activePairs: Record<string, boolean>;
  enabledStrategies: Record<string, boolean>;
}

export interface Position {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2?: number;
  takeProfit3?: number;
  trailingStopActive: boolean;
  trailingStopPips?: number;
  isBreakEven: boolean;
  openTime: number;
  pnl: number;
  pnlPips: number;
  pnlPercentage: number;
  commission: number;
  swap: number;
  accountMode: AccountMode;
  signalId?: string;
  strategyName?: string;
}

export interface AccountSummary {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  floatingPnl: number;
  dailyPnl: number;
  dailyPnlPercent: number;
  currency: string;
  accountMode: AccountMode;
  openPositionsCount: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  sharpeRatio: number;
  isProvisionalEquity?: boolean;
  snapshotVersion?: number;
}

export interface RiskSettings {
  riskPerTradePercent: number; // e.g. 0.5%, 1.0%
  maxDailyLossPercent: number; // e.g. 3.0%
  maxDrawdownPercent: number; // e.g. 8.0%
  maxOpenPositions: number; // e.g. 4
  maxPortfolioExposurePercent: number; // e.g. 5.0%
  maxConsecutiveLosses: number; // e.g. 3
  maxSpreadPipsAllowed: number; // e.g. 2.5 pips
  maxSlippagePips: number; // e.g. 1.0 pip
  haltOnHighImpactNews: boolean;
  newsBufferMinutesBefore: number; // e.g. 15 mins
  newsBufferMinutesAfter: number; // e.g. 15 mins
  allowCorrelatedPairs: boolean;
  isTradingHalted: boolean;
  haltReason?: string;
}

export interface StrategyRule {
  id: string;
  indicator: 'EMA' | 'RSI' | 'MACD' | 'ATR' | 'MarketStructure' | 'Spread' | 'Session' | 'MultiTimeframe';
  operator: '>' | '<' | '>=' | '<=' | '==' | 'Crosses Above' | 'Crosses Below' | 'Equals';
  value: string | number;
  logicalOp: 'AND' | 'OR';
}

export interface TradingStrategy {
  id: string;
  name: string;
  category: 'Trend Following' | 'Breakout' | 'Pullback' | 'Mean Reversion' | 'Momentum' | 'Scalping' | 'Smart Money Concepts' | 'AI Adaptive';
  description: string;
  timeframe: Timeframe;
  symbols: string[];
  rules: StrategyRule[];
  minConfidenceScore: number;
  winRate: number;
  profitFactor: number;
  totalTrades: number;
  isActive: boolean;
  isAdaptive: boolean;
}

export interface BacktestConfig {
  symbol: string;
  timeframe: Timeframe;
  strategyId: string;
  startDate: string;
  endDate: string;
  initialBalance: number;
  riskPerTradePercent: number;
  spreadPips: number;
  commissionPerLot: number;
  slippagePips: number;
}

export interface BacktestTrade {
  id: string;
  type: 'BUY' | 'SELL';
  openTime: string;
  closeTime: string;
  openPrice: number;
  closePrice: number;
  pnl: number;
  pnlPips: number;
  rMultiple: number;
  outcome: 'WIN' | 'LOSS' | 'BE';
  balanceAfter: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  profitFactor: number;
  expectancyR: number;
  netProfit: number;
  roiPercent: number;
  maxDrawdownPercent: number;
  maxDrawdownAmount: number;
  sharpeRatio: number;
  sortinoRatio: number;
  averageWin: number;
  averageLoss: number;
  riskRewardAchieved: number;
  consecutiveWinsMax: number;
  consecutiveLossesMax: number;
  equityCurve: { date: string; balance: number; drawdown: number }[];
  monteCarloSimulations: { run: number; finalEquity: number; maxDrawdown: number }[];
  walkForwardEfficiency: number;
}

export interface EconomicNewsEvent {
  id: string;
  currency: string;
  title: string;
  time: string;
  timestamp?: number;
  status?: 'UPCOMING' | 'RELEASED' | 'IN_BLACKOUT';
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  forecast: string;
  previous: string;
  actual?: string;
  aiSentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'HIGH RISK';
  aiAnalysis: string;
  minutesUntil: number;
}

export interface BrokerConfig {
  id: string;
  name: string;
  type: 'MetaTrader 5 (MT5 Bridge)' | 'cTrader Open API' | 'OANDA v20 REST' | 'Interactive Brokers Bridge' | 'Forex.com API';
  environment: 'demo' | 'live';
  accountId: string;
  server?: string;
  apiKeyMasked: string;
  status: 'Connected' | 'Disconnected' | 'Unauthorized' | 'Rate Limited' | 'Broker Error';
  pingMs: number;
  lastConnected: number;
}

export interface SystemHealth {
  marketDataStatus: 'CONNECTED' | 'RECONNECTING' | 'ERROR';
  transportKind?: 'WEBSOCKET' | 'SSE' | 'POLLING' | 'DISCONNECTED';
  feedOverallStatus?: 'LIVE' | 'DELAYED' | 'DEGRADED' | 'DISCONNECTED' | 'WEEKEND_CLOSED';
  aiEngineStatus: 'ACTIVE' | 'PROCESSING' | 'PAUSED';
  brokerStatus: 'CONNECTED' | 'STANDBY' | 'DISCONNECTED';
  riskEngineStatus: 'ACTIVE' | 'TRADING HALTED';
  autoTradingState: ExecutionMode;
  accountMode: AccountMode;
  latencyMs: number;
  lastHeartbeat: number;
  lastMarketUpdate?: number;
  lastAccountUpdate?: number;
  snapshotVersion?: number;
  lastRecoveryEvent?: {
    reason: string;
    outcome: string;
    startedAt: number;
    completedAt: number;
    durationMs: number;
    error?: string;
  } | null;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  suggestedPrompts?: string[];
  contextData?: {
    symbol?: string;
    bias?: string;
    confluence?: number;
  };
}

export interface JournalEntry {
  id: string;
  positionId: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  openTime: number;
  closeTime: number;
  lots: number;
  pnl: number;
  pnlPips: number;
  pnlPercent: number;
  rMultiple: number;
  strategyName: string;
  marketRegime: MarketRegimeType;
  aiTradeScore: number | null;
  aiReasoning: string;
  aiPostMortem?: string;
  exitReason?: string;
  commission?: number;
  swap?: number;
  grossPnl?: number;
  stopLoss?: number;
  takeProfit?: number;
  durationMs?: number;
  durationFormatted?: string;
  accountMode?: AccountMode;
  userNotes?: string;
  mistakeTags?: (string | 'Overtrading' | 'Revenge Trade' | 'Moved SL' | 'Early Exit' | 'Good Discipline' | 'Followed Rule' | 'Target Hit' | 'Disciplined Stop')[];
}

export type SmartDeleteFilterType =
  | 'losses'
  | 'wins'
  | 'olderThan'
  | 'symbol'
  | 'manualExits'
  | 'tpExits'
  | 'slExits'
  | 'largeLosses';

export interface SmartDeleteOptions {
  mode: 'selected' | 'filter' | 'all';
  tradeIds?: string[];
  filterType?: SmartDeleteFilterType;
  filterParam?: {
    days?: number;
    symbol?: string;
    thresholdLoss?: number;
  };
  resetBalance?: boolean;
  autoBackup?: boolean;
}

export interface DataBackupSnapshot {
  id: string;
  name: string;
  userId: string;
  timestamp: number;
  createdAt: string;
  type: 'AUTO' | 'MANUAL' | 'MILESTONE' | 'EMERGENCY';
  summary: {
    accountBalance: number;
    openPositionsCount: number;
    closedPositionsCount: number;
    journalCount: number;
    customStrategiesCount: number;
    riskPerTradePercent: number;
    isVip: boolean;
  };
  integrityHash: string;
  data?: any;
}

export interface BackupStatus {
  isAutoSyncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncTimestamp: number;
  syncState: 'SYNCED' | 'SYNCING' | 'OFFLINE_SAVED' | 'ERROR';
  totalSnapshots: number;
  storageUsageKb: number;
  integrityScore: number;
  autoBackupIntervalMinutes: number;
}
