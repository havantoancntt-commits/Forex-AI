import { describe, it, expect, beforeEach } from 'vitest';
import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { WebSocket } from 'ws';
import {
  marketDataProvider,
  normalizeSymbolPair,
  validateIncomingTick,
  FRESHNESS_THRESHOLDS_MS,
} from '../server/domain/market/marketDataProvider';
import { attachMarketWebSocketServer } from '../server/realtime/wsServer';
import { SubmitOrderSchema } from '../server/security/validation';
import { OrderStateMachine } from '../server/domain/trading/orderStateMachine';
import { orderService } from '../server/domain/trading/orderService';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { systemRouter } from '../server/api/systemRouter';

describe('Real-Time Market Gateway, WebSocket Transport, Order Recovery & PWA Verification', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
  });

  it('normalizes currency pair symbols and validates incoming ticks strictly', () => {
    expect(normalizeSymbolPair('eur/usd')).toBe('EUR/USD');
    expect(normalizeSymbolPair('XAU-USD')).toBe('XAU/USD');
    expect(normalizeSymbolPair('BTCUSD')).toBe('BTC/USD');

    expect(validateIncomingTick({ symbol: 'EURUSD', bid: 1.085, ask: 1.0851 }).valid).toBe(true);
    expect(validateIncomingTick({ symbol: 'EURUSD', bid: Number.NaN, ask: 1.085 }).reason).toBe('NON_FINITE_PRICE');
    expect(validateIncomingTick({ symbol: 'EURUSD', bid: 0, ask: 1.085 }).reason).toBe('NON_POSITIVE_PRICE');
    expect(validateIncomingTick({ symbol: 'EURUSD', bid: 1.09, ask: 1.08 }).reason).toBe('CROSSED_SPREAD');
    expect(validateIncomingTick({ symbol: 'EURUSD', bid: 1.0, ask: 1.2 }).reason).toBe('EXCESSIVE_SPREAD');
    expect(
      validateIncomingTick({ symbol: 'EURUSD', bid: 1.6, ask: 1.6002, previousMid: 1.085 }).reason
    ).toBe('OUTLIER_SPIKE');
  });

  it('ingests ticks with deduplication, monotonic sequences, and evaluates freshness decay accurately', () => {
    const first = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64200.5,
      ask: 64205.5,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
    });
    expect(first).not.toBeNull();
    expect(first!.normalizedSymbol).toBe('BTC/USD');
    expect(first!.feedStatus).toBe('LIVE');
    const firstSeq = first!.sequence;

    // Duplicate identical tick within 800ms window must be deduplicated cleanly
    const dup = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64200.5,
      ask: 64205.5,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
    });
    expect(dup).not.toBeNull();
    expect(dup!.sequence).toBe(firstSeq);

    // Distinct price tick increments sequence monotonically
    const second = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64212.0,
      ask: 64216.0,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
    });
    expect(second!.sequence).toBeGreaterThan(firstSeq);

    const baseTime = second!.receivedAt;
    marketDataProvider.evaluateFreshness(baseTime + FRESHNESS_THRESHOLDS_MS.delayedAfterMs + 500);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('DELAYED');

    marketDataProvider.evaluateFreshness(baseTime + FRESHNESS_THRESHOLDS_MS.staleAfterMs + 500);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('STALE');

    marketDataProvider.evaluateFreshness(baseTime + FRESHNESS_THRESHOLDS_MS.disconnectedAfterMs + 500);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('DISCONNECTED');

    // Restore fresh LIVE tick for downstream tests
    const recovered = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64220.0,
      ask: 64225.0,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
    });
    expect(recovered!.feedStatus).toBe('LIVE');

    const health = marketDataProvider.getGatewayHealth();
    expect(health.deduplicatedTicksCount).toBeGreaterThanOrEqual(1);
    expect(health.symbols.BTCUSD.feedStatus).toBe('LIVE');
  });

  it('streams market snapshots, responds to ping/subscribe, and broadcasts coalesced batches over WebSocket /ws/market', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    const gateway = attachMarketWebSocketServer(server);

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    try {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/market?mode=DEMO`);
      const messages: any[] = [];

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('WebSocket snapshot timeout')), 4000);
        ws.on('message', raw => {
          const parsed = JSON.parse(raw.toString());
          messages.push(parsed);
          if (parsed.type === 'snapshot') {
            clearTimeout(timeout);
            resolve();
          }
        });
        ws.on('error', reject);
      });

      const snapshot = messages.find(m => m.type === 'snapshot');
      expect(snapshot).toBeDefined();
      expect(snapshot.dataMode).toBe('DEMO');
      expect(snapshot.quotes.EURUSD.bid).toBeGreaterThan(0);

      // Verify ping -> pong
      ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('WebSocket pong timeout')), 3000);
        ws.on('message', raw => {
          const parsed = JSON.parse(raw.toString());
          if (parsed.type === 'pong') {
            clearTimeout(timeout);
            resolve();
          }
        });
      });

      // Verify subscribe mode change delivers new LIVE snapshot
      ws.send(JSON.stringify({ type: 'subscribe', mode: 'LIVE' }));
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('WebSocket subscribe snapshot timeout')), 3000);
        ws.on('message', raw => {
          const parsed = JSON.parse(raw.toString());
          if (parsed.type === 'snapshot' && parsed.dataMode === 'LIVE') {
            clearTimeout(timeout);
            resolve();
          }
        });
      });

      expect(gateway.getStats().activeConnections).toBeGreaterThanOrEqual(1);
      ws.close();
    } finally {
      await gateway.close();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it('preserves idempotencyKey in SubmitOrderSchema, supports CANCEL_REQUESTED, and rejects invalid order inputs cleanly', async () => {
    const parsed = SubmitOrderSchema.safeParse({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.08,
      takeProfit: 1.095,
      accountMode: 'paper',
      idempotencyKey: 'key-12345-stable',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.idempotencyKey).toBe('key-12345-stable');
    }

    expect(OrderStateMachine.canTransition('SUBMITTED', 'CANCEL_REQUESTED')).toBe(true);
    expect(OrderStateMachine.canTransition('CANCEL_REQUESTED', 'CANCELLED')).toBe(true);
    expect(OrderStateMachine.isTerminal('CANCELLED')).toBe(true);

    const pendingRejected = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      orderType: 'LIMIT',
      lots: 0.1,
      userId: 'usr_exec_validation',
      accountMode: 'paper',
    });
    expect(pendingRejected.success).toBe(false);
    expect(pendingRejected.rejectionCode).toBe('UNSUPPORTED_ORDER_TYPE');

    const badLotStep = await orderService.submitOrder({
      symbol: 'SOLUSD', // lotStep is 0.1, minLot is 0.1
      type: 'BUY',
      lots: 0.15,
      userId: 'usr_exec_validation',
      accountMode: 'paper',
    });
    expect(badLotStep.success).toBe(false);
    expect(badLotStep.rejectionCode).toBe('INVALID_LOT_STEP');

    const tick = marketDataProvider.ingestValidatedTick({
      symbol: 'BTCUSD',
      bid: 64300.0,
      ask: 64305.0,
      provider: 'BINANCE_SPOT',
      dataSource: 'BINANCE_WS',
    });
    expect(tick).not.toBeNull();
    marketDataProvider.evaluateFreshness(tick!.receivedAt + FRESHNESS_THRESHOLDS_MS.staleAfterMs + 1000);
    expect(marketDataProvider.getQuote('BTCUSD', 'LIVE')?.feedStatus).toBe('STALE');
    expect(marketDataProvider.getGatewayHealth().symbols.BTCUSD.feedStatus).toBe('STALE');

    // Live order without verified active broker fails closed immediately
    const liveWithoutBroker = await orderService.submitOrder({
      symbol: 'BTCUSD',
      type: 'BUY',
      lots: 0.01,
      stopLoss: 63000,
      takeProfit: 67000,
      userId: 'usr_exec_live_stale',
      accountMode: 'live',
      liveConfirmation: true,
    });
    expect(liveWithoutBroker.success).toBe(false);
    expect(liveWithoutBroker.rejectionCode).toBe('BROKER_NOT_CONNECTED');

    // Verify fast-close / liquidation works cleanly on paper positions without falling back to bid=0
    const paperOrder = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.07,
      takeProfit: 1.11,
      userId: 'usr_fast_close_test',
      accountMode: 'paper',
    });
    expect(paperOrder.success).toBe(true);
    const closed = await orderService.closePosition(paperOrder.position!.id, undefined, 'Fast Close', 'usr_fast_close_test');
    expect(closed.success).toBe(true);
    expect(Number.isFinite(closed.realizedPnl)).toBe(true);
  });

  it('exposes valid PWA manifest icons on disk and serves truthful /api/v1/system/diagnostics payload', async () => {
    const manifestPath = path.resolve(process.cwd(), 'public/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons) {
      const iconPath = path.resolve(process.cwd(), 'public', icon.src.replace(/^\//, ''));
      expect(fs.existsSync(iconPath)).toBe(true);
      const buf = fs.readFileSync(iconPath);
      if (icon.src.endsWith('.png')) {
        // PNG magic bytes: 89 50 4E 47
        expect(buf[0]).toBe(0x89);
        expect(buf[1]).toBe(0x50);
        expect(buf[2]).toBe(0x4e);
        expect(buf[3]).toBe(0x47);
      }
    }

    const app = express();
    app.use('/api/v1/system', systemRouter);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/system/diagnostics`);
      expect(res.status).toBe(200);
      const diag = await res.json();
      expect(diag.version).toBe('3.1.0-QUANTUM');
      expect(diag.database).toHaveProperty('mode');
      expect(diag.marketFeed).toHaveProperty('overallStatus');
      expect(diag.websocket).toHaveProperty('activeConnections');
      expect(diag.broker).toHaveProperty('hasVerifiedLiveBroker');
      expect(diag.execution.supportedOrderTypes).toEqual(['MARKET']);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
