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
      if (q.mid <= 0 || q.feedStatus === 'DATA_UNAVAILABLE' || q.feedStatus === 'WEEKEND_CLOSED') {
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
      const rsiArr = technicalEngine.calculateRSI(closes, 14);
      const atrArr = technicalEngine.calculateATR(candles, 14);
      const macdArr = technicalEngine.calculateMACD(closes, 12, 26, 9);

      const ema20 = ema20Arr[ema20Arr.length - 1] ?? q.mid;
      const ema50 = ema50Arr[ema50Arr.length - 1] ?? q.mid;
      const rsi = rsiArr[rsiArr.length - 1] ?? 50;
      const macd = macdArr[macdArr.length - 1] ?? { macd: 0, signal: 0, histogram: 0 };
      const atrRaw = atrArr[atrArr.length - 1] ?? ((cfg.typicalDailyRangePips * 0.2) / cfg.pipMultiplier);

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
      const strengthDelta = baseStrength - quoteStrength;

      // Quantitative multi-factor directional vote
      let bullVotes = 0;
      let bearVotes = 0;
      if (ema20 > ema50) bullVotes += 2;
      else if (ema20 < ema50) bearVotes += 2;

      if (q.mid > ema20) bullVotes += 1;
      else bearVotes += 1;

      if (macd.histogram > 0) bullVotes += 1;
      else if (macd.histogram < 0) bearVotes += 1;

      if (mtf.primaryBias === 'BULLISH') bullVotes += 2;
      else if (mtf.primaryBias === 'BEARISH') bearVotes += 2;

      if (strengthDelta > 1) bullVotes += 1;
      else if (strengthDelta < -1) bearVotes += 1;

      const action: SignalAction = bullVotes >= bearVotes ? 'BUY' : 'SELL';
      const isBullish = action === 'BUY';

      // Real quantitative factor scoring (max 100)
      const smcPoints = mtf.confluenceScore >= 80 ? 28 : mtf.confluenceScore >= 60 ? 23 : 17;
      const trendAligned = (isBullish && ema20 > ema50) || (!isBullish && ema20 < ema50);
      const trendPoints = trendAligned ? 24 : 15;
      const momentumAligned = isBullish ? (rsi >= 48 && rsi <= 72 && macd.histogram >= 0) : (rsi <= 52 && rsi >= 28 && macd.histogram <= 0);
      const momentumPoints = momentumAligned ? 23 : 16;
      const strengthAligned = (isBullish && strengthDelta >= 0) || (!isBullish && strengthDelta <= 0);
      const macroPoints = strengthAligned ? 19 : 13;

      const confidenceScore = Math.max(55, Math.min(98, smcPoints + trendPoints + momentumPoints + macroPoints));

      const minSlDist = (cfg.typicalDailyRangePips * 0.14) / cfg.pipMultiplier;
      const maxSlDist = (cfg.typicalDailyRangePips * 0.45) / cfg.pipMultiplier;
      const slDistance = Math.max(minSlDist, Math.min(maxSlDist, atrRaw * 1.45));
      const tp1Distance = slDistance * 1.8;
      const tp2Distance = slDistance * 2.6;
      const tp3Distance = slDistance * 3.8;

      const entryPrice = isBullish ? q.ask : q.bid;
      const optimal = parseFloat(entryPrice.toFixed(cfg.digits));
      const entryBuffer = slDistance * 0.18;
      const minEntry = parseFloat((optimal - entryBuffer).toFixed(cfg.digits));
      const maxEntry = parseFloat((optimal + entryBuffer).toFixed(cfg.digits));

      const stopLoss = parseFloat((isBullish ? optimal - slDistance : optimal + slDistance).toFixed(cfg.digits));
      const takeProfit1 = parseFloat((isBullish ? optimal + tp1Distance : optimal - tp1Distance).toFixed(cfg.digits));
      const takeProfit2 = parseFloat((isBullish ? optimal + tp2Distance : optimal - tp2Distance).toFixed(cfg.digits));
      const takeProfit3 = parseFloat((isBullish ? optimal + tp3Distance : optimal - tp3Distance).toFixed(cfg.digits));
      const slPips = Math.max(5, Math.round(slDistance * cfg.pipMultiplier));

      const newsCheck = economicCalendarService.isUnderNewsBlackout(sym, 15);
      const spreadOk = q.spreadPips <= Math.max(3.5, cfg.baseSpreadPips * 2.5);
      const riskCheckPassed = !newsCheck.isBlackout && spreadOk;

      const fvgCount = mtf.activeFVGs.length;
      const latestEvent = mtf.recentEvents[0];
      const strategyName = latestEvent
        ? `SMC ${latestEvent.type.replace(/_/g, ' ')} & ATR Quantitative`
        : 'Multi-Timeframe EMA/SMC Convergence';

      const aiReasoning = `${sym} (${action}) — H4/H1/M15 SMC ${mtf.htfTrend}/${mtf.itfTrend}/${mtf.ltfExecution} (${fvgCount} active FVGs). EMA20 ${ema20.toFixed(cfg.digits)} vs EMA50 ${ema50.toFixed(cfg.digits)}, RSI(14)=${rsi.toFixed(1)}, ATR(14)=${atrRaw.toFixed(cfg.digits)}, ${baseCcy}/${quoteCcy} strength delta ${strengthDelta >= 0 ? '+' : ''}${strengthDelta}.`;

      const scoreBreakdown: ScoreFactor[] = [
        {
          name: 'SMC Multi-Timeframe Structure',
          points: smcPoints,
          maxPoints: 30,
          positive: smcPoints >= 22,
          description: `HTF=${mtf.htfTrend}, ITF=${mtf.itfTrend}, LTF=${mtf.ltfExecution} (${fvgCount} FVG).`,
        },
        {
          name: 'EMA 20/50 Trend Regime',
          points: trendPoints,
          maxPoints: 25,
          positive: trendAligned,
          description: `EMA20 (${ema20.toFixed(cfg.digits)}) vs EMA50 (${ema50.toFixed(cfg.digits)}).`,
        },
        {
          name: 'RSI(14) & MACD Momentum',
          points: momentumPoints,
          maxPoints: 25,
          positive: momentumAligned,
          description: `RSI=${rsi.toFixed(1)}, MACD Hist=${macd.histogram.toFixed(cfg.digits)}.`,
        },
        {
          name: 'Currency Flow & Spread Guard',
          points: macroPoints,
          maxPoints: 20,
          positive: strengthAligned && spreadOk,
          description: `${baseCcy}(${baseStrength}) vs ${quoteCcy}(${quoteStrength}), Spread ${q.spreadPips.toFixed(1)}p.`,
        },
      ];

      const qualityTier: SignalQualityTier =
        confidenceScore >= 92
          ? 'EXTREME CONFLUENCE'
          : confidenceScore >= 85
          ? 'HIGH QUALITY'
          : confidenceScore >= 75
          ? 'STRONG'
          : 'WATCH';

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
        riskRewardRatio: 1.8,
        invalidationLevel: parseFloat((isBullish ? stopLoss - entryBuffer : stopLoss + entryBuffer).toFixed(cfg.digits)),
        breakEvenLevel: parseFloat((isBullish ? optimal + slDistance * 0.8 : optimal - slDistance * 0.8).toFixed(cfg.digits)),
        trailingStopTriggerPips: Math.round(slPips * 0.8),
        marketRegime: q.regime,
        status: riskCheckPassed ? 'ACTIVE' : 'WAITING',
        createdAt: Date.now(),
        expiresAt: Date.now() + 14400000,
        strategyName,
        aiReasoning,
        riskCheckPassed,
        riskCheckDetails: [
          `Spread: ${q.spreadPips.toFixed(1)} pips (${spreadOk ? 'PASS' : 'HIGH'})`,
          `ATR(14) SL Distance: ${slPips} pips · R:R 1:1.8+`,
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
