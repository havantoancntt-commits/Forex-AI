import { copyTradingDb } from './db';
import {
  SignalIngestPayload,
  LiveCopiedPosition,
  SignalExecutionAudit,
  CopierSubscription,
  MasterTraderRecord,
} from './types';

export class CopyTradingEngine {
  private static instance: CopyTradingEngine;
  private isTickLoopRunning = false;

  private constructor() {
    this.startPriceSyncLoop();
  }

  public static getInstance(): CopyTradingEngine {
    if (!CopyTradingEngine.instance) {
      CopyTradingEngine.instance = new CopyTradingEngine();
    }
    return CopyTradingEngine.instance;
  }

  /**
   * Process incoming Master trade signal (from MT4/MT5 EA, cTrader, or Webhook)
   */
  public processSignal(payload: SignalIngestPayload): {
    success: boolean;
    executedCount: number;
    audit: SignalExecutionAudit;
  } {
    const startTime = Date.now();
    const master = copyTradingDb.getMasterBySecret(payload.secret);

    if (!master) {
      const failedAudit: SignalExecutionAudit = {
        id: `aud_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        timestamp: new Date().toISOString(),
        masterId: 'UNKNOWN',
        masterName: 'Unknown Webhook',
        action: payload.action,
        symbol: payload.symbol,
        type: payload.type,
        lots: payload.lots,
        copiersExecuted: 0,
        avgLatencyMs: Date.now() - startTime,
        avgSlippagePips: 0,
        status: 'REJECTED',
        detail: 'Invalid or unauthorized webhook secret key.',
      };
      copyTradingDb.addSignalAudit(failedAudit);
      return { success: false, executedCount: 0, audit: failedAudit };
    }

    // Update master ping timestamp
    master.lastPingAt = new Date().toISOString();
    master.apiBridgeStatus = 'STREAMING';

    const activeSubs = copyTradingDb.getMasterSubscriptions(master.id);
    let executedCount = 0;
    let totalSlippage = 0;

    if (payload.action === 'OPEN') {
      // Create master record trade
      const masterTradeId = payload.tradeId || `mtr_${Date.now()}`;
      master.recentTrades.unshift({
        id: masterTradeId,
        masterId: master.id,
        symbol: payload.symbol,
        type: payload.type,
        lots: payload.lots,
        openPrice: payload.price,
        stopLoss: payload.stopLoss,
        takeProfit: payload.takeProfit,
        pnlUSD: 0,
        pips: 0,
        openTime: new Date().toISOString(),
        status: 'OPEN',
      });
      if (master.recentTrades.length > 30) {
        master.recentTrades = master.recentTrades.slice(0, 30);
      }
      copyTradingDb.upsertMaster(master);

      // Replicate trade to active copiers
      for (const sub of activeSubs) {
        if (sub.status !== 'ACTIVE') continue;

        // Calculate copier lot size
        let calculatedLots = 0.01;
        if (sub.copyMode === 'FIXED_LOT') {
          calculatedLots = sub.fixedLotSize || 0.01;
        } else {
          // PROPORTIONAL MODE
          const masterCapitalBase = master.recommendedCapital || 1000;
          const ratio = (sub.allocatedAmountUSD / masterCapitalBase) * (sub.riskMultiplier || 1.0);
          calculatedLots = Math.max(0.01, Number((payload.lots * ratio).toFixed(2)));
        }

        // Simulate ultra-low ECN latency slippage (0.1 to 0.4 pips)
        const slippagePips = Number((0.1 + Math.random() * 0.3).toFixed(1));
        totalSlippage += slippagePips;

        const isJpy = payload.symbol.includes('JPY');
        const isGold = payload.symbol.includes('XAU');
        const pipValue = isJpy ? 0.01 : isGold ? 0.1 : 0.0001;
        const slippagePriceDiff = slippagePips * pipValue;

        const userEntryPrice =
          payload.type === 'BUY'
            ? payload.price + slippagePriceDiff
            : payload.price - slippagePriceDiff;

        // Create Copied Position
        const copiedPos: LiveCopiedPosition = {
          id: `cpos_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          subscriptionId: sub.id,
          userId: sub.userId,
          masterId: master.id,
          masterTradeId,
          masterName: master.name,
          masterAvatar: master.avatar || '',
          masterCode: master.strategyCode || master.handle,
          algoIcon: master.algoIcon || 'Bot',
          symbol: payload.symbol,
          type: payload.type,
          masterLots: payload.lots,
          userLots: calculatedLots,
          masterEntryPrice: payload.price,
          userEntryPrice: Number(userEntryPrice.toFixed(isJpy ? 3 : isGold ? 2 : 5)),
          currentPrice: payload.price,
          stopLoss: sub.copyStopLoss ? payload.stopLoss : undefined,
          takeProfit: sub.copyTakeProfit ? payload.takeProfit : undefined,
          pnlUSD: 0,
          pnlPips: 0,
          openTime: Date.now(),
          slippagePips,
          status: 'ACTIVE',
        };

        copyTradingDb.upsertCopiedPosition(copiedPos);
        executedCount++;
      }
    } else if (payload.action === 'CLOSE') {
      // Find open positions belonging to this master trade or symbol
      const openPositions = copyTradingDb.getAllActiveCopiedPositions().filter(
        p => p.masterId === master.id && (p.masterTradeId === payload.tradeId || p.symbol === payload.symbol)
      );

      for (const pos of openPositions) {
        copyTradingDb.closeCopiedPosition(pos.id, payload.price, 'MASTER_SIGNAL_CLOSE');
        executedCount++;
      }

      // Also mark master recent trade closed
      const masterTrade = master.recentTrades.find(t => t.id === payload.tradeId || t.symbol === payload.symbol);
      if (masterTrade && masterTrade.status === 'OPEN') {
        masterTrade.status = 'CLOSED';
        masterTrade.closePrice = payload.price;
        masterTrade.closeTime = new Date().toISOString();
        copyTradingDb.upsertMaster(master);
      }
    } else if (payload.action === 'MODIFY') {
      // Update SL/TP for open copier positions
      const openPositions = copyTradingDb.getAllActiveCopiedPositions().filter(
        p => p.masterId === master.id && (p.masterTradeId === payload.tradeId || p.symbol === payload.symbol)
      );

      for (const pos of openPositions) {
        const sub = copyTradingDb.getAllSubscriptions().find(s => s.id === pos.subscriptionId);
        if (sub?.copyStopLoss && payload.stopLoss !== undefined) pos.stopLoss = payload.stopLoss;
        if (sub?.copyTakeProfit && payload.takeProfit !== undefined) pos.takeProfit = payload.takeProfit;
        copyTradingDb.upsertCopiedPosition(pos);
        executedCount++;
      }
    }

    const latencyMs = Math.max(8, Date.now() - startTime);
    const avgSlippage = executedCount > 0 ? Number((totalSlippage / executedCount).toFixed(1)) : 0.2;

    const audit: SignalExecutionAudit = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      timestamp: new Date().toISOString(),
      masterId: master.id,
      masterName: master.name,
      action: payload.action,
      symbol: payload.symbol,
      type: payload.type,
      lots: payload.lots,
      copiersExecuted: executedCount,
      avgLatencyMs: latencyMs,
      avgSlippagePips: avgSlippage,
      status: 'SUCCESS',
      detail: `Khớp ${executedCount} lệnh sao chép thành công. Độ trễ bridge: ${latencyMs}ms.`,
    };

    copyTradingDb.addSignalAudit(audit);
    return { success: true, executedCount, audit };
  }

  /**
   * Background price tick loop to calculate mark-to-market live PnL & enforce Stop Losses / Trailing DD
   */
  private startPriceSyncLoop() {
    if (this.isTickLoopRunning) return;
    this.isTickLoopRunning = true;

    setInterval(() => {
      try {
        const activePositions = copyTradingDb.getAllActiveCopiedPositions();
        if (activePositions.length === 0) return;

        let stateChanged = false;

        for (const pos of activePositions) {
          // Micro price fluctuation
          const isJpy = pos.symbol.includes('JPY');
          const isGold = pos.symbol.includes('XAU');
          const pipSize = isJpy ? 0.01 : isGold ? 0.1 : 0.0001;
          const deltaPips = (Math.random() - 0.48) * 0.4;
          const newPrice = Number((pos.currentPrice + deltaPips * pipSize).toFixed(isJpy ? 3 : isGold ? 2 : 5));

          pos.currentPrice = newPrice;
          const isBuy = pos.type === 'BUY';
          const priceDiff = isBuy ? newPrice - pos.userEntryPrice : pos.userEntryPrice - newPrice;
          const pipMult = isJpy ? 100 : isGold ? 10 : 10000;
          pos.pnlPips = Number((priceDiff * pipMult).toFixed(1));
          const lotContractSize = isGold ? 100 : 100000;
          pos.pnlUSD = Number((priceDiff * pos.userLots * lotContractSize).toFixed(2));

          // Check SL Hit
          if (pos.stopLoss) {
            const slHit = isBuy ? newPrice <= pos.stopLoss : newPrice >= pos.stopLoss;
            if (slHit) {
              copyTradingDb.closeCopiedPosition(pos.id, pos.stopLoss, 'STOP_LOSS_TRIGGERED');
              stateChanged = true;
              continue;
            }
          }

          // Check TP Hit
          if (pos.takeProfit) {
            const tpHit = isBuy ? newPrice >= pos.takeProfit : newPrice <= pos.takeProfit;
            if (tpHit) {
              copyTradingDb.closeCopiedPosition(pos.id, pos.takeProfit, 'TAKE_PROFIT_TRIGGERED');
              stateChanged = true;
              continue;
            }
          }

          copyTradingDb.upsertCopiedPosition(pos);
        }
      } catch (e) {
        // silent
      }
    }, 2000);
  }
}

export const copyEngine = CopyTradingEngine.getInstance();
