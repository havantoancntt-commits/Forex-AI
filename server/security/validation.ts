import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';

// Trading Order Schema
export const SubmitOrderSchema = z.object({
  idempotencyKey: z.string().min(4).max(128).optional(),
  symbol: z.string().min(3).max(10).toUpperCase(),
  type: z.enum(['BUY', 'SELL']),
  lots: z.number().finite().positive().min(0.01).max(100),
  orderType: z.enum(['MARKET', 'LIMIT', 'STOP']).default('MARKET'),
  price: z.number().finite().positive().optional(),
  stopLoss: z.number().finite().positive().optional(),
  takeProfit: z.number().finite().positive().optional(),
  takeProfit2: z.number().finite().positive().optional(),
  takeProfit3: z.number().finite().positive().optional(),
  trailingStopActive: z.boolean().optional(),
  trailingStopPips: z.number().finite().min(5).max(500).optional(),
  accountMode: z.enum(['paper', 'demo', 'live']).default('paper'),
  accountId: z.string().max(128).optional(),
  strategyName: z.string().max(100).optional(),
  signalId: z.string().max(100).optional(),
  liveConfirmation: z.boolean().optional(),
});

// Close / Modify Position Schema
export const ClosePositionSchema = z.object({
  positionId: z.string().min(1),
  partialLots: z.number().positive().optional(),
  reason: z.string().max(100).optional(),
});

export const ModifyPositionSchema = z.object({
  positionId: z.string().min(1),
  stopLoss: z.number().positive().optional(),
  takeProfit: z.number().positive().optional(),
  takeProfit2: z.number().positive().optional(),
  takeProfit3: z.number().positive().optional(),
  trailingStopActive: z.boolean().optional(),
  trailingStopPips: z.number().min(5).max(500).optional(),
  isBreakEven: z.boolean().optional(),
});

// Risk Settings Schema
export const RiskSettingsSchema = z.object({
  maxDailyLossPercent: z.number().min(0.1).max(20).default(3.0),
  maxTotalDrawdownPercent: z.number().min(1.0).max(50).default(8.0),
  maxRiskPerTradePercent: z.number().min(0.1).max(10).default(1.0),
  maxOpenPositions: z.number().int().min(1).max(50).default(10),
  maxLeverage: z.number().int().min(1).max(500).default(100),
  hardStopLossRequired: z.boolean().default(true),
  blockHighImpactNewsMinutes: z.number().min(0).max(120).default(15),
  enforceRiskRewardMinimum: z.number().min(1.0).max(10.0).default(1.5),
});

// Backtest Config Schema
export const BacktestRequestSchema = z.object({
  strategyId: z.string().min(1).default('smc_liquidity'),
  strategyName: z.string().optional(),
  symbol: z.string().min(3).max(10).toUpperCase().default('EURUSD'),
  timeframe: z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1']).default('H1'),
  initialBalance: z.number().finite().positive().min(100).max(10000000).optional(),
  startingCapital: z.number().finite().positive().min(100).max(10000000).optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
  }).optional(),
  riskPerTrade: z.number().finite().positive().min(0.01).max(10).default(1.0),
  riskPercent: z.number().finite().positive().min(0.01).max(10).optional(),
  spreadPips: z.number().finite().min(0).max(50).default(1.2),
  commissionPerLot: z.number().finite().min(0).max(100).default(7.0),
  slippagePips: z.number().finite().min(0).max(50).default(0.3),
  enableMonteCarlo: z.boolean().default(true),
  enableWalkForward: z.boolean().default(true),
}).transform((data) => ({
  strategyId: data.strategyId || data.strategyName || 'smc_liquidity',
  strategyName: data.strategyName || data.strategyId || 'smc_liquidity',
  symbol: data.symbol,
  timeframe: data.timeframe,
  initialBalance: data.initialBalance || data.startingCapital || 100000,
  startingCapital: data.initialBalance || data.startingCapital || 100000,
  riskPerTrade: data.riskPerTrade || data.riskPercent || 1.0,
  spreadPips: data.spreadPips,
  commissionPerLot: data.commissionPerLot,
  slippagePips: data.slippagePips,
  enableMonteCarlo: data.enableMonteCarlo,
  enableWalkForward: data.enableWalkForward,
  dateRange: data.dateRange,
}));

// Auth / Login Schema
export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2).max(100),
});

// Helper validation middleware
export function validateBody<T>(schema: z.ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const requestId = (req as any).id;
      res.status(400).json({
        error: 'Validation failed: Invalid request parameters',
        code: 'VALIDATION_FAILED',
        details: result.error.format(),
        requestId,
        timestamp: Date.now(),
        status: 400,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}
