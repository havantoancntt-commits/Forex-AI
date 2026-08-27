import { describe, it, expect } from 'vitest';
import { technicalIndicatorEngine, Candle } from '../server/domain/market/technicalIndicators';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';

describe('Zero Look-Ahead Bias & Information Leakage Audit', () => {
  const generateSyntheticCandles = (count: number): Candle[] => {
    const candles: Candle[] = [];
    let price = 1.1000;
    const startTime = Date.now() - count * 60 * 60 * 1000;

    for (let i = 0; i < count; i++) {
      const open = price;
      const high = open + 0.0015;
      const low = open - 0.0010;
      const close = open + 0.0005;
      price = close;

      candles.push({
        timestamp: startTime + i * 60 * 60 * 1000,
        open,
        high,
        low,
        close,
        volume: 1000 + i * 10,
      });
    }
    return candles;
  };

  it('technical indicator calculations at bar T must strictly depend on data <= T', () => {
    const baseCandles = generateSyntheticCandles(100);
    const baseCloses = baseCandles.map(c => c.close);

    const fullEMA20 = technicalIndicatorEngine.calculateEMA(baseCloses, 20);
    const fullRSI14 = technicalIndicatorEngine.calculateRSI(baseCloses, 14);

    const truncatedCloses = baseCloses.slice(0, 61); // 61 bars (indices 0..60)
    const truncatedEMA20 = technicalIndicatorEngine.calculateEMA(truncatedCloses, 20);
    const truncatedRSI14 = technicalIndicatorEngine.calculateRSI(truncatedCloses, 14);

    // Candle index 60 in EMA(20) corresponds to index 60 - 20 + 1 = 41 in both arrays
    expect(fullEMA20[41]).toBeCloseTo(truncatedEMA20[41], 5);
    // Candle index 60 in RSI(14) corresponds to index 60 - 14 = 46 in both arrays
    expect(fullRSI14[46]).toBeCloseTo(truncatedRSI14[46], 2);
  });

  it('future price spikes after bar T must NOT affect signals or indicator values at bar T', () => {
    const candles = generateSyntheticCandles(100);
    const originalCloses = candles.map(c => c.close);

    const originalEMA20At30 = technicalIndicatorEngine.calculateEMA(originalCloses, 20)[30];
    const originalRSI14At30 = technicalIndicatorEngine.calculateRSI(originalCloses, 14)[30];

    const alteredCloses = [...originalCloses];
    alteredCloses[80] = alteredCloses[80] * 2.0;

    const alteredEMA20At30 = technicalIndicatorEngine.calculateEMA(alteredCloses, 20)[30];
    const alteredRSI14At30 = technicalIndicatorEngine.calculateRSI(alteredCloses, 14)[30];

    expect(alteredEMA20At30).toBe(originalEMA20At30);
    expect(alteredRSI14At30).toBe(originalRSI14At30);
  });

  it('backtest engine returns INSUFFICIENT_DATA when bars < 50 without hallucinating trades', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol: 'EURUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      dateRange: { from: '2099-01-01', to: '2099-01-02' },
      riskPerTrade: 1.0,
      spreadPips: 1.0,
      commissionPerLot: 7.0,
      slippagePips: 0.2,
      enableMonteCarlo: false,
    });

    expect(result.status).toBe('INSUFFICIENT_DATA');
    expect(result.totalTrades).toBe(0);
    expect(result.trades.length).toBe(0);
    expect(result.netProfit).toBe(0);
    expect(result.profitFactor).toBeNull();
    expect(result.sharpeRatio).toBeNull();
  });
});
