/**
 * Automated Payment Reconciliation Engine & Background Worker
 * Scans open orders, tracks on-chain confirmation progress, handles late/underpaid/overpaid transactions,
 * and maintains continuous audit integrity.
 */

import { paymentDb } from './db';
import { VerificationEngine } from './verificationEngine';
import { SubscriptionService } from './subscriptionService';
import { POLLING_INTERVAL_MS } from './config';

export class ReconciliationEngine {
  private static isRunning = false;
  private static workerIntervalId: NodeJS.Timeout | null = null;

  /**
   * Start the continuous background polling reconciliation worker
   */
  public static startWorker() {
    if (this.workerIntervalId) return;

    console.log(`[ReconciliationEngine] Background worker initialized. Sweep interval: ${POLLING_INTERVAL_MS / 1000}s`);

    // Run first sweep after 3 seconds
    setTimeout(() => {
      this.runReconciliationCycle().catch(err => console.error('[ReconciliationEngine] Error in initial cycle:', err));
    }, 3000);

    // Schedule recurring interval
    this.workerIntervalId = setInterval(() => {
      this.runReconciliationCycle().catch(err => console.error('[ReconciliationEngine] Error in sweep cycle:', err));
    }, POLLING_INTERVAL_MS);
  }

  public static stopWorker() {
    if (this.workerIntervalId) {
      clearInterval(this.workerIntervalId);
      this.workerIntervalId = null;
    }
  }

  /**
   * Execute a full reconciliation cycle across all active orders
   */
  public static async runReconciliationCycle(): Promise<{
    processedCount: number;
    confirmedCount: number;
    expiredCount: number;
    manualReviewCount: number;
    errors: string[];
  }> {
    if (this.isRunning) {
      return { processedCount: 0, confirmedCount: 0, expiredCount: 0, manualReviewCount: 0, errors: ['Cycle already in progress'] };
    }

    this.isRunning = true;
    const errors: string[] = [];
    let processedCount = 0;
    let confirmedCount = 0;
    let expiredCount = 0;
    let manualReviewCount = 0;

    try {
      const now = Date.now();
      const allOrders = paymentDb.listOrders();

      // 1. Filter orders that require reconciliation (PENDING, DETECTED, VERIFYING, MANUAL_REVIEW)
      const openOrders = allOrders.filter(
        o => o.status === 'PENDING' || o.status === 'DETECTED' || o.status === 'VERIFYING'
      );

      for (const order of openOrders) {
        processedCount++;

        try {
          // Check 1: Expiration check for PENDING orders without a txHash
          if (order.status === 'PENDING' && !order.txHash && now > order.expiresAt) {
            paymentDb.updateOrder(
              order.orderId,
              { status: 'EXPIRED' },
              `Order expired automatically after 60-minute window without detected blockchain transaction.`
            );
            expiredCount++;
            continue;
          }

          // Check 2: If order has a txHash, perform full blockchain verification
          if (order.txHash) {
            const verification = await VerificationEngine.verifyOrder(order, order.txHash);

            if (verification.status === 'PAID') {
              // Mark paid and activate VIP
              const updatedOrder = paymentDb.updateOrder(
                order.orderId,
                {
                  status: 'PAID',
                  paidAt: now,
                  confirmations: verification.confirmations,
                  receivedAmount: verification.receivedAmount,
                  receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
                  blockNumber: verification.blockNumber,
                  reconciliationNotes: verification.reason,
                },
                `Reconciliation confirmed payment on ${order.network}. Confirmations: ${verification.confirmations}/${verification.requiredConfirmations}`
              );

              SubscriptionService.activateVipForOrder(updatedOrder);
              confirmedCount++;
            } else if (verification.status === 'VERIFYING') {
              paymentDb.updateOrder(
                order.orderId,
                {
                  status: 'VERIFYING',
                  confirmations: verification.confirmations,
                  receivedAmount: verification.receivedAmount,
                  receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
                  blockNumber: verification.blockNumber,
                  reconciliationNotes: verification.reason,
                },
                `Confirming blocks: ${verification.confirmations}/${verification.requiredConfirmations}`
              );
            } else if (verification.status === 'UNDERPAID' || verification.status === 'OVERPAID' || verification.status === 'MANUAL_REVIEW') {
              paymentDb.updateOrder(
                order.orderId,
                {
                  status: verification.status,
                  confirmations: verification.confirmations,
                  receivedAmount: verification.receivedAmount,
                  receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
                  reconciliationNotes: verification.reason,
                  metadata: {
                    ...order.metadata,
                    manualReviewReason: verification.reason,
                  },
                },
                verification.reason
              );
              manualReviewCount++;
            }
          }
        } catch (orderErr: any) {
          errors.push(`Order ${order.orderId}: ${orderErr.message || orderErr}`);
        }
      }
    } finally {
      this.isRunning = false;
    }

    return {
      processedCount,
      confirmedCount,
      expiredCount,
      manualReviewCount,
      errors,
    };
  }
}
