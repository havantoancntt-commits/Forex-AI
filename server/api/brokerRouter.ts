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
    capabilities: brokerManager.getCapabilitiesSummary(userId),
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
  const {
    brokerType = 'MetaTrader 5 (MT5 Bridge)',
    platform = 'MT5',
    environment = 'demo',
    accountId = '',
    accountNumber = '',
    server = '',
    password = '',
    apiToken = '',
  } = req.body || {};

  const effectiveAccount = accountNumber || accountId;
  const resolvedPlatform = (['MT5', 'cTrader', 'OANDA', 'FIX'].includes(platform) ? platform : 'MT5') as 'MT5' | 'cTrader' | 'OANDA' | 'FIX';

  if (!effectiveAccount || (!server && resolvedPlatform !== 'OANDA' && resolvedPlatform !== 'cTrader') || (!password && !apiToken)) {
    return res.status(400).json({
      success: false,
      status: 'UNCONFIGURED',
      error: 'BROKER_NOT_CONFIGURED: Account number/ID, server, and password or API token are required.',
      pingMs: 0,
      isVerifiedLive: false,
      verificationMode: 'UNCONFIGURED',
    });
  }

  const adapter = brokerManager.getAdapter(resolvedPlatform) || brokerManager.getAdapter('MT5')!;
  const testResult = await adapter.testConnection({
    id: `TEST-${resolvedPlatform}-${effectiveAccount}`,
    userId: req.user?.userId,
    brokerName: brokerType,
    accountNumber: effectiveAccount,
    server,
    platform: resolvedPlatform,
    environment: environment === 'live' ? 'live' : 'demo',
    password,
    apiToken,
  });

  if (!testResult.success) {
    return res.status(400).json({
      success: false,
      status: testResult.status.status,
      brokerType,
      platform: resolvedPlatform,
      environment,
      accountId: effectiveAccount,
      pingMs: 0,
      isVerifiedLive: false,
      verificationMode: testResult.status.verificationMode || 'UNCONFIGURED',
      capabilities: testResult.status.capabilities,
      error: testResult.error || 'BROKER_CONNECTION_FAILED',
      rejectionCode: testResult.rejectionCode,
    });
  }

  res.json({
    success: true,
    status: testResult.status.status,
    brokerType,
    platform: resolvedPlatform,
    environment: testResult.status.environment,
    accountId: testResult.status.accountNumber,
    pingMs: testResult.status.pingMs,
    isVerifiedLive: testResult.status.isVerifiedLive,
    verificationMode: testResult.status.verificationMode || 'SANDBOX_ADAPTER',
    capabilities: testResult.status.capabilities,
    serverTime: new Date().toISOString(),
    tradingPermissions: ['FOREX_SPOT', 'METALS_SPOT', 'INDEX_CFD'],
    executionType:
      testResult.status.verificationMode === 'REAL_GATEWAY'
        ? 'Real Broker Gateway Connected'
        : 'Sandbox Adapter Handshake Verified (No Live Gateway)',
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
