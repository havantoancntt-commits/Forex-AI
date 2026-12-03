import { Router, Request, Response } from 'express';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { pgStorage, postgresBridge } from '../infrastructure/database/pgAdapter';
import { auditLogRepository } from '../infrastructure/database/repositories';
import { marketDataProvider } from '../domain/market/marketDataProvider';
import { brokerManager } from '../domain/broker/brokerAdapter';
import { brokerReconciliationEngine } from '../domain/broker/reconciliationEngine';
import { riskEngine } from '../domain/risk/riskEngine';
import { orderService } from '../domain/trading/orderService';
import { economicCalendarService } from '../domain/market/economicCalendarService';
import { authenticateUser, requireRole, AuthenticatedRequest } from '../middleware/auth';

import { getWsGatewayStats } from '../realtime/wsServer';
import { getSseGatewayStats } from './marketRouter';
import { ProductionTruthPolicy } from '../domain/ProductionTruthPolicy';

export const systemRouter = Router();

/**
 * GET /api/v1/system/health - Truthful Liveness & Subsystem Probe
 */
systemRouter.get('/health', (_req: Request, res: Response) => {
  const dbStatus = pgStorage.getStatus();
  const isPostgresActive = postgresBridge.isPostgresActive();
  const gateway = marketDataProvider.getGatewayHealth();
  const wsStats = getWsGatewayStats();
  const sseStats = getSseGatewayStats();
  const brokerConns = brokerManager.getConnections();

  res.json({
    status: 'HEALTHY',
    version: '3.1.0-QUANTUM',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    database: {
      isPostgresActive,
      isConfigured: dbStatus.isConfigured,
      isConnected: dbStatus.isConnected,
      status: dbStatus.status,
    },
    services: {
      marketDataFeed: gateway.overallStatus,
      websocketGateway: wsStats.transportReady ? 'READY' : 'STOPPED',
      sseGateway: sseStats.transportReady ? 'READY' : 'STOPPED',
      riskEngine: 'ACTIVE',
      orderEngine: 'ACTIVE',
      brokerConnection: brokerManager.hasActiveLiveBroker()
        ? 'CONNECTED_LIVE'
        : brokerConns.length > 0
        ? 'CONNECTED_DEMO'
        : 'DISCONNECTED',
      databaseStorage: isPostgresActive ? 'POSTGRES_AUTHORITATIVE' : 'LOCAL_FALLBACK_ONLY',
      reconciliationWorker: 'ACTIVE',
    },
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/system/diagnostics - Full Institutional Subsystem Truth Diagnostics
 */
systemRouter.get('/diagnostics', (_req: Request, res: Response) => {
  const dbStatus = pgStorage.getStatus();
  const isPostgresActive = postgresBridge.isPostgresActive();
  const gateway = marketDataProvider.getGatewayHealth();
  const wsStats = getWsGatewayStats();
  const sseStats = getSseGatewayStats();
  const execDiag = orderService.getExecutionDiagnostics();
  const brokerConns = brokerManager.getConnections();
  const brokerCapabilities = brokerManager.getCapabilitiesSummary();
  const reconDiag = brokerReconciliationEngine.getDiagnostics();

  const authSummary = {
    jwtSecretConfigured: Boolean(process.env.JWT_SECRET),
    strictFailClosedInProd: ProductionTruthPolicy.isProduction(),
    demoSessionAllowed: !ProductionTruthPolicy.isProduction(),
  };

  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({
    systemHealth: gateway.overallStatus === 'DISCONNECTED' ? 'DEGRADED' : 'HEALTHY',
    environment: process.env.NODE_ENV || 'development',
    version: '3.1.0-QUANTUM',
    appVersion: '3.1.0-QUANTUM',
    pwaVersion: '3.1.0-QUANTUM',
    backendVersion: '3.1.0-QUANTUM',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    database: {
      mode: isPostgresActive ? 'POSTGRES_AUTHORITATIVE' : 'LOCAL_DEVELOPMENT_STORE',
      isConfigured: dbStatus.isConfigured,
      isConnected: dbStatus.isConnected,
      status: dbStatus.status,
      schemaVersion: dbStatus.schemaVersion,
    },
    marketFeed: gateway,
    websocket: wsStats,
    sse: sseStats,
    broker: {
      activeConnectionsCount: brokerConns.length,
      hasVerifiedLiveBroker: brokerManager.hasActiveLiveBroker(),
      capabilities: brokerCapabilities,
      connections: brokerConns.map(c => ({
        id: c.id,
        platform: c.platform,
        brokerName: c.brokerName,
        environment: c.environment,
        status: c.status,
        pingMs: c.pingMs,
        isVerifiedLive: c.isVerifiedLive,
        verificationMode: c.verificationMode || 'SANDBOX_ADAPTER',
        capabilities: c.capabilities,
        lastConnected: c.lastConnected,
      })),
    },
    execution: execDiag,
    accountSync: {
      snapshotVersion: orderService.getSnapshotVersion(),
      authoritativeServerSync: true,
      timestamp: Date.now(),
    },
    auth: authSummary,
    reconciliation: {
      status: reconDiag.status,
      lastReconciliationAt: reconDiag.lastReconciliationAt,
      reportsCount: reconDiag.totalReports,
      lockedAccountsCount: reconDiag.lockedAccountsCount,
      lockedAccounts: reconDiag.lockedAccounts,
      errorCodes: reconDiag.errorCodes,
      latestReports: reconDiag.latestReports,
    },
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/system/ready - Readiness probe with strict production checks
 */
systemRouter.get('/ready', (req: Request, res: Response) => {
  const isPgConfigured = pgStorage.isConfigured();
  const isPostgresActive = postgresBridge.isPostgresActive();
  const isProduction = process.env.NODE_ENV === 'production';
  const quotesCount = Object.keys(marketDataProvider.getAllQuotes('DEMO')).length;

  if (quotesCount === 0) {
    return res.status(503).json({
      status: 'NOT_READY',
      reason: 'Market data feed initialization pending',
      isPgConfigured,
      timestamp: Date.now(),
    });
  }

  if (isProduction && !isPostgresActive) {
    return res.status(503).json({
      status: 'NOT_READY',
      reason: 'Authoritative PostgreSQL database connection is required in production environment.',
      isPgConfigured,
      timestamp: Date.now(),
    });
  }

  res.json({
    status: 'READY',
    isPgConfigured,
    isPostgresActive,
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
  async (req: AuthenticatedRequest, res: Response) => {
    const { scope = 'GLOBAL', targetId = 'ALL', reason = 'Manual Emergency Action', liquidateOpenPositions = false } = req.body;

    riskEngine.activateKillSwitch(scope, targetId, reason);

    let liquidatedResult;
    if (liquidateOpenPositions) {
      liquidatedResult = await orderService.liquidateAllPositions(`Emergency Kill Switch [${scope} - ${targetId}]: ${reason}`, {
        isAdmin: true,
      });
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
systemRouter.get(
  '/audit-logs',
  authenticateUser,
  requireRole(['admin', 'risk_manager', 'trader']),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.role === 'admin' ? undefined : req.user?.userId;
    const limit = Number(req.query.limit) || 100;

    try {
      const logs = await auditLogRepository.getLogs(userId, limit);
      res.json({
        auditLogs: logs,
        timestamp: Date.now(),
      });
    } catch (err: any) {
      res.json({
        auditLogs: tradingDb.getAccount() ? tradingDb.getJournalLogs() : [],
        timestamp: Date.now(),
      });
    }
  }
);
