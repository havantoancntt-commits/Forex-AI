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

export interface MasterTradeRecord {
  id: string;
  masterId?: string;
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
  openTime?: string;
  closeTime?: string;
  status?: 'OPEN' | 'CLOSED';
  rMultiple?: number;
}

export interface MasterTrader {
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
  
  // Performance Metrics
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
  
  // Financial & Community Metrics
  aumUSD: number; // Assets under management in USD
  copiersCount: number;
  performanceFeePercent: number; // e.g. 15% - 25%
  minCapitalUSD: number;
  riskScore: number; // 1 (safest) - 10 (aggressive)
  recommendedCapital: number;
  
  // Webhook / Bridge
  webhookSecret?: string;
  apiBridgeStatus?: 'CONNECTED' | 'STREAMING' | 'PAUSED' | 'DISCONNECTED';
  lastPingAt?: string;
  
  // User Relationship
  isCopiedByUser?: boolean;
  userAllocatedUSD?: number;
  userRiskMultiplier?: number;
  userProfitEarnedUSD?: number;
  userCopyMode?: 'PROPORTIONAL' | 'FIXED_LOT';
  
  // Visual Chart Data
  equityCurve90d: { day: string; balancePercent: number; ddPercent: number }[];
  monthlyReturns: { month: string; returnPercent: number }[];
  tradedPairsDistribution: { symbol: string; percent: number }[];
  recentTrades: MasterTradeRecord[];
}

export interface CopiedPosition {
  id: string;
  subscriptionId?: string;
  userId?: string;
  masterId: string;
  masterTradeId?: string;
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
  closePrice?: number;
  closeTime?: number;
  exitReason?: string;
}

export interface CopierSubscription {
  id: string;
  userId: string;
  userEmail: string;
  masterId: string;
  allocatedAmountUSD: number;
  copyMode: 'PROPORTIONAL' | 'FIXED_LOT';
  fixedLotSize?: number;
  riskMultiplier: number;
  maxDailyLossStopPercent: number;
  maxDrawdownUnfollowPercent: number;
  copyStopLoss: boolean;
  copyTakeProfit: boolean;
  antiSlippageLimitPips: number;
  status: 'ACTIVE' | 'PAUSED' | 'STOPPED';
  createdAt: string;
  updatedAt: string;
  realizedProfitUSD: number;
  performanceFeesPaidUSD: number;
  highWatermarkUSD: number;
  totalCopiedTrades: number;
  winningTrades: number;
}

export interface CopyTradingConfig {
  masterId: string;
  allocatedAmountUSD: number;
  copyMode: 'PROPORTIONAL' | 'FIXED_LOT';
  fixedLotSize?: number;
  riskMultiplier: number; // 0.25 to 3.0
  maxDailyLossStopPercent: number; // 1% to 5% (FTMO safe)
  maxDrawdownUnfollowPercent: number; // 5% to 20%
  copyStopLoss: boolean;
  copyTakeProfit: boolean;
  antiSlippageLimitPips: number;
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

export interface CopyDashboardStats {
  totalAllocatedUSD: number;
  activeCopiesCount: number;
  openPositionsCount: number;
  realizedProfitUSD: number;
  unrealizedPnlUSD: number;
  totalFeesPaidUSD: number;
  winRate: number;
  closedTradesCount: number;
}
