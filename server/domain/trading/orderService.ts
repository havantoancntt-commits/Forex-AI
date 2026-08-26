import { EventEmitter } from 'events';
import { tradingDb, StoredPosition, JournalEntry, AccountState } from '../../infrastructure/database/tradingDb';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { riskEngine, OrderRiskAssessment } from '../risk/riskEngine';
import { brokerManager } from '../broker/brokerAdapter';
import { DataMode } from '../market/types';

export interface OrderRequest {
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
  isDemoUser?: boolean;
  liveConfirmation?: boolean; // Explicit live trade execution confirmation
}

export interface OrderExecutionResult {
  success: boolean;
  position?: StoredPosition;
  error?: string;
  rejectionCode?: string;
  riskAssessment?: OrderRiskAssessment;
}

export class InstitutionalOrderService extends EventEmitter {
  private commissionPerLot = 7.0; // $7 standard institutional roundturn commission

  constructor() {
    super();
    this.startPositionMonitor();
  }

  /**
   * Submit and execute order with mandatory server-side risk validation & strict live execution gates
   */
  public submitOrder(req: OrderRequest): OrderExecutionResult {
    const symbol = req.symbol.toUpperCase();
    const config = PAIR_CONFIGS[symbol];
    if (!config) {
      return {
        success: false,
        error: `Unsupported trading symbol: ${symbol}`,
        rejectionCode: 'INVALID_SYMBOL',
      };
    }

    const accountMode = req.accountMode || 'paper';
    const isLive = accountMode === 'live';

    // 1. LIVE EXECUTION GUARD CHECK
    if (isLive) {
      // 1a. User identity verification
      if (!req.userId || req.isDemoUser) {
        return {
          success: false,
          error: 'Live Execution Prohibited: Demo or unauthenticated sessions cannot execute live institutional orders.',
          rejectionCode: 'DEMO_USER_PROHIBITED',
        };
      }

      // 1b. Explicit Live Confirmation
      if (req.liveConfirmation !== true) {
        return {
          success: false,
          error: 'Live Execution Requires Explicit Confirmation: Please confirm execution of real-capital live order.',
          rejectionCode: 'LIVE_CONFIRMATION_REQUIRED',
        };
      }

      // 1c. Verified Active Broker Connection
      const hasBroker = brokerManager.hasActiveLiveBroker(req.userId);
      if (!hasBroker) {
        return {
          success: false,
          error: 'Broker Not Connected: Live trading requires an active, verified institutional broker connection.',
          rejectionCode: 'BROKER_NOT_CONNECTED',
        };
      }
    }

    // 2. Pre-Trade Server-Side Risk Engine Assessment
    const riskCheck = riskEngine.evaluateOrder({
      symbol,
      type: req.type,
      lots: req.lots,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      accountMode: req.accountMode,
    });

    if (!riskCheck.approved) {
      return {
        success: false,
        error: riskCheck.rejectionReason || 'Order rejected by Risk Engine',
        rejectionCode: riskCheck.rejectionCode,
        riskAssessment: riskCheck,
      };
    }

    // 3. Market Pricing & Freshness Check
    const dataMode: DataMode = isLive ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(symbol, dataMode);

    if (!quote || quote.bid <= 0 || quote.ask <= 0) {
      return {
        success: false,
        error: `Live market pricing feed is currently unavailable for ${symbol}.`,
        rejectionCode: 'PRICING_FEED_UNAVAILABLE',
      };
    }

    if (isLive && quote.feedStatus !== 'LIVE') {
      return {
        success: false,
        error: `Cannot execute live order: Market data feed is in ${quote.feedStatus} state.`,
        rejectionCode: 'MARKET_FEED_NOT_LIVE',
      };
    }

    // Reject stale quotes (> 10 seconds old in live mode)
    if (isLive && Date.now() - quote.timestamp > 10000) {
      return {
        success: false,
        error: 'Market data is stale. Order rejected to protect against slippage.',
        rejectionCode: 'MARKET_DATA_STALE',
      };
    }

    // 4. Execution Price with Standard Slippage
    const baseEntry = req.type === 'BUY' ? quote.ask : quote.bid;
    const slippageUnits = 0.2 / config.pipMultiplier;
    const executionPrice = parseFloat(
      (req.type === 'BUY' ? baseEntry + slippageUnits : baseEntry - slippageUnits).toFixed(config.digits)
    );

    const positionId = `POS-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const initialCommission = parseFloat((-this.commissionPerLot * req.lots).toFixed(2));

    const newPosition: StoredPosition = {
      id: positionId,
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

    // 5. Deduct Margin & Update Database
    const currentPositions = tradingDb.getOpenPositions();
    const updatedPositions = [newPosition, ...currentPositions];
    tradingDb.setOpenPositions(updatedPositions);

    this.recalculateAccountState();

    tradingDb.addAuditLog(
      `Khớp lệnh ${req.type} ${req.lots} Lot ${symbol} @ ${executionPrice} [${accountMode.toUpperCase()}]. Commission: $${Math.abs(initialCommission)}.`,
      'info'
    );

    this.emit('order_executed', newPosition);

    return {
      success: true,
      position: newPosition,
      riskAssessment: riskCheck,
    };
  }

  /**
   * Close or partially close an open position
   */
  public closePosition(
    positionId: string,
    partialLots?: number,
    reason: string = 'Manual Liquidation'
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

    // Calculate Realized PnL
    const pipDelta =
      pos.type === 'BUY'
        ? (currentPrice - pos.openPrice) * (config?.pipMultiplier || 10000)
        : (pos.openPrice - currentPrice) * (config?.pipMultiplier || 10000);

    const pipVal = marketDataProvider.getPipValueInUSD(pos.symbol, closingLots, dataMode);
    const grossPnl = parseFloat((pipDelta * (pipVal / closingLots) * closingLots).toFixed(2));
    const closingCommission = parseFloat((-this.commissionPerLot * closingLots).toFixed(2));
    const netPnl = parseFloat((grossPnl + closingCommission + pos.swap).toFixed(2));

    const durationMs = Date.now() - pos.openTime;
    const durationMins = Math.floor(durationMs / 60000);
    const durationHours = Math.floor(durationMins / 60);
    const durationFormatted = durationHours > 0 ? `${durationHours}h ${durationMins % 60}m` : `${durationMins}m`;

    const journalEntry: JournalEntry = {
      id: `TRD-${Date.now().toString().slice(-6)}`,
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
      aiTradeScore: netPnl > 0 ? 92 : 68,
      aiReasoning: netPnl > 0
        ? 'Lệnh đã chốt lời thành công theo kỷ luật, bảo toàn lợi nhuận.'
        : 'Lệnh đóng để cắt giảm rủi ro theo tín hiệu thị trường.',
      aiPostMortem: netPnl > 0
        ? 'Tuân thủ đúng lộ trình lợi nhuận và khối lượng quản trị vốn.'
        : 'Đã bảo vệ tài khoản, hạn chế tổn thất theo nguyên tắc rủi ro.',
      mistakeTags: netPnl > 0 ? ['Target Hit', 'Good Discipline'] : ['Managed Risk'],
    };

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

      const pipVal = marketDataProvider.getPipValueInUSD(pos.symbol, pos.lots, dataMode);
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
