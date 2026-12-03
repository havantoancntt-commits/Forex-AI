import fs from 'fs';
import path from 'path';
import {
  MasterTraderRecord,
  CopierSubscription,
  LiveCopiedPosition,
  SignalExecutionAudit,
} from './types';
import { PAIR_CONFIGS } from '../domain/market/marketDataProvider';
import { currencyConversionService } from '../domain/market/currencyConversionService';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'copytrading_db.json');

interface CopyTradingDatabaseSchema {
  version: string;
  lastUpdated: string;
  masters: Record<string, MasterTraderRecord>;
  subscriptions: Record<string, CopierSubscription>;
  copiedPositions: Record<string, LiveCopiedPosition>;
  closedPositionsHistory: LiveCopiedPosition[];
  signalAudits: SignalExecutionAudit[];
}

const SEED_MASTERS: MasterTraderRecord[] = [
  {
    id: 'master_smc_alpha',
    name: 'SMC Liquidity Algo Engine v4.2',
    handle: '@smc_algo_v4',
    strategyCode: 'SMC-ALGO-V4',
    algoIcon: 'Zap',
    avatar: '',
    country: 'United Kingdom',
    countryCode: 'GB',
    flag: '🇬🇧',
    verifiedBadge: true,
    tier: 'TITANIUM',
    broker: 'IC Markets (Raw Spread)',
    accountNumberMasked: 'ICM-****8921',
    tradingStyle: 'SMC Liquidity Scalper',
    bio: 'Thuật toán EA định lượng chuyên sâu SMC Killzones (London & NY). Tự động quét Fair Value Gap, Liquidity Pools & Sweeps. Khớp lệnh trực tiếp qua ECN Bridge với độ trễ < 15ms.',
    establishedDays: 680,
    roiMonth: 28.4,
    roi3Months: 84.6,
    roiAllTime: 412.8,
    winRate: 76.8,
    profitFactor: 2.85,
    sharpeRatio: 2.94,
    sortinoRatio: 4.12,
    maxDrawdown: 4.15,
    avgTradeDuration: '1h 45m',
    totalTrades: 1240,
    aumUSD: 2150000,
    copiersCount: 4280,
    performanceFeePercent: 18,
    minCapitalUSD: 200,
    riskScore: 3,
    recommendedCapital: 1000,
    webhookSecret: 'sec_smc_alpha_bridge_live_8921',
    apiBridgeStatus: 'STREAMING',
    lastPingAt: new Date().toISOString(),
    equityCurve90d: [
      { day: 'Day 1', balancePercent: 0, ddPercent: 0 },
      { day: 'Day 15', balancePercent: 6.2, ddPercent: 1.1 },
      { day: 'Day 30', balancePercent: 14.8, ddPercent: 0.8 },
      { day: 'Day 45', balancePercent: 21.4, ddPercent: 2.3 },
      { day: 'Day 60', balancePercent: 32.5, ddPercent: 1.5 },
      { day: 'Day 75', balancePercent: 48.0, ddPercent: 3.2 },
      { day: 'Day 90', balancePercent: 62.4, ddPercent: 2.1 },
    ],
    monthlyReturns: [
      { month: 'T1', returnPercent: 18.2 },
      { month: 'T2', returnPercent: 22.4 },
      { month: 'T3', returnPercent: 19.8 },
      { month: 'T4', returnPercent: 24.1 },
      { month: 'T5', returnPercent: 28.4 },
    ],
    tradedPairsDistribution: [
      { symbol: 'XAUUSD', percent: 45 },
      { symbol: 'EURUSD', percent: 30 },
      { symbol: 'GBPUSD', percent: 25 },
    ],
    recentTrades: [
      {
        id: 'tr_01',
        masterId: 'master_smc_alpha',
        symbol: 'XAUUSD',
        type: 'BUY',
        lots: 2.50,
        openPrice: 2638.50,
        closePrice: 2652.80,
        pnlUSD: 3575.00,
        pips: 143.0,
        openTime: '2026-08-25T13:20:00Z',
        closeTime: '2026-08-25T15:20:00Z',
        status: 'CLOSED',
        rMultiple: 3.4,
      },
      {
        id: 'tr_02',
        masterId: 'master_smc_alpha',
        symbol: 'EURUSD',
        type: 'BUY',
        lots: 4.00,
        openPrice: 1.08550,
        closePrice: 1.08980,
        pnlUSD: 1720.00,
        pips: 43.0,
        openTime: '2026-08-24T18:10:00Z',
        closeTime: '2026-08-24T21:10:00Z',
        status: 'CLOSED',
        rMultiple: 2.8,
      },
      {
        id: 'tr_03',
        masterId: 'master_smc_alpha',
        symbol: 'GBPUSD',
        type: 'SELL',
        lots: 3.00,
        openPrice: 1.29680,
        closePrice: 1.29150,
        pnlUSD: 1590.00,
        pips: 53.0,
        openTime: '2026-08-24T14:30:00Z',
        closeTime: '2026-08-24T17:45:00Z',
        status: 'CLOSED',
        rMultiple: 3.1,
      },
    ],
  },
  {
    id: 'master_gold_institue',
    name: 'Aureus Gold Institutional ECN',
    handle: '@aureus_gold_ecn',
    strategyCode: 'XAU-QUANT-ECN',
    algoIcon: 'Flame',
    avatar: '',
    country: 'Switzerland',
    countryCode: 'CH',
    flag: '🇨🇭',
    verifiedBadge: true,
    tier: 'ELITE',
    broker: 'Pepperstone Pro ECN',
    accountNumberMasked: 'PEP-****4102',
    tradingStyle: 'Gold & Silver Volatility Master',
    bio: 'Hệ thống định lượng kim loại quý Zurich. Tự động giao dịch biến động New York Session và tin tức vĩ mô Non-Farm/CPI. Bảo vệ trượt giá tối đa 0.2 pip qua ECN Raw Zero Spread.',
    establishedDays: 520,
    roiMonth: 34.2,
    roi3Months: 108.5,
    roiAllTime: 520.4,
    winRate: 74.2,
    profitFactor: 3.12,
    sharpeRatio: 3.25,
    sortinoRatio: 4.80,
    maxDrawdown: 5.20,
    avgTradeDuration: '45m',
    totalTrades: 940,
    aumUSD: 1480000,
    copiersCount: 3150,
    performanceFeePercent: 20,
    minCapitalUSD: 300,
    riskScore: 4,
    recommendedCapital: 1500,
    webhookSecret: 'sec_aureus_gold_bridge_live_4102',
    apiBridgeStatus: 'STREAMING',
    lastPingAt: new Date().toISOString(),
    equityCurve90d: [
      { day: 'Day 1', balancePercent: 0, ddPercent: 0 },
      { day: 'Day 15', balancePercent: 9.4, ddPercent: 2.2 },
      { day: 'Day 30', balancePercent: 22.1, ddPercent: 1.5 },
      { day: 'Day 45', balancePercent: 38.6, ddPercent: 3.8 },
      { day: 'Day 60', balancePercent: 54.2, ddPercent: 2.9 },
      { day: 'Day 75', balancePercent: 71.0, ddPercent: 4.5 },
      { day: 'Day 90', balancePercent: 88.5, ddPercent: 3.1 },
    ],
    monthlyReturns: [
      { month: 'T1', returnPercent: 26.5 },
      { month: 'T2', returnPercent: 31.0 },
      { month: 'T3', returnPercent: 24.8 },
      { month: 'T4', returnPercent: 29.5 },
      { month: 'T5', returnPercent: 34.2 },
    ],
    tradedPairsDistribution: [
      { symbol: 'XAUUSD', percent: 85 },
      { symbol: 'XAGUSD', percent: 15 },
    ],
    recentTrades: [
      {
        id: 'tr_g01',
        masterId: 'master_gold_institue',
        symbol: 'XAUUSD',
        type: 'BUY',
        lots: 3.00,
        openPrice: 2642.00,
        closePrice: 2658.50,
        pnlUSD: 4950.00,
        pips: 165.0,
        openTime: '2026-08-25T14:15:00Z',
        closeTime: '2026-08-25T16:05:00Z',
        status: 'CLOSED',
        rMultiple: 4.2,
      },
    ],
  },
  {
    id: 'master_prop_king',
    name: 'Prop Capital Guardian EA',
    handle: '@prop_guardian_ea',
    strategyCode: 'PROP-PASS-EA',
    algoIcon: 'ShieldCheck',
    avatar: '',
    country: 'Singapore',
    countryCode: 'SG',
    flag: '🇸🇬',
    verifiedBadge: true,
    tier: 'TITANIUM',
    broker: 'cTrader ECN Zero',
    accountNumberMasked: 'CT-****7723',
    tradingStyle: 'Prop Firm FTMO Pass Specialist',
    bio: 'Chiến lược quản trị rủi ro cấp quỹ nghiêm ngặt. Thuật toán khống chế Max Daily DD < 1.8% và Max Total DD < 2.8%. Tối ưu an toàn cho tài khoản Quỹ $100K - $400K.',
    establishedDays: 840,
    roiMonth: 16.5,
    roi3Months: 46.2,
    roiAllTime: 248.0,
    winRate: 82.4,
    profitFactor: 3.65,
    sharpeRatio: 3.88,
    sortinoRatio: 5.40,
    maxDrawdown: 2.15,
    avgTradeDuration: '2h 15m',
    totalTrades: 1680,
    aumUSD: 3400000,
    copiersCount: 5820,
    performanceFeePercent: 15,
    minCapitalUSD: 500,
    riskScore: 2,
    recommendedCapital: 2000,
    webhookSecret: 'sec_propguard_bridge_live_7723',
    apiBridgeStatus: 'STREAMING',
    lastPingAt: new Date().toISOString(),
    equityCurve90d: [
      { day: 'Day 1', balancePercent: 0, ddPercent: 0 },
      { day: 'Day 15', balancePercent: 4.5, ddPercent: 0.5 },
      { day: 'Day 30', balancePercent: 9.8, ddPercent: 0.8 },
      { day: 'Day 45', balancePercent: 15.2, ddPercent: 1.2 },
      { day: 'Day 60', balancePercent: 21.0, ddPercent: 0.9 },
      { day: 'Day 75', balancePercent: 28.5, ddPercent: 1.4 },
      { day: 'Day 90', balancePercent: 35.8, ddPercent: 1.1 },
    ],
    monthlyReturns: [
      { month: 'T1', returnPercent: 12.4 },
      { month: 'T2', returnPercent: 14.8 },
      { month: 'T3', returnPercent: 15.2 },
      { month: 'T4', returnPercent: 16.0 },
      { month: 'T5', returnPercent: 16.5 },
    ],
    tradedPairsDistribution: [
      { symbol: 'EURUSD', percent: 40 },
      { symbol: 'USDJPY', percent: 35 },
      { symbol: 'USDCAD', percent: 25 },
    ],
    recentTrades: [
      {
        id: 'tr_p01',
        masterId: 'master_prop_king',
        symbol: 'USDJPY',
        type: 'BUY',
        lots: 2.00,
        openPrice: 153.800,
        closePrice: 154.650,
        pnlUSD: 1102.00,
        pips: 85.0,
        openTime: '2026-08-25T09:10:00Z',
        closeTime: '2026-08-25T11:30:00Z',
        status: 'CLOSED',
        rMultiple: 3.1,
      },
    ],
  },
  {
    id: 'master_quant_ai',
    name: 'Macro Quant Neural Multi-Asset',
    handle: '@quant_neural_v5',
    strategyCode: 'QUANT-NEURAL',
    algoIcon: 'Activity',
    avatar: '',
    country: 'United States',
    countryCode: 'US',
    flag: '🇺🇸',
    verifiedBadge: true,
    tier: 'MASTER',
    broker: 'Exness Pro Raw',
    accountNumberMasked: 'EXN-****6041',
    tradingStyle: 'Macro Quant AI Multi-Pair',
    bio: 'Thuật toán định lượng Neural Deep Learning. Phân bổ danh mục 4 cặp tiền tệ tương quan nghịch để phòng hộ rủi ro vĩ mô và cân bằng dòng tiền.',
    establishedDays: 410,
    roiMonth: 21.8,
    roi3Months: 64.2,
    roiAllTime: 310.5,
    winRate: 78.0,
    profitFactor: 2.92,
    sharpeRatio: 3.10,
    sortinoRatio: 4.45,
    maxDrawdown: 3.60,
    avgTradeDuration: '4h 30m',
    totalTrades: 820,
    aumUSD: 1120000,
    copiersCount: 2240,
    performanceFeePercent: 16,
    minCapitalUSD: 250,
    riskScore: 3,
    recommendedCapital: 1000,
    webhookSecret: 'sec_quantum_hedge_bridge_live_6041',
    apiBridgeStatus: 'STREAMING',
    lastPingAt: new Date().toISOString(),
    equityCurve90d: [
      { day: 'Day 1', balancePercent: 0, ddPercent: 0 },
      { day: 'Day 15', balancePercent: 5.5, ddPercent: 1.0 },
      { day: 'Day 30', balancePercent: 12.4, ddPercent: 1.8 },
      { day: 'Day 45', balancePercent: 19.8, ddPercent: 2.1 },
      { day: 'Day 60', balancePercent: 29.0, ddPercent: 1.6 },
      { day: 'Day 75', balancePercent: 39.5, ddPercent: 2.8 },
      { day: 'Day 90', balancePercent: 51.2, ddPercent: 2.2 },
    ],
    monthlyReturns: [
      { month: 'T1', returnPercent: 16.8 },
      { month: 'T2', returnPercent: 18.5 },
      { month: 'T3', returnPercent: 20.1 },
      { month: 'T4', returnPercent: 21.0 },
      { month: 'T5', returnPercent: 21.8 },
    ],
    tradedPairsDistribution: [
      { symbol: 'EURUSD', percent: 25 },
      { symbol: 'AUDUSD', percent: 25 },
      { symbol: 'NZDUSD', percent: 25 },
      { symbol: 'USDCAD', percent: 25 },
    ],
    recentTrades: [
      {
        id: 'tr_q01',
        masterId: 'master_quant_ai',
        symbol: 'AUDUSD',
        type: 'BUY',
        lots: 1.50,
        openPrice: 0.65500,
        closePrice: 0.65880,
        pnlUSD: 570.00,
        pips: 38.0,
        openTime: '2026-08-25T11:45:00Z',
        closeTime: '2026-08-25T14:15:00Z',
        status: 'CLOSED',
        rMultiple: 2.5,
      },
    ],
  },
];

class CopyTradingDatabase {
  private data: CopyTradingDatabaseSchema = {
    version: '4.0-ALGO-QUANT-VAULT',
    lastUpdated: new Date().toISOString(),
    masters: {},
    subscriptions: {},
    copiedPositions: {},
    closedPositionsHistory: [],
    signalAudits: [],
  };

  private isInitialized = false;

  constructor() {
    this.init();
  }

  private init() {
    if (this.isInitialized) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        this.data = {
          version: '4.0-ALGO-QUANT-VAULT',
          lastUpdated: parsed.lastUpdated || new Date().toISOString(),
          masters: {},
          subscriptions: parsed.subscriptions || {},
          copiedPositions: parsed.copiedPositions || {},
          closedPositionsHistory: parsed.closedPositionsHistory || [],
          signalAudits: parsed.signalAudits || [],
        };
        // Seed clean algorithmic strategy masters
        for (const m of SEED_MASTERS) {
          this.data.masters[m.id] = m;
        }
        // Retain custom registered masters if any
        if (parsed.masters) {
          for (const key of Object.keys(parsed.masters)) {
            if (!this.data.masters[key]) {
              const customM = parsed.masters[key];
              customM.avatar = '';
              this.data.masters[key] = customM;
            }
          }
        }
        this.save();
      } else {
        // Seed initial masters
        for (const m of SEED_MASTERS) {
          this.data.masters[m.id] = m;
        }
        this.save();
      }
      this.isInitialized = true;
    } catch (e) {
      console.error('[CopyTrading DB] Error initializing database:', e);
      for (const m of SEED_MASTERS) {
        this.data.masters[m.id] = m;
      }
    }
  }

  public save(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      this.data.lastUpdated = new Date().toISOString();
      const tmpPath = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, DB_FILE);
    } catch (e) {
      console.error('[CopyTrading DB] Failed to save database to disk:', e);
    }
  }

  // MASTERS CRUD
  public getAllMasters(): MasterTraderRecord[] {
    return Object.values(this.data.masters);
  }

  public getMasterById(id: string): MasterTraderRecord | undefined {
    return this.data.masters[id];
  }

  public getMasterBySecret(secret: string): MasterTraderRecord | undefined {
    return Object.values(this.data.masters).find(m => m.webhookSecret === secret);
  }

  public upsertMaster(master: MasterTraderRecord): void {
    this.data.masters[master.id] = master;
    this.save();
  }

  public deleteMaster(id: string): boolean {
    if (this.data.masters[id]) {
      delete this.data.masters[id];
      this.save();
      return true;
    }
    return false;
  }

  // SUBSCRIPTIONS
  public getAllSubscriptions(): CopierSubscription[] {
    return Object.values(this.data.subscriptions);
  }

  public getUserSubscriptions(userId: string): CopierSubscription[] {
    return Object.values(this.data.subscriptions).filter(s => s.userId === userId);
  }

  public getMasterSubscriptions(masterId: string): CopierSubscription[] {
    return Object.values(this.data.subscriptions).filter(s => s.masterId === masterId && s.status === 'ACTIVE');
  }

  public getSubscription(userId: string, masterId: string): CopierSubscription | undefined {
    const key = `${userId}_${masterId}`;
    return this.data.subscriptions[key];
  }

  public upsertSubscription(sub: CopierSubscription): void {
    this.data.subscriptions[sub.id] = sub;
    this.save();
  }

  public removeSubscription(id: string): boolean {
    if (this.data.subscriptions[id]) {
      delete this.data.subscriptions[id];
      this.save();
      return true;
    }
    return false;
  }

  // COPIED POSITIONS
  public getAllActiveCopiedPositions(): LiveCopiedPosition[] {
    return Object.values(this.data.copiedPositions).filter(p => p.status === 'ACTIVE');
  }

  public getUserCopiedPositions(userId: string): LiveCopiedPosition[] {
    return Object.values(this.data.copiedPositions).filter(p => p.userId === userId && p.status === 'ACTIVE');
  }

  public getCopiedPosition(id: string): LiveCopiedPosition | undefined {
    return this.data.copiedPositions[id];
  }

  public upsertCopiedPosition(pos: LiveCopiedPosition): void {
    this.data.copiedPositions[pos.id] = pos;
    this.save();
  }

  public closeCopiedPosition(id: string, closePrice: number, exitReason = 'MANUAL_CLOSE'): LiveCopiedPosition | null {
    const pos = this.data.copiedPositions[id];
    if (!pos) return null;

    pos.status = 'CLOSED';
    pos.closePrice = closePrice;
    pos.closeTime = Date.now();
    pos.exitReason = exitReason;

    // Calculate final realized PnL accurately across Majors, JPY, Gold, Crypto & Cross pairs
    const isBuy = pos.type === 'BUY';
    const priceDiff = isBuy ? closePrice - pos.userEntryPrice : pos.userEntryPrice - closePrice;
    const cfg = PAIR_CONFIGS[pos.symbol.toUpperCase()];
    const pipMult = cfg?.pipMultiplier ?? (pos.symbol.includes('JPY') ? 100 : pos.symbol.includes('XAU') ? 10 : 10000);
    const pipDelta = priceDiff * pipMult;
    pos.pnlPips = Number(pipDelta.toFixed(1));

    const conv = currencyConversionService.getPipValue(pos.symbol, pos.userLots, 'USD', 'LIVE');
    if (conv.status === 'AVAILABLE' && conv.pipValue > 0) {
      pos.pnlUSD = Number((pipDelta * conv.pipValue).toFixed(2));
    } else if (cfg && cfg.baseAsset === 'USD' && closePrice > 0) {
      pos.pnlUSD = Number(((priceDiff * pos.userLots * cfg.contractSize) / closePrice).toFixed(2));
    } else if (cfg && cfg.quoteAsset === 'USD') {
      pos.pnlUSD = Number((priceDiff * pos.userLots * cfg.contractSize).toFixed(2));
    } else {
      const lotContractSize = cfg?.contractSize ?? (pos.symbol.includes('XAU') ? 100 : 100000);
      pos.pnlUSD = Number((priceDiff * pos.userLots * lotContractSize).toFixed(2));
    }

    // Move to history
    this.data.closedPositionsHistory.unshift({ ...pos });
    delete this.data.copiedPositions[id];

    // Update subscription realized stats
    const sub = this.data.subscriptions[pos.subscriptionId];
    if (sub) {
      sub.realizedProfitUSD += pos.pnlUSD;
      sub.totalCopiedTrades += 1;
      if (pos.pnlUSD > 0) sub.winningTrades += 1;
      this.upsertSubscription(sub);
    }

    this.save();
    return pos;
  }

  public getClosedHistory(userId: string, limit = 50): LiveCopiedPosition[] {
    return this.data.closedPositionsHistory
      .filter(p => p.userId === userId)
      .slice(0, limit);
  }

  // SIGNAL AUDIT LOGS
  public addSignalAudit(audit: SignalExecutionAudit): void {
    this.data.signalAudits.unshift(audit);
    if (this.data.signalAudits.length > 200) {
      this.data.signalAudits = this.data.signalAudits.slice(0, 200);
    }
    this.save();
  }

  public getSignalAudits(limit = 50): SignalExecutionAudit[] {
    return this.data.signalAudits.slice(0, limit);
  }
}

export const copyTradingDb = new CopyTradingDatabase();
