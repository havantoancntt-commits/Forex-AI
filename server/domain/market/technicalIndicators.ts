export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface MACDResult {
  macd: number;
  signal: number;
  histogram: number;
}

export interface BollingerBandsResult {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  percentB: number;
}

export interface StochasticResult {
  k: number;
  d: number;
}

export interface IchimokuResult {
  tenkanSen: number;
  kijunSen: number;
  senkouSpanA: number;
  senkouSpanB: number;
  chikouSpan: number;
}

export interface PivotPointsResult {
  pivot: number;
  r1: number;
  r2: number;
  r3: number;
  s1: number;
  s2: number;
  s3: number;
}

export interface ADXResult {
  adx: number;
  plusDI: number;
  minusDI: number;
}

export class TechnicalIndicatorEngine {
  /**
   * Simple Moving Average (SMA)
   */
  public calculateSMA(prices: number[], period: number): number[] {
    if (prices.length < period || period <= 0) return [];
    const results: number[] = [];
    let sum = 0;

    for (let i = 0; i < prices.length; i++) {
      sum += prices[i];
      if (i >= period) {
        sum -= prices[i - period];
      }
      if (i >= period - 1) {
        results.push(parseFloat((sum / period).toFixed(5)));
      }
    }
    return results;
  }

  /**
   * Exponential Moving Average (EMA)
   */
  public calculateEMA(prices: number[], period: number): number[] {
    if (prices.length < period || period <= 0) return [];
    const k = 2 / (period + 1);
    const results: number[] = [];

    // Initial seed is SMA of first 'period' elements
    let sum = 0;
    for (let i = 0; i < period; i++) {
      sum += prices[i];
    }
    let prevEMA = sum / period;
    results.push(parseFloat(prevEMA.toFixed(5)));

    for (let i = period; i < prices.length; i++) {
      const currentEMA = prices[i] * k + prevEMA * (1 - k);
      results.push(parseFloat(currentEMA.toFixed(5)));
      prevEMA = currentEMA;
    }

    return results;
  }

  /**
   * Relative Strength Index (RSI) using Wilder's Smoothing
   */
  public calculateRSI(closes: number[], period: number = 14): number[] {
    if (closes.length <= period || period <= 0) return [];
    const results: number[] = [];

    let sumGain = 0;
    let sumLoss = 0;

    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) sumGain += diff;
      else sumLoss += Math.abs(diff);
    }

    let avgGain = sumGain / period;
    let avgLoss = sumLoss / period;

    let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    let rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + rs));
    results.push(parseFloat(rsi.toFixed(2)));

    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? Math.abs(diff) : 0;

      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + rs));
      results.push(parseFloat(rsi.toFixed(2)));
    }

    return results;
  }

  /**
   * Average True Range (ATR) with Wilder's Smoothing
   */
  public calculateATR(candles: Candle[], period: number = 14): number[] {
    if (candles.length <= period || period <= 0) return [];
    const trueRanges: number[] = [];

    for (let i = 1; i < candles.length; i++) {
      const current = candles[i];
      const prev = candles[i - 1];
      const tr = Math.max(
        current.high - current.low,
        Math.abs(current.high - prev.close),
        Math.abs(current.low - prev.close)
      );
      trueRanges.push(tr);
    }

    let sumTR = 0;
    for (let i = 0; i < period; i++) {
      sumTR += trueRanges[i];
    }
    let prevATR = sumTR / period;
    const results: number[] = [parseFloat(prevATR.toFixed(5))];

    for (let i = period; i < trueRanges.length; i++) {
      const currentATR = (prevATR * (period - 1) + trueRanges[i]) / period;
      results.push(parseFloat(currentATR.toFixed(5)));
      prevATR = currentATR;
    }

    return results;
  }

  /**
   * MACD (Fast = 12, Slow = 26, Signal = 9)
   */
  public calculateMACD(
    closes: number[],
    fastPeriod: number = 12,
    slowPeriod: number = 26,
    signalPeriod: number = 9
  ): MACDResult[] {
    if (closes.length < slowPeriod + signalPeriod) return [];

    const fastEMA = this.calculateEMA(closes, fastPeriod);
    const slowEMA = this.calculateEMA(closes, slowPeriod);

    // Align fast and slow series
    const offset = slowPeriod - fastPeriod;
    const macdLine: number[] = [];

    for (let i = 0; i < slowEMA.length; i++) {
      macdLine.push(parseFloat((fastEMA[i + offset] - slowEMA[i]).toFixed(5)));
    }

    const signalLine = this.calculateEMA(macdLine, signalPeriod);
    const signalOffset = signalPeriod - 1;
    const results: MACDResult[] = [];

    for (let i = 0; i < signalLine.length; i++) {
      const macdVal = macdLine[i + signalOffset];
      const sigVal = signalLine[i];
      const histVal = parseFloat((macdVal - sigVal).toFixed(5));

      results.push({
        macd: macdVal,
        signal: sigVal,
        histogram: histVal,
      });
    }

    return results;
  }

  /**
   * Bollinger Bands (Period = 20, StdDev = 2.0)
   */
  public calculateBollingerBands(
    closes: number[],
    period: number = 20,
    multiplier: number = 2.0
  ): BollingerBandsResult[] {
    if (closes.length < period || period <= 0) return [];
    const results: BollingerBandsResult[] = [];

    for (let i = period - 1; i < closes.length; i++) {
      const slice = closes.slice(i - period + 1, i + 1);
      const mean = slice.reduce((a, b) => a + b, 0) / period;
      const variance = slice.map(x => Math.pow(x - mean, 2)).reduce((a, b) => a + b, 0) / period;
      const stdDev = Math.sqrt(variance);

      const upper = parseFloat((mean + multiplier * stdDev).toFixed(5));
      const lower = parseFloat((mean - multiplier * stdDev).toFixed(5));
      const middle = parseFloat(mean.toFixed(5));
      const bandwidth = parseFloat((((upper - lower) / middle) * 100).toFixed(2));
      const currentPrice = closes[i];
      const percentB = upper !== lower ? parseFloat(((currentPrice - lower) / (upper - lower)).toFixed(4)) : 0.5;

      results.push({ upper, middle, lower, bandwidth, percentB });
    }

    return results;
  }

  /**
   * Stochastic Oscillator (%K, %D)
   */
  public calculateStochastic(
    candles: Candle[],
    kPeriod: number = 14,
    dPeriod: number = 3,
    slowing: number = 3
  ): StochasticResult[] {
    if (candles.length < kPeriod + dPeriod + slowing - 1) return [];

    const rawKList: number[] = [];
    for (let i = kPeriod - 1; i < candles.length; i++) {
      const slice = candles.slice(i - kPeriod + 1, i + 1);
      const high = Math.max(...slice.map(c => c.high));
      const low = Math.min(...slice.map(c => c.low));
      const currentClose = candles[i].close;

      const rawK = high === low ? 50 : ((currentClose - low) / (high - low)) * 100;
      rawKList.push(rawK);
    }

    const smoothedK = this.calculateSMA(rawKList, slowing);
    const dList = this.calculateSMA(smoothedK, dPeriod);
    const results: StochasticResult[] = [];
    const dOffset = dPeriod - 1;

    for (let i = 0; i < dList.length; i++) {
      results.push({
        k: parseFloat(smoothedK[i + dOffset].toFixed(2)),
        d: parseFloat(dList[i].toFixed(2)),
      });
    }

    return results;
  }

  /**
   * Commodity Channel Index (CCI)
   */
  public calculateCCI(candles: Candle[], period: number = 20): number[] {
    if (candles.length < period) return [];
    const typicalPrices = candles.map(c => (c.high + c.low + c.close) / 3);
    const results: number[] = [];

    for (let i = period - 1; i < typicalPrices.length; i++) {
      const slice = typicalPrices.slice(i - period + 1, i + 1);
      const sma = slice.reduce((a, b) => a + b, 0) / period;
      const meanDeviation = slice.map(tp => Math.abs(tp - sma)).reduce((a, b) => a + b, 0) / period;

      const cci = meanDeviation === 0 ? 0 : (typicalPrices[i] - sma) / (0.015 * meanDeviation);
      results.push(parseFloat(cci.toFixed(2)));
    }

    return results;
  }

  /**
   * Pivot Points (Standard Classic)
   */
  public calculatePivotPoints(high: number, low: number, close: number): PivotPointsResult {
    const pivot = (high + low + close) / 3;
    const r1 = 2 * pivot - low;
    const s1 = 2 * pivot - high;
    const r2 = pivot + (high - low);
    const s2 = pivot - (high - low);
    const r3 = high + 2 * (pivot - low);
    const s3 = low - 2 * (high - pivot);

    return {
      pivot: parseFloat(pivot.toFixed(5)),
      r1: parseFloat(r1.toFixed(5)),
      r2: parseFloat(r2.toFixed(5)),
      r3: parseFloat(r3.toFixed(5)),
      s1: parseFloat(s1.toFixed(5)),
      s2: parseFloat(s2.toFixed(5)),
      s3: parseFloat(s3.toFixed(5)),
    };
  }

  /**
   * Average Directional Index (ADX + +DI / -DI) via Wilder Smoothing
   */
  public calculateADX(candles: Candle[], period: number = 14): ADXResult[] {
    if (candles.length < period * 2 + 1 || period <= 0) return [];

    const trs: number[] = [];
    const plusDMs: number[] = [];
    const minusDMs: number[] = [];

    for (let i = 1; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];
      const upMove = curr.high - prev.high;
      const downMove = prev.low - curr.low;

      const plusDM = upMove > downMove && upMove > 0 ? upMove : 0;
      const minusDM = downMove > upMove && downMove > 0 ? downMove : 0;

      const tr = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close)
      );

      trs.push(tr);
      plusDMs.push(plusDM);
      minusDMs.push(minusDM);
    }

    let smoothedTR = trs.slice(0, period).reduce((a, b) => a + b, 0);
    let smoothedPlusDM = plusDMs.slice(0, period).reduce((a, b) => a + b, 0);
    let smoothedMinusDM = minusDMs.slice(0, period).reduce((a, b) => a + b, 0);

    const dxList: { dx: number; plusDI: number; minusDI: number }[] = [];
    const firstPlusDI = smoothedTR > 0 ? (smoothedPlusDM / smoothedTR) * 100 : 0;
    const firstMinusDI = smoothedTR > 0 ? (smoothedMinusDM / smoothedTR) * 100 : 0;
    const firstSum = firstPlusDI + firstMinusDI;
    const firstDX = firstSum > 0 ? (Math.abs(firstPlusDI - firstMinusDI) / firstSum) * 100 : 0;
    dxList.push({ dx: firstDX, plusDI: firstPlusDI, minusDI: firstMinusDI });

    for (let i = period; i < trs.length; i++) {
      smoothedTR = smoothedTR - smoothedTR / period + trs[i];
      smoothedPlusDM = smoothedPlusDM - smoothedPlusDM / period + plusDMs[i];
      smoothedMinusDM = smoothedMinusDM - smoothedMinusDM / period + minusDMs[i];

      const plusDI = smoothedTR > 0 ? (smoothedPlusDM / smoothedTR) * 100 : 0;
      const minusDI = smoothedTR > 0 ? (smoothedMinusDM / smoothedTR) * 100 : 0;
      const diSum = plusDI + minusDI;
      const dx = diSum > 0 ? (Math.abs(plusDI - minusDI) / diSum) * 100 : 0;
      dxList.push({ dx, plusDI, minusDI });
    }

    if (dxList.length < period) return [];

    let adx = dxList.slice(0, period).reduce((a, b) => a + b.dx, 0) / period;
    const results: ADXResult[] = [
      {
        adx: parseFloat(adx.toFixed(2)),
        plusDI: parseFloat(dxList[period - 1].plusDI.toFixed(2)),
        minusDI: parseFloat(dxList[period - 1].minusDI.toFixed(2)),
      },
    ];

    for (let i = period; i < dxList.length; i++) {
      adx = ((adx * (period - 1)) + dxList[i].dx) / period;
      results.push({
        adx: parseFloat(adx.toFixed(2)),
        plusDI: parseFloat(dxList[i].plusDI.toFixed(2)),
        minusDI: parseFloat(dxList[i].minusDI.toFixed(2)),
      });
    }

    return results;
  }
}

export const technicalEngine = new TechnicalIndicatorEngine();
export const technicalIndicatorEngine = technicalEngine;
