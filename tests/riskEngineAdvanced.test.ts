import { describe, it, expect, beforeEach } from 'vitest';
import { riskEngine } from '../server/domain/risk/riskEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';

describe('Advanced Institutional Risk Engine & Circuit Breakers', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  it('rejects orders when Emergency Kill Switch is active', () => {
    riskEngine.activateKillSwitch('GLOBAL', 'ALL', 'Extreme Market Volatility Event');

    const check = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      accountMode: 'demo',
    });

    expect(check.approved).toBe(false);
    expect(check.rejectionCode).toBe('RISK_KILL_SWITCH_ACTIVE');

    // Deactivate and verify approval restored
    riskEngine.deactivateKillSwitch('GLOBAL', 'ALL');
    const checkAfter = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      accountMode: 'demo',
    });
    expect(checkAfter.approved).toBe(true);
  });

  it('enforces mandatory Hard Stop Loss policy', () => {
    tradingDb.updateRiskSettings({ hardStopLossRequired: true });

    const checkNoSL = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'demo',
    });

    expect(checkNoSL.approved).toBe(false);
    expect(checkNoSL.rejectionCode).toBe('RISK_HARD_SL_REQUIRED');
  });

  it('enforces maximum risk per trade ceiling', () => {
    tradingDb.updateRiskSettings({ maxRiskPerTradePercent: 1.0 }); // 1% max ($1,000)

    // With 50 lots and 50 pips SL -> Risk is $25,000 (25% of equity)
    const checkHighRisk = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 50.0,
      stopLoss: 1.0750,
      accountMode: 'demo',
    });

    expect(checkHighRisk.approved).toBe(false);
    expect(checkHighRisk.rejectionCode).toBe('RISK_PER_TRADE_EXCEEDED');
  });

  it('enforces minimum Risk:Reward ratio policy', () => {
    tradingDb.updateRiskSettings({ enforceRiskRewardMinimum: 1.5 });

    // BUY at ~1.0850, SL = 1.0800 (50 pips risk), TP = 1.0860 (10 pips reward -> 0.2R)
    const checkBadRR = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      takeProfit: 1.0860,
      accountMode: 'demo',
    });

    expect(checkBadRR.approved).toBe(false);
    expect(checkBadRR.rejectionCode).toBe('RISK_RR_RATIO_INSUFFICIENT');
  });
});
