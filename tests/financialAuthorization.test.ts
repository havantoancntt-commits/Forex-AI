import { describe, it, expect, beforeEach } from 'vitest';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Institutional Financial Authorization & Ownership Verification', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
    tradingDb.setOpenPositions([]);
  });

  it('should allow user to close their own position', async () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const orderRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      stopLoss: quote.ask - 0.0020,
      takeProfit: quote.ask + 0.0050,
      userId: 'USR-ALICE-123',
      accountId: 'ACC-ALICE-1',
    });

    expect(orderRes.success).toBe(true);
    const posId = orderRes.position!.id;

    // Alice closes her own position
    const closeRes = await orderService.closePosition(posId, undefined, 'Alice Manual Close', 'USR-ALICE-123', false);
    expect(closeRes.success).toBe(true);
    expect(closeRes.journalEntry?.userId).toBe('USR-ALICE-123');
  });

  it('should reject position closure when requested by an unauthorized user (IDOR prevention)', async () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const orderRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      stopLoss: quote.ask - 0.0020,
      takeProfit: quote.ask + 0.0050,
      userId: 'USR-ALICE-123',
      accountId: 'ACC-ALICE-1',
    });

    expect(orderRes.success).toBe(true);
    const posId = orderRes.position!.id;

    // Bob attempts to close Alice's position
    const closeRes = await orderService.closePosition(posId, undefined, 'Malicious Bob Close', 'USR-BOB-456', false);
    expect(closeRes.success).toBe(false);
    expect(closeRes.error).toContain('FORBIDDEN');

    // Position must still remain open in DB
    const openPositions = tradingDb.getOpenPositions();
    expect(openPositions.some(p => p.id === posId)).toBe(true);
  });

  it('should allow system admin to close positions during operational interventions', async () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const orderRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      stopLoss: quote.ask - 0.0020,
      takeProfit: quote.ask + 0.0050,
      userId: 'USR-ALICE-123',
      accountId: 'ACC-ALICE-1',
    });

    expect(orderRes.success).toBe(true);
    const posId = orderRes.position!.id;

    // Admin closes position
    const closeRes = await orderService.closePosition(posId, undefined, 'Admin Risk Action', 'USR-ADMIN-999', true);
    expect(closeRes.success).toBe(true);
  });

  it('should isolate account liquidation so Alice only liquidates her own positions', async () => {
    const quoteEUR = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848 };
    const quoteGBP = marketDataProvider.getQuote('GBPUSD', 'DEMO') || { ask: 1.2700, bid: 1.2698 };

    // Create positions for Alice and Bob
    const aliceOrder = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      stopLoss: quoteEUR.ask - 0.0020,
      takeProfit: quoteEUR.ask + 0.0050,
      userId: 'USR-ALICE',
      accountId: 'ACC-ALICE',
    });
    const bobOrder = await orderService.submitOrder({
      symbol: 'GBPUSD',
      type: 'BUY',
      lots: 0.2,
      accountMode: 'paper',
      stopLoss: quoteGBP.ask - 0.0030,
      takeProfit: quoteGBP.ask + 0.0070,
      userId: 'USR-BOB',
      accountId: 'ACC-BOB',
    });

    expect(aliceOrder.success).toBe(true);
    expect(bobOrder.success).toBe(true);
    expect(tradingDb.getOpenPositions().length).toBe(2);

    // Alice liquidates her account
    const liqRes = await orderService.liquidateAllPositions('Alice Margin Liquidation', {
      userId: 'USR-ALICE',
      accountId: 'ACC-ALICE',
      isAdmin: false,
    });

    expect(liqRes.closedCount).toBe(1);

    // Verify only Bob's position remains open
    const remaining = tradingDb.getOpenPositions();
    expect(remaining.length).toBe(1);
    expect(remaining[0].userId).toBe('USR-BOB');
  });

  it('should isolate journal deletion and restoration per tenant', () => {
    tradingDb.deleteJournalLogs({ mode: 'all', isAdmin: true });

    tradingDb.addJournalEntry({
      id: 'TRD-ALICE-01',
      userId: 'USR-ALICE',
      positionId: 'POS-1',
      symbol: 'EURUSD',
      type: 'BUY',
      entryPrice: 1.085,
      exitPrice: 1.09,
      stopLoss: 1.08,
      takeProfit: 1.09,
      openTime: Date.now() - 3600000,
      closeTime: Date.now(),
      durationMs: 3600000,
      durationFormatted: '1h',
      lots: 0.1,
      commission: -0.7,
      swap: 0,
      grossPnl: 50,
      pnl: 49.3,
      pnlPips: 50,
      pnlPercent: 0.05,
      rMultiple: 1.5,
      exitReason: 'TP Hit',
      strategyName: 'SMC',
      marketRegime: 'Trending',
      aiTradeScore: 90,
      aiReasoning: null,
      aiPostMortem: null,
    });

    tradingDb.addJournalEntry({
      id: 'TRD-BOB-01',
      userId: 'USR-BOB',
      positionId: 'POS-2',
      symbol: 'GBPUSD',
      type: 'SELL',
      entryPrice: 1.27,
      exitPrice: 1.265,
      stopLoss: 1.275,
      takeProfit: 1.265,
      openTime: Date.now() - 3600000,
      closeTime: Date.now(),
      durationMs: 3600000,
      durationFormatted: '1h',
      lots: 0.2,
      commission: -1.4,
      swap: 0,
      grossPnl: 100,
      pnl: 98.6,
      pnlPips: 50,
      pnlPercent: 0.1,
      rMultiple: 2.0,
      exitReason: 'TP Hit',
      strategyName: 'Breakout',
      marketRegime: 'Volatile',
      aiTradeScore: 92,
      aiReasoning: null,
      aiPostMortem: null,
    });

    // Alice deletes all her journal logs
    const delRes = tradingDb.deleteJournalLogs({
      mode: 'all',
      userId: 'USR-ALICE',
      isAdmin: false,
    });

    expect(delRes.deletedCount).toBe(1);
    expect(delRes.deletedItems[0].userId).toBe('USR-ALICE');

    // Bob's trade must remain in the journal
    const remainingLogs = tradingDb.getJournalLogs();
    expect(remainingLogs.length).toBe(1);
    expect(remainingLogs[0].userId).toBe('USR-BOB');
  });
});
