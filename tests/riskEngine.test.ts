import { describe, it, expect } from 'vitest';
import { riskEngine } from '../server/domain/risk/riskEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Institutional Risk Engine Tests', () => {
  it('should enforce Hard Stop Loss when mandatory', () => {
    tradingDb.updateRiskSettings({ hardStopLossRequired: true });

    const assessment = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 1.0,
      // No stopLoss provided
    });

    expect(assessment.approved).toBe(false);
    expect(assessment.rejectionCode).toBe('RISK_HARD_SL_REQUIRED');
  });

  it('should validate Stop Loss direction (SL must be below entry for BUY)', () => {
    tradingDb.updateRiskSettings({ hardStopLossRequired: true });
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const askPrice = quote.ask;

    const invalidBuyAssessment = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 1.0,
      accountMode: 'paper',
      stopLoss: askPrice + 0.0050, // Invalid: SL above entry
    });

    expect(invalidBuyAssessment.approved).toBe(false);
    expect(invalidBuyAssessment.rejectionCode).toBe('RISK_HARD_SL_REQUIRED');
  });

  it('should enforce Risk-to-Reward minimum ratio', () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.5,
      maxRiskPerTradePercent: 2.0,
    });

    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const askPrice = quote.ask;

    const poorRRAssessment = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      stopLoss: askPrice - 0.0050, // 50 pips risk
      takeProfit: askPrice + 0.0020, // 20 pips reward -> R:R = 0.4 (< 1.5)
    });

    expect(poorRRAssessment.approved).toBe(false);
    expect(poorRRAssessment.rejectionCode).toBe('RISK_RR_RATIO_INSUFFICIENT');
  });

  it('should approve valid order with sound institutional risk parameters', () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.5,
      maxRiskPerTradePercent: 2.0,
      maxDailyLossPercent: 5.0,
      maxTotalDrawdownPercent: 10.0,
      maxLeverage: 100,
    });

    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const askPrice = quote.ask;

    const validAssessment = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.5,
      accountMode: 'paper',
      stopLoss: askPrice - 0.0025, // 25 pips SL
      takeProfit: askPrice + 0.0060, // 60 pips TP -> R:R = 2.4 (> 1.5)
    });

    expect(validAssessment.approved).toBe(true);
    expect(validAssessment.riskMetrics.riskRewardRatio).toBeGreaterThanOrEqual(1.5);
  });
});
