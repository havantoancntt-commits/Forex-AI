import { copyTradingDb } from './db';
import { marketDataProvider, PAIR_CONFIGS } from '../domain/market/marketDataProvider';
import { currencyConversionService } from '../domain/market/currencyConversionService';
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

        // Determine real entry price & real spread delta from live market feed when available
        const liveQuote = marketDataProvider.getQuote(payload.symbol, 'LIVE');
        const cfg = PAIR_CONFIGS[payload.symbol];
        const digits = cfg?.digits ?? (payload.symbol.includes('JPY') ? 3 : payload.symbol.includes('XAU') ? 2 : 5);
        const pipMult = cfg?.pipMultiplier ?? (payload.symbol.includes('JPY') ? 100 : payload.symbol.includes('XAU') ? 10 : 10000);

        const userEntryPrice = liveQuote && liveQuote.bid > 0 && liveQuote.ask > 0
          ? (payload.type === 'BUY' ? liveQuote.ask : liveQuote.bid)
          : payload.price;

        const slippagePips = Number((Math.abs(userEntryPrice - payload.price) * pipMult).toFixed(1));
        totalSlippage += slippagePips;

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
          userEntryPrice: Number(userEntryPrice.toFixed(digits)),
          currentPrice: Number(userEntryPrice.toFixed(digits)),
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
   * Background price tick loop synchronized to real live quotes from marketDataProvider
   */
  private startPriceSyncLoop() {
    if (this.isTickLoopRunning || process.env.VITEST) return;
    this.isTickLoopRunning = true;

    const timer = setInterval(() => {
      try {
        const activePositions = copyTradingDb.getAllActiveCopiedPositions();
        if (activePositions.length === 0) return;

        for (const pos of activePositions) {
          const liveQuote = marketDataProvider.getQuote(pos.symbol, 'LIVE');
          if (!liveQuote || liveQuote.bid <= 0 || liveQuote.ask <= 0) continue;

          const cfg = PAIR_CONFIGS[pos.symbol];
          const isBuy = pos.type === 'BUY';
          const newPrice = isBuy ? liveQuote.bid : liveQuote.ask;
          if (newPrice === pos.currentPrice) continue;

          const pipMult = cfg?.pipMultiplier ?? (pos.symbol.includes('JPY') ? 100 : pos.symbol.includes('XAU') ? 10 : 10000);
          const pipDelta = isBuy ? (newPrice - pos.userEntryPrice) * pipMult : (pos.userEntryPrice - newPrice) * pipMult;

          pos.currentPrice = newPrice;
          pos.pnlPips = Number(pipDelta.toFixed(1));
          const conv = currencyConversionService.getPipValue(pos.symbol, pos.userLots, 'USD', 'LIVE');
          if (conv.status !== 'AVAILABLE' || conv.pipValue <= 0) continue;
          pos.pnlUSD = Number((pipDelta * conv.pipValue).toFixed(2));

          // Check SL Hit
          if (pos.stopLoss) {
            const slHit = isBuy ? newPrice <= pos.stopLoss : newPrice >= pos.stopLoss;
            if (slHit) {
              copyTradingDb.closeCopiedPosition(pos.id, pos.stopLoss, 'STOP_LOSS_TRIGGERED');
              continue;
            }
          }

          // Check TP Hit
          if (pos.takeProfit) {
            const tpHit = isBuy ? newPrice >= pos.takeProfit : newPrice <= pos.takeProfit;
            if (tpHit) {
              copyTradingDb.closeCopiedPosition(pos.id, pos.takeProfit, 'TAKE_PROFIT_TRIGGERED');
              continue;
            }
          }

          copyTradingDb.upsertCopiedPosition(pos);
        }
      } catch {
        // silent
      }
    }, 1500);
    if (typeof timer.unref === 'function') timer.unref();
  }
}

export const copyEngine = CopyTradingEngine.getInstance();
