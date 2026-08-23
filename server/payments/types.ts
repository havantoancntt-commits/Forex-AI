/**
 * Production-Grade Multi-Chain USDT Payment Architecture
 * Core Type Definitions & Database Schemas
 */

export type PaymentNetwork = 'TRC20' | 'BEP20' | 'ERC20';

export type OrderStatus =
  | 'PENDING'
  | 'DETECTED'
  | 'VERIFYING'
  | 'PAID'
  | 'UNDERPAID'
  | 'OVERPAID'
  | 'EXPIRED'
  | 'FAILED'
  | 'CANCELLED'
  | 'MANUAL_REVIEW'
  | 'REFUNDED';

export type PlanKey = 'VIP_1_MONTH' | 'VIP_ANNUAL' | 'VIP_LIFETIME';

export interface PlanConfig {
  id: PlanKey;
  name: string;
  priceUsdt: number;
  durationDays: number;
  badge: string;
  popular?: boolean;
  features: string[];
}

export interface NetworkConfig {
  networkId: PaymentNetwork;
  name: string;
  chainName: string;
  symbol: string;
  tokenContract: string;
  decimals: number;
  confirmationsRequired: number;
  explorerTxUrl: string;
  explorerAddressUrl: string;
  receivingAddress: string;
  enabled: boolean;
  isEVM: boolean;
}

export interface PaymentOrder {
  id: string;
  orderId: string;
  userId: string;
  userEmail: string;
  planId: PlanKey;
  planName: string;
  amount: number; // In USDT float
  amountBaseUnits: string; // Exact integer base units based on decimals
  receivedAmount: number;
  receivedAmountBaseUnits: string;
  currency: 'USDT';
  network: PaymentNetwork;
  tokenContract: string;
  receivingAddress: string;
  status: OrderStatus;
  expiresAt: number; // Unix ms
  createdAt: number; // Unix ms
  updatedAt: number; // Unix ms
  paidAt?: number;
  txHash?: string;
  fromAddress?: string;
  confirmations: number;
  requiredConfirmations: number;
  blockNumber?: number;
  blockTimestamp?: number;
  reconciliationNotes?: string;
  metadata?: {
    vipActivated?: boolean;
    vipActivatedAt?: number;
    vipDaysGranted?: number;
    sourceIp?: string;
    userAgent?: string;
    underpaidDelta?: number;
    overpaidDelta?: number;
    manualReviewReason?: string;
    adminActionBy?: string;
    adminActionAt?: number;
  };
}

export interface PaymentTransaction {
  id: string;
  network: PaymentNetwork;
  txHash: string;
  orderId?: string;
  fromAddress: string;
  toAddress: string;
  tokenContract: string;
  amount: number;
  amountBaseUnits: string;
  blockNumber: number;
  blockTimestamp: number;
  confirmations: number;
  status: 'SUCCESS' | 'FAILED' | 'REVERTED';
  matched: boolean;
  createdAt: number;
  rawPayload?: any;
}

export interface ReconciliationLog {
  id: string;
  orderId?: string;
  txHash?: string;
  action: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  reason: string;
  createdAt: number;
}

export interface BlockchainWebhookEvent {
  id: string;
  provider: string;
  network: PaymentNetwork;
  txHash: string;
  signature?: string;
  processed: boolean;
  createdAt: number;
}

export interface VerificationResult {
  valid: boolean;
  status: OrderStatus;
  reason: string;
  receivedAmount: number;
  receivedAmountBaseUnits: string;
  confirmations: number;
  requiredConfirmations: number;
  blockNumber?: number;
  blockTimestamp?: number;
  fromAddress?: string;
  txHash?: string;
  error?: string;
}
