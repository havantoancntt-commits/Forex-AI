export type SMCType = 'BULLISH_OB' | 'BEARISH_OB' | 'BULLISH_FVG' | 'BEARISH_FVG' | 'BSL_SWEEP' | 'SSL_SWEEP' | 'JUDAS_SWING' | 'BREAKER_BLOCK';

export interface SMCOrderBlock {
  id: string;
  symbol: string;
  timeframe: string;
  type: 'DEMAND_OB' | 'SUPPLY_OB' | 'BREAKER_BLOCK';
  highPrice: number;
  lowPrice: number;
  midPrice: number;
  mitigated: boolean;
  mitigationPercent: number;
  volumeScore: number; // 0-100
  formedAt: string;
  strength: 'HIGH' | 'EXTREME' | 'MODERATE';
}

export interface FairValueGap {
  id: string;
  symbol: string;
  timeframe: 'M5' | 'M15' | 'H1' | 'H4';
  type: 'BULLISH_FVG' | 'BEARISH_FVG';
  topPrice: number;
  bottomPrice: number;
  imbalancePips: number;
  midpointPrice: number;
  mitigated: boolean;
  mitigationPercent: number; // 0 - 100%
  status: 'FRESH' | 'PARTIALLY_MITIGATED' | 'FULLY_MITIGATED';
  formedTime: string;
  confluenceScore: number;
}

export interface LiquiditySweepEvent {
  id: string;
  symbol: string;
  type: 'BSL_SWEEP' | 'SSL_SWEEP' | 'JUDAS_SWING' | 'EQUAL_HIGHS' | 'EQUAL_LOWS';
  sweepPrice: number;
  reversalPrice: number;
  sweepPips: number;
  displacementSpeed: 'RAPID' | 'VERY_HIGH' | 'NORMAL';
  institutionalIntent: 'Manipulation / Stop Hunt' | 'Distribution' | 'Accumulation' | 'Liquidity Grab';
  timestamp: number;
  timeAgo: string;
  confirmed: boolean;
}

export interface SessionKillzone {
  id: string;
  name: string;
  session: 'London Open' | 'New York Open' | 'London Close' | 'Asian Range Liquidity';
  timeUtc: string;
  timeLocalVN: string;
  timeLocalEST: string;
  status: 'ACTIVE_NOW' | 'UPCOMING' | 'CLOSED';
  minutesRemaining: number;
  formattedCountdown: string;
  volatilityIndex: number; // 0-100
  historicalWinRate: number; // %
  recommendedPairs: string[];
  keyCharacteristic: string;
}

export interface SMCConfluenceSetup {
  id: string;
  symbol: string;
  timeframe: string;
  bias: 'STRONG_BULLISH' | 'BULLISH' | 'BEARISH' | 'STRONG_BEARISH';
  institutionalIntent: 'Accumulation' | 'Manipulation / Judas Swing' | 'Distribution' | 'Institutional Expansion';
  grade: 'A+' | 'A' | 'B+';
  confluenceScore: number; // 0-100
  entryZoneLow: number;
  entryZoneHigh: number;
  optimalEntryPrice: number;
  invalidationSL: number;
  slPips: number;
  tp1LiquidityTarget: number;
  tp1Pips: number;
  tp1Ratio: string;
  tp2HtfTarget: number;
  tp2Pips: number;
  tp2Ratio: string;
  tp3ExpansionTarget: number;
  tp3Pips: number;
  tp3Ratio: string;
  orderBlockRef: string;
  fvgRef: string;
  reasoning: string;
  liquidityPool: 'Buy-Side Liquidity (BSL)' | 'Sell-Side Liquidity (SSL)' | 'Internal Range Liquidity (IRL)';
  status: 'READY' | 'TRIGGERED' | 'EXPIRED';
  timestamp: number;
}

export interface SMCLiquidityHeatmapPair {
  symbol: string;
  currentPrice: number;
  change24h: number;
  orderFlowBias: 'Bullish' | 'Bearish' | 'Equilibrium';
  premiumDiscountZone: 'PREMIUM (Expensive - Look to Sell)' | 'DISCOUNT (Cheap - Look to Buy)' | 'EQUILIBRIUM (50% Fair Value)';
  equilibriumPrice: number;
  nearestDemandOB: number;
  nearestSupplyOB: number;
  openFvgCount: number;
  liquidityPoolAbove: number; // BSL
  liquidityPoolBelow: number; // SSL
  smartMoneyActivityScore: number; // 0-100
}
