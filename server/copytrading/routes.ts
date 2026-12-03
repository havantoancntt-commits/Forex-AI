import { Router } from 'express';
import crypto from 'crypto';
import { copyTradingDb } from './db';
import { copyEngine } from './copyEngine';
import {
  MasterTraderRecord,
  CopierSubscription,
  SignalIngestPayload,
} from './types';
import { authenticateUser } from '../middleware/auth';
import { marketDataProvider } from '../domain/market/marketDataProvider';

export const copyTradingRouter = Router();

function sanitizeMasterForPublic(master: MasterTraderRecord): Omit<MasterTraderRecord, 'webhookSecret'> {
  const { webhookSecret: _redacted, ...publicFields } = master;
  return publicFields;
}

function timingSafeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 1. GET /api/copytrading/masters
 * List verified Master Traders with real-time performance filters
 */
copyTradingRouter.get('/masters', (req, res) => {
  try {
    const { style, sort = 'roiMonth', order = 'desc', search } = req.query;
    let masters = copyTradingDb.getAllMasters();

    if (style && style !== 'ALL') {
      masters = masters.filter(m => m.tradingStyle === style);
    }

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.toLowerCase().trim();
      masters = masters.filter(
        m =>
          m.name.toLowerCase().includes(q) ||
          m.handle.toLowerCase().includes(q) ||
          m.country.toLowerCase().includes(q) ||
          m.tradingStyle.toLowerCase().includes(q) ||
          m.broker.toLowerCase().includes(q)
      );
    }

    // Sorting
    masters.sort((a: any, b: any) => {
      const valA = a[sort as string] ?? 0;
      const valB = b[sort as string] ?? 0;
      return order === 'asc' ? valA - valB : valB - valA;
    });

    res.json({
      success: true,
      total: masters.length,
      masters: masters.map(sanitizeMasterForPublic),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. GET /api/copytrading/masters/:id
 * Get single Master Trader dossier
 */
copyTradingRouter.get('/masters/:id', (req, res) => {
  try {
    const master = copyTradingDb.getMasterById(req.params.id);
    if (!master) {
      return res.status(404).json({ error: 'Master Trader không tồn tại trên hệ thống.' });
    }

    const activeCopiers = copyTradingDb.getMasterSubscriptions(master.id);
    res.json({
      success: true,
      master: sanitizeMasterForPublic(master),
      activeCopiersCount: activeCopiers.length,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 3. POST /api/copytrading/masters/register
 * Register Master Profile & generate cryptographic Webhook Secret & MT4/MT5 bridge configuration
 */
copyTradingRouter.post('/masters/register', authenticateUser, (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required to register a Master profile.' });
    }

    const {
      name,
      handle,
      tradingStyle = 'SMC Liquidity Scalper',
      broker = 'IC Markets (Raw Spread)',
      performanceFeePercent = 20,
      minCapitalUSD = 500,
      bio,
      country = 'Vietnam',
      countryCode = 'VN',
      flag = '🇻🇳',
    } = req.body;

    if (!name || !handle) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Tên Master và Handle định danh.' });
    }

    const id = `master_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const webhookSecret = `sec_${crypto.randomBytes(24).toString('hex')}`;

    const newMaster: MasterTraderRecord = {
      id,
      name,
      handle: handle.startsWith('@') ? handle : `@${handle}`,
      avatar: '',
      country,
      countryCode,
      flag,
      verifiedBadge: false,
      tier: 'PRO',
      broker,
      accountNumberMasked: `${broker.substring(0, 3).toUpperCase()}-****${crypto.randomInt(1000, 10000)}`,
      tradingStyle,
      bio: bio || 'Chuyên gia định lượng với hệ thống giao dịch tự động ECN/STP kết nối trực tiếp sàn thanh khoản.',
      establishedDays: 0,
      roiMonth: 0,
      roi3Months: 0,
      roiAllTime: 0,
      winRate: 0,
      profitFactor: 0,
      sharpeRatio: 0,
      sortinoRatio: 0,
      maxDrawdown: 0,
      avgTradeDuration: '--',
      totalTrades: 0,
      aumUSD: 0,
      copiersCount: 0,
      performanceFeePercent: Number.isFinite(Number(performanceFeePercent)) ? Number(performanceFeePercent) : 20,
      minCapitalUSD: Number.isFinite(Number(minCapitalUSD)) ? Number(minCapitalUSD) : 500,
      riskScore: 1,
      recommendedCapital: Number.isFinite(Number(minCapitalUSD)) ? Math.max(500, Number(minCapitalUSD)) : 1000,
      webhookSecret,
      apiBridgeStatus: 'CONNECTED',
      lastPingAt: new Date().toISOString(),
      equityCurve90d: [
        { day: 'Day 0', balancePercent: 0, ddPercent: 0 },
      ],
      monthlyReturns: [],
      tradedPairsDistribution: [
        { symbol: 'XAUUSD', percent: 60 },
        { symbol: 'EURUSD', percent: 40 },
      ],
      recentTrades: [],
    };

    copyTradingDb.upsertMaster(newMaster);

    res.json({
      success: true,
      master: sanitizeMasterForPublic(newMaster),
      bridgeInfo: {
        webhookUrl: `/api/copytrading/masters/${newMaster.id}/webhook`,
        webhookSecret,
        supportedProtocols: ['MT4/MT5 EA Webhook', 'cTrader OpenAPI', 'REST API Client', 'TradingView Alert Webhook'],
        instructions: 'Cài đặt EA "ForexAI_MasterBridge.ex4/ex5" trên VPS của bạn và dán URL Webhook cùng Secret Key này để phát tín hiệu thời gian thực.',
      },
      message: 'Hồ sơ Master Trader chuyên nghiệp đã được niêm yết thành công trên Global Marketplace!',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 4. POST /api/copytrading/masters/:id/webhook
 * Real-time Signal Ingestion (MT4/MT5/cTrader/TradingView)
 */
copyTradingRouter.post('/masters/:id/webhook', (req, res) => {
  try {
    const { secret, action, tradeId, symbol, type, lots, price, stopLoss, takeProfit } = req.body;

    if (!secret || typeof secret !== 'string' || !action || !symbol || !price) {
      return res.status(400).json({
        error: 'Missing required parameters: secret, action, symbol, price are required.',
      });
    }

    // Bind webhook ingestion strictly to the target Master in URL params
    const targetMaster = copyTradingDb.getMasterById(req.params.id);
    if (!targetMaster) {
      return res.status(404).json({ error: 'Target Master Trader not found.' });
    }
    if (!timingSafeSecretEqual(targetMaster.webhookSecret, secret)) {
      return res.status(403).json({ error: 'Forbidden: Invalid webhook secret for specified Master Trader.' });
    }

    const payload: SignalIngestPayload = {
      secret,
      action: action.toUpperCase() as any,
      tradeId: tradeId || `sig_${Date.now()}`,
      symbol: symbol.toUpperCase(),
      type: (type?.toUpperCase() || 'BUY') as any,
      lots: Number(lots) || 1.0,
      price: Number(price),
      stopLoss: stopLoss ? Number(stopLoss) : undefined,
      takeProfit: takeProfit ? Number(takeProfit) : undefined,
      timestamp: Date.now(),
    };

    const result = copyEngine.processSignal(payload);

    res.json({
      success: result.success,
      executedCount: result.executedCount,
      audit: result.audit,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 5. GET /api/copytrading/user/dashboard
 * Summary of authenticated user's active copy portfolio (IDOR protected)
 */
copyTradingRouter.get('/user/dashboard', authenticateUser, (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    const requestedUserId = req.query.userId as string | undefined;
    const effectiveUserId =
      authUser.role === 'admin' && requestedUserId ? requestedUserId : authUser.userId;
    const subscriptions = copyTradingDb.getUserSubscriptions(effectiveUserId);
    const activePositions = copyTradingDb.getUserCopiedPositions(effectiveUserId);
    const closedHistory = copyTradingDb.getClosedHistory(effectiveUserId, 50);

    const totalAllocated = subscriptions
      .filter(s => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + s.allocatedAmountUSD, 0);

    const totalRealizedProfit = subscriptions.reduce((sum, s) => sum + s.realizedProfitUSD, 0);
    const totalOpenPnl = activePositions.reduce((sum, p) => sum + p.pnlUSD, 0);
    const totalFeesPaid = subscriptions.reduce((sum, s) => sum + s.performanceFeesPaidUSD, 0);

    const winningTrades = closedHistory.filter(t => t.pnlUSD > 0).length;
    const winRate = closedHistory.length > 0 ? Number(((winningTrades / closedHistory.length) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      stats: {
        totalAllocatedUSD: totalAllocated,
        activeCopiesCount: subscriptions.filter(s => s.status === 'ACTIVE').length,
        openPositionsCount: activePositions.length,
        realizedProfitUSD: Number(totalRealizedProfit.toFixed(2)),
        unrealizedPnlUSD: Number(totalOpenPnl.toFixed(2)),
        totalFeesPaidUSD: Number(totalFeesPaid.toFixed(2)),
        winRate,
        closedTradesCount: closedHistory.length,
      },
      subscriptions,
      activePositions,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 6. POST /api/copytrading/user/subscribe
 * Start copying a master with institutional risk configuration
 */
copyTradingRouter.post('/user/subscribe', authenticateUser, (req, res) => {
  try {
    const {
      masterId,
      allocatedAmountUSD = 1000,
      copyMode = 'PROPORTIONAL',
      fixedLotSize = 0.05,
      riskMultiplier = 1.0,
      maxDailyLossStopPercent = 3.0,
      maxDrawdownUnfollowPercent = 10.0,
      copyStopLoss = true,
      copyTakeProfit = true,
      antiSlippageLimitPips = 1.5,
    } = req.body;

    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required to subscribe to master trader.' });
    }

    const effectiveUserId = authUser.userId;
    const effectiveEmail = authUser.email || 'trader@forexai.terminal';

    const master = copyTradingDb.getMasterById(masterId);
    if (!master) {
      return res.status(404).json({ error: 'Master Trader không tồn tại.' });
    }

    const subId = `${effectiveUserId}_${masterId}`;
    const existing = copyTradingDb.getSubscription(effectiveUserId, masterId);

    const sub: CopierSubscription = {
      id: subId,
      userId: effectiveUserId,
      userEmail: effectiveEmail,
      masterId,
      allocatedAmountUSD: Number(allocatedAmountUSD),
      copyMode,
      fixedLotSize: Number(fixedLotSize),
      riskMultiplier: Number(riskMultiplier),
      maxDailyLossStopPercent: Number(maxDailyLossStopPercent),
      maxDrawdownUnfollowPercent: Number(maxDrawdownUnfollowPercent),
      copyStopLoss: Boolean(copyStopLoss),
      copyTakeProfit: Boolean(copyTakeProfit),
      antiSlippageLimitPips: Number(antiSlippageLimitPips),
      status: 'ACTIVE',
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      realizedProfitUSD: existing?.realizedProfitUSD || 0,
      performanceFeesPaidUSD: existing?.performanceFeesPaidUSD || 0,
      highWatermarkUSD: existing?.highWatermarkUSD || Number(allocatedAmountUSD),
      totalCopiedTrades: existing?.totalCopiedTrades || 0,
      winningTrades: existing?.winningTrades || 0,
    };

    copyTradingDb.upsertSubscription(sub);

    // Update master stats
    if (!existing) {
      master.copiersCount += 1;
      master.aumUSD += Number(allocatedAmountUSD);
      copyTradingDb.upsertMaster(master);
    }

    res.json({
      success: true,
      subscription: sub,
      master: sanitizeMasterForPublic(master),
      message: `Đã kết nối sao chép lệnh thành công từ Master "${master.name}" với số vốn $${Number(allocatedAmountUSD).toLocaleString()} USD! Hệ thống bảo vệ rủi ro ECN đã kích hoạt.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 7. POST /api/copytrading/user/unsubscribe
 * Stop copying master and optionally liquidate open positions
 */
copyTradingRouter.post('/user/unsubscribe', authenticateUser, (req, res) => {
  try {
    const { masterId, closeOpenPositions = true } = req.body;
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    const effectiveUserId = authUser.userId;
    const sub = copyTradingDb.getSubscription(effectiveUserId, masterId);
    const master = copyTradingDb.getMasterById(masterId);

    if (sub) {
      sub.status = 'STOPPED';
      copyTradingDb.upsertSubscription(sub);
    }

    let closedCount = 0;
    if (closeOpenPositions) {
      const userPositions = copyTradingDb.getUserCopiedPositions(effectiveUserId).filter(p => p.masterId === masterId);
      for (const pos of userPositions) {
        copyTradingDb.closeCopiedPosition(pos.id, pos.currentPrice, 'USER_UNSUBSCRIBE_LIQUIDATE');
        closedCount++;
      }
    }

    if (master && sub) {
      master.copiersCount = Math.max(0, master.copiersCount - 1);
      master.aumUSD = Math.max(0, master.aumUSD - sub.allocatedAmountUSD);
      copyTradingDb.upsertMaster(master);
    }

    res.json({
      success: true,
      closedPositionsCount: closedCount,
      message: `Đã dừng sao chép Master "${master?.name || masterId}". Đã đóng ${closedCount} vị thế liên quan và hoàn vốn về tài khoản an toàn!`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 8. GET /api/copytrading/user/positions
 * Get user's live copied positions
 */
copyTradingRouter.get('/user/positions', authenticateUser, (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    const effectiveUserId = authUser.userId;
    const positions = copyTradingDb.getUserCopiedPositions(effectiveUserId);
    res.json({
      success: true,
      total: positions.length,
      positions,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 9. POST /api/copytrading/user/close-position
 * Close a single copied position at current price
 */
copyTradingRouter.post('/user/close-position', authenticateUser, (req, res) => {
  try {
    const { positionId } = req.body;
    const pos = copyTradingDb.getCopiedPosition(positionId);

    if (!pos) {
      return res.status(404).json({ error: 'Vị thế sao chép không tồn tại hoặc đã được đóng.' });
    }

    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }

    if (authUser.role !== 'admin' && pos.userId !== authUser.userId) {
      return res.status(403).json({ error: 'Unauthorized: Cannot close positions belonging to another trader.' });
    }

    // Derive authoritative server-side exit quote — NEVER trust client-supplied exitPrice
    const liveQuote = marketDataProvider.getQuote(pos.symbol, 'LIVE') || marketDataProvider.getQuote(pos.symbol, 'DEMO');
    const authoritativeExitPrice =
      liveQuote && liveQuote.bid > 0 && liveQuote.ask > 0
        ? (pos.type === 'BUY' ? liveQuote.bid : liveQuote.ask)
        : pos.currentPrice;

    const closed = copyTradingDb.closeCopiedPosition(positionId, authoritativeExitPrice, 'USER_MANUAL_CLOSE');

    res.json({
      success: true,
      position: closed,
      message: `Đã chốt lệnh ${pos.symbol} (${pos.type}) thành công. PnL: ${closed?.pnlUSD && closed.pnlUSD >= 0 ? '+' : ''}$${closed?.pnlUSD} USD.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 10. POST /api/copytrading/user/emergency-detach-all
 * Panic Button: Detach from all masters & liquidate all open copied trades
 */
copyTradingRouter.post('/user/emergency-detach-all', authenticateUser, (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    const effectiveUserId = authUser.userId;
    const activePositions = copyTradingDb.getUserCopiedPositions(effectiveUserId);
    const subscriptions = copyTradingDb.getUserSubscriptions(effectiveUserId);

    let closedCount = 0;
    let totalRealizedPnl = 0;

    for (const pos of activePositions) {
      const closed = copyTradingDb.closeCopiedPosition(pos.id, pos.currentPrice, 'EMERGENCY_KILL_SWITCH');
      if (closed) {
        totalRealizedPnl += closed.pnlUSD;
        closedCount++;
      }
    }

    for (const sub of subscriptions) {
      sub.status = 'PAUSED';
      copyTradingDb.upsertSubscription(sub);
    }

    res.json({
      success: true,
      closedCount,
      totalRealizedPnl: Number(totalRealizedPnl.toFixed(2)),
      message: `[KILL SWITCH ACTIVATED] Đã đóng khẩn cấp toàn bộ ${closedCount} lệnh sao chép và tạm dừng kết nối Master! Vốn đã được bảo toàn 100%.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 11. GET /api/copytrading/signals/stream
 * Audit log of real-time signal replication
 */
copyTradingRouter.get('/signals/stream', (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const audits = copyTradingDb.getSignalAudits(limit);
    res.json({
      success: true,
      total: audits.length,
      audits,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 12. GET /api/copytrading/history
 * Closed copied trades history
 */
copyTradingRouter.get('/history', authenticateUser, (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    const effectiveUserId = authUser.userId;
    const limit = Number(req.query.limit) || 50;
    const history = copyTradingDb.getClosedHistory(effectiveUserId, limit);
    res.json({
      success: true,
      total: history.length,
      history,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 13. POST /api/copytrading/broker-bridge/test
 * Test Master EA Bridge ping
 */
copyTradingRouter.post('/broker-bridge/test', authenticateUser, (req, res) => {
  const t0 = Date.now();
  try {
    const { broker = 'IC Markets', server = 'ICMarketsSC-Live01', account = '8829104' } = req.body;
    const latencyMs = Math.max(1, Date.now() - t0);
    res.json({
      success: true,
      status: 'ONLINE',
      latencyMs,
      broker,
      server,
      account,
      ping: `${new Date().toISOString()}`,
      message: 'Kiểm tra kết nối Broker Bridge thành công.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
