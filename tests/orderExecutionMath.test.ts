import { describe, it, expect } from 'vitest';
import {
  getPipValuePerLotUSD,
  calculateRequiredMarginUSD,
  calculateSafeRiskLotSize,
  formatUsd,
} from '../src/utils/tradingMath';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Order Execution Sizing, Pip Value & Margin Alignment', () => {
  const sampleQuotes = [
    { symbol: 'GBPUSD', bid: 1.30994, ask: 1.31006 },
    { symbol: 'USDJPY', bid: 154.5, ask: 154.52 },
    { symbol: 'XAUUSD', bid: 3584.1, ask: 3584.3 },
    { symbol: 'BTCUSD', bid: 90500, ask: 90512 },
    { symbol: 'ETHUSD', bid: 3100, ask: 3100.5 },
    { symbol: 'SOLUSD', bid: 180, ask: 180.05 },
  ];

  it('floors risk-based lot sizing so dollar risk never overshoots chosen % budget', () => {
    const balance = 99937;
    const targetRisk = balance * 0.005; // $499.685
    const pipVal = getPipValuePerLotUSD('GBPUSD', sampleQuotes);
    const lots = calculateSafeRiskLotSize(targetRisk, 25, pipVal, 0.01, 10, 0.01);

    // 499.685 / (25 * 10) = 1.99874 -> must floor to 1.99, NOT round up to 2.00 ($500 > $499.685)
    expect(lots).toBe(1.99);
    expect(lots * 25 * pipVal).toBeLessThanOrEqual(targetRisk);
  });

  it('calculates exact pip values across FX, Gold, JPY, and Crypto', () => {
    expect(getPipValuePerLotUSD('GBPUSD', sampleQuotes)).toBe(10);
    expect(getPipValuePerLotUSD('XAUUSD', sampleQuotes)).toBe(10);
    expect(getPipValuePerLotUSD('BTCUSD', sampleQuotes)).toBe(1);
    expect(getPipValuePerLotUSD('ETHUSD', sampleQuotes)).toBe(1);
    expect(getPipValuePerLotUSD('SOLUSD', sampleQuotes)).toBe(1);

    const jpyPip = getPipValuePerLotUSD('USDJPY', sampleQuotes);
    expect(jpyPip).toBeCloseTo(1000 / 154.51, 2);
  });

  it('aligns frontend required margin calculation with backend marketDataProvider', () => {
    const backendEurMargin = marketDataProvider.calculateMargin('EURUSD', 1.5, 100, 'DEMO');
    const demoEurQuote = marketDataProvider.getQuote('EURUSD', 'DEMO')!;
    const frontendEurMargin = calculateRequiredMarginUSD('EURUSD', 1.5, demoEurQuote.mid, 100);
    expect(frontendEurMargin).toBe(backendEurMargin);

    const backendGoldMargin = marketDataProvider.calculateMargin('XAUUSD', 0.5, 100, 'DEMO');
    const demoGoldQuote = marketDataProvider.getQuote('XAUUSD', 'DEMO')!;
    const frontendGoldMargin = calculateRequiredMarginUSD('XAUUSD', 0.5, demoGoldQuote.mid, 100);
    expect(frontendGoldMargin).toBe(backendGoldMargin);
  });

  it('formats USD values with en-US comma thousands separators', () => {
    expect(formatUsd(99937, 0)).toBe('$99,937');
    expect(formatUsd(2620.12)).toBe('$2,620.12');
    expect(formatUsd(2000, 0)).toBe('$2,000');
  });
});
