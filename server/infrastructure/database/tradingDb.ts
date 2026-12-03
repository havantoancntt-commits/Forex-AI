import fs from 'fs';
import path from 'path';

export interface StoredPosition {
  id: string;
  userId?: string;
  accountId?: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2?: number;
  takeProfit3?: number;
  trailingStopActive: boolean;
  trailingStopPips?: number;
  isBreakEven: boolean;
  openTime: number;
  pnl: number;
  pnlPips: number;
  pnlPercentage: number;
  commission: number;
  swap: number;
  accountMode: 'paper' | 'demo' | 'live';
  signalId?: string;
  strategyName?: string;
}

export interface JournalEntry {
  id: string;
  userId?: string;
  accountId?: string;
  positionId: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  openTime: number;
  closeTime: number;
  durationMs: number;
  durationFormatted: string;
  lots: number;
  commission: number;
  swap: number;
  grossPnl: number;
  pnl: number;
  pnlPips: number;
  pnlPercent: number;
  rMultiple: number;
  exitReason: string;
  strategyName: string;
  marketRegime: string;
  aiTradeScore: number | null;
  aiReasoning: string | null;
  aiPostMortem: string | null;
  userNotes?: string;
  mistakeTags?: string[];
}

export interface AccountState {
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  floatingPnl: number;
  dailyPnl: number;
  dailyPnlPercent: number;
  currency: string;
  accountMode: 'paper' | 'demo' | 'live';
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  currentDrawdownPercent?: number;
  sharpeRatio: number;
}

export interface RiskSettings {
  maxDailyLossPercent: number;
  maxTotalDrawdownPercent: number;
  maxRiskPerTradePercent: number;
  maxOpenPositions: number;
  maxLeverage: number;
  hardStopLossRequired: boolean;
  blockHighImpactNewsMinutes: number;
  enforceRiskRewardMinimum: number;
  weekendTradingAllowed?: boolean;
  maxSpreadPips?: number;
  symbolRestrictions?: string[];
  tradingSessions?: { asian?: boolean; london?: boolean; newYork?: boolean };
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  passwordHash?: string;
  passwordSalt?: string;
  role: 'trader' | 'analyst' | 'risk_manager' | 'admin';
  vipTier: 'FREE' | 'VIP_TIER_1' | 'VIP_TIER_2' | 'INSTITUTIONAL';
  vipExpiresAt?: number;
  createdAt: number;
  brokerAccounts?: Array<{
    id: string;
    brokerName: string;
    accountNumber: string;
    server: string;
    platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
    encryptedPassword?: string;
    status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  }>;
}

export interface RevokedToken {
  jti: string;
  userId?: string;
  revokedAt: number;
  expiresAt: number;
  reason?: string;
}

export interface TradingDbSchema {
  version: string;
  lastUpdated: string;
  users: UserProfile[];
  account: AccountState;
  riskSettings: RiskSettings;
  openPositions: StoredPosition[];
  journalLogs: JournalEntry[];
  deletedJournalBuffer: JournalEntry[];
  auditLogs: Array<{ id: string; time: string; message: string; type: string }>;
  revokedTokens?: RevokedToken[];
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'trading_db.json');

const INITIAL_JOURNAL_SEED: JournalEntry[] = [
  {
    id: 'TRD-894201',
    positionId: 'POS-PAST-01',
    symbol: 'XAUUSD',
    type: 'BUY',
    entryPrice: 2715.40,
    exitPrice: 2748.80,
    stopLoss: 2704.00,
    takeProfit: 2748.80,
    openTime: Date.now() - 86400000 * 1.8,
    closeTime: Date.now() - 86400000 * 0.4,
    durationMs: 86400000 * 1.4,
    durationFormatted: '1d 9h 36m',
    lots: 1.50,
    commission: -10.50,
    swap: -3.20,
    grossPnl: 5010.00,
    pnl: 4996.30,
    pnlPips: 334.0,
    pnlPercent: 3.33,
    rMultiple: 2.93,
    exitReason: 'Take Profit (TP)',
    strategyName: 'Technical SMC Execution',
    marketRegime: 'High Volatility Spike',
    aiTradeScore: null,
    aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
    aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
    userNotes: 'Tuân thủ chặt chẽ kỷ luật, giữ lệnh đúng lộ trình TP.',
    mistakeTags: ['Target Hit', 'Good Discipline', 'Followed Rule'],
  },
  {
    id: 'TRD-894202',
    positionId: 'POS-PAST-02',
    symbol: 'EURUSD',
    type: 'BUY',
    entryPrice: 1.08050,
    exitPrice: 1.08620,
    stopLoss: 1.07750,
    takeProfit: 1.08620,
    openTime: Date.now() - 86400000 * 2.5,
    closeTime: Date.now() - 86400000 * 1.8,
    durationMs: 86400000 * 0.7,
    durationFormatted: '16h 48m',
    lots: 2.00,
    commission: -14.00,
    swap: -2.10,
    grossPnl: 1140.00,
    pnl: 1123.90,
    pnlPips: 57.0,
    pnlPercent: 0.95,
    rMultiple: 1.90,
    exitReason: 'Take Profit (TP)',
    strategyName: 'Breakout Expansion Pro',
    marketRegime: 'Strong Bullish Trend',
    aiTradeScore: null,
    aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
    aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
    userNotes: 'Khớp lệnh kỹ thuật phá vỡ ngưỡng H4.',
    mistakeTags: ['Target Hit', 'Disciplined Profit'],
  },
  {
    id: 'TRD-894203',
    positionId: 'POS-PAST-03',
    symbol: 'USDJPY',
    type: 'SELL',
    entryPrice: 155.850,
    exitPrice: 154.950,
    stopLoss: 156.450,
    takeProfit: 154.950,
    openTime: Date.now() - 86400000 * 3.2,
    closeTime: Date.now() - 86400000 * 2.6,
    durationMs: 86400000 * 0.6,
    durationFormatted: '14h 24m',
    lots: 1.00,
    commission: -7.00,
    swap: +1.80,
    grossPnl: 580.80,
    pnl: 575.60,
    pnlPips: 90.0,
    pnlPercent: 0.58,
    rMultiple: 1.50,
    exitReason: 'Take Profit (TP)',
    strategyName: 'Supply/Demand Zone Rejection',
    marketRegime: 'Strong Bearish Trend',
    aiTradeScore: null,
    aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
    aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
    userNotes: 'Giao dịch sạch, lợi nhuận ổn định.',
    mistakeTags: ['Good Discipline'],
  },
  {
    id: 'TRD-894204',
    positionId: 'POS-PAST-04',
    symbol: 'GBPUSD',
    type: 'BUY',
    entryPrice: 1.29850,
    exitPrice: 1.29520,
    stopLoss: 1.29520,
    takeProfit: 1.30600,
    openTime: Date.now() - 86400000 * 4.1,
    closeTime: Date.now() - 86400000 * 3.8,
    durationMs: 86400000 * 0.3,
    durationFormatted: '7h 12m',
    lots: 1.00,
    commission: -7.00,
    swap: -0.90,
    grossPnl: -330.00,
    pnl: -337.90,
    pnlPips: -33.0,
    pnlPercent: -0.34,
    rMultiple: -1.00,
    exitReason: 'Stop Loss (SL)',
    strategyName: 'News Volatility Breakout',
    marketRegime: 'High Volatility Spike',
    aiTradeScore: null,
    aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
    aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
    userNotes: 'Rủi ro được kiểm soát trong ngưỡng 0.5% tài khoản.',
    mistakeTags: ['Disciplined Stop', 'Followed Rule'],
  },
  {
    id: 'TRD-894205',
    positionId: 'POS-PAST-05',
    symbol: 'AUDUSD',
    type: 'SELL',
    entryPrice: 0.66200,
    exitPrice: 0.65820,
    stopLoss: 0.66550,
    takeProfit: 0.65600,
    openTime: Date.now() - 86400000 * 5.4,
    closeTime: Date.now() - 86400000 * 4.9,
    durationMs: 86400000 * 0.5,
    durationFormatted: '12h 00m',
    lots: 0.80,
    commission: -5.60,
    swap: -0.80,
    grossPnl: 304.00,
    pnl: 297.60,
    pnlPips: 38.0,
    pnlPercent: 0.30,
    rMultiple: 1.09,
    exitReason: 'Manual Liquidation',
    strategyName: 'Mean Reversion Bollinger',
    marketRegime: 'Range / Consolidation',
    aiTradeScore: null,
    aiReasoning: 'AI_ANALYSIS_UNAVAILABLE',
    aiPostMortem: 'AI_ANALYSIS_UNAVAILABLE',
    userNotes: 'Đóng tay trước cuối tuần.',
    mistakeTags: ['Good Discipline'],
  },
];

const DEFAULT_ACCOUNT: AccountState = {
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
  winRate: 0,
  profitFactor: 0,
  maxDrawdown: 0,
  sharpeRatio: 0,
};

const DEFAULT_RISK_SETTINGS: RiskSettings = {
  maxDailyLossPercent: 3.0,
  maxTotalDrawdownPercent: 8.0,
  maxRiskPerTradePercent: 1.0,
  maxOpenPositions: 10,
  maxLeverage: 100,
  hardStopLossRequired: true,
  blockHighImpactNewsMinutes: 15,
  enforceRiskRewardMinimum: 1.5,
};

const DEFAULT_USERS: UserProfile[] = [
  {
    id: 'USR-DEFAULT-TRADER',
    email: 'trader@forexai.institutional',
    fullName: 'Institutional AI Trader',
    role: 'trader',
    vipTier: 'VIP_TIER_2',
    vipExpiresAt: Date.now() + 86400000 * 365,
    createdAt: Date.now() - 86400000 * 30,
  },
  {
    id: 'USR-ADMIN-CHIEF',
    email: 'admin@forexai.institutional',
    fullName: 'Chief Risk Officer',
    role: 'admin',
    vipTier: 'INSTITUTIONAL',
    vipExpiresAt: Date.now() + 86400000 * 730,
    createdAt: Date.now() - 86400000 * 60,
  },
];

class TradingDatabase {
  private state: TradingDbSchema;
  private isLoaded = false;
  private writeTimer: NodeJS.Timeout | null = null;
  private scopedAccounts = new Map<string, AccountState>();
  private scopedRiskSettings = new Map<string, RiskSettings>();
  private scopedAccountOwners = new Map<string, string>();

  constructor() {
    const isProd = process.env.NODE_ENV === 'production';
    this.state = {
      version: '2.0.0',
      lastUpdated: new Date().toISOString(),
      users: isProd ? [] : [...DEFAULT_USERS],
      account: isProd ? { ...DEFAULT_ACCOUNT, balance: 0, equity: 0, freeMargin: 0, margin: 0 } : { ...DEFAULT_ACCOUNT },
      riskSettings: { ...DEFAULT_RISK_SETTINGS },
      openPositions: [],
      journalLogs: isProd ? [] : [...INITIAL_JOURNAL_SEED],
      deletedJournalBuffer: [],
      auditLogs: [],
      revokedTokens: [],
    };
    this.init();
  }

  private isTestMode(): boolean {
    return process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
  }

  private init() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }

      if (!this.isTestMode() && fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const rawPositions: StoredPosition[] = Array.isArray(parsed.openPositions) ? parsed.openPositions : [];
          // Filter out synthetic/test orders left over from testing
          const cleanPositions = rawPositions.filter(
            p => !p.strategyName?.toLowerCase().includes('test') && !p.id?.includes('POS-0626')
          );

          const acc = parsed.account ? { ...DEFAULT_ACCOUNT, ...parsed.account } : { ...DEFAULT_ACCOUNT };
          if (cleanPositions.length === 0) {
            acc.margin = 0;
            acc.floatingPnl = 0;
            acc.freeMargin = acc.balance;
            acc.equity = acc.balance;
          }

          const isTestJournalRemnant = (j: JournalEntry) =>
            j.id === 'TRD-062668' ||
            j.positionId?.includes('POS-0626') ||
            j.strategyName === 'Closing Test Strategy' ||
            j.exitReason === 'Manual Liquidation Test';

          const rawJournal: JournalEntry[] = Array.isArray(parsed.journalLogs) ? parsed.journalLogs : [];
          const cleanJournal = rawJournal.filter(j => !isTestJournalRemnant(j));
          const rawDeletedBuffer: JournalEntry[] = Array.isArray(parsed.deletedJournalBuffer) ? parsed.deletedJournalBuffer : [];
          const cleanDeletedBuffer = rawDeletedBuffer.filter(j => !isTestJournalRemnant(j));

          this.state = {
            version: parsed.version || '2.0.0',
            lastUpdated: parsed.lastUpdated || new Date().toISOString(),
            users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : [...DEFAULT_USERS],
            account: acc,
            riskSettings: parsed.riskSettings ? { ...DEFAULT_RISK_SETTINGS, ...parsed.riskSettings } : { ...DEFAULT_RISK_SETTINGS },
            openPositions: cleanPositions,
            journalLogs: cleanJournal,
            deletedJournalBuffer: cleanDeletedBuffer,
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          };
          this.isLoaded = true;
          this.persistSync();
          return;
        }
      }

      // First run: save initial schema (only in non-test mode)
      if (!this.isTestMode()) {
        this.persistSync();
      }
      this.isLoaded = true;
    } catch (err) {
      console.error('[TradingDatabase] Init error, fallback to default state:', err);
      this.isLoaded = true;
    }
  }

  public resetToDefaults(): void {
    const isProd = process.env.NODE_ENV === 'production';
    this.scopedAccounts.clear();
    this.scopedRiskSettings.clear();
    this.scopedAccountOwners.clear();
    this.state = {
      version: '2.0.0',
      lastUpdated: new Date().toISOString(),
      users: isProd ? [] : [...DEFAULT_USERS],
      account: isProd ? { ...DEFAULT_ACCOUNT, balance: 0, equity: 0, freeMargin: 0, margin: 0 } : { ...DEFAULT_ACCOUNT },
      riskSettings: { ...DEFAULT_RISK_SETTINGS },
      openPositions: [],
      journalLogs: isProd ? [] : [...INITIAL_JOURNAL_SEED],
      deletedJournalBuffer: [],
      auditLogs: [],
    };
    if (!this.isTestMode()) {
      this.persistSync();
    }
  }

  public persistSync() {
    if (this.isTestMode()) return;
    try {
      this.state.lastUpdated = new Date().toISOString();
      const tmpPath = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmpPath, DB_FILE);
    } catch (err) {
      console.error('[TradingDatabase] Persist error:', err);
    }
  }

  public schedulePersist() {
    if (this.isTestMode()) return;
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      this.persistSync();
    }, 100);
  }

  // ---- Users ----
  public getUsers(): UserProfile[] {
    return this.state.users;
  }

  public getUserById(id: string): UserProfile | undefined {
    return this.state.users.find(u => u.id === id);
  }

  public getUserByEmail(email: string): UserProfile | undefined {
    return this.state.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  public updateUserVipTier(userId: string, tier: UserProfile['vipTier'], durationDays = 30): boolean {
    const user = this.getUserById(userId);
    if (!user) return false;
    user.vipTier = tier;
    user.vipExpiresAt = Date.now() + 86400000 * durationDays;
    this.persistSync();
    return true;
  }

  private getScopeKey(userId?: string, accountId?: string): string | null {
    const u = userId?.trim();
    const a = accountId?.trim();
    if (!u && !a) return null;
    return `${u || ''}::${a || ''}`;
  }

  public registerScopedAccountOwner(accountId: string, userId: string): void {
    if (accountId && userId) {
      this.scopedAccountOwners.set(accountId, userId);
    }
  }

  public getScopedAccountOwner(accountId: string): string | undefined {
    return this.scopedAccountOwners.get(accountId);
  }

  // ---- Risk Settings ----
  public getRiskSettings(userId?: string, accountId?: string): RiskSettings {
    const key = this.getScopeKey(userId, accountId);
    if (key && this.scopedRiskSettings.has(key)) {
      return this.scopedRiskSettings.get(key)!;
    }
    if (userId && this.scopedRiskSettings.has(`${userId}::`)) {
      return this.scopedRiskSettings.get(`${userId}::`)!;
    }
    return this.state.riskSettings;
  }

  public updateRiskSettings(partial: Partial<RiskSettings>, userId?: string, accountId?: string): RiskSettings {
    const key = this.getScopeKey(userId, accountId);
    if (key) {
      const current = this.getRiskSettings(userId, accountId);
      const updated = { ...current, ...partial };
      this.scopedRiskSettings.set(key, updated);
      return updated;
    }
    this.state.riskSettings = { ...this.state.riskSettings, ...partial };
    this.persistSync();
    return this.state.riskSettings;
  }

  private isLegacyTestRemnant(j: JournalEntry): boolean {
    return (
      j.id === 'TRD-062668' ||
      j.id?.includes('TRD-0626') ||
      j.positionId?.includes('POS-0626') ||
      j.strategyName === 'Closing Test Strategy' ||
      j.exitReason === 'Manual Liquidation Test'
    );
  }

  // ---- Journal Log Operations ----
  public getJournalLogs(): JournalEntry[] {
    if (!this.isTestMode()) {
      const cleaned = this.state.journalLogs.filter(j => !this.isLegacyTestRemnant(j));
      if (cleaned.length !== this.state.journalLogs.length) {
        this.state.journalLogs = cleaned;
        this.schedulePersist();
      }
    }
    return this.state.journalLogs;
  }

  public addJournalEntry(entry: JournalEntry): void {
    this.state.journalLogs.unshift(entry);
    this.persistSync();
  }

  public deleteJournalLogs(options: {
    mode: 'all' | 'selected' | 'filter';
    tradeIds?: string[];
    filterType?: string;
    filterParam?: any;
    resetBalance?: boolean;
    userId?: string;
    isAdmin?: boolean;
  }): {
    success: boolean;
    deletedCount: number;
    deletedItems: JournalEntry[];
    remainingCount: number;
    journalLogs: JournalEntry[];
    newBalance: number;
  } {
    let deletedItems: JournalEntry[] = [];
    const userId = options.userId;
    const isAdmin = options.isAdmin || false;

    const belongsToUser = (t: JournalEntry) => {
      if (isAdmin || !userId) return true;
      if (this.isLegacyTestRemnant(t)) return true;
      if (!t.userId || t.userId === 'USR-DEFAULT-TRADER' || t.userId === 'default_user') return true;
      return t.userId === userId;
    };

    if (options.mode === 'all') {
      deletedItems = this.state.journalLogs.filter(belongsToUser);
      this.state.journalLogs = this.state.journalLogs.filter(t => !belongsToUser(t));
    } else if (options.mode === 'selected' && Array.isArray(options.tradeIds) && options.tradeIds.length > 0) {
      const normalizeId = (id: string) => String(id).trim().replace(/^#/, '');
      const idSet = new Set(options.tradeIds.map(normalizeId));
      deletedItems = this.state.journalLogs.filter(t => idSet.has(normalizeId(t.id)) && belongsToUser(t));
      this.state.journalLogs = this.state.journalLogs.filter(t => !(idSet.has(normalizeId(t.id)) && belongsToUser(t)));
    } else if (options.mode === 'filter' && options.filterType) {
      const now = Date.now();
      const shouldDelete = (t: JournalEntry) => {
        if (!belongsToUser(t)) return false;
        switch (options.filterType) {
          case 'losses':
            return (t.pnl || 0) < 0;
          case 'wins':
            return (t.pnl || 0) > 0;
          case 'olderThan': {
            const days = Number(options.filterParam?.days) || 7;
            return (t.closeTime || 0) < now - days * 86400000;
          }
          case 'symbol':
            return options.filterParam?.symbol ? t.symbol === options.filterParam.symbol : false;
          case 'manualExits':
            return t.exitReason?.toLowerCase().includes('manual');
          case 'tpExits':
            return t.exitReason?.toLowerCase().includes('take profit') || t.exitReason?.includes('TP');
          case 'slExits':
            return t.exitReason?.toLowerCase().includes('stop loss') || t.exitReason?.includes('SL');
          case 'largeLosses': {
            const thresh = Number(options.filterParam?.thresholdLoss) || 50;
            return (t.pnl || 0) <= -thresh;
          }
          default:
            return false;
        }
      };

      deletedItems = this.state.journalLogs.filter(shouldDelete);
      this.state.journalLogs = this.state.journalLogs.filter(t => !shouldDelete(t));
    }

    if (deletedItems.length > 0) {
      this.state.deletedJournalBuffer = [...deletedItems];
    }

    if (options.resetBalance) {
      this.state.account.balance = 100000.0;
      this.state.account.dailyPnl = 0.0;
      this.state.account.equity = parseFloat((this.state.account.balance + this.state.account.floatingPnl).toFixed(2));
      this.state.account.freeMargin = parseFloat((this.state.account.equity - this.state.account.margin).toFixed(2));
    }

    // Explicit and immediate synchronous atomic persistence to disk
    this.persistSync();

    return {
      success: true,
      deletedCount: deletedItems.length,
      deletedItems,
      remainingCount: this.state.journalLogs.length,
      journalLogs: this.state.journalLogs,
      newBalance: this.state.account.balance,
    };
  }

  public restoreJournalLogs(tradesToRestore?: JournalEntry[], userId?: string, isAdmin: boolean = false): {
    success: boolean;
    restoredCount: number;
    totalCount: number;
    journalLogs: JournalEntry[];
  } {
    let list = Array.isArray(tradesToRestore) && tradesToRestore.length > 0
      ? tradesToRestore
      : this.state.deletedJournalBuffer;

    if (userId && !isAdmin) {
      list = list.filter(t => t.userId === userId || (!t.userId && process.env.NODE_ENV !== 'production'));
    }

    if (list.length > 0) {
      const existingIds = new Set(this.state.journalLogs.map(t => t.id));
      const nonDuplicate = list.filter(t => !existingIds.has(t.id));
      this.state.journalLogs = [...nonDuplicate, ...this.state.journalLogs];
      this.state.deletedJournalBuffer = this.state.deletedJournalBuffer.filter(t => !nonDuplicate.some(nd => nd.id === t.id));
      this.persistSync();
    }

    return {
      success: true,
      restoredCount: list.length,
      totalCount: this.state.journalLogs.length,
      journalLogs: this.state.journalLogs,
    };
  }

  // ---- Open Positions ----
  public getOpenPositions(userId?: string, accountId?: string): StoredPosition[] {
    if (!userId && !accountId) {
      return this.state.openPositions;
    }
    return this.state.openPositions.filter(p => {
      if (accountId && p.accountId) {
        return p.accountId === accountId;
      }
      if (userId && p.userId) {
        return p.userId === userId;
      }
      return !p.userId && !p.accountId;
    });
  }

  public addPosition(pos: StoredPosition): void {
    const existingIdx = this.state.openPositions.findIndex(p => p.id === pos.id);
    if (existingIdx >= 0) {
      this.state.openPositions[existingIdx] = pos;
    } else {
      this.state.openPositions.unshift(pos);
    }
    this.schedulePersist();
  }

  public setOpenPositions(positions: StoredPosition[]): void {
    this.state.openPositions = positions;
    this.schedulePersist();
  }

  public clearAllOpenPositions(): void {
    this.state.openPositions = [];
    this.state.account.margin = 0;
    this.state.account.floatingPnl = 0;
    this.state.account.freeMargin = this.state.account.balance;
    this.state.account.equity = this.state.account.balance;
    this.schedulePersist();
  }

  // ---- Account State ----
  public getAccount(userId?: string, accountId?: string): AccountState {
    const key = this.getScopeKey(userId, accountId);
    if (key && this.scopedAccounts.has(key)) {
      return this.scopedAccounts.get(key)!;
    }
    if (userId && this.scopedAccounts.has(`${userId}::`)) {
      return this.scopedAccounts.get(`${userId}::`)!;
    }
    const logs = this.state.journalLogs || [];
    if (logs.length > 0) {
      const wins = logs.filter(t => (t.pnl || 0) > 0);
      const losses = logs.filter(t => (t.pnl || 0) < 0);
      const grossWin = wins.reduce((s, t) => s + (t.pnl || 0), 0);
      const grossLoss = Math.abs(losses.reduce((s, t) => s + (t.pnl || 0), 0));
      const winRate = parseFloat(((wins.length / logs.length) * 100).toFixed(1));
      const profitFactor = grossLoss > 0 ? parseFloat((grossWin / grossLoss).toFixed(2)) : (grossWin > 0 ? 99.9 : 0);

      const ordered = [...logs].sort((a, b) => (a.closeTime || 0) - (b.closeTime || 0));
      const initialEq = Math.max(1000, this.state.account.balance - ordered.reduce((s, t) => s + (t.pnl || 0), 0));
      let running = initialEq;
      let peak = initialEq;
      let maxDD = 0;
      const rets: number[] = [];
      for (const tr of ordered) {
        rets.push((tr.pnl || 0) / initialEq);
        running += tr.pnl || 0;
        if (running > peak) peak = running;
        const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
        if (dd > maxDD) maxDD = dd;
      }
      let sharpe = 0;
      if (rets.length >= 2) {
        const avg = rets.reduce((a, b) => a + b, 0) / rets.length;
        const sd = Math.sqrt(rets.reduce((acc, r) => acc + Math.pow(r - avg, 2), 0) / rets.length);
        sharpe = sd > 0 ? parseFloat(((avg / sd) * Math.sqrt(252)).toFixed(2)) : 0;
      }
      this.state.account.winRate = winRate;
      this.state.account.profitFactor = profitFactor;
      this.state.account.maxDrawdown = parseFloat(maxDD.toFixed(2));
      this.state.account.sharpeRatio = sharpe;
    } else {
      this.state.account.winRate = 0;
      this.state.account.profitFactor = 0;
      this.state.account.maxDrawdown = 0;
      this.state.account.sharpeRatio = 0;
    }
    return this.state.account;
  }

  public updateAccount(partial: Partial<AccountState>, userId?: string, accountId?: string): void {
    const key = this.getScopeKey(userId, accountId);
    if (key) {
      if (accountId && userId) {
        this.scopedAccountOwners.set(accountId, userId);
      }
      const existing = this.scopedAccounts.get(key) || { ...DEFAULT_ACCOUNT };
      this.scopedAccounts.set(key, { ...existing, ...partial });
      return;
    }
    this.state.account = { ...this.state.account, ...partial };
    this.schedulePersist();
  }

  // ---- Audit Logs ----
  public addAuditLog(message: string, type: string = 'info'): void {
    if (!this.state.auditLogs) this.state.auditLogs = [];
    this.state.auditLogs.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString(),
      message,
      type,
    });
    if (this.state.auditLogs.length > 100) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 100);
    }
    this.schedulePersist();
  }

  // ---- Token Revocation Management (Persistent Blacklist) ----
  public addRevokedToken(jti: string, userId?: string, expiresAt?: number, reason?: string): void {
    if (!jti) return;
    if (!this.state.revokedTokens) this.state.revokedTokens = [];
    
    // Filter existing duplicate
    this.state.revokedTokens = this.state.revokedTokens.filter(t => t.jti !== jti);
    
    const now = Date.now();
    const exp = expiresAt || now + 86400000 * 7;
    
    this.state.revokedTokens.push({
      jti,
      userId,
      revokedAt: now,
      expiresAt: exp,
      reason: reason || 'Token revoked',
    });

    // Cleanup expired tokens
    this.cleanupRevokedTokens();
    this.schedulePersist();
  }

  public isTokenRevoked(jti?: string): boolean {
    if (!jti || !this.state.revokedTokens) return false;
    const now = Date.now();
    return this.state.revokedTokens.some(t => t.jti === jti && t.expiresAt > now);
  }

  public cleanupRevokedTokens(): void {
    if (!this.state.revokedTokens) return;
    const now = Date.now();
    this.state.revokedTokens = this.state.revokedTokens.filter(t => t.expiresAt > now);
  }
}

export const tradingDb = new TradingDatabase();
