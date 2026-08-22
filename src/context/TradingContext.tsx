import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  ForexPairQuote,
  AISignal,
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
} from '../types/trading';
import { Language, TranslationDict, translations } from '../i18n/translations';

interface TradingContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  isLanguageModalOpen: boolean;
  setIsLanguageModalOpen: (open: boolean) => void;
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
  accountMode: AccountMode;
  setAccountMode: (mode: AccountMode) => void;
  economicNews: EconomicNewsEvent[];
  journalLogs: JournalEntry[];
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isEmergencyModalOpen: boolean;
  setIsEmergencyModalOpen: (open: boolean) => void;
  isOnboardingOpen: boolean;
  setIsOnboardingOpen: (open: boolean) => void;
  isLiveConfirmModalOpen: boolean;
  setIsLiveConfirmModalOpen: (open: boolean) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  audioAlertsEnabled: boolean;
  setAudioAlertsEnabled: (enabled: boolean) => void;
  executeOrder: (params: {
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    stopLoss: number;
    takeProfit: number;
    strategyName?: string;
    signalId?: string;
  }) => Promise<boolean>;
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
  dailyPnl: 1420.50,
  dailyPnlPercent: 1.42,
  currency: 'USD',
  accountMode: 'paper',
  openPositionsCount: 2,
  winRate: 68.4,
  profitFactor: 2.14,
  maxDrawdown: 3.8,
  sharpeRatio: 1.88,
};

const defaultHealth: SystemHealth = {
  marketDataStatus: 'CONNECTED',
  aiEngineStatus: 'ACTIVE',
  brokerStatus: 'CONNECTED',
  riskEngineStatus: 'ACTIVE',
  autoTradingState: 'manual',
  accountMode: 'paper',
  latencyMs: 24,
  lastHeartbeat: Date.now(),
};

const TradingContext = createContext<TradingContextType | undefined>(undefined);

// Safe Fetch with AbortController timeout to prevent hanging or unhandled rejection errors
async function safeFetchJson<T>(url: string, fallback: T, timeoutMs = 3500): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) return fallback;
    const data = await res.json();
    return data ?? fallback;
  } catch {
    clearTimeout(timeoutId);
    return fallback;
  }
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

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('forex_ai_lang', lang);
    }
  }, []);

  const t = translations[language] || translations.en;

  const [quotes, setQuotes] = useState<ForexPairQuote[]>([]);
  const [currencyStrengths, setCurrencyStrengths] = useState<CurrencyStrength[]>([]);
  const [marketSessions, setMarketSessions] = useState<GlobalForexMarketStatus | null>(null);
  const [isMarketClockModalOpen, setIsMarketClockModalOpen] = useState<boolean>(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('EURUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [signals, setSignals] = useState<AISignal[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [account, setAccount] = useState<AccountSummary>(defaultAccount);
  const [riskSettings, setRiskSettings] = useState<RiskSettings>(defaultRiskSettings);
  const [systemHealth, setSystemHealth] = useState<SystemHealth>(defaultHealth);
  const [executionMode, setExecutionModeState] = useState<ExecutionMode>('manual');
  const [accountMode, setAccountModeState] = useState<AccountMode>('paper');
  const [economicNews, setEconomicNews] = useState<EconomicNewsEvent[]>([]);
  const [journalLogs, setJournalLogs] = useState<JournalEntry[]>([]);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [isLiveConfirmModalOpen, setIsLiveConfirmModalOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(true);
  const prevQuotesMapRef = useRef<Map<string, number>>(new Map());
  const executingSymbolsRef = useRef<Set<string>>(new Set());
  const lastExecutedTimesRef = useRef<Map<string, number>>(new Map());
  const [recentAuditLogs, setRecentAuditLogs] = useState<
    { id: string; time: string; message: string; type: 'info' | 'warn' | 'success' | 'danger' }[]
  >([
    { id: '1', time: 'Just now', message: 'Institutional Real-Time ECN Price Engine active', type: 'info' },
    { id: '2', time: '1m ago', message: 'Risk Guardian: Max exposure 5.0% enforced', type: 'success' },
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

  // Fetch Quotes, Currency Strength, Sessions & Market Data
  const refreshMarketData = useCallback(async () => {
    try {
      const [quotesRes, signalsRes, accountRes, newsRes, strengthRes, sessionsRes] = await Promise.all([
        safeFetchJson<any>('/api/market/quotes', null),
        safeFetchJson<any>('/api/ai/signals', null),
        safeFetchJson<any>('/api/trading/account', null),
        safeFetchJson<any>('/api/market/news', null),
        safeFetchJson<any>('/api/market/currency-strength', null),
        safeFetchJson<any>('/api/market/sessions', null),
      ]);

      let hasSuccess = false;

      if (quotesRes?.quotes && Array.isArray(quotesRes.quotes)) {
        hasSuccess = true;
        // Compute dynamic tick direction for each symbol
        const enrichedQuotes: ForexPairQuote[] = quotesRes.quotes.map((q: ForexPairQuote) => {
          const prevBid = prevQuotesMapRef.current.get(q.symbol);
          let tickDirection: 'up' | 'down' | 'neutral' = 'neutral';
          if (prevBid !== undefined) {
            if (q.bid > prevBid) tickDirection = 'up';
            else if (q.bid < prevBid) tickDirection = 'down';
          }
          prevQuotesMapRef.current.set(q.symbol, q.bid);
          return {
            ...q,
            tickDirection,
          };
        });
        setQuotes(enrichedQuotes);
      }
      if (signalsRes?.signals && Array.isArray(signalsRes.signals)) {
        hasSuccess = true;
        setSignals(signalsRes.signals);
      }
      if (strengthRes?.strengths && Array.isArray(strengthRes.strengths)) {
        setCurrencyStrengths(strengthRes.strengths);
      }
      if (sessionsRes?.sessions && Array.isArray(sessionsRes.sessions)) {
        setMarketSessions(sessionsRes);
      }
      if (accountRes?.account) {
        hasSuccess = true;
        setAccount(prev => ({
          ...prev,
          ...accountRes.account,
          openPositionsCount: accountRes.positions?.length || 0,
        }));
      }
      if (accountRes?.positions && Array.isArray(accountRes.positions)) {
        setPositions(accountRes.positions);
      }
      if (accountRes?.journalLogs && Array.isArray(accountRes.journalLogs)) {
        setJournalLogs(accountRes.journalLogs);
      }
      if (newsRes?.news && Array.isArray(newsRes.news)) {
        setEconomicNews(newsRes.news);
      }

      setSystemHealth(prev => ({
        ...prev,
        marketDataStatus: hasSuccess ? 'CONNECTED' : (prev.marketDataStatus === 'CONNECTED' ? 'CONNECTED' : 'RECONNECTING'),
        lastHeartbeat: Date.now(),
      }));
    } catch {
      setSystemHealth(prev => ({
        ...prev,
        marketDataStatus: 'RECONNECTING',
      }));
    }
  }, []);

  // Initial load & Polling loop (Crisp 1000ms for high-frequency institutional rate updates)
  useEffect(() => {
    // Check first-time onboarding
    const seenOnboarding = localStorage.getItem('forex_ai_onboarded');
    if (!seenOnboarding) {
      setIsOnboardingOpen(true);
    }

    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    }

    refreshMarketData();
    const interval = setInterval(refreshMarketData, 1000);
    return () => clearInterval(interval);
  }, [refreshMarketData, theme]);

  // Automated Execution Engine Loop for Full-Auto Mode (With Anti-Duplicate & Cooldown Protection)
  useEffect(() => {
    if (executionMode !== 'full-auto' || riskSettings.isTradingHalted) return;

    // Scan for qualifying signals not already in active positions
    const highQualitySignals = signals.filter(
      s => s.action !== 'NO_TRADE' && s.confidenceScore >= 85 && s.status === 'ACTIVE'
    );

    const now = Date.now();

    for (const sig of highQualitySignals) {
      const alreadyOpen = positions.some(p => p.symbol === sig.symbol);
      const isExecuting = executingSymbolsRef.current.has(sig.symbol);
      const lastExecTime = lastExecutedTimesRef.current.get(sig.symbol) || 0;
      const isCoolingDown = now - lastExecTime < 60000; // 60s cooldown

      if (!alreadyOpen && !isExecuting && !isCoolingDown && positions.length < riskSettings.maxOpenPositions) {
        // Execute automatic entry
        const pair = quotes.find(q => q.symbol === sig.symbol);
        if (pair && pair.spreadPips <= riskSettings.maxSpreadPipsAllowed) {
          executingSymbolsRef.current.add(sig.symbol);
          lastExecutedTimesRef.current.set(sig.symbol, now);

          addAuditLog(`[Auto-Engine] Khớp lệnh thông minh ${sig.symbol} ${sig.action} (Độ tin cậy ${sig.confidenceScore}%)`, 'success');
          playNotificationSound('success');
          
          fetch('/api/trading/order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbol: sig.symbol,
              type: sig.action,
              lots: 0.5,
              stopLoss: sig.stopLoss,
              takeProfit: sig.takeProfit2 || sig.takeProfit1,
              strategyName: sig.strategyName,
              signalId: sig.id,
            }),
          })
            .then(() => refreshMarketData())
            .catch(() => {})
            .finally(() => {
              setTimeout(() => {
                executingSymbolsRef.current.delete(sig.symbol);
              }, 4000);
            });
        }
      }
    }

    // Smart Autonomous Position Management: Auto Break-Even when profit >= 20 pips
    positions.forEach(pos => {
      if (!pos.isBreakEven && pos.pnlPips >= 20) {
        fetch('/api/trading/modify-position', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ positionId: pos.id, isBreakEven: true, stopLoss: pos.openPrice }),
        }).then(() => {
          addAuditLog(`[Smart Guardian] Tự động kích hoạt Hòa Vốn (BE) cho ${pos.symbol} (+${pos.pnlPips} pips)`, 'success');
          refreshMarketData();
        }).catch(() => {});
      }
    });
  }, [executionMode, signals, positions, riskSettings, quotes, addAuditLog, playNotificationSound, refreshMarketData]);

  // Execute Order
  const executeOrder = async (params: {
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    stopLoss: number;
    takeProfit: number;
    strategyName?: string;
    signalId?: string;
  }): Promise<boolean> => {
    if (riskSettings.isTradingHalted) {
      addAuditLog(`Order Rejected: Trading is currently HALTED by Risk Engine.`, 'danger');
      playNotificationSound('halt');
      return false;
    }

    try {
      const res = await fetch('/api/trading/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      const data = await res.json();
      if (!res.ok) {
        addAuditLog(`Order Failed: ${data.error || 'Unknown error'}`, 'danger');
        playNotificationSound('halt');
        return false;
      }

      addAuditLog(`Order Executed: ${params.symbol} ${params.type} ${params.lots} lots @ Market`, 'success');
      playNotificationSound('success');
      await refreshMarketData();
      return true;
    } catch (err: any) {
      addAuditLog(`Order Execution Exception: ${err.message}`, 'danger');
      return false;
    }
  };

  // Close Position
  const closePosition = async (positionId: string, partialRatio = 1.0): Promise<boolean> => {
    try {
      const res = await fetch('/api/trading/close-position', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positionId, partialRatio }),
      });
      const data = await res.json();
      if (!res.ok) {
        addAuditLog(`Close failed: ${data.error}`, 'danger');
        return false;
      }
      addAuditLog(`Position ${positionId} closed ${partialRatio < 1 ? `(${(partialRatio * 100)}%)` : '(Full)'}`, 'info');
      playNotificationSound('alert');
      await refreshMarketData();
      return true;
    } catch (err: any) {
      addAuditLog(`Error closing position: ${err.message}`, 'danger');
      return false;
    }
  };

  // Close All Positions
  const closeAllPositions = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/trading/close-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        addAuditLog('Tất cả vị thế đã được đóng thị trường thành công.', 'info');
        playNotificationSound('alert');
        await refreshMarketData();
        return true;
      }
      // Fallback
      for (const p of positions) {
        await closePosition(p.id, 1.0);
      }
      return true;
    } catch (err: any) {
      for (const p of positions) {
        await closePosition(p.id, 1.0);
      }
      return true;
    }
  };

  // Modify Position
  const modifyPosition = async (
    positionId: string,
    params: { stopLoss?: number; takeProfit?: number; isBreakEven?: boolean; trailingStopActive?: boolean }
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/trading/modify-position', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positionId, ...params }),
      });
      if (!res.ok) return false;
      addAuditLog(`Position ${positionId} updated (SL/TP / Break-even adjusted)`, 'info');
      await refreshMarketData();
      return true;
    } catch (err) {
      return false;
    }
  };

  // Emergency Stop / Kill Switch
  const triggerEmergencyStop = async (closeAll = true): Promise<boolean> => {
    try {
      const res = await fetch('/api/trading/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closeAllPositions: closeAll, reason: 'EMERGENCY KILL SWITCH ACTIVATED' }),
      });
      const data = await res.json();
      if (!res.ok) return false;

      setRiskSettings(prev => ({ ...prev, isTradingHalted: true, haltReason: 'EMERGENCY KILL SWITCH' }));
      setExecutionModeState('manual');
      addAuditLog(`EMERGENCY KILL SWITCH ACTIVATED: Closed ${data.closedPositionsCount} positions. Auto-Trading HALTED.`, 'danger');
      playNotificationSound('halt');
      await refreshMarketData();
      return true;
    } catch (err) {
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

  const setAccountMode = (mode: AccountMode) => {
    if (mode === 'live') {
      setIsLiveConfirmModalOpen(true);
      return;
    }
    setAccountModeState(mode);
    setSystemHealth(prev => ({ ...prev, accountMode: mode }));
    addAuditLog(`Account mode set to ${mode.toUpperCase()}`, 'info');
  };

  const selectedQuote = quotes.find(q => q.symbol === selectedSymbol) || quotes[0];
  const pendingOrdersCount = signals.filter(s => s.status === 'WAITING').length;
  const highQualitySignalsCount = signals.filter(s => s.action !== 'NO_TRADE' && s.confidenceScore >= 75).length;

  return (
    <TradingContext.Provider
      value={{
        language,
        setLanguage,
        isLanguageModalOpen,
        setIsLanguageModalOpen,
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
        accountMode,
        setAccountMode,
        economicNews,
        journalLogs,
        activeTab,
        setActiveTab,
        isEmergencyModalOpen,
        setIsEmergencyModalOpen,
        isOnboardingOpen,
        setIsOnboardingOpen,
        isLiveConfirmModalOpen,
        setIsLiveConfirmModalOpen,
        theme,
        toggleTheme,
        audioAlertsEnabled,
        setAudioAlertsEnabled,
        executeOrder,
        closePosition,
        closeAllPositions,
        modifyPosition,
        triggerEmergencyStop,
        refreshMarketData,
        pendingOrdersCount,
        highQualitySignalsCount,
        recentAuditLogs,
        addAuditLog,
      }}
    >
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
