import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { historicalDataRepository } from '../market/historicalDataRepository';
import { technicalEngine } from '../market/technicalIndicators';
import { marketStructureEngine } from '../market/marketStructureEngine';
import { calculateCurrencyStrengths } from '../market/marketAnalytics';
import { economicCalendarService } from '../market/economicCalendarService';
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
}

export class AISignalService {
  public generateSignals(mode: DataMode = 'LIVE'): AISignal[] {
    const quotes = marketDataProvider.getAllQuotes(mode);
    const strengths = calculateCurrencyStrengths(mode);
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
      const candles = h1Data.candles;
      if (candles.length < 50) continue;

      const closes = candles.map(c => c.close);
      const ema20Arr = technicalEngine.calculateEMA(closes, 20);
      const ema50Arr = technicalEngine.calculateEMA(closes, 50);
      const macroPeriod = closes.length >= 200 ? 200 : Math.min(100, Math.max(55, closes.length - 5));
      const emaMacroArr = technicalEngine.calculateEMA(closes, macroPeriod);
      const rsiArr = technicalEngine.calculateRSI(closes, 14);
      const atrArr = technicalEngine.calculateATR(candles, 14);
      const adxArr = technicalEngine.calculateADX(candles, 14);
      const macdArr = technicalEngine.calculateMACD(closes, 12, 26, 9);

      const ema20 = ema20Arr[ema20Arr.length - 1] ?? q.mid;
      const ema50 = ema50Arr[ema50Arr.length - 1] ?? q.mid;
      const emaMacro = emaMacroArr[emaMacroArr.length - 1] ?? ema50;
      const rsi = rsiArr[rsiArr.length - 1] ?? 50;
      const macd = macdArr[macdArr.length - 1] ?? { macd: 0, signal: 0, histogram: 0 };
      const atrRaw = atrArr[atrArr.length - 1] ?? ((cfg.typicalDailyRangePips * 0.2) / cfg.pipMultiplier);
      const adxPoint = adxArr[adxArr.length - 1] ?? { adx: 20, plusDI: 20, minusDI: 20 };

      const mtf = marketStructureEngine.analyzeMultiTimeframe({
        symbol: sym,
        htfCandles: h4Data.candles,
        itfCandles: h1Data.candles,
        ltfCandles: m15Data.candles,
      });

      const baseCcy = sym.slice(0, 3);
      const quoteCcy = sym.slice(3, 6);
      const baseStrength = strengths[baseCcy] ?? 50;
      const quoteStrength = strengths[quoteCcy] ?? 50;
      const strengthDelta = parseFloat((baseStrength - quoteStrength).toFixed(2));

      // Quantitative multi-factor directional vote (balanced + macro + SMC + ADX DI)
      let bullVotes = 0;
      let bearVotes = 0;
      if (ema20 > ema50) bullVotes += 2;
      else if (ema20 < ema50) bearVotes += 2;

      if (q.mid > emaMacro) bullVotes += 1.5;
      else if (q.mid < emaMacro) bearVotes += 1.5;

      if (q.mid > ema20) bullVotes += 1;
      else bearVotes += 1;

      if (macd.histogram > 0) bullVotes += 1;
      else if (macd.histogram < 0) bearVotes += 1;

      if (adxPoint.plusDI > adxPoint.minusDI) bullVotes += 1;
      else if (adxPoint.minusDI > adxPoint.plusDI) bearVotes += 1;

      if (mtf.primaryBias === 'BULLISH') bullVotes += 2.5;
      else if (mtf.primaryBias === 'BEARISH') bearVotes += 2.5;

      if (strengthDelta > 1.0) bullVotes += 1;
      else if (strengthDelta < -1.0) bearVotes += 1;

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

      const newsCheck = economicCalendarService.isUnderNewsBlackout(sym, 15);
      const spreadOk = q.spreadPips <= Math.max(3.5, cfg.baseSpreadPips * 2.5);
      const isUnanimousStructuralTrend =
        mtf.htfTrend !== 'RANGE' &&
        mtf.htfTrend === mtf.itfTrend &&
        mtf.itfTrend === mtf.ltfExecution;
      const isChoppyMarket = adxPoint.adx < 14;
      const hasExhaustionConflict =
        !isUnanimousStructuralTrend &&
        ((isBullishDir && rsi > 82) || (!isBullishDir && rsi < 18));
      const hasDirectionConflict = mtf.hasConflict && voteMargin < 2.5;
      const hasWeakConsensus = !isUnanimousStructuralTrend && voteMargin < 1.5;

      const shouldStandbyNoTrade =
        isChoppyMarket ||
        hasWeakConsensus ||
        hasDirectionConflict ||
        hasExhaustionConflict ||
        newsCheck.isBlackout ||
        !spreadOk;

      const action: SignalAction = shouldStandbyNoTrade ? 'NO_TRADE' : rawDirection;
      const isBullish = rawDirection === 'BUY';

      // Real quantitative factor scoring (honest uninflated scale: 0 - 100)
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

      let smcPoints = mtf.confluenceScore >= 85 ? 24 : mtf.confluenceScore >= 70 ? 19 : 10;
      if (alignedOB) smcPoints += 3;
      if (alignedFVG) smcPoints += 2;
      if (hasLiquiditySweep) smcPoints += 1;
      smcPoints = Math.min(30, smcPoints);

      const trendAligned = (isBullish && ema20 > ema50 && q.mid > emaMacro) || (!isBullish && ema20 < ema50 && q.mid < emaMacro);
      const trendPoints = trendAligned && adxPoint.adx >= 22 ? 25 : (isBullish ? ema20 > ema50 : ema20 < ema50) ? 18 : 8;

      const momentumAligned = isBullish
        ? (rsi >= 45 && rsi <= 68 && macd.histogram > 0)
        : (rsi <= 55 && rsi >= 32 && macd.histogram < 0);
      const momentumPoints = momentumAligned ? 24 : (hasExhaustionConflict ? 6 : 14);

      const strengthAligned = (isBullish && strengthDelta >= 0.5) || (!isBullish && strengthDelta <= -0.5);
      const macroPoints = strengthAligned && spreadOk && !newsCheck.isBlackout ? 21 : spreadOk ? 12 : 4;

      const rawScore = Math.max(15, Math.min(98, smcPoints + trendPoints + momentumPoints + macroPoints));
      const confidenceScore: number | null = action === 'NO_TRADE' ? null : rawScore;

      // Anchor SL using ATR(14) + nearby structural Order Block invalidation when available
      const minSlDist = (cfg.typicalDailyRangePips * 0.14) / cfg.pipMultiplier;
      const maxSlDist = (cfg.typicalDailyRangePips * 0.45) / cfg.pipMultiplier;
      let slDistance = Math.max(minSlDist, Math.min(maxSlDist, atrRaw * 1.45));

      const entryPrice = isBullish ? q.ask : q.bid;
      const optimal = parseFloat(entryPrice.toFixed(cfg.digits));

      if (alignedOB) {
        const obDist = isBullish
          ? optimal - (alignedOB.low - atrRaw * 0.25)
          : (alignedOB.high + atrRaw * 0.25) - optimal;
        if (obDist >= minSlDist && obDist <= maxSlDist) {
          slDistance = obDist;
        }
      }

      const tp1Distance = slDistance * 2.0;
      const tp2Distance = slDistance * 3.0;
      const tp3Distance = slDistance * 4.2;

      const entryBuffer = slDistance * 0.16;
      const minEntry = parseFloat((optimal - entryBuffer).toFixed(cfg.digits));
      const maxEntry = parseFloat((optimal + entryBuffer).toFixed(cfg.digits));

      const stopLoss = parseFloat((isBullish ? optimal - slDistance : optimal + slDistance).toFixed(cfg.digits));
      const takeProfit1 = parseFloat((isBullish ? optimal + tp1Distance : optimal - tp1Distance).toFixed(cfg.digits));
      const takeProfit2 = parseFloat((isBullish ? optimal + tp2Distance : optimal - tp2Distance).toFixed(cfg.digits));
      const takeProfit3 = parseFloat((isBullish ? optimal + tp3Distance : optimal - tp3Distance).toFixed(cfg.digits));
      const slPips = Math.max(5, Math.round(slDistance * cfg.pipMultiplier));
      const actualRR = slDistance > 0 ? parseFloat((tp1Distance / slDistance).toFixed(2)) : 2.0;

      const riskCheckPassed = action !== 'NO_TRADE' && !newsCheck.isBlackout && spreadOk;
      const fvgCount = mtf.activeFVGs.length;
      const obCount = mtf.activeOrderBlocks.length;
      const latestEvent = mtf.recentEvents[0];

      const blockReasons: string[] = [];
      if (isChoppyMarket) blockReasons.push(`ADX(14)=${adxPoint.adx} < 14 (Sideway/Chop)`);
      if (hasWeakConsensus) blockReasons.push(`Vote margin quá yếu (${voteMargin.toFixed(1)})`);
      if (hasDirectionConflict) blockReasons.push(`Mâu thuẫn cấu trúc HTF (${mtf.htfTrend}) vs LTF (${mtf.ltfExecution})`);
      if (hasExhaustionConflict) blockReasons.push(`RSI(14)=${rsi.toFixed(1)} quá mua/quá bán ngược chiều an toàn`);
      if (newsCheck.isBlackout) blockReasons.push(`News Blackout (${newsCheck.event?.title})`);
      if (!spreadOk) blockReasons.push(`Spread giãn bất thường (${q.spreadPips.toFixed(1)}p)`);

      const strategyName = action === 'NO_TRADE'
        ? 'Institutional Capital Preservation Filter'
        : latestEvent
        ? `SMC ${latestEvent.type.replace(/_/g, ' ')} & ADX Trend`
        : 'Multi-Timeframe EMA200/SMC Convergence';

      const aiReasoning = action === 'NO_TRADE'
        ? `${sym} STAND-BY (NO TRADE): Hệ thống lọc nhiễu chặn giao dịch rủi ro cao — ${blockReasons.join('; ')}.`
        : `${sym} (${action}) — H4/H1/M15 SMC ${mtf.htfTrend}/${mtf.itfTrend}/${mtf.ltfExecution} (${obCount} OB, ${fvgCount} FVG). ADX=${adxPoint.adx.toFixed(1)}, EMA20/50=${ema20.toFixed(cfg.digits)}/${ema50.toFixed(cfg.digits)}, EMA${macroPeriod}=${emaMacro.toFixed(cfg.digits)}, RSI=${rsi.toFixed(1)}, Flow ${strengthDelta >= 0 ? '+' : ''}${strengthDelta}.`;

      const scoreBreakdown: ScoreFactor[] = [
        {
          name: 'SMC Order Block & MTF Structure',
          points: smcPoints,
          maxPoints: 30,
          positive: smcPoints >= 19 && !mtf.hasConflict,
          description: `HTF=${mtf.htfTrend}, ITF=${mtf.itfTrend}, LTF=${mtf.ltfExecution} (${obCount} OB, ${fvgCount} FVG).`,
        },
        {
          name: `ADX(${adxPoint.adx.toFixed(0)}) & EMA20/50/Macro Trend`,
          points: trendPoints,
          maxPoints: 25,
          positive: trendAligned && !isChoppyMarket,
          description: `ADX=${adxPoint.adx.toFixed(1)}, EMA20=${ema20.toFixed(cfg.digits)}, EMA${macroPeriod}=${emaMacro.toFixed(cfg.digits)}.`,
        },
        {
          name: 'RSI(14) & MACD Momentum',
          points: momentumPoints,
          maxPoints: 25,
          positive: momentumAligned,
          description: `RSI=${rsi.toFixed(1)}, MACD Hist=${macd.histogram.toFixed(cfg.digits)}.`,
        },
        {
          name: 'Currency Flow, News & Spread Guard',
          points: macroPoints,
          maxPoints: 20,
          positive: strengthAligned && spreadOk && !newsCheck.isBlackout,
          description: `${baseCcy}(${baseStrength}) vs ${quoteCcy}(${quoteStrength}), Spread ${q.spreadPips.toFixed(1)}p.`,
        },
      ];

      const qualityTier: SignalQualityTier =
        action === 'NO_TRADE' || confidenceScore === null
          ? 'NO TRADE'
          : confidenceScore >= 90
          ? 'EXTREME CONFLUENCE'
          : confidenceScore >= 82
          ? 'HIGH QUALITY'
          : confidenceScore >= 72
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
        breakEvenLevel: parseFloat((isBullish ? optimal + slDistance * 1.0 : optimal - slDistance * 1.0).toFixed(cfg.digits)),
        trailingStopTriggerPips: Math.round(slPips * 1.0),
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
          `ATR(14)/OB SL: ${slPips} pips · R:R 1:${actualRR}`,
          newsCheck.isBlackout
            ? `News Blackout Active: ${newsCheck.event?.title}`
            : 'No high-impact news blackout within 15m',
          `Data Feed: ${q.feedStatus}`,
        ],
        scoreBreakdown,
      });
    }

    return signals;
  }
}

export const signalService = new AISignalService();
