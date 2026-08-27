import { Router, Request, Response } from 'express';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { pgStorage } from '../infrastructure/database/pgAdapter';
import { marketDataProvider } from '../domain/market/marketDataProvider';
import { brokerManager } from '../domain/broker/brokerAdapter';
import { riskEngine } from '../domain/risk/riskEngine';
import { orderService } from '../domain/trading/orderService';
import { economicCalendarService } from '../domain/market/economicCalendarService';
import { authenticateUser, requireRole, AuthenticatedRequest } from '../middleware/auth';

export const systemRouter = Router();

/**
 * GET /api/v1/system/health - Liveness probe
 */
systemRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'HEALTHY',
    version: '3.0.0-ENTERPRISE',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    services: {
      marketDataFeed: 'ONLINE',
      riskEngine: 'ACTIVE',
      orderEngine: 'ONLINE',
      databaseStorage: 'SYNCED',
      reconciliationWorker: 'RUNNING',
    },
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/system/ready - Readiness probe
 */
systemRouter.get('/ready', (req: Request, res: Response) => {
  const isPgConfigured = pgStorage.isConfigured();
  const quotesCount = Object.keys(marketDataProvider.getAllQuotes('DEMO')).length;
  const isReady = quotesCount > 0;

  if (!isReady) {
    return res.status(503).json({
      status: 'NOT_READY',
      reason: 'Market data feed initialization pending',
      isPgConfigured,
      timestamp: Date.now(),
    });
  }

  res.json({
    status: 'READY',
    isPgConfigured,
    activeQuotesCount: quotesCount,
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/system/kill-switch/activate
 */
systemRouter.post(
  '/kill-switch/activate',
  authenticateUser,
  requireRole(['admin', 'risk_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const { scope = 'GLOBAL', targetId = 'ALL', reason = 'Manual Emergency Action', liquidateOpenPositions = false } = req.body;

    riskEngine.activateKillSwitch(scope, targetId, reason);

    let liquidatedResult;
    if (liquidateOpenPositions) {
      liquidatedResult = orderService.liquidateAllPositions(`Emergency Kill Switch [${scope} - ${targetId}]: ${reason}`);
    }

    res.json({
      success: true,
      message: `Kill switch successfully activated for scope: ${scope} (${targetId})`,
      liquidatedResult,
      timestamp: Date.now(),
    });
  }
);

/**
 * POST /api/v1/system/kill-switch/deactivate
 */
systemRouter.post(
  '/kill-switch/deactivate',
  authenticateUser,
  requireRole(['admin', 'risk_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const { scope = 'GLOBAL', targetId = 'ALL' } = req.body;
    riskEngine.deactivateKillSwitch(scope, targetId);

    res.json({
      success: true,
      message: `Kill switch deactivated for scope: ${scope} (${targetId})`,
      timestamp: Date.now(),
    });
  }
);

/**
 * GET /api/v1/system/database-status - Real PostgreSQL Database Status
 */
systemRouter.get('/database-status', (req: Request, res: Response) => {
  const dbStatus = pgStorage.getStatus();
  res.json({
    success: true,
    database: dbStatus,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/system/economic-calendar
 */
systemRouter.get('/economic-calendar', (req: Request, res: Response) => {
  const events = economicCalendarService.getUpcomingEvents(72);
  res.json({
    events,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/system/audit-logs
 */
systemRouter.get('/audit-logs', authenticateUser, requireRole(['admin', 'risk_manager', 'trader']), (req: AuthenticatedRequest, res: Response) => {
  res.json({
    auditLogs: tradingDb.getAccount() ? tradingDb.getJournalLogs() : [],
    timestamp: Date.now(),
  });
});
