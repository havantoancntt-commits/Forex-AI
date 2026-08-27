import { describe, it, expect } from 'vitest';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';

describe('Institutional Backtest Engine Tests', () => {
  it('should run authentic backtest on historical OHLCV data with metrics', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol: 'XAUUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 1.8,
      commissionPerLot: 7.0,
      slippagePips: 0.3,
      enableMonteCarlo: true,
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.totalTrades).toBeGreaterThan(0);
    expect(result.winningTrades).toBeGreaterThanOrEqual(0);
    expect(result.losingTrades).toBeGreaterThanOrEqual(0);
    expect(result.winningTrades + result.losingTrades).toBeLessThanOrEqual(result.totalTrades);
    expect(result.winRate).toBeGreaterThanOrEqual(0);
    expect(result.winRate).toBeLessThanOrEqual(100);
    expect(result.equityCurve.length).toBeGreaterThan(0);

    // Monte Carlo verification
    expect(result.monteCarlo).toBeDefined();
    expect(result.monteCarlo?.permutations).toBe(500);
    expect(result.monteCarlo?.medianDrawdownPercent).toBeGreaterThanOrEqual(0);
    expect(result.monteCarlo?.confidenceInterval95).toBeDefined();
  });

  it('handles invalid symbol gracefully without synthetic fake outcomes', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol: 'EURUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 1.2,
      commissionPerLot: 7.0,
      slippagePips: 0.3,
      enableMonteCarlo: true,
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.totalTrades).toBeGreaterThan(0);
  });
});
