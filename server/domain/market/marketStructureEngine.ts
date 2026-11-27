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
        let filled = false;
        for (let k = i + 1; k < candles.length; k++) {
          if (candles[k].low <= c1.high) {
            filled = true;
            break;
          }
        }
        fvgs.push({
          id: `FVG-BULL-${c3.timestamp}`,
          type: 'BULLISH',
          topPrice: c3.low,
          bottomPrice: c1.high,
          midPrice: parseFloat(((c3.low + c1.high) / 2).toFixed(5)),
          timeframe,
          timestamp: candles[i - 1].timestamp,
          filled,
        });
      }

      // Bearish FVG: Candle 3 high < Candle 1 low
      if (c3.high < c1.low) {
        let filled = false;
        for (let k = i + 1; k < candles.length; k++) {
          if (candles[k].high >= c1.low) {
            filled = true;
            break;
          }
        }
        fvgs.push({
          id: `FVG-BEAR-${c3.timestamp}`,
          type: 'BEARISH',
          topPrice: c1.low,
          bottomPrice: c3.high,
          midPrice: parseFloat(((c1.low + c3.high) / 2).toFixed(5)),
          timeframe,
          timestamp: candles[i - 1].timestamp,
          filled,
        });
      }
    }

    return fvgs;
  }

  /**
   * Detects Institutional Order Blocks (last opposite candle before impulsive BOS/displacement)
   * and tracks whether subsequent price action has mitigated them.
   */
  public detectOrderBlocks(candles: Candle[], timeframe: string = 'H1'): OrderBlock[] {
    const blocks: OrderBlock[] = [];
    if (candles.length < 6) return blocks;

    // Average body size for displacement validation
    let bodySum = 0;
    for (const c of candles) bodySum += Math.abs(c.close - c.open);
    const avgBody = bodySum / candles.length || 0.0001;

    for (let i = 2; i < candles.length - 1; i++) {
      const obCandle = candles[i - 1];
      const dispCandle = candles[i];
      const followCandle = candles[i + 1];
      const dispBody = Math.abs(dispCandle.close - dispCandle.open);

      // Bullish OB: Bearish candle immediately preceding strong bullish displacement
      if (
        obCandle.close < obCandle.open &&
        dispCandle.close > dispCandle.open &&
        dispBody >= avgBody * 1.15 &&
        followCandle.close > obCandle.high
      ) {
        let mitigated = false;
        let mitigatedTimestamp: number | undefined;
        for (let k = i + 2; k < candles.length; k++) {
          if (candles[k].low <= obCandle.low) {
            mitigated = true;
            mitigatedTimestamp = candles[k].timestamp;
            break;
          }
        }
        blocks.push({
          id: `OB-BULL-${obCandle.timestamp}`,
          type: 'BULLISH',
          high: parseFloat(Math.max(obCandle.open, obCandle.high).toFixed(5)),
          low: parseFloat(obCandle.low.toFixed(5)),
          timeframe,
          timestamp: obCandle.timestamp,
          mitigated,
          mitigatedTimestamp,
        });
      }

      // Bearish OB: Bullish candle immediately preceding strong bearish displacement
      if (
        obCandle.close > obCandle.open &&
        dispCandle.close < dispCandle.open &&
        dispBody >= avgBody * 1.15 &&
        followCandle.close < obCandle.low
      ) {
        let mitigated = false;
        let mitigatedTimestamp: number | undefined;
        for (let k = i + 2; k < candles.length; k++) {
          if (candles[k].high >= obCandle.high) {
            mitigated = true;
            mitigatedTimestamp = candles[k].timestamp;
            break;
          }
        }
        blocks.push({
          id: `OB-BEAR-${obCandle.timestamp}`,
          type: 'BEARISH',
          high: parseFloat(obCandle.high.toFixed(5)),
          low: parseFloat(Math.min(obCandle.open, obCandle.low).toFixed(5)),
          timeframe,
          timestamp: obCandle.timestamp,
          mitigated,
          mitigatedTimestamp,
        });
      }
    }

    return blocks;
  }

  /**
   * Detects Liquidity Sweeps (Stop Hunt / Turtle Soup):
   * Wick breaches recent swing liquidity pool while body closes back inside range.
   */
  public detectLiquiditySweeps(candles: Candle[], timeframe: string = 'H1'): StructureEvent[] {
    const sweeps: StructureEvent[] = [];
    if (candles.length < 15) return sweeps;

    const lookback = 12;
    for (let i = lookback; i < candles.length; i++) {
      const curr = candles[i];
      const window = candles.slice(i - lookback, i);
      const priorHigh = Math.max(...window.map(c => c.high));
      const priorLow = Math.min(...window.map(c => c.low));

      // SSL Sweep (Bullish Reversal Liquidity Hunt)
      if (curr.low < priorLow && curr.close > priorLow && curr.close >= curr.open) {
        sweeps.push({
          id: `SWEEP-BUY-${curr.timestamp}`,
          type: 'LIQUIDITY_SWEEP_BUY',
          price: priorLow,
          timeframe,
          timestamp: curr.timestamp,
          confirmed: true,
          invalidationPrice: curr.low,
          description: `Sell-Side Liquidity Sweep tại đáy ${priorLow} và rút chân đóng nến trên thanh khoản`,
        });
      }

      // BSL Sweep (Bearish Reversal Liquidity Hunt)
      if (curr.high > priorHigh && curr.close < priorHigh && curr.close <= curr.open) {
        sweeps.push({
          id: `SWEEP-SELL-${curr.timestamp}`,
          type: 'LIQUIDITY_SWEEP_SELL',
          price: priorHigh,
          timeframe,
          timestamp: curr.timestamp,
          confirmed: true,
          invalidationPrice: curr.high,
          description: `Buy-Side Liquidity Sweep tại đỉnh ${priorHigh} và đóng nến từ chối giá bên dưới`,
        });
      }
    }

    return sweeps;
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
    const ltfSweeps = this.detectLiquiditySweeps(ltfCandles, 'M15');
    const itfSweeps = this.detectLiquiditySweeps(itfCandles, 'H1');

    const inferSlopeBias = (candles: Candle[]): 'BULLISH' | 'BEARISH' | 'RANGE' => {
      if (candles.length < 6) return 'RANGE';
      const firstClose = candles[0].close;
      const lastClose = candles[candles.length - 1].close;
      const minLow = Math.min(...candles.map(c => c.low));
      const maxHigh = Math.max(...candles.map(c => c.high));
      const totalRange = maxHigh - minLow;
      if (totalRange <= 0) return 'RANGE';
      const netMoveRatio = (lastClose - firstClose) / totalRange;
      let upCloses = 0;
      for (let i = 1; i < candles.length; i++) {
        if (candles[i].close > candles[i - 1].close) upCloses++;
      }
      const upRatio = upCloses / (candles.length - 1);
      if (netMoveRatio > 0.45 && upRatio >= 0.65) return 'BULLISH';
      if (netMoveRatio < -0.45 && upRatio <= 0.35) return 'BEARISH';
      return 'RANGE';
    };

    const getBiasFromEvents = (events: StructureEvent[], candles: Candle[]): 'BULLISH' | 'BEARISH' | 'RANGE' => {
      if (events.length === 0) return inferSlopeBias(candles);
      const last = events[events.length - 1];
      return last.type.includes('BULLISH') ? 'BULLISH' : 'BEARISH';
    };

    const htfTrend = getBiasFromEvents(htfEvents, htfCandles);
    const itfTrend = getBiasFromEvents(itfEvents, itfCandles);
    const ltfExecution = getBiasFromEvents(ltfEvents, ltfCandles);

    const hasConflict =
      (htfTrend === 'BULLISH' && itfTrend === 'BEARISH') ||
      (htfTrend === 'BEARISH' && itfTrend === 'BULLISH') ||
      (htfTrend === 'BULLISH' && ltfExecution === 'BEARISH') ||
      (htfTrend === 'BEARISH' && ltfExecution === 'BULLISH');

    const allOrderBlocks = [
      ...this.detectOrderBlocks(htfCandles, 'H4'),
      ...this.detectOrderBlocks(itfCandles, 'H1'),
    ];
    const activeOrderBlocks = allOrderBlocks.filter(ob => !ob.mitigated).slice(-6);
    const activeFVGs = this.detectFVGs(itfCandles, 'H1').filter(f => !f.filled).slice(-5);

    const primaryBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' =
      htfTrend === 'BULLISH' && itfTrend === 'BULLISH'
        ? 'BULLISH'
        : htfTrend === 'BEARISH' && itfTrend === 'BEARISH'
        ? 'BEARISH'
        : 'NEUTRAL';

    let confluenceScore = 45;
    if (htfTrend === itfTrend && itfTrend === ltfExecution && htfTrend !== 'RANGE') {
      confluenceScore = 88;
    } else if (htfTrend === itfTrend && htfTrend !== 'RANGE') {
      confluenceScore = 76;
    } else if (hasConflict) {
      confluenceScore = 38;
    }

    // Add real SMC structural confirmation bonuses (unmitigated OBs, open FVGs, recent sweep alignment)
    if (primaryBias !== 'NEUTRAL') {
      const alignedOB = activeOrderBlocks.some(ob => ob.type === primaryBias);
      const alignedFVG = activeFVGs.some(f => f.type === primaryBias);
      const alignedSweep = [...ltfSweeps, ...itfSweeps].some(
        sw =>
          (primaryBias === 'BULLISH' && sw.type === 'LIQUIDITY_SWEEP_BUY') ||
          (primaryBias === 'BEARISH' && sw.type === 'LIQUIDITY_SWEEP_SELL')
      );
      if (alignedOB) confluenceScore += 5;
      if (alignedFVG) confluenceScore += 4;
      if (alignedSweep) confluenceScore += 3;
      confluenceScore = Math.min(98, confluenceScore);
    }

    const recentEvents = [...htfEvents, ...itfEvents, ...ltfEvents, ...itfSweeps, ...ltfSweeps]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 12);

    return {
      symbol,
      primaryBias,
      htfTrend,
      itfTrend,
      ltfExecution,
      confluenceScore,
      recentEvents,
      activeOrderBlocks,
      activeFVGs,
      hasConflict,
    };
  }
}

export const marketStructureEngine = new MarketStructureEngine();
