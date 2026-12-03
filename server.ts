import express, { Request, Response, NextFunction } from 'express';
import compression from 'compression';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { paymentRouter } from './server/payments/routes';
import { copyTradingRouter } from './server/copytrading/routes';
import { securityHeadersMiddleware } from './server/security/headers';
import { generalRateLimiter, backtestRateLimiter } from './server/security/rateLimiter';
import { BacktestRequestSchema, validateBody } from './server/security/validation';
import { v1Router } from './server/api/v1Router';
import { marketRouter, handleSmcTriggerWebhook } from './server/api/marketRouter';
import { tradingRouter } from './server/api/tradingRouter';
import { brokerRouter } from './server/api/brokerRouter';
import { signalsRouter } from './server/api/signalsRouter';
import { authRouter } from './server/api/authRouter';
import { agentsRouter } from './server/api/agentsRouter';
import { backtestEngine } from './server/domain/backtest/backtestEngine';
import { pgStorage } from './server/infrastructure/database/pgAdapter';
import { attachMarketWebSocketServer } from './server/realtime/wsServer';
import { marketDataProvider } from './server/domain/market/marketDataProvider';
import { historicalDataRepository } from './server/domain/market/historicalDataRepository';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');

  // 1. Performance Compression (Gzip / Brotli)
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers.accept?.includes('text/event-stream')) {
          return false; // Never compress SSE stream
        }
        if (req.headers['x-no-compression']) return false;
        return compression.filter(req, res);
      },
    })
  );

  // 2. Body Parser with 10MB limit
  app.use(express.json({ limit: '10mb' }));

  // 3. Request-ID & Security Headers Middleware
  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next: NextFunction) => {
    const rawReqId = req.headers['x-request-id'];
    const reqId = (typeof rawReqId === 'string' && /^[a-zA-Z0-9_\-]{8,64}$/.test(rawReqId))
      ? rawReqId
      : crypto.randomUUID();
    (req as any).id = reqId;
    res.setHeader('X-Request-Id', reqId);
    next();
  });

  app.use(securityHeadersMiddleware);
  app.use('/api/', generalRateLimiter.middleware(600, 60000));

  // 4. Enterprise Health & Readiness Probes (Strict Dependency Check)
  app.get('/health', (req: Request, res: Response) => {
    const dbStatus = pgStorage.getStatus();
    res.json({
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: Date.now(),
      environment: process.env.NODE_ENV || 'development',
      database: {
        isConfigured: dbStatus.isConfigured,
        isConnected: dbStatus.isConnected,
        status: dbStatus.status,
        schemaVersion: dbStatus.schemaVersion,
      },
    });
  });

  app.get('/liveness', (req: Request, res: Response) => {
    res.status(200).json({ status: 'ALIVE', timestamp: Date.now() });
  });

  app.get('/readiness', async (req: Request, res: Response) => {
    // True dependency check: if PostgreSQL is configured, verify it can execute query
    if (pgStorage.isConfigured()) {
      if (!pgStorage.isPostgresActive()) {
        const canConnect = await pgStorage.connect();
        if (!canConnect) {
          return res.status(503).json({
            status: 'NOT_READY',
            reason: 'PostgreSQL database connection unavailable',
            timestamp: Date.now(),
          });
        }
      }
    }
    return res.status(200).json({
      status: 'READY',
      database: pgStorage.isConfigured() ? 'CONNECTED' : 'LOCAL_STORAGE_MODE',
      timestamp: Date.now(),
    });
  });

  app.use((req, res, next) => {
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Keep-Alive', 'timeout=60');
    next();
  });

  // 5. Versioned API Router (v1)
  app.use('/api/v1', v1Router);

  // 6. Direct compatibility routes (for seamless frontend interoperability)
  app.use('/api/auth', authRouter);
  app.use('/api/market', marketRouter);
  app.use('/api/trading', tradingRouter);
  app.use('/api/broker', brokerRouter);
  app.use('/api/signals', signalsRouter);
  app.use('/api/agents', agentsRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/webhooks', paymentRouter);
  app.use('/api/copytrading', copyTradingRouter);
  app.post('/api/smc/trigger-webhook', handleSmcTriggerWebhook);

  // Backtest direct compatibility
  app.post(
    '/api/backtest/run',
    backtestRateLimiter.middleware(15, 60000),
    validateBody(BacktestRequestSchema),
    (req: Request, res: Response) => {
      const {
        symbol = 'EURUSD',
        timeframe = 'H1',
        strategyId = 'smc_liquidity',
        strategyName,
        initialBalance = 100000,
        riskPerTrade = 1.0,
        spreadPips = 1.2,
        commissionPerLot = 7.0,
        slippagePips = 0.3,
        enableMonteCarlo = true,
        enableWalkForward = true,
      } = req.body || {};

      const parsedInitBal = Number(initialBalance);
      const parsedRisk = Number(riskPerTrade);
      const parsedSpread = Number(spreadPips);
      const parsedComm = Number(commissionPerLot);
      const parsedSlip = Number(slippagePips);

      const result = backtestEngine.runBacktest({
        strategyId: strategyName || strategyId,
        symbol,
        timeframe: timeframe as any,
        initialBalance: Number.isFinite(parsedInitBal) && parsedInitBal > 0 ? parsedInitBal : 100000,
        riskPerTrade: Number.isFinite(parsedRisk) && parsedRisk > 0 ? parsedRisk : 1.0,
        spreadPips: Number.isFinite(parsedSpread) && parsedSpread >= 0 ? parsedSpread : 1.2,
        commissionPerLot: Number.isFinite(parsedComm) && parsedComm >= 0 ? parsedComm : 7.0,
        slippagePips: Number.isFinite(parsedSlip) && parsedSlip >= 0 ? parsedSlip : 0.3,
        enableMonteCarlo: Boolean(enableMonteCarlo),
        enableWalkForward: Boolean(enableWalkForward),
      });

      // Calculate consecutive wins & losses dynamically
      let consecutiveWins = 0;
      let maxConsecWins = 0;
      let consecutiveLosses = 0;
      let maxConsecLosses = 0;
      for (const t of result.trades) {
        if (t.pnl > 0) {
          consecutiveWins++;
          consecutiveLosses = 0;
          if (consecutiveWins > maxConsecWins) maxConsecWins = consecutiveWins;
        } else {
          consecutiveLosses++;
          consecutiveWins = 0;
          if (consecutiveLosses > maxConsecLosses) maxConsecLosses = consecutiveLosses;
        }
      }

      const avgWinUSD = result.winningTrades > 0
        ? Math.round(result.trades.filter(t => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0) / result.winningTrades)
        : 0;
      const avgLossUSD = result.losingTrades > 0
        ? Math.round(Math.abs(result.trades.filter(t => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0)) / result.losingTrades)
        : 0;
      const actualRR = avgLossUSD > 0 ? parseFloat((avgWinUSD / avgLossUSD).toFixed(2)) : (avgWinUSD > 0 ? null : 0);

      const walkForwardEfficiency = result.walkForwardAnalysis
        ? Math.round(result.walkForwardAnalysis.averageEfficiencyRatio * 100)
        : (result.totalTrades > 0 ? 0 : null);

      res.json({
        config: { symbol, timeframe, strategyName: strategyName || strategyId, startingCapital: initialBalance, riskPerTrade, spreadPips, slippagePips },
        totalTrades: result.totalTrades,
        winningTrades: result.winningTrades,
        losingTrades: result.losingTrades,
        winRate: result.winRate,
        profitFactor: result.profitFactor,
        expectancyR: result.expectedPayoff,
        netProfit: Math.round(result.netProfit),
        roiPercent: result.netProfitPercent,
        maxDrawdownPercent: result.maxDrawdownPercent,
        maxDrawdownAmount: Math.round(result.maxDrawdownUSD),
        sharpeRatio: result.sharpeRatio,
        sortinoRatio: result.sortinoRatio,
        averageWin: avgWinUSD,
        averageLoss: avgLossUSD,
        riskRewardAchieved: actualRR,
        consecutiveWinsMax: maxConsecWins,
        consecutiveLossesMax: maxConsecLosses,
        equityCurve: result.equityCurve.map(e => ({
          date: new Date(e.time).toISOString().split('T')[0],
          balance: Math.round(e.balance),
          drawdown: e.drawdownPercent,
        })),
        monteCarlo: result.monteCarlo,
        walkForwardAnalysis: result.walkForwardAnalysis,
        walkForwardEfficiency,
        timestamp: Date.now(),
      });
    }
  );

  // 7. Global error handling middleware (No stack trace leaks)
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    const requestId = (req as any).id || crypto.randomUUID();
    console.error(`[Error Handler] [Request ${requestId}]`, err);
    res.status(err.status || 500).json({
      error: process.env.NODE_ENV === 'production' ? 'Internal server error' : (err.message || 'Internal server error'),
      code: err.code || 'INTERNAL_ERROR',
      requestId,
      timestamp: Date.now(),
    });
  });

  // 8. Vite / SPA Static Middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/registerSW.js') ||
            normalized.endsWith('/manifest.json') ||
            normalized.endsWith('/index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ForexAI Engine] Server successfully started on http://0.0.0.0:${PORT}`);
  });

  const wsGateway = attachMarketWebSocketServer(server);

  // 9. Graceful Shutdown Handler
  const shutdown = async (signal: string) => {
    console.log(`[ForexAI Engine] Received ${signal}. Starting graceful shutdown...`);
    marketDataProvider.stopFeedEngine();
    historicalDataRepository.stopBackgroundSync();
    await wsGateway.close().catch(() => {});
    server.close(async () => {
      try {
        await pgStorage.close();
        console.log('[ForexAI Engine] Closed database connection pool.');
      } catch (e) {
        console.error('[ForexAI Engine] Error closing DB pool during shutdown:', e);
      }
      process.exit(0);
    });

    // Force exit after 10s if hanging
    setTimeout(() => {
      console.error('[ForexAI Engine] Forced shutdown due to timeout.');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch(err => {
  console.error('[ForexAI Engine] Fatal startup error:', err);
  process.exit(1);
});
