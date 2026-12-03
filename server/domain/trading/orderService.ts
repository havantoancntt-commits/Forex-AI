import { EventEmitter } from 'events';
import crypto from 'crypto';
import { tradingDb, StoredPosition, JournalEntry, AccountState } from '../../infrastructure/database/tradingDb';
import { postgresBridge } from '../../infrastructure/database/pgAdapter';
import { idempotencyRepository, executionAttemptRepository, isValidUuid } from '../../infrastructure/database/repositories';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { riskEngine, OrderRiskAssessment } from '../risk/riskEngine';
import { brokerManager } from '../broker/brokerAdapter';
import { brokerReconciliationEngine } from '../broker/reconciliationEngine';
import { currencyConversionService } from '../market/currencyConversionService';
import { DataMode } from '../market/types';
import { ProductionTruthPolicy } from '../ProductionTruthPolicy';
import { OrderState, OrderStateMachine } from './orderStateMachine';

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

function generateUuid(): string {
  return crypto.randomUUID();
}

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

export type CanonicalExecutionStatus =
  | 'ORDER_SUBMITTED'
  | 'ORDER_ACCEPTED'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'UNKNOWN_EXECUTION_STATE'
  | 'PENDING_RECONCILIATION';

export interface OrderRecord {
  orderId: string;
  orderReference: string;
  idempotencyKey?: string;
  userId: string;
  accountId: string;
  accountMode: 'paper' | 'demo' | 'live';
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  filledLots: number;
  requestedPrice?: number;
  executionPrice?: number;
  brokerOrderId?: string;
  brokerExecutionId?: string;
  state: OrderState;
  executionStatus: CanonicalExecutionStatus;
  positionId?: string;
  error?: string;
  rejectionCode?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OrderExecutionResult {
  success: boolean;
  orderId?: string;
  orderReference?: string;
  idempotencyKey?: string;
  state?: OrderState;
  executionStatus?: CanonicalExecutionStatus;
  brokerOrderId?: string;
  brokerExecutionId?: string;
  filledLots?: number;
  executionPrice?: number;
  position?: StoredPosition;
  error?: string;
  rejectionCode?: string;
  riskAssessment?: OrderRiskAssessment;
  snapshotVersion?: number;
}

export class InstitutionalOrderService extends EventEmitter {
  private commissionPerLot = 7.0; // $7 standard institutional roundturn commission
  private closingPositionIds = new Set<string>();
  private ordersById = new Map<string, OrderRecord>();
  private ordersByIdempotencyKey = new Map<string, OrderRecord>();
  private ordersByReference = new Map<string, OrderRecord>();
  private readonly MAX_ORDER_RECORDS = 5000;
  private snapshotVersion = 1;

  constructor() {
    super();
    brokerReconciliationEngine.registerOrderInspector({
      getPendingOrdersForAccount: (accountId: string) => {
        const items = [];
        for (const rec of this.ordersById.values()) {
          if (
            rec.accountId === accountId &&
            (rec.state === 'UNKNOWN' ||
              rec.state === 'PENDING_RECONCILIATION' ||
              rec.executionStatus === 'UNKNOWN_EXECUTION_STATE' ||
              rec.executionStatus === 'PENDING_RECONCILIATION')
          ) {
            items.push({
              orderId: rec.orderId,
              idempotencyKey: rec.idempotencyKey,
              accountId: rec.accountId,
              symbol: rec.symbol,
              side: rec.type,
              lots: rec.lots,
              brokerOrderId: rec.brokerOrderId,
              executionStatus: rec.executionStatus,
            });
          }
        }
        return items;
      },
    });
    this.startPositionMonitor();
  }

  public getSnapshotVersion(): number {
    return this.snapshotVersion;
  }

  public bumpSnapshotVersion(): number {
    this.snapshotVersion += 1;
    return this.snapshotVersion;
  }

  private saveOrderRecord(record: OrderRecord): OrderRecord {
    record.updatedAt = Date.now();
    this.ordersById.set(record.orderId, record);
    this.ordersByReference.set(record.orderReference, record);
    if (record.idempotencyKey) {
      this.ordersByIdempotencyKey.set(record.idempotencyKey, record);
    }
    while (this.ordersById.size > this.MAX_ORDER_RECORDS) {
      const oldestKey = this.ordersById.keys().next().value;
      if (!oldestKey) break;
      const oldest = this.ordersById.get(oldestKey);
      this.ordersById.delete(oldestKey);
      if (oldest) {
        this.ordersByReference.delete(oldest.orderReference);
        if (oldest.idempotencyKey) {
          this.ordersByIdempotencyKey.delete(oldest.idempotencyKey);
        }
      }
    }
    return record;
  }

  /**
   * Submit and execute order with full State Machine transitions, persistent idempotency & PostgreSQL atomic transaction
   */
  public async submitOrder(req: OrderRequest): Promise<OrderExecutionResult> {
    const orderId = generateUuid();
    const orderReference = `ORD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const symbol = req.symbol ? req.symbol.toUpperCase().trim() : '';
    const config = PAIR_CONFIGS[symbol];

    const accountMode = req.accountMode || 'paper';
    const isLive = accountMode === 'live';
    const effectiveUserId = req.userId || 'USR-LOCAL-TEST';
    const effectiveAccountId = req.accountId || (req.userId ? `ACC-${req.userId}` : 'ACC-LOCAL-TEST');

    let orderState: OrderState = 'CREATED';
    const orderRecord: OrderRecord = {
      orderId,
      orderReference,
      idempotencyKey: req.idempotencyKey,
      userId: effectiveUserId,
      accountId: effectiveAccountId,
      accountMode,
      symbol: symbol || 'UNKNOWN',
      type: req.type,
      lots: Number(req.lots || 0),
      filledLots: 0,
      requestedPrice: req.price,
      state: 'CREATED',
      executionStatus: 'ORDER_SUBMITTED',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const transitionState = (next: OrderState, reason?: string, execStatus?: CanonicalExecutionStatus) => {
      OrderStateMachine.validateTransition(orderState, next, effectiveUserId, reason);
      orderState = next;
      orderRecord.state = next;
      if (execStatus) {
        orderRecord.executionStatus = execStatus;
      } else if (next === 'REJECTED' || next === 'FAILED') {
        orderRecord.executionStatus = 'REJECTED';
      } else if (next === 'CANCELLED') {
        orderRecord.executionStatus = 'CANCELLED';
      } else if (next === 'FILLED') {
        orderRecord.executionStatus = 'FILLED';
      } else if (next === 'PARTIALLY_FILLED') {
        orderRecord.executionStatus = 'PARTIALLY_FILLED';
      } else if (next === 'ACKNOWLEDGED') {
        orderRecord.executionStatus = 'ORDER_ACCEPTED';
      } else if (next === 'SUBMITTING' || next === 'SUBMITTED') {
        orderRecord.executionStatus = 'ORDER_SUBMITTED';
      } else if (next === 'UNKNOWN') {
        orderRecord.executionStatus = 'UNKNOWN_EXECUTION_STATE';
      } else if (next === 'PENDING_RECONCILIATION') {
        orderRecord.executionStatus = 'PENDING_RECONCILIATION';
      }
    };

    // 0. Persistent Idempotency Check & Reserve
    if (req.idempotencyKey) {
      const idempCheck = await idempotencyRepository.checkAndReserve(
        req.idempotencyKey,
        'SUBMIT_ORDER',
        effectiveUserId,
        effectiveAccountId,
        req
      );

      if (idempCheck.isDuplicate) {
        if (idempCheck.status === 'COMPLETED' && idempCheck.response) {
          return idempCheck.response;
        }
        if (idempCheck.status === 'PENDING_RECONCILIATION') {
          const existingRec = this.ordersByIdempotencyKey.get(req.idempotencyKey);
          return {
            success: false,
            orderId: existingRec?.orderId || orderId,
            orderReference: existingRec?.orderReference || orderReference,
            idempotencyKey: req.idempotencyKey,
            state: 'PENDING_RECONCILIATION',
            executionStatus: existingRec?.executionStatus || 'UNKNOWN_EXECUTION_STATE',
            error: idempCheck.error || 'RECONCILIATION_IN_PROGRESS: Order execution outcome unknown and awaiting broker reconciliation.',
            rejectionCode: 'PENDING_RECONCILIATION',
          };
        }
        return {
          success: false,
          orderId,
          orderReference,
          idempotencyKey: req.idempotencyKey,
          state: 'REJECTED',
          executionStatus: 'REJECTED',
          error: idempCheck.error || 'Idempotent request conflict or duplicate in progress.',
          rejectionCode: idempCheck.error?.includes('CONFLICT') ? 'IDEMPOTENCY_CONFLICT' : 'CONCURRENT_REQUEST_IN_PROGRESS',
        };
      }
    }

    this.saveOrderRecord(orderRecord);
    transitionState('VALIDATING', 'Validating symbol, lots & live authorization');

    if (!symbol || !config) {
      transitionState('REJECTED', `Unsupported trading symbol: ${symbol || 'UNDEFINED'}`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: `Unsupported trading symbol: ${symbol || 'UNDEFINED'}`,
        rejectionCode: 'INVALID_SYMBOL',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    if (typeof req.lots !== 'number' || !Number.isFinite(req.lots) || req.lots <= 0) {
      transitionState('REJECTED', `Invalid lot size: ${req.lots}`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: `Invalid lot size: ${req.lots}. Lots must be a positive number.`,
        rejectionCode: 'INVALID_LOT_SIZE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    if (req.lots < config.minLot || req.lots > config.maxLot) {
      transitionState('REJECTED', `Lot size ${req.lots} out of bounds [${config.minLot}, ${config.maxLot}]`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: `Lot size ${req.lots} for ${symbol} must be between ${config.minLot} and ${config.maxLot}.`,
        rejectionCode: 'INVALID_VOLUME',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    const stepsFromMin = (req.lots - config.minLot) / config.lotStep;
    if (Math.abs(stepsFromMin - Math.round(stepsFromMin)) > 1e-4) {
      transitionState('REJECTED', `Invalid lot step ${req.lots} for step ${config.lotStep}`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: `Lot size ${req.lots} for ${symbol} must increment in steps of ${config.lotStep}.`,
        rejectionCode: 'INVALID_LOT_STEP',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    const effectiveOrderType = req.orderType || 'MARKET';
    if (effectiveOrderType !== 'MARKET') {
      transitionState('REJECTED', `Order type ${effectiveOrderType} pending engine unsupported`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: `Order type '${effectiveOrderType}' is not enabled yet because a live pending limit/stop order book is not connected. Use MARKET execution.`,
        rejectionCode: 'UNSUPPORTED_ORDER_TYPE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // 1. LIVE EXECUTION GUARD CHECK
    if (isLive) {
      // 1a. User identity verification & no demo/unauthenticated users in live
      if (req.isDemoUser || !req.userId || req.userId === 'USR-DEFAULT-TRADER' || req.accountId === 'ACC-DEFAULT') {
        transitionState('REJECTED', 'Demo or unauthenticated session blocked from live execution');
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          orderReference,
          state: 'REJECTED',
          error: 'Live Execution Prohibited: Demo or unauthenticated sessions cannot execute live institutional orders.',
          rejectionCode: 'DEMO_USER_PROHIBITED',
        };
        this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
        if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
        return res;
      }

      try {
        ProductionTruthPolicy.assertAuthoritativeIdentity(req.userId, req.accountId);
      } catch (err: any) {
        transitionState('REJECTED', err.message);
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          orderReference,
          state: 'REJECTED',
          error: `Live Execution Prohibited: ${err.message}`,
          rejectionCode: 'INVALID_IDENTITY',
        };
        this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
        if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
        return res;
      }

      // 1b. Explicit Live Confirmation
      if (req.liveConfirmation !== true) {
        transitionState('REJECTED', 'Live confirmation required');
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          orderReference,
          state: 'REJECTED',
          error: 'Live Execution Requires Explicit Confirmation: Please confirm execution of real-capital live order.',
          rejectionCode: 'LIVE_CONFIRMATION_REQUIRED',
        };
        this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
        if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
        return res;
      }

      // 1c. Verified Active Broker Connection
      const hasBroker = brokerManager.hasActiveLiveBroker(req.userId);
      if (!hasBroker) {
        transitionState('REJECTED', 'Broker not connected');
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          orderReference,
          state: 'REJECTED',
          error: 'Broker Not Connected: Live trading requires an active, verified institutional broker connection.',
          rejectionCode: 'BROKER_NOT_CONNECTED',
        };
        this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
        if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
        return res;
      }
    }

    // 1d. Broker Reconciliation Safety Lock Check
    if (req.accountId && brokerReconciliationEngine.isAccountLocked(req.accountId)) {
      transitionState('REJECTED', 'Reconciliation safety lock engaged');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: 'REJECTED',
        error: `SAFETY_LOCK_ENGAGED: Account ${req.accountId} is locked by Broker Reconciliation Engine due to detected state desynchronization. Order execution blocked for financial safety.`,
        rejectionCode: 'RECONCILIATION_LOCK_ENGAGED',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // 2. Pre-Trade Server-Side Risk Engine Assessment
    transitionState('RISK_CHECK', 'Evaluating Risk Guardian limits');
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
      transitionState('REJECTED', riskCheck.rejectionReason || 'Rejected by Risk Engine');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: orderState,
        error: riskCheck.rejectionReason || 'Order rejected by Risk Engine',
        rejectionCode: riskCheck.rejectionCode,
        riskAssessment: riskCheck,
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // 3. Market Pricing, Authoritative Source & Freshness Check
    const dataMode: DataMode = isLive ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(symbol, dataMode);

    if (!quote || quote.bid <= 0 || quote.ask <= 0) {
      transitionState('REJECTED', 'Pricing feed unavailable');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        idempotencyKey: req.idempotencyKey,
        state: 'REJECTED',
        executionStatus: 'REJECTED',
        error: `Live market pricing feed is currently unavailable for ${symbol}.`,
        rejectionCode: 'PRICING_FEED_UNAVAILABLE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    if (
      isLive &&
      (quote.sourceClassification === 'AGGREGATED_REFERENCE' ||
        quote.isSyntheticSpread ||
        !quote.isAuthoritativeExecutionPrice)
    ) {
      transitionState('REJECTED', 'Non-authoritative aggregated reference pricing blocked for live execution');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        idempotencyKey: req.idempotencyKey,
        state: 'REJECTED',
        executionStatus: 'REJECTED',
        error: `NON_AUTHORITATIVE_QUOTE: Live execution blocked for ${symbol}. Source '${quote.sourceClassification}' (${quote.dataSource || quote.provider}) provides aggregated reference pricing with synthetic spread, not an authoritative broker Bid/Ask quote.`,
        rejectionCode: 'NON_AUTHORITATIVE_QUOTE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    if (isLive && quote.feedStatus !== 'LIVE') {
      transitionState('REJECTED', `Market feed in ${quote.feedStatus} state`);
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        idempotencyKey: req.idempotencyKey,
        state: 'REJECTED',
        executionStatus: 'REJECTED',
        error: `Cannot execute live order: Market data feed is in ${quote.feedStatus} state.`,
        rejectionCode: 'MARKET_FEED_NOT_LIVE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // Reject stale quotes (> 10 seconds old in live mode)
    const quoteAgeMs = Date.now() - (quote.receivedAt || quote.timestamp);
    if (isLive && quoteAgeMs > 10000) {
      transitionState('REJECTED', 'Market data stale');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        idempotencyKey: req.idempotencyKey,
        state: 'REJECTED',
        executionStatus: 'REJECTED',
        error: 'Market data is stale. Order rejected to protect against slippage.',
        rejectionCode: 'MARKET_DATA_STALE',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // 4. Execution Price with Standard Institutional Slippage
    const baseEntry = req.type === 'BUY' ? quote.ask : quote.bid;
    const slippageUnits = 0.2 / config.pipMultiplier;
    const executionPrice = parseFloat(
      (req.type === 'BUY' ? baseEntry + slippageUnits : baseEntry - slippageUnits).toFixed(config.digits)
    );

    const positionId = generateUuid();

    if (isProduction() && (!req.userId || req.userId.trim() === '')) {
      transitionState('REJECTED', 'Authentication required in production');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: 'REJECTED',
        error: 'AUTHENTICATION_REQUIRED: Order execution requires an authenticated user identity in production.',
        rejectionCode: 'AUTHENTICATION_REQUIRED',
      };
      this.saveOrderRecord({ ...orderRecord, state: 'REJECTED', executionStatus: 'REJECTED', error: res.error, rejectionCode: res.rejectionCode });
      if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
      return res;
    }

    // 5. Durable Execution Attempt & Broker Execution (if Live)
    transitionState('SUBMITTING', 'Dispatching durable execution attempt');
    const attemptKey = req.idempotencyKey || orderReference;
    let attemptId: string | null = null;
    if (isLive || postgresBridge.isPostgresActive()) {
      attemptId = await executionAttemptRepository.createAttempt({
        orderId,
        idempotencyKey: attemptKey,
        userId: req.userId,
        accountId: effectiveAccountId,
        symbol,
        side: req.type,
        lots: req.lots,
      });
    }

    let brokerOrderId: string | undefined = undefined;
    let brokerExecutionId: string | undefined = undefined;
    let effectiveFillPrice = executionPrice;
    let effectiveFilledLots = req.lots;

    if (isLive && req.userId) {
      try {
        const brokerExec = await brokerManager.executeOrder({
          symbol,
          type: req.type,
          lots: req.lots,
          price: executionPrice,
          stopLoss: req.stopLoss,
          takeProfit: req.takeProfit,
          userId: req.userId,
        });

        if (!brokerExec.success) {
          const isUnknownOutcome =
            brokerExec.error?.includes('TIMEOUT') ||
            brokerExec.error?.includes('NETWORK') ||
            brokerExec.error?.includes('UNKNOWN') ||
            brokerExec.error?.includes('UNAVAILABLE');

          if (isUnknownOutcome) {
            transitionState('SUBMITTED', 'Sent to broker; outcome uncertain', 'ORDER_SUBMITTED');
            transitionState('UNKNOWN', brokerExec.error, 'UNKNOWN_EXECUTION_STATE');
            transitionState('PENDING_RECONCILIATION', 'Queued for reconciliation', 'UNKNOWN_EXECUTION_STATE');
            this.saveOrderRecord({
              ...orderRecord,
              brokerOrderId: brokerExec.brokerOrderId,
              error: brokerExec.error,
              rejectionCode: 'PENDING_RECONCILIATION',
            });
            if (attemptId) {
              await executionAttemptRepository.updateAttempt(attemptId, {
                status: 'PENDING_RECONCILIATION',
                brokerOrderId: brokerExec.brokerOrderId,
                errorMessage: brokerExec.error,
              });
            }
            brokerReconciliationEngine.scheduleReconciliation(effectiveAccountId, orderId);
            const res: OrderExecutionResult = {
              success: false,
              orderId,
              orderReference,
              idempotencyKey: req.idempotencyKey,
              state: 'PENDING_RECONCILIATION',
              executionStatus: 'UNKNOWN_EXECUTION_STATE',
              brokerOrderId: brokerExec.brokerOrderId,
              error: `BROKER_UNKNOWN_STATE: ${brokerExec.error}. Order placed in reconciliation queue; refusing blind retry.`,
              rejectionCode: 'PENDING_RECONCILIATION',
            };
            if (req.idempotencyKey) await idempotencyRepository.markPendingReconciliation(req.idempotencyKey, res);
            return res;
          }

          transitionState('REJECTED', brokerExec.error, 'REJECTED');
          this.saveOrderRecord({
            ...orderRecord,
            error: brokerExec.error,
            rejectionCode: 'BROKER_REJECTED',
          });
          if (attemptId) {
            await executionAttemptRepository.updateAttempt(attemptId, {
              status: 'REJECTED',
              errorMessage: brokerExec.error,
            });
          }
          const res: OrderExecutionResult = {
            success: false,
            orderId,
            orderReference,
            idempotencyKey: req.idempotencyKey,
            state: 'REJECTED',
            executionStatus: 'REJECTED',
            error: `Broker execution rejected: ${brokerExec.error}`,
            rejectionCode: 'BROKER_REJECTED',
          };
          if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
          return res;
        }

        brokerOrderId = brokerExec.brokerOrderId;
        brokerExecutionId = brokerExec.brokerExecutionId;
        effectiveFillPrice = Number(brokerExec.fillPrice ?? executionPrice);
        effectiveFilledLots = Number(brokerExec.filledLots ?? req.lots);

        try {
          ProductionTruthPolicy.assertLiveExecutionEvidence(
            {
              brokerOrderId,
              brokerExecutionId,
              actualFillPrice: effectiveFillPrice,
              filledLots: effectiveFilledLots,
            },
            true
          );
        } catch (evidenceErr: any) {
          transitionState('SUBMITTED', 'Sent to broker; execution evidence incomplete', 'ORDER_SUBMITTED');
          transitionState('UNKNOWN', evidenceErr.message, 'UNKNOWN_EXECUTION_STATE');
          transitionState('PENDING_RECONCILIATION', 'Broker fill verification missing; queued for reconciliation', 'PENDING_RECONCILIATION');
          this.saveOrderRecord({
            ...orderRecord,
            brokerOrderId,
            brokerExecutionId,
            error: evidenceErr.message,
            rejectionCode: 'EXECUTION_EVIDENCE_INCOMPLETE',
          });
          brokerReconciliationEngine.scheduleReconciliation(effectiveAccountId, orderId);
          const res: OrderExecutionResult = {
            success: false,
            orderId,
            orderReference,
            idempotencyKey: req.idempotencyKey,
            state: 'PENDING_RECONCILIATION',
            executionStatus: 'UNKNOWN_EXECUTION_STATE',
            brokerOrderId,
            error: `${evidenceErr.message}. Order placed in reconciliation verification.`,
            rejectionCode: 'PENDING_RECONCILIATION',
          };
          if (req.idempotencyKey) await idempotencyRepository.markPendingReconciliation(req.idempotencyKey, res);
          return res;
        }

        transitionState('SUBMITTED', 'Broker accepted order', 'ORDER_SUBMITTED');
        if (attemptId) {
          await executionAttemptRepository.updateAttempt(attemptId, {
            status: 'FILLED',
            brokerOrderId,
          });
        }
      } catch (err: any) {
        transitionState('SUBMITTED', 'Broker call interrupted', 'ORDER_SUBMITTED');
        transitionState('UNKNOWN', err.message, 'UNKNOWN_EXECUTION_STATE');
        transitionState('PENDING_RECONCILIATION', 'Exception during broker execution', 'UNKNOWN_EXECUTION_STATE');
        this.saveOrderRecord({
          ...orderRecord,
          error: err.message,
          rejectionCode: 'PENDING_RECONCILIATION',
        });
        if (attemptId) {
          await executionAttemptRepository.updateAttempt(attemptId, {
            status: 'PENDING_RECONCILIATION',
            errorMessage: err.message,
          });
        }
        brokerReconciliationEngine.scheduleReconciliation(effectiveAccountId, orderId);
        const res: OrderExecutionResult = {
          success: false,
          orderId,
          orderReference,
          idempotencyKey: req.idempotencyKey,
          state: 'PENDING_RECONCILIATION',
          executionStatus: 'UNKNOWN_EXECUTION_STATE',
          error: `BROKER_ERROR: ${err.message}. Order transition to PENDING_RECONCILIATION for state audit.`,
          rejectionCode: 'PENDING_RECONCILIATION',
        };
        if (req.idempotencyKey) await idempotencyRepository.markPendingReconciliation(req.idempotencyKey, res);
        return res;
      }
    } else {
      transitionState('SUBMITTED', 'Paper/Demo execution submitted', 'ORDER_SUBMITTED');
      if (attemptId) {
        await executionAttemptRepository.updateAttempt(attemptId, {
          status: 'FILLED',
          brokerOrderId: orderReference,
        });
      }
    }
    transitionState('ACKNOWLEDGED', 'Execution acknowledged', 'ORDER_ACCEPTED');

    const initialCommission = parseFloat((-this.commissionPerLot * effectiveFilledLots).toFixed(2));

    const newPosition: StoredPosition = {
      id: positionId,
      userId: effectiveUserId,
      accountId: effectiveAccountId,
      symbol,
      type: req.type,
      lots: effectiveFilledLots,
      openPrice: effectiveFillPrice,
      currentPrice: effectiveFillPrice,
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

    // 6. PostgreSQL Authoritative Atomic Transaction
    if (isProduction() && !postgresBridge.isPostgresActive()) {
      const nextState: OrderState = isLive && brokerOrderId ? 'PENDING_RECONCILIATION' : 'FAILED';
      transitionState(nextState, 'Authoritative database unavailable');
      const res: OrderExecutionResult = {
        success: false,
        orderId,
        orderReference,
        state: nextState,
        error: 'DATABASE_UNAVAILABLE: Authoritative PostgreSQL database is not connected in production environment.',
        rejectionCode: nextState === 'PENDING_RECONCILIATION' ? 'PENDING_RECONCILIATION' : 'DATABASE_UNAVAILABLE',
      };
      if (req.idempotencyKey) {
        if (nextState === 'PENDING_RECONCILIATION') {
          await idempotencyRepository.markPendingReconciliation(req.idempotencyKey, res);
        } else {
          await idempotencyRepository.fail(req.idempotencyKey, res.error);
        }
      }
      return res;
    }

    if (postgresBridge.isPostgresActive() && req.userId && isValidUuid(req.userId)) {
      try {
        await postgresBridge.withUserTransaction(req.userId, async (client) => {
          // Lock account row for update, or resolve/provision UUID trading_account
          const accRes = await client.query(
            isValidUuid(req.accountId)
              ? 'SELECT id, balance, equity, margin, free_margin FROM trading_accounts WHERE id = $1 AND user_id = $2 FOR UPDATE'
              : 'SELECT id, balance, equity, margin, free_margin FROM trading_accounts WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1 FOR UPDATE',
            isValidUuid(req.accountId) ? [req.accountId, req.userId] : [req.userId]
          );
          let dbTradingAccountId: string;
          if (accRes.rows.length > 0) {
            dbTradingAccountId = accRes.rows[0].id;
          } else if (isProduction()) {
            throw new Error(`ACCOUNT_NOT_FOUND: No trading account exists for user ${req.userId}`);
          } else {
            dbTradingAccountId = generateUuid();
            await client.query(
              `INSERT INTO trading_accounts (id, user_id, account_type, balance, equity, margin, free_margin, margin_level_percent, leverage, daily_pnl, currency)
               VALUES ($1, $2, $3, 100000.00, 100000.00, 0.00, 100000.00, 0.00, 100, 0.00, 'USD')
               ON CONFLICT DO NOTHING`,
              [dbTradingAccountId, req.userId, isLive ? 'LIVE' : 'PAPER']
            );
          }

          // Insert order record with strict UUID, idempotency key, and authoritative fill values
          await client.query(
            `INSERT INTO orders (
              id, idempotency_key, user_id, trading_account_id, symbol, side, order_type,
              lots, requested_price, execution_price, filled_lots, status, broker_order_id, created_at, updated_at
            ) VALUES (
              $1, $2, $3, $4, $5, $6, 'MARKET',
              $7, $8, $9, $10, 'FILLED', $11, NOW(), NOW()
            )`,
            [
              orderId,
              req.idempotencyKey || `IDEMP-${orderId}`,
              req.userId,
              dbTradingAccountId,
              symbol,
              req.type,
              req.lots,
              executionPrice,
              effectiveFillPrice,
              effectiveFilledLots,
              brokerOrderId || null,
            ]
          );

          // Insert position record matching PostgreSQL schema with authoritative fill values
          await client.query(
            `INSERT INTO positions (
              id, user_id, trading_account_id, order_id, symbol, side, lots,
              open_price, current_price, stop_loss, take_profit, take_profit_2, take_profit_3,
              trailing_stop_active, trailing_stop_pips, is_break_even, floating_pnl, pnl_pips,
              commission, swap, status, strategy_name, signal_id, open_time, updated_at
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7,
              $8, $8, $9, $10, $11, $12,
              $13, $14, false, $15, 0.0,
              $16, 0.0, 'OPEN', $17, $18, NOW(), NOW()
            )`,
            [
              positionId,
              req.userId,
              dbTradingAccountId,
              orderId,
              symbol,
              req.type,
              effectiveFilledLots,
              effectiveFillPrice,
              req.stopLoss || null,
              req.takeProfit || null,
              req.takeProfit2 || null,
              req.takeProfit3 || null,
              Boolean(req.trailingStopActive),
              req.trailingStopPips || 15,
              initialCommission,
              initialCommission,
              req.strategyName || 'Institutional Manual Execution',
              req.signalId || null,
            ]
          );

          // Insert audit log
          await client.query(
            `INSERT INTO audit_logs (id, user_id, action, target_type, target_id, level, payload, created_at)
             VALUES (gen_random_uuid(), $1, 'ORDER_EXECUTED', 'ORDER', $2, 'INFO', $3, NOW())`,
            [req.userId, orderId, JSON.stringify({ symbol, lots: effectiveFilledLots, price: effectiveFillPrice, mode: accountMode })]
          );
        });
      } catch (err: any) {
        if (isProduction()) {
          if (isLive && brokerOrderId) {
            transitionState('PENDING_RECONCILIATION', `DB write failed after broker fill: ${err.message}`);
            brokerReconciliationEngine.scheduleReconciliation(effectiveAccountId, orderId);
            const res: OrderExecutionResult = {
              success: false,
              orderId,
              orderReference,
              state: 'PENDING_RECONCILIATION',
              error: `DATABASE_DESYNC_RECONCILING: ${err.message}`,
              rejectionCode: 'PENDING_RECONCILIATION',
            };
            if (req.idempotencyKey) await idempotencyRepository.markPendingReconciliation(req.idempotencyKey, res);
            return res;
          }
          transitionState('FAILED', `DB transaction failed: ${err.message}`);
          const res: OrderExecutionResult = {
            success: false,
            orderId,
            orderReference,
            state: 'FAILED',
            error: `DATABASE_TRANSACTION_FAILED: ${err.message}`,
            rejectionCode: 'DATABASE_TRANSACTION_FAILED',
          };
          if (req.idempotencyKey) await idempotencyRepository.fail(req.idempotencyKey, res.error);
          return res;
        }
        console.warn('[PostgreSQL OrderService] Transaction error:', err);
      }
    }

    transitionState('FILLED', 'Position persisted & opened', 'FILLED');
    const snapshotVersion = this.bumpSnapshotVersion();

    // 7. Update Local Projection / In-Memory State AFTER DB Success
    const currentPositions = tradingDb.getOpenPositions();
    const updatedPositions = [newPosition, ...currentPositions];
    tradingDb.setOpenPositions(updatedPositions);

    this.recalculateAccountState();

    this.saveOrderRecord({
      ...orderRecord,
      filledLots: effectiveFilledLots,
      executionPrice: effectiveFillPrice,
      brokerOrderId,
      brokerExecutionId,
      positionId: newPosition.id,
      state: 'FILLED',
      executionStatus: 'FILLED',
    });

    tradingDb.addAuditLog(
      `Khớp lệnh ${req.type} ${req.lots} Lot ${symbol} @ ${effectiveFillPrice} [${accountMode.toUpperCase()}]. Commission: $${Math.abs(initialCommission)}.`,
      'info'
    );

    this.emit('order_executed', newPosition);

    const result: OrderExecutionResult = {
      success: true,
      orderId,
      orderReference,
      idempotencyKey: req.idempotencyKey,
      state: orderState,
      executionStatus: 'FILLED',
      brokerOrderId,
      brokerExecutionId,
      filledLots: effectiveFilledLots,
      executionPrice: effectiveFillPrice,
      position: newPosition,
      riskAssessment: riskCheck,
      snapshotVersion,
    };

    if (req.idempotencyKey) {
      await idempotencyRepository.complete(req.idempotencyKey, result);
    }

    return result;
  }

  /**
   * Close or partially close an open position with strict ownership verification and atomic DB settlement
   */
  public async closePosition(
    positionId: string,
    partialLots?: number,
    reason: string = 'Manual Liquidation',
    requestingUserId?: string,
    isAdmin: boolean = false
  ): Promise<{
    success: boolean;
    error?: string;
    realizedPnl?: number;
    journalEntry?: JournalEntry;
  }> {
    if (this.closingPositionIds.has(positionId)) {
      return { success: false, error: `Position ${positionId} close already in progress` };
    }
    this.closingPositionIds.add(positionId);
    try {
      const positions = tradingDb.getOpenPositions();
      const posIndex = positions.findIndex(p => p.id === positionId);

      if (posIndex === -1) {
        return { success: false, error: `Position ${positionId} not found` };
      }

      const pos = positions[posIndex];

      // P0 Financial Security: Strict position ownership verification (legacy system exemption strictly disabled in production)
      const isLegacySystemOwned =
        !isProduction() &&
        (!pos.userId ||
          pos.userId === 'USR-DEFAULT-TRADER' ||
          pos.userId === 'USR-LOCAL-TEST' ||
          pos.userId === 'default_user');
      if (requestingUserId && !isLegacySystemOwned && pos.userId !== requestingUserId && !isAdmin) {
        return {
          success: false,
          error: 'FORBIDDEN: Position ownership verification failed. You cannot close a position belonging to another tenant or account.',
        };
      }

      const dataMode: DataMode = pos.accountMode === 'live' ? 'LIVE' : 'DEMO';
      const quote = marketDataProvider.getQuote(pos.symbol, dataMode);
      const config = PAIR_CONFIGS[pos.symbol];

      const quotePrice = quote && quote.bid > 0 && quote.ask > 0
        ? (pos.type === 'BUY' ? quote.bid : quote.ask)
        : 0;
      const currentPrice = quotePrice > 0 ? quotePrice : pos.currentPrice;

      const closingLots = partialLots && partialLots > 0 && partialLots < pos.lots ? partialLots : pos.lots;
      const isPartial = closingLots < pos.lots;

      // Calculate Realized PnL with accurate pip value
      const pipDelta =
        pos.type === 'BUY'
          ? (currentPrice - pos.openPrice) * (config?.pipMultiplier || 10000)
          : (pos.openPrice - currentPrice) * (config?.pipMultiplier || 10000);

      const conv = currencyConversionService.getPipValue(pos.symbol, closingLots, 'USD', dataMode);
      const pipVal = conv.pipValue > 0 ? conv.pipValue : marketDataProvider.getPipValueInUSD(pos.symbol, closingLots, dataMode);
      if (dataMode === 'LIVE' && pipVal <= 0) {
        return {
          success: false,
          error: `FX_CONVERSION_UNAVAILABLE: Cannot close LIVE ${pos.symbol} position because authoritative USD conversion rate is unavailable.`,
        };
      }
      const ratio = pos.lots > 0 ? closingLots / pos.lots : 1;
      const closedSwap = isPartial ? parseFloat((pos.swap * ratio).toFixed(2)) : pos.swap;
      const grossPnl = parseFloat((pipDelta * (pipVal / closingLots) * closingLots).toFixed(2));
      const closingCommission = parseFloat((-this.commissionPerLot * closingLots).toFixed(2));
      const netPnl = parseFloat((grossPnl + closingCommission + closedSwap).toFixed(2));

      const durationMs = Date.now() - pos.openTime;
      const durationMins = Math.floor(durationMs / 60000);
      const durationHours = Math.floor(durationMins / 60);
      const durationFormatted = durationHours > 0 ? `${durationHours}h ${durationMins % 60}m` : `${durationMins}m`;

      const tradeId = generateUuid();
      const activeUserId = requestingUserId || pos.userId || 'USR-LOCAL-TEST';
      const activeAccountId = pos.accountId || `ACC-${activeUserId}`;
      const preCloseBalance = tradingDb.getAccount().balance || 100000;

      const journalEntry: JournalEntry = {
        id: tradeId,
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
        swap: closedSwap,
        grossPnl,
        pnl: netPnl,
        pnlPips: parseFloat(pipDelta.toFixed(1)),
        pnlPercent: parseFloat(((netPnl / Math.max(1, preCloseBalance)) * 100).toFixed(2)),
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

      if (postgresBridge.isPostgresActive() && (requestingUserId || pos.userId) && isValidUuid(activeUserId)) {
        try {
          await postgresBridge.withUserTransaction(activeUserId, async (client) => {
            const posRowRes = await client.query('SELECT id, user_id, trading_account_id FROM positions WHERE id = $1 FOR UPDATE', [positionId]);
            let dbTradingAccountId: string | undefined = posRowRes.rows[0]?.trading_account_id;
            if (!isValidUuid(dbTradingAccountId)) {
              const accLookup = await client.query(
                'SELECT id FROM trading_accounts WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1 FOR UPDATE',
                [activeUserId]
              );
              dbTradingAccountId = accLookup.rows[0]?.id;
            }
            if (!isValidUuid(dbTradingAccountId)) {
              if (isProduction()) {
                throw new Error(`ACCOUNT_NOT_FOUND: Missing trading_account_id UUID for user ${activeUserId}`);
              }
              dbTradingAccountId = generateUuid();
              await client.query(
                `INSERT INTO trading_accounts (id, user_id, account_type, balance, equity, margin, free_margin, margin_level_percent, leverage, daily_pnl, currency)
                 VALUES ($1, $2, 'PAPER', 100000.00, 100000.00, 0.00, 100000.00, 0.00, 100, 0.00, 'USD')
                 ON CONFLICT DO NOTHING`,
                [dbTradingAccountId, activeUserId]
              );
            }

            await client.query(
              `INSERT INTO trades (
                id, user_id, trading_account_id, position_id, symbol, side, lots,
                entry_price, exit_price, stop_loss, take_profit, gross_pnl, commission,
                swap, net_pnl, pnl_pips, pnl_percent, r_multiple, duration_ms, exit_reason,
                strategy_name, market_regime, open_time, close_time
              ) VALUES (
                $1, $2, $3, $4, $5, $6, $7,
                $8, $9, $10, $11, $12, $13,
                $14, $15, $16, $17, $18, $19, $20,
                $21, $22, TO_TIMESTAMP($23 / 1000.0), NOW()
              )`,
              [
                tradeId,
                activeUserId,
                dbTradingAccountId,
                isValidUuid(positionId) ? positionId : null,
                pos.symbol,
                pos.type,
                closingLots,
                pos.openPrice,
                currentPrice,
                pos.stopLoss || null,
                pos.takeProfit || null,
                grossPnl,
                closingCommission,
                pos.swap,
                netPnl,
                pipDelta,
                journalEntry.pnlPercent,
                journalEntry.rMultiple,
                durationMs,
                journalEntry.exitReason,
                pos.strategyName || 'Institutional Manual Execution',
                journalEntry.marketRegime,
                pos.openTime,
              ]
            );

            if (isPartial) {
              await client.query('UPDATE positions SET lots = lots - $1, updated_at = NOW() WHERE id = $2', [closingLots, positionId]);
            } else {
              await client.query("UPDATE positions SET status = 'CLOSED', updated_at = NOW() WHERE id = $1", [positionId]);
            }

            await client.query(
              'UPDATE trading_accounts SET balance = balance + $1, daily_pnl = daily_pnl + $1, updated_at = NOW() WHERE user_id = $2',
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
          console.warn('[PostgreSQL OrderService] Close position transaction error:', err);
        }
      }

      // Update account balance in memory projection using true pre-close balance divisor
      const acc = tradingDb.getAccount();
      const newBalance = parseFloat((acc.balance + netPnl).toFixed(2));
      const newDailyPnl = parseFloat((acc.dailyPnl + netPnl).toFixed(2));
      tradingDb.updateAccount({
        balance: newBalance,
        dailyPnl: newDailyPnl,
        dailyPnlPercent: parseFloat(((newDailyPnl / Math.max(1, acc.balance)) * 100).toFixed(2)),
      });

      tradingDb.addJournalEntry(journalEntry);

      if (isPartial) {
        pos.lots = parseFloat((pos.lots - closingLots).toFixed(2));
        pos.swap = parseFloat((pos.swap - closedSwap).toFixed(2));
        pos.commission = parseFloat((pos.commission * (1 - ratio)).toFixed(2));
        tradingDb.setOpenPositions(positions);
      } else {
        positions.splice(posIndex, 1);
        tradingDb.setOpenPositions(positions);
      }

      this.recalculateAccountState();
      this.bumpSnapshotVersion();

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
    } finally {
      this.closingPositionIds.delete(positionId);
    }
  }

  /**
   * Modify an open position (SL/TP/Break-Even/Trailing Stop) with strict ownership verification and atomic DB persistence
   */
  public async modifyPosition(
    positionId: string,
    params: {
      stopLoss?: number;
      takeProfit?: number;
      takeProfit2?: number | null;
      takeProfit3?: number | null;
      isBreakEven?: boolean;
      trailingStopActive?: boolean;
      trailingStopPips?: number;
    },
    requestingUserId?: string,
    isAdmin: boolean = false
  ): Promise<{
    success: boolean;
    error?: string;
    position?: StoredPosition;
  }> {
    const positions = tradingDb.getOpenPositions();
    const posIndex = positions.findIndex(p => p.id === positionId);

    if (posIndex === -1) {
      return { success: false, error: `Position ${positionId} not found` };
    }

    const pos = positions[posIndex];

    // Strict ownership verification (legacy system exemption strictly disabled in production)
    const isLegacySystemOwned =
      !isProduction() &&
      (!pos.userId ||
        pos.userId === 'USR-DEFAULT-TRADER' ||
        pos.userId === 'USR-LOCAL-TEST' ||
        pos.userId === 'default_user');
    if (requestingUserId && !isLegacySystemOwned && pos.userId !== requestingUserId && !isAdmin) {
      return {
        success: false,
        error: 'FORBIDDEN: Position ownership verification failed.',
      };
    }

    const updatedStopLoss =
      params.isBreakEven ? pos.openPrice : params.stopLoss !== undefined ? Number(params.stopLoss) : pos.stopLoss;
    const updatedTakeProfit =
      params.takeProfit !== undefined ? Number(params.takeProfit) : pos.takeProfit;
    const updatedTrailing =
      params.trailingStopActive !== undefined ? Boolean(params.trailingStopActive) : pos.trailingStopActive;
    const updatedBreakEven =
      params.isBreakEven !== undefined ? Boolean(params.isBreakEven) : pos.isBreakEven;

    if (isProduction() && !postgresBridge.isPostgresActive()) {
      return {
        success: false,
        error: 'DATABASE_UNAVAILABLE: Authoritative PostgreSQL database is not connected in production environment.',
      };
    }

    const activeUserId = requestingUserId || pos.userId || 'USR-LOCAL-TEST';
    if (postgresBridge.isPostgresActive() && (requestingUserId || pos.userId)) {
      try {
        await postgresBridge.withUserTransaction(activeUserId, async (client) => {
          await client.query(
            `UPDATE positions
             SET stop_loss = $1, take_profit = $2, is_break_even = $3, trailing_stop_active = $4, updated_at = NOW()
             WHERE id = $5`,
            [updatedStopLoss || null, updatedTakeProfit || null, updatedBreakEven, updatedTrailing, positionId]
          );
          await client.query(
            `INSERT INTO audit_logs (id, user_id, action, target_type, target_id, level, payload, created_at)
             VALUES (gen_random_uuid(), $1, 'POSITION_MODIFIED', 'POSITION', $2, 'INFO', $3, NOW())`,
            [activeUserId, positionId, JSON.stringify({ stopLoss: updatedStopLoss, takeProfit: updatedTakeProfit, isBreakEven: updatedBreakEven })]
          );
        });
      } catch (err: any) {
        if (isProduction()) {
          return {
            success: false,
            error: `DATABASE_TRANSACTION_FAILED: ${err.message}`,
          };
        }
        console.warn('[PostgreSQL OrderService] Modify position error:', err);
      }
    }

    pos.stopLoss = updatedStopLoss;
    pos.takeProfit = updatedTakeProfit;
    if (params.takeProfit2 === null) pos.takeProfit2 = undefined;
    else if (params.takeProfit2 !== undefined) pos.takeProfit2 = Number(params.takeProfit2);
    if (params.takeProfit3 === null) pos.takeProfit3 = undefined;
    else if (params.takeProfit3 !== undefined) pos.takeProfit3 = Number(params.takeProfit3);
    pos.isBreakEven = updatedBreakEven;
    pos.trailingStopActive = updatedTrailing;
    if (params.trailingStopPips !== undefined) pos.trailingStopPips = Number(params.trailingStopPips);

    positions[posIndex] = pos;
    tradingDb.setOpenPositions(positions);
    tradingDb.addAuditLog(
      `Điều chỉnh vị thế ${pos.symbol} (${positionId}): SL=${pos.stopLoss}, TP=${pos.takeProfit}${pos.isBreakEven ? ' [Break-Even]' : ''}`,
      'info'
    );

    this.emit('position_modified', pos);

    return {
      success: true,
      position: pos,
    };
  }

  /**
   * Scoped liquidation across all positions or specific target with strict authorization
   */
  public async liquidateAllPositions(
    reason: string = 'Emergency Liquidation',
    filter?: { userId?: string; accountId?: string; isAdmin?: boolean }
  ): Promise<{ closedCount: number; realizedPnl: number }> {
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
      const res = await this.closePosition(p.id, undefined, reason, filter?.userId, filter?.isAdmin);
      if (res.success) {
        closedCount++;
        totalPnl += res.realizedPnl || 0;
      }
    }

    return { closedCount, realizedPnl: totalPnl };
  }

  private startPositionMonitor() {
    const monitor = setInterval(() => {
      this.evaluateActivePositions();
    }, 1000);
    monitor.unref?.();
  }

  public async evaluateOpenPositionsNow(): Promise<void> {
    await this.evaluateActivePositions();
  }

  private async evaluateActivePositions() {
    const positions = tradingDb.getOpenPositions();
    if (positions.length === 0) return;

    const accBalance = tradingDb.getAccount().balance || 100000;
    let hasChanges = false;

    for (let i = positions.length - 1; i >= 0; i--) {
      const pos = positions[i];
      if (this.closingPositionIds.has(pos.id)) continue;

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
      if (dataMode === 'LIVE' && pipVal <= 0) continue;
      const grossPnl = parseFloat((pipDelta * (pipVal / pos.lots) * pos.lots).toFixed(2));
      pos.pnl = parseFloat((grossPnl + pos.commission + pos.swap).toFixed(2));
      pos.pnlPips = parseFloat(pipDelta.toFixed(1));
      pos.pnlPercentage = parseFloat(((pos.pnl / Math.max(1, accBalance)) * 100).toFixed(2));

      // Check Stop Loss first
      if (pos.stopLoss > 0) {
        const slHit = pos.type === 'BUY' ? currentPrice <= pos.stopLoss : currentPrice >= pos.stopLoss;
        if (slHit) {
          await this.closePosition(pos.id, undefined, pos.isBreakEven ? 'Break-Even Stop (BE) Triggered' : 'Stop Loss (SL) Triggered');
          hasChanges = true;
          continue;
        }
      }

      // Check Take Profit (supports institutional multi-target TP1 50% partial close -> BE + trailing -> TP2/TP3)
      if (pos.takeProfit > 0) {
        const tpHit = pos.type === 'BUY' ? currentPrice >= pos.takeProfit : currentPrice <= pos.takeProfit;
        if (tpHit) {
          const hasValidNextTarget =
            typeof pos.takeProfit2 === 'number' &&
            pos.takeProfit2 > 0 &&
            (pos.type === 'BUY' ? pos.takeProfit2 > pos.takeProfit : pos.takeProfit2 < pos.takeProfit);
          const minLot = config.minLot || 0.01;
          const lotStep = config.lotStep || 0.01;
          const halfSteps = Math.floor((pos.lots * 0.5) / lotStep);
          const partialCloseLots = parseFloat((halfSteps * lotStep).toFixed(2));
          const remainingLots = parseFloat((pos.lots - partialCloseLots).toFixed(2));

          if (hasValidNextTarget && partialCloseLots >= minLot && remainingLots >= minLot) {
            const nextTp1 = pos.takeProfit2!;
            const nextTp2 =
              typeof pos.takeProfit3 === 'number' && pos.takeProfit3 > 0 ? pos.takeProfit3 : null;
            const trailPips =
              pos.trailingStopPips && pos.trailingStopPips > 0
                ? pos.trailingStopPips
                : pos.stopLoss > 0
                ? Math.max(10, Math.round(Math.abs(pos.openPrice - pos.stopLoss) * config.pipMultiplier))
                : 15;

            const partialRes = await this.closePosition(
              pos.id,
              partialCloseLots,
              'Partial Take Profit (TP1) Triggered',
              pos.userId,
              true
            );
            if (partialRes.success) {
              const bePrice = parseFloat(pos.openPrice.toFixed(config.digits));
              await this.modifyPosition(
                pos.id,
                {
                  stopLoss: bePrice,
                  takeProfit: nextTp1,
                  takeProfit2: nextTp2,
                  takeProfit3: null,
                  isBreakEven: true,
                  trailingStopActive: true,
                  trailingStopPips: trailPips,
                },
                pos.userId,
                true
              );
            }
            hasChanges = true;
            continue;
          }

          await this.closePosition(pos.id, undefined, 'Take Profit (TP) Triggered');
          hasChanges = true;
          continue;
        }
      }

      // Auto Break-Even Protection at +1.0R
      if (!pos.isBreakEven && pos.stopLoss > 0) {
        const initialSlPips = Math.abs(pos.openPrice - pos.stopLoss) * config.pipMultiplier;
        if (initialSlPips > 0 && pipDelta >= initialSlPips) {
          const bePrice = parseFloat(pos.openPrice.toFixed(config.digits));
          const improved = pos.type === 'BUY' ? bePrice > pos.stopLoss : bePrice < pos.stopLoss;
          if (improved) {
            await this.modifyPosition(pos.id, { stopLoss: bePrice, isBreakEven: true }, pos.userId, true);
          }
        }
      }

      // Dynamic Trailing Stop Engine (step-filtered >= 1 pip improvement to prevent tick spam)
      if (pos.trailingStopActive && (pos.trailingStopPips || 0) > 0) {
        const trailDist = (pos.trailingStopPips || 15) / config.pipMultiplier;
        const minStepDist = 1 / config.pipMultiplier;
        if (pos.type === 'BUY') {
          const candidateSL = parseFloat((currentPrice - trailDist).toFixed(config.digits));
          if (candidateSL > pos.openPrice && candidateSL >= pos.stopLoss + minStepDist) {
            await this.modifyPosition(pos.id, { stopLoss: candidateSL }, pos.userId, true);
          }
        } else {
          const candidateSL = parseFloat((currentPrice + trailDist).toFixed(config.digits));
          if (candidateSL < pos.openPrice && (pos.stopLoss <= 0 || candidateSL <= pos.stopLoss - minStepDist)) {
            await this.modifyPosition(pos.id, { stopLoss: candidateSL }, pos.userId, true);
          }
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

  public async getOrderStatus(params: {
    idempotencyKey?: string;
    orderId?: string;
    orderReference?: string;
    userId?: string;
    isAdmin?: boolean;
  }): Promise<{
    found: boolean;
    order?: OrderRecord;
    position?: StoredPosition;
    source: 'ORDER_REGISTRY' | 'IDEMPOTENCY_STORE' | 'POSTGRES_DB' | 'NOT_FOUND';
  }> {
    let record: OrderRecord | undefined;
    if (params.idempotencyKey) {
      record = this.ordersByIdempotencyKey.get(params.idempotencyKey);
    }
    if (!record && params.orderId) {
      record = this.ordersById.get(params.orderId);
    }
    if (!record && params.orderReference) {
      record = this.ordersByReference.get(params.orderReference);
    }

    if (record) {
      if (
        params.userId &&
        !params.isAdmin &&
        record.userId !== params.userId &&
        (isProduction() || !record.userId.startsWith('USR-LOCAL'))
      ) {
        return { found: false, source: 'NOT_FOUND' };
      }
      const position = record.positionId
        ? tradingDb.getOpenPositions().find(p => p.id === record!.positionId)
        : undefined;
      return { found: true, order: { ...record }, position, source: 'ORDER_REGISTRY' };
    }

    if (params.idempotencyKey && postgresBridge.isPostgresActive()) {
      try {
        const res = await postgresBridge.query(
          `SELECT id, idempotency_key, user_id, trading_account_id, symbol, side, lots, requested_price, execution_price, filled_lots, status, broker_order_id, EXTRACT(EPOCH FROM created_at)*1000 AS created_ms, EXTRACT(EPOCH FROM updated_at)*1000 AS updated_ms
           FROM orders WHERE idempotency_key = $1 LIMIT 1`,
          [params.idempotencyKey]
        );
        if (res.rows.length > 0) {
          const r = res.rows[0];
          if (params.userId && !params.isAdmin && r.user_id !== params.userId) {
            return { found: false, source: 'NOT_FOUND' };
          }
          const dbRec: OrderRecord = {
            orderId: r.id,
            orderReference: `ORD-${String(r.id).slice(0, 8).toUpperCase()}`,
            idempotencyKey: r.idempotency_key,
            userId: r.user_id,
            accountId: r.trading_account_id,
            accountMode: 'live',
            symbol: r.symbol,
            type: r.side,
            lots: Number(r.lots),
            filledLots: Number(r.filled_lots || 0),
            requestedPrice: Number(r.requested_price || 0),
            executionPrice: Number(r.execution_price || 0),
            brokerOrderId: r.broker_order_id || undefined,
            state: (r.status || 'UNKNOWN') as OrderState,
            executionStatus: (r.status === 'FILLED' ? 'FILLED' : r.status === 'REJECTED' ? 'REJECTED' : r.status === 'CANCELLED' ? 'CANCELLED' : 'PENDING_RECONCILIATION') as CanonicalExecutionStatus,
            createdAt: Number(r.created_ms || Date.now()),
            updatedAt: Number(r.updated_ms || Date.now()),
          };
          return { found: true, order: dbRec, source: 'POSTGRES_DB' };
        }
      } catch {
        // Fallback safely
      }
    }

    return { found: false, source: 'NOT_FOUND' };
  }

  public async reconcilePendingOrder(params: {
    idempotencyKey?: string;
    orderId?: string;
    userId?: string;
    isAdmin?: boolean;
  }) {
    const statusLookup = await this.getOrderStatus(params);
    if (!statusLookup.found || !statusLookup.order) {
      return {
        found: false,
        status: 'NOT_FOUND' as const,
        message: 'No order record found for verification.',
      };
    }

    const rec = statusLookup.order;
    if (rec.executionStatus === 'FILLED' || rec.executionStatus === 'REJECTED' || rec.executionStatus === 'CANCELLED') {
      return {
        found: true,
        resolved: true,
        order: rec,
        position: statusLookup.position,
      };
    }

    const brokerOrders = await brokerManager.getOrders(rec.accountId).catch(() => []);
    const matched = brokerOrders.find(
      bo =>
        (rec.brokerOrderId && bo.brokerOrderId === rec.brokerOrderId) ||
        (rec.idempotencyKey && bo.clientOrderId === rec.idempotencyKey)
    );

    if (matched) {
      rec.brokerOrderId = matched.brokerOrderId;
      rec.filledLots = matched.filledLots;
      rec.executionPrice = matched.fillPrice ?? rec.executionPrice;
      rec.executionStatus = matched.status;
      if (matched.status === 'FILLED') rec.state = 'FILLED';
      if (matched.status === 'REJECTED') rec.state = 'REJECTED';
      if (matched.status === 'CANCELLED') rec.state = 'CANCELLED';
      this.saveOrderRecord(rec);
    } else {
      await brokerReconciliationEngine.reconcileAccount(rec.accountId, rec.userId).catch(() => null);
    }

    return {
      found: true,
      resolved: rec.executionStatus === 'FILLED' || rec.executionStatus === 'REJECTED' || rec.executionStatus === 'CANCELLED',
      order: rec,
      position: statusLookup.position,
    };
  }

  public getExecutionDiagnostics() {
    const positions = tradingDb.getOpenPositions();
    const acc = tradingDb.getAccount();
    let pendingOrdersCount = 0;
    let unknownExecutionCount = 0;
    let lastOrderTimestamp = 0;

    for (const rec of this.ordersById.values()) {
      if (rec.updatedAt > lastOrderTimestamp) lastOrderTimestamp = rec.updatedAt;
      if (rec.state === 'PENDING_RECONCILIATION' || rec.executionStatus === 'PENDING_RECONCILIATION') {
        pendingOrdersCount++;
      }
      if (rec.state === 'UNKNOWN' || rec.executionStatus === 'UNKNOWN_EXECUTION_STATE') {
        unknownExecutionCount++;
      }
    }

    return {
      paperExecutionReady: true,
      liveExecutionReady: brokerManager.hasActiveLiveBroker(),
      supportedOrderTypes: ['MARKET'],
      openPositionsCount: positions.length,
      closingInFlightCount: this.closingPositionIds.size,
      totalOrdersTracked: this.ordersById.size,
      pendingOrdersCount,
      unknownExecutionCount,
      lastOrderTimestamp,
      snapshotVersion: this.snapshotVersion,
      commissionPerLotUSD: this.commissionPerLot,
      accountBalance: acc.balance,
      accountEquity: acc.equity,
      timestamp: Date.now(),
    };
  }
}

export const orderService = new InstitutionalOrderService();
