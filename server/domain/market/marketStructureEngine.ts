import { Candle } from './technicalIndicators';

export type StructureEventType =
  | 'BOS_BULLISH'
  | 'BOS_BEARISH'
  | 'CHOCH_BULLISH'
  | 'CHOCH_BEARISH'
  | 'SWING_HIGH'
  | 'SWING_LOW'
  | 'LIQUIDITY_SWEEP_BUY'
  | 'LIQUIDITY_SWEEP_SELL'
  | 'ORDER_BLOCK_BULLISH'
  | 'ORDER_BLOCK_BEARISH'
  | 'FVG_BULLISH'
  | 'FVG_BEARISH';

export interface StructureEvent {
  id: string;
  type: StructureEventType;
  price: number;
  timeframe: string;
  timestamp: number;
  confirmed: boolean;
  invalidationPrice?: number;
  description: string;
}

export interface OrderBlock {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  high: number;
  low: number;
  timeframe: string;
  timestamp: number;
  mitigated: boolean;
  mitigatedTimestamp?: number;
}

export interface FairValueGap {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  topPrice: number;
  bottomPrice: number;
  midPrice: number;
  timeframe: string;
  timestamp: number;
  filled: boolean;
}

export interface MultiTimeframeAnalysisResult {
  symbol: string;
  primaryBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  htfTrend: 'BULLISH' | 'BEARISH' | 'RANGE'; // D1/H4
  itfTrend: 'BULLISH' | 'BEARISH' | 'RANGE'; // H1
  ltfExecution: 'BULLISH' | 'BEARISH' | 'RANGE'; // M15/M5
  confluenceScore: number; // 0 - 100
  recentEvents: StructureEvent[];
  activeOrderBlocks: OrderBlock[];
  activeFVGs: FairValueGap[];
  hasConflict: boolean;
}

export class MarketStructureEngine {
  /**
   * Identifies Swing Highs and Swing Lows using fractal window (e.g., 2 left, 2 right)
   */
  public findSwingPoints(candles: Candle[], window: number = 2): {
    swingHighs: Array<{ index: number; price: number; timestamp: number }>;
    swingLows: Array<{ index: number; price: number; timestamp: number }>;
  } {
    const swingHighs: Array<{ index: number; price: number; timestamp: number }> = [];
    const swingLows: Array<{ index: number; price: number; timestamp: number }> = [];

    for (let i = window; i < candles.length - window; i++) {
      const current = candles[i];
      let isHigh = true;
      let isLow = true;

      for (let j = 1; j <= window; j++) {
        if (candles[i - j].high >= current.high || candles[i + j].high > current.high) {
          isHigh = false;
        }
        if (candles[i - j].low <= current.low || candles[i + j].low < current.low) {
          isLow = false;
        }
      }

      if (isHigh) {
        swingHighs.push({ index: i, price: current.high, timestamp: current.timestamp });
      }
      if (isLow) {
        swingLows.push({ index: i, price: current.low, timestamp: current.timestamp });
      }
    }

    return { swingHighs, swingLows };
  }

  /**
   * Deterministically detects Break of Structure (BOS) and Change of Character (CHOCH)
   */
  public detectMarketStructureBreaks(candles: Candle[], timeframe: string = 'H1'): StructureEvent[] {
    if (candles.length < 10) return [];
    const { swingHighs, swingLows } = this.findSwingPoints(candles, 2);
    const events: StructureEvent[] = [];

    let lastTrend: 'BULLISH' | 'BEARISH' | 'UNKNOWN' = 'UNKNOWN';
    let lastHigh = swingHighs.length > 0 ? swingHighs[0].price : 0;
    let lastLow = swingLows.length > 0 ? swingLows[0].price : 0;

    for (let i = 5; i < candles.length; i++) {
      const c = candles[i];

      // Check break above last swing high
      if (lastHigh > 0 && c.close > lastHigh) {
        const isChoch = lastTrend === 'BEARISH';
        const eventType: StructureEventType = isChoch ? 'CHOCH_BULLISH' : 'BOS_BULLISH';
        events.push({
          id: `STRUC-${timeframe}-${c.timestamp}`,
          type: eventType,
          price: lastHigh,
          timeframe,
          timestamp: c.timestamp,
          confirmed: true,
          invalidationPrice: lastLow > 0 ? lastLow : c.low,
          description: isChoch
            ? `Change of Character (CHOCH) Tăng: Phá đỉnh swing ${lastHigh}`
            : `Break of Structure (BOS) Tăng: Tiếp diễn xu hướng qua đỉnh ${lastHigh}`,
        });
        lastTrend = 'BULLISH';
        lastHigh = c.high;
      }

      // Check break below last swing low
      if (lastLow > 0 && c.close < lastLow) {
        const isChoch = lastTrend === 'BULLISH';
        const eventType: StructureEventType = isChoch ? 'CHOCH_BEARISH' : 'BOS_BEARISH';
        events.push({
          id: `STRUC-${timeframe}-${c.timestamp}`,
          type: eventType,
          price: lastLow,
          timeframe,
          timestamp: c.timestamp,
          confirmed: true,
          invalidationPrice: lastHigh > 0 ? lastHigh : c.high,
          description: isChoch
            ? `Change of Character (CHOCH) Giảm: Phá đáy swing ${lastLow}`
            : `Break of Structure (BOS) Giảm: Tiếp diễn xu hướng qua đáy ${lastLow}`,
        });
        lastTrend = 'BEARISH';
        lastLow = c.low;
      }
    }

    return events;
  }

  /**
   * Detects Fair Value Gaps (3-candle imbalance pattern)
   */
  public detectFVGs(candles: Candle[], timeframe: string = 'H1'): FairValueGap[] {
    const fvgs: FairValueGap[] = [];
    if (candles.length < 3) return fvgs;

    for (let i = 2; i < candles.length; i++) {
      const c1 = candles[i - 2];
      const c3 = candles[i];

      // Bullish FVG: Candle 3 low > Candle 1 high
      if (c3.low > c1.high) {
        fvgs.push({
          id: `FVG-BULL-${c3.timestamp}`,
          type: 'BULLISH',
          topPrice: c3.low,
          bottomPrice: c1.high,
          midPrice: parseFloat(((c3.low + c1.high) / 2).toFixed(5)),
          timeframe,
          timestamp: candles[i - 1].timestamp,
          filled: false,
        });
      }

      // Bearish FVG: Candle 3 high < Candle 1 low
      if (c3.high < c1.low) {
        fvgs.push({
          id: `FVG-BEAR-${c3.timestamp}`,
          type: 'BEARISH',
          topPrice: c1.low,
          bottomPrice: c3.high,
          midPrice: parseFloat(((c1.low + c3.high) / 2).toFixed(5)),
          timeframe,
          timestamp: candles[i - 1].timestamp,
          filled: false,
        });
      }
    }

    return fvgs;
  }

  /**
   * Multi-Timeframe Alignment Synthesizer
   */
  public analyzeMultiTimeframe(params: {
    symbol: string;
    htfCandles: Candle[]; // H4
    itfCandles: Candle[]; // H1
    ltfCandles: Candle[]; // M15
  }): MultiTimeframeAnalysisResult {
    const { symbol, htfCandles, itfCandles, ltfCandles } = params;

    const htfEvents = this.detectMarketStructureBreaks(htfCandles, 'H4');
    const itfEvents = this.detectMarketStructureBreaks(itfCandles, 'H1');
    const ltfEvents = this.detectMarketStructureBreaks(ltfCandles, 'M15');

    const getBiasFromEvents = (events: StructureEvent[]): 'BULLISH' | 'BEARISH' | 'RANGE' => {
      if (events.length === 0) return 'RANGE';
      const last = events[events.length - 1];
      return last.type.includes('BULLISH') ? 'BULLISH' : 'BEARISH';
    };

    const htfTrend = getBiasFromEvents(htfEvents);
    const itfTrend = getBiasFromEvents(itfEvents);
    const ltfExecution = getBiasFromEvents(ltfEvents);

    const hasConflict = (htfTrend === 'BULLISH' && ltfExecution === 'BEARISH') ||
      (htfTrend === 'BEARISH' && ltfExecution === 'BULLISH');

    let confluenceScore = 50;
    if (htfTrend === itfTrend && itfTrend === ltfExecution && htfTrend !== 'RANGE') {
      confluenceScore = 95; // Extreme Multi-Timeframe Alignment
    } else if (htfTrend === itfTrend && htfTrend !== 'RANGE') {
      confluenceScore = 80;
    } else if (hasConflict) {
      confluenceScore = 40;
    }

    const primaryBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' =
      htfTrend === 'BULLISH' && itfTrend === 'BULLISH'
        ? 'BULLISH'
        : htfTrend === 'BEARISH' && itfTrend === 'BEARISH'
        ? 'BEARISH'
        : 'NEUTRAL';

    const activeFVGs = this.detectFVGs(itfCandles, 'H1').slice(-5);
    const recentEvents = [...htfEvents, ...itfEvents, ...ltfEvents]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10);

    return {
      symbol,
      primaryBias,
      htfTrend,
      itfTrend,
      ltfExecution,
      confluenceScore,
      recentEvents,
      activeOrderBlocks: [],
      activeFVGs,
      hasConflict,
    };
  }
}

export const marketStructureEngine = new MarketStructureEngine();
