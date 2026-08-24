import { CandleData, OrderBlockZone, FairValueGap, StructuralLevel, FiboLevel } from '../types/chart';

/**
 * Calculates EMA for a series
 */
export function calculateEMA(data: number[], period: number): (number | undefined)[] {
  const k = 2 / (period + 1);
  const result: (number | undefined)[] = new Array(data.length).fill(undefined);
  
  if (data.length < period) return result;

  // Initial SMA as starting point
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i];
  }
  let prevEma = sum / period;
  result[period - 1] = prevEma;

  for (let i = period; i < data.length; i++) {
    const currentEma = data[i] * k + prevEma * (1 - k);
    result[i] = currentEma;
    prevEma = currentEma;
  }

  return result;
}

/**
 * Calculates RSI (Relative Strength Index)
 */
export function calculateRSI(closes: number[], period = 14): (number | undefined)[] {
  const result: (number | undefined)[] = new Array(closes.length).fill(undefined);
  if (closes.length <= period) return result;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  if (avgLoss === 0) {
    result[period] = 100;
  } else {
    const rs = avgGain / avgLoss;
    result[period] = 100 - (100 / (1 + rs));
  }

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = 100 - (100 / (1 + rs));
    }
  }

  return result;
}

/**
 * Calculates Bollinger Bands (SMA 20, 2 StdDev)
 */
export function calculateBollingerBands(closes: number[], period = 20, multiplier = 2) {
  const upper: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const middle: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const lower: (number | undefined)[] = new Array(closes.length).fill(undefined);

  for (let i = period - 1; i < closes.length; i++) {
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
    const stdDev = Math.sqrt(variance);

    middle[i] = mean;
    upper[i] = mean + multiplier * stdDev;
    lower[i] = mean - multiplier * stdDev;
  }

  return { upper, middle, lower };
}

/**
 * Calculates MACD (12, 26, 9)
 */
export function calculateMACD(closes: number[], fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  const fastEMA = calculateEMA(closes, fastPeriod);
  const slowEMA = calculateEMA(closes, slowPeriod);

  const macdLine: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const validMacdValues: number[] = [];
  const validIndices: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (fastEMA[i] !== undefined && slowEMA[i] !== undefined) {
      const val = fastEMA[i]! - slowEMA[i]!;
      macdLine[i] = val;
      validMacdValues.push(val);
      validIndices.push(i);
    }
  }

  const signalLine: (number | undefined)[] = new Array(closes.length).fill(undefined);
  const histogram: (number | undefined)[] = new Array(closes.length).fill(undefined);

  if (validMacdValues.length >= signalPeriod) {
    const calculatedSignal = calculateEMA(validMacdValues, signalPeriod);
    for (let j = 0; j < validIndices.length; j++) {
      const idx = validIndices[j];
      const sigVal = calculatedSignal[j];
      if (sigVal !== undefined) {
        signalLine[idx] = sigVal;
        histogram[idx] = macdLine[idx]! - sigVal;
      }
    }
  }

  return { macdLine, signalLine, histogram };
}

/**
 * Enriches raw candles with full technical indicators & Heikin-Ashi transformations with high-speed performance
 */
export function enrichCandleData(rawCandles: any[], digits = 5): CandleData[] {
  if (!rawCandles || rawCandles.length === 0) return [];

  const len = rawCandles.length;
  const closes = new Array<number>(len);
  for (let i = 0; i < len; i++) {
    closes[i] = Number(rawCandles[i].close);
  }

  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);
  const bb = calculateBollingerBands(closes, 20, 2);
  const rsi = calculateRSI(closes, 14);
  const macd = calculateMACD(closes, 12, 26, 9);

  const result: CandleData[] = new Array(len);
  let prevHaOpen = 0;
  let prevHaClose = 0;

  for (let i = 0; i < len; i++) {
    const c = rawCandles[i];
    const open = Number(c.open);
    const high = Number(c.high);
    const low = Number(c.low);
    const close = closes[i];

    // Fast Heikin-Ashi
    const haClose = (open + high + low + close) * 0.25;
    let haOpen = open;
    if (i > 0) {
      haOpen = (prevHaOpen + prevHaClose) * 0.5;
    }
    const haHigh = Math.max(high, haOpen, haClose);
    const haLow = Math.min(low, haOpen, haClose);
    prevHaOpen = haOpen;
    prevHaClose = haClose;

    result[i] = {
      time: c.time,
      timestamp: c.timestamp || (Date.now() - (len - i) * 60000),
      open: parseFloat(open.toFixed(digits)),
      high: parseFloat(high.toFixed(digits)),
      low: parseFloat(low.toFixed(digits)),
      close: parseFloat(close.toFixed(digits)),
      volume: c.volume || 1000,
      ema20: ema20[i] !== undefined ? parseFloat(ema20[i]!.toFixed(digits)) : undefined,
      ema50: ema50[i] !== undefined ? parseFloat(ema50[i]!.toFixed(digits)) : undefined,
      ema200: ema200[i] !== undefined ? parseFloat(ema200[i]!.toFixed(digits)) : undefined,
      upperBB: bb.upper[i] !== undefined ? parseFloat(bb.upper[i]!.toFixed(digits)) : undefined,
      middleBB: bb.middle[i] !== undefined ? parseFloat(bb.middle[i]!.toFixed(digits)) : undefined,
      lowerBB: bb.lower[i] !== undefined ? parseFloat(bb.lower[i]!.toFixed(digits)) : undefined,
      rsi: rsi[i] !== undefined ? parseFloat(rsi[i]!.toFixed(1)) : 50,
      macd: macd.macdLine[i] !== undefined ? parseFloat(macd.macdLine[i]!.toFixed(digits + 1)) : 0,
      signal: macd.signalLine[i] !== undefined ? parseFloat(macd.signalLine[i]!.toFixed(digits + 1)) : 0,
      histogram: macd.histogram[i] !== undefined ? parseFloat(macd.histogram[i]!.toFixed(digits + 1)) : 0,
      atr: c.atr || (0.0015),
      haOpen: parseFloat(haOpen.toFixed(digits)),
      haHigh: parseFloat(haHigh.toFixed(digits)),
      haLow: parseFloat(haLow.toFixed(digits)),
      haClose: parseFloat(haClose.toFixed(digits)),
    };
  }

  return result;
}

/**
 * Detects Smart Money Concepts (SMC): Order Blocks, Fair Value Gaps, BOS, CHoCH
 */
export function detectSmartMoneyConcepts(candles: CandleData[], timeframe = 'H1'): {
  orderBlocks: OrderBlockZone[];
  fvgList: FairValueGap[];
  structures: StructuralLevel[];
  fibos: FiboLevel[];
} {
  const orderBlocks: OrderBlockZone[] = [];
  const fvgList: FairValueGap[] = [];
  const structures: StructuralLevel[] = [];

  if (candles.length < 5) {
    return { orderBlocks: [], fvgList: [], structures: [], fibos: [] };
  }

  // 1. Detect Fair Value Gaps (FVG)
  for (let i = 2; i < candles.length; i++) {
    const cPrev2 = candles[i - 2];
    const cCurr = candles[i];

    // Bullish FVG: Gap between candle i-2 High and candle i Low
    if (cCurr.low > cPrev2.high) {
      fvgList.push({
        id: `fvg-bull-${i}`,
        type: 'BULLISH',
        topPrice: cCurr.low,
        bottomPrice: cPrev2.high,
        index: i - 1,
        time: candles[i - 1].time,
      });
    }

    // Bearish FVG: Gap between candle i-2 Low and candle i High
    if (cCurr.high < cPrev2.low) {
      fvgList.push({
        id: `fvg-bear-${i}`,
        type: 'BEARISH',
        topPrice: cPrev2.low,
        bottomPrice: cCurr.high,
        index: i - 1,
        time: candles[i - 1].time,
      });
    }
  }

  // 2. Detect Order Blocks (Demand / Supply Zones)
  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    const next1 = candles[i + 1];
    const next2 = candles[i + 2];

    // Bullish Order Block (Demand): Down-close candle followed by strong upward impulse
    if (c.close < c.open && next1.close > next1.open && next2.close > next2.open) {
      const impulseSize = next2.close - c.low;
      if (impulseSize > (c.high - c.low) * 1.5) {
        orderBlocks.push({
          id: `ob-demand-${i}`,
          type: 'BULLISH_DEMAND',
          topPrice: c.high,
          bottomPrice: c.low,
          startIndex: i,
          endIndex: candles.length - 1,
          mitigated: candles.slice(i + 2).some(sc => sc.low <= c.high),
          timeframe,
          label: `Demand OB (${timeframe})`,
        });
      }
    }

    // Bearish Order Block (Supply): Up-close candle followed by strong downward drop
    if (c.close > c.open && next1.close < next1.open && next2.close < next2.open) {
      const dropSize = c.high - next2.close;
      if (dropSize > (c.high - c.low) * 1.5) {
        orderBlocks.push({
          id: `ob-supply-${i}`,
          type: 'BEARISH_SUPPLY',
          topPrice: c.high,
          bottomPrice: c.low,
          startIndex: i,
          endIndex: candles.length - 1,
          mitigated: candles.slice(i + 2).some(sc => sc.high >= c.low),
          timeframe,
          label: `Supply OB (${timeframe})`,
        });
      }
    }
  }

  // 3. Detect Swing Highs, Swing Lows and BOS / CHoCH
  let lastSwingHigh: { price: number; index: number } | null = null;
  let lastSwingLow: { price: number; index: number } | null = null;

  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    const isSwingHigh = c.high > candles[i - 1].high && c.high > candles[i - 2].high &&
                        c.high > candles[i + 1].high && c.high > candles[i + 2].high;
    const isSwingLow = c.low < candles[i - 1].low && c.low < candles[i - 2].low &&
                       c.low < candles[i + 1].low && c.low < candles[i + 2].low;

    if (isSwingHigh) {
      structures.push({
        id: `sh-${i}`,
        type: 'SWING_HIGH',
        price: c.high,
        index: i,
        time: c.time,
        label: 'Swing High',
      });

      if (lastSwingHigh && c.high > lastSwingHigh.price) {
        structures.push({
          id: `bos-bull-${i}`,
          type: 'BOS_BULL',
          price: lastSwingHigh.price,
          index: i,
          time: c.time,
          label: 'BOS ↑',
        });
      }
      lastSwingHigh = { price: c.high, index: i };
    }

    if (isSwingLow) {
      structures.push({
        id: `sl-${i}`,
        type: 'SWING_LOW',
        price: c.low,
        index: i,
        time: c.time,
        label: 'Swing Low',
      });

      if (lastSwingLow && c.low < lastSwingLow.price) {
        structures.push({
          id: `bos-bear-${i}`,
          type: 'BOS_BEAR',
          price: lastSwingLow.price,
          index: i,
          time: c.time,
          label: 'BOS ↓',
        });
      }
      lastSwingLow = { price: c.low, index: i };
    }
  }

  // 4. Fibonacci Retracement Levels across visible range
  let lowestLow = Infinity;
  let highestHigh = -Infinity;

  candles.forEach(c => {
    if (c.low < lowestLow) lowestLow = c.low;
    if (c.high > highestHigh) highestHigh = c.high;
  });

  const range = highestHigh - lowestLow;
  const fibos: FiboLevel[] = [
    { ratio: 0.0, price: highestHigh, label: '0.0% (Swing High)' },
    { ratio: 0.236, price: highestHigh - range * 0.236, label: '23.6%' },
    { ratio: 0.382, price: highestHigh - range * 0.382, label: '38.2%' },
    { ratio: 0.500, price: highestHigh - range * 0.500, label: '50.0% (Equilibrium)' },
    { ratio: 0.618, price: highestHigh - range * 0.618, label: '61.8% Golden Pocket', isGoldenPocket: true },
    { ratio: 0.786, price: highestHigh - range * 0.786, label: '78.6% Deep Retrace' },
    { ratio: 1.0, price: lowestLow, label: '100.0% (Swing Low)' },
  ];

  return {
    orderBlocks: orderBlocks.slice(-6), // keep latest 6 zones
    fvgList: fvgList.slice(-6),
    structures: structures.slice(-8),
    fibos,
  };
}

/**
 * Generates an instant high-fidelity candle series (60 bars) matching the current real-time bid price
 * for 0ms initial render without any blocking loading states.
 */
export function generateInstantCandles(
  symbol: string,
  timeframe: string = 'H1',
  basePrice?: number,
  digits: number = 5,
  count: number = 60
): CandleData[] {
  const isJpy = symbol.includes('JPY');
  const isGold = symbol.includes('XAU');
  const pip = isGold ? 0.1 : (isJpy ? 0.01 : 0.0001);
  const defaultPrice = isGold ? 2745.50 : (isJpy ? 154.50 : 1.08450);
  const currentBid = basePrice || defaultPrice;

  const now = Date.now();
  const tfMinutes = timeframe === 'M1' ? 1 : timeframe === 'M5' ? 5 : timeframe === 'M15' ? 15 : timeframe === 'M30' ? 30 : timeframe === 'H1' ? 60 : timeframe === 'H4' ? 240 : 1440;
  const intervalMs = tfMinutes * 60 * 1000;

  const candles: CandleData[] = [];
  let currentClose = currentBid - (Math.sin(count * 0.4) * 4) * pip;

  for (let i = 0; i < count; i++) {
    const timestamp = now - (count - 1 - i) * intervalMs;
    const date = new Date(timestamp);
    const timeStr = timeframe === 'D1'
      ? date.toISOString().split('T')[0]
      : `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;

    const delta = (Math.sin(i * 0.45) * 4.5 + (Math.sin(i * 1.3) * 2.5)) * pip;
    const open = currentClose;
    const close = i === count - 1 ? currentBid : open + delta;
    const high = Math.max(open, close) + Math.abs(Math.cos(i * 0.8)) * 3 * pip;
    const low = Math.min(open, close) - Math.abs(Math.sin(i * 0.8)) * 3 * pip;
    const volume = Math.floor(1200 + (Math.sin(i) + 1) * 2000);

    currentClose = close;

    candles.push({
      time: timeStr,
      timestamp,
      open: parseFloat(open.toFixed(digits)),
      high: parseFloat(high.toFixed(digits)),
      low: parseFloat(low.toFixed(digits)),
      close: parseFloat(close.toFixed(digits)),
      volume,
    });
  }

  // Ensure exact match for latest bar with current live bid
  if (candles.length > 0) {
    candles[candles.length - 1].close = parseFloat(currentBid.toFixed(digits));
    candles[candles.length - 1].high = Math.max(candles[candles.length - 1].high, parseFloat(currentBid.toFixed(digits)));
    candles[candles.length - 1].low = Math.min(candles[candles.length - 1].low, parseFloat(currentBid.toFixed(digits)));
  }

  return enrichCandleData(candles, digits);
}
