import { describe, it, expect, beforeEach } from 'vitest';
import { economicCalendarService } from '../server/domain/market/economicCalendarService';
import { historicalDataRepository } from '../server/domain/market/historicalDataRepository';
import { signalService } from '../server/domain/signals/signalService';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { copyEngine } from '../server/copytrading/copyEngine';

describe('Real Data Engines, Signals, Candles & Position Modification Tests', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  it('economicCalendarService computes status and status metadata accurately', () => {
    const events = economicCalendarService.getAllEvents();
    expect(Array.isArray(events)).toBe(true);
    expect(events.length).toBeGreaterThan(0);

    for (const ev of events) {
      expect(['UPCOMING', 'RELEASED', 'IN_BLACKOUT']).toContain(ev.status);
      expect(['HIGH', 'MEDIUM', 'LOW']).toContain(ev.impact);
      expect(typeof ev.minutesUntil).toBe('number');
    }

    const status = economicCalendarService.getCalendarStatus();
    expect(status.totalEvents).toBe(events.length);
  });

  it('historicalDataRepository validates OHLC monotonicity and rejects corrupt bars', () => {
    const valid = historicalDataRepository.getHistoricalData('EURUSD', 'H1');
    expect(valid.isValid).toBe(true);
    expect(valid.candles.length).toBeGreaterThanOrEqual(30);

    const invalidResult = historicalDataRepository.ingestHistoricalBars('EURUSD', 'M15', [
      { timestamp: 2000, open: 1.1, high: 1.09, low: 1.08, close: 1.095, volume: 100 }, // high < open
    ]);
    expect(invalidResult.success).toBe(false);
    expect(invalidResult.error).toBeDefined();
  });

  it('signalService computes deterministic quantitative signals for active quotes and omits unavailable LIVE pairs', () => {
    const demoSignals = signalService.generateSignals('DEMO');
    expect(demoSignals.length).toBeGreaterThan(0);

    expect(demoSignals.some(s => s.action === 'BUY' || s.action === 'SELL')).toBe(true);

    for (const sig of demoSignals) {
      expect(['BUY', 'SELL', 'NO_TRADE']).toContain(sig.action);
      if (sig.action === 'NO_TRADE') {
        expect(sig.confidenceScore).toBeNull();
      } else {
        expect(sig.confidenceScore).toBeGreaterThanOrEqual(55);
        expect(sig.confidenceScore).toBeLessThanOrEqual(98);
      }
      expect(Number.isFinite(sig.stopLoss)).toBe(true);
      expect(Number.isFinite(sig.takeProfit1)).toBe(true);
      expect(sig.scoreBreakdown.length).toBe(5);
    }

    // In VITEST, LIVE forex quotes start with mid === 0 -> signalService must never invent fake signals for them
    const liveQuotes = marketDataProvider.getAllQuotes('LIVE');
    const liveSignals = signalService.generateSignals('LIVE');
    for (const sig of liveSignals) {
      expect(liveQuotes[sig.symbol]?.mid).toBeGreaterThan(0);
    }
  });

  it('orderService.modifyPosition enforces strict tenant ownership and updates SL/TP/Break-Even', async () => {
    const order = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      userId: 'usr_owner_mod',
      accountId: 'ACC_OWNER_MOD',
      accountMode: 'paper',
      stopLoss: 1.0800,
      takeProfit: 1.0950,
    });

    expect(order.success).toBe(true);
    const posId = order.position!.id;

    // Cross-tenant modification must fail closed
    const forbidden = await orderService.modifyPosition(
      posId,
      { stopLoss: 1.0820 },
      'usr_attacker',
      false
    );
    expect(forbidden.success).toBe(false);
    expect(forbidden.error).toContain('FORBIDDEN');

    // Legitimate owner moves SL to Break-Even and adjusts TP
    const updated = await orderService.modifyPosition(
      posId,
      { isBreakEven: true, takeProfit: 1.0980 },
      'usr_owner_mod',
      false
    );
    expect(updated.success).toBe(true);
    expect(updated.position?.stopLoss).toBe(updated.position?.openPrice);
    expect(updated.position?.takeProfit).toBe(1.0980);
    expect(updated.position?.isBreakEven).toBe(true);
  });

  it('copyEngine rejects unauthorized webhook signals deterministically without fake simulation', () => {
    const res = copyEngine.processSignal({
      secret: 'invalid-secret-key',
      tradeId: 'TRD-INVALID-01',
      action: 'OPEN',
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      price: 1.0850,
    });
    expect(res.success).toBe(false);
    expect(res.executedCount).toBe(0);
    expect(res.audit.status).toBe('REJECTED');
  });

  it('tradingDb.deleteJournalLogs permanently removes unowned legacy records while protecting other tenants', () => {
    tradingDb.deleteJournalLogs({ mode: 'all', isAdmin: true });

    // Unowned legacy entry (no userId)
    tradingDb.addJournalEntry({
      id: 'TRD-LEGACY-01',
      positionId: 'POS-LEGACY-01',
      symbol: 'EURUSD',
      type: 'BUY',
      entryPrice: 1.08456,
      exitPrice: 1.08446,
      stopLoss: 1.08254,
      takeProfit: 1.08954,
      openTime: Date.now() - 60000,
      closeTime: Date.now(),
      durationMs: 60000,
      durationFormatted: '1m',
      lots: 1,
      commission: -7,
      swap: 0,
      grossPnl: -10,
      pnl: -17,
      pnlPips: -1,
      pnlPercent: -0.02,
      rMultiple: -0.05,
      exitReason: 'Manual Liquidation',
      strategyName: 'Legacy Order',
      marketRegime: 'Range',
      aiTradeScore: null,
      aiReasoning: null,
      aiPostMortem: null,
    });

    // Owned by another tenant
    tradingDb.addJournalEntry({
      id: 'TRD-OTHER-TENANT',
      userId: 'usr_other_tenant',
      positionId: 'POS-OTHER-01',
      symbol: 'GBPUSD',
      type: 'SELL',
      entryPrice: 1.265,
      exitPrice: 1.262,
      stopLoss: 1.268,
      takeProfit: 1.26,
      openTime: Date.now() - 60000,
      closeTime: Date.now(),
      durationMs: 60000,
      durationFormatted: '1m',
      lots: 0.5,
      commission: -3.5,
      swap: 0,
      grossPnl: 150,
      pnl: 146.5,
      pnlPips: 30,
      pnlPercent: 0.15,
      rMultiple: 1.0,
      exitReason: 'TP Hit',
      strategyName: 'SMC',
      marketRegime: 'Trend',
      aiTradeScore: null,
      aiReasoning: null,
      aiPostMortem: null,
    });

    const del = tradingDb.deleteJournalLogs({
      mode: 'selected',
      tradeIds: ['TRD-LEGACY-01', 'TRD-OTHER-TENANT'],
      userId: 'usr_demo_session_1',
      isAdmin: false,
    });

    expect(del.deletedCount).toBe(1);
    expect(del.deletedItems.map(i => i.id)).toEqual(['TRD-LEGACY-01']);
    expect(del.journalLogs.map(i => i.id)).toEqual(['TRD-OTHER-TENANT']);
  });
});
