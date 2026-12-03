/**
 * Multi-Chain USDT Configuration
 * Secure server-side definition of official contracts, decimals, and receiving addresses.
 */

import { NetworkConfig, PaymentNetwork, PlanConfig, PlanKey } from './types';

// Official USDT Contract Addresses on public mainnets
export const USDT_CONTRACTS: Record<PaymentNetwork, string> = {
  TRC20: process.env.USDT_TRC20_CONTRACT || 'TR7NHqjekKQxGTCi8q8ZY4pL8otSzgjLj6',
  BEP20: process.env.USDT_BEP20_CONTRACT || '0x55d398326f99059fF775485246999027B3197955',
  ERC20: process.env.USDT_ERC20_CONTRACT || '0xdAC17F958D2ee523a2206206994597C13D831ec7',
};

// Official Receiving Wallets (Server Configured, never trusted from client)
export const RECEIVING_ADDRESSES: Record<PaymentNetwork, string> = {
  TRC20: process.env.PAYMENT_RECEIVING_ADDRESS_TRC20 || 'TDNJQTSEswfDX7JV4SLhsLyC4rnXbBU2gQ',
  BEP20: process.env.PAYMENT_RECEIVING_ADDRESS_BEP20 || '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
  ERC20: process.env.PAYMENT_RECEIVING_ADDRESS_ERC20 || '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
};

// Network Specific Rules & Explorers
export const NETWORKS: Record<PaymentNetwork, NetworkConfig> = {
  TRC20: {
    networkId: 'TRC20',
    name: 'TRON TRC20',
    chainName: 'TRON Mainnet',
    symbol: 'USDT-TRC20',
    tokenContract: USDT_CONTRACTS.TRC20,
    decimals: 6,
    confirmationsRequired: 19,
    explorerTxUrl: 'https://tronscan.org/#/transaction/',
    explorerAddressUrl: 'https://tronscan.org/#/address/',
    receivingAddress: RECEIVING_ADDRESSES.TRC20,
    enabled: true,
    isEVM: false,
  },
  BEP20: {
    networkId: 'BEP20',
    name: 'BNB Smart Chain BEP20',
    chainName: 'BSC Mainnet (ChainID 56)',
    symbol: 'USDT-BEP20',
    tokenContract: USDT_CONTRACTS.BEP20,
    decimals: 18,
    confirmationsRequired: 15,
    explorerTxUrl: 'https://bscscan.com/tx/',
    explorerAddressUrl: 'https://bscscan.com/address/',
    receivingAddress: RECEIVING_ADDRESSES.BEP20,
    enabled: true,
    isEVM: true,
  },
  ERC20: {
    networkId: 'ERC20',
    name: 'Ethereum ERC20',
    chainName: 'Ethereum Mainnet (ChainID 1)',
    symbol: 'USDT-ERC20',
    tokenContract: USDT_CONTRACTS.ERC20,
    decimals: 6,
    confirmationsRequired: 12,
    explorerTxUrl: 'https://etherscan.io/tx/',
    explorerAddressUrl: 'https://etherscan.io/address/',
    receivingAddress: RECEIVING_ADDRESSES.ERC20,
    enabled: true,
    isEVM: true,
  },
};

// Official Subscription / VIP Plans (Server sets the price, client cannot alter)
export const SUBSCRIPTION_PLANS: Record<PlanKey, PlanConfig> = {
  VIP_1_MONTH: {
    id: 'VIP_1_MONTH',
    name: 'Gói VIP Quantum 1 Tháng',
    priceUsdt: 100,
    durationDays: 30,
    badge: 'CHU KỲ 30 NGÀY',
    popular: true,
    features: [
      'Mở khóa toàn bộ 28 Cặp Tiền Tệ + Vàng Spot (XAUUSD)',
      'Đồng pha Đa khung thời gian M1-D1 AI Confluence',
      'Bộ lọc Khớp lệnh Sổ Level 2 DOM & Thanh khoản',
      'Đếm ngược thời gian VIP theo từng giây',
      'Gia hạn linh hoạt hàng tháng qua TRC20 / BEP20 / ERC20',
    ],
  },
  VIP_ANNUAL: {
    id: 'VIP_ANNUAL',
    name: 'Gói VIP Thể Chế 1 Năm',
    priceUsdt: 500,
    durationDays: 365,
    badge: 'TIẾT KIỆM 60%',
    popular: false,
    features: [
      'Toàn bộ quyền lợi gói VIP Quantum trong 365 ngày',
      'Tặng kèm 2 tháng VIP miễn phí',
      'Động cơ Khớp lệnh ECN Sub-millisecond',
      'Cố vấn chiến lược 1-1 trực tiếp cùng GS. Prof.TOAN',
      'Ưu tiên kết nối máy chủ máy học Dedicated Quant Server',
    ],
  },
  VIP_LIFETIME: {
    id: 'VIP_LIFETIME',
    name: 'Gói VIP Vĩnh Viễn (Lifetime Institutional)',
    priceUsdt: 1500,
    durationDays: 3650, // 10 years
    badge: 'TRỌN ĐỜI 10 NĂM',
    popular: false,
    features: [
      'Quyền truy cập vĩnh viễn mọi bản cập nhật thuật toán trong tương lai',
      'Tích hợp kết nối trực tiếp Fix API Bridge tới Quỹ Prop Firm (FTMO / MFF)',
      'Tham gia Hội đồng Cố vấn Định lượng Cấp cao',
      'Kênh hỗ trợ VIP 24/7 riêng biệt',
    ],
  },
};

// Order Expiration Settings
export const ORDER_EXPIRATION_MS = 60 * 60 * 1000; // 60 minutes
export const POLLING_INTERVAL_MS = 15 * 1000; // 15 seconds background sweep

export function getBlockchainWebhookSecret(): string {
  const configured = process.env.BLOCKCHAIN_WEBHOOK_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY_MISCONFIGURATION: BLOCKCHAIN_WEBHOOK_SECRET must be set in production.');
  }
  return 'dev_only_blockchain_webhook_secret_local';
}

export const WEBHOOK_SECRET = process.env.NODE_ENV === 'production'
  ? (process.env.BLOCKCHAIN_WEBHOOK_SECRET || '')
  : (process.env.BLOCKCHAIN_WEBHOOK_SECRET || 'dev_only_blockchain_webhook_secret_local');
