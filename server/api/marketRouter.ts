import { Router, Request, Response } from 'express';
import { marketDataProvider } from '../domain/market/marketDataProvider';
import { calculateMarketSessions, calculateCurrencyStrengths, ECONOMIC_NEWS_CALENDAR } from '../domain/market/marketAnalytics';
import { signalService } from '../domain/signals/signalService';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { DataMode } from '../domain/market/types';

export const marketRouter = Router();

// Set of active SSE connection streams
const sseClients = new Set<Response>();

// Broadcast updates to active SSE clients
marketDataProvider.on('quote', () => {
  if (sseClients.size === 0) return;
  const payload = JSON.stringify({
    quotes: marketDataProvider.getAllQuotes('LIVE'),
    demoQuotes: marketDataProvider.getAllQuotes('DEMO'),
    strengths: calculateCurrencyStrengths('LIVE'),
    sessions: calculateMarketSessions(),
    timestamp: Date.now(),
  });

  for (const client of sseClients) {
    try {
      client.write(`event: quote\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
});

/**
 * GET /api/v1/market/stream (Zero-latency SSE Feed)
 */
marketRouter.get('/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const initialPayload = JSON.stringify({
    quotes: marketDataProvider.getAllQuotes('LIVE'),
    demoQuotes: marketDataProvider.getAllQuotes('DEMO'),
    signals: signalService.generateSignals('LIVE'),
    strengths: calculateCurrencyStrengths('LIVE'),
    sessions: calculateMarketSessions(),
    account: tradingDb.getAccount(),
    positions: tradingDb.getOpenPositions(),
    news: ECONOMIC_NEWS_CALENDAR,
    timestamp: Date.now(),
  });

  res.write(`event: snapshot\ndata: ${initialPayload}\n\n`);
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

/**
 * GET /api/v1/market/unified-feed
 */
marketRouter.get('/unified-feed', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';

  const payload = {
    quotes: marketDataProvider.getAllQuotes(mode),
    signals: signalService.generateSignals(mode),
    strengths: calculateCurrencyStrengths(mode),
    sessions: calculateMarketSessions(),
    account: tradingDb.getAccount(),
    positions: tradingDb.getOpenPositions(),
    journalLogs: tradingDb.getJournalLogs(),
    news: ECONOMIC_NEWS_CALENDAR,
    dataMode: mode,
    timestamp: Date.now(),
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json(payload);
});

/**
 * GET /api/v1/market/quotes
 */
marketRouter.get('/quotes', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  const quotes = marketDataProvider.getAllQuotes(mode);
  res.json({ quotes, dataMode: mode, timestamp: Date.now() });
});

/**
 * GET /api/v1/market/quotes/:symbol
 */
marketRouter.get('/quotes/:symbol', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  const quote = marketDataProvider.getQuote(req.params.symbol.toUpperCase(), mode);

  if (!quote) {
    return res.status(404).json({ error: `Quote for ${req.params.symbol} not found`, code: 'SYMBOL_NOT_FOUND' });
  }

  res.json({ quote, dataMode: mode, timestamp: Date.now() });
});

/**
 * GET /api/v1/market/sessions
 */
marketRouter.get('/sessions', (req: Request, res: Response) => {
  res.json({ sessions: calculateMarketSessions(), timestamp: Date.now() });
});

/**
 * GET /api/v1/market/strengths
 */
marketRouter.get('/strengths', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  res.json({ strengths: calculateCurrencyStrengths(mode), dataMode: mode, timestamp: Date.now() });
});
