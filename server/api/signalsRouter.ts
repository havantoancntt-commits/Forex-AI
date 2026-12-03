import { Router, Request, Response } from 'express';
import { signalService } from '../domain/signals/signalService';
import { analyzeMarketWithAI } from '../domain/ai/geminiAdvisor';
import { marketDataProvider } from '../domain/market/marketDataProvider';
import { historicalDataRepository } from '../domain/market/historicalDataRepository';
import { authenticateUser, requireVipTier, AuthenticatedRequest } from '../middleware/auth';
import { DataMode } from '../domain/market/types';

export const signalsRouter = Router();

/**
 * GET /api/v1/signals
 */
signalsRouter.get('/', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const mode: DataMode = req.isDemo ? 'DEMO' : 'LIVE';
  if (historicalDataRepository.needsWarmup()) {
    await Promise.race([
      historicalDataRepository.warmUpCoreDatasets(),
      new Promise<void>(resolve => setTimeout(resolve, 2500)),
    ]).catch(() => {});
  }
  const signals = signalService.generateSignals(mode);
  res.json({ signals, timestamp: Date.now() });
});

/**
 * POST /api/v1/signals/ai-analyze
 * Requires active VIP entitlement checked server-side
 */
signalsRouter.post('/ai-analyze', authenticateUser, requireVipTier('VIP_TIER_1'), async (req: AuthenticatedRequest, res: Response) => {
  const { symbol = 'EURUSD' } = req.body;
  const quote = marketDataProvider.getQuote(symbol.toUpperCase(), 'LIVE') || marketDataProvider.getQuote(symbol.toUpperCase(), 'DEMO');

  if (!quote) {
    return res.status(404).json({ error: `Quote feed for ${symbol} unavailable` });
  }

  const analysis = await analyzeMarketWithAI(quote);
  res.json({ success: true, analysis, timestamp: Date.now() });
});
