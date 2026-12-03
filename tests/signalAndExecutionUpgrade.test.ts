import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { signalService } from '../server/domain/signals/signalService';
import { orderService } from '../server/domain/trading/orderService';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';
import { historicalDataRepository } from '../server/domain/market/historicalDataRepository';
import { marketStructureEngine } from '../server/domain/market/marketStructureEngine';
import { riskEngine } from '../server/domain/risk/riskEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';
import { Candle } from '../server/domain/market/technicalIndicators';

function buildTrendCandles(params: {
  count: number;
  startPrice: number;
  step: number;
  endPriceBump?: number;
  volatility?: number;
}): Candle[] {
  const { count, startPrice, step, endPriceBump = 0, volatility = Math.abs(step) * 1.4 || 0.0005 } = params;
  const now = Date.now();
  const hourMs = 3600_000;
  const candles: Candle[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const wave = (i % 4 === 0 ? 1 : -0.4) * (volatility * 0.25);
    const delta = step + (i >= count - 6 ? endPriceBump / 6 : 0) + wave;
    const open = price;
    const close = Number((open + delta).toFixed(5));
    const high = Number((Math.max(open, close) + volatility * 0.6).toFixed(5));
    const low = Number((Math.min(open, close) - volatility * 0.6).toFixed(5));
    candles.push({
      timestamp: now - (count - i) * hourMs,
      open,
      high,
      low,
      close,
      volume: 1500 + (i % 5) * 200,
    });
    price = close;
  }
  return candles;
}

describe('Signal Accuracy, Basis Calibration & Multi-TP Partial Execution', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
    riskEngine.deactivateKillSwitch('GLOBAL', 'ALL');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    riskEngine.deactivateKillSwitch('GLOBAL', 'ALL');
    tradingDb.resetToDefaults();
  });

  it('never emits a high-confidence BUY when H4/H1/M15 SMC structure is unanimously BEARISH', () => {
    const bullCandles = buildTrendCandles({
      count: 120,
      startPrice: 1.25,
      step: 0.0004,
      volatility: 0.001,
    });
    const lastClose = bullCandles[bullCandles.length - 1].close;

    marketDataProvider.ingestValidatedTick({
      symbol: 'GBPUSD',
      bid: Number((lastClose - 0.00005).toFixed(5)),
      ask: Number((lastClose + 0.00005).toFixed(5)),
      provider: 'VITEST_DEMO',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    vi.spyOn(historicalDataRepository, 'getHistoricalData').mockImplementation((sym, tf) => ({
      symbol: sym,
      timeframe: tf,
      candles: bullCandles,
      startTime: bullCandles[0].timestamp,
      endTime: bullCandles[bullCandles.length - 1].timestamp,
      barCount: bullCandles.length,
      isValid: true,
      source: 'YAHOO_FINANCE_OHLCV',
    }));

    vi.spyOn(marketStructureEngine, 'analyzeMultiTimeframe').mockReturnValue({
      symbol: 'GBPUSD',
      htfTrend: 'BEARISH',
      itfTrend: 'BEARISH',
      ltfExecution: 'BEARISH',
      confluenceScore: 90,
      primaryBias: 'BEARISH',
      hasConflict: false,
      activeOrderBlocks: [
        {
          id: 'OB-TEST-BEAR',
          type: 'BEARISH',
          high: lastClose + 0.0025,
          low: lastClose + 0.001,
          timeframe: 'H1',
          timestamp: Date.now(),
          mitigated: false,
        },
      ],
      activeFVGs: [],
      recentEvents: [],
    });

    const signals = signalService.generateSignals('DEMO');
    const gbp = signals.find(s => s.symbol === 'GBPUSD')!;
    expect(gbp).toBeDefined();
    // Unanimous bearish structure must either produce SELL or block as NO_TRADE (never a confident BUY)
    expect(gbp.action === 'BUY').toBe(false);
    if (gbp.action === 'NO_TRADE') {
      expect(gbp.confidenceScore).toBeNull();
    }
  });

  it('blocks extreme overbought/oversold parabolic exhaustion with NO_TRADE', () => {
    const parabolicRun = buildTrendCandles({
      count: 100,
      startPrice: 1.05,
      step: 0.0001,
      endPriceBump: 0.06,
      volatility: 0.0008,
    });
    const lastClose = parabolicRun[parabolicRun.length - 1].close;

    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: Number((lastClose - 0.00005).toFixed(5)),
      ask: Number((lastClose + 0.00005).toFixed(5)),
      provider: 'VITEST_DEMO',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    vi.spyOn(historicalDataRepository, 'getHistoricalData').mockImplementation((sym, tf) => ({
      symbol: sym,
      timeframe: tf,
      candles: parabolicRun,
      startTime: parabolicRun[0].timestamp,
      endTime: parabolicRun[parabolicRun.length - 1].timestamp,
      barCount: parabolicRun.length,
      isValid: true,
      source: 'YAHOO_FINANCE_OHLCV',
    }));

    vi.spyOn(marketStructureEngine, 'analyzeMultiTimeframe').mockReturnValue({
      symbol: 'EURUSD',
      htfTrend: 'BULLISH',
      itfTrend: 'BULLISH',
      ltfExecution: 'BULLISH',
      confluenceScore: 92,
      primaryBias: 'BULLISH',
      hasConflict: false,
      activeOrderBlocks: [],
      activeFVGs: [],
      recentEvents: [],
    });

    const signals = signalService.generateSignals('DEMO');
    const eur = signals.find(s => s.symbol === 'EURUSD')!;
    expect(eur).toBeDefined();
    expect(eur.action).toBe('NO_TRADE');
    expect(eur.confidenceScore).toBeNull();
  });

  it('calibrates futures-to-spot basis gap (e.g., XAUUSD GC=F vs Spot) and produces valid >=1.5R SL/TP around live entry', () => {
    const futuresGoldCandles = buildTrendCandles({
      count: 140,
      startPrice: 3745,
      step: 0.35,
      volatility: 2.2,
    });
    const futuresClose = futuresGoldCandles[futuresGoldCandles.length - 1].close;
    const spotGoldMid = futuresClose - 27.5; // ~$27.50 Comex futures basis above Spot

    marketDataProvider.ingestValidatedTick({
      symbol: 'XAUUSD',
      bid: Number((spotGoldMid - 0.12).toFixed(2)),
      ask: Number((spotGoldMid + 0.12).toFixed(2)),
      provider: 'VITEST_DEMO',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    vi.spyOn(historicalDataRepository, 'getHistoricalData').mockImplementation((sym, tf) => ({
      symbol: sym,
      timeframe: tf,
      candles: futuresGoldCandles,
      startTime: futuresGoldCandles[0].timestamp,
      endTime: futuresGoldCandles[futuresGoldCandles.length - 1].timestamp,
      barCount: futuresGoldCandles.length,
      isValid: true,
      source: 'YAHOO_FINANCE_OHLCV',
    }));

    const signals = signalService.generateSignals('DEMO');
    const xau = signals.find(s => s.symbol === 'XAUUSD')!;
    expect(xau).toBeDefined();
    expect(xau.entryZone.optimal).toBeCloseTo(spotGoldMid, 0);
    expect(Math.abs(xau.entryZone.optimal - xau.stopLoss)).toBeGreaterThan(2.5);
    expect(xau.riskRewardRatio).toBeGreaterThanOrEqual(1.5);
    expect(xau.takeProfit2).not.toBe(xau.takeProfit1);
    expect(xau.takeProfit3).not.toBe(xau.takeProfit2);
  });

  it('executes partial close at TP1 (50%), moves SL to Break-Even, promotes TP2->TP1, and closes remaining at TP2', async () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.5,
      maxRiskPerTradePercent: 3.0,
    });

    const entryBid = 1.1;
    const entryAsk = 1.1001;
    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: entryBid,
      ask: entryAsk,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    const submitRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.4,
      stopLoss: 1.0971, // 30 pips
      takeProfit: 1.1051, // +50 pips (1.67R)
      takeProfit2: 1.1081, // +80 pips (2.67R)
      takeProfit3: 1.1116, // +115 pips (3.83R)
      accountMode: 'demo',
      strategyName: 'Multi-TP Upgrade Test',
    });

    expect(submitRes.success).toBe(true);
    const posId = submitRes.position!.id;
    const openPrice = submitRes.position!.openPrice;

    // 1. Price hits TP1 (1.1051)
    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.1052,
      ask: 1.1053,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    await orderService.evaluateOpenPositionsNow();

    const afterTp1 = tradingDb.getOpenPositions().find(p => p.id === posId);
    expect(afterTp1).toBeDefined();
    expect(afterTp1!.lots).toBe(0.2); // 50% closed
    expect(afterTp1!.isBreakEven).toBe(true);
    expect(afterTp1!.stopLoss).toBe(Number(openPrice.toFixed(5)));
    expect(afterTp1!.takeProfit).toBe(1.1081); // Promoted TP2 -> TP1
    expect(afterTp1!.takeProfit2).toBe(1.1116); // Promoted TP3 -> TP2
    expect(afterTp1!.takeProfit3).toBeUndefined();
    expect(afterTp1!.trailingStopActive).toBe(true);

    const journalAfterTp1 = tradingDb.getJournalLogs();
    expect(journalAfterTp1.some(j => j.positionId === posId && j.lots === 0.2 && j.exitReason?.includes('Partial Take Profit (TP1)'))).toBe(true);

    // 2. Price hits promoted TP2 (1.1081), remaining 0.2 has next TP (1.1116) -> partial closes 0.10, then hits 1.1116 to close final 0.10
    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.1082,
      ask: 1.1083,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });
    await orderService.evaluateOpenPositionsNow();

    const afterTp2 = tradingDb.getOpenPositions().find(p => p.id === posId);
    expect(afterTp2).toBeDefined();
    expect(afterTp2!.lots).toBe(0.1);
    expect(afterTp2!.takeProfit).toBe(1.1116);
    expect(afterTp2!.takeProfit2).toBeUndefined();

    // 3. Price hits final TP3 (1.1116) -> closes 100% of remaining 0.10
    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.1117,
      ask: 1.1118,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });
    await orderService.evaluateOpenPositionsNow();

    expect(tradingDb.getOpenPositions().some(p => p.id === posId)).toBe(false);
    const closedLegs = tradingDb.getJournalLogs().filter(j => j.positionId === posId);
    expect(closedLegs).toHaveLength(3);
    expect(closedLegs.reduce((sum, j) => sum + j.lots, 0)).toBeCloseTo(0.4, 2);
  });

  it('still closes 100% on single-TP positions without takeProfit2', async () => {
    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.1,
      ask: 1.1001,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    const submitRes = await orderService.submitOrder({
      symbol: 'EURUSD',
      type: 'BUY',
      lots: 0.2,
      stopLoss: 1.0971,
      takeProfit: 1.1051,
      accountMode: 'demo',
    });

    expect(submitRes.success).toBe(true);
    const posId = submitRes.position!.id;

    marketDataProvider.ingestValidatedTick({
      symbol: 'EURUSD',
      bid: 1.1052,
      ask: 1.1053,
      provider: 'VITEST_ECN',
      providerTimestamp: Date.now(),
      dataSource: 'DEMO_BASELINE',
      sourceClassification: 'DEMO',
      isSyntheticSpread: false,
      isAuthoritativeExecutionPrice: true,
    });

    await orderService.evaluateOpenPositionsNow();
    expect(tradingDb.getOpenPositions().some(p => p.id === posId)).toBe(false);
    const closed = tradingDb.getJournalLogs().find(j => j.positionId === posId);
    expect(closed).toBeDefined();
    expect(closed!.lots).toBe(0.2);
  });
});
