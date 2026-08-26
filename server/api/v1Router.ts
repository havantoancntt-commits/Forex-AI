import { Router, Request, Response } from 'express';
import { authRouter } from './authRouter';
import { marketRouter } from './marketRouter';
import { tradingRouter } from './tradingRouter';
import { brokerRouter } from './brokerRouter';
import { signalsRouter } from './signalsRouter';
import { systemRouter } from './systemRouter';
import { backtestEngine } from '../domain/backtest/backtestEngine';
import { authenticateUser, requireVipTier } from '../middleware/auth';
import { validateBody, BacktestRequestSchema } from '../security/validation';

export const v1Router = Router();

// Sub-routers
v1Router.use('/auth', authRouter);
v1Router.use('/market', marketRouter);
v1Router.use('/trading', tradingRouter);
v1Router.use('/broker', brokerRouter);
v1Router.use('/signals', signalsRouter);
v1Router.use('/system', systemRouter);

// Backtest Engine Endpoint
v1Router.post(
  '/backtest/run',
  authenticateUser,
  validateBody(BacktestRequestSchema),
  (req: Request, res: Response) => {
    const result = backtestEngine.runBacktest(req.body);
    res.json({ success: true, result, timestamp: Date.now() });
  }
);
