/**
 * Subscription & VIP Service
 * Strictly idempotent service to activate and extend user VIP memberships.
 * Guarantees zero duplicate activation from repeated webhooks or reconciliation runs.
 */

import { PaymentOrder } from './types';
import { SUBSCRIPTION_PLANS } from './config';
import { paymentDb, UserAccount } from './db';

export class SubscriptionService {
  /**
   * Idempotently activate VIP for a paid order
   */
  public static activateVipForOrder(order: PaymentOrder): {
    success: boolean;
    alreadyActivated: boolean;
    user: UserAccount | null;
    daysGranted: number;
    newExpiresAt: string;
  } {
    // 1. Idempotency Check: Was this order already activated?
    if (order.metadata?.vipActivated) {
      const user = paymentDb.getUser(order.userId) || paymentDb.getUser('usr_toan_quant') || paymentDb.getUser('usr_default');
      return {
        success: true,
        alreadyActivated: true,
        user,
        daysGranted: order.metadata.vipDaysGranted || 30,
        newExpiresAt: user?.vipExpiresAt || new Date().toISOString(),
      };
    }

    const plan = SUBSCRIPTION_PLANS[order.planId] || SUBSCRIPTION_PLANS.VIP_1_MONTH;
    const durationDays = plan.durationDays;
    const durationMs = durationDays * 24 * 60 * 60 * 1000;
    const now = Date.now();

    // 2. Fetch or create user record
    let user = paymentDb.getUser(order.userId);
    if (!user) {
      // Check fallback identifiers
      user = paymentDb.getUser('usr_toan_quant') || paymentDb.getUser('usr_default');
    }

    if (!user) {
      user = {
        id: order.userId || `usr_${now}`,
        email: order.userEmail || 'trader@forexai.terminal',
        name: 'VIP Quant Trader',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
        plan: order.planId,
        isVip: true,
        vipStartDate: new Date().toISOString(),
        vipExpiresAt: new Date(now + durationMs).toISOString(),
        registeredAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        isVerified: true,
      };
    } else {
      // If user is currently VIP with a future expiration, extend from the current expiration date
      const currentExpiryMs = user.vipExpiresAt ? new Date(user.vipExpiresAt).getTime() : 0;
      const baseTime = currentExpiryMs > now ? currentExpiryMs : now;
      const newExpiryMs = baseTime + durationMs;

      user = {
        ...user,
        isVip: true,
        plan: order.planId,
        vipExpiresAt: new Date(newExpiryMs).toISOString(),
      };
    }

    // Save updated user to DB
    paymentDb.upsertUser(user);

    // 3. Mark order as activated with audit metadata
    paymentDb.updateOrder(
      order.orderId,
      {
        metadata: {
          vipActivated: true,
          vipActivatedAt: now,
          vipDaysGranted: durationDays,
        },
      },
      `VIP activated for user ${user.id} (+${durationDays} days granted). New expiry: ${user.vipExpiresAt}`
    );

    // Also log in reconciliation ledger
    paymentDb.addReconciliationLog({
      id: `REC_ACT_${now}_${Math.floor(1000 + Math.random() * 9000)}`,
      orderId: order.orderId,
      txHash: order.txHash,
      action: 'VIP_SUBSCRIPTION_ACTIVATED',
      previousStatus: order.status,
      newStatus: order.status,
      reason: `VIP Plan "${plan.name}" successfully granted to ${user.email}. Expires on ${user.vipExpiresAt}.`,
      createdAt: now,
    });

    return {
      success: true,
      alreadyActivated: false,
      user,
      daysGranted: durationDays,
      newExpiresAt: user.vipExpiresAt,
    };
  }
}
