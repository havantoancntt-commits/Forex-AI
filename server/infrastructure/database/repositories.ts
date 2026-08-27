import { QueryResult } from 'pg';
import { postgresBridge } from './pgAdapter';
import { tradingDb, StoredPosition, JournalEntry, AccountState, RiskSettings, UserProfile } from './tradingDb';

export class InstitutionalUserRepository {
  public async findByEmail(email: string): Promise<UserProfile | null> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const res: QueryResult = await postgresBridge.query(
          'SELECT id, email, full_name as "fullName", password_hash as "passwordHash" FROM users WHERE email = $1 AND is_active = true',
          [email.toLowerCase().trim()]
        );
        if (res.rows.length > 0) {
          const row = res.rows[0];
          return {
            id: row.id,
            email: row.email,
            fullName: row.fullName,
            passwordHash: row.passwordHash,
            role: 'trader',
            vipTier: 'FREE',
            createdAt: Date.now(),
          };
        }
        return null;
      } catch (err) {
        console.warn('[PostgreSQL UserRepository] Query failed, falling back to storage:', err);
      }
    }
    return tradingDb.getUserByEmail(email);
  }

  public async findById(userId: string): Promise<UserProfile | null> {
    if (postgresBridge.isPostgresActive()) {
      try {
        const res: QueryResult = await postgresBridge.query(
          'SELECT id, email, full_name as "fullName", password_hash as "passwordHash" FROM users WHERE id = $1',
          [userId]
        );
        if (res.rows.length > 0) {
          const row = res.rows[0];
          return {
            id: row.id,
            email: row.email,
            fullName: row.fullName,
            passwordHash: row.passwordHash,
            role: 'trader',
            vipTier: 'FREE',
            createdAt: Date.now(),
          };
        }
        return null;
      } catch (err) {
        console.warn('[PostgreSQL UserRepository] findById failed:', err);
      }
    }
    return tradingDb.getUserById(userId);
  }
}

export class InstitutionalPositionRepository {
  public async getOpenPositions(userId?: string): Promise<StoredPosition[]> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const res: QueryResult = await postgresBridge.query(
          `SELECT id, symbol, side as "type", lots, open_price as "openPrice", current_price as "currentPrice",
                  stop_loss as "stopLoss", take_profit as "takeProfit", trailing_stop_active as "trailingStopActive",
                  trailing_stop_pips as "trailingStopPips", is_break_even as "isBreakEven",
                  EXTRACT(EPOCH FROM open_time)*1000 as "openTime", floating_pnl as "pnl",
                  pnl_pips as "pnlPips", commission, swap, strategy_name as "strategyName"
           FROM positions
           WHERE user_id = $1 AND status = 'OPEN'
           ORDER BY open_time DESC`,
          [userId]
        );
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
      } catch (err) {
        console.warn('[PostgreSQL PositionRepository] getOpenPositions query failed:', err);
      }
    }
    return tradingDb.getOpenPositions();
  }

  public async savePosition(pos: StoredPosition, userId = 'USR-DEFAULT-TRADER'): Promise<void> {
    if (postgresBridge.isPostgresActive()) {
      try {
        await postgresBridge.query(
          `INSERT INTO positions (
            id, user_id, symbol, side, lots, open_price, current_price,
            stop_loss, take_profit, trailing_stop_active, trailing_stop_pips,
            is_break_even, floating_pnl, pnl_pips, commission, swap, status, strategy_name, open_time
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'OPEN', $16, TO_TIMESTAMP($17 / 1000.0)
          ) ON CONFLICT (id) DO UPDATE SET
            current_price = EXCLUDED.current_price,
            floating_pnl = EXCLUDED.floating_pnl,
            pnl_pips = EXCLUDED.pnl_pips,
            stop_loss = EXCLUDED.stop_loss,
            take_profit = EXCLUDED.take_profit,
            is_break_even = EXCLUDED.is_break_even,
            updated_at = NOW()`,
          [
            userId,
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
      } catch (err) {
        console.warn('[PostgreSQL PositionRepository] savePosition failed:', err);
      }
    }
    tradingDb.addPosition(pos);
  }
}

export class InstitutionalTradeJournalRepository {
  public async getTrades(userId?: string): Promise<JournalEntry[]> {
    if (postgresBridge.isPostgresActive() && userId) {
      try {
        const res: QueryResult = await postgresBridge.query(
          `SELECT id, symbol, side as "type", entry_price as "entryPrice", exit_price as "exitPrice",
                  stop_loss as "stopLoss", take_profit as "takeProfit",
                  EXTRACT(EPOCH FROM open_time)*1000 as "openTime",
                  EXTRACT(EPOCH FROM close_time)*1000 as "closeTime",
                  duration_ms as "durationMs", lots, commission, swap,
                  gross_pnl as "grossPnl", net_pnl as "pnl", pnl_pips as "pnlPips",
                  pnl_percent as "pnlPercent", r_multiple as "rMultiple",
                  exit_reason as "exitReason", strategy_name as "strategyName",
                  market_regime as "marketRegime", ai_score as "aiTradeScore"
           FROM trades
           WHERE user_id = $1
           ORDER BY close_time DESC`,
          [userId]
        );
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
          aiTradeScore: Number(r.aiTradeScore || 85),
          aiReasoning: 'Institutional execution record',
          aiPostMortem: 'Trade archived into PostgreSQL database',
        }));
      } catch (err) {
        console.warn('[PostgreSQL TradeJournalRepository] getTrades query failed:', err);
      }
    }
    return tradingDb.getJournalLogs();
  }
}

export const userRepository = new InstitutionalUserRepository();
export const positionRepository = new InstitutionalPositionRepository();
export const tradeJournalRepository = new InstitutionalTradeJournalRepository();
