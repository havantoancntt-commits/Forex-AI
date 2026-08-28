import { Router, Request, Response } from 'express';
import { brokerManager } from '../domain/broker/brokerAdapter';
import { authenticateUser, requireNonDemo, AuthenticatedRequest } from '../middleware/auth';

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
