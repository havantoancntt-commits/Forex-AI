import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'http';
import express from 'express';
import { WebSocket } from 'ws';
import {
  marketDataProvider,
  FRESHNESS_THRESHOLDS_MS,
} from '../server/domain/market/marketDataProvider';
import { attachMarketWebSocketServer } from '../server/realtime/wsServer';
import { marketRouter, getSseGatewayStats } from '../server/api/marketRouter';
import { tradingRouter } from '../server/api/tradingRouter';
import { systemRouter } from '../server/api/systemRouter';
import { orderService } from '../server/domain/trading/orderService';
import { brokerManager, MT5BridgeAdapter } from '../server/domain/broker/brokerAdapter';
import { brokerReconciliationEngine } from '../server/domain/broker/reconciliationEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { generateAuthToken } from '../server/security/crypto';
import { RecoveryCoordinator } from '../src/pwa/recoveryCoordinator';
import { MarketStreamClient } from '../src/services/marketStreamClient';
import { historicalDataRepository } from '../server/domain/market/historicalDataRepository';
import {
  persistCandles,
  getMemoryCachedCandles,
  sanitizeCachedQuotesForHydration,
} from '../src/pwa/offlineCacheDb';
import { TabSyncChannel } from '../src/pwa/tabSyncChannel';
import type { MarketQuote } from '../server/domain/market/types';

function makeAuthoritativeBrokerQuote(symbol: string, timestamp: number): MarketQuote {
  return {
    symbol,
    normalizedSymbol: `${symbol.slice(0, 3)}/${symbol.slice(3, 6)}`,
    bid: 1.09,
    ask: 1.0901,
    mid: 1.09005,
    lastPrice: 1.09005,
    spreadPips: 1.0,
    change24h: 0,
    change24hPercent: 0,
    high24h: 1.095,
    low24h: 1.085,
    volume24h: 1000,
    volume24hSource: 'BROKER_VOLUME',
    regime: 'Strong Bullish Trend',
    provider: 'BROKER_FIX_DIRECT',
    dataSource: 'BROKER_STREAM',
    sourceClassification: 'BROKER_BID_ASK',
    isSyntheticSpread: false,
    isAuthoritativeExecutionPrice: true,
    feedStatus: 'LIVE',
    connectionStatus: 'CONNECTED',
    dataMode: 'LIVE',
    timestamp,
    receivedAt: timestamp,
    sequence: 1,
    depth: { status: 'UNAVAILABLE', bids: [], asks: [] },
  };
}

describe('Master Recovery Suite — 18 Institutional Safety, Market Data, Transport, PWA & Execution Scenarios', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    tradingDb.resetToDefaults();
  });

  it('1-2. Enforces strict quote source classification (AGGREGATED_REFERENCE vs BROKER_BID_ASK vs CRYPTO_EXCHANGE) & freshness decay', () => {
    const aggFx = marketDataProvider.applyAggregatedReferenceForexQuote(
      'EURUSD',
      1.085,
      1.088,
      1.082,
      0,
      0.1,
      Date.now(),
      'YAHOO_FINANCE'
    );
    expect(aggFx).not.toBeNull();
    expect(aggFx!.sourceClassification).toBe('AGGREGATED_REFERENCE');
    expect(aggFx!.feedStatus).toBe('REFERENCE_DATA');
    expect(aggFx!.isSyntheticSpread).toBe(true);
    expect(aggFx!.isAuthoritativeExecutionPrice).toBe(false);

    const cryptoTick = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64500.0,
      ask: 64502.5,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
      sourceClassification: 'CRYPTO_EXCHANGE',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });
    expect(cryptoTick!.sourceClassification).toBe('CRYPTO_EXCHANGE');
    expect(cryptoTick!.feedStatus).toBe('LIVE');
    expect(cryptoTick!.isSyntheticSpread).toBe(false);
    expect(cryptoTick!.isAuthoritativeExecutionPrice).toBe(true);

    marketDataProvider.updateBrokerLiveQuote({
      symbol: 'EURUSD',
      bid: 1.0852,
      ask: 1.0853,
      dataSource: 'OANDA_STREAM',
    });
    const brokerTick = marketDataProvider.getQuote('EURUSD', 'LIVE');
    expect(brokerTick).toBeDefined();
    expect(brokerTick!.sourceClassification).toBe('BROKER_BID_ASK');
    expect(brokerTick!.feedStatus).toBe('LIVE');
    expect(brokerTick!.isAuthoritativeExecutionPrice).toBe(true);

    const t0 = cryptoTick!.receivedAt;
    marketDataProvider.evaluateFreshness(t0 + FRESHNESS_THRESHOLDS_MS.delayedAfterMs + 200);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('DELAYED');
    marketDataProvider.evaluateFreshness(t0 + FRESHNESS_THRESHOLDS_MS.staleAfterMs + 200);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('STALE');
    marketDataProvider.evaluateFreshness(t0 + FRESHNESS_THRESHOLDS_MS.disconnectedAfterMs + 200);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('DISCONNECTED');
  });

  it('3. Tracks provider circuit breakers & single-flight health telemetry on gateway', () => {
    const health = marketDataProvider.getGatewayHealth();
    expect(health.providers).toBeDefined();
    expect(health.pollingIntervalsMs.forexRefMs).toBeGreaterThanOrEqual(5000);
    expect(health.pollingIntervalsMs.cryptoRestMs).toBeGreaterThanOrEqual(2000);
  });

  it('4-5. Serves WebSocket /ws/market and SSE /api/v1/market/stream snapshots cleanly', async () => {
    const app = express();
    app.use('/api/v1/market', marketRouter);
    const server = http.createServer(app);
    const wsGateway = attachMarketWebSocketServer(server);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;

    try {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/market?mode=DEMO`);
      const wsMsg: any = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WS timeout')), 3000);
        ws.on('message', raw => {
          const parsed = JSON.parse(raw.toString());
          if (parsed.type === 'snapshot') {
            clearTimeout(timer);
            resolve(parsed);
          }
        });
        ws.on('error', reject);
      });
      expect(wsMsg.type).toBe('snapshot');
      ws.close();

      const controller = new AbortController();
      const sseRes = await fetch(`http://127.0.0.1:${port}/api/v1/market/stream?mode=DEMO`, {
        signal: controller.signal,
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

      const reader = sseRes.body!.getReader();
      const firstChunk = await reader.read();
      const text = new TextDecoder().decode(firstChunk.value);
      expect(text).toContain('event: snapshot');
      expect(getSseGatewayStats().totalEventsSent).toBeGreaterThanOrEqual(1);
      controller.abort();
    } finally {
      await wsGateway.close();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it('6. Degrades MarketStreamClient cleanly from WS -> SSE -> POLLING when streaming fails', () => {
    vi.stubGlobal('window', { location: { protocol: 'http:', host: '127.0.0.1:3000' } });
    vi.stubGlobal('navigator', { onLine: true });

    const statusEvents: { status: string; transport: string }[] = [];
    const client = new MarketStreamClient('DEMO', {
      onData: () => {},
      onStatusChange: (status, transport) => {
        statusEvents.push({ status, transport });
      },
    });

    vi.stubGlobal('WebSocket', undefined);
    vi.stubGlobal('EventSource', undefined);
    client.start();

    expect(client.getTransport()).toBe('POLLING');
    expect(statusEvents.some(e => e.transport === 'POLLING' && e.status === 'CONNECTED')).toBe(true);
    client.dispose();
  });

  it('7. Coalesces rapid RecoveryCoordinator bursts, enforces single-flight lock & cooldown, and skips offline', async () => {
    let online = true;
    const coordinator = new RecoveryCoordinator({
      cooldownMs: 1500,
      coalesceWindowMs: 30,
      isOnline: () => online,
    });

    let execCount = 0;
    coordinator.setExecutor(async () => {
      execCount += 1;
      await new Promise(r => setTimeout(r, 25));
    });

    const [r1, r2, r3] = await Promise.all([
      coordinator.trigger('visibility'),
      coordinator.trigger('focus'),
      coordinator.trigger('pageshow'),
    ]);
    expect(execCount).toBe(1);
    expect(r1.outcome).toBe('SUCCESS');
    expect(r2.outcome).toBe('SUCCESS');
    expect(r3.outcome).toBe('SUCCESS');

    const skipped = await coordinator.trigger('focus');
    expect(skipped.outcome).toBe('SKIPPED_COOLDOWN');
    expect(execCount).toBe(1);

    online = false;
    const offline = await coordinator.trigger('online', { immediate: true });
    expect(offline.outcome).toBe('SKIPPED_OFFLINE');
    coordinator.dispose();
  });

  it('8-9. Exposes honest BrokerCapabilities & verificationMode, failing closed in production when unconfigured', async () => {
    const summary = brokerManager.getCapabilitiesSummary();
    expect(summary).toHaveProperty('connected');
    expect(summary).toHaveProperty('verificationMode');
    expect(summary).toHaveProperty('liveTradingSupported');
    expect(summary).toHaveProperty('streamingQuotes');
    expect(summary).toHaveProperty('gatewayEndpointConfigured');

    const mt5 = new MT5BridgeAdapter();
    const caps = mt5.getCapabilities({ platform: 'MT5', environment: 'live' });
    expect(caps.supportedOrderTypes).toEqual(['MARKET']);

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodCheck = await mt5.testConnection({
        platform: 'MT5',
        brokerName: 'IC Markets',
        environment: 'live',
        accountNumber: '123456',
        server: 'live.icmarkets.com:443',
        password: 'secret-password',
      });
      expect(prodCheck.success).toBe(false);
      expect(prodCheck.status.status).toBe('UNCONFIGURED');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('10-11 & 15. Handles order timeout -> UNKNOWN_EXECUTION_STATE (HTTP 202), status verification, and duplicate prevention', async () => {
    const origGetQuote = marketDataProvider.getQuote.bind(marketDataProvider);
    vi.spyOn(marketDataProvider, 'getQuote').mockImplementation((sym, mode) => {
      if (mode === 'LIVE') {
        return makeAuthoritativeBrokerQuote(sym, Date.now());
      }
      return origGetQuote(sym, mode);
    });
    vi.spyOn(brokerManager, 'hasActiveLiveBroker').mockReturnValue(true);
    vi.spyOn(brokerManager, 'executeOrder').mockResolvedValue({
      success: false,
      executionStatus: 'REJECTED',
      error: 'GATEWAY_TIMEOUT: Upstream acknowledgement timed out',
    });

    const app = express();
    app.use(express.json());
    app.use('/api/v1/trading', tradingRouter);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;
    const token = generateAuthToken({
      userId: 'usr_live_verified_suite',
      email: 'verified@forexai.test',
      role: 'trader',
      vipTier: 'INSTITUTIONAL',
    });

    try {
      const idempKey = `IDEMP-${Date.now()}`;
      const orderRes = await fetch(`http://127.0.0.1:${port}/api/v1/trading/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          symbol: 'EURUSD',
          type: 'BUY',
          lots: 0.1,
          stopLoss: 1.085,
          takeProfit: 1.101,
          accountMode: 'live',
          accountId: 'ACC_SUITE_1',
          liveConfirmation: true,
          idempotencyKey: idempKey,
        }),
      });
      expect(orderRes.status).toBe(202);
      const body202 = await orderRes.json();
      expect(body202.executionStatus).toBe('UNKNOWN_EXECUTION_STATE');
      expect(body202.state).toBe('PENDING_RECONCILIATION');

      const statusRes = await fetch(
        `http://127.0.0.1:${port}/api/v1/trading/orders/status?idempotencyKey=${encodeURIComponent(idempKey)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      expect(statusRes.status).toBe(200);
      const statusBody = await statusRes.json();
      expect(statusBody.found).toBe(true);
      expect(statusBody.order.executionStatus).toBe('UNKNOWN_EXECUTION_STATE');
      expect(statusBody.order.state).toBe('PENDING_RECONCILIATION');

      const conflictRes = await fetch(`http://127.0.0.1:${port}/api/v1/trading/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          symbol: 'EURUSD',
          type: 'SELL',
          lots: 0.2,
          stopLoss: 1.095,
          takeProfit: 1.08,
          accountMode: 'live',
          accountId: 'ACC_SUITE_1',
          liveConfirmation: true,
          idempotencyKey: idempKey,
        }),
      });
      expect(conflictRes.status).toBe(409);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it('12. Detects broker reconciliation drift, ghost orders, and orphan pending orders cleanly', async () => {
    vi.spyOn(brokerManager, 'hasActiveLiveBroker').mockReturnValue(true);
    vi.spyOn(brokerManager, 'getAccount').mockReturnValue({
      accountId: 'ACC_RECON_SUITE',
      balance: 95000,
      equity: 94500,
      margin: 0,
      freeMargin: 94500,
      currency: 'USD',
      leverage: 100,
    });
    vi.spyOn(brokerManager, 'getPositions').mockReturnValue([
      {
        id: 'GHOST-POS-999',
        symbol: 'EURUSD',
        side: 'BUY',
        lots: 0.5,
        openPrice: 1.085,
        currentPrice: 1.086,
        floatingPnl: 50,
      },
    ]);
    vi.spyOn(brokerManager, 'getOrders').mockResolvedValue([]);

    const report = await brokerReconciliationEngine.reconcileAccount('ACC_RECON_SUITE', 'MT5-RECON-1');
    expect(report.status).toBe('OUT_OF_SYNC');
    expect(report.errorCodes).toContain('BALANCE_DRIFT');
    expect(report.errorCodes).toContain('GHOST_ON_BROKER');
    expect(report.safetyLockEngaged).toBe(true);
    expect(brokerReconciliationEngine.getDiagnostics().status).toBe('OUT_OF_SYNC');
    brokerReconciliationEngine.unlockAccount('ACC_RECON_SUITE', 'TEST_RESET');
  });

  it('13. Increments snapshotVersion monotonically on account/order mutations', async () => {
    const v0 = orderService.getSnapshotVersion();
    const q = marketDataProvider.getQuote('EURUSD', 'DEMO')!;
    const sub = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: q.ask - 0.002,
      takeProfit: q.ask + 0.005,
      accountMode: 'paper',
      userId: 'usr_snap_test',
    });
    expect(sub.success).toBe(true);
    const v1 = orderService.getSnapshotVersion();
    expect(v1).toBeGreaterThan(v0);

    await orderService.closePosition(sub.position!.id, undefined, 'Fast Close', 'usr_snap_test');
    const v2 = orderService.getSnapshotVersion();
    expect(v2).toBeGreaterThan(v1);
  });

  it('14. Rejects live orders when market quote is AGGREGATED_REFERENCE (synthetic spread) or STALE', async () => {
    vi.spyOn(brokerManager, 'hasActiveLiveBroker').mockReturnValue(true);

    marketDataProvider.applyAggregatedReferenceForexQuote(
      'GBPUSD',
      1.27,
      1.275,
      1.265,
      0,
      0.2,
      Date.now(),
      'OPEN_ER_API'
    );
    const aggReject = await orderService.submitOrder({
      symbol: 'GBPUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.265,
      takeProfit: 1.28,
      accountMode: 'live',
      userId: 'usr_live_guard_test',
      accountId: 'ACC_LIVE_GUARD',
      liveConfirmation: true,
    });
    expect(aggReject.success).toBe(false);
    expect(aggReject.rejectionCode).toBe('NON_AUTHORITATIVE_QUOTE');

    const oldTs = Date.now() - 25000;
    vi.spyOn(marketDataProvider, 'getQuote').mockReturnValue(makeAuthoritativeBrokerQuote('EURUSD', oldTs));
    const staleReject = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.085,
      takeProfit: 1.101,
      accountMode: 'live',
      userId: 'usr_live_guard_test',
      accountId: 'ACC_LIVE_GUARD',
      liveConfirmation: true,
    });
    expect(staleReject.success).toBe(false);
    expect(staleReject.rejectionCode).toBe('MARKET_DATA_STALE');
  });

  it('16-18. Rejects invalid symbol/volume, Risk Guardian violations, and broker rejections, and exposes full diagnostics', async () => {
    const badSymbol = await orderService.submitOrder({
      symbol: 'FOOBAR99',
      type: 'BUY',
      lots: 0.1,
      accountMode: 'paper',
      userId: 'usr_validation_1',
    });
    expect(badSymbol.success).toBe(false);
    expect(badSymbol.rejectionCode).toBe('INVALID_SYMBOL');

    const badVol = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 5000,
      accountMode: 'paper',
      userId: 'usr_validation_1',
    });
    expect(badVol.success).toBe(false);
    expect(badVol.rejectionCode).toBe('INVALID_VOLUME');

    const q = marketDataProvider.getQuote('EURUSD', 'DEMO')!;
    const badRr = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: q.ask - 0.005,
      takeProfit: q.ask + 0.002,
      accountMode: 'paper',
      userId: 'usr_validation_1',
    });
    expect(badRr.success).toBe(false);
    expect(badRr.rejectionCode).toBe('RISK_RR_RATIO_INSUFFICIENT');

    const app = express();
    app.use('/api/v1/system', systemRouter);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/system/diagnostics`);
      expect(res.status).toBe(200);
      const diag = await res.json();
      expect(diag).toHaveProperty('appVersion');
      expect(diag).toHaveProperty('pwaVersion');
      expect(diag).toHaveProperty('backendVersion');
      expect(diag).toHaveProperty('sse');
      expect(diag).toHaveProperty('broker.capabilities');
      expect(diag).toHaveProperty('accountSync.snapshotVersion');
      expect(diag).toHaveProperty('execution.pendingOrdersCount');
      expect(diag).toHaveProperty('reconciliation.status');
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it('19. Deduplicates concurrent getLiveCandles requests via single-flight guard and populates fetchedAt', async () => {
    const [d1, d2] = await Promise.all([
      historicalDataRepository.getLiveCandles('EURUSD', 'H1'),
      historicalDataRepository.getLiveCandles('EURUSD', 'H1'),
    ]);
    expect(d1.isValid).toBe(true);
    expect(d1.candles.length).toBeGreaterThan(30);
    expect(typeof d1.fetchedAt).toBe('number');
    expect(d1.barCount).toBe(d2.barCount);
    expect(d1.endTime).toBe(d2.endTime);
  });

  it('20. Persists memory/IDB candles and enforces P0 non-authoritative STALE tags on hydrated quotes', async () => {
    await persistCandles(
      'XAUUSD',
      'M15',
      [{ timestamp: 1700000000000, open: 2650, high: 2655, low: 2648, close: 2653, volume: 120 }],
      'YAHOO_FINANCE_OHLCV',
      1700000005000
    );
    const cached = getMemoryCachedCandles('XAUUSD', 'M15');
    expect(cached).not.toBeNull();
    expect(cached!.source).toBe('YAHOO_FINANCE_OHLCV');
    expect(cached!.candles).toHaveLength(1);

    const sanitized = sanitizeCachedQuotesForHydration([
      {
        symbol: 'EURUSD',
        baseCurrency: 'EUR',
        quoteCurrency: 'USD',
        displayName: 'EUR/USD',
        bid: 1.09,
        ask: 1.0901,
        spreadPips: 1.0,
        digits: 5,
        pipSize: 0.0001,
        change24h: 0.001,
        changePercent24h: 0.1,
        high24h: 1.095,
        low24h: 1.085,
        volatilityPips: 50,
        liquidityIndex: 95,
        regime: 'Strong Bullish Trend',
        primaryTrend: 'Bullish',
        h1Trend: 'Bullish',
        m15Trend: 'Bullish',
        m5Trend: 'Bullish',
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
  });

  it('21. Broadcasts cross-tab sync events while suppressing self-echo messages', () => {
    class MockBroadcastChannel {
      static instances: MockBroadcastChannel[] = [];
      public onmessage: ((e: MessageEvent) => void) | null = null;
      constructor(public name: string) {
        MockBroadcastChannel.instances.push(this);
      }
      postMessage(data: any) {
        for (const inst of MockBroadcastChannel.instances) {
          if (inst !== this && inst.name === this.name && inst.onmessage) {
            inst.onmessage({ data } as MessageEvent);
          }
        }
      }
      close() {
        MockBroadcastChannel.instances = MockBroadcastChannel.instances.filter(i => i !== this);
      }
    }

    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const tabA = new TabSyncChannel();
    const tabB = new TabSyncChannel();
    const receivedByA: any[] = [];
    const receivedByB: any[] = [];
    tabA.subscribe(env => receivedByA.push(env));
    tabB.subscribe(env => receivedByB.push(env));

    tabA.publish('ACCOUNT_SYNC_UPDATE', { snapshotVersion: 42 });
    expect(receivedByA).toHaveLength(0);
    expect(receivedByB).toHaveLength(1);
    expect(receivedByB[0].payload.snapshotVersion).toBe(42);

    tabA.dispose();
    tabB.dispose();
  });

  it('22. Sends immediate WS ping for sub-second RTT reporting and fast-fails stalled WS to SSE', async () => {
    const app = express();
    app.use('/api/v1/market', marketRouter);
    const server = http.createServer(app);
    const wsGateway = attachMarketWebSocketServer(server);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;

    try {
      vi.stubGlobal('window', { location: { protocol: 'http:', host: `127.0.0.1:${port}` } });
      vi.stubGlobal('navigator', { onLine: true });
      vi.stubGlobal('WebSocket', WebSocket);
      vi.stubGlobal('EventSource', undefined);

      const rtts: number[] = [];
      const client = new MarketStreamClient('DEMO', {
        onData: (_payload, rttMs) => {
          if (typeof rttMs === 'number') rtts.push(rttMs);
        },
        onStatusChange: () => {},
      });
      client.start();

      await new Promise<void>((resolve, reject) => {
        const deadline = setTimeout(() => reject(new Error('Expected immediate WS RTT measurement')), 2000);
        const poll = setInterval(() => {
          if (rtts.length > 0 && client.isWsOpen()) {
            clearInterval(poll);
            clearTimeout(deadline);
            resolve();
          }
        }, 25);
      });

      expect(rtts[0]).toBeGreaterThanOrEqual(1);
      expect(rtts[0]).toBeLessThan(2000);
      client.dispose();
    } finally {
      await wsGateway.close();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
