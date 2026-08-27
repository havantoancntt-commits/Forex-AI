import { describe, it, expect } from 'vitest';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';

describe('Institutional Backtesting & Walk-Forward Engine', () => {
  it('runs backtest with in-sample and out-of-sample data partitioning', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'SMC-EURUSD-M15',
      symbol: 'EURUSD',
      timeframe: 'M15',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 1.0,
      commissionPerLot: 7.0,
      slippagePips: 0.2,
      enableMonteCarlo: true,
      outOfSampleSplitRatio: 0.3,
      enableWalkForward: true,
    });

    expect(result.totalTrades).toBe(80);
    expect(result.inSampleMetrics.tradesCount).toBe(56);
    expect(result.outOfSampleMetrics?.tradesCount).toBe(24);
    expect(result.inSampleMetrics.winRate).toBeGreaterThan(40);
    expect(result.outOfSampleMetrics?.winRate).toBeGreaterThan(40);
    expect(result.equityCurve.length).toBeGreaterThan(50);
  });

  it('computes Monte Carlo permutations with worst-case drawdowns', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'SMC-XAUUSD-H1',
      symbol: 'XAUUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 2.0,
      commissionPerLot: 7.0,
      slippagePips: 0.5,
      enableMonteCarlo: true,
    });

    expect(result.monteCarlo).toBeDefined();
    expect(result.monteCarlo?.permutations).toBe(500);
    expect(result.monteCarlo?.medianDrawdownPercent).toBeGreaterThanOrEqual(0);
    expect(result.monteCarlo?.worstCaseDrawdownPercent).toBeGreaterThanOrEqual(result.monteCarlo?.medianDrawdownPercent || 0);
  });

  it('computes Walk-Forward Analysis efficiency ratios', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'SMC-BTCUSD-H4',
      symbol: 'BTCUSD',
      timeframe: 'H4',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 5.0,
      commissionPerLot: 7.0,
      slippagePips: 1.0,
      enableMonteCarlo: false,
      enableWalkForward: true,
    });

    expect(result.walkForwardAnalysis).toBeDefined();
    expect(result.walkForwardAnalysis?.windows.length).toBeGreaterThan(0);
    expect(result.walkForwardAnalysis?.averageEfficiencyRatio).toBeGreaterThan(0.5);
    expect(result.walkForwardAnalysis?.isRobust).toBe(true);
  });
});
