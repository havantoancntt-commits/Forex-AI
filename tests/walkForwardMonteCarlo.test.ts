import { describe, it, expect } from 'vitest';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';

describe('Walk-Forward Analysis & Seeded Monte Carlo Simulation Tests', () => {
  it('should run Walk-Forward Analysis and produce rolling windows without OOS optimization', () => {
    const result = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol: 'EURUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 0.8,
      commissionPerLot: 7.0,
      slippagePips: 0.2,
      enableMonteCarlo: false,
      enableWalkForward: true,
      outOfSampleSplitRatio: 0.3,
    });

    expect(result.status).toBe('SUCCESS');
    expect(result.walkForwardAnalysis).toBeDefined();
    if (result.walkForwardAnalysis) {
      expect(result.walkForwardAnalysis.windows.length).toBeGreaterThan(0);
      for (const w of result.walkForwardAnalysis.windows) {
        expect(w.windowIndex).toBeGreaterThan(0);
        expect(typeof w.isProfitPercent).toBe('number');
        expect(typeof w.oosProfitPercent).toBe('number');
        expect(typeof w.efficiencyRatio).toBe('number');
      }
      expect(typeof result.walkForwardAnalysis.averageEfficiencyRatio).toBe('number');
      expect(typeof result.walkForwardAnalysis.isRobust).toBe('boolean');
    }
  });

  it('should run Seeded Monte Carlo bootstrap permutations and calculate percentile bounds', () => {
    const result500 = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol: 'EURUSD',
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 1.0,
      spreadPips: 0.8,
      commissionPerLot: 7.0,
      slippagePips: 0.2,
      enableMonteCarlo: true,
      monteCarloRuns: 500,
    });

    expect(result500.status).toBe('SUCCESS');
    expect(result500.monteCarlo).toBeDefined();

    if (result500.monteCarlo) {
      expect(result500.monteCarlo.permutations).toBe(500);
      const { percentiles, medianDrawdownPercent, worstCaseDrawdownPercent, riskOfRuinPercent } = result500.monteCarlo;

      // Mathematical monotonicity check: P5 <= P25 <= P50 <= P75 <= P95
      expect(percentiles.p5).toBeLessThanOrEqual(percentiles.p25);
      expect(percentiles.p25).toBeLessThanOrEqual(percentiles.p50);
      expect(percentiles.p50).toBeLessThanOrEqual(percentiles.p75);
      expect(percentiles.p75).toBeLessThanOrEqual(percentiles.p95);
      expect(percentiles.p95).toBeLessThanOrEqual(worstCaseDrawdownPercent);

      expect(medianDrawdownPercent).toBe(percentiles.p50);
      expect(riskOfRuinPercent).toBeGreaterThanOrEqual(0);
      expect(riskOfRuinPercent).toBeLessThanOrEqual(100);
    }
  });
});
