import React, { useState, Suspense, lazy } from 'react';
import { TradingProvider, useTrading } from './context/TradingContext';
import { AuthAndPaymentProvider, useAuthAndPayment } from './context/AuthAndPaymentContext';
import { Header } from './components/common/Header';
import { TopTickerBar } from './components/common/TopTickerBar';
import { TopNavRibbon } from './components/common/TopNavRibbon';
import { BottomNav } from './components/common/BottomNav';
import { DashboardTab } from './components/dashboard/DashboardTab';

const InstitutionalFooter = lazy(() =>
  import('./components/common/InstitutionalFooter').then(m => ({ default: m.InstitutionalFooter }))
);

// Code-Split Tabs (Fast initial FCP / TTI)
const MarketsTab = lazy(() =>
  import('./components/markets/MarketsTab').then(m => ({ default: m.MarketsTab }))
);
const SignalsTab = lazy(() =>
  import('./components/signals/SignalsTab').then(m => ({ default: m.SignalsTab }))
);
const AutoTradeTab = lazy(() =>
  import('./components/autotrade/AutoTradeTab').then(m => ({ default: m.AutoTradeTab }))
);
const PositionsTab = lazy(() =>
  import('./components/positions/PositionsTab').then(m => ({ default: m.PositionsTab }))
);
const CopilotTab = lazy(() =>
  import('./components/copilot/CopilotTab').then(m => ({ default: m.CopilotTab }))
);
const JournalTab = lazy(() =>
  import('./components/journal/JournalTab').then(m => ({ default: m.JournalTab }))
);
const RiskSettingsTab = lazy(() =>
  import('./components/risk/RiskSettingsTab').then(m => ({ default: m.RiskSettingsTab }))
);
const BrokerTab = lazy(() =>
  import('./components/broker/BrokerTab').then(m => ({ default: m.BrokerTab }))
);
const SMCLiquidityRadarTab = lazy(() =>
  import('./components/smc/SMCLiquidityRadarTab').then(m => ({ default: m.SMCLiquidityRadarTab }))
);
const CopyTradingMarketplaceTab = lazy(() =>
  import('./components/copytrading/CopyTradingMarketplaceTab').then(m => ({ default: m.CopyTradingMarketplaceTab }))
);
const BacktestTab = lazy(() =>
  import('./components/backtest/BacktestTab').then(m => ({ default: m.BacktestTab }))
);
const StrategyLabTab = lazy(() =>
  import('./components/strategies/StrategyLabTab').then(m => ({ default: m.StrategyLabTab }))
);
const PortfolioTab = lazy(() =>
  import('./components/portfolio/PortfolioTab').then(m => ({ default: m.PortfolioTab }))
);
const NewsTab = lazy(() =>
  import('./components/news/NewsTab').then(m => ({ default: m.NewsTab }))
);
const AgentWorkspace3DTab = lazy(() =>
  import('./components/agents/AgentWorkspace3DTab').then(m => ({ default: m.AgentWorkspace3DTab }))
);

// Lazy Modals (Loaded on-demand only when opened)
const CommandPaletteModal = lazy(() =>
  import('./components/common/CommandPaletteModal').then(m => ({ default: m.CommandPaletteModal }))
);
const EmergencyStopModal = lazy(() =>
  import('./components/common/EmergencyStopModal').then(m => ({ default: m.EmergencyStopModal }))
);
const LiveConfirmModal = lazy(() =>
  import('./components/common/LiveConfirmModal').then(m => ({ default: m.LiveConfirmModal }))
);
const OnboardingModal = lazy(() =>
  import('./components/onboarding/OnboardingModal').then(m => ({ default: m.OnboardingModal }))
);
const MarketClockModal = lazy(() =>
  import('./components/markets/MarketClockModal').then(m => ({ default: m.MarketClockModal }))
);
const GoogleAuthModal = lazy(() =>
  import('./components/auth/GoogleAuthModal').then(m => ({ default: m.GoogleAuthModal }))
);
const UsdtPaymentModal = lazy(() =>
  import('./components/payment/UsdtPaymentModal').then(m => ({ default: m.UsdtPaymentModal }))
);
const AdminPaymentAuditModal = lazy(() =>
  import('./components/payment/AdminPaymentAuditModal').then(m => ({ default: m.AdminPaymentAuditModal }))
);
const TermsOfServiceModal = lazy(() =>
  import('./components/common/TermsOfServiceModal').then(m => ({ default: m.TermsOfServiceModal }))
);
const LanguageSelectorModal = lazy(() =>
  import('./components/common/LanguageSelectorModal').then(m => ({ default: m.LanguageSelectorModal }))
);
const DataVaultModal = lazy(() =>
  import('./components/common/DataVaultModal').then(m => ({ default: m.DataVaultModal }))
);
const GlobalShareViralModal = lazy(() =>
  import('./components/common/GlobalShareViralModal').then(m => ({ default: m.GlobalShareViralModal }))
);
const GlobalAppInstallModal = lazy(() =>
  import('./components/common/GlobalAppInstallModal').then(m => ({ default: m.GlobalAppInstallModal }))
);
const SystemDiagnosticsModal = lazy(() =>
  import('./components/common/SystemDiagnosticsModal').then(m => ({ default: m.SystemDiagnosticsModal }))
);
const SmartOrderExecutionModal = lazy(() =>
  import('./components/trading/SmartOrderExecutionModal').then(m => ({ default: m.SmartOrderExecutionModal }))
);

const MainContent: React.FC = () => {
  const {
    activeTab,
    isLanguageModalOpen,
    setIsLanguageModalOpen,
    isDataVaultModalOpen,
    setIsDataVaultModalOpen,
    isGlobalShareModalOpen,
    setIsGlobalShareModalOpen,
    isAppInstallModalOpen,
    setIsAppInstallModalOpen,
    isDiagnosticsModalOpen,
    setIsDiagnosticsModalOpen,
    isEmergencyModalOpen,
    isLiveConfirmModalOpen,
    isOnboardingOpen,
    isMarketClockModalOpen,
    isOrderModalOpen,
    closeOrderModal,
    orderModalConfig,
  } = useTrading();
  const {
    isAuthModalOpen,
    isPaymentModalOpen,
    isAdminPaymentModalOpen,
    isTermsModalOpen,
  } = useAuthAndPayment();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardTab />;
      case 'markets':
        return <MarketsTab />;
      case 'signals':
        return <SignalsTab />;
      case 'smc':
        return <SMCLiquidityRadarTab />;
      case 'copytrade':
        return <CopyTradingMarketplaceTab />;
      case 'autotrade':
        return <AutoTradeTab />;
      case 'positions':
        return <PositionsTab />;
      case 'backtest':
        return <BacktestTab />;
      case 'agents':
        return <AgentWorkspace3DTab />;
      case 'copilot':
        return <CopilotTab />;
      case 'strategies':
        return <StrategyLabTab />;
      case 'portfolio':
        return <PortfolioTab />;
      case 'journal':
        return <JournalTab />;
      case 'news':
        return <NewsTab />;
      case 'risk':
        return <RiskSettingsTab />;
      case 'broker':
        return <BrokerTab />;
      default:
        return <DashboardTab />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#E4E3E0] font-sans selection:bg-[#00FF88]/30 selection:text-[#00FF88] flex flex-col">
      {/* 1. Global Terminal Header */}
      <Header onOpenCommandPalette={() => setIsCommandPaletteOpen(true)} />

      {/* 2. Live Market ECN Quotes Ticker */}
      <TopTickerBar />

      {/* 3. Institutional Top Navigation Ribbon (Desktop/Tablet) */}
      <TopNavRibbon onOpenCommandPalette={() => setIsCommandPaletteOpen(true)} />

      {/* 4. Active Tab Content */}
      <main
        className={
          activeTab === 'agents'
            ? 'flex-1 w-full transition-all'
            : 'flex-1 w-full max-w-7xl mx-auto pb-8 transition-all'
        }
      >
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-20 text-xs font-mono text-white/50">
              <div className="w-5 h-5 border-2 border-[#00FF88] border-t-transparent rounded-full animate-spin mr-3" />
              Loading module...
            </div>
          }
        >
          {renderActiveTab()}
        </Suspense>
      </main>

      {/* 5. Institutional Prestigious Global Footer (Below-the-fold Lazy) */}
      <Suspense fallback={<div className="h-24 bg-[#090B0E] border-t border-white/10" />}>
        <InstitutionalFooter />
      </Suspense>

      {/* 6. Mobile Floating Dock */}
      <BottomNav />

      {/* 7. On-Demand Lazy System Modals */}
      <Suspense fallback={null}>
        {isCommandPaletteOpen && (
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
          />
        )}
        {isEmergencyModalOpen && <EmergencyStopModal />}
        {isLiveConfirmModalOpen && <LiveConfirmModal />}
        {isOnboardingOpen && <OnboardingModal />}
        {isMarketClockModalOpen && <MarketClockModal />}
        {isAuthModalOpen && <GoogleAuthModal />}
        {isPaymentModalOpen && <UsdtPaymentModal />}
        {isAdminPaymentModalOpen && <AdminPaymentAuditModal />}
        {isTermsModalOpen && <TermsOfServiceModal />}
        {isLanguageModalOpen && (
          <LanguageSelectorModal
            isOpen={isLanguageModalOpen}
            onClose={() => setIsLanguageModalOpen(false)}
          />
        )}
        {isDataVaultModalOpen && (
          <DataVaultModal
            isOpen={isDataVaultModalOpen}
            onClose={() => setIsDataVaultModalOpen(false)}
          />
        )}
        {isGlobalShareModalOpen && (
          <GlobalShareViralModal
            isOpen={isGlobalShareModalOpen}
            onClose={() => setIsGlobalShareModalOpen(false)}
          />
        )}
        {isAppInstallModalOpen && (
          <GlobalAppInstallModal
            isOpen={isAppInstallModalOpen}
            onClose={() => setIsAppInstallModalOpen(false)}
          />
        )}
        {isDiagnosticsModalOpen && (
          <SystemDiagnosticsModal
            isOpen={isDiagnosticsModalOpen}
            onClose={() => setIsDiagnosticsModalOpen(false)}
          />
        )}
        {isOrderModalOpen && (
          <SmartOrderExecutionModal
            isOpen={isOrderModalOpen}
            onClose={closeOrderModal}
            initialSymbol={orderModalConfig?.symbol}
            initialType={orderModalConfig?.defaultType}
            initialLots={orderModalConfig?.defaultLots}
            sourceSignal={orderModalConfig?.signal}
          />
        )}
      </Suspense>
    </div>
  );
};

class TerminalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  declare state: { hasError: boolean; errorMessage: string };
  declare props: { children: React.ReactNode };

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A0B0D] text-[#E4E3E0] flex items-center justify-center p-6 font-mono">
          <div className="max-w-md w-full rounded-2xl bg-[#0E1013] border border-red-500/30 p-6 space-y-4 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-red-400">
              ForexAI Quantum • Recovery Mode
            </div>
            <p className="text-sm text-white/80 font-sans">
              Phiên giao diện gặp sự cố tạm thời khi tải dữ liệu. Vui lòng tải lại để tiếp tục.
            </p>
            <div className="text-[11px] text-white/50 bg-black/40 border border-white/10 rounded-lg p-2.5 break-words">
              {this.state.errorMessage}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#00FF88] text-[#0A0B0D] font-bold text-xs uppercase tracking-wide cursor-pointer"
              >
                Tải lại Terminal
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    if ('caches' in window) {
                      caches.keys().then(keys => keys.forEach(k => caches.delete(k))).catch(() => {});
                    }
                  } catch {}
                  window.location.reload();
                }}
                className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 text-xs cursor-pointer"
              >
                Xóa Cache
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <TerminalErrorBoundary>
      <AuthAndPaymentProvider>
        <TradingProvider>
          <MainContent />
        </TradingProvider>
      </AuthAndPaymentProvider>
    </TerminalErrorBoundary>
  );
}
