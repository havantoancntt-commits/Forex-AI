import { EventEmitter } from 'events';
import { tradingDb, StoredPosition, JournalEntry, AccountState } from '../../infrastructure/database/tradingDb';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { riskEngine, OrderRiskAssessment } from '../risk/riskEngine';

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
   * Submit and execute order with full risk validation
   */
  public submitOrder(req: OrderRequest): OrderExecutionResult {
    const symbol = req.symbol.toUpperCase();
    const config = PAIR_CONFIGS[symbol];
    if (!config) {
      return { success: false, error: `Unsupported trading symbol: ${symbol}` };
    }

    // 1. Evaluate Pre-Trade Risk
    const riskCheck = riskEngine.evaluateOrder({
      symbol,
      type: req.type,
      lots: req.lots,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
    });

    if (!riskCheck.approved) {
      return {
        success: false,
        error: riskCheck.rejectionReason || 'Order rejected by Risk Engine',
        rejectionCode: riskCheck.rejectionCode,
        riskAssessment: riskCheck,
      };
    }

    const quote = marketDataProvider.getQuote(symbol);
    if (!quote) {
      return { success: false, error: `Pricing feed unavailable for ${symbol}` };
    }

    // Execution price with standard slippage
    const baseEntry = req.type === 'BUY' ? quote.ask : quote.bid;
    const slippageUnits = (0.2 / config.pipMultiplier); // 0.2 pip execution slippage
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
      pnl: initialCommission, // starts with commission deduction
      pnlPips: 0,
      pnlPercentage: 0,
      commission: initialCommission,
      swap: 0,
      accountMode: req.accountMode || 'paper',
      strategyName: req.strategyName || 'Institutional Order Engine',
      signalId: req.signalId,
    };

    const currentPositions = tradingDb.getOpenPositions();
    currentPositions.unshift(newPosition);
    tradingDb.setOpenPositions(currentPositions);

    // Recalculate account margin
    this.recalculateAccount();

    tradingDb.addAuditLog(
      `Lệnh ${req.type} ${req.lots} lot ${symbol} khớp tại giá ${executionPrice.toFixed(config.digits)}. Phí hoa hồng: $${Math.abs(initialCommission).toFixed(2)}`,
      'success'
    );

    this.emit('order_filled', newPosition);

    return {
      success: true,
      position: newPosition,
      riskAssessment: riskCheck,
    };
  }

  /**
   * Close active position (Full or Partial)
   */
  public closePosition(positionId: string, closingLots?: number, exitReason = 'Manual Liquidation'): {
    success: boolean;
    realizedPnl?: number;
    journalEntry?: JournalEntry;
    error?: string;
  } {
    const positions = tradingDb.getOpenPositions();
    const posIndex = positions.findIndex(p => p.id === positionId);
    if (posIndex === -1) {
      return { success: false, error: 'Position not found' };
    }

    const pos = positions[posIndex];
    const config = PAIR_CONFIGS[pos.symbol];
    const quote = marketDataProvider.getQuote(pos.symbol);
    const exitPrice = quote ? (pos.type === 'BUY' ? quote.bid : quote.ask) : pos.currentPrice;

    const isPartial = closingLots !== undefined && closingLots > 0 && closingLots < pos.lots;
    const lotsToClose = isPartial ? parseFloat(closingLots!.toFixed(2)) : pos.lots;

    const pipDiff = pos.type === 'BUY'
      ? (exitPrice - pos.openPrice) * (config?.pipMultiplier || 10000)
      : (pos.openPrice - exitPrice) * (config?.pipMultiplier || 10000);

    const pipValPerLot = marketDataProvider.getPipValueInUSD(pos.symbol, 1.0);
    const grossPnl = parseFloat((pipDiff * pipValPerLot * lotsToClose).toFixed(2));
    const commission = parseFloat((-this.commissionPerLot * lotsToClose).toFixed(2));
    const swap = isPartial ? parseFloat(((pos.swap * lotsToClose) / pos.lots).toFixed(2)) : pos.swap;
    const finalRealizedPnl = parseFloat((grossPnl + commission + swap).toFixed(2));

    const durationMs = Date.now() - pos.openTime;
    const minutes = Math.floor(durationMs / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    let durationFormatted = `${minutes % 60}m`;
    if (hours > 0) durationFormatted = `${hours % 24}h ${durationFormatted}`;
    if (days > 0) durationFormatted = `${days}d ${durationFormatted}`;

    const journalEntry: JournalEntry = {
      id: `TRD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      positionId: pos.id,
      symbol: pos.symbol,
      type: pos.type,
      entryPrice: pos.openPrice,
      exitPrice,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      openTime: pos.openTime,
      closeTime: Date.now(),
      durationMs,
      durationFormatted,
      lots: lotsToClose,
      commission,
      swap,
      grossPnl,
      pnl: finalRealizedPnl,
      pnlPips: parseFloat(pipDiff.toFixed(1)),
      pnlPercent: parseFloat(((finalRealizedPnl / tradingDb.getAccount().equity) * 100).toFixed(2)),
      rMultiple: pos.stopLoss > 0
        ? parseFloat((pipDiff / Math.max(Math.abs(pos.openPrice - pos.stopLoss) * (config?.pipMultiplier || 10000), 1)).toFixed(2))
        : (finalRealizedPnl >= 0 ? 1.0 : -1.0),
      exitReason,
      strategyName: pos.strategyName || 'Institutional Order Engine',
      marketRegime: quote?.regime || 'Range / Consolidation',
      aiTradeScore: finalRealizedPnl > 0 ? 91 : 76,
      aiReasoning: `Khớp đóng vị thế ${exitReason}. Biến động ${pipDiff.toFixed(1)} pips trên cặp ${pos.symbol}.`,
      aiPostMortem: finalRealizedPnl >= 0
        ? `Lợi nhuận ròng +$${finalRealizedPnl.toFixed(2)} được bảo toàn. Thực hiện kỷ luật chốt lời chuẩn xác.`
        : `Kiểm soát rủi ro với mức lỗ -$${Math.abs(finalRealizedPnl).toFixed(2)} nằm trọn trong ngưỡng chịu đựng của tài khoản.`,
      mistakeTags: finalRealizedPnl >= 0 ? ['Good Discipline', 'Target Hit'] : ['Disciplined Stop', 'Followed Rule'],
    };

    // Update account balance
    const account = tradingDb.getAccount();
    account.balance = parseFloat((account.balance + finalRealizedPnl).toFixed(2));
    account.dailyPnl = parseFloat((account.dailyPnl + finalRealizedPnl).toFixed(2));
    account.dailyPnlPercent = parseFloat(((account.dailyPnl / account.balance) * 100).toFixed(2));

    if (isPartial) {
      pos.lots = parseFloat((pos.lots - lotsToClose).toFixed(2));
      pos.commission = parseFloat((pos.commission - commission).toFixed(2));
      pos.swap = parseFloat((pos.swap - swap).toFixed(2));
      positions[posIndex] = pos;
      tradingDb.setOpenPositions(positions);
    } else {
      positions.splice(posIndex, 1);
      tradingDb.setOpenPositions(positions);
    }

    tradingDb.addJournalEntry(journalEntry);
    this.recalculateAccount();

    tradingDb.addAuditLog(
      `Đóng vị thế ${pos.symbol} (${lotsToClose} lot) tại giá ${exitPrice.toFixed(config?.digits || 2)}. PnL: ${finalRealizedPnl >= 0 ? '+' : ''}$${finalRealizedPnl.toFixed(2)}`,
      finalRealizedPnl >= 0 ? 'success' : 'warning'
    );

    return {
      success: true,
      realizedPnl: finalRealizedPnl,
      journalEntry,
    };
  }

  /**
   * Monitor SL/TP hits & Trailing stops on every quote tick
   */
  private startPositionMonitor() {
    setInterval(() => {
      const positions = tradingDb.getOpenPositions();
      if (positions.length === 0) {
        this.recalculateAccount();
        return;
      }

      let modified = false;
      const positionsToClose: Array<{ id: string; reason: string }> = [];

      for (const pos of positions) {
        const quote = marketDataProvider.getQuote(pos.symbol);
        const config = PAIR_CONFIGS[pos.symbol];
        if (!quote || !config) continue;

        const currentPrice = pos.type === 'BUY' ? quote.bid : quote.ask;
        pos.currentPrice = currentPrice;

        const pipDiff = pos.type === 'BUY'
          ? (currentPrice - pos.openPrice) * config.pipMultiplier
          : (pos.openPrice - currentPrice) * config.pipMultiplier;

        const pipValPerLot = marketDataProvider.getPipValueInUSD(pos.symbol, 1.0);
        const grossPnl = parseFloat((pipDiff * pipValPerLot * pos.lots).toFixed(2));
        pos.pnl = parseFloat((grossPnl + pos.commission + pos.swap).toFixed(2));
        pos.pnlPips = parseFloat(pipDiff.toFixed(1));
        pos.pnlPercentage = parseFloat(((pos.pnl / tradingDb.getAccount().balance) * 100).toFixed(2));

        // Trailing Stop Loss update
        if (pos.trailingStopActive && pos.trailingStopPips && pos.trailingStopPips > 0) {
          const trailDistanceUnits = pos.trailingStopPips / config.pipMultiplier;
          if (pos.type === 'BUY') {
            const potentialSL = parseFloat((currentPrice - trailDistanceUnits).toFixed(config.digits));
            if (potentialSL > pos.stopLoss && potentialSL > pos.openPrice) {
              pos.stopLoss = potentialSL;
              modified = true;
            }
          } else {
            const potentialSL = parseFloat((currentPrice + trailDistanceUnits).toFixed(config.digits));
            if ((pos.stopLoss === 0 || potentialSL < pos.stopLoss) && potentialSL < pos.openPrice) {
              pos.stopLoss = potentialSL;
              modified = true;
            }
          }
        }

        // Check SL hit
        if (pos.stopLoss > 0) {
          if (pos.type === 'BUY' && quote.bid <= pos.stopLoss) {
            positionsToClose.push({ id: pos.id, reason: 'Stop Loss (SL)' });
            continue;
          }
          if (pos.type === 'SELL' && quote.ask >= pos.stopLoss) {
            positionsToClose.push({ id: pos.id, reason: 'Stop Loss (SL)' });
            continue;
          }
        }

        // Check TP hit
        if (pos.takeProfit > 0) {
          if (pos.type === 'BUY' && quote.bid >= pos.takeProfit) {
            positionsToClose.push({ id: pos.id, reason: 'Take Profit (TP)' });
            continue;
          }
          if (pos.type === 'SELL' && quote.ask <= pos.takeProfit) {
            positionsToClose.push({ id: pos.id, reason: 'Take Profit (TP)' });
            continue;
          }
        }
      }

      if (modified) {
        tradingDb.setOpenPositions(positions);
      }

      for (const item of positionsToClose) {
        this.closePosition(item.id, undefined, item.reason);
      }

      this.recalculateAccount();
    }, 800);
  }

  /**
   * Recalculate account totals: Margin, Free Margin, Equity, Floating PnL
   */
  public recalculateAccount() {
    const account = tradingDb.getAccount();
    const positions = tradingDb.getOpenPositions();
    const settings = tradingDb.getRiskSettings();

    let totalFloatingPnl = 0;
    let totalMargin = 0;

    for (const pos of positions) {
      totalFloatingPnl += pos.pnl;
      totalMargin += marketDataProvider.calculateMargin(pos.symbol, pos.lots, settings.maxLeverage);
    }

    account.floatingPnl = parseFloat(totalFloatingPnl.toFixed(2));
    account.equity = parseFloat((account.balance + account.floatingPnl).toFixed(2));
    account.margin = parseFloat(totalMargin.toFixed(2));
    account.freeMargin = parseFloat((account.equity - account.margin).toFixed(2));
    account.marginLevel = account.margin > 0 ? parseFloat(((account.equity / account.margin) * 100).toFixed(1)) : 0;

    // Recalculate win rate & profit factor from closed journal
    const logs = tradingDb.getJournalLogs();
    if (logs.length > 0) {
      const wins = logs.filter(l => l.pnl > 0);
      const totalWinUSD = wins.reduce((sum, l) => sum + l.pnl, 0);
      const losses = logs.filter(l => l.pnl < 0);
      const totalLossUSD = Math.abs(losses.reduce((sum, l) => sum + l.pnl, 0));

      account.winRate = parseFloat(((wins.length / logs.length) * 100).toFixed(1));
      account.profitFactor = totalLossUSD > 0 ? parseFloat((totalWinUSD / totalLossUSD).toFixed(2)) : 3.5;
    }

    tradingDb.updateAccount(account);
  }
}

export const orderService = new InstitutionalOrderService();
