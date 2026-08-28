import { describe, it, expect, beforeEach } from 'vitest';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { paymentDb } from '../server/payments/db';
import { VerificationEngine } from '../server/payments/verificationEngine';
import { PaymentOrder } from '../server/payments/types';
import { generalRateLimiter } from '../server/security/rateLimiter';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Concurrency & Idempotency Hardening Suite', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
    paymentDb.resetToDefaults();
  });

  it('handles 20 simultaneous concurrent order requests with unique idempotency keys cleanly', async () => {
    tradingDb.updateRiskSettings({ maxOpenPositions: 50 });
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO') || { ask: 1.0850, bid: 1.0848, mid: 1.0849 };
    const promises = Array.from({ length: 20 }, (_, i) => {
      return Promise.resolve().then(() => {
        return orderService.submitOrder({
          idempotencyKey: `CONCURRENT_ORD_${i}_${Date.now()}`,
          userId: `usr_concurrent_${i}`,
          symbol: 'EURUSD',
          type: 'BUY',
          lots: 0.05,
          stopLoss: quote.ask - 0.0030,
          takeProfit: quote.ask + 0.0070,
          accountMode: 'paper',
        });
      });
    });

    const results = await Promise.all(promises);
    expect(results.length).toBe(20);
    const successCount = results.filter(r => r.success).length;
    expect(successCount).toBe(20);

    const distinctOrderIds = new Set(results.map(r => r.orderId));
    expect(distinctOrderIds.size).toBe(20);
  });

  it('deduplicates 20 simultaneous identical order submissions with the same idempotency key', async () => {
    const quote = marketDataProvider.getQuote('GBPUSD', 'DEMO') || { ask: 1.2850, bid: 1.2848, mid: 1.2849 };
    const sharedKey = `DUPLICATE_KEY_${Date.now()}`;
    const promises = Array.from({ length: 20 }, () => {
      return Promise.resolve().then(() => {
        return orderService.submitOrder({
          idempotencyKey: sharedKey,
          userId: 'usr_dedup_test',
          symbol: 'GBPUSD',
          type: 'BUY',
          lots: 0.1,
          stopLoss: quote.ask - 0.0040,
          takeProfit: quote.ask + 0.0090,
          accountMode: 'paper',
        });
      });
    });

    const results = await Promise.all(promises);
    expect(results.length).toBe(20);

    const firstOrderId = results[0].orderId;
    for (const r of results) {
      expect(r.success).toBe(true);
      expect(r.orderId).toBe(firstOrderId);
    }
  });

  it('prevents double-spend and duplicate verification for the same blockchain transaction', async () => {
    const order1: PaymentOrder = {
      id: 'ord_concurr_1',
      orderId: 'VIP-CONCURR-1',
      userId: 'usr_alice',
      userEmail: 'alice@example.com',
      planId: 'VIP_1_MONTH',
      planName: 'VIP 1 Month',
      amount: 100,
      amountBaseUnits: '100000000000000000000',
      receivedAmount: 0,
      receivedAmountBaseUnits: '0',
      currency: 'USDT',
      network: 'BEP20',
      tokenContract: '0x55d398326f99059fF775485246999027B3197955',
      receivingAddress: '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
      confirmations: 0,
      requiredConfirmations: 15,
      status: 'PENDING',
      expiresAt: Date.now() + 3600000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const order2: PaymentOrder = {
      id: 'ord_concurr_2',
      orderId: 'VIP-CONCURR-2',
      userId: 'usr_bob',
      userEmail: 'bob@example.com',
      planId: 'VIP_1_MONTH',
      planName: 'VIP 1 Month',
      amount: 100,
      amountBaseUnits: '100000000000000000000',
      receivedAmount: 0,
      receivedAmountBaseUnits: '0',
      currency: 'USDT',
      network: 'BEP20',
      tokenContract: '0x55d398326f99059fF775485246999027B3197955',
      receivingAddress: '0x38bE51c099716Fe675D65A2C87Ce8801d0a51F10',
      confirmations: 0,
      requiredConfirmations: 15,
      status: 'PENDING',
      expiresAt: Date.now() + 3600000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    paymentDb.createOrder(order1);
    paymentDb.createOrder(order2);

    const sharedTxHash = '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef';

    // Mock Blockchain receipt verification
    paymentDb.updateOrder(order1.orderId, {
      status: 'PAID',
      txHash: sharedTxHash,
      confirmations: 20,
      reconciliationNotes: 'Verified manually on chain',
    });

    // Verification engine double-spend protection check
    const isAlreadyUsed = paymentDb.getOrderByTxHash('BEP20', sharedTxHash);
    expect(isAlreadyUsed).toBeDefined();
    expect(isAlreadyUsed?.orderId).toBe(order1.orderId);

    // Attempting to register the same hash for order 2 must throw/fail
    let duplicateRejected = false;
    try {
      paymentDb.updateOrder(order2.orderId, {
        status: 'PAID',
        txHash: sharedTxHash,
      });
    } catch {
      duplicateRejected = true;
    }
    expect(duplicateRejected).toBe(true);
  });

  it('enforces rate limiter correctly under heavy burst traffic', () => {
    const clientIp = '192.168.1.100';
    const limit = 10;
    const windowMs = 5000;

    let allowed = 0;
    let blocked = 0;

    for (let i = 0; i < 25; i++) {
      const isAllowed = generalRateLimiter.checkLimit(`test_${clientIp}`, limit, windowMs);
      if (isAllowed) {
        allowed++;
      } else {
        blocked++;
      }
    }

    expect(allowed).toBe(10);
    expect(blocked).toBe(15);
  });
});

