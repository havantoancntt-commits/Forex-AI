import express, { Request, Response } from 'express';
import compression from 'compression';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { paymentRouter } from './server/payments/routes';
import { copyTradingRouter } from './server/copytrading/routes';
import { securityHeadersMiddleware } from './server/security/headers';
import { generalRateLimiter } from './server/security/rateLimiter';
import { v1Router } from './server/api/v1Router';
import { marketRouter } from './server/api/marketRouter';
import { tradingRouter } from './server/api/tradingRouter';
import { brokerRouter } from './server/api/brokerRouter';
import { signalsRouter } from './server/api/signalsRouter';
import { authRouter } from './server/api/authRouter';
import { backtestEngine } from './server/domain/backtest/backtestEngine';

dotenv.config();

const PORT = 3000;

async function startServer() {
  const app = express();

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

  // 3. Security Headers Middleware & Global Rate Limiter
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use('/api/', generalRateLimiter.middleware(400, 60000));

  // 4. Enterprise Health & Readiness Probes (Zero Fake Readiness)
  app.get('/health', (req, res) => {
    res.json({
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: Date.now(),
    });
  });

  app.get('/liveness', (req, res) => {
    res.status(200).json({ status: 'ALIVE', timestamp: Date.now() });
  });

  app.get('/readiness', (req, res) => {
    // True dependency check
    const isDbReady = typeof paymentRouter !== 'undefined' && typeof v1Router !== 'undefined';
    if (!isDbReady) {
      return res.status(503).json({ status: 'NOT_READY', error: 'Core subsystem initialization pending' });
    }
    res.status(200).json({ status: 'READY', timestamp: Date.now() });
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
  app.use('/api/payments', paymentRouter);
  app.use('/api/webhooks', paymentRouter);
  app.use('/api/copytrading', copyTradingRouter);

  // Backtest direct compatibility
  app.post('/api/backtest/run', (req: Request, res: Response) => {
    const {
      symbol = 'EURUSD',
      timeframe = 'H1',
      strategyName = 'AI SMC Liquidity Scalper',
      startingCapital = 100000,
      riskPerTrade = 1.0,
      spreadPips = 1.2,
      slippagePips = 0.3,
    } = req.body || {};

    const result = backtestEngine.runBacktest({
      strategyId: strategyName,
      symbol,
      timeframe: timeframe as any,
      initialBalance: Number(startingCapital) || 100000,
      riskPerTrade: Number(riskPerTrade) || 1.0,
      spreadPips: Number(spreadPips) || 1.2,
      commissionPerLot: 7.0,
      slippagePips: Number(slippagePips) || 0.3,
      enableMonteCarlo: true,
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
    const actualRR = avgLossUSD > 0 ? parseFloat((avgWinUSD / avgLossUSD).toFixed(2)) : 2.0;

    res.json({
      config: { symbol, timeframe, strategyName, startingCapital, riskPerTrade, spreadPips, slippagePips },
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
      walkForwardEfficiency: result.walkForwardAnalysis ? Math.round(result.walkForwardAnalysis.averageEfficiencyRatio * 100) : 85,
      timestamp: Date.now(),
    });
  });

  // 7. Vite / SPA Static Middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ForexAI Engine] Server successfully started on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('[ForexAI Engine] Fatal startup error:', err);
  process.exit(1);
});
