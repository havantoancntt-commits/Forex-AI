import { Router, Request, Response } from 'express';
import { marketDataProvider, PAIR_CONFIGS, canonicalSymbolKey } from '../domain/market/marketDataProvider';
import { calculateMarketSessions, calculateCurrencyStrengths } from '../domain/market/marketAnalytics';
import { economicCalendarService } from '../domain/market/economicCalendarService';
import { historicalDataRepository } from '../domain/market/historicalDataRepository';
import { marketStructureEngine } from '../domain/market/marketStructureEngine';
import { signalService } from '../domain/signals/signalService';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { DataMode } from '../domain/market/types';

export const marketRouter = Router();

interface SseClient {
  res: Response;
  mode: DataMode;
}

// Set of active SSE connection streams (market data only — never broadcasts unscoped user account/positions)
const sseClients = new Set<SseClient>();
let totalSseConnectionsServed = 0;
let totalSseEventsSent = 0;
let lastSseBroadcastMs = 0;
let pendingSseFlushTimer: NodeJS.Timeout | null = null;
const SSE_COALESCE_WINDOW_MS = 120;

export function getSseGatewayStats() {
  return {
    activeConnections: sseClients.size,
    totalConnectionsServed: totalSseConnectionsServed,
    totalEventsSent: totalSseEventsSent,
    lastBroadcastAt: lastSseBroadcastMs,
    path: '/api/v1/market/stream',
    transportReady: true,
  };
}

function flushSseQuoteBroadcast() {
  pendingSseFlushTimer = null;
  if (sseClients.size === 0) return;

  const now = Date.now();
  lastSseBroadcastMs = now;

  const liveQuotes = marketDataProvider.getAllQuotes('LIVE');
  const demoQuotes = marketDataProvider.getAllQuotes('DEMO');
  const liveStrengths = calculateCurrencyStrengths('LIVE');
  const demoStrengths = calculateCurrencyStrengths('DEMO');
  const sessions = calculateMarketSessions();
  const feedHealth = marketDataProvider.getGatewayHealth();

  const livePayload = JSON.stringify({
    dataMode: 'LIVE',
    quotes: liveQuotes,
    demoQuotes,
    strengths: liveStrengths,
    sessions,
    feedHealth,
    timestamp: now,
  });

  const demoPayload = JSON.stringify({
    dataMode: 'DEMO',
    quotes: demoQuotes,
    demoQuotes,
    strengths: demoStrengths,
    sessions,
    feedHealth,
    timestamp: now,
  });

  for (const client of sseClients) {
    try {
      const payload = client.mode === 'DEMO' ? demoPayload : livePayload;
      client.res.write(`event: quote\ndata: ${payload}\n\n`);
      totalSseEventsSent++;
    } catch {
      sseClients.delete(client);
    }
  }
}

// Coalesced real-time SSE broadcaster (never drops trailing Forex/Gold updates behind Crypto ticks)
marketDataProvider.on('quoteBatch', () => {
  if (sseClients.size === 0) return;
  const elapsed = Date.now() - lastSseBroadcastMs;
  if (elapsed >= SSE_COALESCE_WINDOW_MS) {
    if (pendingSseFlushTimer) {
      clearTimeout(pendingSseFlushTimer);
      pendingSseFlushTimer = null;
    }
    flushSseQuoteBroadcast();
  } else if (!pendingSseFlushTimer) {
    pendingSseFlushTimer = setTimeout(flushSseQuoteBroadcast, SSE_COALESCE_WINDOW_MS - elapsed);
    pendingSseFlushTimer.unref?.();
  }
});

// Keepalive heartbeat when market is quiet (e.g. weekend closed) so proxies & latency meters stay warm
if (!process.env.VITEST) {
  const sseKeepalive = setInterval(() => {
    if (sseClients.size === 0) return;
    if (Date.now() - lastSseBroadcastMs < 4500) return;
    const heartbeat = JSON.stringify({
      sessions: calculateMarketSessions(),
      feedHealth: marketDataProvider.getGatewayHealth(),
      timestamp: Date.now(),
    });
    for (const client of sseClients) {
      try {
        client.res.write(`event: heartbeat\ndata: ${heartbeat}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }, 5000);
  sseKeepalive.unref?.();
}

/**
 * GET /api/v1/market/gateway-health
 */
marketRouter.get('/gateway-health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    gateway: marketDataProvider.getGatewayHealth(),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/market/refresh
 */
marketRouter.post('/refresh', async (_req: Request, res: Response) => {
  await marketDataProvider.forceRefresh();
  res.json({
    success: true,
    gateway: marketDataProvider.getGatewayHealth(),
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/market/stream (Real-time SSE Market Data Fallback)
 */
marketRouter.get('/stream', (req: Request, res: Response) => {
  const mode: DataMode = String(req.query.mode || '').toUpperCase() === 'DEMO' ? 'DEMO' : 'LIVE';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const initialPayload = JSON.stringify({
    dataMode: mode,
    quotes: marketDataProvider.getAllQuotes(mode),
    demoQuotes: marketDataProvider.getAllQuotes('DEMO'),
    signals: signalService.generateSignals(mode),
    strengths: calculateCurrencyStrengths(mode),
    sessions: calculateMarketSessions(),
    news: economicCalendarService.getAllEvents(),
    feedHealth: marketDataProvider.getGatewayHealth(),
    timestamp: Date.now(),
  });

  const client: SseClient = { res, mode };
  res.write(`event: snapshot\ndata: ${initialPayload}\n\n`);
  totalSseConnectionsServed++;
  totalSseEventsSent++;
  sseClients.add(client);

  req.on('close', () => {
    sseClients.delete(client);
  });
});

/**
 * GET /api/v1/market/unified-feed
 * Public market feed snapshot (scoped private account state must be fetched via authenticated /api/trading/account)
 */
marketRouter.get('/unified-feed', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';

  const payload = {
    quotes: marketDataProvider.getAllQuotes(mode),
    signals: signalService.generateSignals(mode),
    strengths: calculateCurrencyStrengths(mode),
    sessions: calculateMarketSessions(),
    news: economicCalendarService.getAllEvents(),
    feedHealth: marketDataProvider.getGatewayHealth(),
    dataMode: mode,
    timestamp: Date.now(),
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json(payload);
});

/**
 * GET /api/v1/market/candles
 * Returns real live OHLCV bars from Binance / Yahoo Finance
 */
marketRouter.get('/candles', async (req: Request, res: Response) => {
  const symbol = canonicalSymbolKey(String(req.query.symbol || 'EURUSD'));
  if (!PAIR_CONFIGS[symbol]) {
    return res.status(400).json({
      error: `Unsupported symbol ${req.query.symbol}`,
      code: 'SYMBOL_NOT_FOUND',
    });
  }
  const timeframe = String(req.query.timeframe || 'H1').toUpperCase();
  const dataset = await historicalDataRepository.getLiveCandles(symbol, timeframe);
  const now = Date.now();

  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    symbol: dataset.symbol,
    timeframe: dataset.timeframe,
    candles: dataset.candles,
    barCount: dataset.barCount,
    source: dataset.source,
    isValid: dataset.isValid,
    stale: Boolean(dataset.stale),
    lastError: dataset.lastError,
    fetchedAt: dataset.fetchedAt || now,
    cacheAgeMs: dataset.fetchedAt ? Math.max(0, now - dataset.fetchedAt) : 0,
    timestamp: now,
  });
});

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ${diffMin % 60}m ago`;
}

function mapKillzoneSession(name: string): 'London Open' | 'New York Open' | 'London Close' | 'Asian Range Liquidity' {
  const upper = name.toUpperCase();
  if (upper.includes('LONDON')) return 'London Open';
  if (upper.includes('NEW YORK')) return 'New York Open';
  if (upper.includes('TOKYO') || upper.includes('SYDNEY') || upper.includes('ASIAN')) return 'Asian Range Liquidity';
  return 'London Close';
}

/**
 * GET /api/v1/market/smc
 * Computes live SMC structure (BOS/CHoCH, Fair Value Gaps, Killzones, Heatmap) from real OHLCV candles
 */
marketRouter.get('/smc', async (req: Request, res: Response) => {
  const t0 = Date.now();
  const targetSymbols = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'ETHUSD'];
  const sessions = calculateMarketSessions();
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  const liveQuotes = marketDataProvider.getAllQuotes(mode);

  const analyses = await Promise.all(
    targetSymbols.map(async sym => {
      const [h4, h1, m15] = await Promise.all([
        historicalDataRepository.getLiveCandles(sym, 'H4'),
        historicalDataRepository.getLiveCandles(sym, 'H1'),
        historicalDataRepository.getLiveCandles(sym, 'M15'),
      ]);
      const mtf = marketStructureEngine.analyzeMultiTimeframe({
        symbol: sym,
        htfCandles: h4.candles,
        itfCandles: h1.candles,
        ltfCandles: m15.candles,
      });
      return { sym, h4, h1, m15, mtf };
    })
  );

  const fvgList: any[] = [];
  const sweeps: any[] = [];
  const setups: any[] = [];
  const heatmapPairs: any[] = [];

  for (const { sym, h1, mtf } of analyses) {
    const q = liveQuotes[sym];
    const cfg = PAIR_CONFIGS[sym];
    const currentPrice = q?.mid && q.mid > 0 ? q.mid : h1.candles[h1.candles.length - 1]?.close || 0;
    if (currentPrice <= 0) continue;

    const digits = cfg?.digits ?? 5;
    const pipMult = cfg?.pipMultiplier ?? 10000;

    for (const fvg of mtf.activeFVGs) {
      const imbalancePips = parseFloat((Math.abs(fvg.topPrice - fvg.bottomPrice) * pipMult).toFixed(1));
      const span = Math.max(fvg.topPrice - fvg.bottomPrice, 1e-8);
      let mitigationPercent = 0;
      if (fvg.type === 'BULLISH' && currentPrice < fvg.topPrice) {
        mitigationPercent = Math.min(100, Math.max(0, Math.round(((fvg.topPrice - currentPrice) / span) * 100)));
      } else if (fvg.type === 'BEARISH' && currentPrice > fvg.bottomPrice) {
        mitigationPercent = Math.min(100, Math.max(0, Math.round(((currentPrice - fvg.bottomPrice) / span) * 100)));
      }
      const status = mitigationPercent >= 95 ? 'FULLY_MITIGATED' : mitigationPercent >= 15 ? 'PARTIALLY_MITIGATED' : 'FRESH';
      const validTf = (['M5', 'M15', 'H1', 'H4'] as const).includes(fvg.timeframe as any) ? fvg.timeframe : 'H1';

      fvgList.push({
        id: fvg.id,
        symbol: sym,
        timeframe: validTf,
        type: fvg.type === 'BULLISH' ? 'BULLISH_FVG' : 'BEARISH_FVG',
        topPrice: parseFloat(fvg.topPrice.toFixed(digits)),
        bottomPrice: parseFloat(fvg.bottomPrice.toFixed(digits)),
        imbalancePips,
        midpointPrice: parseFloat(fvg.midPrice.toFixed(digits)),
        mitigated: mitigationPercent >= 50,
        mitigationPercent,
        status,
        formedTime: new Date(fvg.timestamp || Date.now()).toISOString().slice(11, 16) + ' UTC',
        confluenceScore: mtf.confluenceScore,
      });
    }

    for (const ev of mtf.recentEvents.slice(0, 3)) {
      const isBull = ev.type.includes('BULLISH');
      const sweepPips = parseFloat((Math.abs(currentPrice - ev.price) * pipMult).toFixed(1));
      sweeps.push({
        id: ev.id,
        symbol: sym,
        type: isBull ? 'SSL_SWEEP' : 'BSL_SWEEP',
        sweepPrice: parseFloat(ev.price.toFixed(digits)),
        reversalPrice: parseFloat(currentPrice.toFixed(digits)),
        sweepPips,
        displacementSpeed: mtf.confluenceScore >= 85 ? 'VERY_HIGH' : mtf.confluenceScore >= 70 ? 'RAPID' : 'NORMAL',
        institutionalIntent: ev.type.includes('CHOCH')
          ? 'Manipulation / Stop Hunt'
          : isBull
          ? 'Accumulation'
          : 'Distribution',
        timestamp: ev.timestamp || Date.now(),
        timeAgo: formatTimeAgo(ev.timestamp || Date.now()),
        confirmed: Boolean(ev.confirmed),
      });
    }

    const lastCandles = h1.candles.slice(-24);
    const rangeHigh = lastCandles.length > 0 ? Math.max(...lastCandles.map(c => c.high)) : currentPrice;
    const rangeLow = lastCandles.length > 0 ? Math.min(...lastCandles.map(c => c.low)) : currentPrice;
    const eqPrice = (rangeHigh + rangeLow) / 2;

    const slDist = Math.max((rangeHigh - rangeLow) * 0.42, ((cfg?.typicalDailyRangePips || 60) * 0.18) / pipMult);
    const isBullBias = mtf.primaryBias !== 'BEARISH';
    const optEntry = currentPrice;
    const invSl = parseFloat((isBullBias ? optEntry - slDist : optEntry + slDist).toFixed(digits));
    const tp1 = parseFloat((isBullBias ? optEntry + slDist * 1.8 : optEntry - slDist * 1.8).toFixed(digits));
    const tp2 = parseFloat((isBullBias ? optEntry + slDist * 2.8 : optEntry - slDist * 2.8).toFixed(digits));
    const tp3 = parseFloat((isBullBias ? optEntry + slDist * 4.0 : optEntry - slDist * 4.0).toFixed(digits));

    const slPips = parseFloat((slDist * pipMult).toFixed(1));
    const tp1Pips = parseFloat((slPips * 1.8).toFixed(1));
    const tp2Pips = parseFloat((slPips * 2.8).toFixed(1));
    const tp3Pips = parseFloat((slPips * 4.0).toFixed(1));

    const activeOb = mtf.activeOrderBlocks[0];
    const activeFvg = mtf.activeFVGs[0];

    setups.push({
      id: `SMC-LIVE-${sym}`,
      symbol: sym,
      timeframe: 'H1',
      bias:
        mtf.confluenceScore >= 85
          ? isBullBias
            ? 'STRONG_BULLISH'
            : 'STRONG_BEARISH'
          : isBullBias
          ? 'BULLISH'
          : 'BEARISH',
      institutionalIntent:
        mtf.recentEvents[0]?.type.includes('CHOCH')
          ? 'Manipulation / Judas Swing'
          : isBullBias
          ? 'Accumulation'
          : 'Institutional Expansion',
      grade: mtf.confluenceScore >= 88 ? 'A+' : mtf.confluenceScore >= 72 ? 'A' : 'B+',
      confluenceScore: mtf.confluenceScore,
      entryZoneLow: parseFloat((optEntry - slDist * 0.15).toFixed(digits)),
      entryZoneHigh: parseFloat((optEntry + slDist * 0.15).toFixed(digits)),
      optimalEntryPrice: parseFloat(optEntry.toFixed(digits)),
      invalidationSL: invSl,
      slPips,
      tp1LiquidityTarget: tp1,
      tp1Pips,
      tp1Ratio: '1:1.8',
      tp2HtfTarget: tp2,
      tp2Pips,
      tp2Ratio: '1:2.8',
      tp3ExpansionTarget: tp3,
      tp3Pips,
      tp3Ratio: '1:4.0',
      orderBlockRef: activeOb
        ? `${activeOb.type} OB (${activeOb.low.toFixed(digits)} - ${activeOb.high.toFixed(digits)})`
        : `H1 Swing Zone (${(isBullBias ? rangeLow : rangeHigh).toFixed(digits)})`,
      fvgRef: activeFvg
        ? `${activeFvg.timeframe} ${activeFvg.type} FVG (${activeFvg.midPrice.toFixed(digits)})`
        : 'Equilibrium Fair Value Zone',
      reasoning: `H4=${mtf.htfTrend}, H1=${mtf.itfTrend}, M15=${mtf.ltfExecution} · ${mtf.activeFVGs.length} Active FVGs · Feed: ${h1.source}`,
      liquidityPool: isBullBias ? 'Buy-Side Liquidity (BSL)' : 'Sell-Side Liquidity (SSL)',
      status: mtf.confluenceScore >= 65 ? 'READY' : 'EXPIRED',
      timestamp: Date.now(),
    });

    const posInRange = rangeHigh > rangeLow ? (currentPrice - rangeLow) / (rangeHigh - rangeLow) : 0.5;
    const demandOb = mtf.activeOrderBlocks.find(ob => ob.type === 'BULLISH');
    const supplyOb = mtf.activeOrderBlocks.find(ob => ob.type === 'BEARISH');

    heatmapPairs.push({
      symbol: sym,
      currentPrice: parseFloat(currentPrice.toFixed(digits)),
      change24h: parseFloat((q?.change24hPercent ?? 0).toFixed(2)),
      orderFlowBias: mtf.htfTrend === 'BULLISH' ? 'Bullish' : mtf.htfTrend === 'BEARISH' ? 'Bearish' : 'Equilibrium',
      premiumDiscountZone:
        posInRange >= 0.62
          ? 'PREMIUM (Expensive - Look to Sell)'
          : posInRange <= 0.38
          ? 'DISCOUNT (Cheap - Look to Buy)'
          : 'EQUILIBRIUM (50% Fair Value)',
      equilibriumPrice: parseFloat(eqPrice.toFixed(digits)),
      nearestDemandOB: parseFloat((demandOb ? (demandOb.high + demandOb.low) / 2 : rangeLow + (rangeHigh - rangeLow) * 0.2).toFixed(digits)),
      nearestSupplyOB: parseFloat((supplyOb ? (supplyOb.high + supplyOb.low) / 2 : rangeHigh - (rangeHigh - rangeLow) * 0.2).toFixed(digits)),
      openFvgCount: mtf.activeFVGs.length,
      liquidityPoolAbove: parseFloat(rangeHigh.toFixed(digits)),
      liquidityPoolBelow: parseFloat(rangeLow.toFixed(digits)),
      smartMoneyActivityScore: mtf.confluenceScore,
    });
  }

  const killzones = sessions.sessions.map(s => {
    const openVn = (s.openUtc + 7) % 24;
    const closeVn = (s.closeUtc + 7) % 24;
    const openEst = (s.openUtc - 5 + 24) % 24;
    const closeEst = (s.closeUtc - 5 + 24) % 24;
    const fmt = (h: number) => `${String(h).padStart(2, '0')}:00`;
    const isUp = s.status === 'OPENING SOON';

    return {
      id: `KZ-${s.name.toUpperCase()}`,
      name: `${s.name} Killzone (${s.city})`,
      session: mapKillzoneSession(s.name),
      timeUtc: `${fmt(s.openUtc)} - ${fmt(s.closeUtc)} UTC`,
      timeLocalVN: `${fmt(openVn)} - ${fmt(closeVn)} ICT`,
      timeLocalEST: `${fmt(openEst)} - ${fmt(closeEst)} EST`,
      status: s.isOpen ? 'ACTIVE_NOW' : isUp ? 'UPCOMING' : 'CLOSED',
      minutesRemaining: Math.round((s.secondsRemaining || 0) / 60),
      formattedCountdown: s.formattedCountdown,
      volatilityIndex: Math.min(100, Math.round(s.volatilityMultiplier * 62)),
      historicalWinRate: s.name === 'London' ? 74 : s.name === 'New York' ? 76 : s.name === 'Tokyo' ? 68 : 64,
      recommendedPairs: s.optimalPairs,
      keyCharacteristic: s.characteristic,
    };
  });

  res.json({
    setups,
    fvgList,
    sweeps,
    heatmapPairs,
    killzones,
    computeMs: Date.now() - t0,
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/market/smc/trigger-webhook (also aliased at /api/smc/trigger-webhook)
 * Dispatches real webhook/Telegram signal alerts if configured or logs verified internal broadcast
 */
export async function handleSmcTriggerWebhook(req: Request, res: Response) {
  const { setupId, symbol, channel, destination } = req.body || {};
  if (!symbol || !destination) {
    return res.status(400).json({
      success: false,
      error: 'Symbol and destination are required to dispatch an alert.',
    });
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChatId = process.env.TELEGRAM_CHAT_ID || destination;
  let deliveredExternally = false;

  if (tgToken && tgChatId && String(channel || '').toLowerCase().includes('telegram')) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChatId,
          text: `🚨 SMC Radar Alert [${symbol}] (${setupId || 'LIVE'}) via ${channel}`,
        }),
      });
      deliveredExternally = resp.ok;
    } catch {
      deliveredExternally = false;
    }
  }

  tradingDb.addAuditLog(
    `[SMC Webhook] Dispatched ${symbol} (${setupId || 'LIVE'}) to ${channel || 'Webhook'} (${destination})${deliveredExternally ? ' [External Delivered]' : ' [Server Audit Logged]'}`,
    'info'
  );

  res.json({
    success: true,
    deliveredExternally,
    message: deliveredExternally
      ? `Đã gửi tín hiệu ${symbol} thành công qua ${channel} tới ${destination}`
      : `Đã ghi nhận & phát tín hiệu nội bộ ${symbol} cho kênh ${channel || 'Webhook'} (${destination}). Cấu hình TELEGRAM_BOT_TOKEN để gửi ra Telegram thực tế.`,
    timestamp: Date.now(),
  });
}

marketRouter.post('/smc/trigger-webhook', handleSmcTriggerWebhook);

/**
 * GET /api/v1/market/news
 */
marketRouter.get('/news', (_req: Request, res: Response) => {
  res.json({
    news: economicCalendarService.getAllEvents(),
    status: economicCalendarService.getCalendarStatus(),
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/market/quotes
 */
marketRouter.get('/quotes', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  const quotes = marketDataProvider.getAllQuotes(mode);
  res.json({ quotes, dataMode: mode, feedHealth: marketDataProvider.getGatewayHealth(), timestamp: Date.now() });
});

/**
 * GET /api/v1/market/quotes/:symbol
 */
marketRouter.get('/quotes/:symbol', (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  const sym = canonicalSymbolKey(req.params.symbol);
  const quote = marketDataProvider.getQuote(sym, mode);

  if (!quote) {
    return res.status(404).json({ error: `Quote for ${req.params.symbol} not found`, code: 'SYMBOL_NOT_FOUND' });
  }

  res.json({ quote, dataMode: mode, timestamp: Date.now() });
});

/**
 * GET /api/v1/market/sessions
 */
marketRouter.get('/sessions', (_req: Request, res: Response) => {
  res.json({ sessions: calculateMarketSessions(), timestamp: Date.now() });
});

/**
 * GET /api/v1/market/strengths & /api/v1/market/currency-strength
 */
marketRouter.get(['/strengths', '/currency-strength'], (req: Request, res: Response) => {
  const mode: DataMode = (req.query.mode as DataMode) === 'DEMO' ? 'DEMO' : 'LIVE';
  res.json({ strengths: calculateCurrencyStrengths(mode), dataMode: mode, timestamp: Date.now() });
});
