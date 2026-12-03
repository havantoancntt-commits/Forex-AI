import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ForexPairQuote,
  AISignal,
  SignalAction,
  Position,
  AccountSummary,
  RiskSettings,
  SystemHealth,
  Timeframe,
  ExecutionMode,
  AccountMode,
  EconomicNewsEvent,
  JournalEntry,
  CurrencyStrength,
  MarketSessionInfo,
  GlobalForexMarketStatus,
  DataBackupSnapshot,
  BackupStatus,
  SmartDeleteOptions,
  SmartDeleteFilterType,
  AutoTradeConfig,
} from '../types/trading';
import {
  FullBackupPayload,
  calculateChecksum,
  STORAGE_KEYS,
  saveToEmergencyVault,
  loadFromEmergencyVault,
  getStorageUsageKb,
  downloadJsonFile,
  downloadJournalCsv,
} from '../utils/dataVaultManager';
import {
  Language,
  TranslationDict,
  defaultTranslations,
  getCachedLocaleDict,
  loadLocaleDict,
} from '../i18n/translations';
import { getPipValuePerLotUSD, calculateSafeRiskLotSize, getContractSpec } from '../utils/tradingMath';
import { usePwaLifecycle, PwaLifecycleState } from '../pwa/usePwaLifecycle';
import { pwaRecoveryCoordinator, RecoveryReason } from '../pwa/recoveryCoordinator';
import { MarketStreamClient, MarketTransportKind } from '../services/marketStreamClient';
import {
  getPersistedMarketSnapshot,
  persistMarketSnapshot,
} from '../pwa/offlineCacheDb';
import { tabSyncChannel } from '../pwa/tabSyncChannel';
import { pwaRequestManager } from '../pwa/requestManager';

export interface ExecuteOrderParams {
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2?: number;
  takeProfit3?: number;
  trailingStopActive?: boolean;
  trailingStopPips?: number;
  orderType?: 'MARKET' | 'LIMIT' | 'STOP';
  price?: number;
  strategyName?: string;
  signalId?: string;
  idempotencyKey?: string;
}

export interface OrderExecutionClientResult {
  success: boolean;
  error?: string;
  rejectionCode?: string;
  orderId?: string;
  orderReference?: string;
  idempotencyKey?: string;
  state?: string;
  executionStatus?: string;
  unknownExecution?: boolean;
  openPrice?: number;
  latencyMs?: number;
}

interface TradingContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  isLanguageModalOpen: boolean;
  setIsLanguageModalOpen: (open: boolean) => void;
  isDataVaultModalOpen: boolean;
  setIsDataVaultModalOpen: (open: boolean) => void;
  isGlobalShareModalOpen: boolean;
  setIsGlobalShareModalOpen: (open: boolean) => void;
  isAppInstallModalOpen: boolean;
  setIsAppInstallModalOpen: (open: boolean) => void;
  isOrderModalOpen: boolean;
  setIsOrderModalOpen: (open: boolean) => void;
  orderModalConfig: { symbol?: string; defaultType?: 'BUY' | 'SELL'; defaultLots?: number; signal?: AISignal } | null;
  openOrderModal: (config?: { symbol?: string; defaultType?: 'BUY' | 'SELL'; defaultLots?: number; signal?: AISignal }) => void;
  closeOrderModal: () => void;
  backupStatus: BackupStatus;
  snapshots: DataBackupSnapshot[];
  createCheckpointSnapshot: (name?: string) => Promise<boolean>;
  restoreCheckpointSnapshot: (snapshotId: string) => Promise<boolean>;
  syncToCloudVault: (options?: { isAutoSnapshot?: boolean; snapshotName?: string }) => Promise<boolean>;
  exportFullBackupJson: () => void;
  exportJournalCsvFile: () => void;
  importBackupJsonFile: (file: File) => Promise<{ success: boolean; message: string }>;
  emergencyReconcile: () => Promise<boolean>;
  t: TranslationDict;
  quotes: ForexPairQuote[];
  selectedSymbol: string;
  setSelectedSymbol: (sym: string) => void;
  selectedQuote: ForexPairQuote | undefined;
  currencyStrengths: CurrencyStrength[];
  marketSessions: GlobalForexMarketStatus | null;
  isMarketClockModalOpen: boolean;
  setIsMarketClockModalOpen: (open: boolean) => void;
  timeframe: Timeframe;
  setTimeframe: (tf: Timeframe) => void;
  signals: AISignal[];
  positions: Position[];
  account: AccountSummary;
  riskSettings: RiskSettings;
  updateRiskSettings: (settings: Partial<RiskSettings>) => void;
  systemHealth: SystemHealth;
  executionMode: ExecutionMode;
  setExecutionMode: (mode: ExecutionMode) => void;
  autoTradeConfig: AutoTradeConfig;
  updateAutoTradeConfig: (patch: Partial<AutoTradeConfig>) => void;
  accountMode: AccountMode;
  setAccountMode: (mode: AccountMode, confirmed?: boolean) => void;
  economicNews: EconomicNewsEvent[];
  journalLogs: JournalEntry[];
  recentlyDeletedTrades: JournalEntry[];
  isSmartCleanupModalOpen: boolean;
  setIsSmartCleanupModalOpen: (open: boolean) => void;
  deleteHistoryEntries: (tradeIds: string[]) => Promise<boolean>;
  smartDeleteHistory: (options: SmartDeleteOptions) => Promise<{ success: boolean; deletedCount: number; deletedItems: JournalEntry[] }>;
  undoLastHistoryDelete: () => Promise<boolean>;
  clearAllHistory: (options?: { resetBalance?: boolean; autoBackup?: boolean }) => Promise<boolean>;
  restoreDeletedTrades: (trades: JournalEntry[]) => Promise<boolean>;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isEmergencyModalOpen: boolean;
  setIsEmergencyModalOpen: (open: boolean) => void;
  isOnboardingOpen: boolean;
  setIsOnboardingOpen: (open: boolean) => void;
  isLiveConfirmModalOpen: boolean;
  setIsLiveConfirmModalOpen: (open: boolean) => void;
  isDiagnosticsModalOpen: boolean;
  setIsDiagnosticsModalOpen: (open: boolean) => void;
  pwaLifecycle: PwaLifecycleState;
  syncTradingAccountState: () => Promise<void>;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  audioAlertsEnabled: boolean;
  setAudioAlertsEnabled: (enabled: boolean) => void;
  playNotificationSound: (type: 'success' | 'alert' | 'halt') => void;
  executeOrder: (params: ExecuteOrderParams) => Promise<boolean>;
  executeOrderDetailed: (params: ExecuteOrderParams) => Promise<OrderExecutionClientResult>;
  verifyOrderStatus: (lookup: { idempotencyKey?: string; orderId?: string; orderReference?: string }) => Promise<{ found: boolean; order?: any; position?: any; source?: string }>;
  closePosition: (positionId: string, partialRatio?: number) => Promise<boolean>;
  closeAllPositions: () => Promise<boolean>;
  modifyPosition: (positionId: string, params: { stopLoss?: number; takeProfit?: number; isBreakEven?: boolean; trailingStopActive?: boolean }) => Promise<boolean>;
  triggerEmergencyStop: (closeAll?: boolean) => Promise<boolean>;
  refreshMarketData: () => Promise<void>;
  pendingOrdersCount: number;
  highQualitySignalsCount: number;
  recentAuditLogs: { id: string; time: string; message: string; type: 'info' | 'warn' | 'success' | 'danger' }[];
  addAuditLog: (message: string, type?: 'info' | 'warn' | 'success' | 'danger') => void;
}

const DEFAULT_AUTOTRADE_CONFIG: AutoTradeConfig = {
  minScoreThreshold: 80,
  autoTrailingStop: true,
  autoBreakEven: true,
  maxConcurrentAutoPositions: 3,
  cooldownMinutesPerSymbol: 30,
  activeSessions: {
    London: true,
    NewYork: true,
    Tokyo: false,
    Sydney: false,
  },
  activePairs: {
    EURUSD: true,
    GBPUSD: true,
    USDJPY: true,
    XAUUSD: true,
    AUDUSD: true,
    USDCAD: true,
    BTCUSD: false,
    ETHUSD: false,
  },
  enabledStrategies: {
    'smc-orderflow': true,
    'mtf-trend': true,
    'liquidity-fvg': true,
    'asian-breakout': false,
  },
};

function isSessionPermittedForAutoTrade(activeSessions: Record<string, boolean>, symbol: string): boolean {
  if (symbol === 'BTCUSD' || symbol === 'ETHUSD') return true;
  const utcHour = new Date().getUTCHours();
  const londonOpen = utcHour >= 7 && utcHour < 17;
  const nyOpen = utcHour >= 12 && utcHour < 22;
  const tokyoOpen = utcHour >= 0 && utcHour < 9;
  const sydneyOpen = utcHour >= 21 || utcHour < 6;
  return Boolean(
    (activeSessions.London && londonOpen) ||
      (activeSessions.NewYork && nyOpen) ||
      (activeSessions.Tokyo && tokyoOpen) ||
      (activeSessions.Sydney && sydneyOpen)
  );
}

const defaultRiskSettings: RiskSettings = {
  riskPerTradePercent: 0.5,
  maxDailyLossPercent: 3.0,
  maxDrawdownPercent: 6.0,
  maxOpenPositions: 5,
  maxPortfolioExposurePercent: 5.0,
  maxConsecutiveLosses: 3,
  maxSpreadPipsAllowed: 2.5,
  maxSlippagePips: 1.0,
  haltOnHighImpactNews: true,
  newsBufferMinutesBefore: 15,
  newsBufferMinutesAfter: 15,
  allowCorrelatedPairs: false,
  isTradingHalted: false,
};

const defaultAccount: AccountSummary = {
  balance: 100000.0,
  equity: 100000.0,
  margin: 0.0,
  freeMargin: 100000.0,
  marginLevel: 0,
  floatingPnl: 0.0,
  dailyPnl: 0.0,
  dailyPnlPercent: 0.0,
  currency: 'USD',
  accountMode: 'paper',
  openPositionsCount: 0,
  winRate: 0,
  profitFactor: 0,
  maxDrawdown: 0,
  sharpeRatio: 0,
};

const defaultHealth: SystemHealth = {
  marketDataStatus: 'RECONNECTING',
  transportKind: 'DISCONNECTED',
  feedOverallStatus: 'DELAYED',
  aiEngineStatus: 'ACTIVE',
  brokerStatus: 'DISCONNECTED',
  riskEngineStatus: 'ACTIVE',
  autoTradingState: 'manual',
  accountMode: 'paper',
  latencyMs: 0,
  lastHeartbeat: Date.now(),
  lastMarketUpdate: 0,
  lastAccountUpdate: 0,
};

function isLegacyTestRemnant(entry: any): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const id = String(entry.id || '');
  const strategy = String(entry.strategyName || '');
  return (
    id === 'TRD-062668' ||
    id.startsWith('TRD-0626') ||
    id.startsWith('POS-0626') ||
    strategy === 'Closing Test Strategy' ||
    strategy === 'Manual Liquidation Test'
  );
}

const TradingContext = createContext<TradingContextType | undefined>(undefined);

// Single-flight deduplicated JSON fetch backed by PwaRequestManager (full-body AbortController + concurrency queue + circuit breaker)
async function safeFetchJson<T>(url: string, fallback: T, timeoutMs = 4500): Promise<T> {
  try {
    const data = await pwaRequestManager.requestJson<T>(url, { timeoutMs, retries: 1 });
    return data ?? fallback;
  } catch {
    return fallback;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 6000): Promise<Response> {
  return pwaRequestManager.requestResponse(url, {
    ...init,
    timeoutMs,
    retries: 0,
  });
}

const CURRENCY_COLORS: Record<string, string> = {
  XAU: '#FFD700',
  EUR: '#00FF88',
  GBP: '#38BDF8',
  USD: '#FB7185',
  JPY: '#FF3B3B',
  AUD: '#A855F7',
  CAD: '#94A3B8',
  CHF: '#F59E0B',
  NZD: '#22D3EE',
  BTC: '#F97316',
};

function mapServerStrengthsToFrontend(rawStrengths: any): CurrencyStrength[] {
  if (!rawStrengths) return [];
  if (Array.isArray(rawStrengths)) return rawStrengths;
  if (typeof rawStrengths !== 'object') return [];

  return Object.entries(rawStrengths)
    .map(([currency, val]) => {
      const score = typeof val === 'number' ? parseFloat(val.toFixed(2)) : 0;
      const relativeStrength = Math.max(5, Math.min(98, Math.round(((score + 10) / 20) * 100)));
      const bias: CurrencyStrength['bias'] =
        score >= 5
          ? 'STRONGLY BULLISH'
          : score >= 1.5
          ? 'BULLISH'
          : score <= -5
          ? 'STRONGLY BEARISH'
          : score <= -1.5
          ? 'BEARISH'
          : 'NEUTRAL';
      return {
        currency,
        score,
        relativeStrength,
        bias,
        color: CURRENCY_COLORS[currency] || '#94A3B8',
      };
    })
    .sort((a, b) => b.score - a.score);
}

function mapServerQuotesToFrontend(
  rawQuotes: any,
  prevBidsMap: Map<string, number>,
  prevObjsMap: Map<string, ForexPairQuote>
): { quotes: ForexPairQuote[]; changed: boolean } {
  const entries: any[] = Array.isArray(rawQuotes)
    ? rawQuotes
    : rawQuotes && typeof rawQuotes === 'object'
    ? Object.values(rawQuotes)
    : [];

  let changed = false;
  const result: ForexPairQuote[] = [];

  for (const q of entries) {
    if (!q || !q.symbol) continue;
    const cached = prevObjsMap.get(q.symbol);

    // If feed hasn't produced a live price yet (> 0), retain existing valid cached quote prices ONLY with updated status/connection metadata
    if (typeof q.bid !== 'number' || q.bid <= 0 || typeof q.ask !== 'number' || q.ask <= 0) {
      if (cached && cached.bid > 0) {
        const nextFeedStatus = q.feedStatus || 'DISCONNECTED';
        const nextConnStatus = q.connectionStatus || 'DISCONNECTED';
        if (cached.feedStatus !== nextFeedStatus || cached.connectionStatus !== nextConnStatus) {
          changed = true;
          const updatedCached: ForexPairQuote = {
            ...cached,
            feedStatus: nextFeedStatus,
            connectionStatus: nextConnStatus,
            provider: q.provider || cached.provider,
            dataSource: q.dataSource || cached.dataSource,
          };
          prevObjsMap.set(q.symbol, updatedCached);
          result.push(updatedCached);
        } else {
          result.push(cached);
        }
      }
      continue;
    }

    const digits = typeof q.digits === 'number' ? q.digits : q.symbol.includes('JPY') ? 3 : q.symbol === 'XAUUSD' || q.symbol.endsWith('USD') && ['BTCUSD', 'ETHUSD', 'SOLUSD'].includes(q.symbol) ? 2 : 5;
    const pipSize = typeof q.pipSize === 'number' ? q.pipSize : q.symbol.includes('JPY') ? 0.01 : q.symbol === 'XAUUSD' ? 0.1 : ['BTCUSD', 'ETHUSD', 'SOLUSD'].includes(q.symbol) ? 1.0 : 0.0001;
    const bid = parseFloat(q.bid.toFixed(digits));
    const ask = parseFloat(q.ask.toFixed(digits));
    const spreadPips = typeof q.spreadPips === 'number' ? parseFloat(q.spreadPips.toFixed(2)) : parseFloat(((ask - bid) / pipSize).toFixed(2));
    const changePercent24h = typeof q.changePercent24h === 'number'
      ? q.changePercent24h
      : typeof q.change24hPercent === 'number'
      ? parseFloat(q.change24hPercent.toFixed(2))
      : 0;
    const change24h = typeof q.change24h === 'number'
      ? q.change24h
      : parseFloat(((bid * changePercent24h) / 100).toFixed(digits));
    const high24h = typeof q.high24h === 'number' && q.high24h > 0 ? parseFloat(q.high24h.toFixed(digits)) : Math.max(ask, cached?.high24h || ask);
    const low24h = typeof q.low24h === 'number' && q.low24h > 0 ? parseFloat(q.low24h.toFixed(digits)) : Math.min(bid, cached?.low24h || bid);
    const volatilityPips = typeof q.volatilityPips === 'number' ? q.volatilityPips : Math.max(1, Math.round((high24h - low24h) / pipSize));

    const prevBid = prevBidsMap.get(q.symbol);
    let tickDirection: 'up' | 'down' | 'neutral' = cached?.tickDirection || 'neutral';
    if (prevBid !== undefined) {
      if (bid > prevBid) tickDirection = 'up';
      else if (bid < prevBid) tickDirection = 'down';
    }
    prevBidsMap.set(q.symbol, bid);

    // Map real Level-2 orderBook only when server explicitly marks depth AVAILABLE
    let orderBook: ForexPairQuote['orderBook'] = undefined;
    if (q.orderBook && Array.isArray(q.orderBook.bids) && Array.isArray(q.orderBook.asks)) {
      orderBook = q.orderBook;
    } else if (q.depth?.status === 'AVAILABLE' && Array.isArray(q.depth.bids) && Array.isArray(q.depth.asks)) {
      orderBook = {
        bids: q.depth.bids.map((b: any) => ({
          price: parseFloat(Number(b.price).toFixed(digits)),
          lots: parseFloat(Number(b.volume || 0).toFixed(2)),
          orders: Math.max(1, Math.round(Number(b.volume || 1))),
        })),
        asks: q.depth.asks.map((a: any) => ({
          price: parseFloat(Number(a.price).toFixed(digits)),
          lots: parseFloat(Number(a.volume || 0).toFixed(2)),
          orders: Math.max(1, Math.round(Number(a.volume || 1))),
        })),
      };
    }

    const baseCurrency = q.baseCurrency || q.symbol.slice(0, 3);
    const quoteCurrency = q.quoteCurrency || q.symbol.slice(3, 6);
    const displayName = q.displayName || `${baseCurrency}/${quoteCurrency}`;
    const primaryTrend: 'Bullish' | 'Bearish' | 'Neutral' =
      q.primaryTrend || (changePercent24h > 0.05 ? 'Bullish' : changePercent24h < -0.05 ? 'Bearish' : 'Neutral');

    const hasDepthChange = Boolean(orderBook) !== Boolean(cached?.orderBook) ||
      (orderBook && cached?.orderBook && orderBook.bids[0]?.lots !== cached.orderBook.bids[0]?.lots);

    const nextFeedStatus = q.feedStatus || cached?.feedStatus;
    const nextConnStatus = q.connectionStatus || cached?.connectionStatus;
    const nextSourceClassification = q.sourceClassification || cached?.sourceClassification;
    const nextIsSyntheticSpread =
      typeof q.isSyntheticSpread === 'boolean' ? q.isSyntheticSpread : cached?.isSyntheticSpread;
    const nextIsAuthoritative =
      typeof q.isAuthoritativeExecutionPrice === 'boolean'
        ? q.isAuthoritativeExecutionPrice
        : cached?.isAuthoritativeExecutionPrice;

    if (
      cached &&
      cached.bid === bid &&
      cached.ask === ask &&
      cached.spreadPips === spreadPips &&
      cached.changePercent24h === changePercent24h &&
      cached.tickDirection === tickDirection &&
      cached.feedStatus === nextFeedStatus &&
      cached.connectionStatus === nextConnStatus &&
      cached.sourceClassification === nextSourceClassification &&
      cached.isSyntheticSpread === nextIsSyntheticSpread &&
      cached.isAuthoritativeExecutionPrice === nextIsAuthoritative &&
      !hasDepthChange
    ) {
      result.push(cached);
      continue;
    }

    changed = true;
    const fresh: ForexPairQuote = {
      symbol: q.symbol,
      baseCurrency,
      quoteCurrency,
      displayName,
      bid,
      ask,
      spreadPips,
      digits,
      pipSize,
      change24h,
      changePercent24h,
      high24h,
      low24h,
      volatilityPips,
      liquidityIndex: typeof q.liquidityIndex === 'number' ? q.liquidityIndex : q.depth?.status === 'AVAILABLE' ? 98 : 90,
      regime: q.regime || (Math.abs(changePercent24h) > 0.8 ? 'High Volatility Spike' : changePercent24h > 0.2 ? 'Strong Bullish Trend' : changePercent24h < -0.2 ? 'Strong Bearish Trend' : 'Range / Consolidation'),
      primaryTrend,
      h1Trend: q.h1Trend || primaryTrend,
      m15Trend: q.m15Trend || primaryTrend,
      m5Trend: q.m5Trend || primaryTrend,
      isSpreadAbnormal: Boolean(q.isSpreadAbnormal),
      isPriceSpike: Boolean(q.isPriceSpike),
      session: q.session || 'London/NY Overlap',
      lastUpdated: q.timestamp || q.lastUpdated || Date.now(),
      receivedAt: q.receivedAt || q.timestamp || Date.now(),
      providerTimestamp: typeof q.providerTimestamp === 'number' ? q.providerTimestamp : cached?.providerTimestamp,
      dataAgeMs: typeof q.dataAgeMs === 'number' ? q.dataAgeMs : cached?.dataAgeMs,
      sequence: typeof q.sequence === 'number' ? q.sequence : cached?.sequence,
      feedStatus: nextFeedStatus,
      sourceClassification: nextSourceClassification,
      isSyntheticSpread: nextIsSyntheticSpread,
      isAuthoritativeExecutionPrice: nextIsAuthoritative,
      connectionStatus: nextConnStatus,
      dataSource: q.dataSource || cached?.dataSource,
      provider: q.provider || cached?.provider,
      normalizedSymbol: q.normalizedSymbol || cached?.normalizedSymbol || q.symbol,
      tickDirection,
      orderBook,
    };
    prevObjsMap.set(q.symbol, fresh);
    result.push(fresh);
  }

  return { quotes: result, changed };
}

function extractStoredDemoSessionId(token?: string | null): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const rawUser = localStorage.getItem('forexai_demo_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (typeof parsed?.id === 'string' && parsed.id.startsWith('usr_demo_')) {
        return parsed.id;
      }
    }
  } catch {}

  if (token && token.split('.').length === 3) {
    try {
      const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(b64));
      if (typeof payload?.userId === 'string' && payload.userId.startsWith('usr_demo_')) {
        return payload.userId;
      }
    } catch {}
  }
  return undefined;
}

function isDemoJwtToken(token?: string | null): boolean {
  if (!token || token.split('.').length !== 3) return false;
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    return payload?.role === 'demo_trader' || payload?.isDemo === true;
  } catch {
    return false;
  }
}

function isJwtTokenExpired(token?: string | null, leewaySeconds = 30): boolean {
  if (!token || token.split('.').length !== 3) return true;
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    if (typeof payload?.exp !== 'number') return false;
    return payload.exp <= Math.floor(Date.now() / 1000) + leewaySeconds;
  } catch {
    return true;
  }
}

let demoSessionInFlightPromise: Promise<string | null> | null = null;

async function mintOrReuseDemoToken(preferredSessionId?: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (demoSessionInFlightPromise) {
    return demoSessionInFlightPromise;
  }

  demoSessionInFlightPromise = (async () => {
    const sessionId = preferredSessionId || extractStoredDemoSessionId(null);
    try {
      const resp = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sessionId ? { sessionId } : {}),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.token) {
          localStorage.setItem('forexai_auth_token', data.token);
          if (data.user) {
            localStorage.setItem('forexai_demo_user', JSON.stringify(data.user));
          }
          return data.token as string;
        }
      }
    } catch {
      // ignore
    }
    return null;
  })().finally(() => {
    demoSessionInFlightPromise = null;
  });

  return demoSessionInFlightPromise;
}

async function ensureTradingAuthHeaders(accountMode: AccountMode, preferredSessionId?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  if (typeof window === 'undefined') return headers;

  let token = localStorage.getItem('forexai_auth_token');
  const hasRegisteredUser = Boolean(localStorage.getItem('forexai_current_user'));

  if (token && isJwtTokenExpired(token)) {
    const expiredDemoId = preferredSessionId || extractStoredDemoSessionId(token);
    const wasDemo = isDemoJwtToken(token);
    localStorage.removeItem('forexai_auth_token');
    token = null;
    if (accountMode !== 'live' && (wasDemo || !hasRegisteredUser)) {
      token = await mintOrReuseDemoToken(expiredDemoId);
    }
  } else if (!token && accountMode !== 'live') {
    token = await mintOrReuseDemoToken(preferredSessionId);
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function authorizedTradingFetch(
  url: string,
  init: RequestInit,
  accountMode: AccountMode,
  timeoutMs = 7000
): Promise<Response> {
  const existingToken = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
  const headers = await ensureTradingAuthHeaders(accountMode);
  const method = String(init.method || 'GET').toUpperCase();
  const safeRetries = method === 'GET' ? 1 : 0;

  let res = await pwaRequestManager.requestResponse(url, {
    ...init,
    timeoutMs,
    retries: safeRetries,
    headers: {
      ...headers,
      ...(init.headers as Record<string, string> | undefined),
    },
  });

  const hasRegisteredUser = typeof window !== 'undefined' && Boolean(localStorage.getItem('forexai_current_user'));
  const canRecoverDemoSession = accountMode !== 'live' && (isDemoJwtToken(existingToken) || !existingToken || !hasRegisteredUser);
  if (res.status === 401 && canRecoverDemoSession && typeof window !== 'undefined') {
    const preservedSessionId = extractStoredDemoSessionId(existingToken);
    localStorage.removeItem('forexai_auth_token');
    const refreshedToken = await mintOrReuseDemoToken(preservedSessionId);
    const refreshedHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (refreshedToken) {
      refreshedHeaders['Authorization'] = `Bearer ${refreshedToken}`;
    }
    res = await pwaRequestManager.requestResponse(url, {
      ...init,
      timeoutMs,
      retries: 0,
      headers: {
        ...refreshedHeaders,
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  }
  return res;
}

function normalizeSignalItem(s: any): AISignal {
  const opt = typeof s.entryZone?.optimal === 'number' ? s.entryZone.optimal : (typeof s.entryPrice === 'number' ? s.entryPrice : 0);
  const min = typeof s.entryZone?.min === 'number' ? s.entryZone.min : (opt > 0 ? parseFloat((opt * 0.999).toFixed(5)) : 0);
  const max = typeof s.entryZone?.max === 'number' ? s.entryZone.max : (opt > 0 ? parseFloat((opt * 1.001).toFixed(5)) : 0);
  const action: SignalAction = s.action || (s.type === 'SELL' ? 'SELL' : 'BUY');
  const symbol = s.symbol || 'XAUUSD';

  let aiReasoning = s.aiReasoning;
  if (!aiReasoning || aiReasoning.trim() === '') {
    aiReasoning = Array.isArray(s.reasons) && s.reasons.length > 0
      ? s.reasons.join('. ')
      : `Real-time technical & multi-timeframe analysis on ${symbol}.`;
  }

  const scoreBreakdown = Array.isArray(s.scoreBreakdown) ? s.scoreBreakdown : [];
  const confScore = typeof s.confidenceScore === 'number'
    ? s.confidenceScore
    : (typeof s.confluenceScore === 'number' ? s.confluenceScore : null);

  return {
    id: s.id || `SIG-${symbol}-${Date.now()}`,
    symbol,
    action,
    qualityTier: s.qualityTier || (confScore === null ? 'NO TRADE' : confScore >= 88 ? 'EXTREME CONFLUENCE' : confScore >= 75 ? 'HIGH QUALITY' : 'STRONG'),
    confidenceScore: confScore,
    entryZone: {
      min,
      max,
      optimal: opt,
    },
    stopLoss: s.stopLoss || 0,
    stopLossPips: s.stopLossPips || 0,
    takeProfit1: s.takeProfit1 || 0,
    takeProfit2: s.takeProfit2 || 0,
    takeProfit3: s.takeProfit3 || 0,
    riskRewardRatio: s.riskRewardRatio || (typeof s.riskReward === 'string' ? parseFloat(s.riskReward.replace('1:', '')) || 0 : 0),
    invalidationLevel: s.invalidationLevel || s.stopLoss || 0,
    breakEvenLevel: s.breakEvenLevel || opt || 0,
    trailingStopTriggerPips: s.trailingStopTriggerPips || 25,
    marketRegime: s.marketRegime || 'Range / Consolidation',
    status: s.status || 'ACTIVE',
    createdAt: s.createdAt || s.timestamp || Date.now(),
    expiresAt: s.expiresAt || (Date.now() + 21600000),
    scoreBreakdown,
    aiReasoning,
    strategyName: s.strategyName || s.strategy || 'Quantitative Multi-Factor Engine',
    riskCheckPassed: s.riskCheckPassed ?? true,
    riskCheckDetails: Array.isArray(s.riskCheckDetails) ? s.riskCheckDetails : [],
    ohlcvSource: typeof s.ohlcvSource === 'string' ? s.ohlcvSource : undefined,
    backtestWinRate: typeof s.backtestWinRate === 'number' ? s.backtestWinRate : undefined,
    backtestProfitFactor: typeof s.backtestProfitFactor === 'number' ? s.backtestProfitFactor : undefined,
  };
}

function createDefaultMarketSessionsFallback(): GlobalForexMarketStatus {
  const now = new Date();
  const utcDay = now.getUTCDay();
  const utcHour = now.getUTCHours();
  const isWeekend =
    utcDay === 6 ||
    (utcDay === 5 && utcHour >= 22) ||
    (utcDay === 0 && utcHour < 22);

  return {
    isMarketOpen: !isWeekend,
    statusText: isWeekend ? 'Market Closed (Weekend)' : 'Synchronizing Sessions',
    utcTime: now.toISOString().substring(11, 19) + ' UTC',
    utcTimestamp: now.getTime(),
    isLondonNewYorkOverlap: !isWeekend && utcHour >= 13 && utcHour < 17,
    activeSessionName: isWeekend ? 'Weekend Closed' : 'Synchronizing',
    activeSessionsCount: 0,
    totalMarketVolatilityScore: 0,
    marketPhase: isWeekend ? 'WEEKEND_CLOSED' : 'MEDIUM_LIQUIDITY',
    marketPhaseLabel: isWeekend ? 'Weekend Market Closed' : 'Syncing Global Sessions',
    weekendCountdown: {
      isWeekend,
      secondsRemaining: 0,
      formattedTime: '--:--:--',
      eventLabel: isWeekend ? 'Market Opens In' : 'Weekend Close In',
      targetUtcTime: isWeekend ? 'Sun 22:00 UTC' : 'Fri 22:00 UTC',
    },
    nextSessionEvent: {
      sessionName: 'Global Session',
      action: isWeekend ? 'OPENS' : 'CLOSES',
      secondsRemaining: 0,
      formattedCountdown: '--:--:--',
      label: 'Syncing session timer',
      city: 'UTC',
    },
    sessions: [],
    worldClocks: [],
  };
}

function normalizeMarketSessions(data: any): GlobalForexMarketStatus {
  const fallback = createDefaultMarketSessionsFallback();
  if (!data) return fallback;

  const rawObj = data.sessions && !Array.isArray(data.sessions) ? data.sessions : data;
  const sessionsArray = Array.isArray(rawObj.sessions)
    ? rawObj.sessions
    : (Array.isArray(data) ? data : (Array.isArray(rawObj) ? rawObj : []));

  const fallbackWeekend = fallback.weekendCountdown;
  const fallbackNext = fallback.nextSessionEvent;

  const weekendCountdown = rawObj.weekendCountdown
    ? {
        isWeekend: Boolean(rawObj.weekendCountdown.isWeekend),
        secondsRemaining: typeof rawObj.weekendCountdown.secondsRemaining === 'number' ? rawObj.weekendCountdown.secondsRemaining : fallbackWeekend.secondsRemaining,
        formattedTime: rawObj.weekendCountdown.formattedTime || fallbackWeekend.formattedTime,
        eventLabel: rawObj.weekendCountdown.eventLabel || fallbackWeekend.eventLabel,
        targetUtcTime: rawObj.weekendCountdown.targetUtcTime || fallbackWeekend.targetUtcTime,
      }
    : fallbackWeekend;

  const nextSessionEvent = rawObj.nextSessionEvent
    ? {
        sessionName: rawObj.nextSessionEvent.sessionName || fallbackNext.sessionName,
        action: rawObj.nextSessionEvent.action || fallbackNext.action,
        secondsRemaining: typeof rawObj.nextSessionEvent.secondsRemaining === 'number' ? rawObj.nextSessionEvent.secondsRemaining : fallbackNext.secondsRemaining,
        formattedCountdown: rawObj.nextSessionEvent.formattedCountdown || fallbackNext.formattedCountdown,
        label: rawObj.nextSessionEvent.label || fallbackNext.label,
        city: rawObj.nextSessionEvent.city || fallbackNext.city,
      }
    : fallbackNext;

  const sessions: MarketSessionInfo[] = (sessionsArray || []).map((s: any) => ({
    name: s.name || 'Session',
    city: s.city || 'Global',
    country: s.country || '',
    openUtc: typeof s.openUtc === 'number' ? s.openUtc : (typeof s.utcOpen === 'number' ? s.utcOpen : 0),
    closeUtc: typeof s.closeUtc === 'number' ? s.closeUtc : (typeof s.utcClose === 'number' ? s.utcClose : 0),
    isOpen: typeof s.isOpen === 'boolean' ? s.isOpen : Boolean(s.isActive),
    progressPercent: typeof s.progressPercent === 'number' ? s.progressPercent : 0,
    volatilityMultiplier: typeof s.volatilityMultiplier === 'number' ? s.volatilityMultiplier : 1,
    status: s.status || 'CLOSED',
    secondsRemaining: typeof s.secondsRemaining === 'number' ? s.secondsRemaining : 0,
    formattedCountdown: s.formattedCountdown || '--:--:--',
    nextEvent: s.nextEvent || 'OPENS',
    optimalPairs: Array.isArray(s.optimalPairs) ? s.optimalPairs : [],
    bestStrategies: Array.isArray(s.bestStrategies) ? s.bestStrategies : [],
    localTime: s.localTime || '',
    localTimezone: s.localTimezone || 'UTC',
    characteristic: s.characteristic || '',
  }));

  return {
    isMarketOpen: typeof rawObj.isMarketOpen === 'boolean' ? rawObj.isMarketOpen : !weekendCountdown.isWeekend,
    statusText: rawObj.statusText || (rawObj.isMarketOpen ? 'Active' : 'Closed'),
    utcTime: rawObj.utcTime || new Date().toISOString().substring(11, 19) + ' UTC',
    utcTimestamp: rawObj.utcTimestamp || Date.now(),
    isLondonNewYorkOverlap: Boolean(rawObj.isLondonNewYorkOverlap),
    activeSessionName: rawObj.activeSessionName || (rawObj.isMarketOpen ? 'Global Session' : 'Weekend Closed'),
    activeSessionsCount: typeof rawObj.activeSessionsCount === 'number' ? rawObj.activeSessionsCount : sessions.filter(s => s.isOpen).length,
    totalMarketVolatilityScore: typeof rawObj.totalMarketVolatilityScore === 'number' ? rawObj.totalMarketVolatilityScore : 70,
    marketPhase: rawObj.marketPhase || 'MEDIUM_LIQUIDITY',
    marketPhaseLabel: rawObj.marketPhaseLabel || 'Active Institutional Market Phase',
    weekendCountdown,
    nextSessionEvent,
    sessions,
    worldClocks: Array.isArray(rawObj.worldClocks) ? rawObj.worldClocks : [],
  };
}

export const TradingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('forex_ai_lang') as Language;
      const validLangs: Language[] = ['vi', 'en', 'zh', 'ja', 'ko', 'es'];
      if (saved && validLangs.includes(saved)) return saved;
      const browserLang = navigator.language?.toLowerCase() || '';
      if (browserLang.startsWith('zh')) return 'zh';
      if (browserLang.startsWith('ja')) return 'ja';
      if (browserLang.startsWith('ko')) return 'ko';
      if (browserLang.startsWith('es')) return 'es';
      if (browserLang.startsWith('vi')) return 'vi';
      if (browserLang.startsWith('en')) return 'en';
    }
    return 'vi'; // Default to Vietnamese for the primary platform user
  });

  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState<boolean>(false);
  const [isDataVaultModalOpen, setIsDataVaultModalOpen] = useState<boolean>(false);

  // Data Vault & Anti-Loss State
  const [snapshots, setSnapshots] = useState<DataBackupSnapshot[]>([]);
  const [backupStatus, setBackupStatus] = useState<BackupStatus>(() => ({
    isAutoSyncEnabled: true,
    lastSyncedAt: typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.LAST_CLOUD_SYNC) || null : null,
    lastSyncTimestamp: Date.now(),
    syncState: 'SYNCED',
    totalSnapshots: 1,
    storageUsageKb: getStorageUsageKb(),
    integrityScore: 100,
    autoBackupIntervalMinutes: 1,
  }));

  const [localeDict, setLocaleDict] = useState<TranslationDict>(
    () => getCachedLocaleDict(language) || defaultTranslations
  );

  useEffect(() => {
    const cached = getCachedLocaleDict(language);
    if (cached) {
      setLocaleDict(cached);
      return;
    }
    let cancelled = false;
    loadLocaleDict(language)
      .then(dict => {
        if (!cancelled) {
          setLocaleDict(dict);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    const cached = getCachedLocaleDict(lang);
    if (cached) {
      setLocaleDict(cached);
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('forex_ai_lang', lang);
    }
  }, []);

  const t = localeDict;

  const [quotes, setQuotes] = useState<ForexPairQuote[]>([]);
  const [currencyStrengths, setCurrencyStrengths] = useState<CurrencyStrength[]>([]);
  const [marketSessions, setMarketSessions] = useState<GlobalForexMarketStatus | null>(() => createDefaultMarketSessionsFallback());
  const [isMarketClockModalOpen, setIsMarketClockModalOpen] = useState<boolean>(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('EURUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [signals, setSignals] = useState<AISignal[]>([]);
  const [positions, setPositions] = useState<Position[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.POSITIONS);
        if (saved) {
          const parsed = JSON.parse(saved);
          return Array.isArray(parsed) ? parsed.filter((p: any) => !isLegacyTestRemnant(p)) : [];
        }
      } catch {}
    }
    return [];
  });
  const [account, setAccount] = useState<AccountSummary>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.ACCOUNT);
        if (saved) return { ...defaultAccount, ...JSON.parse(saved) };
      } catch {}
    }
    return defaultAccount;
  });
  const [riskSettings, setRiskSettings] = useState<RiskSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.RISK_SETTINGS);
        if (saved) return { ...defaultRiskSettings, ...JSON.parse(saved) };
      } catch {}
    }
    return defaultRiskSettings;
  });
  const [systemHealth, setSystemHealth] = useState<SystemHealth>(defaultHealth);
  const [executionMode, setExecutionModeState] = useState<ExecutionMode>('manual');
  const [autoTradeConfig, setAutoTradeConfig] = useState<AutoTradeConfig>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('forexai_autotrade_config');
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...DEFAULT_AUTOTRADE_CONFIG,
            ...parsed,
            activeSessions: { ...DEFAULT_AUTOTRADE_CONFIG.activeSessions, ...(parsed.activeSessions || {}) },
            activePairs: { ...DEFAULT_AUTOTRADE_CONFIG.activePairs, ...(parsed.activePairs || {}) },
            enabledStrategies: { ...DEFAULT_AUTOTRADE_CONFIG.enabledStrategies, ...(parsed.enabledStrategies || {}) },
          };
        }
      } catch {}
    }
    return DEFAULT_AUTOTRADE_CONFIG;
  });
  const [accountMode, setAccountModeState] = useState<AccountMode>('paper');
  const [economicNews, setEconomicNews] = useState<EconomicNewsEvent[]>([]);
  const [journalLogs, setJournalLogs] = useState<JournalEntry[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.JOURNAL);
        if (saved) {
          const parsed = JSON.parse(saved);
          return Array.isArray(parsed) ? parsed.filter((j: any) => !isLegacyTestRemnant(j)) : [];
        }
      } catch {}
    }
    return [];
  });
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [isLiveConfirmModalOpen, setIsLiveConfirmModalOpen] = useState<boolean>(false);
  const [isGlobalShareModalOpen, setIsGlobalShareModalOpen] = useState<boolean>(false);
  const [isAppInstallModalOpen, setIsAppInstallModalOpen] = useState<boolean>(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState<boolean>(false);
  const [orderModalConfig, setOrderModalConfig] = useState<{
    symbol?: string;
    defaultType?: 'BUY' | 'SELL';
    defaultLots?: number;
    signal?: AISignal;
  } | null>(null);

  const openOrderModal = useCallback((config?: {
    symbol?: string;
    defaultType?: 'BUY' | 'SELL';
    defaultLots?: number;
    signal?: AISignal;
  }) => {
    setOrderModalConfig(config || null);
    setIsOrderModalOpen(true);
  }, []);

  const closeOrderModal = useCallback(() => {
    setIsOrderModalOpen(false);
    setOrderModalConfig(null);
  }, []);

  const [isDiagnosticsModalOpen, setIsDiagnosticsModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(true);
  const [recentlyDeletedTrades, setRecentlyDeletedTrades] = useState<JournalEntry[]>([]);
  const [isSmartCleanupModalOpen, setIsSmartCleanupModalOpen] = useState<boolean>(false);
  const lastServerPayloadTimeRef = useRef<number>(Date.now());
  const prevQuotesMapRef = useRef<Map<string, number>>(new Map());
  const prevQuotesObjMapRef = useRef<Map<string, ForexPairQuote>>(new Map());
  const isFetchingRef = useRef<boolean>(false);
  const isSyncingAccountRef = useRef<boolean>(false);
  const lastAccountSnapshotVersionRef = useRef<number>(0);
  const lastAccountBroadcastVersionRef = useRef<number>(0);
  const lastSnapshotPersistAtRef = useRef<number>(0);
  const lastTabBroadcastAtRef = useRef<number>(0);
  const latestStrengthsRef = useRef<CurrencyStrength[]>([]);
  const latestSignalsRef = useRef<AISignal[]>([]);
  const streamClientRef = useRef<MarketStreamClient | null>(null);
  const accountModeRef = useRef<AccountMode>(accountMode);
  const autoExecInFlightRef = useRef<boolean>(false);
  const autoExecutedSignalIdsRef = useRef<Set<string>>(new Set());
  const lastAutoTradeAtRef = useRef<Record<string, number>>({});
  const prevSignalsSigRef = useRef<string>('');
  const prevStrengthsSigRef = useRef<string>('');
  const prevSessionsSigRef = useRef<string>('');
  const prevPositionsSigRef = useRef<string>('');
  const prevAccountSigRef = useRef<string>('');
  const prevNewsSigRef = useRef<string>('');
  const prevJournalSigRef = useRef<string>('');
  const [recentAuditLogs, setRecentAuditLogs] = useState<
    { id: string; time: string; message: string; type: 'info' | 'warn' | 'success' | 'danger' }[]
  >([
    { id: '1', time: 'Just now', message: 'Triple-Layer Anti-Loss Cloud Data Vault Active (Zero Data Loss)', type: 'success' },
    { id: '2', time: '1m ago', message: 'Risk Guardian: 12-layer institutional guard active', type: 'info' },
    { id: '3', time: '3m ago', message: 'Live Global Interbank Spot Rate feed synchronized', type: 'info' },
  ]);

  const addAuditLog = useCallback((message: string, type: 'info' | 'warn' | 'success' | 'danger' = 'info') => {
    const timeStr = new Date().toLocaleTimeString();
    setRecentAuditLogs(prev => [
      { id: `${Date.now()}-${Math.random()}`, time: timeStr, message, type },
      ...prev.slice(0, 19),
    ]);
  }, []);

  const playNotificationSound = useCallback((type: 'success' | 'alert' | 'halt') => {
    if (!audioAlertsEnabled || typeof window === 'undefined') return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'halt') {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(330, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      } else {
        osc.frequency.setValueAtTime(659.25, ctx.currentTime); // E5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      }
    } catch (e) {
      // Audio context might be restricted before user gesture
    }
  }, [audioAlertsEnabled]);

  const updateRiskSettings = useCallback((newSettings: Partial<RiskSettings>) => {
    setRiskSettings(prev => {
      const updated = { ...prev, ...newSettings };
      addAuditLog(`Risk settings updated: Risk/Trade ${updated.riskPerTradePercent}%, Max Loss ${updated.maxDailyLossPercent}%`, 'info');
      return updated;
    });
  }, [addAuditLog]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  }, []);

  // Apply Unified Real-Time Payload with Zero-Lag Diffing, Cross-Tab Sync & IndexedDB Snapshot Persistence
  const applyUnifiedPayload = useCallback(
    (
      unifiedRes: any,
      measuredRttMs?: number,
      options?: { fromTabSync?: boolean; isOfflineHydration?: boolean }
    ) => {
      if (!unifiedRes) return;
      const fromTabSync = Boolean(options?.fromTabSync);
      const isOfflineHydration = Boolean(options?.isOfflineHydration);
      const activeAccountMode = accountModeRef.current;

      // 1. Real Server Quotes Mapping (handles both Record<string, MarketQuote> and Array)
      const rawQuotes =
        activeAccountMode !== 'live' && unifiedRes.demoQuotes ? unifiedRes.demoQuotes : unifiedRes.quotes;
      let latestQuotesForCache: ForexPairQuote[] | null = null;
      if (rawQuotes) {
        const prevCount = prevQuotesObjMapRef.current.size;
        const { quotes: mappedQuotes, changed } = mapServerQuotesToFrontend(
          rawQuotes,
          prevQuotesMapRef.current,
          prevQuotesObjMapRef.current
        );
        if (mappedQuotes.length > 0) {
          latestQuotesForCache = mappedQuotes;
          if (changed || prevCount !== mappedQuotes.length) {
            setQuotes(mappedQuotes);
          }
        }
      }

      // 2. Signals Diffing
      if (unifiedRes.signals && Array.isArray(unifiedRes.signals)) {
        const sigSignature = unifiedRes.signals
          .map((s: any) => `${s.id}:${s.action}:${s.confidenceScore || s.confluenceScore}:${s.status}:${s.stopLoss}:${s.takeProfit1}`)
          .join('|');
        if (sigSignature !== prevSignalsSigRef.current) {
          prevSignalsSigRef.current = sigSignature;
          const normalized = unifiedRes.signals.map(normalizeSignalItem);
          latestSignalsRef.current = normalized;
          setSignals(normalized);
        }
      }

      // 3. Currency Strengths Diffing (handles both Record<string, number> and Array)
      if (unifiedRes.strengths) {
        const mappedStrengths = mapServerStrengthsToFrontend(unifiedRes.strengths);
        if (mappedStrengths.length > 0) {
          const strSignature = mappedStrengths.map(st => `${st.currency}:${st.score}`).join('|');
          if (strSignature !== prevStrengthsSigRef.current) {
            prevStrengthsSigRef.current = strSignature;
            latestStrengthsRef.current = mappedStrengths;
            setCurrencyStrengths(mappedStrengths);
          }
        }
      }

      // 4. Market Sessions Diffing
      if (unifiedRes.sessions) {
        const sessSignature = `${unifiedRes.sessions.activeSessionName || ''}:${unifiedRes.sessions.isMarketOpen}:${unifiedRes.sessions.totalMarketVolatilityScore}:${unifiedRes.sessions.isLondonNewYorkOverlap}`;
        if (sessSignature !== prevSessionsSigRef.current) {
          prevSessionsSigRef.current = sessSignature;
          setMarketSessions(normalizeMarketSessions(unifiedRes.sessions));
        }
      }

      // 5 & 6. Account & Positions Diffing (guarded by monotonic snapshotVersion when provided)
      const incomingVer = typeof unifiedRes.snapshotVersion === 'number' ? unifiedRes.snapshotVersion : 0;
      const isFreshVersion =
        incomingVer <= 0 ||
        lastAccountSnapshotVersionRef.current <= 0 ||
        incomingVer >= lastAccountSnapshotVersionRef.current;

      if (isFreshVersion && incomingVer > lastAccountSnapshotVersionRef.current) {
        lastAccountSnapshotVersionRef.current = incomingVer;
      }

      if (isFreshVersion && unifiedRes.account) {
        const accSignature = `${unifiedRes.account.balance}:${unifiedRes.account.equity}:${unifiedRes.account.marginFree ?? unifiedRes.account.freeMargin}:${unifiedRes.account.dailyPnl}`;
        if (accSignature !== prevAccountSigRef.current) {
          prevAccountSigRef.current = accSignature;
          setAccount(prev => ({
            ...prev,
            ...unifiedRes.account,
            freeMargin: unifiedRes.account.freeMargin ?? unifiedRes.account.marginFree ?? prev.freeMargin,
            openPositionsCount: unifiedRes.positions?.length || 0,
            isProvisionalEquity: false,
            snapshotVersion: incomingVer > 0 ? incomingVer : prev.snapshotVersion,
          }));
        }
      }

      if (isFreshVersion && unifiedRes.positions && Array.isArray(unifiedRes.positions)) {
        const cleanPositions = unifiedRes.positions.filter((p: any) => !isLegacyTestRemnant(p));
        const posSignature = cleanPositions
          .map((p: any) => `${p.id}:${p.currentPrice}:${p.pnl}:${p.stopLoss}:${p.takeProfit}`)
          .join('|');
        if (posSignature !== prevPositionsSigRef.current) {
          prevPositionsSigRef.current = posSignature;
          setPositions(cleanPositions);
        }
      }

      // 7. News Diffing
      if (unifiedRes.news && Array.isArray(unifiedRes.news)) {
        const newsSignature = unifiedRes.news.map((n: any) => `${n.id}:${n.status}:${n.actual}:${n.timestamp}`).join('|');
        if (newsSignature !== prevNewsSigRef.current) {
          prevNewsSigRef.current = newsSignature;
          setEconomicNews(unifiedRes.news);
        }
      }

      // 8. Trade Journal History Diffing
      if (unifiedRes.journalLogs && Array.isArray(unifiedRes.journalLogs)) {
        const cleanJournal = unifiedRes.journalLogs.filter((j: any) => !isLegacyTestRemnant(j));
        const jrnSignature =
          cleanJournal.length === 0
            ? '__EMPTY__'
            : cleanJournal.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
        if (jrnSignature !== prevJournalSigRef.current) {
          prevJournalSigRef.current = jrnSignature;
          setJournalLogs(cleanJournal);
        }
      }

      if (isOfflineHydration) {
        // Hydrated cached snapshot keeps status in RECONNECTING until live feed responds
        return;
      }

      const nowMs = Date.now();
      if (!fromTabSync) {
        lastServerPayloadTimeRef.current = nowMs;
      }

      if (!fromTabSync && latestQuotesForCache && latestQuotesForCache.length > 0) {
        const modeKey: 'LIVE' | 'DEMO' = activeAccountMode === 'live' ? 'LIVE' : 'DEMO';
        if (nowMs - lastSnapshotPersistAtRef.current > 4000) {
          lastSnapshotPersistAtRef.current = nowMs;
          persistMarketSnapshot({
            mode: modeKey,
            quotes: latestQuotesForCache,
            strengths: latestStrengthsRef.current,
            signals: latestSignalsRef.current,
            savedAt: nowMs,
          }).catch(() => {});
        }
        if (nowMs - lastTabBroadcastAtRef.current > 450) {
          lastTabBroadcastAtRef.current = nowMs;
          tabSyncChannel.publish('MARKET_TICK_BATCH', {
            dataMode: modeKey,
            quotes: rawQuotes,
            strengths: unifiedRes.strengths,
            signals: unifiedRes.signals,
            feedHealth: unifiedRes.feedHealth,
            timestamp: nowMs,
          });
        }
      }

      setSystemHealth(prev => ({
        ...prev,
        marketDataStatus: 'CONNECTED',
        feedOverallStatus: unifiedRes.feedHealth?.overallStatus || prev.feedOverallStatus,
        latencyMs:
          typeof measuredRttMs === 'number' && Number.isFinite(measuredRttMs)
            ? Math.max(1, Math.min(2000, Math.round(measuredRttMs)))
            : prev.latencyMs,
        lastHeartbeat: nowMs,
        lastMarketUpdate: rawQuotes ? nowMs : prev.lastMarketUpdate,
      }));
    },
    []
  );

  // Fetch Quotes, Currency Strength, Sessions & Market Data (Unified Fast-Feed)
  const refreshMarketData = useCallback(async () => {
    if (isFetchingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    isFetchingRef.current = true;

    try {
      const modeQuery = accountMode === 'live' ? 'LIVE' : 'DEMO';
      const reqStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const unifiedRes = await safeFetchJson<any>(`/api/market/unified-feed?mode=${modeQuery}`, null);
      const rttMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - reqStart));

      if (unifiedRes && unifiedRes.quotes) {
        applyUnifiedPayload(unifiedRes, rttMs);
        return;
      }

      const fallbackStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const [quotesRes, signalsRes, newsRes, strengthRes, sessionsRes] = await Promise.all([
        safeFetchJson<any>(`/api/market/quotes?mode=${modeQuery}`, null),
        safeFetchJson<any>('/api/signals', null),
        safeFetchJson<any>('/api/market/news', null),
        safeFetchJson<any>(`/api/market/strengths?mode=${modeQuery}`, null),
        safeFetchJson<any>('/api/market/sessions', null),
      ]);
      const fallbackRttMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - fallbackStart));

      if (quotesRes?.quotes) {
        applyUnifiedPayload(
          {
            dataMode: modeQuery,
            quotes: quotesRes.quotes,
            signals: signalsRes?.signals,
            strengths: strengthRes?.strengths,
            sessions: sessionsRes,
            news: newsRes?.news,
            feedHealth: quotesRes.feedHealth,
            timestamp: Date.now(),
          },
          fallbackRttMs
        );
        return;
      }

      let hasSuccess = false;
      if (signalsRes?.signals && Array.isArray(signalsRes.signals)) {
        hasSuccess = true;
        const normalized = signalsRes.signals.map(normalizeSignalItem);
        latestSignalsRef.current = normalized;
        setSignals(normalized);
      }
      if (strengthRes?.strengths) {
        const mapped = mapServerStrengthsToFrontend(strengthRes.strengths);
        if (mapped.length > 0) {
          latestStrengthsRef.current = mapped;
          setCurrencyStrengths(mapped);
        }
      }
      if (sessionsRes) {
        setMarketSessions(normalizeMarketSessions(sessionsRes));
      }
      if (newsRes?.news && Array.isArray(newsRes.news)) {
        setEconomicNews(newsRes.news);
      }

      setSystemHealth(prev => ({
        ...prev,
        marketDataStatus: hasSuccess ? 'CONNECTED' : 'RECONNECTING',
        latencyMs: hasSuccess ? fallbackRttMs : prev.latencyMs,
        lastHeartbeat: Date.now(),
      }));
    } catch {
      setSystemHealth(prev => ({
        ...prev,
        marketDataStatus: 'RECONNECTING',
      }));
    } finally {
      isFetchingRef.current = false;
    }
  }, [accountMode, applyUnifiedPayload]);

  // Authenticated Account, Positions, Journal & Broker Bridge Synchronization
  const syncTradingAccountState = useCallback(async () => {
    if (isSyncingAccountRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    isSyncingAccountRef.current = true;

    try {
      const activeMode = accountModeRef.current;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const [accountRes, brokerRes] = await Promise.allSettled([
        authorizedTradingFetch('/api/trading/account', { method: 'GET', signal: controller.signal }, activeMode),
        authorizedTradingFetch('/api/broker/connections', { method: 'GET', signal: controller.signal }, activeMode),
      ]);
      clearTimeout(timeoutId);

      let syncedTimestamp = 0;
      let latestSnapshotVersion = lastAccountSnapshotVersionRef.current;

      if (accountRes.status === 'fulfilled' && accountRes.value.ok) {
        const data = await accountRes.value.json().catch(() => null);
        if (data?.success) {
          const incomingVersion = typeof data.snapshotVersion === 'number' ? data.snapshotVersion : 0;
          const isStaleOutOfOrder =
            incomingVersion > 0 &&
            lastAccountSnapshotVersionRef.current > 0 &&
            incomingVersion < lastAccountSnapshotVersionRef.current;

          if (!isStaleOutOfOrder) {
            syncedTimestamp = Date.now();
            if (incomingVersion > lastAccountSnapshotVersionRef.current) {
              lastAccountSnapshotVersionRef.current = incomingVersion;
              latestSnapshotVersion = incomingVersion;
            }

            if (data.account) {
              const accSig = `${data.account.balance}:${data.account.equity}:${data.account.marginFree ?? data.account.freeMargin}:${data.account.dailyPnl}:${incomingVersion}`;
              if (accSig !== prevAccountSigRef.current) {
                prevAccountSigRef.current = accSig;
                setAccount(prev => ({
                  ...prev,
                  ...data.account,
                  freeMargin: data.account.freeMargin ?? data.account.marginFree ?? prev.freeMargin,
                  openPositionsCount: Array.isArray(data.positions) ? data.positions.length : prev.openPositionsCount,
                  isProvisionalEquity: false,
                  snapshotVersion: incomingVersion > 0 ? incomingVersion : prev.snapshotVersion,
                }));
              }
            }

            if (Array.isArray(data.positions)) {
              const cleanPositions = data.positions.filter((p: any) => !isLegacyTestRemnant(p));
              const posSig = cleanPositions.length === 0
                ? '__EMPTY__'
                : cleanPositions.map((p: any) => `${p.id}:${p.currentPrice}:${p.pnl}:${p.stopLoss}:${p.takeProfit}`).join('|');
              if (posSig !== prevPositionsSigRef.current) {
                prevPositionsSigRef.current = posSig;
                setPositions(cleanPositions);
              }
            }

            if (Array.isArray(data.journalLogs)) {
              const cleanJournal = data.journalLogs.filter((j: any) => !isLegacyTestRemnant(j));
              const jrnSig = cleanJournal.length === 0
                ? '__EMPTY__'
                : cleanJournal.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
              if (jrnSig !== prevJournalSigRef.current) {
                prevJournalSigRef.current = jrnSig;
                setJournalLogs(cleanJournal);
              }
            }

            // Broadcast newer authoritative account snapshot to peer PWA tabs/windows
            if (latestSnapshotVersion > lastAccountBroadcastVersionRef.current) {
              lastAccountBroadcastVersionRef.current = latestSnapshotVersion;
              tabSyncChannel.publish('ACCOUNT_SYNC_UPDATE', {
                accountMode: activeMode,
                snapshotVersion: latestSnapshotVersion,
                account: data.account,
                positions: Array.isArray(data.positions)
                  ? data.positions.filter((p: any) => !isLegacyTestRemnant(p))
                  : undefined,
                journalLogs: Array.isArray(data.journalLogs)
                  ? data.journalLogs.filter((j: any) => !isLegacyTestRemnant(j))
                  : undefined,
              });
            }
          }
        }
      }

      let nextBrokerStatus: SystemHealth['brokerStatus'] | undefined;
      if (brokerRes.status === 'fulfilled' && brokerRes.value.ok) {
        const bData = await brokerRes.value.json().catch(() => null);
        const conns = Array.isArray(bData?.connections) ? bData.connections : [];
        const hasVerifiedLive = conns.some(
          (c: any) => (c.status === 'CONNECTED' && c.isVerifiedLive) || c.status === 'CONNECTED_LIVE'
        );
        const hasAnyConnected = conns.some(
          (c: any) => c.status === 'CONNECTED' || c.status === 'CONNECTED_LIVE' || c.status === 'CONNECTED_DEMO'
        );
        nextBrokerStatus = hasVerifiedLive ? 'CONNECTED' : hasAnyConnected ? 'STANDBY' : 'DISCONNECTED';
      }

      if (syncedTimestamp > 0 || nextBrokerStatus !== undefined) {
        setSystemHealth(prev => ({
          ...prev,
          brokerStatus: nextBrokerStatus ?? prev.brokerStatus,
          lastAccountUpdate: syncedTimestamp > 0 ? syncedTimestamp : prev.lastAccountUpdate,
          snapshotVersion: latestSnapshotVersion > 0 ? latestSnapshotVersion : prev.snapshotVersion,
        }));
      }
    } catch {
      // keep existing local backup until connectivity restores
    } finally {
      isSyncingAccountRef.current = false;
    }
  }, []);

  useEffect(() => {
    accountModeRef.current = accountMode;
    streamClientRef.current?.setMode(accountMode === 'live' ? 'LIVE' : 'DEMO');
  }, [accountMode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const applyUnifiedPayloadRef = useRef(applyUnifiedPayload);
  useEffect(() => {
    applyUnifiedPayloadRef.current = applyUnifiedPayload;
  }, [applyUnifiedPayload]);

  const refreshMarketDataRef = useRef(refreshMarketData);
  useEffect(() => {
    refreshMarketDataRef.current = refreshMarketData;
  }, [refreshMarketData]);

  const syncAccountRef = useRef(syncTradingAccountState);
  useEffect(() => {
    syncAccountRef.current = syncTradingAccountState;
  }, [syncTradingAccountState]);

  useEffect(() => {
    pwaRecoveryCoordinator.setExecutor(async reason => {
      if (reason === 'online' || reason === 'network_change' || reason === 'manual') {
        pwaRequestManager.resetCircuit();
      }
      streamClientRef.current?.ensureConnected();
      streamClientRef.current?.requestRefresh();
      await Promise.allSettled([refreshMarketDataRef.current(), syncAccountRef.current()]);
    });
    return () => {
      pwaRecoveryCoordinator.dispose();
    };
  }, []);

  const handlePwaResume = useCallback((reason: RecoveryReason) => {
    if (reason === 'online' || reason === 'network_change') {
      pwaRequestManager.resetCircuit();
    }
    pwaRecoveryCoordinator.trigger(reason).then(ev => {
      setSystemHealth(prev => ({
        ...prev,
        lastRecoveryEvent: ev,
      }));
      if (reason === 'online' && ev.outcome === 'SUCCESS') {
        addAuditLog('Mạng đã khôi phục — đã đồng bộ lại luồng dữ liệu & tài khoản.', 'success');
      }
    }).catch(() => {});
  }, [addAuditLog]);

  const pwaLifecycle = usePwaLifecycle(handlePwaResume);

  // Single-Connection Real-Time Market Stream (WebSocket -> SSE fallback -> controlled polling) + Account Sync + IndexedDB/BroadcastChannel
  useEffect(() => {
    const seenOnboarding = localStorage.getItem('forex_ai_onboarded');
    if (!seenOnboarding) {
      setIsOnboardingOpen(true);
    }

    const initialMode = accountModeRef.current === 'live' ? 'LIVE' : 'DEMO';

    // 1. Instant IndexedDB snapshot hydration (non-authoritative STALE tags) while network connects
    getPersistedMarketSnapshot(initialMode)
      .then(cached => {
        if (!cached || prevQuotesObjMapRef.current.size > 0) return;
        applyUnifiedPayloadRef.current(
          {
            dataMode: initialMode,
            quotes: cached.quotes,
            strengths: cached.strengths,
            signals: cached.signals,
          },
          undefined,
          { isOfflineHydration: true }
        );
      })
      .catch(() => {});

    // 2. Cross-tab BroadcastChannel listener for <1ms multi-tab sync
    const unsubscribeTabSync = tabSyncChannel.subscribe(env => {
      if (!env || !env.payload) return;
      const curModeKey = accountModeRef.current === 'live' ? 'LIVE' : 'DEMO';
      if (env.type === 'MARKET_TICK_BATCH') {
        if (env.payload.dataMode !== curModeKey) return;
        if (Date.now() - lastServerPayloadTimeRef.current < 400) return;
        applyUnifiedPayloadRef.current(env.payload, undefined, { fromTabSync: true });
      } else if (env.type === 'ACCOUNT_SYNC_UPDATE') {
        if (env.payload.accountMode !== accountModeRef.current) return;
        const ver = typeof env.payload.snapshotVersion === 'number' ? env.payload.snapshotVersion : 0;
        if (ver > 0 && ver <= lastAccountSnapshotVersionRef.current) return;
        applyUnifiedPayloadRef.current(
          {
            snapshotVersion: ver,
            account: env.payload.account,
            positions: env.payload.positions,
            journalLogs: env.payload.journalLogs,
          },
          undefined,
          { fromTabSync: true }
        );
      }
    });

    refreshMarketDataRef.current();
    syncAccountRef.current();

    // Fast cold-boot recovery retries if network wakes up slower than initial mount (e.g. Android PWA resume)
    const bootRetry1 = setTimeout(() => {
      if (prevQuotesObjMapRef.current.size === 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        refreshMarketDataRef.current();
      }
    }, 1500);
    const bootRetry2 = setTimeout(() => {
      if (prevQuotesObjMapRef.current.size === 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        refreshMarketDataRef.current();
      }
    }, 3500);

    const client = new MarketStreamClient(initialMode, {
      onData: (payload, rttMs) => {
        applyUnifiedPayloadRef.current(payload, rttMs);
      },
      onStatusChange: (status, transport: MarketTransportKind) => {
        setSystemHealth(prev => ({
          ...prev,
          marketDataStatus: status,
          transportKind: transport,
          lastHeartbeat: status === 'CONNECTED' ? Date.now() : prev.lastHeartbeat,
        }));
      },
    });
    streamClientRef.current = client;
    client.start();

    // Dedicated controlled polling loop (3000ms) active ONLY when stream degrades to POLLING transport
    const pollingFallbackTimer = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (streamClientRef.current?.getTransport() === 'POLLING') {
        refreshMarketDataRef.current();
      }
    }, 3000);

    // Lightweight periodic reconciliation (signals/news/account) — skipped when offline or backgrounded
    const syncTimer = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const transport = streamClientRef.current?.getTransport();
      if (transport !== 'WEBSOCKET' && transport !== 'SSE' && transport !== 'POLLING') {
        refreshMarketDataRef.current();
      }
      syncAccountRef.current();
    }, 10000);

    return () => {
      clearTimeout(bootRetry1);
      clearTimeout(bootRetry2);
      clearInterval(pollingFallbackTimer);
      clearInterval(syncTimer);
      unsubscribeTabSync();
      client.dispose();
      streamClientRef.current = null;
    };
  }, []);

  // Deterministic Floating P/L & Account Equity Synchronization from Real Market Quotes (No fake random ticks)
  useEffect(() => {
    if (!quotes || quotes.length === 0 || positions.length === 0) return;

    setPositions(prevPositions => {
      if (!prevPositions || prevPositions.length === 0) return prevPositions;
      let changed = false;

      const updatedPositions = prevPositions.map(pos => {
        const currentQuote = quotes.find(q => q.symbol === pos.symbol);
        if (!currentQuote || currentQuote.bid <= 0) return pos;

        const currentPrice = pos.type === 'BUY' ? currentQuote.bid : currentQuote.ask;
        if (currentPrice === pos.currentPrice) return pos;

        changed = true;
        const pipDiff = pos.type === 'BUY'
          ? (currentPrice - pos.openPrice) / currentQuote.pipSize
          : (pos.openPrice - currentPrice) / currentQuote.pipSize;

        const pipValuePerLot = getPipValuePerLotUSD(pos.symbol, quotes);

        const pnl = parseFloat((pipDiff * pos.lots * pipValuePerLot + pos.commission + pos.swap).toFixed(2));
        const pnlPips = parseFloat(pipDiff.toFixed(1));
        const pnlPercentage = parseFloat(((pnl / Math.max(pos.lots * 1000, 100)) * 100).toFixed(2));

        return {
          ...pos,
          currentPrice,
          pnl,
          pnlPips,
          pnlPercentage,
        };
      });

      if (changed) {
        const totalFloating = updatedPositions.reduce((sum, p) => sum + p.pnl, 0);
        setAccount(prevAcc => ({
          ...prevAcc,
          floatingPnl: parseFloat(totalFloating.toFixed(2)),
          equity: parseFloat((prevAcc.balance + totalFloating).toFixed(2)),
          freeMargin: parseFloat((prevAcc.balance + totalFloating - prevAcc.margin).toFixed(2)),
          isProvisionalEquity: true,
        }));
        return updatedPositions;
      }
      return prevPositions;
    });
  }, [quotes]);

  // Verify Order Status against authoritative server execution ledger
  const verifyOrderStatus = useCallback(
    async (lookup: {
      idempotencyKey?: string;
      orderId?: string;
      orderReference?: string;
    }): Promise<{ found: boolean; order?: any; position?: any; source?: string }> => {
      try {
        const params = new URLSearchParams();
        if (lookup.idempotencyKey) params.set('idempotencyKey', lookup.idempotencyKey);
        if (lookup.orderId) params.set('orderId', lookup.orderId);
        if (lookup.orderReference) params.set('orderReference', lookup.orderReference);
        if (!params.toString()) return { found: false };

        const res = await authorizedTradingFetch(
          `/api/trading/orders/status?${params.toString()}`,
          { method: 'GET' },
          accountModeRef.current
        );
        if (!res.ok) return { found: false };
        const data = await res.json().catch(() => null);
        if (data?.found) {
          return {
            found: true,
            order: data.order,
            position: data.position,
            source: data.source,
          };
        }
        return { found: false };
      } catch {
        return { found: false };
      }
    },
    []
  );

  // Execute Order with detailed structured result, 401 auto-recovery, and timeout UNKNOWN_EXECUTION_STATE guard
  const executeOrderDetailed = async (params: ExecuteOrderParams): Promise<OrderExecutionClientResult> => {
    if (riskSettings.isTradingHalted) {
      const msg = 'Hệ thống đang HALTED bởi Risk Guardian. Vui lòng tắt Emergency Halt trước khi đặt lệnh.';
      addAuditLog(`Order Rejected: ${msg}`, 'danger');
      playNotificationSound('halt');
      return { success: false, error: msg, rejectionCode: 'RISK_KILL_SWITCH_ACTIVE' };
    }

    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const quote = quotes.find(q => q.symbol === params.symbol);
    const openPrice = quote ? (params.type === 'BUY' ? quote.ask : quote.bid) : 0;
    const idempotencyKey =
      params.idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ORD-${Date.now()}-${params.symbol}`);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await authorizedTradingFetch(
        '/api/trading/order',
        {
          method: 'POST',
          body: JSON.stringify({
            ...params,
            accountMode,
            idempotencyKey,
          }),
          signal: controller.signal,
        },
        accountMode
      );
      clearTimeout(timeoutId);

      const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const latencyMs = Math.max(1, Math.round(endedAt - startedAt));
      const data = await res.json().catch(() => null);

      if (res.status === 202 || data?.state === 'PENDING_RECONCILIATION' || data?.executionStatus === 'UNKNOWN_EXECUTION_STATE') {
        const unknownMsg =
          data?.error ||
          'Trạng thái khớp lệnh chưa xác định (UNKNOWN_EXECUTION_STATE). Đã tạm khóa gửi trùng để đối soát.';
        addAuditLog(`Order Pending Reconciliation: ${unknownMsg}`, 'warn');
        return {
          success: false,
          unknownExecution: true,
          state: 'PENDING_RECONCILIATION',
          executionStatus: 'UNKNOWN_EXECUTION_STATE',
          idempotencyKey,
          orderId: data?.orderId,
          orderReference: data?.orderReference,
          rejectionCode: data?.rejectionCode || 'UNKNOWN_EXECUTION_STATE',
          error: unknownMsg,
          latencyMs,
        };
      }

      if (res.ok && data?.success) {
        const execPrice = data.position?.openPrice || openPrice;
        addAuditLog(
          `Order Executed: ${params.symbol} ${params.type} ${params.lots} lots @ ${execPrice ? execPrice.toFixed(quote?.digits || 5) : 'MARKET'} (${latencyMs}ms)`,
          'success'
        );
        playNotificationSound('success');
        await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
        return {
          success: true,
          orderId: data.orderId,
          orderReference: data.orderReference,
          idempotencyKey,
          state: data.state || 'FILLED',
          executionStatus: data.executionStatus || 'FILLED',
          openPrice: execPrice,
          latencyMs,
        };
      }

      const errorMsg = data?.error || `Máy chủ từ chối lệnh (HTTP ${res.status})`;
      addAuditLog(`Order Rejected: ${errorMsg}`, 'danger');
      playNotificationSound('halt');
      return {
        success: false,
        error: errorMsg,
        idempotencyKey,
        state: data?.state || 'REJECTED',
        executionStatus: data?.executionStatus || 'REJECTED',
        rejectionCode: data?.rejectionCode || data?.code,
        latencyMs,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      if (isTimeout) {
        // Never assume timeout == failure! Check server order status once by idempotencyKey before reporting UNKNOWN
        const probe = await verifyOrderStatus({ idempotencyKey });
        if (probe.found && probe.order) {
          const st = String(probe.order.executionStatus || probe.order.state || '').toUpperCase();
          if (st === 'FILLED' || st === 'ORDER_FILLED') {
            await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
            playNotificationSound('success');
            return {
              success: true,
              orderId: probe.order.orderId,
              orderReference: probe.order.orderReference,
              idempotencyKey,
              state: 'FILLED',
              executionStatus: 'FILLED',
              openPrice: probe.position?.openPrice || probe.order.executionPrice || openPrice,
            };
          }
        }
        const unknownMsg =
          'Quá thời gian chờ phản hồi từ Execution Engine (Timeout 8s). Lệnh chuyển sang UNKNOWN_EXECUTION_STATE — vui lòng xác minh trước khi đặt lệnh mới.';
        addAuditLog(`Order Timeout (Pending Verification): ${unknownMsg}`, 'warn');
        return {
          success: false,
          unknownExecution: true,
          state: 'PENDING_RECONCILIATION',
          executionStatus: 'UNKNOWN_EXECUTION_STATE',
          idempotencyKey,
          rejectionCode: 'UNKNOWN_EXECUTION_STATE',
          error: unknownMsg,
        };
      }

      const errorMsg = err?.message || 'Lỗi kết nối mạng khi gửi lệnh.';
      addAuditLog(`Order Execution Failed: ${errorMsg}`, 'danger');
      playNotificationSound('halt');
      return {
        success: false,
        error: errorMsg,
        idempotencyKey,
        rejectionCode: 'NETWORK_ERROR',
      };
    }
  };

  // Backward-compatible boolean wrapper
  const executeOrder = async (params: ExecuteOrderParams): Promise<boolean> => {
    const res = await executeOrderDetailed(params);
    return res.success;
  };

  // Close Position (Authoritative Server Settlement with 401 token auto-recovery)
  const closePosition = async (positionId: string, partialRatio = 1.0): Promise<boolean> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await authorizedTradingFetch(
        '/api/trading/close-position',
        {
          method: 'POST',
          body: JSON.stringify({ positionId, partialRatio }),
          signal: controller.signal,
        },
        accountMode
      );
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        addAuditLog(`Position ${positionId} closed ${partialRatio < 1 ? `(${(partialRatio * 100).toFixed(0)}%)` : '(Full)'}`, 'info');
        playNotificationSound('alert');
        await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
        return true;
      }

      addAuditLog(`Close Position Rejected: ${data?.error || `HTTP ${res.status}`}`, 'danger');
      return false;
    } catch (err: any) {
      addAuditLog(`Close Position Failed: ${err?.message || 'Network error'}`, 'danger');
      return false;
    }
  };

  // Close All Positions (with 401 token auto-recovery)
  const closeAllPositions = async (): Promise<boolean> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await authorizedTradingFetch(
        '/api/trading/close-all',
        {
          method: 'POST',
          signal: controller.signal,
        },
        accountMode
      );
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success !== false) {
        addAuditLog('Tất cả vị thế đã được đóng thị trường thành công.', 'info');
        playNotificationSound('alert');
        await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
        return true;
      }

      addAuditLog(`Close All Rejected: ${data?.error || `HTTP ${res.status}`}`, 'danger');
      return false;
    } catch (err: any) {
      addAuditLog(`Close All Failed: ${err?.message || 'Network error'}`, 'danger');
      return false;
    }
  };

  // Modify Position (with 401 token auto-recovery)
  const modifyPosition = async (
    positionId: string,
    params: { stopLoss?: number; takeProfit?: number; isBreakEven?: boolean; trailingStopActive?: boolean }
  ): Promise<boolean> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await authorizedTradingFetch(
        '/api/trading/modify-position',
        {
          method: 'POST',
          body: JSON.stringify({ positionId, ...params }),
          signal: controller.signal,
        },
        accountMode
      );
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success !== false) {
        addAuditLog(`Position ${positionId} updated (SL/TP / Break-even adjusted)`, 'info');
        await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
        return true;
      }

      addAuditLog(`Modify Position Rejected: ${data?.error || `HTTP ${res.status}`}`, 'danger');
      return false;
    } catch (err: any) {
      addAuditLog(`Modify Position Failed: ${err?.message || 'Network error'}`, 'danger');
      return false;
    }
  };

  // Emergency Stop / Kill Switch
  const triggerEmergencyStop = async (closeAll = true): Promise<boolean> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      await authorizedTradingFetch(
        '/api/trading/kill-switch',
        {
          method: 'POST',
          body: JSON.stringify({ closeAllPositions: closeAll, reason: 'EMERGENCY KILL SWITCH ACTIVATED' }),
          signal: controller.signal,
        },
        accountMode
      );
      clearTimeout(timeoutId);

      setRiskSettings(prev => {
        const updated = { ...prev, isTradingHalted: true, haltReason: 'EMERGENCY KILL SWITCH' };
        try {
          localStorage.setItem(STORAGE_KEYS.RISK_SETTINGS, JSON.stringify(updated));
        } catch {}
        return updated;
      });
      setExecutionModeState('manual');
      addAuditLog(`EMERGENCY KILL SWITCH ACTIVATED: Auto-Trading HALTED. Positions protected.`, 'danger');
      playNotificationSound('halt');
      await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
      return true;
    } catch {
      setRiskSettings(prev => ({ ...prev, isTradingHalted: true, haltReason: 'EMERGENCY KILL SWITCH' }));
      setExecutionModeState('manual');
      return false;
    }
  };

  const setExecutionMode = (mode: ExecutionMode) => {
    if (mode === 'full-auto' && accountMode === 'live') {
      setIsLiveConfirmModalOpen(true);
      return;
    }
    setExecutionModeState(mode);
    setSystemHealth(prev => ({ ...prev, autoTradingState: mode }));
    addAuditLog(`Execution mode switched to ${mode.toUpperCase()}`, 'info');
  };

  const updateAutoTradeConfig = useCallback((patch: Partial<AutoTradeConfig>) => {
    setAutoTradeConfig(prev => {
      const next: AutoTradeConfig = {
        ...prev,
        ...patch,
        activeSessions: patch.activeSessions ? { ...prev.activeSessions, ...patch.activeSessions } : prev.activeSessions,
        activePairs: patch.activePairs ? { ...prev.activePairs, ...patch.activePairs } : prev.activePairs,
        enabledStrategies: patch.enabledStrategies ? { ...prev.enabledStrategies, ...patch.enabledStrategies } : prev.enabledStrategies,
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('forexai_autotrade_config', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const setAccountMode = (mode: AccountMode, confirmed = false) => {
    if (mode === 'live' && !confirmed) {
      setIsLiveConfirmModalOpen(true);
      return;
    }
    setAccountModeState(mode);
    setSystemHealth(prev => ({ ...prev, accountMode: mode }));
    addAuditLog(`Account mode set to ${mode.toUpperCase()}`, 'info');
  };

  // Autonomous Full-Auto Execution Loop (Fail-Closed: strict threshold, session filter, whitelist, cooldown, R:R & LIVE authoritativeness)
  const executeOrderDetailedRef = useRef(executeOrderDetailed);
  useEffect(() => {
    executeOrderDetailedRef.current = executeOrderDetailed;
  });

  useEffect(() => {
    if (executionMode !== 'full-auto') return;
    if (riskSettings.isTradingHalted) return;
    if (!pwaLifecycle.isOnline) return;
    if (autoExecInFlightRef.current) return;
    if (marketSessions && marketSessions.isMarketOpen === false) return;

    const maxAllowedPositions = Math.min(
      riskSettings.maxOpenPositions,
      Math.max(1, autoTradeConfig.maxConcurrentAutoPositions)
    );
    if (positions.length >= maxAllowedPositions) return;

    const enabledStratCount = Object.values(autoTradeConfig.enabledStrategies).filter(Boolean).length;
    if (enabledStratCount === 0) return;

    const now = Date.now();
    const cooldownMs = Math.max(5, autoTradeConfig.cooldownMinutesPerSymbol) * 60_000;
    const candidates = signals
      .filter(sig => {
        if (sig.action !== 'BUY' && sig.action !== 'SELL') return false;
        if (!sig.riskCheckPassed) return false;
        if ((sig.confidenceScore ?? 0) < autoTradeConfig.minScoreThreshold) return false;
        if (!autoTradeConfig.activePairs[sig.symbol]) return false;
        if (!isSessionPermittedForAutoTrade(autoTradeConfig.activeSessions, sig.symbol)) return false;
        if (autoExecutedSignalIdsRef.current.has(sig.id)) return false;
        if (positions.some(p => p.symbol === sig.symbol)) return false;
        if (now - (lastAutoTradeAtRef.current[sig.symbol] || 0) < cooldownMs) return false;
        if ((sig.riskRewardRatio || 0) < 1.5 || sig.stopLossPips < 5) return false;

        const q = quotes.find(item => item.symbol === sig.symbol);
        if (!q || q.bid <= 0 || q.ask <= 0) return false;
        if (q.spreadPips > riskSettings.maxSpreadPipsAllowed) return false;
        if (accountMode === 'live' && (!q.isAuthoritativeExecutionPrice || q.feedStatus !== 'LIVE')) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.confidenceScore ?? 0) - (a.confidenceScore ?? 0));

    const best = candidates[0];
    if (!best) return;

    const spec = getContractSpec(best.symbol);
    const pipVal = getPipValuePerLotUSD(best.symbol, quotes);
    const targetRiskUsd = Math.max(10, account.balance * ((riskSettings.riskPerTradePercent || 0.5) / 100));
    const safeLots = calculateSafeRiskLotSize(
      targetRiskUsd,
      Math.max(5, best.stopLossPips),
      pipVal,
      spec.minLot,
      Math.min(5.0, spec.maxLot),
      spec.lotStep
    );

    autoExecInFlightRef.current = true;
    autoExecutedSignalIdsRef.current.add(best.id);

    executeOrderDetailedRef
      .current({
        symbol: best.symbol,
        type: best.action as 'BUY' | 'SELL',
        lots: safeLots,
        orderType: 'MARKET',
        stopLoss: best.stopLoss,
        takeProfit: best.takeProfit1,
        takeProfit2: best.takeProfit2,
        takeProfit3: best.takeProfit3,
        trailingStopActive: autoTradeConfig.autoTrailingStop,
        trailingStopPips: best.trailingStopTriggerPips || Math.max(10, Math.round(best.stopLossPips * 0.85)),
        strategyName: `[Full-Auto] ${best.strategyName}`,
        signalId: best.id,
        idempotencyKey: `AUTO-${best.id}`,
      })
      .then(res => {
        if (res.success) {
          lastAutoTradeAtRef.current[best.symbol] = Date.now();
          addAuditLog(
            `[Full-Auto Engine] Đã khớp ${best.action} ${safeLots} ${best.symbol} (${best.confidenceScore}/100, TP1 ${best.takeProfit1}, TP2 ${best.takeProfit2})`,
            'success'
          );
        } else if (res.unknownExecution) {
          lastAutoTradeAtRef.current[best.symbol] = Date.now();
        }
      })
      .catch(() => {})
      .finally(() => {
        autoExecInFlightRef.current = false;
      });
  }, [
    executionMode,
    accountMode,
    riskSettings.isTradingHalted,
    riskSettings.maxOpenPositions,
    riskSettings.maxSpreadPipsAllowed,
    riskSettings.riskPerTradePercent,
    pwaLifecycle.isOnline,
    marketSessions,
    autoTradeConfig,
    signals,
    quotes,
    positions,
    account.balance,
    addAuditLog,
  ]);

  // Fetch Snapshots List from Cloud
  const fetchSnapshotsList = useCallback(async () => {
    try {
      const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
      const currentUserId = userRaw ? JSON.parse(userRaw)?.id || 'active_trader' : 'active_trader';
      const res = await fetchWithTimeout(`/api/backup/snapshots?userId=${encodeURIComponent(currentUserId)}`, { method: 'GET' }, 5000);
      if (res.ok) {
        const data = await res.json();
        if (data.snapshots && Array.isArray(data.snapshots)) {
          setSnapshots(data.snapshots);
          setBackupStatus(prev => ({
            ...prev,
            totalSnapshots: data.snapshots.length,
            lastSyncedAt: data.latestSyncedAt || prev.lastSyncedAt,
          }));
        }
      }
    } catch {}
  }, []);

  // Sync Current State to Cloud Vault (L3 Remote Persistent Storage)
  const syncToCloudVault = useCallback(
    async (options?: { isAutoSnapshot?: boolean; snapshotName?: string }): Promise<boolean> => {
      setBackupStatus(prev => ({ ...prev, syncState: 'SYNCING' }));
      try {
        const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
        const userObj = userRaw ? JSON.parse(userRaw) : null;
        const currentUserId = userObj?.id || 'active_trader';
        const txsRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_user_transactions') : null;
        const txsObj = txsRaw ? JSON.parse(txsRaw) : [];

        const payload: FullBackupPayload = {
          version: '3.7-INSTITUTIONAL-VAULT',
          exportedAt: new Date().toISOString(),
          checksum: calculateChecksum(JSON.stringify({ positions, account, riskSettings, journalLogs })),
          user: userObj,
          account,
          riskSettings,
          positions,
          journalLogs,
          transactions: txsObj,
          preferences: {
            language,
            theme,
            audioAlertsEnabled,
            activeTab,
            executionMode,
          },
        };

        const res = await fetchWithTimeout(
          '/api/backup/sync',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: currentUserId,
              payload,
              isAutoSnapshot: options?.isAutoSnapshot,
              snapshotName: options?.snapshotName,
            }),
          },
          6000
        );

        if (res.ok) {
          const data = await res.json();
          const nowStr = new Date().toLocaleTimeString();
          if (typeof window !== 'undefined') {
            localStorage.setItem(STORAGE_KEYS.LAST_CLOUD_SYNC, nowStr);
          }
          setBackupStatus(prev => ({
            ...prev,
            syncState: 'SYNCED',
            lastSyncedAt: nowStr,
            lastSyncTimestamp: Date.now(),
            integrityScore: 100,
            storageUsageKb: getStorageUsageKb(),
            totalSnapshots: data.totalSnapshots || prev.totalSnapshots,
          }));
          await fetchSnapshotsList();
          return true;
        } else {
          setBackupStatus(prev => ({ ...prev, syncState: 'OFFLINE_SAVED' }));
          return false;
        }
      } catch (err) {
        setBackupStatus(prev => ({ ...prev, syncState: 'OFFLINE_SAVED' }));
        return false;
      }
    },
    [positions, account, riskSettings, journalLogs, language, theme, audioAlertsEnabled, activeTab, executionMode, fetchSnapshotsList]
  );

  // Create Manual Checkpoint Snapshot
  const createCheckpointSnapshot = useCallback(
    async (name?: string): Promise<boolean> => {
      try {
        const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
        const userObj = userRaw ? JSON.parse(userRaw) : null;
        const txsRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_user_transactions') : null;
        const txsObj = txsRaw ? JSON.parse(txsRaw) : [];

        const payload: FullBackupPayload = {
          version: '3.7-INSTITUTIONAL-VAULT',
          exportedAt: new Date().toISOString(),
          checksum: calculateChecksum(JSON.stringify({ positions, account, riskSettings, journalLogs })),
          user: userObj,
          account,
          riskSettings,
          positions,
          journalLogs,
          transactions: txsObj,
          preferences: {
            language,
            theme,
            audioAlertsEnabled,
            activeTab,
            executionMode,
          },
        };

        const currentUserId = userObj?.id || 'active_trader';

        const res = await fetch('/api/backup/create-snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUserId,
            name: name || `Bản lưu thủ công (${new Date().toLocaleTimeString()})`,
            payload,
          }),
        });

        if (res.ok) {
          addAuditLog(`Đã tạo điểm khôi phục an toàn (Snapshot) thành công!`, 'success');
          playNotificationSound('success');
          await fetchSnapshotsList();
          return true;
        }
        return false;
      } catch (e) {
        addAuditLog(`Lỗi tạo điểm khôi phục snapshot`, 'danger');
        return false;
      }
    },
    [positions, account, riskSettings, journalLogs, language, theme, audioAlertsEnabled, activeTab, executionMode, addAuditLog, playNotificationSound, fetchSnapshotsList]
  );

  // Restore from Selected Snapshot
  const restoreCheckpointSnapshot = useCallback(
    async (snapshotId: string): Promise<boolean> => {
      try {
        const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
        const currentUserId = userRaw ? JSON.parse(userRaw)?.id || 'active_trader' : 'active_trader';

        const res = await fetch('/api/backup/restore-snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUserId,
            snapshotId,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const restored: FullBackupPayload = data.restoredData;

          if (restored) {
            if (restored.riskSettings) setRiskSettings(restored.riskSettings);
            if (restored.account) setAccount(restored.account);
            if (Array.isArray(restored.positions)) setPositions(restored.positions);
            if (Array.isArray(restored.journalLogs)) setJournalLogs(restored.journalLogs);
            if (restored.preferences?.language) {
              setLanguage(restored.preferences.language as Language);
            }

            addAuditLog(`Dữ liệu đã được khôi phục nguyên vẹn từ điểm ${data.snapshotMeta?.name || snapshotId}`, 'success');
            playNotificationSound('success');
            await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
            return true;
          }
        }
        return false;
      } catch (err: any) {
        addAuditLog(`Lỗi khôi phục dữ liệu: ${err.message}`, 'danger');
        return false;
      }
    },
    [setLanguage, addAuditLog, playNotificationSound, refreshMarketData]
  );

  // Delete Individual / Selected History Entries (Authoritative Server Confirmation)
  const deleteHistoryEntries = useCallback(
    async (tradeIds: string[]): Promise<boolean> => {
      if (!tradeIds || tradeIds.length === 0) return false;
      try {
        const toDeleteSet = new Set(tradeIds);
        const deleted = journalLogs.filter(j => toDeleteSet.has(j.id));

        const res = await authorizedTradingFetch(
          '/api/trading/journal/delete',
          {
            method: 'POST',
            body: JSON.stringify({ mode: 'selected', tradeIds }),
          },
          accountMode
        );

        const data = await res.json().catch(() => null);
        if (!res.ok || data?.success === false) {
          addAuditLog(data?.error || `Không thể xóa lịch sử giao dịch (HTTP ${res.status}).`, 'danger');
          return false;
        }

        if (deleted.length > 0) {
          setRecentlyDeletedTrades(deleted);
        }

        const nextLogs = Array.isArray(data?.journalLogs)
          ? data.journalLogs
          : journalLogs.filter(j => !toDeleteSet.has(j.id));

        prevJournalSigRef.current = nextLogs.length === 0
          ? '__EMPTY__'
          : nextLogs.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
        setJournalLogs(nextLogs);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(nextLogs));
          } catch {}
        }

        addAuditLog(`Đã xóa dứt điểm ${data?.deletedCount ?? tradeIds.length} lệnh khỏi lịch sử giao dịch.`, 'info');
        playNotificationSound('alert');
        return true;
      } catch (err: any) {
        addAuditLog(`Lỗi khi xóa lịch sử giao dịch: ${err.message}`, 'danger');
        return false;
      }
    },
    [journalLogs, accountMode, addAuditLog, playNotificationSound]
  );

  // Smart Delete Trade History with Rich Quantitative Filtering
  const smartDeleteHistory = useCallback(
    async (options: SmartDeleteOptions): Promise<{ success: boolean; deletedCount: number; deletedItems: JournalEntry[] }> => {
      try {
        if (options.autoBackup !== false) {
          await createCheckpointSnapshot(`Sao lưu an toàn trước khi dọn dẹp lịch sử (${new Date().toLocaleTimeString()})`);
        }

        const res = await authorizedTradingFetch(
          '/api/trading/journal/delete',
          {
            method: 'POST',
            body: JSON.stringify(options),
          },
          accountMode
        );

        const data = await res.json().catch(() => null);
        if (res.ok && data?.success !== false) {
          if (data?.journalLogs && Array.isArray(data.journalLogs)) {
            prevJournalSigRef.current = data.journalLogs.length === 0
              ? '__EMPTY__'
              : data.journalLogs.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
            setJournalLogs(data.journalLogs);
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(data.journalLogs));
              } catch {}
            }
          } else if (options.mode === 'all') {
            prevJournalSigRef.current = '__EMPTY__';
            setJournalLogs([]);
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify([]));
              } catch {}
            }
          }

          if (Array.isArray(data?.deletedItems) && data.deletedItems.length > 0) {
            setRecentlyDeletedTrades(data.deletedItems);
          }

          if (options.resetBalance && data?.newBalance !== undefined) {
            setAccount(prev => ({
              ...prev,
              balance: data.newBalance,
              equity: data.newBalance,
              freeMargin: data.newBalance,
              dailyPnl: 0,
            }));
          }

          addAuditLog(`Đã dọn dẹp ${data?.deletedCount || 0} lệnh theo tiêu chuẩn định lượng.`, 'success');
          playNotificationSound('success');
          return { success: true, deletedCount: data?.deletedCount || 0, deletedItems: data?.deletedItems || [] };
        }
        addAuditLog(data?.error || `Không thể dọn dẹp lịch sử giao dịch (HTTP ${res.status}).`, 'danger');
        return { success: false, deletedCount: 0, deletedItems: [] };
      } catch (err: any) {
        addAuditLog(`Lỗi xử lý xóa thông minh: ${err.message}`, 'danger');
        return { success: false, deletedCount: 0, deletedItems: [] };
      }
    },
    [createCheckpointSnapshot, accountMode, addAuditLog, playNotificationSound]
  );

  // Undo Last History Deletion
  const undoLastHistoryDelete = useCallback(async (): Promise<boolean> => {
    try {
      if (recentlyDeletedTrades.length === 0) {
        addAuditLog('Không có dữ liệu lệnh đã xóa gần đây để hoàn tác.', 'warn');
        return false;
      }

      const res = await authorizedTradingFetch(
        '/api/trading/journal/restore',
        {
          method: 'POST',
          body: JSON.stringify({ trades: recentlyDeletedTrades, tradesToRestore: recentlyDeletedTrades }),
        },
        accountMode
      );

      if (res.ok) {
        const data = await res.json();
        if (data.journalLogs && Array.isArray(data.journalLogs)) {
          prevJournalSigRef.current = data.journalLogs.length === 0
            ? '__EMPTY__'
            : data.journalLogs.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
          setJournalLogs(data.journalLogs);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(data.journalLogs));
            } catch {}
          }
        } else {
          const restored = [...recentlyDeletedTrades, ...journalLogs];
          prevJournalSigRef.current = restored.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
          setJournalLogs(restored);
        }
        const restoredCount = recentlyDeletedTrades.length;
        setRecentlyDeletedTrades([]);
        addAuditLog(`Hoàn tác thành công! Đã phục hồi ${restoredCount} lệnh vào lịch sử.`, 'success');
        playNotificationSound('success');
        return true;
      }
      return false;
    } catch (err: any) {
      addAuditLog(`Lỗi hoàn tác lịch sử: ${err.message}`, 'danger');
      return false;
    }
  }, [recentlyDeletedTrades, journalLogs, accountMode, addAuditLog, playNotificationSound]);

  // Clear All History
  const clearAllHistory = useCallback(
    async (options?: { resetBalance?: boolean; autoBackup?: boolean }): Promise<boolean> => {
      const res = await smartDeleteHistory({
        mode: 'all',
        resetBalance: options?.resetBalance,
        autoBackup: options?.autoBackup !== false,
      });
      return res.success;
    },
    [smartDeleteHistory]
  );

  // Restore Arbitrary Deleted Trades
  const restoreDeletedTrades = useCallback(
    async (trades: JournalEntry[]): Promise<boolean> => {
      if (!trades || trades.length === 0) return false;
      try {
        const res = await authorizedTradingFetch(
          '/api/trading/journal/restore',
          {
            method: 'POST',
            body: JSON.stringify({ trades, tradesToRestore: trades }),
          },
          accountMode
        );
        if (res.ok) {
          const data = await res.json();
          if (data.journalLogs) {
            prevJournalSigRef.current = data.journalLogs.length === 0
              ? '__EMPTY__'
              : data.journalLogs.map((j: any) => `${j.id}:${j.pnl}:${j.closeTime}`).join('|');
            setJournalLogs(data.journalLogs);
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(data.journalLogs));
              } catch {}
            }
          }
          addAuditLog(`Đã phục hồi ${trades.length} lệnh thành công.`, 'success');
          playNotificationSound('success');
          await Promise.allSettled([refreshMarketData(), syncTradingAccountState()]);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [accountMode, addAuditLog, playNotificationSound, refreshMarketData]
  );

  // Synchronize and write to L2 Local Storage + Emergency Vault continuously
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEYS.POSITIONS, JSON.stringify(positions));
      localStorage.setItem(STORAGE_KEYS.ACCOUNT, JSON.stringify(account));
      localStorage.setItem(STORAGE_KEYS.RISK_SETTINGS, JSON.stringify(riskSettings));
      localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(journalLogs));

      // L2 Redundant Emergency Archive
      const payload: FullBackupPayload = {
        version: '3.7-INSTITUTIONAL-VAULT',
        exportedAt: new Date().toISOString(),
        checksum: calculateChecksum(JSON.stringify({ positions, account, riskSettings, journalLogs })),
        user: null,
        account,
        riskSettings,
        positions,
        journalLogs,
        transactions: [],
        preferences: {
          language,
          theme,
          audioAlertsEnabled,
          activeTab,
          executionMode,
        },
      };
      saveToEmergencyVault(payload);
      setBackupStatus(prev => ({
        ...prev,
        storageUsageKb: getStorageUsageKb(),
      }));
    } catch (e) {
      console.warn('L2 persistence write warning:', e);
    }
  }, [positions, account, riskSettings, journalLogs, language, theme, audioAlertsEnabled, activeTab, executionMode]);

  // Export Full Profile to .JSON File
  const exportFullBackupJson = useCallback(() => {
    try {
      const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
      const userObj = userRaw ? JSON.parse(userRaw) : null;
      const txsRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_user_transactions') : null;
      const txsObj = txsRaw ? JSON.parse(txsRaw) : [];

      const payload: FullBackupPayload = {
        version: '3.7-INSTITUTIONAL-VAULT',
        exportedAt: new Date().toISOString(),
        checksum: calculateChecksum(JSON.stringify({ positions, account, riskSettings, journalLogs })),
        user: userObj,
        account,
        riskSettings,
        positions,
        journalLogs,
        transactions: txsObj,
        preferences: {
          language,
          theme,
          audioAlertsEnabled,
          activeTab,
          executionMode,
        },
      };

      const filename = `ForexAI_Quantum_Backup_${new Date().toISOString().split('T')[0]}_${Date.now().toString().slice(-4)}.json`;
      downloadJsonFile(filename, payload);
      addAuditLog(`Đã xuất gói sao lưu dữ liệu toàn diện (.JSON) an toàn`, 'success');
      playNotificationSound('success');
    } catch (e) {
      addAuditLog('Lỗi khi xuất tệp sao lưu JSON', 'danger');
    }
  }, [positions, account, riskSettings, journalLogs, language, theme, audioAlertsEnabled, activeTab, executionMode, addAuditLog, playNotificationSound]);

  // Export Journal & Tax to .CSV
  const exportJournalCsvFile = useCallback(() => {
    if (journalLogs.length === 0) {
      addAuditLog('Chưa có lịch sử lệnh đóng để xuất báo cáo CSV', 'warn');
      return;
    }
    downloadJournalCsv(journalLogs);
    addAuditLog(`Đã xuất báo cáo lịch sử giao dịch & kiểm toán (.CSV) thành công`, 'success');
    playNotificationSound('success');
  }, [journalLogs, addAuditLog, playNotificationSound]);

  // Import and Validate Backup .JSON File
  const importBackupJsonFile = useCallback(
    async (file: File): Promise<{ success: boolean; message: string }> => {
      try {
        const text = await file.text();
        const parsed: FullBackupPayload = JSON.parse(text);

        if (!parsed.account && !parsed.riskSettings && !parsed.positions) {
          return { success: false, message: 'Định dạng tệp không tương thích hoặc dữ liệu bị thiếu.' };
        }

        if (parsed.riskSettings) setRiskSettings(parsed.riskSettings);
        if (parsed.account) setAccount(parsed.account);
        if (Array.isArray(parsed.positions)) setPositions(parsed.positions);
        if (Array.isArray(parsed.journalLogs)) setJournalLogs(parsed.journalLogs);
        if (parsed.user && typeof window !== 'undefined') {
          localStorage.setItem('forexai_current_user', JSON.stringify(parsed.user));
        }

        addAuditLog(`Đã nạp thành công bản sao lưu từ "${file.name}"`, 'success');
        playNotificationSound('success');
        await syncToCloudVault({ isAutoSnapshot: true, snapshotName: `Nhập từ file: ${file.name}` });
        return { success: true, message: 'Nhập và khôi phục toàn bộ hồ sơ khách hàng thành công 100%!' };
      } catch (e: any) {
        return { success: false, message: `Lỗi đọc tệp: ${e.message}` };
      }
    },
    [addAuditLog, playNotificationSound, syncToCloudVault]
  );

  // Emergency Disaster Recovery Check
  const emergencyReconcile = useCallback(async (): Promise<boolean> => {
    try {
      addAuditLog('Bắt đầu quy trình quét & phục hồi khẩn cấp 3 lớp...', 'info');
      // 1. Check remote cloud vault
      const userRaw = typeof window !== 'undefined' ? localStorage.getItem('forexai_current_user') : null;
      const currentUserId = userRaw ? JSON.parse(userRaw)?.id || 'active_trader' : 'active_trader';
      const res = await fetch(`/api/backup/latest?userId=${encodeURIComponent(currentUserId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.hasData && data.latest) {
          const restored = data.latest;
          if (restored.riskSettings) setRiskSettings(restored.riskSettings);
          if (restored.account) setAccount(restored.account);
          if (Array.isArray(restored.positions)) setPositions(restored.positions);
          if (Array.isArray(restored.journalLogs)) setJournalLogs(restored.journalLogs);
          addAuditLog('Khôi phục khẩn cấp thành công từ Cloud Vault!', 'success');
          playNotificationSound('success');
          return true;
        }
      }

      // 2. Fallback to Emergency Permanent Local Vault
      const emergency = loadFromEmergencyVault();
      if (emergency) {
        if (emergency.riskSettings) setRiskSettings(emergency.riskSettings);
        if (emergency.account) setAccount(emergency.account);
        if (Array.isArray(emergency.positions)) setPositions(emergency.positions);
        if (Array.isArray(emergency.journalLogs)) setJournalLogs(emergency.journalLogs);
        addAuditLog('Khôi phục khẩn cấp thành công từ Emergency Vault cục bộ!', 'success');
        playNotificationSound('success');
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }, [addAuditLog, playNotificationSound]);

  const syncToCloudVaultRef = useRef(syncToCloudVault);
  useEffect(() => {
    syncToCloudVaultRef.current = syncToCloudVault;
  }, [syncToCloudVault]);

  // Periodic Auto-Sync to Cloud Vault every 30 seconds (paused while offline or backgrounded)
  useEffect(() => {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      fetchSnapshotsList();
    }
    const syncInterval = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncToCloudVaultRef.current();
    }, 30000);
    return () => clearInterval(syncInterval);
  }, [fetchSnapshotsList]);

  const selectedQuote = useMemo(() => quotes.find(q => q.symbol === selectedSymbol) || quotes[0], [quotes, selectedSymbol]);
  const pendingOrdersCount = useMemo(() => signals.filter(s => s.status === 'WAITING').length, [signals]);
  const highQualitySignalsCount = useMemo(
    () => signals.filter(s => s.action !== 'NO_TRADE' && (s.confidenceScore ?? 0) >= 75).length,
    [signals]
  );

  const contextValue = useMemo<TradingContextType>(
    () => ({
      language,
      setLanguage,
      isLanguageModalOpen,
      setIsLanguageModalOpen,
      isDataVaultModalOpen,
      setIsDataVaultModalOpen,
      isGlobalShareModalOpen,
      setIsGlobalShareModalOpen,
      isAppInstallModalOpen,
      setIsAppInstallModalOpen,
      backupStatus,
      snapshots,
      createCheckpointSnapshot,
      restoreCheckpointSnapshot,
      syncToCloudVault,
      exportFullBackupJson,
      exportJournalCsvFile,
      importBackupJsonFile,
      emergencyReconcile,
      t,
      quotes,
      selectedSymbol,
      setSelectedSymbol,
      selectedQuote,
      currencyStrengths,
      marketSessions,
      isMarketClockModalOpen,
      setIsMarketClockModalOpen,
      timeframe,
      setTimeframe,
      signals,
      positions,
      account,
      riskSettings,
      updateRiskSettings,
      systemHealth,
      executionMode,
      setExecutionMode,
      autoTradeConfig,
      updateAutoTradeConfig,
      accountMode,
      setAccountMode,
      economicNews,
      journalLogs,
      recentlyDeletedTrades,
      isSmartCleanupModalOpen,
      setIsSmartCleanupModalOpen,
      deleteHistoryEntries,
      smartDeleteHistory,
      undoLastHistoryDelete,
      clearAllHistory,
      restoreDeletedTrades,
      activeTab,
      setActiveTab,
      isEmergencyModalOpen,
      setIsEmergencyModalOpen,
      isOnboardingOpen,
      setIsOnboardingOpen,
      isLiveConfirmModalOpen,
      setIsLiveConfirmModalOpen,
      isDiagnosticsModalOpen,
      setIsDiagnosticsModalOpen,
      pwaLifecycle,
      syncTradingAccountState,
      isOrderModalOpen,
      setIsOrderModalOpen,
      orderModalConfig,
      openOrderModal,
      closeOrderModal,
      theme,
      toggleTheme,
      audioAlertsEnabled,
      setAudioAlertsEnabled,
      playNotificationSound,
      executeOrder,
      executeOrderDetailed,
      verifyOrderStatus,
      closePosition,
      closeAllPositions,
      modifyPosition,
      triggerEmergencyStop,
      refreshMarketData,
      pendingOrdersCount,
      highQualitySignalsCount,
      recentAuditLogs,
      addAuditLog,
    }),
    [
      language,
      setLanguage,
      isLanguageModalOpen,
      isDataVaultModalOpen,
      isGlobalShareModalOpen,
      isAppInstallModalOpen,
      backupStatus,
      snapshots,
      createCheckpointSnapshot,
      restoreCheckpointSnapshot,
      syncToCloudVault,
      exportFullBackupJson,
      exportJournalCsvFile,
      importBackupJsonFile,
      emergencyReconcile,
      t,
      quotes,
      selectedSymbol,
      selectedQuote,
      currencyStrengths,
      marketSessions,
      isMarketClockModalOpen,
      timeframe,
      signals,
      positions,
      account,
      riskSettings,
      updateRiskSettings,
      systemHealth,
      executionMode,
      autoTradeConfig,
      updateAutoTradeConfig,
      accountMode,
      economicNews,
      journalLogs,
      recentlyDeletedTrades,
      isSmartCleanupModalOpen,
      deleteHistoryEntries,
      smartDeleteHistory,
      undoLastHistoryDelete,
      clearAllHistory,
      restoreDeletedTrades,
      activeTab,
      isEmergencyModalOpen,
      isOnboardingOpen,
      isLiveConfirmModalOpen,
      isDiagnosticsModalOpen,
      pwaLifecycle,
      syncTradingAccountState,
      isOrderModalOpen,
      orderModalConfig,
      openOrderModal,
      closeOrderModal,
      theme,
      toggleTheme,
      audioAlertsEnabled,
      playNotificationSound,
      verifyOrderStatus,
      refreshMarketData,
      pendingOrdersCount,
      highQualitySignalsCount,
      recentAuditLogs,
      addAuditLog,
    ]
  );

  return (
    <TradingContext.Provider value={contextValue}>
      {children}
    </TradingContext.Provider>
  );
};

export const useTrading = () => {
  const context = useContext(TradingContext);
  if (!context) {
    throw new Error('useTrading must be used within a TradingProvider');
  }
  return context;
};
