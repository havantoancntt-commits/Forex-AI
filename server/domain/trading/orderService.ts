import { EventEmitter } from 'events';
import { tradingDb, StoredPosition, JournalEntry, AccountState } from '../../infrastructure/database/tradingDb';
import { postgresBridge } from '../../infrastructure/database/pgAdapter';
import { idempotencyRepository } from '../../infrastructure/database/repositories';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { riskEngine, OrderRiskAssessment } from '../risk/riskEngine';
import { brokerManager } from '../broker/brokerAdapter';
import { brokerReconciliationEngine } from '../broker/reconciliationEngine';
import { currencyConversionService } from '../market/currencyConversionService';
import { DataMode } from '../market/types';
import { ProductionTruthPolicy } from '../ProductionTruthPolicy';

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

export type OrderState =
  | 'CREATED'
  | 'VALIDATING'
  | 'RISK_CHECK'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'ACKNOWLEDGED'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'REJECTED'
  | 'CANCEL_PENDING'
  | 'CANCELLED'
  | 'CLOSING'
  | 'CLOSED'
  | 'FAILED';

export interface OrderRequest {
  idempotencyKey?: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  orderType?: 'MARKET' | 'LIMIT' | 'STOP';
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  takeProfit2?: number;
  takeProfit3?: number;
  trailingStopActive?: boolean;
  trailingStopPips?: number;
  accountMode?: 'paper' | 'demo' | 'live';
  strategyName?: string;
  signalId?: string;
  userId?: string;
  accountId?: string;
  isDemoUser?: boolean;
  liveConfirmation?: boolean; // Explicit live trade execution confirmation
}

export interface OrderExecutionResult {
  success: boolean;
  orderId?: string;
  state?: OrderState;
  position?: StoredPosition;
  error?: string;
  rejectionCode?: string;
  riskAssessment?: OrderRiskAssessment;
}

export class InstitutionalOrderService extends EventEmitter {
  private commissionPerLot = 7.0; // $7 standard institutional roundturn commission
  private processedIdempotencyKeys = new Map<string, { result: OrderExecutionResult; timestamp: number }>();

  constructor() {
    super();
    this.startPositionMonitor();
  }

  /**
   * Submit and execute order with full State Machine transitions & strict live execution gates
   */
  public submitOrder(req: OrderRequest): OrderExecutionResult {
    // 0. Idempotency Gate
    if (req.idempotencyKey) {
      const cached = this.processedIdempotencyKeys.get(req.idempotencyKey);
      if (cached && Date.now() - cached.timestamp < 300000) {
        return cached.result;
      }
    }

    const orderId = `ORD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const symbol = req.symbol.toUpperCase();
    const config = PAIR_CONFIGS[symbol];

    if (!config) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: `Unsupported trading symbol: ${symbol}`,
        rejectionCode: 'INVALID_SYMBOL',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    const accountMode = req.accountMode || 'paper';
    const isLive = accountMode === 'live';

    // 1. LIVE EXECUTION GUARD CHECK
    if (isLive) {
      // 1a. User identity verification & no demo/unauthenticated users in live
      if (req.isDemoUser || !req.userId || req.userId === 'USR-DEFAULT-TRADER' || req.accountId === 'ACC-DEFAULT') {
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          state: 'REJECTED',
          error: 'Live Execution Prohibited: Demo or unauthenticated sessions cannot execute live institutional orders.',
          rejectionCode: 'DEMO_USER_PROHIBITED',
        };
        this.cacheIdempotency(req.idempotencyKey, res);
        return res;
      }

      try {
        ProductionTruthPolicy.assertAuthoritativeIdentity(req.userId, req.accountId);
      } catch (err: any) {
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          state: 'REJECTED',
          error: `Live Execution Prohibited: ${err.message}`,
          rejectionCode: 'INVALID_IDENTITY',
        };
        this.cacheIdempotency(req.idempotencyKey, res);
        return res;
      }

      // 1b. Explicit Live Confirmation
      if (req.liveConfirmation !== true) {
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          state: 'REJECTED',
          error: 'Live Execution Requires Explicit Confirmation: Please confirm execution of real-capital live order.',
          rejectionCode: 'LIVE_CONFIRMATION_REQUIRED',
        };
        this.cacheIdempotency(req.idempotencyKey, res);
        return res;
      }

      // 1c. Verified Active Broker Connection
      const hasBroker = brokerManager.hasActiveLiveBroker(req.userId);
      if (!hasBroker) {
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          state: 'REJECTED',
          error: 'Broker Not Connected: Live trading requires an active, verified institutional broker connection.',
          rejectionCode: 'BROKER_NOT_CONNECTED',
        };
        this.cacheIdempotency(req.idempotencyKey, res);
        return res;
      }
    }

    // 1d. Broker Reconciliation Safety Lock Check
    if (req.accountId && brokerReconciliationEngine.isAccountLocked(req.accountId)) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: `SAFETY_LOCK_ENGAGED: Account ${req.accountId} is locked by Broker Reconciliation Engine due to detected state desynchronization. Order execution blocked for financial safety.`,
        rejectionCode: 'RECONCILIATION_LOCK_ENGAGED',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    // 2. Pre-Trade Server-Side Risk Engine Assessment
    const riskCheck = riskEngine.evaluateOrder({
      symbol,
      type: req.type,
      lots: req.lots,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      accountMode: req.accountMode,
      userId: req.userId,
      accountId: req.accountId,
      strategyName: req.strategyName,
    });

    if (!riskCheck.approved) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: riskCheck.rejectionReason || 'Order rejected by Risk Engine',
        rejectionCode: riskCheck.rejectionCode,
        riskAssessment: riskCheck,
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    // 3. Market Pricing & Freshness Check
    const dataMode: DataMode = isLive ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(symbol, dataMode);

    if (!quote || quote.bid <= 0 || quote.ask <= 0) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: `Live market pricing feed is currently unavailable for ${symbol}.`,
        rejectionCode: 'PRICING_FEED_UNAVAILABLE',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    if (isLive && quote.feedStatus !== 'LIVE') {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: `Cannot execute live order: Market data feed is in ${quote.feedStatus} state.`,
        rejectionCode: 'MARKET_FEED_NOT_LIVE',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    // Reject stale quotes (> 10 seconds old in live mode)
    if (isLive && Date.now() - quote.timestamp > 10000) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: 'Market data is stale. Order rejected to protect against slippage.',
        rejectionCode: 'MARKET_DATA_STALE',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    // 4. Execution Price with Standard Slippage
    const baseEntry = req.type === 'BUY' ? quote.ask : quote.bid;
    const slippageUnits = 0.2 / config.pipMultiplier;
    const executionPrice = parseFloat(
      (req.type === 'BUY' ? baseEntry + slippageUnits : baseEntry - slippageUnits).toFixed(config.digits)
    );

    const positionId = `POS-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const initialCommission = parseFloat((-this.commissionPerLot * req.lots).toFixed(2));
    
    if (isProduction() && (!req.userId || req.userId.trim() === '')) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'REJECTED',
        error: 'AUTHENTICATION_REQUIRED: Order execution requires an authenticated user identity in production.',
        rejectionCode: 'AUTHENTICATION_REQUIRED',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    const effectiveUserId = req.userId || 'USR-LOCAL-TEST';
    const effectiveAccountId = req.accountId || (req.userId ? `ACC-${req.userId}` : 'ACC-LOCAL-TEST');

    const newPosition: StoredPosition = {
      id: positionId,
      userId: effectiveUserId,
      accountId: effectiveAccountId,
      symbol,
      type: req.type,
      lots: req.lots,
      openPrice: executionPrice,
      currentPrice: executionPrice,
      stopLoss: req.stopLoss || 0,
      takeProfit: req.takeProfit || 0,
      takeProfit2: req.takeProfit2,
      takeProfit3: req.takeProfit3,
      trailingStopActive: Boolean(req.trailingStopActive),
      trailingStopPips: req.trailingStopPips || 15,
      isBreakEven: false,
      openTime: Date.now(),
      pnl: initialCommission,
      pnlPips: 0,
      pnlPercentage: 0,
      commission: initialCommission,
      swap: 0,
      accountMode: isLive ? 'live' : 'paper',
      signalId: req.signalId,
      strategyName: req.strategyName || 'Institutional Manual Execution',
    };

    // 5. Update Database State (PostgreSQL authoritative execution if active)
    if (isProduction() && !postgresBridge.isPostgresActive()) {
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        state: 'FAILED',
        error: 'DATABASE_UNAVAILABLE: Authoritative PostgreSQL database is not connected in production environment.',
        rejectionCode: 'DATABASE_UNAVAILABLE',
      };
      this.cacheIdempotency(req.idempotencyKey, res);
      return res;
    }

    if (postgresBridge.isPostgresActive() && req.userId) {
      try {
        postgresBridge.withUserTransaction(req.userId, async (client) => {
          // Lock account row
          await client.query(
            'SELECT id, balance FROM trading_accounts WHERE user_id = $1 FOR UPDATE',
            [req.userId]
          );
          // Insert order record
          await client.query(
            `INSERT INTO orders (id, user_id, symbol, side, order_type, lots, price, status, created_at)
             VALUES ($1, $2, $3, $4, 'MARKET', $5, $6, 'FILLED', NOW())`,
            [orderId, req.userId, symbol, req.type, req.lots, executionPrice]
          );
          // Insert position record
          await client.query(
            `INSERT INTO positions (
              id, user_id, symbol, side, lots, entry_price, current_price,
              stop_loss, take_profit, commission, swap, unrealized_pnl, status, open_time
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $6,
              $7, $8, $9, 0, $9, 'OPEN', NOW()
            )`,
            [
              positionId, req.userId, symbol, req.type, req.lots, executionPrice,
              req.stopLoss || null, req.takeProfit || null, initialCommission
            ]
          );
          // Insert audit log
          await client.query(
            `INSERT INTO audit_logs (id, user_id, action, target_type, target_id, level, payload, created_at)
             VALUES (gen_random_uuid(), $1, 'ORDER_EXECUTED', 'ORDER', $2, 'INFO', $3, NOW())`,
            [req.userId, orderId, JSON.stringify({ symbol, lots: req.lots, price: executionPrice, mode: accountMode })]
          );
        });
      } catch (err: any) {
        if (isProduction()) {
          const res: OrderExecutionResult = {
            success: false,
            orderId,
            state: 'FAILED',
            error: `DATABASE_TRANSACTION_FAILED: ${err.message}`,
            rejectionCode: 'DATABASE_TRANSACTION_FAILED',
          };
          this.cacheIdempotency(req.idempotencyKey, res);
          return res;
        }
        console.warn('[PostgreSQL OrderService] Transaction error:', err);
      }
    }

    const currentPositions = tradingDb.getOpenPositions();
    const updatedPositions = [newPosition, ...currentPositions];
    tradingDb.setOpenPositions(updatedPositions);

    this.recalculateAccountState();

    tradingDb.addAuditLog(
      `Khớp lệnh ${req.type} ${req.lots} Lot ${symbol} @ ${executionPrice} [${accountMode.toUpperCase()}]. Commission: $${Math.abs(initialCommission)}.`,
      'info'
    );

    this.emit('order_executed', newPosition);

    const result: OrderExecutionResult = {
      success: true,
      orderId,
      state: 'FILLED',
      position: newPosition,
      riskAssessment: riskCheck,
    };

    this.cacheIdempotency(req.idempotencyKey, result);
    return result;
  }

  private cacheIdempotency(key?: string, result?: OrderExecutionResult) {
    if (key && result) {
      this.processedIdempotencyKeys.set(key, { result, timestamp: Date.now() });
      if (this.processedIdempotencyKeys.size > 2000) {
        const oldestKey = this.processedIdempotencyKeys.keys().next().value;
        if (oldestKey) this.processedIdempotencyKeys.delete(oldestKey);
      }
    }
  }

  /**
   * Close or partially close an open position with strict ownership verification
   */
  public closePosition(
    positionId: string,
    partialLots?: number,
    reason: string = 'Manual Liquidation',
    requestingUserId?: string,
    isAdmin: boolean = false
  ): {
    success: boolean;
    error?: string;
    realizedPnl?: number;
    journalEntry?: JournalEntry;
  } {
    const positions = tradingDb.getOpenPositions();
    const posIndex = positions.findIndex(p => p.id === positionId);

    if (posIndex === -1) {
      return { success: false, error: `Position ${positionId} not found` };
    }

    const pos = positions[posIndex];

    // P0 Financial Security: Strict position ownership verification
    if (requestingUserId && pos.userId && pos.userId !== requestingUserId && !isAdmin) {
      return {
        success: false,
        error: 'FORBIDDEN: Position ownership verification failed. You cannot close a position belonging to another tenant or account.',
      };
    }

    const dataMode: DataMode = pos.accountMode === 'live' ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(pos.symbol, dataMode);
    const config = PAIR_CONFIGS[pos.symbol];

    const currentPrice = quote
      ? pos.type === 'BUY'
        ? quote.bid
        : quote.ask
      : pos.currentPrice;

    const closingLots = partialLots && partialLots > 0 && partialLots < pos.lots ? partialLots : pos.lots;
    const isPartial = closingLots < pos.lots;

    // Calculate Realized PnL with accurate pip value
    const pipDelta =
      pos.type === 'BUY'
        ? (currentPrice - pos.openPrice) * (config?.pipMultiplier || 10000)
        : (pos.openPrice - currentPrice) * (config?.pipMultiplier || 10000);

    const conv = currencyConversionService.getPipValue(pos.symbol, closingLots, 'USD', dataMode);
    const pipVal = conv.pipValue > 0 ? conv.pipValue : marketDataProvider.getPipValueInUSD(pos.symbol, closingLots, dataMode);
    const grossPnl = parseFloat((pipDelta * (pipVal / closingLots) * closingLots).toFixed(2));
    const closingCommission = parseFloat((-this.commissionPerLot * closingLots).toFixed(2));
    const netPnl = parseFloat((grossPnl + closingCommission + pos.swap).toFixed(2));

    const durationMs = Date.now() - pos.openTime;
    const durationMins = Math.floor(durationMs / 60000);
    const durationHours = Math.floor(durationMins / 60);
    const durationFormatted = durationHours > 0 ? `${durationHours}h ${durationMins % 60}m` : `${durationMins}m`;

    const journalEntry: JournalEntry = {
      id: `TRD-${Date.now().toString().slice(-6)}`,
      userId: pos.userId,
      accountId: pos.accountId,
      positionId: pos.id,
      symbol: pos.symbol,
      type: pos.type,
      entryPrice: pos.openPrice,
      exitPrice: currentPrice,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      openTime: pos.openTime,
      closeTime: Date.now(),
      durationMs,
      durationFormatted,
      lots: closingLots,
      commission: closingCommission,
      swap: pos.swap,
      grossPnl,
      pnl: netPnl,
      pnlPips: parseFloat(pipDelta.toFixed(1)),
      pnlPercent: parseFloat(((netPnl / (tradingDb.getAccount().balance || 100000)) * 100).toFixed(2)),
      rMultiple: pos.stopLoss
        ? parseFloat((pipDelta / Math.max(1, Math.abs(pos.openPrice - pos.stopLoss) * (config?.pipMultiplier || 10000))).toFixed(2))
        : 1.0,
      exitReason: isPartial ? `Partial Close (${closingLots} lots) - ${reason}` : reason,
      strategyName: pos.strategyName || 'Institutional Manual Execution',
      marketRegime: quote?.regime || 'Range / Consolidation',
      aiTradeScore: null,
      aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
      aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
      mistakeTags: [],
    };

    // Update PostgreSQL if active
    if (isProduction() && !postgresBridge.isPostgresActive()) {
      return {
        success: false,
        error: 'DATABASE_UNAVAILABLE: Authoritative PostgreSQL database is not connected in production environment.',
      };
    }

    if (postgresBridge.isPostgresActive() && (requestingUserId || pos.userId)) {
      const activeUserId = requestingUserId || pos.userId;
      try {
        postgresBridge.withUserTransaction(activeUserId, async (client) => {
          await client.query('SELECT id FROM positions WHERE id = $1 FOR UPDATE', [positionId]);
          await client.query(
            `INSERT INTO trades (
              id, user_id, symbol, side, lots, entry_price, exit_price,
              realized_pnl, commission, swap, open_time, close_time
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4, $5, $6,
              $7, $8, $9, to_timestamp($10 / 1000.0), NOW()
            )`,
            [
              activeUserId, pos.symbol, pos.type, closingLots, pos.openPrice, currentPrice,
              netPnl, closingCommission, pos.swap, pos.openTime
            ]
          );
          if (isPartial) {
            await client.query('UPDATE positions SET lots = lots - $1 WHERE id = $2', [closingLots, positionId]);
          } else {
            await client.query("UPDATE positions SET status = 'CLOSED' WHERE id = $1", [positionId]);
          }
          await client.query(
            'UPDATE trading_accounts SET balance = balance + $1, daily_pnl = daily_pnl + $1 WHERE user_id = $2',
            [netPnl, activeUserId]
          );
          await client.query(
            `INSERT INTO audit_logs (id, user_id, action, target_type, target_id, level, payload, created_at)
             VALUES (gen_random_uuid(), $1, 'POSITION_CLOSED', 'POSITION', $2, 'INFO', $3, NOW())`,
            [activeUserId, positionId, JSON.stringify({ symbol: pos.symbol, realizedPnl: netPnl, reason })]
          );
        });
      } catch (err: any) {
        if (isProduction()) {
          return {
            success: false,
            error: `DATABASE_TRANSACTION_FAILED: ${err.message}`,
          };
        }
        console.warn('[PostgreSQL OrderService] Transaction error:', err);
      }
    }

    // Update account balance
    const acc = tradingDb.getAccount();
    const newBalance = parseFloat((acc.balance + netPnl).toFixed(2));
    tradingDb.updateAccount({
      balance: newBalance,
      dailyPnl: parseFloat((acc.dailyPnl + netPnl).toFixed(2)),
      dailyPnlPercent: parseFloat((((acc.dailyPnl + netPnl) / 100000) * 100).toFixed(2)),
    });

    // Add to journal
    tradingDb.addJournalEntry(journalEntry);

    if (isPartial) {
      pos.lots = parseFloat((pos.lots - closingLots).toFixed(2));
      tradingDb.setOpenPositions(positions);
    } else {
      positions.splice(posIndex, 1);
      tradingDb.setOpenPositions(positions);
    }

    this.recalculateAccountState();

    tradingDb.addAuditLog(
      `Đóng vị thế ${pos.symbol} ${closingLots} Lot @ ${currentPrice}. PnL: ${netPnl >= 0 ? '+' : ''}$${netPnl} (${reason}).`,
      netPnl >= 0 ? 'success' : 'warning'
    );

    this.emit('position_closed', { position: pos, journalEntry });

    return {
      success: true,
      realizedPnl: netPnl,
      journalEntry,
    };
  }

  /**
   * Scoped liquidation across all positions or specific target with strict authorization
   */
  public liquidateAllPositions(
    reason: string = 'Emergency Liquidation',
    filter?: { userId?: string; accountId?: string; isAdmin?: boolean }
  ): { closedCount: number; realizedPnl: number } {
    const allPositions = [...tradingDb.getOpenPositions()];
    const targetPositions = allPositions.filter(p => {
      if (filter?.isAdmin && !filter?.userId && !filter?.accountId) {
        return true; // Admin global liquidation
      }
      if (filter?.userId && p.userId && p.userId !== filter.userId) {
        return false;
      }
      if (filter?.accountId && p.accountId && p.accountId !== filter.accountId) {
        return false;
      }
      return true;
    });

    let closedCount = 0;
    let totalPnl = 0;

    for (const p of targetPositions) {
      const res = this.closePosition(p.id, undefined, reason, filter?.userId, filter?.isAdmin);
      if (res.success) {
        closedCount++;
        totalPnl += res.realizedPnl || 0;
      }
    }

    return { closedCount, realizedPnl: totalPnl };
  }

  private startPositionMonitor() {
    setInterval(() => {
      this.evaluateActivePositions();
    }, 1000);
  }

  private evaluateActivePositions() {
    const positions = tradingDb.getOpenPositions();
    if (positions.length === 0) return;

    let hasChanges = false;

    for (let i = positions.length - 1; i >= 0; i--) {
      const pos = positions[i];
      const dataMode: DataMode = pos.accountMode === 'live' ? 'LIVE' : 'DEMO';
      const quote = marketDataProvider.getQuote(pos.symbol, dataMode);
      const config = PAIR_CONFIGS[pos.symbol];
      if (!quote || quote.bid <= 0 || !config) continue;

      const currentPrice = pos.type === 'BUY' ? quote.bid : quote.ask;
      pos.currentPrice = currentPrice;

      const pipDelta =
        pos.type === 'BUY'
          ? (currentPrice - pos.openPrice) * config.pipMultiplier
          : (pos.openPrice - currentPrice) * config.pipMultiplier;

      const conv = currencyConversionService.getPipValue(pos.symbol, pos.lots, 'USD', dataMode);
      const pipVal = conv.pipValue > 0 ? conv.pipValue : marketDataProvider.getPipValueInUSD(pos.symbol, pos.lots, dataMode);
      const grossPnl = parseFloat((pipDelta * (pipVal / pos.lots) * pos.lots).toFixed(2));
      pos.pnl = parseFloat((grossPnl + pos.commission + pos.swap).toFixed(2));
      pos.pnlPips = parseFloat(pipDelta.toFixed(1));
      pos.pnlPercentage = parseFloat(((pos.pnl / 100000) * 100).toFixed(2));

      // Check Stop Loss
      if (pos.stopLoss > 0) {
        const slHit = pos.type === 'BUY' ? currentPrice <= pos.stopLoss : currentPrice >= pos.stopLoss;
        if (slHit) {
          this.closePosition(pos.id, undefined, 'Stop Loss (SL) Triggered');
          hasChanges = true;
          continue;
        }
      }

      // Check Take Profit
      if (pos.takeProfit > 0) {
        const tpHit = pos.type === 'BUY' ? currentPrice >= pos.takeProfit : currentPrice <= pos.takeProfit;
        if (tpHit) {
          this.closePosition(pos.id, undefined, 'Take Profit (TP) Triggered');
          hasChanges = true;
          continue;
        }
      }

      hasChanges = true;
    }

    if (hasChanges) {
      this.recalculateAccountState();
    }
  }

  private recalculateAccountState() {
    const positions = tradingDb.getOpenPositions();
    const acc = tradingDb.getAccount();
    const risk = tradingDb.getRiskSettings();

    let totalFloatingPnl = 0;
    let totalMarginUsed = 0;

    for (const p of positions) {
      totalFloatingPnl += p.pnl;
      const mode: DataMode = p.accountMode === 'live' ? 'LIVE' : 'DEMO';
      totalMarginUsed += marketDataProvider.calculateMargin(p.symbol, p.lots, risk.maxLeverage, mode);
    }

    const equity = parseFloat((acc.balance + totalFloatingPnl).toFixed(2));
    const freeMargin = parseFloat((equity - totalMarginUsed).toFixed(2));
    const marginLevel = totalMarginUsed > 0 ? parseFloat(((equity / totalMarginUsed) * 100).toFixed(2)) : 0;

    tradingDb.updateAccount({
      floatingPnl: parseFloat(totalFloatingPnl.toFixed(2)),
      equity,
      margin: parseFloat(totalMarginUsed.toFixed(2)),
      freeMargin,
      marginLevel,
    });
  }
}

export const orderService = new InstitutionalOrderService();

