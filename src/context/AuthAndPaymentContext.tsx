import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type PaymentNetwork = 'TRC20' | 'BEP20' | 'ERC20';
export type PlanKey = 'VIP_1_MONTH' | 'VIP_ANNUAL' | 'VIP_LIFETIME';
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

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar: string;
  plan: PlanKey | 'FREE';
  isVip: boolean;
  vipStartDate: string;
  vipExpiresAt: string;
  registeredAt: string;
  lastLoginAt: string;
  isVerified: boolean;
}

export interface PaymentOrderClient {
  id: string;
  orderId: string;
  userId: string;
  userEmail: string;
  planId: PlanKey;
  planName: string;
  amount: number;
  receivedAmount: number;
  currency: 'USDT';
  network: PaymentNetwork;
  tokenContract: string;
  receivingAddress: string;
  status: OrderStatus;
  expiresAt: number;
  createdAt: number;
  paidAt?: number;
  txHash?: string;
  fromAddress?: string;
  confirmations: number;
  requiredConfirmations: number;
  blockNumber?: number;
  reconciliationNotes?: string;
  metadata?: Record<string, any>;
}

export type PaymentTransaction = PaymentOrderClient;

export const OFFICIAL_USDT_WALLETS: Record<PaymentNetwork, string> = {
  TRC20: 'TDNJQTSEswfDX7JV4SLhsLyC4rnXbBU2gQ',
  BEP20: '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
  ERC20: '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
};

export const USDT_TOKEN_CONTRACTS: Record<PaymentNetwork, string> = {
  TRC20: 'TR7NHqjekKQxGTCi8q8ZY4pL8otSzgjLj6',
  BEP20: '0x55d398326f99059fF775485246999027B3197955',
  ERC20: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
};

export const EXPLORER_TX_URLS: Record<PaymentNetwork, string> = {
  TRC20: 'https://tronscan.org/#/transaction/',
  BEP20: 'https://bscscan.com/tx/',
  ERC20: 'https://etherscan.io/tx/',
};

interface AuthAndPaymentContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isVip: boolean;
  isAuthModalOpen: boolean;
  isPaymentModalOpen: boolean;
  isAdminPaymentModalOpen: boolean;
  isTermsModalOpen: boolean;
  hasAcceptedTerms: boolean;
  orders: PaymentOrderClient[];
  activeOrder: PaymentOrderClient | null;
  setIsAuthModalOpen: (open: boolean) => void;
  setIsPaymentModalOpen: (open: boolean) => void;
  setIsAdminPaymentModalOpen: (open: boolean) => void;
  setIsTermsModalOpen: (open: boolean) => void;
  setHasAcceptedTerms: (accepted: boolean) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => void;
  createPaymentOrder: (network: PaymentNetwork, planKey: PlanKey) => Promise<PaymentOrderClient>;
  submitTxHashToOrder: (orderId: string, txHash: string, fromAddress?: string) => Promise<{ success: boolean; status: OrderStatus; message: string; order?: PaymentOrderClient }>;
  pollOrderStatus: (orderId: string) => Promise<PaymentOrderClient | null>;
  fetchUserOrders: () => Promise<void>;
  renewVip: (days?: number) => void;
  setActiveOrder: (order: PaymentOrderClient | null) => void;
}

const AuthAndPaymentContext = createContext<AuthAndPaymentContextType | undefined>(undefined);

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const AuthAndPaymentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('forexai_current_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed || parsed.isDemo === true || parsed.role === 'demo_trader') {
          localStorage.removeItem('forexai_current_user');
          return null;
        }
        parsed.name = parsed.name || parsed.fullName || parsed.email?.split('@')[0] || 'Trader';
        parsed.avatar = parsed.avatar || '';
        if (!parsed.vipExpiresAt) {
          parsed.vipExpiresAt = new Date(Date.now() + THIRTY_DAYS_MS).toISOString();
          parsed.vipStartDate = new Date().toISOString();
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isAdminPaymentModalOpen, setIsAdminPaymentModalOpen] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<PaymentOrderClient | null>(null);

  const [hasAcceptedTerms, setHasAcceptedTerms] = useState<boolean>(() => {
    try {
      return localStorage.getItem('forexai_terms_accepted') === 'true';
    } catch {
      return false;
    }
  });

  const handleSetAcceptedTerms = (accepted: boolean) => {
    setHasAcceptedTerms(accepted);
    try {
      localStorage.setItem('forexai_terms_accepted', accepted ? 'true' : 'false');
    } catch {}
  };

  const [orders, setOrders] = useState<PaymentOrderClient[]>(() => {
    try {
      const saved = localStorage.getItem('forexai_user_orders');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Local storage persistence
  useEffect(() => {
    if (user) {
      localStorage.setItem('forexai_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('forexai_current_user');
    }
  }, [user]);

  useEffect(() => {
    localStorage.setItem('forexai_user_orders', JSON.stringify(orders));
  }, [orders]);

  // Compute live VIP status based on expiration timestamp
  const isVipActive = !!user && !!user.vipExpiresAt && new Date(user.vipExpiresAt).getTime() > Date.now();

  // Session initialization via existing JWT or bounded sandbox demo-session
  const loginWithGoogle = async () => {
    try {
      const existingToken = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
      if (existingToken) {
        try {
          const meRes = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${existingToken}` },
          });
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData?.user && meData.user.role !== 'demo_trader' && !meData.user.isDemo) {
              setUser({
                id: meData.user.id,
                email: meData.user.email,
                name: meData.user.fullName || meData.user.email?.split('@')[0] || 'Trader',
                avatar: '',
                plan: meData.user.vipTier || 'FREE',
                isVip: meData.user.vipTier !== 'FREE',
                vipStartDate: new Date().toISOString(),
                vipExpiresAt: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
                registeredAt: new Date().toISOString(),
                lastLoginAt: new Date().toISOString(),
                isVerified: true,
              });
              setIsAuthModalOpen(false);
              return;
            }
          }
        } catch {
          // continue to demo-session initialization
        }
      }

      const res = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.token) {
          localStorage.setItem('forexai_auth_token', data.token);
        }
        if (data?.user) {
          localStorage.setItem('forexai_demo_user', JSON.stringify(data.user));
          setUser({
            id: data.user.id,
            email: data.user.email,
            name: data.user.fullName || 'Demo Sandbox Trader',
            avatar: '',
            plan: 'FREE',
            isVip: false,
            vipStartDate: '',
            vipExpiresAt: '',
            registeredAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
            isVerified: false,
          });
        }
      }
      setIsAuthModalOpen(false);
    } catch (error) {
      console.error('Session Sign In Error:', error);
    }
  };

  const logout = () => {
    localStorage.removeItem('forexai_auth_token');
    setUser(null);
  };

  // Renew VIP Helper
  const renewVip = (days = 30) => {
    if (!user) return;
    const now = Date.now();
    const currentExpiry = user.vipExpiresAt ? new Date(user.vipExpiresAt).getTime() : now;
    const base = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();

    setUser({
      ...user,
      isVip: true,
      plan: days >= 3650 ? 'VIP_LIFETIME' : days >= 365 ? 'VIP_ANNUAL' : 'VIP_1_MONTH',
      vipExpiresAt: newExpiry,
    });
  };

  // Create Production Payment Order on Backend
  const createPaymentOrder = async (
    network: PaymentNetwork,
    planKey: PlanKey
  ): Promise<PaymentOrderClient> => {
    try {
      const token = localStorage.getItem('forexai_auth_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('/api/payments/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          planId: planKey,
          network,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          const newOrder: PaymentOrderClient = data.order;
          setOrders(prev => [newOrder, ...prev.filter(o => o.orderId !== newOrder.orderId)]);
          setActiveOrder(newOrder);
          return newOrder;
        }
      }
    } catch (e) {
      console.warn('Fallback local order generation:', e);
    }

    // Fallback client order structure
    const fallbackPrice = planKey === 'VIP_LIFETIME' ? 1500 : planKey === 'VIP_ANNUAL' ? 500 : 100;
    const now = Date.now();
    const fallbackOrder: PaymentOrderClient = {
      id: `ord_${now}`,
      orderId: `ORD-USDT-${now.toString().slice(-6)}-${network}-7781`,
      userId: user?.id || `usr_${now}`,
      userEmail: user?.email || 'trader.quant@forexai.terminal',
      planId: planKey,
      planName: planKey === 'VIP_LIFETIME' ? 'Gói VIP Vĩnh Viễn' : planKey === 'VIP_ANNUAL' ? 'Gói VIP Thể Chế 1 Năm' : 'Gói VIP Quantum 1 Tháng',
      amount: fallbackPrice,
      receivedAmount: 0,
      currency: 'USDT',
      network,
      tokenContract: USDT_TOKEN_CONTRACTS[network],
      receivingAddress: OFFICIAL_USDT_WALLETS[network],
      status: 'PENDING',
      expiresAt: now + 3600000,
      createdAt: now,
      confirmations: 0,
      requiredConfirmations: network === 'TRC20' ? 19 : network === 'BEP20' ? 15 : 12,
    };

    setOrders(prev => [fallbackOrder, ...prev]);
    setActiveOrder(fallbackOrder);
    return fallbackOrder;
  };

  // Submit Transaction Hash for Autonomous Blockchain Verification & Reconciliation
  const submitTxHashToOrder = async (
    orderId: string,
    txHash: string,
    fromAddress?: string
  ): Promise<{ success: boolean; status: OrderStatus; message: string; order?: PaymentOrderClient }> => {
    try {
      const res = await fetch(`/api/payments/orders/${orderId}/notify-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txHash,
          fromAddress,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const updated: PaymentOrderClient = data.order;

        if (updated) {
          setOrders(prev => prev.map(o => (o.orderId === orderId ? updated : o)));
          setActiveOrder(updated);
        }

        if (data.activation && data.activation.user) {
          setUser(data.activation.user);
        } else if (data.status === 'PAID') {
          const days = updated.planId === 'VIP_LIFETIME' ? 3650 : updated.planId === 'VIP_ANNUAL' ? 365 : 30;
          renewVip(days);
        }

        return {
          success: data.success,
          status: data.status,
          message: data.message || 'Xác thực blockchain hoàn tất',
          order: updated,
        };
      }
      return {
        success: false,
        status: 'VERIFYING',
        message: 'Máy chủ xác thực blockchain trả về lỗi. Vui lòng thử lại hoặc chờ đối soát.',
        order: activeOrder || undefined,
      };
    } catch (err: any) {
      console.warn('Network error in notify-tx:', err);
      return {
        success: false,
        status: 'VERIFYING',
        message: 'Không thể kết nối máy chủ đối soát blockchain. Vui lòng kiểm tra mạng và thử lại.',
        order: activeOrder || undefined,
      };
    }
  };

  // Poll Order Status from Backend
  const pollOrderStatus = useCallback(async (orderId: string): Promise<PaymentOrderClient | null> => {
    try {
      const res = await fetch(`/api/payments/orders/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          const updated: PaymentOrderClient = data.order;
          setOrders(prev => prev.map(o => (o.orderId === orderId ? updated : o)));
          if (updated.status === 'PAID') {
            const days = updated.planId === 'VIP_LIFETIME' ? 3650 : updated.planId === 'VIP_ANNUAL' ? 365 : 30;
            renewVip(days);
          }
          return updated;
        }
      }
    } catch (e) {
      // Ignore background network polling errors
    }
    return null;
  }, []);

  const fetchUserOrders = async () => {
    try {
      const res = await fetch(`/api/payments/admin/orders?userId=${user?.id || ''}`);
      if (res.ok) {
        const data = await res.json();
        if (data.orders) {
          setOrders(data.orders);
        }
      }
    } catch {}
  };

  return (
    <AuthAndPaymentContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isVip: isVipActive,
        isAuthModalOpen,
        isPaymentModalOpen,
        isAdminPaymentModalOpen,
        isTermsModalOpen,
        hasAcceptedTerms,
        orders,
        activeOrder,
        setIsAuthModalOpen,
        setIsPaymentModalOpen,
        setIsAdminPaymentModalOpen,
        setIsTermsModalOpen,
        setHasAcceptedTerms: handleSetAcceptedTerms,
        loginWithGoogle,
        logout,
        createPaymentOrder,
        submitTxHashToOrder,
        pollOrderStatus,
        fetchUserOrders,
        renewVip,
        setActiveOrder,
      }}
    >
      {children}
    </AuthAndPaymentContext.Provider>
  );
};

export const useAuthAndPayment = () => {
  const context = useContext(AuthAndPaymentContext);
  if (!context) {
    throw new Error('useAuthAndPayment must be used within an AuthAndPaymentProvider');
  }
  return context;
};
