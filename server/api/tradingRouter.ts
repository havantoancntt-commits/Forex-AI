import { Router, Request, Response } from 'express';
import { orderService } from '../domain/trading/orderService';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { positionRepository, tradeJournalRepository, tradingAccountRepository, riskPolicyRepository, auditLogRepository } from '../infrastructure/database/repositories';
import { backtestEngine } from '../domain/backtest/backtestEngine';
import { authenticateUser, requireRole, requireNonDemo, AuthenticatedRequest } from '../middleware/auth';
import { SubmitOrderSchema, ClosePositionSchema, RiskSettingsSchema, validateBody } from '../security/validation';
import { tradingOrderRateLimiter } from '../security/rateLimiter';

export const tradingRouter = Router();

/**
 * POST /api/v1/trading/backtest
 */
tradingRouter.post('/backtest', (req: Request, res: Response) => {
  const {
    symbol = 'EURUSD',
    timeframe = 'H1',
    strategyId = 'smc_liquidity',
    initialCapital = 100000,
    riskPercent = 1.0,
    spreadPips = 1.2,
    slippagePips = 0.3,
  } = req.body || {};

  const result = backtestEngine.runBacktest({
    strategyId,
    symbol,
    timeframe: timeframe as any,
    initialBalance: Number(initialCapital) || 100000,
    riskPerTrade: Number(riskPercent) || 1.0,
    spreadPips: Number(spreadPips) || 1.2,
    commissionPerLot: 7.0,
    slippagePips: Number(slippagePips) || 0.3,
    enableMonteCarlo: true,
    enableWalkForward: true,
  });

  const avgWinUSD = result.averageWin || (result.winningTrades > 0
    ? Math.round(result.trades.filter(t => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0) / result.winningTrades)
    : 0);
  const avgLossUSD = result.averageLoss || (result.losingTrades > 0
    ? Math.round(Math.abs(result.trades.filter(t => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0)) / result.losingTrades)
    : 0);

  // Format response for UI compatibility
  const uiResult = {
    ...result,
    totalReturnPercent: result.netProfitPercent,
    totalReturnNet: Math.round(result.netProfit),
    recoveryFactor: result.recoveryFactor || 0,
    avgWin: avgWinUSD,
    avgLoss: avgLossUSD,
    expectancyR: result.expectedPayoff,
    walkForwardEfficiency: result.walkForwardAnalysis ? Math.round(result.walkForwardAnalysis.averageEfficiencyRatio * 100) : 0,
    equityCurve: result.equityCurve.map(e => ({
      tradeNumber: e.tradeNumber,
      date: new Date(e.time).toISOString().split('T')[0],
      equity: Math.round(e.balance),
      balance: Math.round(e.balance),
      drawdown: Math.round(e.drawdownPercent * 10) / 10,
    })),
  };

  res.json({
    success: true,
    result: uiResult,
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/trading/order
 */
tradingRouter.post(
  '/order',
  authenticateUser,
  tradingOrderRateLimiter.middleware(60, 60000),
  validateBody(SubmitOrderSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const isDemo = req.isDemo || req.user?.role === 'demo_trader';
    const result = await orderService.submitOrder({
      ...req.body,
      userId: req.user?.userId,
      isDemoUser: isDemo,
    });

    if (!result.success) {
      const statusCode = result.error?.includes('IDEMPOTENCY_CONFLICT') || result.rejectionCode === 'IDEMPOTENCY_CONFLICT' ? 409 : 400;
      return res.status(statusCode).json({
        success: false,
        error: result.error,
        rejectionCode: result.rejectionCode,
        riskAssessment: result.riskAssessment,
      });
    }

    res.json({
      success: true,
      position: result.position,
      orderId: result.orderId,
      orderReference: result.orderReference,
      riskAssessment: result.riskAssessment,
      timestamp: Date.now(),
    });
  }
);

/**
 * POST /api/v1/trading/close
 */
tradingRouter.post(
  '/close',
  authenticateUser,
  validateBody(ClosePositionSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { positionId, partialLots, reason } = req.body;
    const requestingUserId = req.user?.userId;
    const isAdmin = req.user?.role === 'admin';
    const result = await orderService.closePosition(positionId, partialLots, reason, requestingUserId, isAdmin);

    if (!result.success) {
      const statusCode = result.error?.startsWith('FORBIDDEN') ? 403 : 400;
      return res.status(statusCode).json({ success: false, error: result.error });
    }

    res.json({
      success: true,
      realizedPnl: result.realizedPnl,
      journalEntry: result.journalEntry,
      newBalance: tradingDb.getAccount().balance,
      timestamp: Date.now(),
    });
  }
);

/**
 * POST /api/v1/trading/liquidate-all & /api/trading/close-all
 */
tradingRouter.post(['/liquidate-all', '/close-all'], authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const reason = req.body?.reason || 'User Manual Liquidation';
  const requestingUserId = req.user?.userId;
  const isAdmin = req.user?.role === 'admin';

  const result = await orderService.liquidateAllPositions(reason, {
    userId: requestingUserId,
    isAdmin,
  });

  res.json({
    success: true,
    closedCount: result.closedCount,
    realizedPnl: result.realizedPnl,
    account: tradingDb.getAccount(),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/trading/accounts/:accountId/liquidate-all
 */
tradingRouter.post('/accounts/:accountId/liquidate-all', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const { accountId } = req.params;
  const requestingUserId = req.user?.userId;
  const isAdmin = req.user?.role === 'admin';
  if (!requestingUserId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });

  // P0-10 Account Ownership Verification
  const authCheck = await tradingAccountRepository.verifyAccountOwnership(accountId, requestingUserId, isAdmin);
  if (!authCheck.authorized) {
    return res.status(403).json({ success: false, error: authCheck.error || 'FORBIDDEN: You do not own this trading account.' });
  }

  const reason = req.body?.reason || `Emergency Liquidation for Account ${accountId}`;

  const result = await orderService.liquidateAllPositions(reason, {
    userId: requestingUserId,
    accountId,
    isAdmin,
  });

  tradingDb.addAuditLog(`Thanh lý toàn bộ vị thế cho tài khoản ${accountId} thành công. Số lệnh đóng: ${result.closedCount}`, 'warning');

  res.json({
    success: true,
    accountId,
    closedCount: result.closedCount,
    realizedPnl: result.realizedPnl,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/trading/positions
 */
tradingRouter.get('/positions', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    const positions = await positionRepository.getOpenPositions(userId);
    const account = await tradingAccountRepository.getAccount(userId);
    res.json({
      positions,
      account,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    if (process.env.NODE_ENV === 'production' || err.message?.includes('DATABASE_UNAVAILABLE')) {
      return res.status(503).json({
        success: false,
        error: 'DATABASE_UNAVAILABLE: Authoritative database unavailable. Refusing to serve stale positions in production.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/v1/trading/journal
 */
tradingRouter.get('/journal', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    const journalLogs = await tradeJournalRepository.getTrades(userId);
    const account = await tradingAccountRepository.getAccount(userId);
    res.json({
      journalLogs,
      account,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    if (process.env.NODE_ENV === 'production' || err.message?.includes('DATABASE_UNAVAILABLE')) {
      return res.status(503).json({
        success: false,
        error: 'DATABASE_UNAVAILABLE: Trade history unavailable due to database state.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/trading/journal/delete
 */
tradingRouter.post('/journal/delete', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const result = tradingDb.deleteJournalLogs({
    ...req.body,
    userId: req.user?.userId,
    isAdmin: req.user?.role === 'admin',
  });
  res.json(result);
});

/**
 * POST /api/v1/trading/journal/restore
 */
tradingRouter.post('/journal/restore', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const result = tradingDb.restoreJournalLogs(
    req.body?.tradesToRestore,
    req.user?.userId,
    req.user?.role === 'admin'
  );
  res.json(result);
});

/**
 * GET /api/v1/trading/accounts/:accountId/risk-policy
 */
tradingRouter.get('/accounts/:accountId/risk-policy', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const { accountId } = req.params;
  const userId = req.user?.userId;
  const isAdmin = req.user?.role === 'admin';
  if (!userId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });

  // P0-10 Account Ownership Verification
  const authCheck = await tradingAccountRepository.verifyAccountOwnership(accountId, userId, isAdmin);
  if (!authCheck.authorized) {
    return res.status(403).json({ success: false, error: authCheck.error || 'FORBIDDEN: You do not own this trading account.' });
  }

  try {
    const riskSettings = await riskPolicyRepository.getRiskPolicy(userId, accountId);
    res.json({ success: true, accountId, riskSettings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/v1/trading/accounts/:accountId/risk-policy
 */
tradingRouter.put(
  '/accounts/:accountId/risk-policy',
  authenticateUser,
  requireRole(['risk_manager', 'admin']),
  validateBody(RiskSettingsSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { accountId } = req.params;
    const userId = req.user?.userId;
    const isAdmin = req.user?.role === 'admin';
    if (!userId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });

    // P0-10 Account Ownership Verification
    const authCheck = await tradingAccountRepository.verifyAccountOwnership(accountId, userId, isAdmin);
    if (!authCheck.authorized) {
      return res.status(403).json({ success: false, error: authCheck.error || 'FORBIDDEN: You do not own this trading account.' });
    }

    try {
      const updated = await riskPolicyRepository.updateRiskPolicy(userId, req.body, accountId);
      tradingDb.addAuditLog(`Cập nhật chính sách Risk Policy cho tài khoản ${accountId} thành công.`, 'warning');
      res.json({ success: true, accountId, riskSettings: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

/**
 * GET /api/v1/trading/risk-settings
 */
tradingRouter.get('/risk-settings', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.userId;
  const riskSettings = userId ? await riskPolicyRepository.getRiskPolicy(userId) : tradingDb.getRiskSettings();
  const account = await tradingAccountRepository.getAccount(userId);
  res.json({
    riskSettings,
    account,
  });
});

/**
 * PUT /api/v1/trading/risk-settings
 */
tradingRouter.put(
  '/risk-settings',
  authenticateUser,
  requireRole(['risk_manager', 'admin']),
  validateBody(RiskSettingsSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.userId;
    const updated = userId
      ? await riskPolicyRepository.updateRiskPolicy(userId, req.body)
      : tradingDb.updateRiskSettings(req.body);
    tradingDb.addAuditLog('Cập nhật chính sách Risk Engine thành công.', 'warning');
    res.json({ success: true, riskSettings: updated });
  }
);

