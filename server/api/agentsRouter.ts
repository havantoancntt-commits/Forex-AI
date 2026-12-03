import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { multiAgentSyndicate } from '../domain/ai/multiAgentEngine';
import { validateBody } from '../security/validation';
import { tradingOrderRateLimiter } from '../security/rateLimiter';
import { authenticateUser, optionalAuth, AuthenticatedRequest } from '../middleware/auth';

export const agentsRouter = Router();

const UpdateConfigSchema = z.object({
  mode: z.enum(['OBSERVE', 'SEMI_AUTO', 'FULL_AUTO']).optional(),
  minConsensusScore: z.number().min(60).max(98).optional(),
  riskPerTradePercent: z.number().min(0.1).max(3.0).optional(),
  targetSymbols: z.array(z.string().min(3).max(12)).max(12).optional(),
  useGeminiSynthesis: z.boolean().optional(),
});

const RunCycleSchema = z.object({
  symbol: z.string().min(3).max(12).optional(),
  language: z.enum(['vi', 'en']).optional(),
  userDirective: z.string().max(400).optional(),
  executeIfApproved: z.boolean().optional(),
  accountMode: z.enum(['paper', 'demo', 'live']).optional(),
  liveConfirmation: z.boolean().optional(),
});

const ApproveCycleSchema = z.object({
  cycleId: z.string().min(4).max(64),
  accountMode: z.enum(['paper', 'demo', 'live']).optional(),
  liveConfirmation: z.boolean().optional(),
});

/**
 * GET /api/v1/agents/state
 */
agentsRouter.get('/state', (req: Request, res: Response) => {
  res.json(multiAgentSyndicate.getState());
});

/**
 * POST /api/v1/agents/config
 */
agentsRouter.post(
  '/config',
  authenticateUser,
  tradingOrderRateLimiter.middleware(30, 60000),
  validateBody(UpdateConfigSchema),
  (req: AuthenticatedRequest, res: Response) => {
    const updated = multiAgentSyndicate.updateConfig(req.body);
    res.json({ success: true, config: updated, state: multiAgentSyndicate.getState() });
  }
);

/**
 * POST /api/v1/agents/run-cycle
 */
agentsRouter.post(
  '/run-cycle',
  optionalAuth,
  tradingOrderRateLimiter.middleware(30, 60000),
  validateBody(RunCycleSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { symbol, language, userDirective, executeIfApproved, accountMode, liveConfirmation } = req.body || {};
      const requestedMode = accountMode || 'paper';

      if (requestedMode === 'live' && executeIfApproved) {
        if (!req.user) {
          return res.status(401).json({
            success: false,
            error: 'Authentication required for live order execution.',
            code: 'AUTH_TOKEN_MISSING',
          });
        }
        if (req.isDemo || req.user.role === 'demo_trader') {
          return res.status(403).json({
            success: false,
            error: 'Demo sessions cannot execute live orders.',
            code: 'DEMO_USER_RESTRICTED',
          });
        }
      }

      const report = await multiAgentSyndicate.runCycle({
        symbol,
        language,
        userDirective,
        executeIfApproved,
        accountMode: requestedMode,
        userId: req.user?.userId,
        isDemoUser: req.isDemo || !req.user,
        liveConfirmation,
      });

      res.json({
        success: true,
        report,
        state: multiAgentSyndicate.getState(),
        timestamp: Date.now(),
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        error: err?.message || 'Failed to execute multi-agent strategy cycle',
      });
    }
  }
);

/**
 * POST /api/v1/agents/approve-cycle
 */
agentsRouter.post(
  '/approve-cycle',
  optionalAuth,
  tradingOrderRateLimiter.middleware(20, 60000),
  validateBody(ApproveCycleSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { cycleId, accountMode, liveConfirmation } = req.body;
    const requestedMode = accountMode || 'paper';

    if (requestedMode === 'live') {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication token is required for live order approval.',
          code: 'AUTH_TOKEN_MISSING',
        });
      }
      if (req.isDemo || req.user.role === 'demo_trader') {
        return res.status(403).json({
          success: false,
          error: 'Demo sessions cannot execute live orders.',
          code: 'DEMO_USER_RESTRICTED',
        });
      }
    }

    const result = await multiAgentSyndicate.approveAndExecuteCycle({
      cycleId,
      accountMode: requestedMode,
      userId: req.user?.userId,
      isDemoUser: req.isDemo || !req.user || req.user?.role === 'demo_trader',
      liveConfirmation,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      state: multiAgentSyndicate.getState(),
      timestamp: Date.now(),
    });
  }
);
