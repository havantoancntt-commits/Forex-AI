import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Institutional Order Service Tests', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  afterEach(() => {
    tradingDb.resetToDefaults();
  });

  it('should execute valid order and deduct standard commission', async () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.5,
      maxRiskPerTradePercent: 3.0,
    });

    const quote = marketDataProvider.getQuote('XAUUSD', 'DEMO') || { ask: 2740.00, bid: 2739.80 };
    const res = await orderService.submitOrder({
      symbol: 'XAUUSD',
      type: 'BUY',
      lots: 0.5,
      accountMode: 'paper',
      stopLoss: quote.ask - 8.0, // 80 pips
      takeProfit: quote.ask + 20.0, // 200 pips -> 2.5R
      strategyName: 'Unit Test Strategy',
    });

    expect(res.success).toBe(true);
    expect(res.position).toBeDefined();
    expect(res.position?.symbol).toBe('XAUUSD');
    expect(res.position?.lots).toBe(0.5);
    expect(res.position?.commission).toBe(-3.5); // $7/lot * 0.5 lots = -$3.50
  });

  it('should close position, record to journal, and update account balance', async () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const order = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 1.0,
      accountMode: 'paper',
      stopLoss: quote.ask - 0.0020,
      takeProfit: quote.ask + 0.0050,
      strategyName: 'Closing Test Strategy',
    });

    expect(order.success).toBe(true);
    const posId = order.position!.id;

    const closeRes = await orderService.closePosition(posId, undefined, 'Manual Liquidation Test');
    expect(closeRes.success).toBe(true);
    expect(closeRes.journalEntry).toBeDefined();
    expect(closeRes.journalEntry?.positionId).toBe(posId);
    expect(closeRes.journalEntry?.exitReason).toBe('Manual Liquidation Test');

    // Confirm position is removed from active open positions
    const active = tradingDb.getOpenPositions();
    expect(active.some(p => p.id === posId)).toBe(false);
  });
});
