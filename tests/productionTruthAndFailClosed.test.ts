import { describe, it, expect, beforeEach } from 'vitest';
import { ProductionTruthPolicy } from '../server/domain/ProductionTruthPolicy';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { brokerReconciliationEngine } from '../server/domain/broker/reconciliationEngine';

describe('ProductionTruthPolicy & Fail-Closed Forensic Tests', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  it('ProductionTruthPolicy: strictly rejects fake or fabricated broker states', () => {
    expect(() => {
      ProductionTruthPolicy.assertAuthoritativeBrokerState({
        id: 'brk-fake',
        name: 'Simulated Broker',
        type: 'MT5_BRIDGE',
        status: 'CONNECTED',
        pingMs: 0, // Unnatural ping
        serverTime: Date.now(),
        accountInfo: {
          accountNumber: 'ACC-MOCK-1',
          currency: 'USD',
          balance: 100000, // Hardcoded round number
          equity: 100000,
          margin: 0,
          freeMargin: 100000,
          marginLevel: 0,
          leverage: 100,
          openPositionsCount: 0,
        },
      }, true);
    }).toThrow();
  });

  it('ProductionTruthPolicy: rejects default/unauthenticated user identifiers in live mode', () => {
    expect(() => {
      ProductionTruthPolicy.assertAuthoritativeIdentity('USR-DEFAULT-TRADER', 'ACC-DEFAULT', true);
    }).toThrow(/UNAUTHENTICATED_OR_DEFAULT_IDENTITY_PROHIBITED/);

    expect(() => {
      ProductionTruthPolicy.assertAuthoritativeIdentity('', 'ACC-123', true);
    }).toThrow(/AUTHENTICATION_REQUIRED/);
  });

  it('ProductionTruthPolicy: passes only with verified live execution evidence', () => {
    const validEvidence = {
      brokerOrderId: 'ORD-LIVE-12345',
      brokerExecutionId: 'MT5-TKT-987654',
      actualFillPrice: 1.0854,
      filledLots: 0.5,
    };

    expect(() => {
      ProductionTruthPolicy.assertLiveExecutionEvidence(validEvidence, true);
    }).not.toThrow();

    const invalidEvidence = {
      brokerOrderId: 'ORD-LIVE-12345',
      brokerExecutionId: '', // Missing ticket
      actualFillPrice: 0,
      filledLots: 0.5,
    };

    expect(() => {
      ProductionTruthPolicy.assertLiveExecutionEvidence(invalidEvidence, true);
    }).toThrow(/BROKER_FILL_TICKET_MISSING/);
  });

  it('Broker Reconciliation: fails closed and blocks orders when account is locked by reconciliation engine', async () => {
    const testAccountId = 'ACC-LOCKED-001';
    
    // Simulate detected balance mismatch -> lock account
    brokerReconciliationEngine.lockAccount(testAccountId, 'Balance desynchronization detected during drift audit');
    expect(brokerReconciliationEngine.isAccountLocked(testAccountId)).toBe(true);

    const orderRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      accountId: testAccountId,
      userId: 'usr-real-test-01',
      accountMode: 'paper',
    });

    expect(orderRes.success).toBe(false);
    expect(orderRes.state).toBe('REJECTED');
    expect(orderRes.rejectionCode).toBe('RECONCILIATION_LOCK_ENGAGED');
    expect(orderRes.error).toContain('SAFETY_LOCK_ENGAGED');

    // Unlock and verify trading resumes
    brokerReconciliationEngine.unlockAccount(testAccountId);
    expect(brokerReconciliationEngine.isAccountLocked(testAccountId)).toBe(false);
  });

  it('Tenant Isolation: user cannot close position owned by another user', async () => {
    const userAOrder = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      userId: 'usr_tenant_A',
      accountId: 'ACC_A',
      accountMode: 'paper',
      stopLoss: 1.0800,
      takeProfit: 1.0950,
    });

    expect(userAOrder.success).toBe(true);
    const positionId = userAOrder.position!.id;

    // Tenant B attempts to close Tenant A's position
    const closeAttempt = await orderService.closePosition(
      positionId,
      undefined,
      'Unauthorized Cross-Tenant Close',
      'usr_tenant_B',
      false // Not admin
    );

    expect(closeAttempt.success).toBe(false);
    expect(closeAttempt.error).toContain('FORBIDDEN: Position ownership verification failed');

    // Tenant A successfully closes own position
    const legitimateClose = await orderService.closePosition(
      positionId,
      undefined,
      'Authorized Close',
      'usr_tenant_A',
      false
    );

    expect(legitimateClose.success).toBe(true);
  });
});
