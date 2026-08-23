import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  LayoutDashboard,
  TrendingUp,
  Radio,
  Zap,
  Briefcase,
  FlaskConical,
  Menu,
  Bot,
  PieChart,
  BookOpen,
  Newspaper,
  ShieldCheck,
  Server,
  Settings,
  X,
  Scale,
  Globe,
  Share2,
} from 'lucide-react';

export const BottomNav: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    highQualitySignalsCount,
    positions,
    executionMode,
    t,
    language,
    setIsLanguageModalOpen,
    setIsGlobalShareModalOpen,
  } = useTrading();
  const { setIsTermsModalOpen } = useAuthAndPayment();
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const mainTabs = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'markets', label: t.nav.markets, icon: TrendingUp },
    { id: 'signals', label: t.nav.signals, icon: Radio, badge: highQualitySignalsCount },
    { id: 'autotrade', label: t.nav.autotrade, icon: Zap, isAutoActive: executionMode === 'full-auto' },
    { id: 'positions', label: t.nav.positions, icon: Briefcase, badge: positions.length },
  ];

  const secondaryTabs = [
    { id: 'backtest', label: t.nav.backtest, icon: FlaskConical, description: t.nav.backtestDesc },
    { id: 'strategies', label: t.nav.strategies, icon: FlaskConical, description: t.nav.strategiesDesc },
    { id: 'portfolio', label: t.nav.portfolio, icon: PieChart, description: t.nav.portfolioDesc },
    { id: 'journal', label: t.nav.journal, icon: BookOpen, description: t.nav.journalDesc },
    { id: 'news', label: t.nav.news, icon: Newspaper, description: t.nav.newsDesc },
    { id: 'risk', label: t.nav.risk, icon: ShieldCheck, description: t.nav.riskDesc },
    { id: 'broker', label: t.nav.broker, icon: Server, description: t.nav.brokerDesc },
  ];

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setIsMoreMenuOpen(false);
  };

  return (
    <>
      {/* Smartphone Floating Bottom Navigation Dock (Hidden on Desktop/Tablet md+) */}
      <nav
        id="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0E1013]/95 backdrop-blur-2xl border-t border-white/10 text-[#E4E3E0] pb-safe shadow-[0_-8px_32px_rgba(0,0,0,0.6)] w-full max-w-full overflow-hidden"
      >
        <div className="flex items-center justify-between w-full max-w-lg mx-auto px-1 py-1">
          {mainTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`nav-tab-${tab.id}`}
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center flex-1 min-w-0 py-1.5 px-0.5 rounded-xl transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'text-[#00FF88] font-bold opacity-100'
                    : 'text-[#E4E3E0] opacity-45 hover:opacity-90'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <div className={`p-1 rounded-lg transition-all ${
                    isActive 
                      ? 'bg-[#00FF88]/15 text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.35)]' 
                      : ''
                  }`}>
                    <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${isActive ? 'scale-105' : ''}`} />
                  </div>
                  {tab.isAutoActive && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00FF88] opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00FF88] shadow-[0_0_6px_#00FF88]"></span>
                    </span>
                  )}
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="absolute -top-1 -right-2 px-1 min-w-[14px] h-[14px] rounded-full bg-[#00FF88] text-[#0A0B0D] text-[8.5px] font-mono font-black flex items-center justify-center shadow-[0_0_8px_#00FF88]">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[8px] sm:text-[9px] uppercase tracking-tight mt-0.5 whitespace-nowrap font-mono font-bold truncate max-w-full px-0.5">
                  {tab.label}
                </span>
                {isActive && (
                  <span className="absolute bottom-0 w-5 h-0.5 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88]" />
                )}
              </button>
            );
          })}

          {/* More drawer button */}
          <button
            id="nav-tab-more"
            onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
            className={`relative flex flex-col items-center justify-center flex-1 min-w-0 py-1.5 px-0.5 rounded-xl transition-all duration-200 active:scale-95 ${
              secondaryTabs.some(t => t.id === activeTab) || isMoreMenuOpen
                ? 'text-[#00FF88] font-bold opacity-100'
                : 'text-[#E4E3E0] opacity-45 hover:opacity-90'
            }`}
          >
            <div className={`p-1 rounded-lg ${
              secondaryTabs.some(t => t.id === activeTab) || isMoreMenuOpen
                ? 'bg-[#00FF88]/15 text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.35)]'
                : ''
            }`}>
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[8px] sm:text-[9px] uppercase tracking-tight mt-0.5 font-mono font-bold truncate max-w-full px-0.5">
              {t.nav.more}
            </span>
            {secondaryTabs.some(t => t.id === activeTab) && (
              <span className="absolute bottom-0 w-5 h-0.5 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88]" />
            )}
          </button>
        </div>
      </nav>

      {/* More Tools Modal / Drawer Sheet */}
      {isMoreMenuOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0D]/85 backdrop-blur-md flex flex-col justify-end p-3 animate-in fade-in duration-200">
          <div className="bg-[#0E1013] border border-white/15 rounded-2xl p-4 max-w-lg mx-auto w-full shadow-2xl space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88] animate-pulse"></span>
                <h3 className="font-bold text-xs text-white uppercase tracking-[0.2em]">{t.nav.institutionalTools}</h3>
              </div>
              <button
                onClick={() => setIsMoreMenuOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {secondaryTabs.map(item => {
                const ItemIcon = item.icon;
                const isCurrent = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all ${
                      isCurrent
                        ? 'bg-[#00FF88]/10 border-[#00FF88]/50 text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.15)]'
                        : 'bg-[#16171A] hover:bg-white/5 border-white/5 text-[#E4E3E0]'
                    }`}
                  >
                    <div className={`p-2 rounded-lg ${isCurrent ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'bg-white/5 text-white/50'}`}>
                      <ItemIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-xs text-white">{item.label}</div>
                      <div className="text-[10px] text-white/50 line-clamp-1">{item.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Legal & Terms & Language & Global Share in Drawer */}
            <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsGlobalShareModalOpen(true);
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-[#00FF88]/20 via-[#00D4FF]/10 to-transparent hover:from-[#00FF88]/30 border border-[#00FF88]/40 text-[#00FF88] text-xs font-mono font-bold transition-all cursor-pointer shadow-[0_0_15px_rgba(0,255,136,0.15)]"
              >
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#00FF88]" />
                  <span>Global Share & Thẻ PnL Viral</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#00FF88] text-[#08090C] text-[10px] font-black uppercase font-mono">
                  50% VIP
                </span>
              </button>

              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsLanguageModalOpen(true);
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-mono font-bold transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#00B4D8]" />
                  <span>{t.common.selectLanguage}</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-[#00FF88] uppercase">
                  {language.toUpperCase()}
                </span>
              </button>

              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsTermsModalOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-[#00FF88]/10 hover:bg-[#00FF88]/20 border border-[#00FF88]/30 text-[#00FF88] text-xs font-mono font-bold transition-all cursor-pointer"
              >
                <Scale className="w-4 h-4" />
                <span>Điều Khoản Dịch Vụ & Pháp Lý Quốc Tế</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
