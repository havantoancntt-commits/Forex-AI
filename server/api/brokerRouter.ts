import { Router, Request, Response } from 'express';
import { brokerManager } from '../domain/broker/brokerAdapter';
import { brokerReconciliationEngine } from '../domain/broker/reconciliationEngine';
import { authenticateUser, requireNonDemo, requireRole, AuthenticatedRequest } from '../middleware/auth';

export const brokerRouter = Router();

/**
 * GET /api/v1/broker/connections
 */
brokerRouter.get('/connections', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.userId;
  res.json({
    connections: brokerManager.getConnections(userId),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/broker/connect
 */
brokerRouter.post('/connect', authenticateUser, requireNonDemo, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.userId;
  const result = await brokerManager.connectBroker({
    ...req.body,
    userId,
  });
  if (!result.success) {
    return res.status(400).json(result);
  }
  res.json(result);
});

/**
 * POST /api/v1/broker/disconnect
 */
brokerRouter.post('/disconnect', authenticateUser, requireNonDemo, (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.body;
  const userId = req.user?.userId;
  const success = brokerManager.disconnectBroker(id, userId);
  res.json({ success });
});

/**
 * POST /api/v1/broker/test-connection
 */
brokerRouter.post('/test-connection', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const { brokerType = 'MetaTrader 5 (MT5 Bridge)', environment = 'demo', accountId = '', server = '' } = req.body || {};

  if (!accountId || !server) {
    return res.status(400).json({
      status: 'UNCONFIGURED',
      error: 'BROKER_NOT_CONFIGURED: Account number and server are required.',
      pingMs: 0,
      isVerifiedLive: false,
    });
  }

  const userId = req.user?.userId;
  const connectResult = await brokerManager.connectBroker({
    id: `BRK-${accountId}`,
    userId,
    brokerName: brokerType,
    accountNumber: accountId,
    server,
    platform: 'MT5',
    environment: environment === 'live' ? 'live' : 'demo',
    password: req.body.password,
  });

  res.json({
    status: connectResult.success ? 'Connected' : 'Error',
    brokerType,
    environment,
    accountId,
    pingMs: connectResult.status?.pingMs || 0,
    serverTime: new Date().toISOString(),
    tradingPermissions: ['FOREX_SPOT', 'METALS_SPOT', 'INDEX_CFD'],
    executionType: 'STP/ECN Market Execution',
    error: connectResult.error,
  });
});

/**
 * POST /api/v1/broker/reconcile
 */
brokerRouter.post('/reconcile', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const { accountId, brokerId = 'BRK-DEFAULT' } = req.body || {};

  if (accountId) {
    const report = await brokerReconciliationEngine.reconcileAccount(accountId, brokerId);
    return res.json({ success: true, report, timestamp: Date.now() });
  }

  const reports = await brokerReconciliationEngine.reconcileAllAccounts();
  res.json({
    success: true,
    reports,
    totalAccounts: reports.length,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/broker/reconcile/reports
 */
brokerRouter.get('/reconcile/reports', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const reports = brokerReconciliationEngine.getAllReports();
  res.json({
    reports,
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/broker/reconcile/unlock
 */
brokerRouter.post(
  '/reconcile/unlock',
  authenticateUser,
  requireRole(['admin', 'risk_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const { accountId, reason = 'Admin authorized override' } = req.body;
    if (!accountId) {
      return res.status(400).json({ success: false, error: 'accountId is required' });
    }

    const unlocked = brokerReconciliationEngine.unlockAccount(accountId, reason);
    res.json({
      success: true,
      unlocked,
      accountId,
      timestamp: Date.now(),
    });
  }
);
