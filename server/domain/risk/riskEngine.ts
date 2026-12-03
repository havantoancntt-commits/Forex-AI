import { tradingDb, AccountState, RiskSettings, StoredPosition } from '../../infrastructure/database/tradingDb';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { DataMode } from '../market/types';
import { currencyConversionService } from '../market/currencyConversionService';
import { economicCalendarService } from '../market/economicCalendarService';

export interface KillSwitchScope {
  scope: 'GLOBAL' | 'USER' | 'ACCOUNT' | 'STRATEGY' | 'SYMBOL';
  targetId: string;
  reason: string;
  timestamp: number;
}

export interface OrderRiskAssessment {
  approved: boolean;
  rejectionReason?: string;
  rejectionCode?:
    | 'RISK_KILL_SWITCH_ACTIVE'
    | 'RISK_NEWS_BLACKOUT'
    | 'RISK_MAX_DRAWDOWN_EXCEEDED'
    | 'RISK_MAX_DAILY_LOSS_EXCEEDED'
    | 'RISK_PER_TRADE_EXCEEDED'
    | 'RISK_HARD_SL_REQUIRED'
    | 'RISK_INSUFFICIENT_MARGIN'
    | 'RISK_MAX_POSITIONS_REACHED'
    | 'RISK_RR_RATIO_INSUFFICIENT'
    | 'RISK_MARKET_CLOSED'
    | 'RISK_CORRELATION_LIMIT'
    | 'RISK_SPREAD_TOO_HIGH'
    | 'NON_AUTHORITATIVE_QUOTE'
    | 'MARKET_DATA_STALE';
  riskMetrics: {
    estimatedRiskUSD: number;
    riskPercentOfEquity: number;
    requiredMarginUSD: number;
    estimatedRewardUSD: number;
    riskRewardRatio: number;
    currentDrawdownPercent: number;
    currentDailyLossPercent: number;
    currencyExposureUSD?: Record<string, number>;
  };
}

export class InstitutionalRiskEngine {
  private activeKillSwitches: Map<string, KillSwitchScope> = new Map();

  /**
   * Set Emergency Kill Switch
   */
  public activateKillSwitch(scope: 'GLOBAL' | 'USER' | 'ACCOUNT' | 'STRATEGY' | 'SYMBOL', targetId: string, reason: string) {
    const key = `${scope}:${targetId}`;
    this.activeKillSwitches.set(key, {
      scope,
      targetId,
      reason,
      timestamp: Date.now(),
    });
    tradingDb.addAuditLog(`EMERGENCY KILL SWITCH ACTIVATED [${scope} - ${targetId}]: ${reason}`, 'warning');
  }

  public deactivateKillSwitch(scope: 'GLOBAL' | 'USER' | 'ACCOUNT' | 'STRATEGY' | 'SYMBOL', targetId: string) {
    const key = `${scope}:${targetId}`;
    this.activeKillSwitches.delete(key);
    tradingDb.addAuditLog(`Kill Switch Deactivated [${scope} - ${targetId}]`, 'info');
  }

  public isKillSwitchActive(params: {
    userId?: string;
    accountId?: string;
    strategyName?: string;
    symbol?: string;
  }): { active: boolean; reason?: string } {
    // 1. Global
    const globalSwitch = this.activeKillSwitches.get('GLOBAL:ALL');
    if (globalSwitch) {
      return { active: true, reason: `Global Emergency Kill Switch is active: ${globalSwitch.reason}` };
    }

    // 2. User
    if (params.userId) {
      const userSwitch = this.activeKillSwitches.get(`USER:${params.userId}`);
      if (userSwitch) return { active: true, reason: `User Kill Switch active: ${userSwitch.reason}` };
    }

    // 3. Account
    if (params.accountId) {
      const accSwitch = this.activeKillSwitches.get(`ACCOUNT:${params.accountId}`);
      if (accSwitch) return { active: true, reason: `Account Kill Switch active: ${accSwitch.reason}` };
    }

    // 4. Strategy
    if (params.strategyName) {
      const stratSwitch = this.activeKillSwitches.get(`STRATEGY:${params.strategyName}`);
      if (stratSwitch) return { active: true, reason: `Strategy Kill Switch active: ${stratSwitch.reason}` };
    }

    // 5. Symbol
    if (params.symbol) {
      const symSwitch = this.activeKillSwitches.get(`SYMBOL:${params.symbol.toUpperCase()}`);
      if (symSwitch) return { active: true, reason: `Symbol Kill Switch active: ${symSwitch.reason}` };
    }

    return { active: false };
  }

  /**
   * Pre-Trade Risk Gatekeeper: Evaluates all institutional constraints before order placement
   */
  public evaluateOrder(order: {
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    stopLoss?: number;
    takeProfit?: number;
    accountMode?: 'paper' | 'demo' | 'live';
    userId?: string;
    accountId?: string;
    strategyName?: string;
  }): OrderRiskAssessment {
    const settings = tradingDb.getRiskSettings();
    const account = tradingDb.getAccount();
    const openPositions = tradingDb.getOpenPositions();

    // 0. Kill Switch Gate
    const killCheck = this.isKillSwitchActive({
      userId: order.userId,
      accountId: order.accountId,
      strategyName: order.strategyName,
      symbol: order.symbol,
    });
    if (killCheck.active) {
      return {
        approved: false,
        rejectionReason: killCheck.reason,
        rejectionCode: 'RISK_KILL_SWITCH_ACTIVE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    const dataMode: DataMode = order.accountMode === 'live' ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(order.symbol, dataMode) || marketDataProvider.getQuote(order.symbol, 'DEMO');

    if (!quote || (dataMode === 'LIVE' && (quote.bid <= 0 || quote.ask <= 0))) {
      return {
        approved: false,
        rejectionReason: `Symbol ${order.symbol} is not supported or pricing feed is unavailable in ${dataMode} mode.`,
        rejectionCode: 'RISK_MARKET_CLOSED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 1. High-Impact News Blackout Check
    const newsCheck = economicCalendarService.isUnderNewsBlackout(order.symbol, settings.blockHighImpactNewsMinutes || 15);
    if (newsCheck.isBlackout && newsCheck.event) {
      return {
        approved: false,
        rejectionReason: `High-Impact News Blackout active for ${order.symbol} (${newsCheck.event.title}). Trading restricted ${settings.blockHighImpactNewsMinutes || 15}m around event release.`,
        rejectionCode: 'RISK_NEWS_BLACKOUT',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 2. Weekend Forex & Stale Live Quote checks
    const config = PAIR_CONFIGS[order.symbol];
    if (config?.isForex && quote.feedStatus === 'WEEKEND_CLOSED') {
      return {
        approved: false,
        rejectionReason: `Forex market is currently closed for the weekend (reopens Sunday 21:00 UTC). Order rejected.`,
        rejectionCode: 'RISK_MARKET_CLOSED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    if (
      dataMode === 'LIVE' &&
      (quote.sourceClassification === 'AGGREGATED_REFERENCE' ||
        quote.isSyntheticSpread ||
        quote.isAuthoritativeExecutionPrice === false)
    ) {
      return {
        approved: false,
        rejectionReason: `NON_AUTHORITATIVE_QUOTE: Live quote for ${order.symbol} comes from ${quote.sourceClassification || 'AGGREGATED_REFERENCE'} (${quote.dataSource || quote.provider}) with synthetic spread and cannot be used for live execution.`,
        rejectionCode: 'NON_AUTHORITATIVE_QUOTE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    if (dataMode === 'LIVE' && Date.now() - (quote.receivedAt || quote.timestamp) > 10000) {
      return {
        approved: false,
        rejectionReason: `Live quote for ${order.symbol} is stale (>10s old). Order blocked to prevent stale fill.`,
        rejectionCode: 'MARKET_DATA_STALE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 2b. Equity & Balance Fail-Closed Guard (prevents NaN / Infinity division)
    if (!Number.isFinite(account.equity) || account.equity <= 0 || !Number.isFinite(account.balance) || account.balance <= 0) {
      return {
        approved: false,
        rejectionReason: `Invalid or depleted account equity ($${account.equity}). Capital protection lock engaged.`,
        rejectionCode: 'RISK_MAX_DRAWDOWN_EXCEEDED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 3. Max Open Positions check
    if (openPositions.length >= settings.maxOpenPositions) {
      return {
        approved: false,
        rejectionReason: `Max open positions limit (${settings.maxOpenPositions}) reached. Close an active trade first.`,
        rejectionCode: 'RISK_MAX_POSITIONS_REACHED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 3b. Currency Exposure & Correlation Guard
    const baseCcy = order.symbol.slice(0, 3);
    const quoteCcy = order.symbol.slice(3, 6);
    const currencyExposureUSD: Record<string, number> = {};
    let sameDirectionCorrelatedCount = 0;

    for (const pos of openPositions) {
      const notional = pos.lots * 100000;
      const pBase = pos.symbol.slice(0, 3);
      const pQuote = pos.symbol.slice(3, 6);
      const dirSign = pos.type === 'BUY' ? 1 : -1;
      currencyExposureUSD[pBase] = (currencyExposureUSD[pBase] || 0) + notional * dirSign;
      currencyExposureUSD[pQuote] = (currencyExposureUSD[pQuote] || 0) - notional * dirSign;

      const orderSign = order.type === 'BUY' ? 1 : -1;
      if (
        (pBase === baseCcy && dirSign === orderSign) ||
        (pQuote === quoteCcy && dirSign === orderSign) ||
        (pBase === quoteCcy && dirSign === -orderSign) ||
        (pQuote === baseCcy && dirSign === -orderSign)
      ) {
        sameDirectionCorrelatedCount++;
      }
    }

    const orderDirSign = order.type === 'BUY' ? 1 : -1;
    currencyExposureUSD[baseCcy] = (currencyExposureUSD[baseCcy] || 0) + order.lots * 100000 * orderDirSign;
    currencyExposureUSD[quoteCcy] = (currencyExposureUSD[quoteCcy] || 0) - order.lots * 100000 * orderDirSign;

    const maxCorrelatedBucket = Math.max(3, Math.ceil(settings.maxOpenPositions * 0.6));
    if (sameDirectionCorrelatedCount >= maxCorrelatedBucket) {
      return {
        approved: false,
        rejectionReason: `Correlation Concentration Limit: ${sameDirectionCorrelatedCount} open positions already share net directional exposure on ${baseCcy}/${quoteCcy}.`,
        rejectionCode: 'RISK_CORRELATION_LIMIT',
        riskMetrics: {
          ...this.emptyMetrics(),
          currencyExposureUSD,
        },
      };
    }

    // 4. Spread ceiling check
    if (quote.spreadPips > (config?.baseSpreadPips || 2.0) * 4) {
      return {
        approved: false,
        rejectionReason: `Spread (${quote.spreadPips} pips) exceeds acceptable risk tolerance threshold. Order blocked to prevent slippage.`,
        rejectionCode: 'RISK_SPREAD_TOO_HIGH',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 5. Margin requirement check
    const requiredMargin = marketDataProvider.calculateMargin(order.symbol, order.lots, settings.maxLeverage, dataMode);
    if (account.freeMargin < requiredMargin) {
      return {
        approved: false,
        rejectionReason: `Insufficient Free Margin. Required: $${requiredMargin.toFixed(2)}, Available: $${account.freeMargin.toFixed(2)}.`,
        rejectionCode: 'RISK_INSUFFICIENT_MARGIN',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 6. Hard Stop Loss enforcement
    if (settings.hardStopLossRequired && (!order.stopLoss || order.stopLoss <= 0)) {
      return {
        approved: false,
        rejectionReason: `Institutional Hard Stop Loss is mandatory under current risk policy. Please set a valid SL.`,
        rejectionCode: 'RISK_HARD_SL_REQUIRED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 7. Calculate SL distance, Risk USD, and R:R
    const entryPrice = order.type === 'BUY' ? quote.ask : quote.bid;
    let riskUSD = 0;
    let rewardUSD = 0;
    let rrRatio = 0;

    if (order.stopLoss && order.stopLoss > 0) {
      const slDist = Math.abs(entryPrice - order.stopLoss);
      const slPips = slDist * (config?.pipMultiplier || 10000);
      const conv = currencyConversionService.getPipValue(order.symbol, order.lots, 'USD', dataMode);
      const pipVal = conv.pipValue > 0 ? conv.pipValue : marketDataProvider.getPipValueInUSD(order.symbol, order.lots, dataMode);
      riskUSD = parseFloat((slPips * (pipVal / order.lots) * order.lots).toFixed(2));

      // Validate SL direction
      if (order.type === 'BUY' && order.stopLoss >= entryPrice) {
        return {
          approved: false,
          rejectionReason: `Invalid Stop Loss: For BUY orders, SL (${order.stopLoss}) must be lower than entry price (${entryPrice}).`,
          rejectionCode: 'RISK_HARD_SL_REQUIRED',
          riskMetrics: this.emptyMetrics(),
        };
      }
      if (order.type === 'SELL' && order.stopLoss <= entryPrice) {
        return {
          approved: false,
          rejectionReason: `Invalid Stop Loss: For SELL orders, SL (${order.stopLoss}) must be higher than entry price (${entryPrice}).`,
          rejectionCode: 'RISK_HARD_SL_REQUIRED',
          riskMetrics: this.emptyMetrics(),
        };
      }
    }

    if (order.takeProfit && order.takeProfit > 0) {
      const tpDist = Math.abs(order.takeProfit - entryPrice);
      const tpPips = tpDist * (config?.pipMultiplier || 10000);
      const conv = currencyConversionService.getPipValue(order.symbol, order.lots, 'USD', dataMode);
      const pipVal = conv.pipValue > 0 ? conv.pipValue : marketDataProvider.getPipValueInUSD(order.symbol, order.lots, dataMode);
      rewardUSD = parseFloat((tpPips * (pipVal / order.lots) * order.lots).toFixed(2));
      rrRatio = riskUSD > 0 ? parseFloat((rewardUSD / riskUSD).toFixed(2)) : 0;

      // Validate TP direction
      if (order.type === 'BUY' && order.takeProfit <= entryPrice) {
        return {
          approved: false,
          rejectionReason: `Invalid Take Profit: For BUY orders, TP (${order.takeProfit}) must be higher than entry price (${entryPrice}).`,
          rejectionCode: 'RISK_RR_RATIO_INSUFFICIENT',
          riskMetrics: this.emptyMetrics(),
        };
      }
      if (order.type === 'SELL' && order.takeProfit >= entryPrice) {
        return {
          approved: false,
          rejectionReason: `Invalid Take Profit: For SELL orders, TP (${order.takeProfit}) must be lower than entry price (${entryPrice}).`,
          rejectionCode: 'RISK_RR_RATIO_INSUFFICIENT',
          riskMetrics: this.emptyMetrics(),
        };
      }

      // Check minimum R:R policy
      if (settings.enforceRiskRewardMinimum > 0 && rrRatio < settings.enforceRiskRewardMinimum) {
        return {
          approved: false,
          rejectionReason: `Risk:Reward ratio (${rrRatio}R) violates minimum policy threshold of ${settings.enforceRiskRewardMinimum}R.`,
          rejectionCode: 'RISK_RR_RATIO_INSUFFICIENT',
          riskMetrics: {
            estimatedRiskUSD: riskUSD,
            riskPercentOfEquity: parseFloat(((riskUSD / account.equity) * 100).toFixed(2)),
            requiredMarginUSD: requiredMargin,
            estimatedRewardUSD: rewardUSD,
            riskRewardRatio: rrRatio,
            currentDrawdownPercent: account.currentDrawdownPercent || account.maxDrawdown || 0,
            currentDailyLossPercent: account.dailyPnlPercent || 0,
            currencyExposureUSD,
          },
        };
      }
    }

    // 8. Max Risk per trade check
    const riskPercent = parseFloat(((riskUSD / account.equity) * 100).toFixed(2));
    if (riskPercent > settings.maxRiskPerTradePercent) {
      return {
        approved: false,
        rejectionReason: `Trade risk (${riskPercent}%) exceeds max allowable limit of ${settings.maxRiskPerTradePercent}%. Reduce lots or tighten SL.`,
        rejectionCode: 'RISK_PER_TRADE_EXCEEDED',
        riskMetrics: {
          estimatedRiskUSD: riskUSD,
          riskPercentOfEquity: riskPercent,
          requiredMarginUSD: requiredMargin,
          estimatedRewardUSD: rewardUSD,
          riskRewardRatio: rrRatio,
          currentDrawdownPercent: account.currentDrawdownPercent || account.maxDrawdown || 0,
          currentDailyLossPercent: account.dailyPnlPercent || 0,
          currencyExposureUSD,
        },
      };
    }

    // 9. Max Daily Loss check
    const currentDailyLossPercent = Math.abs(Math.min(0, account.dailyPnlPercent || 0));
    if (currentDailyLossPercent >= settings.maxDailyLossPercent) {
      return {
        approved: false,
        rejectionReason: `Daily Loss Limit (${settings.maxDailyLossPercent}%) reached today. New positions blocked until tomorrow's session.`,
        rejectionCode: 'RISK_MAX_DAILY_LOSS_EXCEEDED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 10. Max Total Drawdown Circuit Breaker check
    const currentDrawdown = account.currentDrawdownPercent || account.maxDrawdown || 0;
    if (currentDrawdown >= settings.maxTotalDrawdownPercent) {
      return {
        approved: false,
        rejectionReason: `Emergency Drawdown Circuit Breaker active (${currentDrawdown.toFixed(1)}% >= ${settings.maxTotalDrawdownPercent}%). Trading suspended.`,
        rejectionCode: 'RISK_MAX_DRAWDOWN_EXCEEDED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    return {
      approved: true,
      riskMetrics: {
        estimatedRiskUSD: riskUSD,
        riskPercentOfEquity: riskPercent,
        requiredMarginUSD: requiredMargin,
        estimatedRewardUSD: rewardUSD,
        riskRewardRatio: rrRatio,
        currentDrawdownPercent: currentDrawdown,
        currentDailyLossPercent,
        currencyExposureUSD,
      },
    };
  }

  private emptyMetrics() {
    return {
      estimatedRiskUSD: 0,
      riskPercentOfEquity: 0,
      requiredMarginUSD: 0,
      estimatedRewardUSD: 0,
      riskRewardRatio: 0,
      currentDrawdownPercent: 0,
      currentDailyLossPercent: 0,
    };
  }
}

export const riskEngine = new InstitutionalRiskEngine();
