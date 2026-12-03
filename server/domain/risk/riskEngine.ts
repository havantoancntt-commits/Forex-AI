import { tradingDb, AccountState, RiskSettings, StoredPosition } from '../../infrastructure/database/tradingDb';
import { marketDataProvider, PAIR_CONFIGS } from '../market/marketDataProvider';
import { DataMode } from '../market/types';
import { currencyConversionService } from '../market/currencyConversionService';
import { economicCalendarService } from '../market/economicCalendarService';
import { calculateMarketSessions } from '../market/marketAnalytics';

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
    | 'RISK_MARGIN_UNAVAILABLE'
    | 'RISK_PIP_VALUE_UNAVAILABLE'
    | 'RISK_MAX_POSITIONS_REACHED'
    | 'RISK_RR_RATIO_INSUFFICIENT'
    | 'RISK_MARKET_CLOSED'
    | 'RISK_CORRELATION_LIMIT'
    | 'RISK_SPREAD_TOO_HIGH'
    | 'RISK_SYMBOL_RESTRICTED'
    | 'RISK_SESSION_RESTRICTED'
    | 'RISK_UNAUTHORIZED_ACCOUNT'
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
    const globalSwitch = this.activeKillSwitches.get('GLOBAL:ALL');
    if (globalSwitch) {
      return { active: true, reason: `Global Emergency Kill Switch is active: ${globalSwitch.reason}` };
    }

    if (params.userId) {
      const userSwitch = this.activeKillSwitches.get(`USER:${params.userId}`);
      if (userSwitch) return { active: true, reason: `User Kill Switch active: ${userSwitch.reason}` };
    }

    if (params.accountId) {
      const accSwitch = this.activeKillSwitches.get(`ACCOUNT:${params.accountId}`);
      if (accSwitch) return { active: true, reason: `Account Kill Switch active: ${accSwitch.reason}` };
    }

    if (params.strategyName) {
      const stratSwitch = this.activeKillSwitches.get(`STRATEGY:${params.strategyName}`);
      if (stratSwitch) return { active: true, reason: `Strategy Kill Switch active: ${stratSwitch.reason}` };
    }

    if (params.symbol) {
      const symSwitch = this.activeKillSwitches.get(`SYMBOL:${params.symbol.toUpperCase()}`);
      if (symSwitch) return { active: true, reason: `Symbol Kill Switch active: ${symSwitch.reason}` };
    }

    return { active: false };
  }

  /**
   * Pre-Trade Risk Gatekeeper: Evaluates all institutional constraints with strict tenant scoping and fail-closed guards.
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
    settingsOverride?: Partial<RiskSettings>;
    accountOverride?: AccountState;
    openPositionsOverride?: StoredPosition[];
  }): OrderRiskAssessment {
    const symbol = (order.symbol || '').toUpperCase().trim();

    // 0. Kill Switch Gate
    const killCheck = this.isKillSwitchActive({
      userId: order.userId,
      accountId: order.accountId,
      strategyName: order.strategyName,
      symbol,
    });
    if (killCheck.active) {
      return {
        approved: false,
        rejectionReason: killCheck.reason,
        rejectionCode: 'RISK_KILL_SWITCH_ACTIVE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 0b. Account Ownership Cross-Check (when scoped owner is explicitly registered)
    if (order.userId && order.accountId) {
      const registeredOwner = tradingDb.getScopedAccountOwner(order.accountId);
      if (registeredOwner && registeredOwner !== order.userId) {
        return {
          approved: false,
          rejectionReason: `FORBIDDEN: Account ${order.accountId} is owned by another user and cannot be traded by ${order.userId}.`,
          rejectionCode: 'RISK_UNAUTHORIZED_ACCOUNT',
          riskMetrics: this.emptyMetrics(),
        };
      }
    }

    const baseSettings = tradingDb.getRiskSettings(order.userId, order.accountId);
    const settings: RiskSettings = order.settingsOverride
      ? { ...baseSettings, ...order.settingsOverride }
      : baseSettings;
    const account = order.accountOverride || tradingDb.getAccount(order.userId, order.accountId);
    const openPositions = order.openPositionsOverride || tradingDb.getOpenPositions(order.userId, order.accountId);

    // 0c. Symbol Restriction & Session Policy Enforcement
    if (Array.isArray(settings.symbolRestrictions) && settings.symbolRestrictions.length > 0) {
      const restrictedSet = new Set(settings.symbolRestrictions.map(s => String(s).toUpperCase().trim()));
      if (restrictedSet.has(symbol)) {
        return {
          approved: false,
          rejectionReason: `Symbol ${symbol} is restricted by current account risk policy.`,
          rejectionCode: 'RISK_SYMBOL_RESTRICTED',
          riskMetrics: this.emptyMetrics(),
        };
      }
    }

    if (settings.tradingSessions) {
      const { sessions } = calculateMarketSessions();
      const s = settings.tradingSessions;
      const asianOn = s.asian !== false;
      const londonOn = s.london !== false;
      const nyOn = s.newYork !== false;
      if (!asianOn || !londonOn || !nyOn) {
        const activeAllowed = sessions.some(sess => {
          if (!sess.isOpen) return false;
          if (sess.name === 'Tokyo' || sess.name === 'Sydney') return asianOn;
          if (sess.name === 'London') return londonOn;
          if (sess.name === 'New York') return nyOn;
          return true;
        });
        if (!activeAllowed) {
          return {
            approved: false,
            rejectionReason: `Trading outside permitted institutional market sessions is disabled by risk policy.`,
            rejectionCode: 'RISK_SESSION_RESTRICTED',
            riskMetrics: this.emptyMetrics(),
          };
        }
      }
    }

    // 1. Strict Mode-Separated Market Quote Resolution (NO LIVE -> DEMO silent fallback!)
    const dataMode: DataMode = order.accountMode === 'live' ? 'LIVE' : 'DEMO';
    const quote = marketDataProvider.getQuote(symbol, dataMode);

    if (
      !quote ||
      !Number.isFinite(quote.bid) ||
      !Number.isFinite(quote.ask) ||
      quote.bid <= 0 ||
      quote.ask <= 0 ||
      quote.ask < quote.bid
    ) {
      return {
        approved: false,
        rejectionReason: `Symbol ${symbol} has no valid ${dataMode} pricing quote available. Order rejected fail-closed.`,
        rejectionCode: 'RISK_MARKET_CLOSED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 1b. Authoritative LIVE Quote & Freshness Validation
    const config = PAIR_CONFIGS[symbol];
    if (config?.isForex && quote.feedStatus === 'WEEKEND_CLOSED' && !settings.weekendTradingAllowed) {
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
        quote.sourceClassification === 'DEMO' ||
        quote.sourceClassification === 'SIMULATED' ||
        quote.isSyntheticSpread ||
        quote.isAuthoritativeExecutionPrice === false)
    ) {
      return {
        approved: false,
        rejectionReason: `NON_AUTHORITATIVE_QUOTE: Live quote for ${symbol} comes from ${quote.sourceClassification || 'AGGREGATED_REFERENCE'} (${quote.dataSource || quote.provider}) with synthetic spread and cannot be used for live execution.`,
        rejectionCode: 'NON_AUTHORITATIVE_QUOTE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    if (
      dataMode === 'LIVE' &&
      (quote.feedStatus === 'STALE' ||
        quote.feedStatus === 'DISCONNECTED' ||
        Date.now() - (quote.receivedAt || quote.timestamp) > 10000)
    ) {
      return {
        approved: false,
        rejectionReason: `Live quote for ${symbol} is stale or disconnected (>10s old). Order blocked to prevent stale fill.`,
        rejectionCode: 'MARKET_DATA_STALE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 2. High-Impact News Blackout Check
    const newsCheck = economicCalendarService.isUnderNewsBlackout(symbol, settings.blockHighImpactNewsMinutes || 15);
    if (newsCheck.isBlackout && newsCheck.event) {
      return {
        approved: false,
        rejectionReason: `High-Impact News Blackout active for ${symbol} (${newsCheck.event.title}). Trading restricted ${settings.blockHighImpactNewsMinutes || 15}m around event release.`,
        rejectionCode: 'RISK_NEWS_BLACKOUT',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 2b. Equity & Balance Fail-Closed Guard
    if (!Number.isFinite(account.equity) || account.equity <= 0 || !Number.isFinite(account.balance) || account.balance <= 0) {
      return {
        approved: false,
        rejectionReason: `Invalid or depleted account equity ($${account.equity}). Capital protection lock engaged.`,
        rejectionCode: 'RISK_MAX_DRAWDOWN_EXCEEDED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 3. Max Open Positions Check (strictly scoped to current account/user open positions)
    if (openPositions.length >= settings.maxOpenPositions) {
      return {
        approved: false,
        rejectionReason: `Max open positions limit (${settings.maxOpenPositions}) reached. Close an active trade first.`,
        rejectionCode: 'RISK_MAX_POSITIONS_REACHED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 3b. Currency Exposure & Correlation Guard using Real Instrument Contract Sizes
    const baseCcy = config?.baseAsset || symbol.slice(0, 3);
    const quoteCcy = config?.quoteAsset || symbol.slice(3, 6);
    const currencyExposureUSD: Record<string, number> = {};
    let sameDirectionCorrelatedCount = 0;

    for (const pos of openPositions) {
      const pCfg = PAIR_CONFIGS[pos.symbol];
      const pBase = pCfg?.baseAsset || pos.symbol.slice(0, 3);
      const pQuote = pCfg?.quoteAsset || pos.symbol.slice(3, 6);
      const posNotionalUSD = currencyConversionService.getInstrumentExposureUSD(pos.symbol, pos.lots, dataMode);
      const dirSign = pos.type === 'BUY' ? 1 : -1;
      currencyExposureUSD[pBase] = (currencyExposureUSD[pBase] || 0) + posNotionalUSD * dirSign;
      currencyExposureUSD[pQuote] = (currencyExposureUSD[pQuote] || 0) - posNotionalUSD * dirSign;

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

    const orderNotionalUSD = currencyConversionService.getInstrumentExposureUSD(symbol, order.lots, dataMode);
    const orderDirSign = order.type === 'BUY' ? 1 : -1;
    currencyExposureUSD[baseCcy] = parseFloat(((currencyExposureUSD[baseCcy] || 0) + orderNotionalUSD * orderDirSign).toFixed(2));
    currencyExposureUSD[quoteCcy] = parseFloat(((currencyExposureUSD[quoteCcy] || 0) - orderNotionalUSD * orderDirSign).toFixed(2));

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

    // 4. Spread Ceiling Check (honoring configured maxSpreadPips or 4x instrument base spread)
    const maxSpreadLimit =
      settings.maxSpreadPips && settings.maxSpreadPips > 0
        ? settings.maxSpreadPips
        : (config?.baseSpreadPips || 2.0) * 4;
    if (!Number.isFinite(quote.spreadPips) || quote.spreadPips > maxSpreadLimit) {
      return {
        approved: false,
        rejectionReason: `Spread (${quote.spreadPips} pips) exceeds acceptable risk tolerance threshold (${maxSpreadLimit} pips). Order blocked to prevent slippage.`,
        rejectionCode: 'RISK_SPREAD_TOO_HIGH',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 5. Fail-Closed Margin Requirement Check
    const requiredMargin = marketDataProvider.calculateMargin(symbol, order.lots, settings.maxLeverage, dataMode);
    if (!Number.isFinite(requiredMargin) || requiredMargin <= 0) {
      return {
        approved: false,
        rejectionReason: `RISK_MARGIN_UNAVAILABLE: Required margin cannot be deterministically computed for ${symbol} in ${dataMode} mode.`,
        rejectionCode: 'RISK_MARGIN_UNAVAILABLE',
        riskMetrics: this.emptyMetrics(),
      };
    }

    if (account.freeMargin < requiredMargin) {
      return {
        approved: false,
        rejectionReason: `Insufficient Free Margin. Required: $${requiredMargin.toFixed(2)}, Available: $${account.freeMargin.toFixed(2)}.`,
        rejectionCode: 'RISK_INSUFFICIENT_MARGIN',
        riskMetrics: {
          ...this.emptyMetrics(),
          requiredMarginUSD: requiredMargin,
        },
      };
    }

    // 6. Hard Stop Loss Enforcement
    if (settings.hardStopLossRequired && (!order.stopLoss || order.stopLoss <= 0)) {
      return {
        approved: false,
        rejectionReason: `Institutional Hard Stop Loss is mandatory under current risk policy. Please set a valid SL.`,
        rejectionCode: 'RISK_HARD_SL_REQUIRED',
        riskMetrics: this.emptyMetrics(),
      };
    }

    // 7. Pip Value & Exact SL Risk USD Computation (NO silent fallback to 0 on missing FX rate!)
    const entryPrice = order.type === 'BUY' ? quote.ask : quote.bid;
    const pipConv = currencyConversionService.getPipValue(symbol, order.lots, account.currency || 'USD', dataMode);
    const hasSLOrTP = Boolean((order.stopLoss && order.stopLoss > 0) || (order.takeProfit && order.takeProfit > 0));

    if (hasSLOrTP && (pipConv.status !== 'AVAILABLE' || !Number.isFinite(pipConv.pipValue) || pipConv.pipValue <= 0)) {
      return {
        approved: false,
        rejectionReason: `RISK_PIP_VALUE_UNAVAILABLE: Authoritative USD pip conversion unavailable (${pipConv.status}) for ${symbol} in ${dataMode} mode.`,
        rejectionCode: 'RISK_PIP_VALUE_UNAVAILABLE',
        riskMetrics: {
          ...this.emptyMetrics(),
          requiredMarginUSD: requiredMargin,
        },
      };
    }

    let riskUSD = 0;
    let rewardUSD = 0;
    let rrRatio = 0;

    if (order.stopLoss && order.stopLoss > 0) {
      // Validate SL direction first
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

      const slDist = Math.abs(entryPrice - order.stopLoss);
      const slPips = slDist * (config?.pipMultiplier || 10000);
      riskUSD = parseFloat((slPips * pipConv.pipValue).toFixed(2));
      if (!Number.isFinite(riskUSD) || riskUSD <= 0) {
        return {
          approved: false,
          rejectionReason: `Calculated stop-loss risk must be strictly positive (got $${riskUSD}).`,
          rejectionCode: 'RISK_PIP_VALUE_UNAVAILABLE',
          riskMetrics: this.emptyMetrics(),
        };
      }
    }

    if (order.takeProfit && order.takeProfit > 0) {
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

      const tpDist = Math.abs(order.takeProfit - entryPrice);
      const tpPips = tpDist * (config?.pipMultiplier || 10000);
      rewardUSD = parseFloat((tpPips * pipConv.pipValue).toFixed(2));
      rrRatio = riskUSD > 0 ? parseFloat((rewardUSD / riskUSD).toFixed(2)) : 0;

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
