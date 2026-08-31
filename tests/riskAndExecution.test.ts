import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { orderService } from '../server/domain/trading/orderService';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { tradingDb } from '../server/infrastructure/database/tradingDb';

describe('Risk Management & Live Execution Gate Tests', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  afterEach(() => {
    tradingDb.resetToDefaults();
  });

  it('should reject Live order if submitted by Demo session or unauthenticated user', async () => {
    const res = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'live',
      isDemoUser: true,
      stopLoss: 1.0800,
      takeProfit: 1.0950,
    });

    expect(res.success).toBe(false);
    expect(res.rejectionCode).toBe('DEMO_USER_PROHIBITED');
  });

  it('should reject Live order if liveConfirmation is not true', async () => {
    const res = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'live',
      userId: 'USR-REAL-123',
      isDemoUser: false,
      liveConfirmation: false, // Not confirmed!
      stopLoss: 1.0800,
      takeProfit: 1.0950,
    });

    expect(res.success).toBe(false);
    expect(res.rejectionCode).toBe('LIVE_CONFIRMATION_REQUIRED');
  });

  it('should reject Live order if no verified institutional broker is connected', async () => {
    // Ensure all brokers disconnected
    const conns = brokerManager.getConnections();
    for (const c of conns) {
      brokerManager.disconnectBroker(c.id);
    }

    const res = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'live',
      userId: 'USR-REAL-123',
      isDemoUser: false,
      liveConfirmation: true,
      stopLoss: 1.0800,
      takeProfit: 1.0950,
    });

    expect(res.success).toBe(false);
    expect(res.rejectionCode).toBe('BROKER_NOT_CONNECTED');
  });

  it('should execute paper/demo order with full risk validation and proper commissions', async () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.5,
      maxRiskPerTradePercent: 3.0,
    });

    const res = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 1.0,
      accountMode: 'paper',
      stopLoss: 1.0820,
      takeProfit: 1.0920,
    });

    expect(res.success).toBe(true);
    expect(res.position).toBeDefined();
    expect(res.position?.commission).toBe(-7.0); // $7/lot for 1.0 lot
  });
});
