import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';
import { MarketQuote } from '../market/types';
import { PAIR_CONFIGS } from '../market/marketDataProvider';
import { historicalDataRepository } from '../market/historicalDataRepository';
import { technicalEngine } from '../market/technicalIndicators';
import { marketStructureEngine } from '../market/marketStructureEngine';

let genAIClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!genAIClient && process.env.GEMINI_API_KEY) {
    genAIClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return genAIClient;
}

export interface AiMarketAnalysis {
  symbol: string;
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confluenceScore: number; // 0 - 100
  marketStructure: string;
  orderBlockZone: { high: number; low: number; type: 'BULLISH_OB' | 'BEARISH_OB' };
  fvgZone?: { high: number; low: number };
  liquidityTargets: { buySide: number; sellSide: number };
  tradeThesis: string;
  recommendedAction: 'STRONG_BUY' | 'BUY' | 'WAIT_CONFIRMATION' | 'SELL' | 'STRONG_SELL';
  suggestedEntry: number;
  suggestedStopLoss: number;
  suggestedTakeProfit: number;
  riskRewardRatio: number;
  macroFactors: string[];
}

// Strict Zod schema for untrusted AI output
const GeminiAnalysisSchema = z.object({
  sentiment: z.enum(['BULLISH', 'BEARISH', 'NEUTRAL']),
  confluenceScore: z.number().min(0).max(100),
  marketStructure: z.string().min(1).max(300),
  tradeThesis: z.string().min(1).max(1000),
  recommendedAction: z.enum(['STRONG_BUY', 'BUY', 'WAIT_CONFIRMATION', 'SELL', 'STRONG_SELL']),
  suggestedStopLoss: z.number().finite().positive(),
  suggestedTakeProfit: z.number().finite().positive(),
  riskRewardRatio: z.number().finite().positive().max(20),
  macroFactors: z.array(z.string().max(200)).max(10),
});

export async function analyzeMarketWithAI(quote: MarketQuote): Promise<AiMarketAnalysis> {
  const client = getGeminiClient();
  const symbol = quote.symbol;
  const cfg = PAIR_CONFIGS[symbol];
  const digits = cfg ? cfg.digits : 5;
  const pipMultiplier = cfg ? cfg.pipMultiplier : 10000;

  // Deterministic institutional Smart Money & ATR analysis computed from live OHLCV history
  const candlesM15 = historicalDataRepository.getHistoricalData(symbol, 'M15').candles;
  const candlesH1 = historicalDataRepository.getHistoricalData(symbol, 'H1').candles;
  const candlesH4 = historicalDataRepository.getHistoricalData(symbol, 'H4').candles;
  const mtf =
    candlesH4.length >= 20 && candlesH1.length >= 20 && candlesM15.length >= 20
      ? marketStructureEngine.analyzeMultiTimeframe({
          symbol,
          htfCandles: candlesH4,
          itfCandles: candlesH1,
          ltfCandles: candlesM15,
        })
      : null;
  const atrSeries = candlesM15.length >= 20 ? technicalEngine.calculateATR(candlesM15, 14) : [];
  const atrDist = atrSeries.length > 0 ? atrSeries[atrSeries.length - 1] : (cfg?.typicalDailyRangePips || 40) * 0.25 / pipMultiplier;
  const slDist = Math.max(atrDist * 1.4, (12 / pipMultiplier));
  const tpDist = slDist * 2.2;

  const isBullish = mtf ? mtf.itfTrend === 'BULLISH' : quote.change24hPercent >= 0;
  const hasConflict = mtf ? mtf.hasConflict : false;
  const activeOb = mtf?.activeOrderBlocks?.[0];
  const activeFvg = mtf?.activeFVGs?.[0];

  const fallbackAnalysis: AiMarketAnalysis = {
    symbol,
    sentiment: hasConflict ? 'NEUTRAL' : isBullish ? 'BULLISH' : 'BEARISH',
    confluenceScore: mtf ? Math.min(95, Math.max(40, Math.round(mtf.confluenceScore))) : 68,
    marketStructure: mtf
      ? `HTF ${mtf.htfTrend} / ITF ${mtf.itfTrend} · ${activeOb ? `${activeOb.type} Zone Active` : 'BOS/CHoCH Structure Scan'}`
      : 'Quantitative Price Action Structure Scan',
    orderBlockZone: activeOb
      ? {
          high: parseFloat(activeOb.high.toFixed(digits)),
          low: parseFloat(activeOb.low.toFixed(digits)),
          type: activeOb.type === 'BULLISH' ? 'BULLISH_OB' : 'BEARISH_OB',
        }
      : {
          high: parseFloat((quote.mid + slDist * 0.35).toFixed(digits)),
          low: parseFloat((quote.mid - slDist * 0.35).toFixed(digits)),
          type: isBullish ? 'BULLISH_OB' : 'BEARISH_OB',
        },
    fvgZone: activeFvg
      ? {
          high: parseFloat(activeFvg.topPrice.toFixed(digits)),
          low: parseFloat(activeFvg.bottomPrice.toFixed(digits)),
        }
      : {
          high: parseFloat((quote.mid + atrDist * 0.4).toFixed(digits)),
          low: parseFloat((quote.mid - atrDist * 0.4).toFixed(digits)),
        },
    liquidityTargets: {
      buySide: parseFloat(Math.max(quote.high24h, quote.mid + tpDist * 0.8).toFixed(digits)),
      sellSide: parseFloat(Math.min(quote.low24h, quote.mid - tpDist * 0.8).toFixed(digits)),
    },
    tradeThesis: hasConflict
      ? `Cấu trúc đa khung thời gian trên ${symbol} đang phân kỳ (${mtf?.htfTrend} vs ${mtf?.itfTrend}), ưu tiên chờ xác nhận phá vỡ rõ ràng để bảo toàn vốn.`
      : `Cấu trúc ${symbol} đồng thuận hướng ${isBullish ? 'Tăng (Bullish)' : 'Giảm (Bearish)'} với biên độ ATR ${Math.round(atrDist * pipMultiplier)} pips, vùng Order Block làm điểm tựa thanh khoản.`,
    recommendedAction: hasConflict ? 'WAIT_CONFIRMATION' : isBullish ? 'BUY' : 'SELL',
    suggestedEntry: parseFloat(quote.mid.toFixed(digits)),
    suggestedStopLoss: parseFloat((isBullish ? quote.mid - slDist : quote.mid + slDist).toFixed(digits)),
    suggestedTakeProfit: parseFloat((isBullish ? quote.mid + tpDist : quote.mid - tpDist).toFixed(digits)),
    riskRewardRatio: 2.2,
    macroFactors: [
      `Spread thực tế: ${quote.spreadPips.toFixed(1)} pips · Chế độ thị trường: ${quote.regime}`,
      `Biên độ 24h: ${quote.low24h.toFixed(digits)} – ${quote.high24h.toFixed(digits)} (${quote.change24hPercent >= 0 ? '+' : ''}${quote.change24hPercent.toFixed(2)}%)`,
      `ATR(14) M15: ${(atrDist * pipMultiplier).toFixed(1)} pips · Confluence SMC: ${mtf ? mtf.confluenceScore : 68}/100`,
    ],
  };

  if (!client) {
    return fallbackAnalysis;
  }

  try {
    const prompt = `You are a Chief Quantitative Analyst & Smart Money Concepts (SMC) Institutional Trader.
Analyze the following asset in real-time:
Symbol: ${quote.symbol}
Mid Price: ${quote.mid}
Bid: ${quote.bid}, Ask: ${quote.ask}
Spread (pips): ${quote.spreadPips}
24h Change: ${quote.change24hPercent}%
Regime: ${quote.regime}
Technical Structure Snapshot: ${fallbackAnalysis.marketStructure}
ATR Stop Distance Reference: ${slDist.toFixed(digits)}`;

    // Execute with 8000ms timeout
    const generatePromise = client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentiment: { type: Type.STRING, enum: ['BULLISH', 'BEARISH', 'NEUTRAL'] },
            confluenceScore: { type: Type.NUMBER },
            marketStructure: { type: Type.STRING },
            tradeThesis: { type: Type.STRING, description: 'Concise institutional thesis in Vietnamese' },
            recommendedAction: { type: Type.STRING, enum: ['STRONG_BUY', 'BUY', 'WAIT_CONFIRMATION', 'SELL', 'STRONG_SELL'] },
            suggestedStopLoss: { type: Type.NUMBER },
            suggestedTakeProfit: { type: Type.NUMBER },
            riskRewardRatio: { type: Type.NUMBER },
            macroFactors: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'sentiment',
            'confluenceScore',
            'marketStructure',
            'tradeThesis',
            'recommendedAction',
            'suggestedStopLoss',
            'suggestedTakeProfit',
            'riskRewardRatio',
            'macroFactors',
          ],
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('AI_REQUEST_TIMEOUT')), 8000)
    );

    const response = await Promise.race([generatePromise, timeoutPromise]);
    const text = response.text;

    if (text) {
      const rawParsed = JSON.parse(text);
      const validationResult = GeminiAnalysisSchema.safeParse(rawParsed);

      if (!validationResult.success) {
        console.warn('[GeminiAdvisor] AI schema validation failed:', validationResult.error.format());
        return fallbackAnalysis;
      }

      const parsed = validationResult.data;
      const entry = quote.mid;
      let suggestedStopLoss = parsed.suggestedStopLoss;
      let suggestedTakeProfit = parsed.suggestedTakeProfit;
      const recommendedAction = parsed.recommendedAction;

      // Deterministic Financial Risk Validation:
      // BUY: SL MUST be strictly below Entry AND TP MUST be strictly above Entry
      // SELL: SL MUST be strictly above Entry AND TP MUST be strictly below Entry
      if (recommendedAction === 'BUY' || recommendedAction === 'STRONG_BUY') {
        if (suggestedStopLoss >= entry || suggestedTakeProfit <= entry) {
          suggestedStopLoss = Number((entry - slDist).toFixed(digits));
          suggestedTakeProfit = Number((entry + tpDist).toFixed(digits));
        }
      } else if (recommendedAction === 'SELL' || recommendedAction === 'STRONG_SELL') {
        if (suggestedStopLoss <= entry || suggestedTakeProfit >= entry) {
          suggestedStopLoss = Number((entry + slDist).toFixed(digits));
          suggestedTakeProfit = Number((entry - tpDist).toFixed(digits));
        }
      }

      const stopDistance = Math.abs(entry - suggestedStopLoss);
      const tpDistance = Math.abs(suggestedTakeProfit - entry);

      // Prevent impossible RR or zero-distance stops
      if (stopDistance <= 0 || !Number.isFinite(stopDistance)) {
        return fallbackAnalysis;
      }

      const calculatedRR = parseFloat((tpDistance / stopDistance).toFixed(2));
      if (!Number.isFinite(calculatedRR) || calculatedRR <= 0 || calculatedRR > 20) {
        return fallbackAnalysis;
      }

      return {
        ...fallbackAnalysis,
        symbol,
        sentiment: parsed.sentiment,
        confluenceScore: Math.round(parsed.confluenceScore),
        marketStructure: parsed.marketStructure,
        tradeThesis: parsed.tradeThesis,
        recommendedAction,
        suggestedEntry: parseFloat(entry.toFixed(digits)),
        suggestedStopLoss: Number(suggestedStopLoss.toFixed(digits)),
        suggestedTakeProfit: Number(suggestedTakeProfit.toFixed(digits)),
        riskRewardRatio: calculatedRR,
        macroFactors: parsed.macroFactors.length > 0 ? parsed.macroFactors : fallbackAnalysis.macroFactors,
      };
    }
  } catch (err) {
    console.warn('[GeminiAdvisor] AI generation error, falling back to deterministic SMC engine:', err);
  }

  return fallbackAnalysis;
}

