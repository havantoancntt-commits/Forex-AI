import { describe, it, expect } from 'vitest';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { paymentDb } from '../server/payments/db';
import { NETWORKS, SUBSCRIPTION_PLANS } from '../server/payments/config';

describe('Broker Adapters & Payment Replay Protection Tests', () => {
  it('should reject broker connection when credentials are not configured', async () => {
    const result = await brokerManager.connectBroker({
      brokerName: 'MetaTrader 5',
      accountNumber: '',
      server: '',
      platform: 'MT5',
    });

    expect(result.success).toBe(false);
    expect(result.status.status).toBe('UNCONFIGURED');
    expect(result.error).toContain('BROKER_NOT_CONFIGURED');
  });

  it('should correctly connect broker when valid credentials are provided', async () => {
    const result = await brokerManager.connectBroker({
      brokerName: 'IC Markets MT5',
      accountNumber: '8899120',
      server: 'ICMarketsSC-Live01',
      platform: 'MT5',
      password: 'LiveBrokerPassword!123',
    });

    expect(result.success).toBe(true);
    expect(result.status.status).toBe('CONNECTED');
    expect(result.status.isVerifiedLive).toBe(true);

    // Manager should recognize active live broker
    expect(brokerManager.hasActiveLiveBroker()).toBe(true);
  });

  it('should compute exact base units for USDT on BEP20 (18 decimals) and TRC20 (6 decimals)', () => {
    const plan = SUBSCRIPTION_PLANS['VIP_1_MONTH'];
    const bep20 = NETWORKS['BEP20'];
    const trc20 = NETWORKS['TRC20'];

    const bep20Units = (BigInt(plan.priceUsdt) * 10n ** BigInt(bep20.decimals)).toString();
    const trc20Units = (BigInt(plan.priceUsdt) * 10n ** BigInt(trc20.decimals)).toString();

    // 100 USDT on BEP20 = 100 * 10^18
    expect(bep20Units).toBe('100000000000000000000');
    // 100 USDT on TRC20 = 100 * 10^6
    expect(trc20Units).toBe('100000000');
  });

  it('should prevent replay attacks on webhook event receiver', () => {
    const eventId = `evt_test_replay_${Date.now()}`;

    // First time processing
    const isFirst = paymentDb.recordWebhookEvent({
      id: eventId,
      provider: 'Binance Smart Chain Scanner',
      network: 'BEP20',
      txHash: '0x9999888877776666555544443333222211110000',
      processed: true,
      createdAt: Date.now(),
    });
    expect(isFirst).toBe(true);

    // Duplicate replay event
    const isDuplicate = paymentDb.recordWebhookEvent({
      id: eventId,
      provider: 'Binance Smart Chain Scanner',
      network: 'BEP20',
      txHash: '0x9999888877776666555544443333222211110000',
      processed: true,
      createdAt: Date.now(),
    });
    expect(isDuplicate).toBe(false);
  });
});
