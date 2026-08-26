import { describe, it, expect } from 'vitest';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';

describe('Institutional Backtest Engine Tests', () => {
  it('should run deterministic backtest with institutional metrics', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'SMC-Liquidity-H1',
      symbol: 'XAUUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 1.8,
      commissionPerLot: 7.0,
      slippagePips: 0.3,
      enableMonteCarlo: true,
    });

    expect(result.totalTrades).toBeGreaterThan(50);
    expect(result.winRate).toBeGreaterThan(50);
    expect(result.profitFactor).toBeGreaterThan(1.0);
    expect(result.sharpeRatio).toBeGreaterThan(0);
    expect(result.equityCurve.length).toBeGreaterThan(50);

    // Monte Carlo verification
    expect(result.monteCarlo).toBeDefined();
    expect(result.monteCarlo?.permutations).toBe(500);
    expect(result.monteCarlo?.medianDrawdownPercent).toBeGreaterThan(0);
  });
});
