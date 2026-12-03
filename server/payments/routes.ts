/**
 * Express REST API Routes for Multi-Chain USDT Payments & Reconciliation Hub
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { paymentDb } from './db';
import { NETWORKS, SUBSCRIPTION_PLANS, ORDER_EXPIRATION_MS, getBlockchainWebhookSecret } from './config';
import { VerificationEngine } from './verificationEngine';
import { SubscriptionService } from './subscriptionService';
import { ReconciliationEngine } from './reconciliationEngine';
import { PaymentNetwork, PlanKey, PaymentOrder } from './types';
import { authenticateUser, requireRole, optionalAuth } from '../middleware/auth';

export const paymentRouter = Router();

// ============================================================================
// 1. PUBLIC CONFIGURATION ENDPOINTS
// ============================================================================

/**
 * GET /api/payments/networks
 * Returns supported networks, official contract addresses, and explorer endpoints
 */
paymentRouter.get('/networks', (req: Request, res: Response) => {
  res.json({
    success: true,
    networks: Object.values(NETWORKS),
  });
});

/**
 * GET /api/payments/plans
 * Returns official server-side VIP subscription plans and exact pricing
 */
paymentRouter.get('/plans', (req: Request, res: Response) => {
  res.json({
    success: true,
    plans: Object.values(SUBSCRIPTION_PLANS),
  });
});

// ============================================================================
// 2. ORDER CREATION & LIFECYCLE
// ============================================================================

/**
 * POST /api/payments/orders
 * Creates a new Payment Order.
 * Backend sets exact price and token contract — never trusts client input.
 * Strict Server Authority: userId and userEmail are derived exclusively from verified session.
 */
paymentRouter.post('/orders', authenticateUser, (req: Request, res: Response) => {
  try {
    const {
      planId = 'VIP_1_MONTH',
      network = 'BEP20',
    } = req.body;

    const authUser = (req as any).user;
    if (!authUser || !authUser.userId) {
      return res.status(401).json({ error: 'Unauthorized: Valid authenticated session required.' });
    }

    const effectiveUserId = authUser.userId;
    const effectiveEmail = authUser.email || 'trader@forexai.terminal';

    // Validate plan
    const plan = SUBSCRIPTION_PLANS[planId as PlanKey];
    if (!plan) {
      return res.status(400).json({ error: `Invalid planId: ${planId}` });
    }

    // Validate network
    const netConfig = NETWORKS[network as PaymentNetwork];
    if (!netConfig || !netConfig.enabled) {
      return res.status(400).json({ error: `Invalid or disabled network: ${network}` });
    }

    const now = Date.now();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderId = `ORD-USDT-${now.toString().slice(-6)}-${netConfig.networkId}-${randomSuffix}`;

    // Compute base units using token decimals
    const decimals = netConfig.decimals;
    const amountBaseUnits = (BigInt(plan.priceUsdt) * 10n ** BigInt(decimals)).toString();

    const order: PaymentOrder = {
      id: `ord_${now}_${randomSuffix}`,
      orderId,
      userId: effectiveUserId,
      userEmail: effectiveEmail,
      planId: plan.id,
      planName: plan.name,
      amount: plan.priceUsdt,
      amountBaseUnits,
      receivedAmount: 0,
      receivedAmountBaseUnits: '0',
      currency: 'USDT',
      network: netConfig.networkId,
      tokenContract: netConfig.tokenContract,
      receivingAddress: netConfig.receivingAddress,
      status: 'PENDING',
      expiresAt: now + ORDER_EXPIRATION_MS,
      createdAt: now,
      updatedAt: now,
      confirmations: 0,
      requiredConfirmations: netConfig.confirmationsRequired,
      metadata: {
        sourceIp: req.ip,
        userAgent: req.get('User-Agent') || 'unknown',
      },
    };

    const created = paymentDb.createOrder(order);

    res.status(201).json({
      success: true,
      order: created,
      networkConfig: netConfig,
      message: `Payment order ${orderId} created successfully. Please transfer ${plan.priceUsdt} USDT (${netConfig.networkId}) within 60 minutes.`,
    });
  } catch (err: any) {
    console.error('[PaymentRoutes] Error creating order:', err);
    res.status(500).json({ error: err.message || 'Failed to create payment order' });
  }
});

/**
 * GET /api/payments/my-orders
 * Fetches authenticated user's own payment orders (strict tenant isolation)
 */
paymentRouter.get('/my-orders', authenticateUser, (req: Request, res: Response) => {
  const authenticatedUser = (req as any).user;
  if (!authenticatedUser || !authenticatedUser.userId) {
    return res.status(401).json({ error: 'Unauthorized: Valid authenticated session required.' });
  }
  const orders = paymentDb.listOrders({ userId: authenticatedUser.userId, limit: 50 });
  res.json({
    success: true,
    total: orders.length,
    orders,
  });
});

/**
 * GET /api/payments/orders/:orderId
 * Fetches order details with strict ownership verification
 */
paymentRouter.get('/orders/:orderId', authenticateUser, (req: Request, res: Response) => {
  const { orderId } = req.params;
  const order = paymentDb.getOrder(orderId);

  if (!order) {
    return res.status(404).json({ error: `Order ${orderId} not found` });
  }

  const authenticatedUser = (req as any).user;
  if (authenticatedUser && authenticatedUser.role !== 'admin' && order.userId !== authenticatedUser.userId) {
    return res.status(403).json({ error: 'Unauthorized: Access to this order is restricted to the order owner.' });
  }

  const netConfig = NETWORKS[order.network];

  res.json({
    success: true,
    order,
    networkConfig: netConfig,
    isExpired: Date.now() > order.expiresAt,
  });
});

/**
 * GET /api/payments/orders/:orderId/status
 * High-speed real-time polling endpoint for frontend payment modal with ownership check
 */
paymentRouter.get('/orders/:orderId/status', authenticateUser, (req: Request, res: Response) => {
  const { orderId } = req.params;
  const order = paymentDb.getOrder(orderId);

  if (!order) {
    return res.status(404).json({ error: `Order ${orderId} not found` });
  }

  const authenticatedUser = (req as any).user;
  if (authenticatedUser && authenticatedUser.role !== 'admin' && order.userId !== authenticatedUser.userId) {
    return res.status(403).json({ error: 'Unauthorized: Access to this order status is restricted to the order owner.' });
  }

  const netConfig = NETWORKS[order.network];
  const isExpired = Date.now() > order.expiresAt;

  res.json({
    success: true,
    orderId: order.orderId,
    status: order.status,
    amount: order.amount,
    receivedAmount: order.receivedAmount,
    network: order.network,
    txHash: order.txHash,
    confirmations: order.confirmations,
    requiredConfirmations: order.requiredConfirmations,
    expiresAt: order.expiresAt,
    isExpired,
    paidAt: order.paidAt,
    explorerTxUrl: order.txHash ? `${netConfig.explorerTxUrl}${order.txHash}` : null,
  });
});

/**
 * POST /api/payments/orders/:orderId/notify-tx
 * Client submits transaction hash -> backend queries blockchain node immediately and validates
 */
paymentRouter.post('/orders/:orderId/notify-tx', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { orderId } = req.params;
    const { txHash, fromAddress } = req.body;

    if (!txHash || typeof txHash !== 'string' || !txHash.trim()) {
      return res.status(400).json({ error: 'Valid transaction hash (txHash) is required' });
    }

    const order = paymentDb.getOrder(orderId);
    if (!order) {
      return res.status(404).json({ error: `Order ${orderId} not found` });
    }

    const authenticatedUser = (req as any).user;
    if (authenticatedUser && authenticatedUser.role !== 'admin' && order.userId !== authenticatedUser.userId) {
      return res.status(403).json({ error: 'Unauthorized: Only the order owner can submit transaction proofs.' });
    }

    if (order.status === 'PAID') {
      return res.json({
        success: true,
        order,
        message: 'This order has already been fully paid and reconciled.',
      });
    }

    const cleanHash = txHash.trim();

    // 1. Update order with provided txHash and transition to DETECTED
    paymentDb.updateOrder(
      order.orderId,
      {
        txHash: cleanHash,
        fromAddress: fromAddress || order.fromAddress,
        status: 'DETECTED',
      },
      `Client notified transaction hash ${cleanHash}. Starting independent blockchain verification.`
    );

    // 2. Run Independent Verification Engine
    const verification = await VerificationEngine.verifyOrder(order, cleanHash);

    // 3. Process Verification Outcome
    if (verification.status === 'PAID') {
      const updatedOrder = paymentDb.updateOrder(
        order.orderId,
        {
          status: 'PAID',
          paidAt: Date.now(),
          confirmations: verification.confirmations,
          receivedAmount: verification.receivedAmount,
          receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
          blockNumber: verification.blockNumber,
          reconciliationNotes: verification.reason,
        },
        `Payment verified 100% on ${order.network}. Confirmations: ${verification.confirmations}/${verification.requiredConfirmations}`
      );

      // Idempotently activate VIP
      const activation = SubscriptionService.activateVipForOrder(updatedOrder);

      return res.json({
        success: true,
        status: 'PAID',
        order: updatedOrder,
        activation,
        message: `Xác thực blockchain thành công 100%! Gói VIP đã được kích hoạt/gia hạn thêm ${activation.daysGranted} ngày.`,
      });
    } else if (verification.status === 'VERIFYING') {
      const updatedOrder = paymentDb.updateOrder(
        order.orderId,
        {
          status: 'VERIFYING',
          confirmations: verification.confirmations,
          receivedAmount: verification.receivedAmount,
          receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
          blockNumber: verification.blockNumber,
          reconciliationNotes: verification.reason,
        },
        verification.reason
      );

      return res.json({
        success: true,
        status: 'VERIFYING',
        order: updatedOrder,
        message: `Giao dịch đã được phát hiện trên mạng ${order.network} (${verification.confirmations}/${verification.requiredConfirmations} khối). Đang đợi hoàn tất xác nhận...`,
      });
    } else {
      // Underpaid, Overpaid, Manual Review, or Failed
      const updatedOrder = paymentDb.updateOrder(
        order.orderId,
        {
          status: verification.status,
          confirmations: verification.confirmations,
          receivedAmount: verification.receivedAmount,
          receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
          reconciliationNotes: verification.reason,
        },
        verification.reason
      );

      return res.json({
        success: false,
        status: verification.status,
        order: updatedOrder,
        message: verification.reason,
      });
    }
  } catch (err: any) {
    console.error('[PaymentRoutes] Error in notify-tx:', err);
    res.status(500).json({ error: err.message || 'Failed to verify transaction' });
  }
});

/**
 * POST /api/payments/orders/:orderId/cancel
 * Cancel a pending order with ownership verification
 */
paymentRouter.post('/orders/:orderId/cancel', authenticateUser, (req: Request, res: Response) => {
  const { orderId } = req.params;
  const order = paymentDb.getOrder(orderId);

  if (!order) {
    return res.status(404).json({ error: `Order ${orderId} not found` });
  }

  const authenticatedUser = (req as any).user;
  if (authenticatedUser && authenticatedUser.role !== 'admin' && order.userId !== authenticatedUser.userId) {
    return res.status(403).json({ error: 'Unauthorized: Access to this order is restricted to the order owner.' });
  }

  if (order.status === 'PAID') {
    return res.status(400).json({ error: 'Cannot cancel an order that is already PAID' });
  }

  const updated = paymentDb.updateOrder(orderId, { status: 'CANCELLED' }, 'Cancelled by user');

  res.json({
    success: true,
    order: updated,
    message: `Order ${orderId} has been cancelled.`,
  });
});

// ============================================================================
// 3. BLOCKCHAIN WEBHOOK RECEIVER (HMAC & IDEMPOTENCY PROTECTED)
// ============================================================================

/**
 * POST /api/webhooks/blockchain
 * Webhook ingestion endpoint for blockchain providers / block scanners.
 * Never blindly trusts payload: validates signature and triggers independent query.
 */
paymentRouter.post('/blockchain', async (req: Request, res: Response) => {
  try {
    const rawSignature = (req.headers['x-signature'] || req.headers['x-webhook-signature'] || req.headers['x-hub-signature-256']) as string | undefined;
    const payload = req.body;

    if (!payload || !payload.txHash || !payload.network) {
      return res.status(400).json({ error: 'Invalid webhook payload structure' });
    }

    // Webhook HMAC Verification
    if (process.env.NODE_ENV === 'production' || rawSignature) {
      if (!rawSignature) {
        return res.status(401).json({ error: 'Missing webhook signature header' });
      }
      let secret: string;
      try {
        secret = getBlockchainWebhookSecret();
      } catch (cfgErr: any) {
        return res.status(503).json({ error: cfgErr.message || 'Webhook verification not configured' });
      }
      const computedHex = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
      const cleanSig = rawSignature.replace(/^sha256=/, '').trim();

      try {
        const sigBuf = Buffer.from(cleanSig, 'hex');
        const compBuf = Buffer.from(computedHex, 'hex');

        if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
          return res.status(403).json({ error: 'Invalid HMAC webhook signature' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid HMAC webhook signature format' });
      }
    }

    const eventId = payload.eventId || `evt_${payload.network}_${payload.txHash}_${Date.now()}`;

    // 1. Idempotency Check
    const isNewEvent = paymentDb.recordWebhookEvent({
      id: eventId,
      provider: payload.provider || 'Blockchain Provider Node',
      network: payload.network,
      txHash: payload.txHash,
      signature: typeof rawSignature === 'string' ? rawSignature : undefined,
      processed: true,
      createdAt: Date.now(),
    });

    if (!isNewEvent) {
      return res.status(200).json({ status: 'ignored', reason: 'Duplicate event already processed' });
    }

    // 2. Find matching order by txHash or orderId
    let order: PaymentOrder | null = null;
    if (payload.orderId) {
      order = paymentDb.getOrder(payload.orderId);
    }
    if (!order) {
      order = paymentDb.getOrderByTxHash(payload.network, payload.txHash);
    }

    if (order) {
      // Trigger independent verification
      const verification = await VerificationEngine.verifyOrder(order, payload.txHash);
      if (verification.status === 'PAID' && order.status !== 'PAID') {
        const updated = paymentDb.updateOrder(
          order.orderId,
          {
            status: 'PAID',
            paidAt: Date.now(),
            confirmations: verification.confirmations,
            receivedAmount: verification.receivedAmount,
            receivedAmountBaseUnits: verification.receivedAmountBaseUnits,
            reconciliationNotes: `Webhook triggered verification: ${verification.reason}`,
          },
          'Payment confirmed via verified webhook trigger'
        );
        SubscriptionService.activateVipForOrder(updated);
      }
    }

    res.status(200).json({
      status: 'received',
      eventId,
      matchedOrder: order ? order.orderId : null,
    });
  } catch (err: any) {
    console.error('[PaymentRoutes] Error in webhook processing:', err);
    res.status(500).json({ error: err.message || 'Webhook processing failed' });
  }
});

// ============================================================================
// 4. ADMIN & RECONCILIATION HUB (RBAC PROTECTED)
// ============================================================================

/**
 * GET /api/admin/payments/stats
 * Real-time analytics, revenue breakdown by network, and health metrics
 */
paymentRouter.get('/admin/stats', authenticateUser, requireRole(['admin']), (req: Request, res: Response) => {
  const stats = paymentDb.getStats();
  res.json({
    success: true,
    stats,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/admin/payments/orders
 * Filterable list of all orders for admin review
 */
paymentRouter.get('/admin/orders', authenticateUser, requireRole(['admin']), (req: Request, res: Response) => {
  const { status, network, userId, limit = 100 } = req.query;

  const orders = paymentDb.listOrders({
    status: status as any,
    network: network as any,
    userId: userId as string,
    limit: Number(limit),
  });

  res.json({
    success: true,
    total: orders.length,
    orders,
  });
});

/**
 * GET /api/admin/payments/logs
 * Reconciliation audit trail
 */
paymentRouter.get('/admin/logs', authenticateUser, requireRole(['admin']), (req: Request, res: Response) => {
  const { limit = 50 } = req.query;
  const logs = paymentDb.listReconciliationLogs(Number(limit));

  res.json({
    success: true,
    logs,
  });
});

/**
 * POST /api/admin/payments/reconcile
 * Triggers an immediate system-wide reconciliation sweep
 */
paymentRouter.post('/admin/reconcile', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const report = await ReconciliationEngine.runReconciliationCycle();
    const stats = paymentDb.getStats();

    res.json({
      success: true,
      report,
      stats,
      message: `Reconciliation cycle completed. Processed: ${report.processedCount}, Confirmed: ${report.confirmedCount}, Expired: ${report.expiredCount}, Flagged: ${report.manualReviewCount}`,
    });
  } catch (err: any) {
    console.error('[PaymentRoutes] Error in manual reconciliation trigger:', err);
    res.status(500).json({ error: err.message || 'Reconciliation cycle failed' });
  }
});

/**
 * POST /api/admin/payments/orders/:orderId/action
 * Manual admin actions (Approve & Activate VIP, Refund, Reject, Re-verify)
 */
paymentRouter.post('/admin/orders/:orderId/action', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { orderId } = req.params;
    const { action, notes } = req.body;

    const order = paymentDb.getOrder(orderId);
    if (!order) {
      return res.status(404).json({ error: `Order ${orderId} not found` });
    }

    if (action === 'APPROVE_VIP') {
      const updated = paymentDb.updateOrder(
        orderId,
        {
          status: 'PAID',
          paidAt: Date.now(),
          reconciliationNotes: notes || 'Manually approved by Administrator',
          metadata: {
            ...order.metadata,
            adminActionBy: 'ADMIN_OVERRIDE',
            adminActionAt: Date.now(),
          },
        },
        `Admin manually approved order ${orderId} -> PAID`
      );

      const activation = SubscriptionService.activateVipForOrder(updated);

      return res.json({
        success: true,
        order: updated,
        activation,
        message: `Order ${orderId} manually approved. VIP activated (+${activation.daysGranted} days).`,
      });
    } else if (action === 'MARK_REFUNDED') {
      const updated = paymentDb.updateOrder(
        orderId,
        {
          status: 'REFUNDED',
          reconciliationNotes: notes || 'Marked as refunded by Administrator',
        },
        'Admin marked order as REFUNDED'
      );

      return res.json({
        success: true,
        order: updated,
        message: `Order ${orderId} marked as REFUNDED.`,
      });
    } else if (action === 'REJECT') {
      const updated = paymentDb.updateOrder(
        orderId,
        {
          status: 'FAILED',
          reconciliationNotes: notes || 'Rejected by Administrator',
        },
        'Admin marked order as FAILED'
      );

      return res.json({
        success: true,
        order: updated,
        message: `Order ${orderId} marked as FAILED.`,
      });
    } else if (action === 'REVERIFY') {
      if (!order.txHash) {
        return res.status(400).json({ error: 'Order has no transaction hash to re-verify' });
      }

      const verification = await VerificationEngine.verifyOrder(order, order.txHash);
      return res.json({
        success: true,
        verification,
        message: `Re-verification output: ${verification.reason}`,
      });
    }

    res.status(400).json({ error: `Unknown admin action: ${action}` });
  } catch (err: any) {
    console.error('[PaymentRoutes] Error in admin action:', err);
    res.status(500).json({ error: err.message || 'Admin action failed' });
  }
});
