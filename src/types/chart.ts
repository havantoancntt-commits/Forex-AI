export type ChartType = 'CANDLE' | 'HEIKIN_ASHI' | 'HOLLOW_CANDLE' | 'AREA_GLOW' | 'LINE';

export type SubChartType = 'RSI' | 'MACD' | 'ATR' | 'NONE';

export interface CandleData {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  // Calculated Indicators
  ema20?: number;
  ema50?: number;
  ema200?: number;
  upperBB?: number;
  middleBB?: number;
  lowerBB?: number;
  rsi?: number;
  macd?: number;
  signal?: number;
  histogram?: number;
  atr?: number;
  // Heikin Ashi values
  haOpen?: number;
  haHigh?: number;
  haLow?: number;
  haClose?: number;
}

export interface OrderBlockZone {
  id: string;
  type: 'BULLISH_DEMAND' | 'BEARISH_SUPPLY';
  topPrice: number;
  bottomPrice: number;
  startIndex: number;
  endIndex: number;
  mitigated: boolean;
  timeframe: string;
  label: string;
}

export interface FairValueGap {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  topPrice: number;
  bottomPrice: number;
  index: number;
  time: string;
}

export interface StructuralLevel {
  id: string;
  type: 'BOS_BULL' | 'BOS_BEAR' | 'CHOCH_BULL' | 'CHOCH_BEAR' | 'SWING_HIGH' | 'SWING_LOW';
  price: number;
  index: number;
  time: string;
  label: string;
}

export interface FiboLevel {
  ratio: number;
  price: number;
  label: string;
  isGoldenPocket?: boolean;
}

export interface ChartDrawing {
  id: string;
  type: 'HORIZONTAL_LINE' | 'TREND_LINE' | 'RULER' | 'POSITION_PREVIEW';
  price1: number;
  price2?: number;
  index1: number;
  index2?: number;
  color?: string;
}
