import { Router, Request, Response } from 'express';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { authenticateUser, requireRole, AuthenticatedRequest } from '../middleware/auth';

export const systemRouter = Router();

/**
 * GET /api/v1/system/health
 */
systemRouter.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'HEALTHY',
    version: '2.5.0-PROD',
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
 * GET /api/v1/system/audit-logs
 */
systemRouter.get('/audit-logs', authenticateUser, requireRole(['admin', 'risk_manager', 'trader']), (req: AuthenticatedRequest, res: Response) => {
  res.json({
    auditLogs: tradingDb.getAccount() ? tradingDb.getJournalLogs() : [],
    timestamp: Date.now(),
  });
});
