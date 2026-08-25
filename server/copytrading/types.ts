export type MasterTraderStyle = 
  | 'SMC Liquidity Scalper'
  | 'ICT Institutional Day Trader'
  | 'Prop Firm FTMO Pass Specialist'
  | 'Macro Quant AI Multi-Pair'
  | 'Gold & Silver Volatility Master'
  | 'High-Frequency Low-Drawdown';

export type BrokerType = 
  | 'IC Markets (Raw Spread)'
  | 'Pepperstone Pro ECN'
  | 'cTrader ECN Zero'
  | 'Exness Pro Raw'
  | 'FTMO Prop Broker'
  | 'Darwinex Zero Institutional';

export interface MasterTraderRecord {
  id: string;
  name: string;
  handle: string;
  strategyCode?: string;
  algoIcon?: string;
  avatar?: string;
  country: string;
  countryCode: string;
  flag: string;
  verifiedBadge: boolean;
  tier: 'TITANIUM' | 'ELITE' | 'MASTER' | 'PRO';
  broker: BrokerType;
  accountNumberMasked: string;
  tradingStyle: MasterTraderStyle;
  bio: string;
  establishedDays: number;
  
  // Realized Performance Metrics
  roiMonth: number; // %
  roi3Months: number; // %
  roiAllTime: number; // %
  winRate: number; // %
  profitFactor: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number; // %
  avgTradeDuration: string;
  totalTrades: number;
  
  // Assets & Community
  aumUSD: number; // Total AUM in USD
  copiersCount: number;
  performanceFeePercent: number; // e.g. 15% - 25% High Watermark
  minCapitalUSD: number;
  riskScore: number; // 1 (safest) - 10 (aggressive)
  recommendedCapital: number;
  
  // Security & Ingest Webhook
  webhookSecret: string;
  apiBridgeStatus: 'CONNECTED' | 'STREAMING' | 'PAUSED' | 'DISCONNECTED';
  lastPingAt: string;
  
  // Chart Visuals
  equityCurve90d: { day: string; balancePercent: number; ddPercent: number }[];
  monthlyReturns: { month: string; returnPercent: number }[];
  tradedPairsDistribution: { symbol: string; percent: number }[];
  recentTrades: MasterTradeRecord[];
}

export interface MasterTradeRecord {
  id: string;
  masterId: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  closePrice?: number;
  currentPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  pnlUSD: number;
  pips: number;
  openTime: string;
  closeTime?: string;
  status: 'OPEN' | 'CLOSED';
  rMultiple?: number;
}

export interface CopierSubscription {
  id: string;
  userId: string;
  userEmail: string;
  masterId: string;
  allocatedAmountUSD: number;
  copyMode: 'PROPORTIONAL' | 'FIXED_LOT';
  fixedLotSize?: number;
  riskMultiplier: number; // 0.25 to 3.0
  maxDailyLossStopPercent: number; // 1% to 5%
  maxDrawdownUnfollowPercent: number; // 5% to 20%
  copyStopLoss: boolean;
  copyTakeProfit: boolean;
  antiSlippageLimitPips: number;
  status: 'ACTIVE' | 'PAUSED' | 'STOPPED';
  createdAt: string;
  updatedAt: string;
  
  // Realized stats for this subscription
  realizedProfitUSD: number;
  performanceFeesPaidUSD: number;
  highWatermarkUSD: number;
  totalCopiedTrades: number;
  winningTrades: number;
}

export interface LiveCopiedPosition {
  id: string;
  subscriptionId: string;
  userId: string;
  masterId: string;
  masterTradeId: string;
  masterName: string;
  masterAvatar?: string;
  masterCode?: string;
  algoIcon?: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  masterLots: number;
  userLots: number;
  masterEntryPrice: number;
  userEntryPrice: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  pnlUSD: number;
  pnlPips: number;
  openTime: number;
  slippagePips: number;
  status: 'ACTIVE' | 'CLOSED';
  closeTime?: number;
  closePrice?: number;
  exitReason?: string;
}

export interface SignalIngestPayload {
  secret: string;
  action: 'OPEN' | 'CLOSE' | 'MODIFY';
  tradeId: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  price: number;
  stopLoss?: number;
  takeProfit?: number;
  timestamp?: number;
}

export interface SignalExecutionAudit {
  id: string;
  timestamp: string;
  masterId: string;
  masterName: string;
  action: 'OPEN' | 'CLOSE' | 'MODIFY';
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  copiersExecuted: number;
  avgLatencyMs: number;
  avgSlippagePips: number;
  status: 'SUCCESS' | 'PARTIAL' | 'REJECTED';
  detail: string;
}
