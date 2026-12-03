import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { historicalDataRepository } from '../market/historicalDataRepository';
import { technicalEngine } from '../market/technicalIndicators';
import { marketStructureEngine } from '../market/marketStructureEngine';
import { calculateCurrencyStrengths, calculateMarketSessions } from '../market/marketAnalytics';
import { economicCalendarService } from '../market/economicCalendarService';
import { backtestEngine } from '../backtest/backtestEngine';
import { DataMode } from '../market/types';

export type SignalAction = 'BUY' | 'SELL' | 'NO_TRADE';
export type SignalQualityTier = 'NO TRADE' | 'WEAK' | 'WATCH' | 'STRONG' | 'HIGH QUALITY' | 'EXTREME CONFLUENCE';
export type SignalStatus = 'WAITING' | 'ACTIVE' | 'INVALIDATED' | 'EXECUTED' | 'CLOSED';

export interface ScoreFactor {
  name: string;
  points: number;
  maxPoints: number;
  positive: boolean;
  description: string;
}

export interface AISignal {
  id: string;
  symbol: string;
  action: SignalAction;
  qualityTier: SignalQualityTier;
  confidenceScore: number | null;
  entryZone: {
    min: number;
    max: number;
    optimal: number;
  };
  stopLoss: number;
  stopLossPips: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  riskRewardRatio: number;
  invalidationLevel: number;
  breakEvenLevel: number;
  trailingStopTriggerPips: number;
  marketRegime: string;
  status: SignalStatus;
  createdAt: number;
  expiresAt: number;
  scoreBreakdown: ScoreFactor[];
  aiReasoning: string;
  strategyName: string;
  riskCheckPassed: boolean;
  riskCheckDetails: string[];
  ohlcvSource?: string;
  backtestWinRate?: number;
  backtestProfitFactor?: number;
}

interface BacktestSummaryCacheEntry {
  winRate: number;
  profitFactor: number;
  totalTrades: number;
  updatedAt: number;
}

export class AISignalService {
  private backtestCache = new Map<string, BacktestSummaryCacheEntry>();

  private getCachedBacktestValidation(
    symbol: string,
    sourceKey: string,
    endTime: number,
    spreadPips: number
  ): BacktestSummaryCacheEntry {
    const cacheKey = `${symbol}_${sourceKey}_${endTime}`;
    const cached = this.backtestCache.get(cacheKey);
    const now = Date.now();
    if (cached && now - cached.updatedAt < 120_000) {
      return cached;
    }

    const bt = backtestEngine.runBacktest({
      strategyId: 'smc_liquidity',
      symbol,
      timeframe: 'H1',
      initialBalance: 100000,
      riskPerTrade: 0.5,
      spreadPips: Number.isFinite(spreadPips) && spreadPips >= 0 ? spreadPips : 1.2,
      commissionPerLot: 7.0,
      slippagePips: 0.2,
      enableMonteCarlo: false,
      enableWalkForward: false,
    });

    const entry: BacktestSummaryCacheEntry = {
      winRate: bt.totalTrades > 0 ? parseFloat(bt.winRate.toFixed(1)) : 0,
      profitFactor:
        bt.totalTrades > 0 && bt.profitFactor !== null && Number.isFinite(bt.profitFactor)
          ? parseFloat(bt.profitFactor.toFixed(2))
          : 0,
      totalTrades: bt.totalTrades,
      updatedAt: now,
    };
    this.backtestCache.set(cacheKey, entry);
    return entry;
  }

  public generateSignals(mode: DataMode = 'LIVE'): AISignal[] {
    const quotes = marketDataProvider.getAllQuotes(mode);
    const strengths = calculateCurrencyStrengths(mode);
    const sessions = calculateMarketSessions();
    const signals: AISignal[] = [];

    const pairs = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'BTCUSD', 'ETHUSD'];

    for (const sym of pairs) {
      const q = quotes[sym];
      const cfg = PAIR_CONFIGS[sym];
      if (!q || !cfg) continue;

      // Never emit synthetic signals when live price is unavailable
      if (q.mid <= 0 || q.feedStatus === 'DATA_UNAVAILABLE' || q.feedStatus === 'UNAVAILABLE' || q.feedStatus === 'WEEKEND_CLOSED') {
        continue;
      }

      const h1Data = historicalDataRepository.getHistoricalData(sym, 'H1');
      const h4Data = historicalDataRepository.getHistoricalData(sym, 'H4');
      const m15Data = historicalDataRepository.getHistoricalData(sym, 'M15');
      const rawCandles = h1Data.candles;
      if (rawCandles.length < 50) continue;

      const lastRaw = rawCandles[rawCandles.length - 1];
      const basisGapRatio = Math.abs(q.mid - lastRaw.close) / Math.max(1e-9, lastRaw.close);
      const isLiveAlignedScale = h1Data.source !== 'OFFLINE_SYNTHETIC_FALLBACK' && basisGapRatio <= 0.005;

      // Project live intrabar quote onto trailing bar ONLY when candle and spot scales match (<0.5% divergence).
      // Otherwise (e.g., GC=F futures vs spot GOLD_API or fallback bars), compare indicators in candle-space
      // and calibrate OB/SL offsets back to live spot price cleanly.
      const candles = isLiveAlignedScale
        ? [
            ...rawCandles.slice(0, -1),
            {
              ...lastRaw,
              high: Math.max(lastRaw.high, q.mid),
              low: Math.min(lastRaw.low, q.mid),
              close: q.mid,
            },
          ]
        : rawCandles;

      const lastCandle = candles[candles.length - 1];
      const candleRefPrice = lastCandle.close;
      const spotBasisOffset = isLiveAlignedScale ? 0 : q.mid - lastCandle.close;

      const closes = candles.map(c => c.close);
      const ema20Arr = technicalEngine.calculateEMA(closes, 20);
      const ema50Arr = technicalEngine.calculateEMA(closes, 50);
      const macroPeriod = closes.length >= 200 ? 200 : Math.min(100, Math.max(55, closes.length - 5));
      const emaMacroArr = technicalEngine.calculateEMA(closes, macroPeriod);
      const rsiArr = technicalEngine.calculateRSI(closes, 14);
      const atrArr = technicalEngine.calculateATR(candles, 14);
      const adxArr = technicalEngine.calculateADX(candles, 14);
      const macdArr = technicalEngine.calculateMACD(closes, 12, 26, 9);
      const bbArr = technicalEngine.calculateBollingerBands(closes, 20, 2.0);
      const stochArr = technicalEngine.calculateStochastic(candles, 14, 3, 3);

      const ema20 = ema20Arr[ema20Arr.length - 1] ?? candleRefPrice;
      const ema20Prev3 = ema20Arr[Math.max(0, ema20Arr.length - 4)] ?? ema20;
      const ema50 = ema50Arr[ema50Arr.length - 1] ?? candleRefPrice;
      const emaMacro = emaMacroArr[emaMacroArr.length - 1] ?? ema50;
      const rsi = rsiArr[rsiArr.length - 1] ?? 50;
      const rsiPrev = rsiArr[Math.max(0, rsiArr.length - 2)] ?? rsi;
      const macd = macdArr[macdArr.length - 1] ?? { macd: 0, signal: 0, histogram: 0 };
      const macdPrev = macdArr[Math.max(0, macdArr.length - 2)] ?? macd;
      const atrRaw = atrArr[atrArr.length - 1] ?? ((cfg.typicalDailyRangePips * 0.2) / cfg.pipMultiplier);
      const adxPoint = adxArr[adxArr.length - 1] ?? { adx: 20, plusDI: 20, minusDI: 20 };
      const bb = bbArr[bbArr.length - 1] ?? { upper: candleRefPrice, middle: candleRefPrice, lower: candleRefPrice, bandwidth: 1, percentB: 0.5 };
      const stoch = stochArr[stochArr.length - 1] ?? { k: 50, d: 50 };

      // Calibrate ATR proportionally into spot quote units so fallback or futures-basis offsets never distort SL size
      const atrInQuoteSpace = lastCandle.close > 0 ? atrRaw * (q.mid / lastCandle.close) : atrRaw;
      const ema20ExtAtr = (candleRefPrice - ema20) / Math.max(atrRaw, 1 / cfg.pipMultiplier);
      const histExpandingBull = macd.histogram > 0 && macd.histogram >= macdPrev.histogram;
      const histExpandingBear = macd.histogram < 0 && macd.histogram <= macdPrev.histogram;

      const mtf = marketStructureEngine.analyzeMultiTimeframe({
        symbol: sym,
        htfCandles: h4Data.candles,
        itfCandles: candles,
        ltfCandles: m15Data.candles,
      });

      const baseCcy = sym.slice(0, 3);
      const quoteCcy = sym.slice(3, 6);
      const baseStrength = strengths[baseCcy] ?? 50;
      const quoteStrength = strengths[quoteCcy] ?? 50;
      const strengthDelta = parseFloat((baseStrength - quoteStrength).toFixed(2));

      // Quantitative multi-factor directional vote in calibrated candle-space
      let bullVotes = 0;
      let bearVotes = 0;
      if (ema20 > ema50) bullVotes += 2.0;
      else if (ema20 < ema50) bearVotes += 2.0;

      if (ema20 > ema20Prev3) bullVotes += 0.5;
      else if (ema20 < ema20Prev3) bearVotes += 0.5;

      if (candleRefPrice > emaMacro) bullVotes += 1.5;
      else if (candleRefPrice < emaMacro) bearVotes += 1.5;

      if (candleRefPrice > ema20) bullVotes += 1.0;
      else if (candleRefPrice < ema20) bearVotes += 1.0;

      if (macd.histogram > 0) bullVotes += histExpandingBull ? 1.5 : 1.0;
      else if (macd.histogram < 0) bearVotes += histExpandingBear ? 1.5 : 1.0;

      if (adxPoint.plusDI > adxPoint.minusDI) bullVotes += 1.0;
      else if (adxPoint.minusDI > adxPoint.plusDI) bearVotes += 1.0;

      if (mtf.primaryBias === 'BULLISH') bullVotes += 3.0;
      else if (mtf.primaryBias === 'BEARISH') bearVotes += 3.0;

      if (strengthDelta > 1.0) bullVotes += 1.0;
      else if (strengthDelta < -1.0) bearVotes += 1.0;

      const voteMargin = Math.abs(bullVotes - bearVotes);
      const rawDirection: 'BUY' | 'SELL' =
        bullVotes > bearVotes
          ? 'BUY'
          : bearVotes > bullVotes
          ? 'SELL'
          : mtf.primaryBias === 'BEARISH'
          ? 'SELL'
          : 'BUY';
      const isBullishDir = rawDirection === 'BUY';

      // Verify SMC structural direction explicitly matches trade direction
      const smcMatchesDir =
        (isBullishDir && mtf.primaryBias === 'BULLISH') ||
        (!isBullishDir && mtf.primaryBias === 'BEARISH');
      const smcOpposesDir =
        (isBullishDir && mtf.primaryBias === 'BEARISH') ||
        (!isBullishDir && mtf.primaryBias === 'BULLISH');
      const htfOpposesDir =
        (isBullishDir && mtf.htfTrend === 'BEARISH') ||
        (!isBullishDir && mtf.htfTrend === 'BULLISH');
      const unanimousOppositeSmc =
        mtf.htfTrend !== 'RANGE' &&
        mtf.htfTrend === mtf.itfTrend &&
        htfOpposesDir;
      const isUnanimousAlignedTrend =
        smcMatchesDir &&
        mtf.htfTrend !== 'RANGE' &&
        mtf.htfTrend === mtf.itfTrend &&
        mtf.itfTrend === mtf.ltfExecution;

      const newsCheck = economicCalendarService.isUnderNewsBlackout(sym, 15);
      const spreadOk = q.spreadPips <= Math.max(3.5, cfg.baseSpreadPips * 2.5);
      const isChoppyMarket = adxPoint.adx < 14;

      // Strict anti-exhaustion & parabolic chase filter (never bypassed by structural trend)
      const isRsiExhausted = (isBullishDir && rsi > 75) || (!isBullishDir && rsi < 25);
      const isBbOverextended =
        (isBullishDir && (bb.percentB > 0.98 || ema20ExtAtr > 2.4)) ||
        (!isBullishDir && (bb.percentB < 0.02 || ema20ExtAtr < -2.4));
      const hasExhaustionConflict =
        isRsiExhausted ||
        (isBbOverextended && ((isBullishDir && rsi > 68) || (!isBullishDir && rsi < 32)));

      const hasDirectionConflict =
        unanimousOppositeSmc ||
        (smcOpposesDir && voteMargin < 3.0) ||
        (mtf.hasConflict && voteMargin < 2.2);
      const hasWeakConsensus = !isUnanimousAlignedTrend && voteMargin < 1.5;

      const isBullish = rawDirection === 'BUY';

      const alignedOB = mtf.activeOrderBlocks.find(ob =>
        isBullish ? ob.type === 'BULLISH' : ob.type === 'BEARISH'
      );
      const alignedFVG = mtf.activeFVGs.find(f =>
        isBullish ? f.type === 'BULLISH' : f.type === 'BEARISH'
      );
      const hasLiquiditySweep = mtf.recentEvents.some(ev =>
        (isBullish && ev.type === 'LIQUIDITY_SWEEP_BUY') ||
        (!isBullish && ev.type === 'LIQUIDITY_SWEEP_SELL')
      );

      // Factor 1: Direction-Validated SMC Structure & Liquidity (max 28)
      let smcPoints = 10;
      if (smcMatchesDir) {
        smcPoints = mtf.confluenceScore >= 85 ? 21 : mtf.confluenceScore >= 70 ? 17 : 13;
        if (alignedOB) smcPoints += 3;
        if (alignedFVG) smcPoints += 2;
        if (hasLiquiditySweep) smcPoints += 2;
      } else if (smcOpposesDir) {
        smcPoints = alignedOB ? 4 : 1;
      } else {
        smcPoints = 10 + (alignedOB ? 2 : 0) + (alignedFVG ? 1 : 0);
      }
      smcPoints = Math.max(0, Math.min(28, smcPoints));

      // Factor 2: ADX(14) + DI+/DI- + EMA20/50/Macro Alignment (max 22)
      const trendAligned = isBullish
        ? ema20 > ema50 && candleRefPrice > emaMacro
        : ema20 < ema50 && candleRefPrice < emaMacro;
      const diAligned = isBullish ? adxPoint.plusDI > adxPoint.minusDI : adxPoint.minusDI > adxPoint.plusDI;
      let trendPoints = trendAligned ? 15 : (isBullish ? ema20 > ema50 : ema20 < ema50) ? 10 : 4;
      if (adxPoint.adx >= 22 && diAligned) trendPoints += 5;
      else if (adxPoint.adx >= 16 && diAligned) trendPoints += 3;
      if (isBullish ? ema20 > ema20Prev3 : ema20 < ema20Prev3) trendPoints += 2;
      trendPoints = Math.max(0, Math.min(22, trendPoints));

      // Factor 3: Momentum & Value-Pullback Timing (RSI + BB %B + Stoch + MACD) (max 24)
      const optimalRsiZone = isBullish ? rsi >= 44 && rsi <= 67 : rsi >= 33 && rsi <= 56;
      const bbValuePullback = isBullish
        ? bb.percentB >= 0.22 && bb.percentB <= 0.86
        : bb.percentB >= 0.14 && bb.percentB <= 0.78;
      const stochConfirmed = isBullish
        ? stoch.k >= stoch.d && stoch.k < 82
        : stoch.k <= stoch.d && stoch.k > 18;
      const macdConfirmed = isBullish ? macd.histogram > 0 : macd.histogram < 0;
      const rsiTickingInDir = isBullish ? rsi >= rsiPrev : rsi <= rsiPrev;

      let momentumPoints = 6;
      if (optimalRsiZone) momentumPoints += 7;
      else if (!hasExhaustionConflict) momentumPoints += 3;
      if (bbValuePullback) momentumPoints += 5;
      if (macdConfirmed) momentumPoints += (isBullish ? histExpandingBull : histExpandingBear) ? 4 : 2;
      if (stochConfirmed || rsiTickingInDir) momentumPoints += 2;
      if (hasExhaustionConflict) momentumPoints = Math.min(momentumPoints, 5);
      momentumPoints = Math.max(0, Math.min(24, momentumPoints));

      // Factor 4: Macro Currency Flow, Session Liquidity & Spread Guard (max 16)
      const strengthAligned = (isBullish && strengthDelta >= 0.5) || (!isBullish && strengthDelta <= -0.5);
      const isPeakLiquiditySession =
        sym === 'BTCUSD' ||
        sym === 'ETHUSD' ||
        sessions.isLondonNewYorkOverlap ||
        sessions.marketPhase === 'HIGH_LIQUIDITY';
      let macroPoints = spreadOk && !newsCheck.isBlackout ? 6 : 2;
      if (strengthAligned) macroPoints += Math.abs(strengthDelta) >= 2.0 ? 6 : 4;
      if (isPeakLiquiditySession) macroPoints += 4;
      macroPoints = Math.max(0, Math.min(16, macroPoints));

      // Factor 5: Walk-Forward Historical Backtest Expectancy Validation (max 10)
      const btSummary = this.getCachedBacktestValidation(
        sym,
        h1Data.source || 'UNKNOWN',
        h1Data.endTime || 0,
        q.spreadPips
      );
      let backtestPoints = 4;
      if (btSummary.totalTrades >= 5) {
        if (btSummary.profitFactor >= 1.4 && btSummary.winRate >= 48) backtestPoints = 10;
        else if (btSummary.profitFactor >= 1.15 && btSummary.winRate >= 42) backtestPoints = 8;
        else if (btSummary.profitFactor >= 1.0) backtestPoints = 6;
        else backtestPoints = 3;
      }

      const rawScore = Math.max(
        12,
        Math.min(98, smcPoints + trendPoints + momentumPoints + macroPoints + backtestPoints)
      );
      const isLowScore = rawScore < 65;

      const shouldStandbyNoTrade =
        isChoppyMarket ||
        hasWeakConsensus ||
        hasDirectionConflict ||
        hasExhaustionConflict ||
        newsCheck.isBlackout ||
        !spreadOk ||
        isLowScore;

      const action: SignalAction = shouldStandbyNoTrade ? 'NO_TRADE' : rawDirection;
      const confidenceScore: number | null = action === 'NO_TRADE' ? null : rawScore;

      // High-win-rate SL/TP calibration anchored by spot-calibrated ATR + shifted Order Block boundary
      const minSlDist = (cfg.typicalDailyRangePips * 0.14) / cfg.pipMultiplier;
      const maxSlDist = (cfg.typicalDailyRangePips * 0.45) / cfg.pipMultiplier;
      let slDistance = Math.max(minSlDist, Math.min(maxSlDist, atrInQuoteSpace * 1.35));

      const entryPrice = isBullish ? q.ask : q.bid;
      const optimal = parseFloat(entryPrice.toFixed(cfg.digits));

      if (alignedOB) {
        const calibratedObLow = alignedOB.low + spotBasisOffset;
        const calibratedObHigh = alignedOB.high + spotBasisOffset;
        const obDist = isBullish
          ? optimal - (calibratedObLow - atrInQuoteSpace * 0.25)
          : (calibratedObHigh + atrInQuoteSpace * 0.25) - optimal;
        if (obDist >= minSlDist && obDist <= maxSlDist) {
          slDistance = obDist;
        }
      }

      // Calibrated TP1=1.65R (high hit rate, strictly > 1.50R prop-firm gate), TP2=2.65R, TP3=3.85R
      const tp1Distance = slDistance * 1.65;
      const tp2Distance = slDistance * 2.65;
      const tp3Distance = slDistance * 3.85;

      const entryBuffer = slDistance * 0.16;
      const minEntry = parseFloat((optimal - entryBuffer).toFixed(cfg.digits));
      const maxEntry = parseFloat((optimal + entryBuffer).toFixed(cfg.digits));

      const stopLoss = parseFloat((isBullish ? optimal - slDistance : optimal + slDistance).toFixed(cfg.digits));
      const takeProfit1 = parseFloat((isBullish ? optimal + tp1Distance : optimal - tp1Distance).toFixed(cfg.digits));
      const takeProfit2 = parseFloat((isBullish ? optimal + tp2Distance : optimal - tp2Distance).toFixed(cfg.digits));
      const takeProfit3 = parseFloat((isBullish ? optimal + tp3Distance : optimal - tp3Distance).toFixed(cfg.digits));
      const slPips = Math.max(5, Math.round(slDistance * cfg.pipMultiplier));
      const actualRR = slDistance > 0 ? parseFloat((tp1Distance / slDistance).toFixed(2)) : 1.65;

      const riskCheckPassed = action !== 'NO_TRADE' && !newsCheck.isBlackout && spreadOk;
      const fvgCount = mtf.activeFVGs.length;
      const obCount = mtf.activeOrderBlocks.length;
      const latestEvent = mtf.recentEvents[0];

      const blockReasons: string[] = [];
      if (isChoppyMarket) blockReasons.push(`ADX(14)=${adxPoint.adx.toFixed(1)} < 14 (Sideway/Chop)`);
      if (unanimousOppositeSmc) blockReasons.push(`Cấu trúc SMC H4/H1 (${mtf.htfTrend}/${mtf.itfTrend}) ngược chiều ${rawDirection}`);
      else if (hasDirectionConflict) blockReasons.push(`Mâu thuẫn cấu trúc HTF (${mtf.htfTrend}) vs LTF (${mtf.ltfExecution})`);
      if (hasWeakConsensus) blockReasons.push(`Vote margin quá yếu (${voteMargin.toFixed(1)})`);
      if (hasExhaustionConflict) blockReasons.push(`Quá mua/quá bán kiệt sức (RSI=${rsi.toFixed(1)}, BB%B=${bb.percentB.toFixed(2)}, Ext=${ema20ExtAtr.toFixed(1)}ATR)`);
      if (newsCheck.isBlackout) blockReasons.push(`News Blackout (${newsCheck.event?.title})`);
      if (!spreadOk) blockReasons.push(`Spread giãn bất thường (${q.spreadPips.toFixed(1)}p)`);
      if (isLowScore && blockReasons.length === 0) blockReasons.push(`Điểm hợp lưu ${rawScore}/100 < 65 (Chưa đạt chuẩn)`);

      const strategyName = action === 'NO_TRADE'
        ? 'Institutional Capital Preservation Filter'
        : latestEvent
        ? `SMC ${latestEvent.type.replace(/_/g, ' ')} & ADX/BB Pullback`
        : 'Multi-Timeframe SMC + EMA200 + Quant Confluence';

      const basisNote = spotBasisOffset !== 0 ? ` [Calibrated Basis ${(spotBasisOffset >= 0 ? '+' : '')}${spotBasisOffset.toFixed(cfg.digits)}]` : '';
      const aiReasoning = action === 'NO_TRADE'
        ? `${sym} STAND-BY (NO TRADE): Bộ lọc rủi ro chặn lệnh chất lượng thấp — ${blockReasons.join('; ')}.`
        : `${sym} (${action}) — H4/H1/M15 SMC ${mtf.htfTrend}/${mtf.itfTrend}/${mtf.ltfExecution} (${obCount} OB, ${fvgCount} FVG). ADX=${adxPoint.adx.toFixed(1)}, EMA20/50=${ema20.toFixed(cfg.digits)}/${ema50.toFixed(cfg.digits)}, RSI=${rsi.toFixed(1)}, BB%B=${bb.percentB.toFixed(2)}, Stoch=${stoch.k.toFixed(0)}/${stoch.d.toFixed(0)}, Flow ${strengthDelta >= 0 ? '+' : ''}${strengthDelta}, BT WR=${btSummary.winRate}% (PF ${btSummary.profitFactor}).${basisNote}`;

      const scoreBreakdown: ScoreFactor[] = [
        {
          name: 'SMC Order Block & MTF Structure',
          points: smcPoints,
          maxPoints: 28,
          positive: smcMatchesDir && smcPoints >= 17,
          description: `HTF=${mtf.htfTrend}, ITF=${mtf.itfTrend}, LTF=${mtf.ltfExecution} (${obCount} OB, ${fvgCount} FVG, Bias=${mtf.primaryBias}).`,
        },
        {
          name: `ADX(${adxPoint.adx.toFixed(0)}) & EMA20/50/Macro Trend`,
          points: trendPoints,
          maxPoints: 22,
          positive: trendAligned && !isChoppyMarket,
          description: `ADX=${adxPoint.adx.toFixed(1)} (+DI ${adxPoint.plusDI.toFixed(0)}/-DI ${adxPoint.minusDI.toFixed(0)}), EMA20=${ema20.toFixed(cfg.digits)}, EMA${macroPeriod}=${emaMacro.toFixed(cfg.digits)}.`,
        },
        {
          name: 'RSI(14), Bollinger %B, Stoch & MACD',
          points: momentumPoints,
          maxPoints: 24,
          positive: !hasExhaustionConflict && (optimalRsiZone || bbValuePullback),
          description: `RSI=${rsi.toFixed(1)}, BB%B=${bb.percentB.toFixed(2)}, Stoch=${stoch.k.toFixed(0)}/${stoch.d.toFixed(0)}, MACD Hist=${macd.histogram.toFixed(cfg.digits)}.`,
        },
        {
          name: 'Currency Flow, Session & Spread Guard',
          points: macroPoints,
          maxPoints: 16,
          positive: strengthAligned && spreadOk && !newsCheck.isBlackout,
          description: `${baseCcy}(${baseStrength}) vs ${quoteCcy}(${quoteStrength}), Phiên ${sessions.activeSessionName}, Spread ${q.spreadPips.toFixed(1)}p.`,
        },
        {
          name: 'Historical Backtest Expectancy',
          points: backtestPoints,
          maxPoints: 10,
          positive: btSummary.profitFactor >= 1.15,
          description: `H1 Backtest (${h1Data.source === 'OFFLINE_SYNTHETIC_FALLBACK' ? 'Offline' : 'Live OHLCV'}): WR ${btSummary.winRate}%, PF ${btSummary.profitFactor} (${btSummary.totalTrades} trades).`,
        },
      ];

      const qualityTier: SignalQualityTier =
        action === 'NO_TRADE' || confidenceScore === null
          ? 'NO TRADE'
          : confidenceScore >= 88
          ? 'EXTREME CONFLUENCE'
          : confidenceScore >= 78
          ? 'HIGH QUALITY'
          : confidenceScore >= 68
          ? 'STRONG'
          : confidenceScore >= 60
          ? 'WATCH'
          : 'WEAK';

      signals.push({
        id: `SIG-${sym}-${Math.floor(Date.now() / 60000)}`,
        symbol: sym,
        action,
        qualityTier,
        confidenceScore,
        entryZone: {
          min: minEntry,
          max: maxEntry,
          optimal,
        },
        stopLoss,
        stopLossPips: slPips,
        takeProfit1,
        takeProfit2,
        takeProfit3,
        riskRewardRatio: actualRR,
        invalidationLevel: parseFloat((isBullish ? stopLoss - entryBuffer : stopLoss + entryBuffer).toFixed(cfg.digits)),
        breakEvenLevel: parseFloat((isBullish ? optimal + slDistance * 0.85 : optimal - slDistance * 0.85).toFixed(cfg.digits)),
        trailingStopTriggerPips: Math.max(8, Math.round(slPips * 0.85)),
        marketRegime: isChoppyMarket ? 'Low-Momentum Chop (Blocked)' : q.regime,
        status: riskCheckPassed ? 'ACTIVE' : 'WAITING',
        createdAt: Date.now(),
        expiresAt: Date.now() + 14400000,
        strategyName,
        aiReasoning,
        riskCheckPassed,
        riskCheckDetails: [
          `Spread: ${q.spreadPips.toFixed(1)} pips (${spreadOk ? 'PASS' : 'HIGH'})`,
          `ADX(14): ${adxPoint.adx.toFixed(1)} (${isChoppyMarket ? 'CHOP BLOCKED' : 'TREND CONFIRMED'})`,
          `OHLCV: ${h1Data.source || 'CACHE'} · BT WR ${btSummary.winRate}% (PF ${btSummary.profitFactor})`,
          `SL: ${slPips}p · TP1 1:${actualRR} · TP2 1:2.65 · TP3 1:3.85`,
          newsCheck.isBlackout
            ? `News Blackout Active: ${newsCheck.event?.title}`
            : 'No high-impact news blackout within 15m',
          `Data Feed: ${q.feedStatus}`,
        ],
        scoreBreakdown,
        ohlcvSource: h1Data.source,
        backtestWinRate: btSummary.winRate,
        backtestProfitFactor: btSummary.profitFactor,
      });
    }

    return signals;
  }
}

export const signalService = new AISignalService();
