import { describe, it, expect } from 'vitest';
import { marketStructureEngine } from '../server/domain/market/marketStructureEngine';
import { Candle } from '../server/domain/market/technicalIndicators';

describe('Smart Money Concepts (SMC) & Market Structure Engine', () => {
  it('identifies swing highs and swing lows correctly', () => {
    const candles: Candle[] = [
      { timestamp: 1, open: 10, high: 12, low: 9, close: 11, volume: 100 },
      { timestamp: 2, open: 11, high: 15, low: 10, close: 14, volume: 100 },
      { timestamp: 3, open: 14, high: 20, low: 13, close: 18, volume: 100 }, // Swing High
      { timestamp: 4, open: 18, high: 16, low: 12, close: 13, volume: 100 },
      { timestamp: 5, open: 13, high: 14, low: 8, close: 9, volume: 100 }, // Swing Low
      { timestamp: 6, open: 9, high: 11, low: 9, close: 10, volume: 100 },
      { timestamp: 7, open: 10, high: 13, low: 10, close: 12, volume: 100 },
    ];

    const { swingHighs, swingLows } = marketStructureEngine.findSwingPoints(candles, 2);
    expect(swingHighs.length).toBeGreaterThanOrEqual(1);
    expect(swingHighs[0].price).toBe(20);
    expect(swingLows.length).toBeGreaterThanOrEqual(1);
    expect(swingLows[0].price).toBe(8);
  });

  it('detects Fair Value Gaps (FVGs)', () => {
    const candles: Candle[] = [
      { timestamp: 1, open: 10, high: 12, low: 9, close: 11, volume: 100 }, // c1 high = 12
      { timestamp: 2, open: 11, high: 18, low: 11, close: 17, volume: 100 }, // big impulse
      { timestamp: 3, open: 17, high: 22, low: 15, close: 20, volume: 100 }, // c3 low = 15 > 12 -> Bullish FVG
    ];

    const fvgs = marketStructureEngine.detectFVGs(candles, 'H1');
    expect(fvgs.length).toBe(1);
    expect(fvgs[0].type).toBe('BULLISH');
    expect(fvgs[0].topPrice).toBe(15);
    expect(fvgs[0].bottomPrice).toBe(12);
  });

  it('evaluates multi-timeframe alignment and detects bias confluence', () => {
    const generateCandles = (trend: 'UP' | 'DOWN'): Candle[] =>
      Array.from({ length: 20 }, (_, i) => ({
        timestamp: Date.now() + i * 60000,
        open: trend === 'UP' ? 1.08 + i * 0.001 : 1.10 - i * 0.001,
        high: trend === 'UP' ? 1.082 + i * 0.001 : 1.102 - i * 0.001,
        low: trend === 'UP' ? 1.078 + i * 0.001 : 1.098 - i * 0.001,
        close: trend === 'UP' ? 1.081 + i * 0.001 : 1.099 - i * 0.001,
        volume: 500,
      }));

    const htf = generateCandles('UP');
    const itf = generateCandles('UP');
    const ltf = generateCandles('UP');

    const analysis = marketStructureEngine.analyzeMultiTimeframe({
      symbol: 'EURUSD',
      htfCandles: htf,
      itfCandles: itf,
      ltfCandles: ltf,
    });

    expect(analysis.symbol).toBe('EURUSD');
    expect(analysis.confluenceScore).toBeGreaterThanOrEqual(50);
  });
});
