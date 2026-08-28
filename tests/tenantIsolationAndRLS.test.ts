import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { paymentDb } from '../server/payments/db';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { postgresBridge } from '../server/infrastructure/database/pgAdapter';
import { PaymentOrder } from '../server/payments/types';

describe('Tenant Isolation & Row-Level User Isolation Audit', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  afterEach(() => {
    tradingDb.resetToDefaults();
  });

  it('withUserTransaction strictly rejects empty or invalid userId', async () => {
    await expect(postgresBridge.withUserTransaction('', async () => true)).rejects.toThrow(
      'INVALID_TENANT_CONTEXT'
    );
    await expect(postgresBridge.withUserTransaction('   ', async () => true)).rejects.toThrow(
      'INVALID_TENANT_CONTEXT'
    );
  });

  it('User A cannot view or access User B broker connections', async () => {
    const userA = 'USR-ALPHA-123';
    const userB = 'USR-BETA-456';

    const connA = await brokerManager.connectBroker({
      userId: userA,
      brokerName: 'IC Markets Live A',
      accountNumber: '11223344',
      server: 'ICMarketsSC-Live01',
      platform: 'MT5',
      password: 'encrypted_pass_a',
    });
    expect(connA.success).toBe(true);

    const connB = await brokerManager.connectBroker({
      userId: userB,
      brokerName: 'Pepperstone Live B',
      accountNumber: '99887766',
      server: 'Pepperstone-Live02',
      platform: 'MT5',
      password: 'encrypted_pass_b',
    });
    expect(connB.success).toBe(true);

    const userAConnections = brokerManager.getConnections(userA);
    expect(userAConnections.length).toBe(1);
    expect(userAConnections[0].accountNumber).toContain('344');
    expect(userAConnections.some(c => c.accountNumber.includes('766'))).toBe(false);

    const userBConnections = brokerManager.getConnections(userB);
    expect(userBConnections.length).toBe(1);
    expect(userBConnections[0].accountNumber).toContain('766');
    expect(userBConnections.some(c => c.accountNumber.includes('344'))).toBe(false);

    const disconnected = brokerManager.disconnectBroker(connB.status.id, userA);
    expect(disconnected).toBe(false);
    expect(brokerManager.getConnection(connB.status.id, userB)).toBeDefined();
  });

  it('Broker connections strictly reject unauthenticated userId in production', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      const resWithoutUser = await brokerManager.connectBroker({
        brokerName: 'Live Broker',
        accountNumber: '12345678',
        server: 'LiveServer01',
        platform: 'MT5',
        environment: 'live',
        password: 'pass',
      });

      expect(resWithoutUser.success).toBe(false);
      expect(resWithoutUser.rejectionCode).toBe('INVALID_BROKER_OWNERSHIP');
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it('User A cannot access or upgrade User B subscription/payment orders', () => {
    const userA = 'USR-ALPHA-123';
    const userB = 'USR-BETA-456';
    const now = Date.now();

    const orderA: PaymentOrder = {
      id: 'ORD_TEST_A_01',
      orderId: 'ORD-USDT-ALPHA-01',
      userId: userA,
      userEmail: 'alpha@quant.test',
      planId: 'VIP_1_MONTH',
      planName: 'VIP 1 Month',
      amount: 100,
      amountBaseUnits: '100000000000000000000',
      receivedAmount: 0,
      receivedAmountBaseUnits: '0',
      currency: 'USDT',
      network: 'BEP20',
      tokenContract: '0x55d398326f99059ff775485246999027b3197955',
      receivingAddress: '0x000000000000000000000000000000000000dead',
      status: 'PENDING',
      confirmations: 0,
      requiredConfirmations: 15,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + 3600000,
    };

    paymentDb.createOrder(orderA);

    const userAOrders = paymentDb.listOrders({ userId: userA });
    expect(userAOrders.some(o => o.orderId === orderA.orderId)).toBe(true);

    const userBOrders = paymentDb.listOrders({ userId: userB });
    expect(userBOrders.some(o => o.orderId === orderA.orderId)).toBe(false);
  });
});

