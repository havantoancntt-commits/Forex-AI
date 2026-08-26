import { Router, Request, Response } from 'express';
import { orderService } from '../domain/trading/orderService';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { authenticateUser, requireRole, requireNonDemo, AuthenticatedRequest } from '../middleware/auth';
import { SubmitOrderSchema, ClosePositionSchema, RiskSettingsSchema, validateBody } from '../security/validation';
import { tradingOrderRateLimiter } from '../security/rateLimiter';

export const tradingRouter = Router();

/**
 * POST /api/v1/trading/order
 */
tradingRouter.post(
  '/order',
  authenticateUser,
  tradingOrderRateLimiter.middleware(60, 60000),
  validateBody(SubmitOrderSchema),
  (req: AuthenticatedRequest, res: Response) => {
    const isDemo = req.isDemo || req.user?.role === 'demo_trader';
    const result = orderService.submitOrder({
      ...req.body,
      userId: req.user?.userId,
      isDemoUser: isDemo,
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error,
        rejectionCode: result.rejectionCode,
        riskAssessment: result.riskAssessment,
      });
    }

    res.json({
      success: true,
      position: result.position,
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
  (req: AuthenticatedRequest, res: Response) => {
    const { positionId, partialLots, reason } = req.body;
    const result = orderService.closePosition(positionId, partialLots, reason);

    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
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
 * GET /api/v1/trading/positions
 */
tradingRouter.get('/positions', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    positions: tradingDb.getOpenPositions(),
    account: tradingDb.getAccount(),
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/trading/journal
 */
tradingRouter.get('/journal', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    journalLogs: tradingDb.getJournalLogs(),
    account: tradingDb.getAccount(),
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/trading/journal/delete
 */
tradingRouter.post('/journal/delete', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const result = tradingDb.deleteJournalLogs(req.body);
  res.json(result);
});

/**
 * POST /api/v1/trading/journal/restore
 */
tradingRouter.post('/journal/restore', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const result = tradingDb.restoreJournalLogs(req.body?.tradesToRestore);
  res.json(result);
});

/**
 * GET /api/v1/trading/risk-settings
 */
tradingRouter.get('/risk-settings', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    riskSettings: tradingDb.getRiskSettings(),
    account: tradingDb.getAccount(),
  });
});

/**
 * PUT /api/v1/trading/risk-settings
 */
tradingRouter.put(
  '/risk-settings',
  authenticateUser,
  requireRole(['risk_manager', 'admin', 'trader']),
  validateBody(RiskSettingsSchema),
  (req: AuthenticatedRequest, res: Response) => {
    const updated = tradingDb.updateRiskSettings(req.body);
    tradingDb.addAuditLog('Cập nhật chính sách Risk Engine thành công.', 'warning');
    res.json({ success: true, riskSettings: updated });
  }
);
