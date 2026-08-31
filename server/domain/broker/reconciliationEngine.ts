import { EventEmitter } from 'events';
import { brokerManager, BrokerAccountInfo, BrokerPosition } from './brokerAdapter';
import { tradingDb, StoredPosition } from '../../infrastructure/database/tradingDb';
import { pgStorage } from '../../infrastructure/database/pgAdapter';

export type ReconciliationStatus = 'IN_SYNC' | 'DEGRADED' | 'OUT_OF_SYNC' | 'ERROR';

export interface PositionMismatch {
  type: 'MISSING_IN_BROKER' | 'GHOST_ON_BROKER' | 'LOT_MISMATCH' | 'SIDE_MISMATCH' | 'PRICE_DISCREPANCY';
  positionId?: string;
  brokerPositionId?: string;
  symbol: string;
  internalValue: any;
  brokerValue: any;
  severity: 'WARNING' | 'CRITICAL';
  description: string;
}

export interface AccountReconciliationReport {
  accountId: string;
  brokerId: string;
  timestamp: number;
  status: ReconciliationStatus;
  balanceDiscrepancy: number; // brokerBalance - internalBalance
  equityDiscrepancy: number;
  internalBalance: number;
  brokerBalance: number;
  internalEquity: number;
  brokerEquity: number;
  internalPositionCount: number;
  brokerPositionCount: number;
  mismatches: PositionMismatch[];
  safetyLockEngaged: boolean;
  resolutionActionTaken?: string;
}

export class BrokerReconciliationEngine extends EventEmitter {
  private lastReports = new Map<string, AccountReconciliationReport>();
  private lockedAccounts = new Set<string>();
  private discrepancyThresholdUsd = 0.05;
  private isRunning = false;
  private intervalTimer: NodeJS.Timeout | null = null;

  constructor() {
    super();
    this.startPeriodicReconciliation(30000); // Check every 30 seconds
  }

  public startPeriodicReconciliation(intervalMs: number = 30000) {
    if (this.isRunning) return;
    this.isRunning = true;
    this.intervalTimer = setInterval(async () => {
      try {
        await this.reconcileAllAccounts();
      } catch (err) {
        console.error('[ReconciliationEngine] Periodic reconciliation error:', err);
      }
    }, intervalMs);
  }

  public stopPeriodicReconciliation() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    this.isRunning = false;
  }

  /**
   * Check if an account is locked due to state desynchronization
   */
  public isAccountLocked(accountId: string): boolean {
    return this.lockedAccounts.has(accountId);
  }

  /**
   * Explicitly lock account due to safety desynchronization or emergency drill
   */
  public lockAccount(accountId: string, reason: string = 'Safety Lock Engaged'): void {
    this.lockedAccounts.add(accountId);
    tradingDb.addAuditLog(
      `[Reconciliation] Tài khoản ${accountId} đã bị khóa an toàn: ${reason}`,
      'critical'
    );
    this.emit('account_locked', { accountId, reason, timestamp: Date.now() });
  }

  /**
   * Schedule reconciliation for an account when an ambiguous order state is detected
   */
  public scheduleReconciliation(accountId: string, orderId?: string): void {
    tradingDb.addAuditLog(
      `[Reconciliation] Lên lịch đối soát trạng thái broker cho tài khoản ${accountId}${orderId ? ` (Lệnh: ${orderId})` : ''}`,
      'warning'
    );
    setTimeout(async () => {
      try {
        const conns = brokerManager.getConnections();
        const target = conns.find(c => c.accountNumber === accountId || c.accountInfo?.accountId === accountId);
        if (target) {
          await this.reconcileAccount(accountId, target.id);
        }
      } catch (err) {
        console.warn(`[ReconciliationEngine] Scheduled reconciliation failed for ${accountId}:`, err);
      }
    }, 1000);
  }

  /**
   * Unlock account after manual resolution
   */
  public unlockAccount(accountId: string, adminReason: string = 'Manual Unlock by Admin'): boolean {
    if (this.lockedAccounts.has(accountId)) {
      this.lockedAccounts.delete(accountId);
      tradingDb.addAuditLog(
        `[Reconciliation] Tài khoản ${accountId} đã được mở khóa an toàn bởi Admin: ${adminReason}`,
        'warning'
      );
      this.emit('account_unlocked', { accountId, reason: adminReason, timestamp: Date.now() });
      return true;
    }
    return false;
  }

  /**
   * Reconcile all connected broker accounts
   */
  public async reconcileAllAccounts(): Promise<AccountReconciliationReport[]> {
    const connections = brokerManager.getConnections();
    const reports: AccountReconciliationReport[] = [];

    for (const conn of connections) {
      if (conn.status === 'CONNECTED' && conn.accountInfo) {
        const report = await this.reconcileAccount(conn.accountInfo.accountId, conn.id);
        reports.push(report);
      }
    }

    return reports;
  }

  /**
   * Perform comprehensive reconciliation for a single account
   */
  public async reconcileAccount(accountId: string, brokerId: string): Promise<AccountReconciliationReport> {
    const mismatches: PositionMismatch[] = [];
    const now = Date.now();

    // 1. Fetch live broker data
    const brokerAccount = brokerManager.getAccount(accountId);
    const brokerPositions = brokerManager.getPositions(accountId);

    // 2. Fetch internal DB data
    const internalAccount = tradingDb.getAccount();
    const internalPositions = tradingDb.getOpenPositions().filter(p => {
      return !p.accountId || p.accountId === accountId || accountId.includes('DEMO');
    });

    if (!brokerAccount) {
      const errorReport: AccountReconciliationReport = {
        accountId,
        brokerId,
        timestamp: now,
        status: 'ERROR',
        balanceDiscrepancy: 0,
        equityDiscrepancy: 0,
        internalBalance: internalAccount.balance,
        brokerBalance: 0,
        internalEquity: internalAccount.equity,
        brokerEquity: 0,
        internalPositionCount: internalPositions.length,
        brokerPositionCount: 0,
        mismatches: [{
          type: 'MISSING_IN_BROKER',
          symbol: 'ALL',
          internalValue: 'CONNECTED',
          brokerValue: 'NOT_FOUND',
          severity: 'CRITICAL',
          description: `Broker account ${accountId} could not be resolved from active broker connection.`,
        }],
        safetyLockEngaged: false,
      };
      this.lastReports.set(accountId, errorReport);
      return errorReport;
    }

    // 3. Balance & Equity Discrepancy Checks
    const balanceDiff = parseFloat((brokerAccount.balance - internalAccount.balance).toFixed(2));
    const equityDiff = parseFloat((brokerAccount.equity - internalAccount.equity).toFixed(2));

    if (Math.abs(balanceDiff) > this.discrepancyThresholdUsd) {
      mismatches.push({
        type: 'PRICE_DISCREPANCY',
        symbol: 'USD',
        internalValue: internalAccount.balance,
        brokerValue: brokerAccount.balance,
        severity: Math.abs(balanceDiff) > 10.0 ? 'CRITICAL' : 'WARNING',
        description: `Balance discrepancy detected: Internal $${internalAccount.balance} vs Broker $${brokerAccount.balance} (Delta: $${balanceDiff})`,
      });
    }

    // 4. Match Internal Positions to Broker Positions
    const brokerPosMap = new Map<string, BrokerPosition>();
    brokerPositions.forEach(bp => {
      brokerPosMap.set(bp.id, bp);
      if (bp.symbol) {
        brokerPosMap.set(`${bp.symbol}-${bp.side}-${bp.lots}`, bp);
      }
    });

    for (const ip of internalPositions) {
      const directMatch = brokerPosMap.get(ip.id) || brokerPosMap.get(`${ip.symbol}-${ip.type}-${ip.lots}`);
      if (!directMatch) {
        mismatches.push({
          type: 'MISSING_IN_BROKER',
          positionId: ip.id,
          symbol: ip.symbol,
          internalValue: `${ip.type} ${ip.lots} lots @ ${ip.openPrice}`,
          brokerValue: 'NONE',
          severity: 'CRITICAL',
          description: `Position ${ip.id} (${ip.symbol} ${ip.lots} lots) exists in internal DB but was not acknowledged by broker.`,
        });
      } else {
        if (Math.abs(directMatch.lots - ip.lots) > 0.001) {
          mismatches.push({
            type: 'LOT_MISMATCH',
            positionId: ip.id,
            brokerPositionId: directMatch.id,
            symbol: ip.symbol,
            internalValue: ip.lots,
            brokerValue: directMatch.lots,
            severity: 'CRITICAL',
            description: `Lot size mismatch for ${ip.symbol}: DB=${ip.lots} vs Broker=${directMatch.lots}`,
          });
        }
      }
    }

    // 5. Check for Ghost Positions on Broker (exists on broker but missing in DB)
    const internalPosIdSet = new Set(internalPositions.map(p => p.id));
    for (const bp of brokerPositions) {
      const hasMatch = internalPosIdSet.has(bp.id) || internalPositions.some(p => p.symbol === bp.symbol && p.type === bp.side && Math.abs(p.lots - bp.lots) < 0.001);
      if (!hasMatch) {
        mismatches.push({
          type: 'GHOST_ON_BROKER',
          brokerPositionId: bp.id,
          symbol: bp.symbol,
          internalValue: 'NONE',
          brokerValue: `${bp.side} ${bp.lots} lots @ ${bp.openPrice}`,
          severity: 'CRITICAL',
          description: `Ghost position detected on broker: ${bp.symbol} ${bp.side} ${bp.lots} lots (ID: ${bp.id}) with no internal database record.`,
        });
      }
    }

    // 6. Determine Status & Safety Lock Engagement
    const hasCritical = mismatches.some(m => m.severity === 'CRITICAL');
    const status: ReconciliationStatus = mismatches.length === 0
      ? 'IN_SYNC'
      : hasCritical
        ? 'OUT_OF_SYNC'
        : 'DEGRADED';

    let safetyLockEngaged = false;
    if (status === 'OUT_OF_SYNC') {
      this.lockedAccounts.add(accountId);
      safetyLockEngaged = true;

      tradingDb.addAuditLog(
        `[RECONCILIATION CRITICAL] Phát hiện bất đồng bộ trạng thái tài khoản ${accountId}. Đã kích hoạt chốt khóa an toàn (Safety Lock). Mismatches: ${mismatches.length}`,
        'critical'
      );
      this.emit('reconciliation_out_of_sync', { accountId, mismatches, timestamp: now });
    } else if (status === 'IN_SYNC' && this.lockedAccounts.has(accountId)) {
      this.lockedAccounts.delete(accountId);
    }

    const report: AccountReconciliationReport = {
      accountId,
      brokerId,
      timestamp: now,
      status,
      balanceDiscrepancy: balanceDiff,
      equityDiscrepancy: equityDiff,
      internalBalance: internalAccount.balance,
      brokerBalance: brokerAccount.balance,
      internalEquity: internalAccount.equity,
      brokerEquity: brokerAccount.equity,
      internalPositionCount: internalPositions.length,
      brokerPositionCount: brokerPositions.length,
      mismatches,
      safetyLockEngaged,
    };

    this.lastReports.set(accountId, report);
    this.emit('reconciliation_completed', report);
    return report;
  }

  /**
   * Get latest reconciliation report for an account
   */
  public getLatestReport(accountId: string): AccountReconciliationReport | undefined {
    return this.lastReports.get(accountId);
  }

  /**
   * Get all latest reconciliation reports
   */
  public getAllReports(): AccountReconciliationReport[] {
    return Array.from(this.lastReports.values());
  }
}

export const brokerReconciliationEngine = new BrokerReconciliationEngine();
