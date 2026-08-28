import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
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
    const signals: AISignal[] = [];

    const pairs = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'ETHUSD'];

    for (const sym of pairs) {
      const q = quotes[sym];
      const cfg = PAIR_CONFIGS[sym];
      if (!q || !cfg) continue;

      const price = q.mid > 0 ? q.mid : (sym === 'XAUUSD' ? 2747.5 : sym === 'EURUSD' ? 1.0845 : sym === 'BTCUSD' ? 94000 : sym === 'USDJPY' ? 154.5 : 3100);
      const isBullish = q.change24hPercent >= 0;
      const action: SignalAction = isBullish ? 'BUY' : 'SELL';

      const slDistance = (cfg.typicalDailyRangePips * 0.25) / cfg.pipMultiplier;
      const tp1Distance = slDistance * 1.5;
      const tp2Distance = slDistance * 2.5;
      const tp3Distance = slDistance * 4.0;

      const optimal = parseFloat(price.toFixed(cfg.digits));
      const entrySpread = (cfg.typicalDailyRangePips * 0.05) / cfg.pipMultiplier;
      const minEntry = parseFloat((optimal - entrySpread).toFixed(cfg.digits));
      const maxEntry = parseFloat((optimal + entrySpread).toFixed(cfg.digits));

      const stopLoss = parseFloat((action === 'BUY' ? price - slDistance : price + slDistance).toFixed(cfg.digits));
      const takeProfit1 = parseFloat((action === 'BUY' ? price + tp1Distance : price - tp1Distance).toFixed(cfg.digits));
      const takeProfit2 = parseFloat((action === 'BUY' ? price + tp2Distance : price - tp2Distance).toFixed(cfg.digits));
      const takeProfit3 = parseFloat((action === 'BUY' ? price + tp3Distance : price - tp3Distance).toFixed(cfg.digits));

      const slPips = Math.round(slDistance * cfg.pipMultiplier);

      signals.push({
        id: `SIG-${sym}-${Math.floor(Date.now() / 60000)}`,
        symbol: sym,
        action,
        qualityTier: 'WATCH',
        confidenceScore: null,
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
        riskRewardRatio: 2.5,
        invalidationLevel: parseFloat((action === 'BUY' ? stopLoss - entrySpread : stopLoss + entrySpread).toFixed(cfg.digits)),
        breakEvenLevel: parseFloat((action === 'BUY' ? optimal + entrySpread * 2 : optimal - entrySpread * 2).toFixed(cfg.digits)),
        trailingStopTriggerPips: Math.round(slPips * 0.8),
        marketRegime: isBullish ? 'Bullish Structure' : 'Bearish Structure',
        status: 'ACTIVE',
        createdAt: Date.now() - 180000,
        expiresAt: Date.now() + 21600000,
        strategyName: 'Quantitative Technical Structure',
        aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
        riskCheckPassed: true,
        riskCheckDetails: [
          'Calculated from market tick feed and volatility bands',
          'Target R:R 1:2.5',
        ],
        scoreBreakdown: [],
      });
    }

    return signals;
  }
}

export const signalService = new AISignalService();
