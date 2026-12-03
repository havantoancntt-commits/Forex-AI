import crypto from 'crypto';
import { QueryResult } from 'pg';
import { postgresBridge } from './pgAdapter';
import { encodeStoredPasswordHash } from '../../security/crypto';
import { tradingDb, StoredPosition, JournalEntry, AccountState, RiskSettings, UserProfile } from './tradingDb';

const isProduction = () => process.env.NODE_ENV === 'production';
export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isValidUuid(val?: string | null): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

async function resolveTradingAccountUuid(
  client: any,
  userId: string,
  preferredAccountId?: string,
  accountType: 'PAPER' | 'DEMO' | 'LIVE' = 'PAPER'
): Promise<string> {
  if (isValidUuid(preferredAccountId)) {
    const check = await client.query(
      'SELECT id FROM trading_accounts WHERE id = $1 AND user_id = $2 LIMIT 1',
      [preferredAccountId, userId]
    );
    if (check.rows.length > 0) return check.rows[0].id;
  }

  const byUser = await client.query(
    'SELECT id FROM trading_accounts WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1',
    [userId]
  );
  if (byUser.rows.length > 0) return byUser.rows[0].id;

  if (isProduction()) {
    throw new Error(`ACCOUNT_NOT_FOUND: No trading account exists in PostgreSQL for user ${userId}.`);
  }

  const createdAccountId = crypto.randomUUID();
  await client.query(
    `INSERT INTO trading_accounts (id, user_id, account_type, balance, equity, margin, free_margin, margin_level_percent, leverage, daily_pnl, currency)
     VALUES ($1, $2, $3, 100000.00, 100000.00, 0.00, 100000.00, 0.00, 100, 0.00, 'USD')
     ON CONFLICT DO NOTHING`,
    [createdAccountId, userId, accountType]
  );
  return createdAccountId;
}

export class InstitutionalUserRepository {
  public async createUser(user: { id: string; email: string; fullName: string; passwordHash: string; passwordSalt?: string; role?: string; vipTier?: string }): Promise<UserProfile> {
    const formattedEmail = user.email.toLowerCase().trim();
    const effectiveUserId = isValidUuid(user.id) ? user.id : crypto.randomUUID();
    const storedHash = encodeStoredPasswordHash(user.passwordHash, user.passwordSalt);
    const effectiveRole = user.role || 'trader';

    if (postgresBridge.isPostgresActive()) {
      if (!isValidUuid(user.id) && isProduction()) {
        throw new Error(`INVALID_USER_IDENTITY: User ID '${user.id}' must be a valid RFC-4122 UUID in PostgreSQL production mode.`);
      }
      try {
        const accountId = crypto.randomUUID();
        await postgresBridge.withTransaction(async client => {
          await client.query(
            `INSERT INTO users (id, email, full_name, password_hash, is_active, created_at)
             VALUES ($1, $2, $3, $4, true, NOW())`,
            [effectiveUserId, formattedEmail, user.fullName, storedHash]
          );
          await client.query(
            `INSERT INTO profiles (user_id, timezone, preferred_language)
             VALUES ($1, 'UTC', 'vi')
             ON CONFLICT (user_id) DO NOTHING`,
            [effectiveUserId]
          );
          await client.query(
            `INSERT INTO roles (id, name, description)
             VALUES ($1, $2, 'Institutional role')
             ON CONFLICT (id) DO NOTHING`,
            [effectiveRole, effectiveRole]
          );
          await client.query(
            `INSERT INTO user_roles (user_id, role_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id, role_id) DO NOTHING`,
            [effectiveUserId, effectiveRole]
          );
          // Create initial trading account with strict UUID (never 'ACC-' prefix)
          await client.query(
            `INSERT INTO trading_accounts (id, user_id, account_type, balance, equity, margin, free_margin, margin_level_percent, leverage, daily_pnl, currency)
             VALUES ($1, $2, 'PAPER', 100000.00, 100000.00, 0.00, 100000.00, 0.00, 100, 0.00, 'USD')
             ON CONFLICT DO NOTHING`,
            [accountId, effectiveUserId]
          );
          // Create initial risk limits bound to trading account UUID
          await client.query(
            `INSERT INTO risk_limits (id, user_id, account_id, max_risk_per_trade_percent, max_daily_loss_percent, max_total_drawdown_percent, max_open_positions, max_leverage, hard_stop_loss_required)
             VALUES (gen_random_uuid(), $1, $2, 1.0, 3.0, 6.0, 5, 100, true)
             ON CONFLICT DO NOTHING`,
            [effectiveUserId, accountId]
          );
        });
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: PostgreSQL user creation failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL UserRepository] createUser failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }

    const newUser: UserProfile = {
      id: effectiveUserId,
      email: formattedEmail,
      fullName: user.fullName,
      passwordHash: user.passwordHash,
      passwordSalt: user.passwordSalt,
      role: (effectiveRole as any) || 'trader',
      vipTier: (user.vipTier as any) || 'FREE',
      createdAt: Date.now(),
    };
    const users = tradingDb.getUsers();
    users.push(newUser);
    tradingDb.persistSync();
    return newUser;
  }

  private async enrichPostgresUser(row: any): Promise<UserProfile> {
    let role: UserProfile['role'] = 'trader';
    let vipTier: UserProfile['vipTier'] = 'FREE';
    let vipExpiresAt: number | undefined;

    try {
      const roleRes = await postgresBridge.query(
        'SELECT role_id FROM user_roles WHERE user_id = $1 LIMIT 1',
        [row.id]
      );
      if (roleRes.rows.length > 0 && roleRes.rows[0].role_id) {
        role = roleRes.rows[0].role_id as UserProfile['role'];
      }
    } catch {
      // ignore if user_roles row not present
    }

    try {
      const subRes = await postgresBridge.query(
        `SELECT p.tier, EXTRACT(EPOCH FROM s.current_period_end)*1000 AS "expiresMs"
         FROM subscriptions s
         JOIN plans p ON s.plan_id = p.id
         WHERE s.user_id = $1 AND s.status = 'ACTIVE' AND s.current_period_end > NOW()
         ORDER BY s.current_period_end DESC
         LIMIT 1`,
        [row.id]
      );
      if (subRes.rows.length > 0 && subRes.rows[0].tier) {
        vipTier = subRes.rows[0].tier as UserProfile['vipTier'];
        vipExpiresAt = Number(subRes.rows[0].expiresMs || 0) || undefined;
      }
    } catch {
      // Fallback safely to local projection if subscriptions join unavailable
    }

    const localMatch = tradingDb.getUserById(row.id);
    if (localMatch) {
      if (vipTier === 'FREE' && localMatch.vipTier !== 'FREE') {
        vipTier = localMatch.vipTier;
        vipExpiresAt = localMatch.vipExpiresAt;
      }
      if (role === 'trader' && localMatch.role !== 'trader') {
        role = localMatch.role;
      }
    }

    return {
      id: row.id,
      email: row.email,
      fullName: row.fullName,
      passwordHash: row.passwordHash,
      role,
      vipTier,
      vipExpiresAt,
      createdAt: Date.now(),
    };
  }

  public async findByEmail(email: string): Promise<UserProfile | null> {
    const formattedEmail = email.toLowerCase().trim();
    if (postgresBridge.isPostgresActive()) {
      try {
        const res: QueryResult = await postgresBridge.query(
          'SELECT id, email, full_name as "fullName", password_hash as "passwordHash" FROM users WHERE email = $1 AND is_active = true',
          [formattedEmail]
        );
        if (res.rows.length > 0) {
          return this.enrichPostgresUser(res.rows[0]);
        }
        return null;
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: PostgreSQL user query failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL UserRepository] Query failed in dev mode, using local fallback:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    return tradingDb.getUserByEmail(email);
  }

  public async findById(userId: string): Promise<UserProfile | null> {
    if (postgresBridge.isPostgresActive()) {
      if (!isValidUuid(userId)) {
        return tradingDb.getUserById(userId) || null;
      }
      try {
        const res: QueryResult = await postgresBridge.query(
          'SELECT id, email, full_name as "fullName", password_hash as "passwordHash" FROM users WHERE id = $1',
          [userId]
        );
        if (res.rows.length > 0) {
          return this.enrichPostgresUser(res.rows[0]);
        }
        return null;
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: PostgreSQL user findById failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL UserRepository] findById failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    return tradingDb.getUserById(userId) || null;
  }
}

export class InstitutionalPositionRepository {
  private static readonly UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  public async getOpenPositions(userId?: string): Promise<StoredPosition[]> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const queryText = userId
          ? `SELECT id, user_id as "userId", trading_account_id as "accountId", symbol, side as "type", lots,
                    open_price as "openPrice", current_price as "currentPrice", stop_loss as "stopLoss",
                    take_profit as "takeProfit", take_profit_2 as "takeProfit2", take_profit_3 as "takeProfit3",
                    trailing_stop_active as "trailingStopActive", trailing_stop_pips as "trailingStopPips",
                    is_break_even as "isBreakEven", EXTRACT(EPOCH FROM open_time)*1000 as "openTime",
                    floating_pnl as "pnl", pnl_pips as "pnlPips", commission, swap,
                    strategy_name as "strategyName", signal_id as "signalId"
             FROM positions
             WHERE user_id = $1 AND status = 'OPEN'
             ORDER BY open_time DESC
             LIMIT 200`
          : `SELECT id, user_id as "userId", trading_account_id as "accountId", symbol, side as "type", lots,
                    open_price as "openPrice", current_price as "currentPrice", stop_loss as "stopLoss",
                    take_profit as "takeProfit", take_profit_2 as "takeProfit2", take_profit_3 as "takeProfit3",
                    trailing_stop_active as "trailingStopActive", trailing_stop_pips as "trailingStopPips",
                    is_break_even as "isBreakEven", EXTRACT(EPOCH FROM open_time)*1000 as "openTime",
                    floating_pnl as "pnl", pnl_pips as "pnlPips", commission, swap,
                    strategy_name as "strategyName", signal_id as "signalId"
             FROM positions
             WHERE status = 'OPEN'
             ORDER BY open_time DESC
             LIMIT 200`;
        const res: QueryResult = userId
          ? await postgresBridge.withUserTransaction(userId, client => client.query(queryText, [userId]))
          : await postgresBridge.query(queryText, []);
        return res.rows.map(r => ({
          ...r,
          openTime: Number(r.openTime),
          openPrice: Number(r.openPrice),
          currentPrice: Number(r.currentPrice),
          stopLoss: Number(r.stopLoss || 0),
          takeProfit: Number(r.takeProfit || 0),
          lots: Number(r.lots),
          pnl: Number(r.pnl || 0),
          pnlPips: Number(r.pnlPips || 0),
          commission: Number(r.commission || 0),
          swap: Number(r.swap || 0),
          accountMode: 'paper' as const,
        }));
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Position query failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL PositionRepository] getOpenPositions query failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    return tradingDb.getOpenPositions();
  }

  public async savePosition(pos: StoredPosition, userId?: string): Promise<void> {
    const effectiveUserId = userId || pos.userId;
    if (isProduction() && !effectiveUserId) {
      throw new Error('DATABASE_UNAVAILABLE: savePosition requires an authenticated userId in production.');
    }
    if (postgresBridge.isPostgresActive() && effectiveUserId && isValidUuid(effectiveUserId)) {
      try {
        const positionUuid =
          pos.id && InstitutionalPositionRepository.UUID_REGEX.test(pos.id) ? pos.id : crypto.randomUUID();
        const acctType = pos.accountMode === 'live' ? 'LIVE' : pos.accountMode === 'demo' ? 'DEMO' : 'PAPER';
        await postgresBridge.withUserTransaction(effectiveUserId, async client => {
          const tradingAccountUuid = await resolveTradingAccountUuid(client, effectiveUserId, pos.accountId, acctType);
          await client.query(
            `INSERT INTO positions (
              id, user_id, trading_account_id, symbol, side, lots, open_price, current_price,
              stop_loss, take_profit, trailing_stop_active, trailing_stop_pips,
              is_break_even, floating_pnl, pnl_pips, commission, swap, status, strategy_name, open_time
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'OPEN', $18, TO_TIMESTAMP($19 / 1000.0)
            ) ON CONFLICT (id) DO UPDATE SET
              current_price = EXCLUDED.current_price,
              floating_pnl = EXCLUDED.floating_pnl,
              pnl_pips = EXCLUDED.pnl_pips,
              stop_loss = EXCLUDED.stop_loss,
              take_profit = EXCLUDED.take_profit,
              is_break_even = EXCLUDED.is_break_even,
              updated_at = NOW()`,
            [
              positionUuid,
              effectiveUserId,
              tradingAccountUuid,
              pos.symbol,
              pos.type,
              pos.lots,
              pos.openPrice,
              pos.currentPrice,
              pos.stopLoss,
              pos.takeProfit,
              pos.trailingStopActive,
              pos.trailingStopPips || 15,
              pos.isBreakEven,
              pos.pnl,
              pos.pnlPips,
              pos.commission,
              pos.swap,
              pos.strategyName || 'Quantitative Strategy',
              pos.openTime,
            ]
          );
        });
        // In production, PostgreSQL is the ONLY authoritative source of truth. No dual-write.
        if (isProduction()) return;
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Position save failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL PositionRepository] savePosition failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    tradingDb.addPosition(pos);
  }
}

export class InstitutionalTradeJournalRepository {
  public async getTrades(userId?: string): Promise<JournalEntry[]> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const queryText = userId
          ? `SELECT id, user_id as "userId", trading_account_id as "accountId", symbol, side as "type",
                    entry_price as "entryPrice", exit_price as "exitPrice", stop_loss as "stopLoss",
                    take_profit as "takeProfit", EXTRACT(EPOCH FROM open_time)*1000 as "openTime",
                    EXTRACT(EPOCH FROM close_time)*1000 as "closeTime", duration_ms as "durationMs",
                    lots, commission, swap, gross_pnl as "grossPnl", net_pnl as "pnl",
                    pnl_pips as "pnlPips", pnl_percent as "pnlPercent", r_multiple as "rMultiple",
                    exit_reason as "exitReason", strategy_name as "strategyName",
                    market_regime as "marketRegime", ai_score as "aiTradeScore"
             FROM trades
             WHERE user_id = $1
             ORDER BY close_time DESC
             LIMIT 500`
          : `SELECT id, user_id as "userId", trading_account_id as "accountId", symbol, side as "type",
                    entry_price as "entryPrice", exit_price as "exitPrice", stop_loss as "stopLoss",
                    take_profit as "takeProfit", EXTRACT(EPOCH FROM open_time)*1000 as "openTime",
                    EXTRACT(EPOCH FROM close_time)*1000 as "closeTime", duration_ms as "durationMs",
                    lots, commission, swap, gross_pnl as "grossPnl", net_pnl as "pnl",
                    pnl_pips as "pnlPips", pnl_percent as "pnlPercent", r_multiple as "rMultiple",
                    exit_reason as "exitReason", strategy_name as "strategyName",
                    market_regime as "marketRegime", ai_score as "aiTradeScore"
             FROM trades
             ORDER BY close_time DESC
             LIMIT 500`;
        const res: QueryResult = userId
          ? await postgresBridge.withUserTransaction(userId, client => client.query(queryText, [userId]))
          : await postgresBridge.query(queryText, []);
        return res.rows.map(r => ({
          ...r,
          positionId: `POS-${r.id.slice(0, 8)}`,
          durationFormatted: `${Math.round(Number(r.durationMs) / 60000)}m`,
          openTime: Number(r.openTime),
          closeTime: Number(r.closeTime),
          entryPrice: Number(r.entryPrice),
          exitPrice: Number(r.exitPrice),
          stopLoss: Number(r.stopLoss || 0),
          takeProfit: Number(r.takeProfit || 0),
          durationMs: Number(r.durationMs),
          lots: Number(r.lots),
          commission: Number(r.commission),
          swap: Number(r.swap),
          grossPnl: Number(r.grossPnl),
          pnl: Number(r.pnl),
          pnlPips: Number(r.pnlPips),
          pnlPercent: Number(r.pnlPercent),
          rMultiple: Number(r.rMultiple),
          aiTradeScore: r.aiTradeScore != null ? Number(r.aiTradeScore) : null,
          aiReasoning: r.aiReasoning || 'AI_ANALYSIS_UNAVAILABLE',
          aiPostMortem: r.aiPostMortem || 'AI_ANALYSIS_UNAVAILABLE',
        }));
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Trade journal query failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL TradeJournalRepository] getTrades query failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    return tradingDb.getJournalLogs();
  }

  public async saveTrade(entry: JournalEntry, userId?: string): Promise<void> {
    const effectiveUserId = userId || entry.userId;
    if (isProduction() && !effectiveUserId) {
      throw new Error('DATABASE_UNAVAILABLE: saveTrade requires an authenticated userId in production.');
    }
    if (postgresBridge.isPostgresActive() && effectiveUserId && isValidUuid(effectiveUserId)) {
      try {
        const tradeUuid = isValidUuid(entry.id) ? entry.id : crypto.randomUUID();
        const positionUuid = isValidUuid(entry.positionId) ? entry.positionId : null;
        await postgresBridge.withUserTransaction(effectiveUserId, async client => {
          const tradingAccountUuid = await resolveTradingAccountUuid(client, effectiveUserId, entry.accountId, 'PAPER');
          await client.query(
            `INSERT INTO trades (
              id, user_id, trading_account_id, position_id, symbol, side, entry_price, exit_price, stop_loss, take_profit,
              open_time, close_time, duration_ms, lots, commission, swap, gross_pnl, net_pnl,
              pnl_pips, pnl_percent, r_multiple, exit_reason, strategy_name, market_regime, ai_score
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
              TO_TIMESTAMP($11 / 1000.0), TO_TIMESTAMP($12 / 1000.0), $13, $14, $15, $16, $17, $18,
              $19, $20, $21, $22, $23, $24, $25
            )`,
            [
              tradeUuid,
              effectiveUserId,
              tradingAccountUuid,
              positionUuid,
              entry.symbol,
              entry.type,
              entry.entryPrice,
              entry.exitPrice,
              entry.stopLoss || null,
              entry.takeProfit || null,
              entry.openTime,
              entry.closeTime,
              entry.durationMs,
              entry.lots,
              entry.commission,
              entry.swap,
              entry.grossPnl,
              entry.pnl,
              entry.pnlPips,
              entry.pnlPercent,
              entry.rMultiple,
              entry.exitReason,
              entry.strategyName,
              entry.marketRegime,
              entry.aiTradeScore ?? null,
            ]
          );
        });
        if (isProduction()) return;
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Trade save failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL TradeJournalRepository] saveTrade failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected in production environment.');
    }
    tradingDb.addJournalEntry(entry);
  }

  public async deleteTrades(
    options: { mode: 'all' | 'selected' | 'filter'; tradeIds?: string[]; filterType?: string; filterParam?: any },
    userId?: string,
    isAdmin: boolean = false
  ): Promise<void> {
    if (!isAdmin && (!userId || userId.trim() === '')) {
      throw new Error('UNAUTHORIZED_DELETE_REQUIRES_SCOPE: Trade deletion requires either an authenticated userId or admin privilege.');
    }
    if (!postgresBridge.isPostgresActive()) return;
    try {
      if (options.mode === 'all') {
        if (isAdmin && !userId) {
          await postgresBridge.query('DELETE FROM trades');
        } else if (userId) {
          await postgresBridge.withUserTransaction(userId, client =>
            client.query('DELETE FROM trades WHERE user_id = $1', [userId])
          );
        }
      } else if (options.mode === 'selected' && Array.isArray(options.tradeIds) && options.tradeIds.length > 0) {
        if (isAdmin) {
          await postgresBridge.query('DELETE FROM trades WHERE id::text = ANY($1::text[])', [options.tradeIds]);
        } else if (userId) {
          await postgresBridge.withUserTransaction(userId, client =>
            client.query('DELETE FROM trades WHERE id::text = ANY($1::text[]) AND user_id::text = $2', [options.tradeIds, userId])
          );
        }
      }
    } catch (err: any) {
      if (isProduction()) {
        throw new Error(`DATABASE_UNAVAILABLE: Trade deletion failed in production: ${err.message}`);
      }
      console.warn('[PostgreSQL TradeJournalRepository] deleteTrades failed in dev mode:', err);
    }
  }
}

export class InstitutionalTradingAccountRepository {
  public async getAccount(userId?: string): Promise<AccountState> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const res: QueryResult = await postgresBridge.query(
          `SELECT id, balance, equity, margin, free_margin as "freeMargin",
                  margin_level_percent as "marginLevelPercent", leverage, daily_pnl as "dailyPnl"
           FROM trading_accounts
           WHERE user_id = $1
           LIMIT 1`,
          [userId]
        );
        if (res.rows.length > 0) {
          const r = res.rows[0];
          const balance = Number(r.balance);
          const equity = Number(r.equity);
          const dailyPnl = Number(r.dailyPnl || 0);

          // Compute genuine performance metrics from persisted PostgreSQL trades
          let winRate = 0;
          let profitFactor = 0;
          let maxDrawdown = Number(r.maxDrawdownPercent || 0);
          let sharpeRatio = 0;

          const tradesRes: QueryResult = await postgresBridge.query(
            `SELECT net_pnl FROM trades WHERE user_id = $1 ORDER BY close_time ASC`,
            [userId]
          );
          if (tradesRes.rows.length > 0) {
            const pnls = tradesRes.rows.map(tr => Number(tr.net_pnl || 0));
            const wins = pnls.filter(p => p > 0);
            const losses = pnls.filter(p => p < 0);
            const grossWin = wins.reduce((a, b) => a + b, 0);
            const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
            winRate = parseFloat(((wins.length / pnls.length) * 100).toFixed(1));
            profitFactor = grossLoss > 0 ? parseFloat((grossWin / grossLoss).toFixed(2)) : (grossWin > 0 ? 99.9 : 0);

            // Real peak-to-trough drawdown across closed equity curve
            const initialEquity = Math.max(1000, balance - pnls.reduce((a, b) => a + b, 0));
            let running = initialEquity;
            let peak = initialEquity;
            let computedMaxDD = 0;
            const returns: number[] = [];
            for (const p of pnls) {
              returns.push(p / initialEquity);
              running += p;
              if (running > peak) peak = running;
              const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
              if (dd > computedMaxDD) computedMaxDD = dd;
            }
            maxDrawdown = parseFloat(Math.max(maxDrawdown, computedMaxDD).toFixed(2));
            if (returns.length >= 2) {
              const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
              const sd = Math.sqrt(returns.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / returns.length);
              sharpeRatio = sd > 0 ? parseFloat(((avg / sd) * Math.sqrt(252)).toFixed(2)) : 0;
            }
          }

          return {
            balance,
            equity,
            margin: Number(r.margin || 0),
            freeMargin: Number(r.freeMargin ?? (equity - Number(r.margin || 0))),
            marginLevel: Number(r.marginLevelPercent || 0),
            floatingPnl: Number(equity - balance),
            dailyPnl,
            dailyPnlPercent: Number(balance > 0 ? parseFloat(((dailyPnl / balance) * 100).toFixed(2)) : 0),
            currency: 'USD',
            accountMode: 'live',
            winRate,
            profitFactor,
            maxDrawdown,
            sharpeRatio,
          };
        }
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Account query failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL TradingAccountRepository] getAccount failed in dev mode:', err);
      }
    } else if (isProduction()) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is required for account balance in production.');
    }
    return tradingDb.getAccount();
  }

  public async getAccountRecord(userId: string, accountId?: string): Promise<{ id: string; user_id: string; balance: number; equity: number } | null> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const query = accountId
          ? 'SELECT id, user_id, balance, equity FROM trading_accounts WHERE id = $1 LIMIT 1'
          : 'SELECT id, user_id, balance, equity FROM trading_accounts WHERE user_id = $1 LIMIT 1';
        const params = accountId ? [accountId] : [userId];
        const res = await postgresBridge.query(query, params);
        if (res.rows.length > 0) {
          return {
            id: res.rows[0].id,
            user_id: res.rows[0].user_id,
            balance: Number(res.rows[0].balance),
            equity: Number(res.rows[0].equity),
          };
        }
        return null;
      } catch (err: any) {
        console.warn('[PostgreSQL TradingAccountRepository] getAccountRecord error:', err);
      }
    }
    const acc = tradingDb.getAccount();
    return {
      id: accountId || (userId ? `ACC-${userId}` : 'ACC-LOCAL-TEST'),
      user_id: userId || 'USR-LOCAL-TEST',
      balance: acc.balance,
      equity: acc.equity,
    };
  }

  public async verifyAccountOwnership(
    accountId: string,
    userId: string,
    isAdmin: boolean = false
  ): Promise<{ authorized: boolean; error?: string }> {
    if (isAdmin) return { authorized: true };
    if (!accountId || !userId) {
      return { authorized: false, error: 'FORBIDDEN: Account and user identifiers are required.' };
    }

    if (postgresBridge.isPostgresActive()) {
      try {
        const res = await postgresBridge.query(
          'SELECT user_id FROM trading_accounts WHERE id = $1 LIMIT 1',
          [accountId]
        );
        if (res.rows.length === 0) {
          return { authorized: false, error: `FORBIDDEN: Trading account ${accountId} not found.` };
        }
        if (res.rows[0].user_id !== userId) {
          return { authorized: false, error: `FORBIDDEN: Account ownership mismatch. User ${userId} is not authorized for account ${accountId}.` };
        }
        return { authorized: true };
      } catch (err: any) {
        if (isProduction()) {
          return { authorized: false, error: `DATABASE_UNAVAILABLE: Account verification failed: ${err.message}` };
        }
      }
    }

    // Local / Dev check (fail closed when production or mismatched account owner)
    if (isProduction()) {
      return {
        authorized: false,
        error: 'DATABASE_UNAVAILABLE: Authoritative account ownership verification requires PostgreSQL in production.',
      };
    }
    if (
      accountId === `ACC-${userId}` ||
      accountId === userId ||
      accountId === 'ACC-DEFAULT' ||
      accountId === 'ACC-LOCAL-TEST'
    ) {
      return { authorized: true };
    }
    return {
      authorized: false,
      error: `FORBIDDEN: Account ownership verification failed. User ${userId} is not authorized for account ${accountId}.`,
    };
  }
}

export class InstitutionalAuditLogRepository {
  public async getLogs(userId?: string, limit: number = 100): Promise<any[]> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const query = userId
          ? 'SELECT * FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2'
          : 'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1';
        const params = userId ? [userId, limit] : [limit];
        const res = await postgresBridge.query(query, params);
        return res.rows;
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Audit log query failed in production: ${err.message}`);
        }
      }
    }
    const localLogs = tradingDb.getJournalLogs();
    return userId ? localLogs.filter(l => !l.userId || l.userId === userId) : localLogs;
  }
}

export class InstitutionalRiskPolicyRepository {
  public async getRiskPolicy(userId: string, accountId?: string): Promise<RiskSettings> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const query = accountId
          ? 'SELECT * FROM risk_limits WHERE user_id = $1 AND account_id = $2 LIMIT 1'
          : 'SELECT * FROM risk_limits WHERE user_id = $1 LIMIT 1';
        const params = accountId ? [userId, accountId] : [userId];
        const res = await postgresBridge.query(query, params);
        if (res.rows.length > 0) {
          const r = res.rows[0];
          return {
            maxRiskPerTradePercent: Number(r.max_risk_per_trade_percent),
            maxDailyLossPercent: Number(r.max_daily_loss_percent),
            maxTotalDrawdownPercent: Number(r.max_total_drawdown_percent),
            maxOpenPositions: Number(r.max_open_positions),
            maxLeverage: Number(r.max_leverage),
            hardStopLossRequired: Boolean(r.hard_stop_loss_required),
            enforceRiskRewardMinimum: Number(r.enforce_risk_reward_minimum),
            weekendTradingAllowed: Boolean(r.weekend_trading_allowed),
            blockHighImpactNewsMinutes: Number(r.news_blackout_minutes),
          };
        }
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Risk policy query failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL RiskPolicyRepository] getRiskPolicy failed in dev mode:', err);
      }
    }
    return tradingDb.getRiskSettings();
  }

  public async updateRiskPolicy(userId: string, policy: Partial<RiskSettings>, accountId?: string): Promise<RiskSettings> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const existing = accountId
          ? await postgresBridge.query('SELECT id FROM risk_limits WHERE user_id = $1 AND account_id = $2 LIMIT 1', [userId, accountId])
          : await postgresBridge.query('SELECT id FROM risk_limits WHERE user_id = $1 LIMIT 1', [userId]);

        if (existing.rows.length > 0) {
          await postgresBridge.query(
            `UPDATE risk_limits SET
              max_risk_per_trade_percent = COALESCE($2, max_risk_per_trade_percent),
              max_daily_loss_percent = COALESCE($3, max_daily_loss_percent),
              max_total_drawdown_percent = COALESCE($4, max_total_drawdown_percent),
              max_open_positions = COALESCE($5, max_open_positions),
              max_leverage = COALESCE($6, max_leverage),
              hard_stop_loss_required = COALESCE($7, hard_stop_loss_required),
              enforce_risk_reward_minimum = COALESCE($8, enforce_risk_reward_minimum),
              weekend_trading_allowed = COALESCE($9, weekend_trading_allowed),
              news_blackout_minutes = COALESCE($10, news_blackout_minutes),
              updated_at = NOW()
             WHERE id = $1`,
            [
              existing.rows[0].id,
              policy.maxRiskPerTradePercent ?? null,
              policy.maxDailyLossPercent ?? null,
              policy.maxTotalDrawdownPercent ?? null,
              policy.maxOpenPositions ?? null,
              policy.maxLeverage ?? null,
              policy.hardStopLossRequired ?? null,
              policy.enforceRiskRewardMinimum ?? null,
              policy.weekendTradingAllowed ?? null,
              policy.blockHighImpactNewsMinutes ?? null,
            ]
          );
        } else {
          await postgresBridge.query(
            `INSERT INTO risk_limits (
              id, user_id, account_id, max_risk_per_trade_percent, max_daily_loss_percent,
              max_total_drawdown_percent, max_open_positions, max_leverage, hard_stop_loss_required,
              enforce_risk_reward_minimum, weekend_trading_allowed, news_blackout_minutes, updated_at
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW()
            )`,
            [
              userId,
              accountId || null,
              policy.maxRiskPerTradePercent ?? 1.0,
              policy.maxDailyLossPercent ?? 3.0,
              policy.maxTotalDrawdownPercent ?? 6.0,
              policy.maxOpenPositions ?? 5,
              policy.maxLeverage ?? 100,
              policy.hardStopLossRequired ?? true,
              policy.enforceRiskRewardMinimum ?? 1.5,
              policy.weekendTradingAllowed ?? false,
              policy.blockHighImpactNewsMinutes ?? 15,
            ]
          );
        }
        if (isProduction()) {
          return this.getRiskPolicy(userId, accountId);
        }
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Risk policy update failed in production: ${err.message}`);
        }
        console.warn('[PostgreSQL RiskPolicyRepository] updateRiskPolicy failed in dev mode:', err);
      }
    }
    return tradingDb.updateRiskSettings(policy);
  }
}

export class InstitutionalIdempotencyRepository {
  private inMemoryCache = new Map<
    string,
    { status: 'PENDING' | 'COMPLETED' | 'FAILED'; requestHash?: string; response?: any; timestamp: number }
  >();

  public calculateRequestHash(payload: any): string {
    if (!payload) return '';
    try {
      const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
      return crypto.createHash('sha256').update(serialized).digest('hex');
    } catch {
      return '';
    }
  }

  public async checkAndReserve(
    key: string,
    operation: string,
    userId?: string,
    accountId?: string,
    requestPayload?: any
  ): Promise<{ isDuplicate: boolean; status?: string; response?: any; error?: string }> {
    if (!key) return { isDuplicate: false };

    const reqHash = requestPayload ? this.calculateRequestHash(requestPayload) : '';

    if (postgresBridge.isPostgresActive()) {
      try {
        const checkRes = await postgresBridge.query(
          'SELECT status, response, request_hash, expires_at FROM idempotency_keys WHERE key = $1',
          [key]
        );
        if (checkRes.rows.length > 0) {
          const row = checkRes.rows[0];
          if (reqHash && row.request_hash && row.request_hash !== reqHash) {
            return {
              isDuplicate: true,
              status: 'FAILED',
              error: 'IDEMPOTENCY_CONFLICT: Idempotency key was previously used with a different request payload.',
            };
          }
          if (row.status === 'COMPLETED' || row.status === 'SUCCEEDED') {
            return { isDuplicate: true, status: 'COMPLETED', response: row.response };
          }
          if (row.status === 'PENDING_RECONCILIATION' || row.status === 'UNKNOWN') {
            return {
              isDuplicate: true,
              status: 'PENDING_RECONCILIATION',
              response: row.response,
              error: 'RECONCILIATION_IN_PROGRESS: Execution attempt is awaiting reconciliation with broker. Do not submit duplicate orders.',
            };
          }
          if (row.status === 'PENDING' || row.status === 'IN_PROGRESS') {
            const startTime = Date.now();
            while (Date.now() - startTime < 2000) {
              await new Promise(resolve => setTimeout(resolve, 20));
              const pollRes = await postgresBridge.query(
                'SELECT status, response, request_hash FROM idempotency_keys WHERE key = $1',
                [key]
              );
              if (pollRes.rows.length > 0) {
                const pRow = pollRes.rows[0];
                if (pRow.status === 'COMPLETED' || pRow.status === 'SUCCEEDED') {
                  return { isDuplicate: true, status: 'COMPLETED', response: pRow.response };
                }
                if (pRow.status === 'PENDING_RECONCILIATION' || pRow.status === 'UNKNOWN') {
                  return {
                    isDuplicate: true,
                    status: 'PENDING_RECONCILIATION',
                    response: pRow.response,
                    error: 'RECONCILIATION_IN_PROGRESS: Execution attempt is awaiting reconciliation with broker.',
                  };
                }
                if (pRow.status === 'FAILED') {
                  return { isDuplicate: true, status: 'FAILED', error: pRow.response?.error || 'Operation failed' };
                }
              }
            }
            return { isDuplicate: true, status: 'PENDING', error: 'CONCURRENT_REQUEST_IN_PROGRESS: Operation already in progress.' };
          }
        }
        // Reserve new key atomically with 5 minute expiration and request hash
        const insertRes: QueryResult = await postgresBridge.query(
          `INSERT INTO idempotency_keys (key, user_id, account_id, operation, request_hash, status, expires_at)
           VALUES ($1, $2, $3, $4, $5, 'PENDING', NOW() + INTERVAL '5 minutes')
           ON CONFLICT (key) DO NOTHING
           RETURNING key`,
          [key, userId || null, accountId || null, operation, reqHash || null]
        );
        if (insertRes.rows.length === 0) {
          // Another instance won the race right before insert; re-check authoritative row
          const conflictRes = await postgresBridge.query(
            'SELECT status, response, request_hash FROM idempotency_keys WHERE key = $1',
            [key]
          );
          const cRow = conflictRes.rows[0];
          if (cRow) {
            if (reqHash && cRow.request_hash && cRow.request_hash !== reqHash) {
              return {
                isDuplicate: true,
                status: 'FAILED',
                error: 'IDEMPOTENCY_CONFLICT: Idempotency key was already reserved with a different request payload.',
              };
            }
            if (cRow.status === 'COMPLETED' || cRow.status === 'SUCCEEDED') {
              return { isDuplicate: true, status: 'COMPLETED', response: cRow.response };
            }
            if (cRow.status === 'PENDING_RECONCILIATION' || cRow.status === 'UNKNOWN') {
              return {
                isDuplicate: true,
                status: 'PENDING_RECONCILIATION',
                response: cRow.response,
                error: 'RECONCILIATION_IN_PROGRESS: Execution attempt is awaiting reconciliation with broker.',
              };
            }
            return {
              isDuplicate: true,
              status: 'PENDING',
              error: 'CONCURRENT_REQUEST_IN_PROGRESS: Operation already in progress on another instance.',
            };
          }
        }
        return { isDuplicate: false };
      } catch (err: any) {
        if (isProduction()) {
          throw new Error(`DATABASE_UNAVAILABLE: Idempotency check failed in production: ${err.message}`);
        }
      }
    }

    // In-memory fallback for non-Postgres development / tests
    const cached = this.inMemoryCache.get(key);
    if (cached && Date.now() - cached.timestamp < 300000) {
      if (reqHash && cached.requestHash && cached.requestHash !== reqHash) {
        return {
          isDuplicate: true,
          status: 'FAILED',
          error: 'IDEMPOTENCY_CONFLICT: Idempotency key was previously used with a different request payload.',
        };
      }
      if (cached.status === 'PENDING') {
        const startTime = Date.now();
        while (Date.now() - startTime < 2000) {
          await new Promise(resolve => setTimeout(resolve, 10));
          const current = this.inMemoryCache.get(key);
          if (current && (current.status === 'COMPLETED' as any)) {
            return { isDuplicate: true, status: 'COMPLETED', response: current.response };
          }
          if (current && (current.status === 'PENDING_RECONCILIATION' as any)) {
            return {
              isDuplicate: true,
              status: 'PENDING_RECONCILIATION',
              response: current.response,
              error: 'RECONCILIATION_IN_PROGRESS: Execution attempt is awaiting reconciliation.',
            };
          }
          if (current && current.status === 'FAILED') {
            return { isDuplicate: true, status: 'FAILED', error: current.response?.error || 'Operation failed' };
          }
        }
        return { isDuplicate: true, status: 'PENDING', error: 'CONCURRENT_REQUEST_IN_PROGRESS: Operation already in progress.' };
      }
      if (cached.status === 'COMPLETED' as any) {
        return { isDuplicate: true, status: 'COMPLETED', response: cached.response };
      }
      if (cached.status === 'PENDING_RECONCILIATION' as any) {
        return {
          isDuplicate: true,
          status: 'PENDING_RECONCILIATION',
          response: cached.response,
          error: 'RECONCILIATION_IN_PROGRESS: Execution attempt is awaiting reconciliation.',
        };
      }
    }

    this.inMemoryCache.set(key, { status: 'PENDING', requestHash: reqHash, timestamp: Date.now() });
    return { isDuplicate: false };
  }

  public async complete(key: string, response: any): Promise<void> {
    if (!key) return;

    if (postgresBridge.isPostgresActive()) {
      try {
        await postgresBridge.query(
          'UPDATE idempotency_keys SET status = $1, response = $2 WHERE key = $3',
          ['COMPLETED', JSON.stringify(response), key]
        );
      } catch (err: any) {
        console.warn('[PostgreSQL IdempotencyRepository] complete update failed:', err);
      }
    }

    const existing = this.inMemoryCache.get(key);
    this.inMemoryCache.set(key, {
      status: 'COMPLETED',
      requestHash: existing?.requestHash,
      response,
      timestamp: Date.now(),
    });
  }

  public async markPendingReconciliation(key: string, data: any): Promise<void> {
    if (!key) return;

    if (postgresBridge.isPostgresActive()) {
      try {
        await postgresBridge.query(
          'UPDATE idempotency_keys SET status = $1, response = $2 WHERE key = $3',
          ['PENDING_RECONCILIATION', JSON.stringify(data), key]
        );
      } catch (err: any) {
        console.warn('[PostgreSQL IdempotencyRepository] reconciliation status update failed:', err);
      }
    }

    const existing = this.inMemoryCache.get(key);
    this.inMemoryCache.set(key, {
      status: 'PENDING_RECONCILIATION' as any,
      requestHash: existing?.requestHash,
      response: data,
      timestamp: Date.now(),
    });
  }

  public async fail(key: string, error: any): Promise<void> {
    if (!key) return;

    if (postgresBridge.isPostgresActive()) {
      try {
        await postgresBridge.query(
          'UPDATE idempotency_keys SET status = $1, response = $2 WHERE key = $3',
          ['FAILED', JSON.stringify({ error: error?.message || error }), key]
        );
      } catch (err: any) {
        console.warn('[PostgreSQL IdempotencyRepository] fail update failed:', err);
      }
    }

    const existing = this.inMemoryCache.get(key);
    this.inMemoryCache.set(key, {
      status: 'FAILED',
      requestHash: existing?.requestHash,
      response: { error },
      timestamp: Date.now(),
    });
  }
}

export class InstitutionalExecutionAttemptRepository {
  public async createAttempt(attempt: {
    orderId: string;
    idempotencyKey: string;
    userId?: string;
    accountId: string;
    symbol: string;
    side: 'BUY' | 'SELL';
    lots: number;
    status?: string;
  }): Promise<string | null> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const orderUuid = isValidUuid(attempt.orderId) ? attempt.orderId : crypto.randomUUID();
        const userUuid = isValidUuid(attempt.userId) ? attempt.userId : null;
        const res = await postgresBridge.query(
          `INSERT INTO execution_attempts (
            order_id, idempotency_key, user_id, account_id, symbol, side, lots, status, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
          RETURNING id`,
          [
            orderUuid,
            attempt.idempotencyKey,
            userUuid,
            attempt.accountId,
            attempt.symbol,
            attempt.side,
            attempt.lots,
            attempt.status || 'SUBMITTING',
          ]
        );
        return res.rows[0]?.id || null;
      } catch (err: any) {
        console.warn('[ExecutionAttemptRepository] Failed to insert execution attempt:', err);
      }
    }
    return null;
  }

  public async updateAttempt(
    attemptId: string,
    statusOrPatch: string | { status: string; brokerOrderId?: string; errorMessage?: string },
    brokerOrderId?: string,
    errorMessage?: string
  ): Promise<void> {
    const resolvedStatus = typeof statusOrPatch === 'string' ? statusOrPatch : statusOrPatch.status;
    const resolvedBrokerId = typeof statusOrPatch === 'string' ? brokerOrderId : statusOrPatch.brokerOrderId;
    const resolvedError = typeof statusOrPatch === 'string' ? errorMessage : statusOrPatch.errorMessage;
    if (postgresBridge.isPostgresActive() && attemptId) {
      try {
        await postgresBridge.query(
          `UPDATE execution_attempts
           SET status = $1, broker_order_id = $2, error_message = $3, updated_at = NOW()
           WHERE id = $4`,
          [resolvedStatus, resolvedBrokerId || null, resolvedError || null, attemptId]
        );
      } catch (err: any) {
        console.warn('[ExecutionAttemptRepository] Failed to update execution attempt:', err);
      }
    }
  }
}

export const userRepository = new InstitutionalUserRepository();
export const positionRepository = new InstitutionalPositionRepository();
export const tradeJournalRepository = new InstitutionalTradeJournalRepository();
export const tradingAccountRepository = new InstitutionalTradingAccountRepository();
export const auditLogRepository = new InstitutionalAuditLogRepository();
export const riskPolicyRepository = new InstitutionalRiskPolicyRepository();
export const idempotencyRepository = new InstitutionalIdempotencyRepository();
export const executionAttemptRepository = new InstitutionalExecutionAttemptRepository();

