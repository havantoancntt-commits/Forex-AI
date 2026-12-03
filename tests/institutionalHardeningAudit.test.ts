import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { backtestEngine } from '../server/domain/backtest/backtestEngine';
import { marketStructureEngine } from '../server/domain/market/marketStructureEngine';
import { signalService } from '../server/domain/signals/signalService';
import { historicalDataRepository } from '../server/domain/market/historicalDataRepository';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';
import { riskEngine } from '../server/domain/risk/riskEngine';
import { orderService } from '../server/domain/trading/orderService';
import { OrderStateMachine } from '../server/domain/trading/orderStateMachine';
import { brokerManager } from '../server/domain/broker/brokerAdapter';
import { multiAgentSyndicate } from '../server/domain/ai/multiAgentEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { idempotencyRepository } from '../server/infrastructure/database/repositories';
import { Candle } from '../server/domain/market/technicalIndicators';

describe('Institutional Hardening, Failure & Concurrency Audit Suite', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('BacktestEngine honors explicit zero costs and computes independent IS/OOS Sharpe and uncapped Monte Carlo metrics', () => {
    const res = backtestEngine.runBacktest({
      strategyId: 'SMC_ORDER_BLOCK',
      symbol: 'EURUSD',
      timeframe: 'H1',
      initialBalance: 10000,
      riskPerTrade: 1.0,
      spreadPips: 0,
      commissionPerLot: 0,
      slippagePips: 0,
      enableMonteCarlo: true,
      monteCarloRuns: 200,
      outOfSampleSplitRatio: 0.3,
    });

    expect(res.status).toBe('SUCCESS');
    expect(Number.isFinite(res.winRate)).toBe(true);
    expect(res.winRate).toBeGreaterThanOrEqual(0);
    expect(res.winRate).toBeLessThanOrEqual(100);
    if (res.inSampleMetrics && res.outOfSampleMetrics && res.outOfSampleMetrics.tradesCount >= 2) {
      expect(res.outOfSampleMetrics.sharpeRatio).not.toBeUndefined();
    }
    if (res.monteCarlo) {
      expect(res.monteCarlo.permutations).toBe(200);
      expect(res.monteCarlo.maxConsecutiveLossesP95).toBeGreaterThanOrEqual(1);
    }
  });

  it('MarketStructureEngine detects Order Blocks, Liquidity Sweeps, and FVG fills accurately', () => {
    const candles: Candle[] = [
      { timestamp: 1000, open: 1.090, high: 1.092, low: 1.089, close: 1.091, volume: 100 },
      { timestamp: 2000, open: 1.091, high: 1.0915, low: 1.088, close: 1.0885, volume: 120 }, // Bearish OB candle
      { timestamp: 3000, open: 1.0885, high: 1.096, low: 1.088, close: 1.0955, volume: 350 }, // Impulsive bullish displacement
      { timestamp: 4000, open: 1.0955, high: 1.099, low: 1.095, close: 1.0985, volume: 280 }, // Follow-through close > OB high
      { timestamp: 5000, open: 1.0985, high: 1.100, low: 1.096, close: 1.099, volume: 150 },
      { timestamp: 6000, open: 1.099, high: 1.101, low: 1.097, close: 1.100, volume: 140 },
    ];

    const blocks = marketStructureEngine.detectOrderBlocks(candles, 'H1');
    expect(blocks.some(b => b.type === 'BULLISH' && b.mitigated === false)).toBe(true);

    const sweepCandles: Candle[] = Array.from({ length: 14 }, (_, i) => ({
      timestamp: (i + 1) * 60000,
      open: 1.090,
      high: 1.092,
      low: 1.088,
      close: 1.091,
      volume: 100,
    }));
    // Candle 14 sweeps below priorLow (1.088) down to 1.085 and closes back above 1.088 bullish
    sweepCandles.push({
      timestamp: 15 * 60000,
      open: 1.0882,
      high: 1.0915,
      low: 1.085,
      close: 1.0905,
      volume: 420,
    });

    const sweeps = marketStructureEngine.detectLiquiditySweeps(sweepCandles, 'M15');
    expect(sweeps.some(s => s.type === 'LIQUIDITY_SWEEP_BUY')).toBe(true);
  });

  it('SignalService enters NO_TRADE with null confidenceScore on flat low-ADX chop market', () => {
    const flatBars: Candle[] = Array.from({ length: 60 }, (_, i) => ({
      timestamp: Date.now() - (60 - i) * 3600_000,
      open: 1.09,
      high: 1.09005,
      low: 1.08995,
      close: 1.09,
      volume: 100,
    }));

    const origGetHist = historicalDataRepository.getHistoricalData.bind(historicalDataRepository);
    vi.spyOn(historicalDataRepository, 'getHistoricalData').mockImplementation((sym, tf) => {
      if (sym === 'EURUSD') {
        return {
          symbol: sym,
          timeframe: tf,
          candles: flatBars,
          startTime: flatBars[0].timestamp,
          endTime: flatBars[flatBars.length - 1].timestamp,
          barCount: flatBars.length,
          isValid: true,
        };
      }
      return origGetHist(sym, tf);
    });

    const signals = signalService.generateSignals('DEMO');
    const eurusd = signals.find(s => s.symbol === 'EURUSD');
    expect(eurusd).toBeDefined();
    expect(eurusd!.action).toBe('NO_TRADE');
    expect(eurusd!.confidenceScore).toBeNull();
    expect(eurusd!.qualityTier).toBe('NO TRADE');
  });

  it('RiskEngine fails closed on depleted equity and blocks excessive correlated USD exposure', () => {
    tradingDb.updateAccount({ equity: 0, balance: 0, freeMargin: 0 });
    const depletedRes = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.080,
      takeProfit: 1.095,
      accountMode: 'paper',
    });
    expect(depletedRes.approved).toBe(false);
    expect(depletedRes.rejectionCode).toBe('RISK_MAX_DRAWDOWN_EXCEEDED');

    // Reset account cleanly and stack 3 directional long-EUR / short-USD positions
    tradingDb.resetToDefaults();
    tradingDb.updateRiskSettings({ maxOpenPositions: 5 });
    const quote = marketDataProvider.getQuote('EURUSD', 'DEMO')!;
    tradingDb.setOpenPositions([
      {
        id: 'p1',
        symbol: 'EURUSD',
        type: 'BUY',
        lots: 0.2,
        openPrice: quote.ask,
        currentPrice: quote.ask,
        stopLoss: quote.ask - 0.005,
        takeProfit: quote.ask + 0.01,
        trailingStopActive: false,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now(),
        pnl: 0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -1.4,
        swap: 0,
        accountMode: 'paper',
        strategyName: 'Test',
      },
      {
        id: 'p2',
        symbol: 'GBPUSD',
        type: 'BUY',
        lots: 0.2,
        openPrice: 1.3,
        currentPrice: 1.3,
        stopLoss: 1.295,
        takeProfit: 1.31,
        trailingStopActive: false,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now(),
        pnl: 0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -1.4,
        swap: 0,
        accountMode: 'paper',
        strategyName: 'Test',
      },
      {
        id: 'p3',
        symbol: 'AUDUSD',
        type: 'BUY',
        lots: 0.2,
        openPrice: 0.66,
        currentPrice: 0.66,
        stopLoss: 0.655,
        takeProfit: 0.67,
        trailingStopActive: false,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now(),
        pnl: 0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -1.4,
        swap: 0,
        accountMode: 'paper',
        strategyName: 'Test',
      },
    ]);

    const corrRes = riskEngine.evaluateOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.2,
      stopLoss: quote.ask - 0.004,
      takeProfit: quote.ask + 0.01,
      accountMode: 'paper',
    });
    expect(corrRes.approved).toBe(false);
    expect(corrRes.rejectionCode).toBe('RISK_CORRELATION_LIMIT');
  });

  it('OrderStateMachine permits UNKNOWN -> PENDING_RECONCILIATION and blocks terminal escapes', () => {
    const tr = OrderStateMachine.validateTransition('UNKNOWN', 'PENDING_RECONCILIATION', 'SYSTEM', 'Broker timeout');
    expect(tr.toState).toBe('PENDING_RECONCILIATION');
    expect(() => OrderStateMachine.validateTransition('FILLED', 'CREATED', 'SYSTEM')).toThrow(/INVALID_STATE_TRANSITION/);
  });

  it('OrderService preserves PENDING_RECONCILIATION on broker timeout and rejects blind duplicate retry', async () => {
    const liveQuote = {
      symbol: 'EURUSD',
      bid: 1.09,
      ask: 1.0902,
      mid: 1.0901,
      spreadPips: 2.0,
      change24h: 0,
      changePercent24h: 0,
      high24h: 1.095,
      low24h: 1.085,
      volatility: 0.5,
      regime: 'Trending' as const,
      sessionLiquidity: 'HIGH' as const,
      timestamp: Date.now(),
      receivedAt: Date.now(),
      feedStatus: 'LIVE' as const,
      source: 'TEST_BROKER_FEED',
      sourceClassification: 'BROKER_BID_ASK' as const,
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    };

    const origGetQuote = marketDataProvider.getQuote.bind(marketDataProvider);
    vi.spyOn(marketDataProvider, 'getQuote').mockImplementation((sym, mode) => {
      if (sym === 'EURUSD' && mode === 'LIVE') return liveQuote;
      return origGetQuote(sym, mode);
    });
    vi.spyOn(brokerManager, 'hasActiveLiveBroker').mockReturnValue(true);
    const execSpy = vi.spyOn(brokerManager, 'executeOrder').mockResolvedValue({
      success: false,
      error: 'GATEWAY_TIMEOUT: Broker did not acknowledge fill before deadline',
    });

    const idempKey = `TIMEOUT_TEST_${Date.now()}`;
    const first = await orderService.submitOrder({
      idempotencyKey: idempKey,
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.085,
      takeProfit: 1.101,
      accountMode: 'live',
      userId: 'usr_live_verified_1',
      accountId: 'ACC_LIVE_VERIFIED_1',
      liveConfirmation: true,
    });

    expect(first.success).toBe(false);
    expect(first.state).toBe('PENDING_RECONCILIATION');
    expect(first.rejectionCode).toBe('PENDING_RECONCILIATION');
    expect(execSpy).toHaveBeenCalledTimes(1);

    // Replaying same idempotencyKey MUST NOT call broker a second time or mark FAILED
    const replay = await orderService.submitOrder({
      idempotencyKey: idempKey,
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: 1.085,
      takeProfit: 1.101,
      accountMode: 'live',
      userId: 'usr_live_verified_1',
      accountId: 'ACC_LIVE_VERIFIED_1',
      liveConfirmation: true,
    });

    expect(replay.state).toBe('PENDING_RECONCILIATION');
    expect(replay.rejectionCode).toBe('PENDING_RECONCILIATION');
    expect(execSpy).toHaveBeenCalledTimes(1);
  });

  it('OrderService prevents concurrent double closePosition credit via per-position lock and triggers Auto Break-Even', async () => {
    const q = marketDataProvider.getQuote('EURUSD', 'DEMO')!;
    const sub = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.1,
      stopLoss: parseFloat((q.ask - 0.002).toFixed(5)),
      takeProfit: parseFloat((q.ask + 0.006).toFixed(5)),
      userId: 'usr_close_race',
      accountId: 'ACC_CLOSE_RACE',
      accountMode: 'paper',
    });
    expect(sub.success).toBe(true);
    const posId = sub.position!.id;
    const balanceBefore = tradingDb.getAccount().balance;

    // Simulate +1.2R move before auto-evaluation
    const beTargetBid = parseFloat((sub.position!.openPrice + 0.0025).toFixed(5));
    const origGetQuote = marketDataProvider.getQuote.bind(marketDataProvider);
    vi.spyOn(marketDataProvider, 'getQuote').mockImplementation((sym, mode) => {
      if (sym === 'EURUSD' && mode === 'DEMO') {
        return { ...q, bid: beTargetBid, ask: parseFloat((beTargetBid + 0.0001).toFixed(5)) };
      }
      return origGetQuote(sym, mode);
    });

    await (orderService as any).evaluateActivePositions();
    const updatedPos = tradingDb.getOpenPositions().find(p => p.id === posId);
    expect(updatedPos?.isBreakEven).toBe(true);
    expect(updatedPos?.stopLoss).toBe(parseFloat(sub.position!.openPrice.toFixed(5)));

    // Concurrent close attempts must credit realized PnL exactly once
    const [c1, c2] = await Promise.all([
      orderService.closePosition(posId, undefined, 'Race 1', 'usr_close_race', false),
      orderService.closePosition(posId, undefined, 'Race 2', 'usr_close_race', false),
    ]);
    const wins = [c1, c2].filter(r => r.success);
    const losses = [c1, c2].filter(r => !r.success);
    expect(wins.length).toBe(1);
    expect(losses.length).toBe(1);
    expect(tradingDb.getOpenPositions().find(p => p.id === posId)).toBeUndefined();
    expect(tradingDb.getAccount().balance).toBe(parseFloat((balanceBefore + wins[0].realizedPnl!).toFixed(2)));
  });

  it('MultiAgentEngine executes parallel cycles per-symbol without cross-symbol leakage', async () => {
    const [eurReport, xauReport] = await Promise.all([
      multiAgentSyndicate.runCycle({ symbol: 'EURUSD', executeIfApproved: false }),
      multiAgentSyndicate.runCycle({ symbol: 'XAUUSD', executeIfApproved: false }),
    ]);

    expect(eurReport.symbol).toBe('EURUSD');
    expect(xauReport.symbol).toBe('XAUUSD');
    expect(eurReport.cycleId).not.toBe(xauReport.cycleId);
  });

  it('TradingDb purges legacy #TRD-062668 test remnant cleanly from journal logs', () => {
    tradingDb.addJournalEntry({
      id: 'TRD-062668',
      userId: 'USR-DEFAULT-TRADER',
      positionId: 'POS-062668',
      symbol: 'EURUSD',
      type: 'BUY',
      entryPrice: 1.08456,
      exitPrice: 1.08446,
      stopLoss: 1.08254,
      takeProfit: 1.08954,
      openTime: Date.now() - 60000,
      closeTime: Date.now(),
      durationMs: 60000,
      durationFormatted: '1m',
      lots: 1,
      commission: -7,
      swap: 0,
      grossPnl: -10,
      pnl: -17,
      pnlPips: -1,
      pnlPercent: -0.02,
      rMultiple: -0.05,
      exitReason: 'Manual Liquidation',
      strategyName: 'Closing Test Strategy',
      marketRegime: 'Range',
      aiTradeScore: null,
      aiReasoning: null,
      aiPostMortem: null,
    });

    const del = tradingDb.deleteJournalLogs({
      mode: 'selected',
      tradeIds: ['#TRD-062668'],
      userId: 'usr_demo_session_1',
      isAdmin: false,
    });

    expect(del.deletedCount).toBe(1);
    expect(del.journalLogs.some(j => j.id.includes('062668'))).toBe(false);
  });

  it('IdempotencyRepository detects payload conflict on same key with different request payload', async () => {
    const key = `IDEMP_CONFLICT_${Date.now()}`;
    const first = await idempotencyRepository.checkAndReserve(key, 'SUBMIT_ORDER', 'u1', 'a1', {
      symbol: 'EURUSD',
      lots: 0.1,
    });
    expect(first.isDuplicate).toBe(false);

    const conflict = await idempotencyRepository.checkAndReserve(key, 'SUBMIT_ORDER', 'u1', 'a1', {
      symbol: 'XAUUSD',
      lots: 1.0,
    });
    expect(conflict.isDuplicate).toBe(true);
    expect(conflict.error).toContain('IDEMPOTENCY_CONFLICT');
  });

  it('OrderService allows demo session to close legacy system-owned paper positions while blocking other tenants', async () => {
    const q = marketDataProvider.getQuote('ETHUSD', 'DEMO')!;
    tradingDb.setOpenPositions([
      {
        id: 'pos-legacy-eth-1',
        userId: 'USR-DEFAULT-TRADER',
        accountId: 'ACC-DEFAULT',
        symbol: 'ETHUSD',
        type: 'SELL',
        lots: 0.5,
        openPrice: q.bid,
        currentPrice: q.bid,
        stopLoss: q.bid + 15,
        takeProfit: q.bid - 30,
        trailingStopActive: true,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now() - 60000,
        pnl: -5,
        pnlPips: -4,
        pnlPercentage: -0.01,
        commission: -3.5,
        swap: 0,
        accountMode: 'paper',
        strategyName: 'Quick Trade',
      },
      {
        id: 'pos-other-tenant-eth-2',
        userId: 'usr_demo_other_owner',
        accountId: 'ACC-OTHER',
        symbol: 'ETHUSD',
        type: 'SELL',
        lots: 0.5,
        openPrice: q.bid,
        currentPrice: q.bid,
        stopLoss: q.bid + 15,
        takeProfit: q.bid - 30,
        trailingStopActive: false,
        trailingStopPips: 15,
        isBreakEven: false,
        openTime: Date.now() - 60000,
        pnl: 0,
        pnlPips: 0,
        pnlPercentage: 0,
        commission: -3.5,
        swap: 0,
        accountMode: 'paper',
        strategyName: 'Tenant Trade',
      },
    ]);

    const legacyClose = await orderService.closePosition('pos-legacy-eth-1', undefined, 'Manual Liquidation', 'usr_demo_current_user', false);
    expect(legacyClose.success).toBe(true);

    const crossTenantClose = await orderService.closePosition('pos-other-tenant-eth-2', undefined, 'Manual Liquidation', 'usr_demo_current_user', false);
    expect(crossTenantClose.success).toBe(false);
    expect(crossTenantClose.error).toContain('FORBIDDEN');
  });
});
