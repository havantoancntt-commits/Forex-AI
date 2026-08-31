import { describe, it, expect, beforeEach } from 'vitest';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { OrderStateMachine } from '../server/domain/trading/orderStateMachine';

describe('Order State Machine & Idempotency', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  it('executes valid demo order with state transition to FILLED', async () => {
    const res = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      takeProfit: 1.0950,
      accountMode: 'demo',
    });

    expect(res.success).toBe(true);
    expect(res.state).toBe('FILLED');
    expect(res.position).toBeDefined();
    expect(res.position?.symbol).toBe('EURUSD');
    expect(res.position?.lots).toBe(0.1);
  });

  it('guarantees idempotency on duplicate order submission key', async () => {
    const idempotencyKey = `IDEMP-${Date.now()}`;

    const res1 = await orderService.submitOrder({
      idempotencyKey,
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      accountMode: 'demo',
    });

    const res2 = await orderService.submitOrder({
      idempotencyKey,
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      accountMode: 'demo',
    });

    expect(res1.success).toBe(true);
    expect(res2.success).toBe(true);
    expect(res1.orderId).toBe(res2.orderId);
    expect(res1.position?.id).toBe(res2.position?.id);
  });

  it('liquidates all positions cleanly during emergency liquidation', async () => {
    await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0800,
      accountMode: 'demo',
    });
    await orderService.submitOrder({
      symbol: 'GBPUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.2500,
      accountMode: 'demo',
    });

    expect(tradingDb.getOpenPositions().length).toBe(2);

    const liqRes = await orderService.liquidateAllPositions('Emergency Liquidation Drill');
    expect(liqRes.closedCount).toBe(2);
    expect(tradingDb.getOpenPositions().length).toBe(0);
  });

  it('validates state transitions and rejects illegal transitions', () => {
    expect(OrderStateMachine.canTransition('CREATED', 'VALIDATING')).toBe(true);
    expect(OrderStateMachine.canTransition('VALIDATING', 'RISK_CHECK')).toBe(true);
    expect(OrderStateMachine.canTransition('RISK_CHECK', 'SUBMITTING')).toBe(true);
    expect(OrderStateMachine.canTransition('FILLED', 'CLOSED')).toBe(true);
    expect(OrderStateMachine.canTransition('CLOSED', 'FILLED')).toBe(false);
    expect(OrderStateMachine.canTransition('CANCELLED', 'SUBMITTING')).toBe(false);

    expect(() => {
      OrderStateMachine.validateTransition('CANCELLED', 'FILLED', 'TEST');
    }).toThrow('INVALID_STATE_TRANSITION');
  });
});
