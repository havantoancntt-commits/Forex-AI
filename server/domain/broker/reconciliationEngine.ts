import { EventEmitter } from 'events';
import { brokerManager, BrokerPosition } from './brokerAdapter';
import { tradingDb } from '../../infrastructure/database/tradingDb';

export type ReconciliationStatus = 'IN_SYNC' | 'DEGRADED' | 'OUT_OF_SYNC' | 'ERROR';

export type ReconciliationErrorCode =
  | 'BALANCE_DRIFT'
  | 'EQUITY_DRIFT'
  | 'MISSING_IN_BROKER'
  | 'GHOST_ON_BROKER'
  | 'LOT_MISMATCH'
  | 'ORPHAN_PENDING_ORDER'
  | 'BROKER_UNREACHABLE';

export interface PositionMismatch {
  type: 'MISSING_IN_BROKER' | 'GHOST_ON_BROKER' | 'LOT_MISMATCH' | 'SIDE_MISMATCH' | 'PRICE_DISCREPANCY' | 'ORDER_DISCREPANCY';
  code?: ReconciliationErrorCode;
  positionId?: string;
  brokerPositionId?: string;
  orderId?: string;
  symbol: string;
  internalValue: any;
  brokerValue: any;
  severity: 'WARNING' | 'CRITICAL';
  description: string;
}

export interface PendingOrderInspectItem {
  orderId: string;
  idempotencyKey?: string;
  accountId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  brokerOrderId?: string;
  executionStatus: string;
}

export interface OrderReconciliationInspector {
  getPendingOrdersForAccount(accountId: string): PendingOrderInspectItem[];
}

export interface AccountReconciliationReport {
  accountId: string;
  brokerId: string;
  timestamp: number;
  status: ReconciliationStatus;
  balanceDiscrepancy: number;
  equityDiscrepancy: number;
  internalBalance: number;
  brokerBalance: number;
  internalEquity: number;
  brokerEquity: number;
  internalPositionCount: number;
  brokerPositionCount: number;
  pendingOrdersCount: number;
  errorCodes: ReconciliationErrorCode[];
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
  private lastReconciliationAt = 0;
  private orderInspector: OrderReconciliationInspector | null = null;

  constructor() {
    super();
    if (!process.env.VITEST) {
      this.startPeriodicReconciliation(30000);
    }
  }

  public registerOrderInspector(inspector: OrderReconciliationInspector): void {
    this.orderInspector = inspector;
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
    this.intervalTimer.unref?.();
  }

  public stopPeriodicReconciliation() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    this.isRunning = false;
  }

  public isAccountLocked(accountId: string): boolean {
    return this.lockedAccounts.has(accountId);
  }

  public lockAccount(accountId: string, reason: string = 'Safety Lock Engaged'): void {
    this.lockedAccounts.add(accountId);
    tradingDb.addAuditLog(
      `[Reconciliation] Tài khoản ${accountId} đã bị khóa an toàn: ${reason}`,
      'critical'
    );
    this.emit('account_locked', { accountId, reason, timestamp: Date.now() });
  }

  public scheduleReconciliation(accountId: string, orderId?: string): void {
    tradingDb.addAuditLog(
      `[Reconciliation] Lên lịch đối soát trạng thái broker cho tài khoản ${accountId}${orderId ? ` (Lệnh: ${orderId})` : ''}`,
      'warning'
    );
    const t = setTimeout(async () => {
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
    t.unref?.();
  }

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

  public async reconcileAllAccounts(userId?: string): Promise<AccountReconciliationReport[]> {
    const connections = brokerManager.getConnections(userId);
    const reports: AccountReconciliationReport[] = [];

    for (const conn of connections) {
      if (conn.status === 'CONNECTED' && conn.accountInfo) {
        const report = await this.reconcileAccount(conn.accountInfo.accountId, conn.id);
        reports.push(report);
      }
    }

    return reports;
  }

  public async reconcileAccount(accountId: string, brokerId: string): Promise<AccountReconciliationReport> {
    const mismatches: PositionMismatch[] = [];
    const errorCodeSet = new Set<ReconciliationErrorCode>();
    const now = Date.now();
    this.lastReconciliationAt = now;

    // 1. Fetch broker account, positions, and orders
    const brokerAccount = brokerManager.getAccount(accountId);
    const brokerPositions = brokerManager.getPositions(accountId);
    const brokerOrders = await brokerManager.getOrders(accountId).catch(() => []);
    const pendingInternalOrders = this.orderInspector?.getPendingOrdersForAccount(accountId) || [];

    // 2. Fetch internal DB data strictly scoped to target accountId
    const internalAccount = tradingDb.getAccount(undefined, accountId);
    const internalPositions = tradingDb.getOpenPositions().filter(p => {
      return p.accountId === accountId || (!p.accountId && accountId === 'ACC-LOCAL-TEST');
    });

    if (!brokerAccount) {
      errorCodeSet.add('BROKER_UNREACHABLE');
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
        pendingOrdersCount: pendingInternalOrders.length,
        errorCodes: Array.from(errorCodeSet),
        mismatches: [{
          type: 'MISSING_IN_BROKER',
          code: 'BROKER_UNREACHABLE',
          symbol: 'ALL',
          internalValue: 'CONNECTED',
          brokerValue: 'NOT_FOUND',
          severity: 'CRITICAL',
          description: `Broker account ${accountId} could not be resolved from active broker connection.`,
        }],
        safetyLockEngaged: this.lockedAccounts.has(accountId),
      };
      this.lastReports.set(accountId, errorReport);
      return errorReport;
    }

    // 3. Balance & Equity Discrepancy Checks
    const balanceDiff = parseFloat((brokerAccount.balance - internalAccount.balance).toFixed(2));
    const equityDiff = parseFloat((brokerAccount.equity - internalAccount.equity).toFixed(2));

    if (Math.abs(balanceDiff) > this.discrepancyThresholdUsd) {
      errorCodeSet.add('BALANCE_DRIFT');
      mismatches.push({
        type: 'PRICE_DISCREPANCY',
        code: 'BALANCE_DRIFT',
        symbol: 'USD',
        internalValue: internalAccount.balance,
        brokerValue: brokerAccount.balance,
        severity: Math.abs(balanceDiff) > 10.0 ? 'CRITICAL' : 'WARNING',
        description: `Balance discrepancy detected: Internal $${internalAccount.balance} vs Broker $${brokerAccount.balance} (Delta: $${balanceDiff})`,
      });
    }

    if (Math.abs(equityDiff) > 1.0 && Math.abs(equityDiff - balanceDiff) > 1.0) {
      errorCodeSet.add('EQUITY_DRIFT');
      mismatches.push({
        type: 'PRICE_DISCREPANCY',
        code: 'EQUITY_DRIFT',
        symbol: 'USD',
        internalValue: internalAccount.equity,
        brokerValue: brokerAccount.equity,
        severity: Math.abs(equityDiff) > 25.0 ? 'CRITICAL' : 'WARNING',
        description: `Equity discrepancy detected: Internal $${internalAccount.equity} vs Broker $${brokerAccount.equity} (Delta: $${equityDiff})`,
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
        errorCodeSet.add('MISSING_IN_BROKER');
        mismatches.push({
          type: 'MISSING_IN_BROKER',
          code: 'MISSING_IN_BROKER',
          positionId: ip.id,
          symbol: ip.symbol,
          internalValue: `${ip.type} ${ip.lots} lots @ ${ip.openPrice}`,
          brokerValue: 'NONE',
          severity: 'CRITICAL',
          description: `Position ${ip.id} (${ip.symbol} ${ip.lots} lots) exists in internal DB but was not acknowledged by broker.`,
        });
      } else if (Math.abs(directMatch.lots - ip.lots) > 0.001) {
        errorCodeSet.add('LOT_MISMATCH');
        mismatches.push({
          type: 'LOT_MISMATCH',
          code: 'LOT_MISMATCH',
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

    // 5. Check for Ghost Positions on Broker
    const internalPosIdSet = new Set(internalPositions.map(p => p.id));
    for (const bp of brokerPositions) {
      const hasMatch =
        internalPosIdSet.has(bp.id) ||
        internalPositions.some(p => p.symbol === bp.symbol && p.type === bp.side && Math.abs(p.lots - bp.lots) < 0.001);
      if (!hasMatch) {
        errorCodeSet.add('GHOST_ON_BROKER');
        mismatches.push({
          type: 'GHOST_ON_BROKER',
          code: 'GHOST_ON_BROKER',
          brokerPositionId: bp.id,
          symbol: bp.symbol,
          internalValue: 'NONE',
          brokerValue: `${bp.side} ${bp.lots} lots @ ${bp.openPrice}`,
          severity: 'CRITICAL',
          description: `Ghost position detected on broker: ${bp.symbol} ${bp.side} ${bp.lots} lots (ID: ${bp.id}) with no internal database record.`,
        });
      }
    }

    // 6. Reconcile Pending/Unknown Internal Orders against Broker Orders
    for (const po of pendingInternalOrders) {
      const matchedBrokerOrder = brokerOrders.find(
        bo =>
          (po.brokerOrderId && bo.brokerOrderId === po.brokerOrderId) ||
          (po.idempotencyKey && bo.clientOrderId === po.idempotencyKey)
      );
      if (!matchedBrokerOrder || matchedBrokerOrder.status !== 'FILLED') {
        errorCodeSet.add('ORPHAN_PENDING_ORDER');
        mismatches.push({
          type: 'ORDER_DISCREPANCY',
          code: 'ORPHAN_PENDING_ORDER',
          orderId: po.orderId,
          symbol: po.symbol,
          internalValue: po.executionStatus,
          brokerValue: matchedBrokerOrder ? matchedBrokerOrder.status : 'UNCONFIRMED_ON_BROKER',
          severity: 'CRITICAL',
          description: `Order ${po.orderId} (${po.symbol} ${po.side} ${po.lots}) remains in ${po.executionStatus} without confirmed broker settlement.`,
        });
      }
    }

    // 7. Determine Status & Safety Lock Engagement
    const hasCritical = mismatches.some(m => m.severity === 'CRITICAL');
    const status: ReconciliationStatus =
      mismatches.length === 0 ? 'IN_SYNC' : hasCritical ? 'OUT_OF_SYNC' : 'DEGRADED';

    let safetyLockEngaged = this.lockedAccounts.has(accountId);
    if (status === 'OUT_OF_SYNC') {
      this.lockedAccounts.add(accountId);
      safetyLockEngaged = true;

      tradingDb.addAuditLog(
        `[RECONCILIATION CRITICAL] Phát hiện bất đồng bộ trạng thái tài khoản ${accountId}. Đã kích hoạt chốt khóa an toàn (Safety Lock). ErrorCodes: ${Array.from(errorCodeSet).join(', ')}`,
        'critical'
      );
      this.emit('reconciliation_out_of_sync', { accountId, mismatches, errorCodes: Array.from(errorCodeSet), timestamp: now });
    } else if (status === 'IN_SYNC' && pendingInternalOrders.length === 0 && this.lockedAccounts.has(accountId)) {
      this.lockedAccounts.delete(accountId);
      safetyLockEngaged = false;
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
      pendingOrdersCount: pendingInternalOrders.length,
      errorCodes: Array.from(errorCodeSet),
      mismatches,
      safetyLockEngaged,
    };

    this.lastReports.set(accountId, report);
    this.emit('reconciliation_completed', report);
    return report;
  }

  public getLatestReport(accountId: string): AccountReconciliationReport | undefined {
    return this.lastReports.get(accountId);
  }

  public getAllReports(): AccountReconciliationReport[] {
    return Array.from(this.lastReports.values());
  }

  public getDiagnostics() {
    const reports = this.getAllReports();
    const errorCodes = Array.from(new Set(reports.flatMap(r => r.errorCodes || [])));
    const overallStatus: ReconciliationStatus =
      this.lockedAccounts.size > 0 || reports.some(r => r.status === 'OUT_OF_SYNC')
        ? 'OUT_OF_SYNC'
        : reports.some(r => r.status === 'ERROR')
        ? 'ERROR'
        : reports.some(r => r.status === 'DEGRADED')
        ? 'DEGRADED'
        : 'IN_SYNC';

    return {
      status: overallStatus,
      lastReconciliationAt: this.lastReconciliationAt,
      lockedAccounts: Array.from(this.lockedAccounts),
      lockedAccountsCount: this.lockedAccounts.size,
      errorCodes,
      totalReports: reports.length,
      latestReports: reports.map(r => ({
        accountId: r.accountId,
        status: r.status,
        timestamp: r.timestamp,
        balanceDiscrepancy: r.balanceDiscrepancy,
        equityDiscrepancy: r.equityDiscrepancy,
        pendingOrdersCount: r.pendingOrdersCount,
        mismatchCount: r.mismatches.length,
        errorCodes: r.errorCodes,
        safetyLockEngaged: r.safetyLockEngaged,
      })),
    };
  }
}

export const brokerReconciliationEngine = new BrokerReconciliationEngine();
