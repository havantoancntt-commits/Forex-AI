import React, { useState } from 'react';
import { TradingProvider, useTrading } from './context/TradingContext';
import { AuthAndPaymentProvider } from './context/AuthAndPaymentContext';
import { Header } from './components/common/Header';
import { TopTickerBar } from './components/common/TopTickerBar';
import { TopNavRibbon } from './components/common/TopNavRibbon';
import { BottomNav } from './components/common/BottomNav';
import { CommandPaletteModal } from './components/common/CommandPaletteModal';
import { EmergencyStopModal } from './components/common/EmergencyStopModal';
import { LiveConfirmModal } from './components/common/LiveConfirmModal';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { MarketClockModal } from './components/markets/MarketClockModal';
import { GoogleAuthModal } from './components/auth/GoogleAuthModal';
import { UsdtPaymentModal } from './components/payment/UsdtPaymentModal';
import { AdminPaymentAuditModal } from './components/payment/AdminPaymentAuditModal';
import { TermsOfServiceModal } from './components/common/TermsOfServiceModal';
import { LanguageSelectorModal } from './components/common/LanguageSelectorModal';
import { DataVaultModal } from './components/common/DataVaultModal';
import { GlobalShareViralModal } from './components/common/GlobalShareViralModal';
import { GlobalAppInstallModal } from './components/common/GlobalAppInstallModal';
import { SmartOrderExecutionModal } from './components/trading/SmartOrderExecutionModal';
import { InstitutionalFooter } from './components/common/InstitutionalFooter';

// Tabs
import { DashboardTab } from './components/dashboard/DashboardTab';
import { MarketsTab } from './components/markets/MarketsTab';
import { SignalsTab } from './components/signals/SignalsTab';
import { AutoTradeTab } from './components/autotrade/AutoTradeTab';
import { PositionsTab } from './components/positions/PositionsTab';
import { SMCLiquidityRadarTab } from './components/smc/SMCLiquidityRadarTab';
import { CopyTradingMarketplaceTab } from './components/copytrading/CopyTradingMarketplaceTab';
import { BacktestTab } from './components/backtest/BacktestTab';
import { CopilotTab } from './components/copilot/CopilotTab';
import { StrategyLabTab } from './components/strategies/StrategyLabTab';
import { PortfolioTab } from './components/portfolio/PortfolioTab';
import { JournalTab } from './components/journal/JournalTab';
import { NewsTab } from './components/news/NewsTab';
import { RiskSettingsTab } from './components/risk/RiskSettingsTab';
import { BrokerTab } from './components/broker/BrokerTab';
import { AgentWorkspace3DTab } from './components/agents/AgentWorkspace3DTab';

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
    isOrderModalOpen,
    closeOrderModal,
    orderModalConfig,
  } = useTrading();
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
        {renderActiveTab()}
      </main>

      {/* 5. Institutional Prestigious Global Footer */}
      <InstitutionalFooter />

      {/* 6. Mobile Floating Dock */}
      <BottomNav />

      {/* 6. System Modals */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
      />
      <EmergencyStopModal />
      <LiveConfirmModal />
      <OnboardingModal />
      <MarketClockModal />
      <GoogleAuthModal />
      <UsdtPaymentModal />
      <AdminPaymentAuditModal />
      <TermsOfServiceModal />
      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />
      <DataVaultModal
        isOpen={isDataVaultModalOpen}
        onClose={() => setIsDataVaultModalOpen(false)}
      />
      <GlobalShareViralModal
        isOpen={isGlobalShareModalOpen}
        onClose={() => setIsGlobalShareModalOpen(false)}
      />
      <GlobalAppInstallModal
        isOpen={isAppInstallModalOpen}
        onClose={() => setIsAppInstallModalOpen(false)}
      />
      <SmartOrderExecutionModal
        isOpen={isOrderModalOpen}
        onClose={closeOrderModal}
        initialSymbol={orderModalConfig?.symbol}
        initialType={orderModalConfig?.defaultType}
        initialLots={orderModalConfig?.defaultLots}
        sourceSignal={orderModalConfig?.signal}
      />
    </div>
  );
};

export default function App() {
  return (
    <AuthAndPaymentProvider>
      <TradingProvider>
        <MainContent />
      </TradingProvider>
    </AuthAndPaymentProvider>
  );
}
