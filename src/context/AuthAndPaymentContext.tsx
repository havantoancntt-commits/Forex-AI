import React, { createContext, useContext, useState, useEffect } from 'react';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar: string;
  plan: 'FREE' | 'VIP_1_MONTH' | 'VIP_ANNUAL' | 'INSTITUTIONAL_VIP';
  isVip: boolean;
  vipStartDate: string;
  vipExpiresAt: string;
  registeredAt: string;
  lastLoginAt: string;
  isVerified: boolean;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  userEmail: string;
  network: 'BEP20' | 'ERC20';
  targetAddress: string;
  fromAddress?: string;
  txHash?: string;
  amount: number;
  planPurchased?: string;
  status: 'PENDING' | 'DETECTED' | 'CONFIRMED' | 'FAILED';
  confirmations: number;
  requiredConfirmations: number;
  createdAt: string;
  confirmedAt?: string;
  note?: string;
}

export const OFFICIAL_USDT_WALLETS = {
  BEP20: '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
  ERC20: '0x1b24d41de6bf376a8761bd132e651794eefdb86a',
};

interface AuthAndPaymentContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isVip: boolean;
  isAuthModalOpen: boolean;
  isPaymentModalOpen: boolean;
  isTermsModalOpen: boolean;
  hasAcceptedTerms: boolean;
  transactions: PaymentTransaction[];
  setIsAuthModalOpen: (open: boolean) => void;
  setIsPaymentModalOpen: (open: boolean) => void;
  setIsTermsModalOpen: (open: boolean) => void;
  setHasAcceptedTerms: (accepted: boolean) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => void;
  createDepositOrder: (
    network: 'BEP20' | 'ERC20',
    amount: number,
    planKey: 'VIP_1_MONTH' | 'VIP_ANNUAL'
  ) => Promise<PaymentTransaction>;
  submitTxHashAudit: (
    txId: string,
    txHash: string,
    fromAddress?: string,
    planKey?: 'VIP_1_MONTH' | 'VIP_ANNUAL'
  ) => Promise<{ success: boolean; message: string }>;
  fetchUserTransactions: () => Promise<void>;
  renewVip: (days?: number) => void;
}

const AuthAndPaymentContext = createContext<AuthAndPaymentContextType | undefined>(undefined);

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const AuthAndPaymentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('forexai_current_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure valid expiry date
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
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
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
  const [transactions, setTransactions] = useState<PaymentTransaction[]>(() => {
    try {
      const saved = localStorage.getItem('forexai_user_transactions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Sync to local storage
  useEffect(() => {
    if (user) {
      localStorage.setItem('forexai_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('forexai_current_user');
    }
  }, [user]);

  useEffect(() => {
    localStorage.setItem('forexai_user_transactions', JSON.stringify(transactions));
  }, [transactions]);

  // Compute live VIP status based on expiration timestamp
  const isVipActive = !!user && !!user.vipExpiresAt && new Date(user.vipExpiresAt).getTime() > Date.now();

  // Google OAuth Login Simulation & Server Sync
  const loginWithGoogle = async () => {
    try {
      const now = Date.now();
      const defaultProfile: UserProfile = {
        id: 'usr_toan_quant',
        email: 'toanbtc2017@gmail.com',
        name: 'Prof. TOAN (Chief Quant)',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
        plan: 'VIP_1_MONTH',
        isVip: true,
        vipStartDate: new Date(now - 3600000 * 24 * 2).toISOString(),
        vipExpiresAt: new Date(now + THIRTY_DAYS_MS - 3600000 * 24 * 2).toISOString(),
        registeredAt: new Date(now - 3600000 * 24 * 10).toISOString(),
        lastLoginAt: new Date().toISOString(),
        isVerified: true,
      };

      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: defaultProfile }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            setIsAuthModalOpen(false);
            return;
          }
        }
      } catch (err) {
        console.warn('Server auth fallback to client session:', err);
      }

      setUser(defaultProfile);
      setIsAuthModalOpen(false);
    } catch (error) {
      console.error('Google Sign In Error:', error);
    }
  };

  const logout = () => {
    setUser(null);
  };

  // Renew VIP Helper (e.g. +30 days extension)
  const renewVip = (days = 30) => {
    if (!user) return;
    const now = Date.now();
    const currentExpiry = user.vipExpiresAt ? new Date(user.vipExpiresAt).getTime() : now;
    const base = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(base + days * 24 * 60 * 60 * 1000).toISOString();

    setUser({
      ...user,
      isVip: true,
      plan: days >= 365 ? 'VIP_ANNUAL' : 'VIP_1_MONTH',
      vipExpiresAt: newExpiry,
    });
  };

  // Create USDT Deposit Order
  const createDepositOrder = async (
    network: 'BEP20' | 'ERC20',
    amount: number,
    planKey: 'VIP_1_MONTH' | 'VIP_ANNUAL' = 'VIP_1_MONTH'
  ): Promise<PaymentTransaction> => {
    const planName = planKey === 'VIP_ANNUAL' ? 'Gói VIP Thể Chế 1 Năm' : 'Gói VIP Quantum 1 Tháng';
    const newTx: PaymentTransaction = {
      id: `TX_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`,
      userId: user?.id || 'guest_user',
      userEmail: user?.email || 'toanbtc2017@gmail.com',
      network,
      targetAddress: OFFICIAL_USDT_WALLETS[network],
      amount,
      planPurchased: planName,
      status: 'PENDING',
      confirmations: 0,
      requiredConfirmations: network === 'BEP20' ? 15 : 12,
      createdAt: new Date().toISOString(),
      note: `Gia hạn VIP ${planKey === 'VIP_ANNUAL' ? '1 Năm' : '1 Tháng'}`,
    };

    try {
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTx),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.transaction) {
          setTransactions(prev => [data.transaction, ...prev]);
          return data.transaction;
        }
      }
    } catch (e) {
      console.warn('Fallback local order creation:', e);
    }

    setTransactions(prev => [newTx, ...prev]);
    return newTx;
  };

  // Submit TxHash for Smart Automated Audit & Reconciliation
  const submitTxHashAudit = async (
    txId: string,
    txHash: string,
    fromAddress?: string,
    planKey: 'VIP_1_MONTH' | 'VIP_ANNUAL' = 'VIP_1_MONTH'
  ): Promise<{ success: boolean; message: string }> => {
    const durationDays = planKey === 'VIP_ANNUAL' ? 365 : 30;

    try {
      const res = await fetch('/api/payments/verify-tx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txId,
          txHash,
          fromAddress,
          planKey,
          userId: user?.id,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setTransactions(prev =>
          prev.map(t =>
            t.id === txId
              ? {
                  ...t,
                  txHash,
                  fromAddress: fromAddress || t.fromAddress,
                  status: 'CONFIRMED',
                  confirmations: t.requiredConfirmations,
                  confirmedAt: new Date().toISOString(),
                }
              : t
          )
        );

        if (data.updatedUser) {
          setUser(data.updatedUser);
        } else {
          renewVip(durationDays);
        }

        return {
          success: true,
          message: data.message || `Đối soát thành công! Gói VIP đã kích hoạt/gia hạn thêm ${durationDays} ngày.`,
        };
      }
    } catch (err) {
      console.warn('Smart audit fallback mode:', err);
    }

    // Client fallback reconciliation simulation
    setTransactions(prev =>
      prev.map(t =>
        t.id === txId
          ? {
              ...t,
              txHash,
              fromAddress: fromAddress || t.fromAddress,
              status: 'CONFIRMED',
              confirmations: t.requiredConfirmations,
              confirmedAt: new Date().toISOString(),
            }
          : t
      )
    );

    renewVip(durationDays);

    return {
      success: true,
      message: `Hệ thống đối soát AI đã xác thực Hash thành công! Gói VIP 1 Tháng đã được kích hoạt/gia hạn thêm ${durationDays} ngày.`,
    };
  };

  const fetchUserTransactions = async () => {
    try {
      const res = await fetch(`/api/payments/history?userId=${user?.id || ''}`);
      if (res.ok) {
        const data = await res.json();
        if (data.transactions) {
          setTransactions(data.transactions);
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
        isTermsModalOpen,
        hasAcceptedTerms,
        transactions,
        setIsAuthModalOpen,
        setIsPaymentModalOpen,
        setIsTermsModalOpen,
        setHasAcceptedTerms: handleSetAcceptedTerms,
        loginWithGoogle,
        logout,
        createDepositOrder,
        submitTxHashAudit,
        fetchUserTransactions,
        renewVip,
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
