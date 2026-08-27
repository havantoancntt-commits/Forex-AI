import { describe, it, expect } from 'vitest';
import { technicalEngine, Candle } from '../server/domain/market/technicalIndicators';

describe('Deterministic Technical Indicator Engine', () => {
  it('calculates Simple Moving Average (SMA) accurately', () => {
    const prices = [10, 11, 12, 13, 14, 15, 16];
    const sma3 = technicalEngine.calculateSMA(prices, 3);
    expect(sma3).toHaveLength(5);
    expect(sma3[0]).toBe(11); // (10+11+12)/3
    expect(sma3[1]).toBe(12); // (11+12+13)/3
    expect(sma3[4]).toBe(15); // (14+15+16)/3
  });

  it('calculates Exponential Moving Average (EMA) with proper weighting', () => {
    const prices = [10, 12, 14, 16, 18, 20];
    const ema3 = technicalEngine.calculateEMA(prices, 3);
    expect(ema3.length).toBe(4);
    expect(ema3[0]).toBe(12); // Seed SMA: (10+12+14)/3
    // k = 2/(3+1) = 0.5. Next: 16*0.5 + 12*0.5 = 14
    expect(ema3[1]).toBe(14);
  });

  it('calculates Relative Strength Index (RSI) bounded between 0 and 100', () => {
    // 20 consecutive rising prices -> RSI should be near 100
    const rising = Array.from({ length: 20 }, (_, i) => 100 + i * 2);
    const rsiRising = technicalEngine.calculateRSI(rising, 14);
    expect(rsiRising.length).toBeGreaterThan(0);
    expect(rsiRising[rsiRising.length - 1]).toBe(100);

    // Mixed series
    const mixed = [10, 12, 11, 13, 12, 14, 13, 15, 14, 16, 15, 17, 16, 18, 17, 19, 18, 20];
    const rsiMixed = technicalEngine.calculateRSI(mixed, 14);
    expect(rsiMixed[0]).toBeGreaterThan(0);
    expect(rsiMixed[0]).toBeLessThan(100);
  });

  it('calculates Average True Range (ATR) with zero negative values', () => {
    const candles: Candle[] = Array.from({ length: 25 }, (_, i) => ({
      timestamp: Date.now() + i * 60000,
      open: 1.08 + i * 0.001,
      high: 1.085 + i * 0.001,
      low: 1.075 + i * 0.001,
      close: 1.082 + i * 0.001,
      volume: 1000,
    }));

    const atr = technicalEngine.calculateATR(candles, 14);
    expect(atr.length).toBe(11);
    expect(atr[0]).toBeGreaterThan(0);
  });

  it('calculates Bollinger Bands with correct upper, middle, and lower bands', () => {
    const closes = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i) * 5);
    const bb = technicalEngine.calculateBollingerBands(closes, 20, 2.0);
    expect(bb.length).toBe(11);
    const latest = bb[bb.length - 1];
    expect(latest.upper).toBeGreaterThan(latest.middle);
    expect(latest.middle).toBeGreaterThan(latest.lower);
    expect(latest.bandwidth).toBeGreaterThan(0);
  });

  it('calculates Pivot Points (Standard Classic)', () => {
    const pp = technicalEngine.calculatePivotPoints(100, 90, 95);
    expect(pp.pivot).toBe(95); // (100+90+95)/3
    expect(pp.r1).toBe(100); // 2*95 - 90
    expect(pp.s1).toBe(90); // 2*95 - 100
  });
});
