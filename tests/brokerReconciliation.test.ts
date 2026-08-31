import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { brokerReconciliationEngine } from '../server/domain/broker/reconciliationEngine';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';

describe('Institutional Broker Reconciliation Engine', () => {
  beforeEach(async () => {
    tradingDb.setOpenPositions([]);
    // Disconnect existing brokers
    const conns = brokerManager.getConnections();
    conns.forEach(c => brokerManager.disconnectBroker(c.id));
  });

  afterEach(() => {
    brokerReconciliationEngine.stopPeriodicReconciliation();
  });

  it('should return IN_SYNC when internal DB and broker state match', async () => {
    await brokerManager.connectBroker({
      id: 'BRK-REC-01',
      brokerName: 'IC Markets Institutional',
      accountNumber: 'ACC-REC-01',
      server: 'ICMarkets-Live01',
      platform: 'MT5',
      environment: 'demo',
      password: 'StrongPassword123!',
    });

    const report = await brokerReconciliationEngine.reconcileAccount('ACC-REC-01', 'BRK-REC-01');
    expect(report.status).toBe('IN_SYNC');
    expect(report.safetyLockEngaged).toBe(false);
    expect(report.mismatches.length).toBe(0);
  });

  it('should detect balance discrepancy and report warning or degraded status', async () => {
    await brokerManager.connectBroker({
      id: 'BRK-REC-02',
      brokerName: 'Pepperstone ECN',
      accountNumber: 'ACC-REC-02',
      server: 'Pepperstone-Live01',
      platform: 'MT5',
      environment: 'demo',
      password: 'StrongPassword123!',
    });

    // Simulate internal balance difference
    tradingDb.updateAccount({ balance: 99500.0 });

    const report = await brokerReconciliationEngine.reconcileAccount('ACC-REC-02', 'BRK-REC-02');
    expect(report.status).toBe('OUT_OF_SYNC'); // Large delta (> $10) marks as critical out of sync
    expect(report.safetyLockEngaged).toBe(true);
    expect(brokerReconciliationEngine.isAccountLocked('ACC-REC-02')).toBe(true);

    // Reset account balance
    tradingDb.updateAccount({ balance: 100000.0 });
  });

  it('should detect ghost positions and missing positions between internal DB and broker', async () => {
    await brokerManager.connectBroker({
      id: 'BRK-REC-03',
      brokerName: 'Swissquote Prime',
      accountNumber: 'ACC-REC-03',
      server: 'Swissquote-Live',
      platform: 'MT5',
      environment: 'demo',
      password: 'StrongPassword123!',
    });

    // Add a position in internal DB that is missing on the broker
    tradingDb.setOpenPositions([
      {
        id: 'POS-PHANTOM-999',
        userId: 'USR-TEST',
        accountId: 'ACC-REC-03',
        symbol: 'XAUUSD',
        type: 'BUY',
        lots: 1.0,
        openPrice: 2750.0,
        currentPrice: 2750.0,
        stopLoss: 2735.0,
        takeProfit: 2780.0,
        trailingStopActive: false,
        isBreakEven: false,
        openTime: Date.now(),
        pnl: -7.0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -7.0,
        swap: 0,
        accountMode: 'demo',
      },
    ]);

    const report = await brokerReconciliationEngine.reconcileAccount('ACC-REC-03', 'BRK-REC-03');
    expect(report.status).toBe('OUT_OF_SYNC');
    expect(report.safetyLockEngaged).toBe(true);
    expect(report.mismatches.some(m => m.type === 'MISSING_IN_BROKER')).toBe(true);
  });

  it('should block order submission when account is locked by reconciliation engine and allow admin unlock', async () => {
    const accountId = 'ACC-LOCKED-01';

    // Trigger reconciliation lock
    await brokerManager.connectBroker({
      id: 'BRK-LOCKED',
      brokerName: 'Test Broker',
      accountNumber: accountId,
      server: 'Test-Server',
      platform: 'MT5',
      environment: 'demo',
      password: 'Password123!',
    });

    // Inject mismatched position to trigger lock
    tradingDb.setOpenPositions([
      {
        id: 'POS-UNMATCHED',
        userId: 'USR-LOCKED',
        accountId: accountId,
        symbol: 'BTCUSD',
        type: 'BUY',
        lots: 0.5,
        openPrice: 95000,
        currentPrice: 95000,
        stopLoss: 90000,
        takeProfit: 100000,
        trailingStopActive: false,
        isBreakEven: false,
        openTime: Date.now(),
        pnl: 0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -3.5,
        swap: 0,
        accountMode: 'demo',
      },
    ]);

    await brokerReconciliationEngine.reconcileAccount(accountId, 'BRK-LOCKED');
    expect(brokerReconciliationEngine.isAccountLocked(accountId)).toBe(true);

    // Attempt to submit order on the locked account
    const submitRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.0700,
      takeProfit: 1.1000,
      accountId: accountId,
      userId: 'USR-LOCKED',
    });

    expect(submitRes.success).toBe(false);
    expect(submitRes.rejectionCode).toBe('RECONCILIATION_LOCK_ENGAGED');

    // Admin unlocks account
    const unlockRes = brokerReconciliationEngine.unlockAccount(accountId, 'Admin investigated and cleared discrepancy');
    expect(unlockRes).toBe(true);
    expect(brokerReconciliationEngine.isAccountLocked(accountId)).toBe(false);
  });
});
