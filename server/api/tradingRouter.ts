import { Router, Request, Response } from 'express';
import { orderService } from '../domain/trading/orderService';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { positionRepository, tradeJournalRepository, tradingAccountRepository, riskPolicyRepository, auditLogRepository } from '../infrastructure/database/repositories';
import { backtestEngine } from '../domain/backtest/backtestEngine';
import { authenticateUser, requireRole, requireNonDemo, AuthenticatedRequest } from '../middleware/auth';
import { SubmitOrderSchema, ClosePositionSchema, ModifyPositionSchema, RiskSettingsSchema, validateBody } from '../security/validation';
import { tradingOrderRateLimiter } from '../security/rateLimiter';
import { riskEngine } from '../domain/risk/riskEngine';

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

  const parsedBalance = Number(initialCapital);
  const parsedRisk = Number(riskPercent);
  const parsedSpread = Number(spreadPips);
  const parsedSlippage = Number(slippagePips);

  if (
    !Number.isFinite(parsedBalance) || parsedBalance < 100 ||
    !Number.isFinite(parsedRisk) || parsedRisk <= 0 || parsedRisk > 25 ||
    !Number.isFinite(parsedSpread) || parsedSpread < 0 ||
    !Number.isFinite(parsedSlippage) || parsedSlippage < 0
  ) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_BACKTEST_PARAMS: Financial parameters must be valid non-negative numbers (capital >= 100, 0 < risk <= 25).',
    });
  }

  const result = backtestEngine.runBacktest({
    strategyId,
    symbol,
    timeframe: timeframe as any,
    initialBalance: parsedBalance,
    riskPerTrade: parsedRisk,
    spreadPips: parsedSpread,
    commissionPerLot: 7.0,
    slippagePips: parsedSlippage,
    enableMonteCarlo: true,
    enableWalkForward: true,
  });

  const avgWinUSD = result.averageWin || (result.winningTrades > 0
    ? Math.round(result.trades.filter(t => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0) / result.winningTrades)
    : 0);
  const avgLossUSD = result.averageLoss || (result.losingTrades > 0
    ? Math.round(Math.abs(result.trades.filter(t => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0)) / result.losingTrades)
    : 0);

  // Format response for UI compatibility without fabricating missing ratios
  const uiResult = {
    ...result,
    totalReturnPercent: result.netProfitPercent,
    totalReturnNet: Math.round(result.netProfit),
    recoveryFactor: result.recoveryFactor ?? null,
    avgWin: avgWinUSD,
    avgLoss: avgLossUSD,
    expectancyR: result.expectedPayoff,
    walkForwardEfficiency: result.walkForwardAnalysis ? Math.round(result.walkForwardAnalysis.averageEfficiencyRatio * 100) : null,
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
      if (result.state === 'PENDING_RECONCILIATION' || result.executionStatus === 'UNKNOWN_EXECUTION_STATE') {
        return res.status(202).json({
          success: false,
          orderId: result.orderId,
          orderReference: result.orderReference,
          idempotencyKey: result.idempotencyKey,
          state: result.state,
          executionStatus: result.executionStatus || 'UNKNOWN_EXECUTION_STATE',
          brokerOrderId: result.brokerOrderId,
          error: result.error,
          rejectionCode: result.rejectionCode || 'PENDING_RECONCILIATION',
          snapshotVersion: orderService.getSnapshotVersion(),
          timestamp: Date.now(),
        });
      }
      const statusCode = result.error?.includes('IDEMPOTENCY_CONFLICT') || result.rejectionCode === 'IDEMPOTENCY_CONFLICT' ? 409 : 400;
      return res.status(statusCode).json({
        success: false,
        orderId: result.orderId,
        orderReference: result.orderReference,
        idempotencyKey: result.idempotencyKey,
        state: result.state || 'REJECTED',
        executionStatus: result.executionStatus || 'REJECTED',
        error: result.error,
        rejectionCode: result.rejectionCode,
        riskAssessment: result.riskAssessment,
        snapshotVersion: orderService.getSnapshotVersion(),
      });
    }

    res.json({
      success: true,
      position: result.position,
      orderId: result.orderId,
      orderReference: result.orderReference,
      idempotencyKey: result.idempotencyKey,
      state: result.state || 'FILLED',
      executionStatus: result.executionStatus || 'FILLED',
      brokerOrderId: result.brokerOrderId,
      brokerExecutionId: result.brokerExecutionId,
      filledLots: result.filledLots,
      executionPrice: result.executionPrice,
      riskAssessment: result.riskAssessment,
      snapshotVersion: result.snapshotVersion ?? orderService.getSnapshotVersion(),
      timestamp: Date.now(),
    });
  }
);

/**
 * GET /api/v1/trading/orders/status
 * Authoritative order execution verification by idempotencyKey, orderId, or orderReference
 */
tradingRouter.get('/orders/status', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const idempotencyKey = typeof req.query.idempotencyKey === 'string' ? req.query.idempotencyKey : undefined;
  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : undefined;
  const orderReference = typeof req.query.orderReference === 'string' ? req.query.orderReference : undefined;

  if (!idempotencyKey && !orderId && !orderReference) {
    return res.status(400).json({
      success: false,
      error: 'MISSING_LOOKUP_KEY: Provide idempotencyKey, orderId, or orderReference.',
    });
  }

  const lookup = await orderService.getOrderStatus({
    idempotencyKey,
    orderId,
    orderReference,
    userId: req.user?.userId,
    isAdmin: req.user?.role === 'admin',
  });

  if (!lookup.found) {
    return res.status(404).json({
      success: false,
      found: false,
      error: 'ORDER_NOT_FOUND',
      snapshotVersion: orderService.getSnapshotVersion(),
      timestamp: Date.now(),
    });
  }

  res.json({
    success: true,
    found: true,
    source: lookup.source,
    order: lookup.order,
    position: lookup.position,
    snapshotVersion: orderService.getSnapshotVersion(),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/trading/orders/reconcile
 */
tradingRouter.post('/orders/reconcile', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const { idempotencyKey, orderId } = req.body || {};
  if (!idempotencyKey && !orderId) {
    return res.status(400).json({
      success: false,
      error: 'MISSING_LOOKUP_KEY: Provide idempotencyKey or orderId.',
    });
  }
  const result = await orderService.reconcilePendingOrder({
    idempotencyKey,
    orderId,
    userId: req.user?.userId,
    isAdmin: req.user?.role === 'admin',
  });
  res.json({
    success: true,
    ...result,
    snapshotVersion: orderService.getSnapshotVersion(),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/trading/close & /api/trading/close-position
 */
tradingRouter.post(
  ['/close', '/close-position'],
  authenticateUser,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ClosePositionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed: positionId is required',
        details: parsed.error.format(),
      });
    }
    const { positionId, partialLots, reason } = parsed.data;
    const partialRatio = typeof req.body?.partialRatio === 'number' ? req.body.partialRatio : undefined;

    let effectivePartialLots = partialLots;
    if (!effectivePartialLots && partialRatio && partialRatio > 0 && partialRatio < 1) {
      const existingPos = tradingDb.getOpenPositions().find(p => p.id === positionId);
      if (existingPos) {
        effectivePartialLots = parseFloat((existingPos.lots * partialRatio).toFixed(2));
      }
    }

    const requestingUserId = req.user?.userId;
    const isAdmin = req.user?.role === 'admin';
    const result = await orderService.closePosition(positionId, effectivePartialLots, reason, requestingUserId, isAdmin);

    if (!result.success) {
      const statusCode = result.error?.startsWith('FORBIDDEN') ? 403 : 400;
      return res.status(statusCode).json({ success: false, error: result.error });
    }

    res.json({
      success: true,
      realizedPnl: result.realizedPnl,
      journalEntry: result.journalEntry,
      newBalance: tradingDb.getAccount().balance,
      account: tradingDb.getAccount(),
      snapshotVersion: orderService.getSnapshotVersion(),
      timestamp: Date.now(),
    });
  }
);

/**
 * POST /api/v1/trading/modify-position
 */
tradingRouter.post(
  '/modify-position',
  authenticateUser,
  validateBody(ModifyPositionSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { positionId, ...params } = req.body;
    const requestingUserId = req.user?.userId;
    const isAdmin = req.user?.role === 'admin';
    const result = await orderService.modifyPosition(positionId, params, requestingUserId, isAdmin);

    if (!result.success) {
      const statusCode = result.error?.startsWith('FORBIDDEN') ? 403 : 400;
      return res.status(statusCode).json({ success: false, error: result.error });
    }

    res.json({
      success: true,
      position: result.position,
      timestamp: Date.now(),
    });
  }
);

/**
 * POST /api/v1/trading/kill-switch
 * Scoped kill-switch activation for authenticated trader (or GLOBAL for admin)
 */
tradingRouter.post('/kill-switch', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const requestingUserId = req.user?.userId;
  const isAdmin = req.user?.role === 'admin' || req.user?.role === 'risk_manager';
  const closeAll = Boolean(req.body?.closeAllPositions);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'EMERGENCY KILL SWITCH ACTIVATED';

  if (isAdmin) {
    riskEngine.activateKillSwitch('GLOBAL', 'ALL', reason);
  } else if (requestingUserId) {
    riskEngine.activateKillSwitch('USER', requestingUserId, reason);
  }

  let liquidationResult = { closedCount: 0, realizedPnl: 0 };
  if (closeAll) {
    liquidationResult = await orderService.liquidateAllPositions(reason, {
      userId: isAdmin ? undefined : requestingUserId,
      isAdmin,
    });
  }

  res.json({
    success: true,
    closedCount: liquidationResult.closedCount,
    realizedPnl: liquidationResult.realizedPnl,
    account: tradingDb.getAccount(),
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/trading/account
 */
tradingRouter.get('/account', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    const positions = await positionRepository.getOpenPositions(userId);
    const account = await tradingAccountRepository.getAccount(userId);
    const journalLogs = await tradeJournalRepository.getTrades(userId);
    res.json({
      success: true,
      account,
      positions,
      journalLogs,
      snapshotVersion: orderService.getSnapshotVersion(),
      authoritative: true,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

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
    snapshotVersion: orderService.getSnapshotVersion(),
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
      snapshotVersion: orderService.getSnapshotVersion(),
      authoritative: true,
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
 * POST /api/v1/trading/journal/delete & /api/v1/trading/delete-history
 */
tradingRouter.post(['/journal/delete', '/delete-history'], authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    const isAdmin = req.user?.role === 'admin';
    if (req.body?.mode === 'all' || req.body?.mode === 'selected') {
      await tradeJournalRepository.deleteTrades(req.body, userId, isAdmin);
    }
    const result = tradingDb.deleteJournalLogs({
      ...req.body,
      userId,
      isAdmin,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/v1/trading/journal/restore & /api/v1/trading/restore-history
 */
tradingRouter.post(['/journal/restore', '/restore-history'], authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const trades = req.body?.tradesToRestore || req.body?.trades;
  const result = tradingDb.restoreJournalLogs(
    trades,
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

