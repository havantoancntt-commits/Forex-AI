import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';
import { currencyConversionService } from '../server/domain/market/currencyConversionService';
import {
  calculateRequiredMarginUSD,
  getPipValuePerLotUSD,
  calculateSafeRiskLotSize,
} from '../src/utils/tradingMath';
import { postgresBridge } from '../server/infrastructure/database/pgAdapter';
import {
  tradingAccountRepository,
  tradeJournalRepository,
} from '../server/infrastructure/database/repositories';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { orderService } from '../server/domain/trading/orderService';
import { copyTradingRouter } from '../server/copytrading/routes';
import { copyTradingDb } from '../server/copytrading/db';
import { getBlockchainWebhookSecret } from '../server/payments/config';
import { generateAuthToken } from '../server/security/crypto';
import {
  sanitizeCachedQuotesForHydration,
  persistCandles,
  getMemoryCachedCandles,
  getPersistedCandles,
} from '../src/pwa/offlineCacheDb';

function startTestApp(mountPath: string, router: express.Router): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise(resolve => {
    const app = express();
    app.use(express.json());
    app.use(mountPath, router);
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('Security, Financial Math & Realtime Hardening Regression Suite', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  afterEach(() => {
    tradingDb.resetToDefaults();
    vi.restoreAllMocks();
  });

  it('1. USD-base & Cross-pair margin calculation avoids 150x USDJPY notional bug on backend & frontend', () => {
    // Seed DEMO quotes cleanly
    const quotes = [
      { symbol: 'USDJPY', bid: 155.0, ask: 155.02 },
      { symbol: 'USDCAD', bid: 1.4, ask: 1.4002 },
      { symbol: 'USDCHF', bid: 0.88, ask: 0.8802 },
      { symbol: 'EURUSD', bid: 1.08, ask: 1.0802 },
      { symbol: 'GBPUSD', bid: 1.27, ask: 1.2702 },
      { symbol: 'XAUUSD', bid: 2650.0, ask: 2650.4 },
    ];

    // Frontend: 1.00 lot USDJPY @ 155.0 with 1:100 leverage => $100,000 / 100 = $1,000 (NOT ~$155,000!)
    expect(calculateRequiredMarginUSD('USDJPY', 1.0, 155.0, 100, quotes)).toBe(1000);
    expect(calculateRequiredMarginUSD('USDCAD', 1.0, 1.4, 100, quotes)).toBe(1000);
    expect(calculateRequiredMarginUSD('USDCHF', 1.0, 0.88, 100, quotes)).toBe(1000);
    // EURUSD 1.00 lot @ 1.0801, 1:100 => $1,080.10
    expect(calculateRequiredMarginUSD('EURUSD', 1.0, 1.0801, 100, quotes)).toBe(1080.1);
    // XAUUSD 1.00 lot (contractSize 100) @ 2650, 1:100 => $2,650
    expect(calculateRequiredMarginUSD('XAUUSD', 1.0, 2650, 100, quotes)).toBe(2650);
    // Cross pair EURGBP: notional uses EURUSD base bridge (100,000 * 1.0801 / 100) = $1,080.10
    expect(calculateRequiredMarginUSD('EURGBP', 1.0, 0.8504, 100, quotes)).toBe(1080.1);

    // Pip value returns 0 (fail-closed) when conversion bridge missing instead of fabricating 155.0 / 1.40
    expect(getPipValuePerLotUSD('USDJPY', [])).toBe(0);
    expect(getPipValuePerLotUSD('EURGBP', [])).toBe(0);
    expect(getPipValuePerLotUSD('USDJPY', quotes)).toBeCloseTo(1000 / 155.01, 2);

    // Safe floor lot sizing guarantees actual risk <= budget
    const lot = calculateSafeRiskLotSize(100, 25, 10, 0.01, 10, 0.01);
    expect(lot).toBe(0.4);

    // Backend CurrencyConversionService & MarketDataProvider parity in DEMO mode
    const jpySizing = currencyConversionService.calculatePositionSize({
      symbol: 'USDJPY',
      accountBalance: 100000,
      riskPercentage: 1,
      entryPrice: 155.0,
      stopLossPrice: 154.5,
      leverage: 100,
      mode: 'DEMO',
    });
    expect(jpySizing.isValid).toBe(true);
    expect(jpySizing.requiredMarginUSD).toBeCloseTo(jpySizing.lots * 1000, 1);

    const backendMargin = marketDataProvider.calculateMargin('USDJPY', 1.0, 100, 'DEMO');
    expect(backendMargin).toBe(1000);
  });

  it('2. Out-of-order tick with older providerTimestamp is rejected by marketDataProvider', () => {
    const baseTs = Date.now() - 1000;
    const accepted = marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.091,
      ask: 1.0912,
      provider: 'TestECNBroker',
      dataSource: 'BROKER_STREAM',
      sourceClassification: 'BROKER_BID_ASK',
      isAuthoritativeExecutionPrice: true,
      isSyntheticSpread: false,
      providerTimestamp: baseTs + 500,
    });
    expect(accepted).not.toBeNull();

    const staleOutOfOrder = marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.055,
      ask: 1.0552,
      provider: 'TestECNBroker',
      dataSource: 'BROKER_STREAM',
      sourceClassification: 'BROKER_BID_ASK',
      isAuthoritativeExecutionPrice: true,
      isSyntheticSpread: false,
      providerTimestamp: baseTs, // older than baseTs + 500
    });
    expect(staleOutOfOrder).toBeNull();
    const liveQuote = marketDataProvider.getQuote('EURUSD', 'LIVE');
    expect(liveQuote?.bid).toBe(1.091);
  });

  it('3. pgAdapter.withUserTransaction executes parameterized set_config (not invalid SET LOCAL $1)', async () => {
    const executedSql: Array<{ text: string; params?: any[] }> = [];
    const fakeClient = {
      query: vi.fn(async (text: string, params?: any[]) => {
        executedSql.push({ text, params });
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };

    const poolMock = {
      connect: vi.fn(async () => fakeClient),
    };
    const origIsActive = (postgresBridge as any).isConnected;
    const origIsConfigured = (postgresBridge as any).isConfiguredFlag;
    const origPool = (postgresBridge as any).pool;
    (postgresBridge as any).isConnected = true;
    (postgresBridge as any).isConfiguredFlag = true;
    (postgresBridge as any).pool = poolMock;

    try {
      await postgresBridge.withUserTransaction('USR-TENANT-99', async client => {
        await client.query('SELECT 1');
        return 'ok';
      });
    } finally {
      (postgresBridge as any).isConnected = origIsActive;
      (postgresBridge as any).isConfiguredFlag = origIsConfigured;
      (postgresBridge as any).pool = origPool;
    }

    expect(executedSql[0].text).toBe('BEGIN');
    expect(executedSql[1].text).toBe("SELECT set_config('app.current_user_id', $1, true)");
    expect(executedSql[1].params).toEqual(['USR-TENANT-99']);
    expect(executedSql.some(q => q.text === 'COMMIT')).toBe(true);
    expect(fakeClient.release).toHaveBeenCalledOnce();
  });

  it('4. verifyAccountOwnership denies mismatched ACC-* accounts and deleteTrades fails closed without scope', async () => {
    const mismatched = await tradingAccountRepository.verifyAccountOwnership('ACC-USR-BETA', 'USR-ALPHA', false);
    expect(mismatched.authorized).toBe(false);
    expect(mismatched.error).toContain('FORBIDDEN');

    const matched = await tradingAccountRepository.verifyAccountOwnership('ACC-USR-ALPHA', 'USR-ALPHA', false);
    expect(matched.authorized).toBe(true);

    await expect(tradeJournalRepository.deleteTrades({ mode: 'all' }, undefined, false)).rejects.toThrow(
      'UNAUTHORIZED_DELETE_REQUIRES_SCOPE'
    );
  });

  it('5. orderService persists early rejection diagnostics and gates legacy exemption in production', async () => {
    const idempKey = `IDEMP-REJ-${Date.now()}`;
    const badOrder = await orderService.submitOrder({
      idempotencyKey: idempKey,
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.0001, // Below minLot
      accountMode: 'paper',
      userId: 'USR-ALPHA',
    });
    expect(badOrder.success).toBe(false);
    expect(badOrder.rejectionCode).toBe('INVALID_VOLUME');

    const status = await orderService.getOrderStatus({ idempotencyKey: idempKey, userId: 'USR-ALPHA' });
    expect(status.found).toBe(true);
    expect(status.order?.state).toBe('REJECTED');
    expect(status.order?.rejectionCode).toBe('INVALID_VOLUME');
    expect(status.order?.error).toContain('Lot size');

    // Legacy ownership exemption disabled when NODE_ENV=production
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      tradingDb.addPosition({
        id: 'POS-LEGACY-PROD-CHECK',
        userId: 'USR-DEFAULT-TRADER',
        accountId: 'ACC-DEFAULT',
        symbol: 'EURUSD',
        type: 'BUY',
        lots: 0.1,
        openPrice: 1.08,
        currentPrice: 1.081,
        stopLoss: 0,
        takeProfit: 0,
        trailingStopActive: false,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now() - 60000,
        pnl: 9.3,
        pnlPips: 10,
        pnlPercentage: 0.01,
        commission: -0.7,
        swap: 0,
        accountMode: 'paper',
      });
      const closeAttempt = await orderService.closePosition(
        'POS-LEGACY-PROD-CHECK',
        undefined,
        'Cross-Tenant Attempt',
        'USR-ATTACKER',
        false
      );
      expect(closeAttempt.success).toBe(false);
      expect(closeAttempt.error).toContain('FORBIDDEN');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('6. CopyTrading endpoints strip webhookSecret, stop cross-master webhook spoofing, reject unauthed dashboard, and ignore client exitPrice', async () => {
    const { server, baseUrl } = await startTestApp('/api/copytrading', copyTradingRouter);
    try {
      // a) Public masters never leak webhookSecret
      const mastersRes = await fetch(`${baseUrl}/api/copytrading/masters`);
      expect(mastersRes.status).toBe(200);
      const mastersBody = await mastersRes.json();
      expect(Array.isArray(mastersBody.masters)).toBe(true);
      expect(mastersBody.masters.length).toBeGreaterThan(0);
      for (const m of mastersBody.masters) {
        expect(m.webhookSecret).toBeUndefined();
      }

      // b) Cross-master webhook spoofing blocked with 403
      const allMasters = copyTradingDb.getAllMasters();
      const targetMaster = allMasters[0];
      const otherMaster = allMasters[1];
      const spoofRes = await fetch(`${baseUrl}/api/copytrading/masters/${targetMaster.id}/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: otherMaster.webhookSecret,
          action: 'OPEN',
          symbol: 'EURUSD',
          type: 'BUY',
          lots: 0.1,
          price: 1.085,
        }),
      });
      expect(spoofRes.status).toBe(403);

      // c) Unauthenticated dashboard & broker-bridge/test blocked with 401
      const unauthDash = await fetch(`${baseUrl}/api/copytrading/user/dashboard?userId=victim`);
      expect(unauthDash.status).toBe(401);

      const unauthBridge = await fetch(`${baseUrl}/api/copytrading/broker-bridge/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broker: 'IC Markets', accountNumber: '12345' }),
      });
      expect(unauthBridge.status).toBe(401);

      // d) Client exitPrice manipulation ignored and USDJPY realized PnL calculated accurately (not ~150x!)
      const traderToken = generateAuthToken({
        userId: 'USR-COPY-OWNER',
        email: 'copyowner@quant.test',
        role: 'trader',
        vipTier: 'VIP_TIER_1',
        isDemo: false,
      });

      const posId = `cp_test_usdjpy_${Date.now()}`;
      copyTradingDb.upsertCopiedPosition({
        id: posId,
        subscriptionId: `USR-COPY-OWNER_${targetMaster.id}`,
        userId: 'USR-COPY-OWNER',
        masterId: targetMaster.id,
        masterName: targetMaster.name,
        masterTradeId: 'mtr_01',
        symbol: 'USDJPY',
        type: 'BUY',
        masterLots: 1.0,
        userLots: 1.0,
        masterEntryPrice: 155.0,
        userEntryPrice: 155.0,
        currentPrice: 155.1, // +10 pips (~$64.51, NOT ~$1,000!)
        stopLoss: 154.0,
        takeProfit: 156.0,
        pnlUSD: 64.5,
        pnlPips: 10,
        openTime: Date.now(),
        slippagePips: 0,
        status: 'ACTIVE',
      });

      // Ensure live USDJPY quote matches 155.10 bid
      marketDataProvider.ingestValidatedTick({
        symbol: 'USDJPY',
        bid: 155.1,
        ask: 155.12,
        provider: 'TestECNBroker',
        dataSource: 'BROKER_STREAM',
        sourceClassification: 'BROKER_BID_ASK',
        isAuthoritativeExecutionPrice: true,
        isSyntheticSpread: false,
        providerTimestamp: Date.now(),
      });

      const closeRes = await fetch(`${baseUrl}/api/copytrading/user/close-position`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${traderToken}`,
        },
        body: JSON.stringify({
          positionId: posId,
          exitPrice: 199.99, // Forged astronomical client price MUST be ignored
        }),
      });
      expect(closeRes.status).toBe(200);
      const closeBody = await closeRes.json();
      expect(closeBody.position.closePrice).toBeCloseTo(155.1, 2);
      // 10 pips on 1.00 lot USDJPY at ~155.10 is ~$64.47 less $3.50 commission = ~$60.97 (never >$200)
      expect(closeBody.position.pnlUSD).toBeGreaterThan(50);
      expect(closeBody.position.pnlUSD).toBeLessThan(80);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it('7. Production payment webhook secret fails closed when env var is missing/weak', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.BLOCKCHAIN_WEBHOOK_SECRET;
    process.env.NODE_ENV = 'production';
    delete process.env.BLOCKCHAIN_WEBHOOK_SECRET;

    try {
      expect(() => getBlockchainWebhookSecret()).toThrow('SECURITY_MISCONFIGURATION');
      process.env.BLOCKCHAIN_WEBHOOK_SECRET = 'short';
      expect(() => getBlockchainWebhookSecret()).toThrow('SECURITY_MISCONFIGURATION');
      process.env.BLOCKCHAIN_WEBHOOK_SECRET = 'super_secure_webhook_secret_32_chars';
      expect(getBlockchainWebhookSecret()).toBe('super_secure_webhook_secret_32_chars');
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) {
        delete process.env.BLOCKCHAIN_WEBHOOK_SECRET;
      } else {
        process.env.BLOCKCHAIN_WEBHOOK_SECRET = prevSecret;
      }
    }
  });

  it('8. PWA offline cache hydration enforces STALE/non-authoritative flags and validates TTL/schemaVersion', async () => {
    const sanitized = sanitizeCachedQuotesForHydration([
      {
        symbol: 'EURUSD',
        baseCurrency: 'EUR',
        quoteCurrency: 'USD',
        displayName: 'EUR / USD',
        bid: 1.085,
        ask: 1.0852,
        spreadPips: 2,
        digits: 5,
        pipSize: 0.0001,
        change24h: 0.001,
        changePercent24h: 0.1,
        high24h: 1.09,
        low24h: 1.08,
        volatilityPips: 55,
        liquidityIndex: 92,
        regime: 'Range / Consolidation',
        primaryTrend: 'Neutral',
        h1Trend: 'Neutral',
        m15Trend: 'Neutral',
        m5Trend: 'Neutral',
        isSpreadAbnormal: false,
        isPriceSpike: false,
        session: 'London',
        lastUpdated: Date.now(),
        feedStatus: 'LIVE',
        connectionStatus: 'CONNECTED',
        isAuthoritativeExecutionPrice: true,
      },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].feedStatus).toBe('STALE');
    expect(sanitized[0].connectionStatus).toBe('RECONNECTING');
    expect(sanitized[0].isAuthoritativeExecutionPrice).toBe(false);

    await persistCandles('EURUSD', 'H1', [{ time: Date.now(), open: 1.08, high: 1.085, low: 1.079, close: 1.084, volume: 100 }], 'LIVE_TEST');
    const cached = getMemoryCachedCandles('EURUSD', 'H1');
    expect(cached).not.toBeNull();
    expect(cached?.schemaVersion).toBe(2);
    expect(cached?.expiresAt).toBeGreaterThan(Date.now());

    // Simulate expired entry in L1 memory
    if (cached) {
      cached.expiresAt = Date.now() - 1000;
    }
    expect(getMemoryCachedCandles('EURUSD', 'H1')).toBeNull();
    expect(await getPersistedCandles('EURUSD', 'H1')).toBeNull();
  });
});
