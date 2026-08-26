import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';

// Trading Order Schema
export const SubmitOrderSchema = z.object({
  symbol: z.string().min(3).max(10).toUpperCase(),
  type: z.enum(['BUY', 'SELL']),
  lots: z.number().positive().min(0.01).max(100),
  orderType: z.enum(['MARKET', 'LIMIT', 'STOP']).default('MARKET'),
  price: z.number().positive().optional(),
  stopLoss: z.number().positive().optional(),
  takeProfit: z.number().positive().optional(),
  takeProfit2: z.number().positive().optional(),
  takeProfit3: z.number().positive().optional(),
  trailingStopActive: z.boolean().optional(),
  trailingStopPips: z.number().min(5).max(500).optional(),
  accountMode: z.enum(['paper', 'demo', 'live']).default('paper'),
  strategyName: z.string().max(100).optional(),
  signalId: z.string().max(100).optional(),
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
  strategyId: z.string().min(1),
  symbol: z.string().min(3).max(10).toUpperCase(),
  timeframe: z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1']).default('H1'),
  initialBalance: z.number().min(100).max(10000000).default(100000),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
  }).optional(),
  riskPerTrade: z.number().min(0.1).max(10).default(1.0),
  spreadPips: z.number().min(0).max(20).default(1.2),
  commissionPerLot: z.number().min(0).max(20).default(7.0),
  slippagePips: z.number().min(0).max(10).default(0.3),
  enableMonteCarlo: z.boolean().default(true),
});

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
      res.status(400).json({
        error: 'Validation failed',
        details: result.error.format(),
        status: 400,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}
