import React, { useState, useEffect, useRef } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  Search,
  LayoutDashboard,
  TrendingUp,
  Radio,
  Zap,
  Briefcase,
  FlaskConical,
  Bot,
  Sliders,
  PieChart,
  BookOpen,
  Newspaper,
  ShieldCheck,
  Server,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
  ArrowRight,
  Sparkles,
  Scale,
  Cpu,
} from 'lucide-react';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({ isOpen, onClose }) => {
  const {
    setActiveTab,
    quotes,
    setSelectedSymbol,
    riskSettings,
    setIsEmergencyModalOpen,
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    language,
    setLanguage,
    isLanguageModalOpen,
    setIsLanguageModalOpen,
    setIsDataVaultModalOpen,
    t,
  } = useTrading();
  const { setIsTermsModalOpen, setIsPaymentModalOpen, setIsAdminPaymentModalOpen } = useAuthAndPayment();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Open handled by parent or state
        }
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const tabsList = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard, category: 'Navigation' },
    { id: 'markets', label: t.nav.markets, icon: TrendingUp, category: 'Navigation' },
    { id: 'signals', label: t.nav.signals, icon: Radio, category: 'Navigation' },
    { id: 'autotrade', label: t.nav.autotrade, icon: Zap, category: 'Navigation' },
    { id: 'positions', label: t.nav.positions, icon: Briefcase, category: 'Navigation' },
    { id: 'agents', label: t.nav.agents, icon: Cpu, category: 'Quantitative Tools' },
    { id: 'strategies', label: t.nav.strategies, icon: Sliders, category: 'Quantitative Tools' },
    { id: 'backtest', label: t.nav.backtest, icon: FlaskConical, category: 'Quantitative Tools' },
    { id: 'portfolio', label: t.nav.portfolio, icon: PieChart, category: 'Risk & Analytics' },
    { id: 'journal', label: t.nav.journal, icon: BookOpen, category: 'Risk & Analytics' },
    { id: 'news', label: t.nav.news, icon: Newspaper, category: 'Risk & Analytics' },
    { id: 'risk', label: t.nav.risk, icon: ShieldCheck, category: 'Risk & Safety' },
    { id: 'broker', label: t.nav.broker, icon: Server, category: 'Infrastructure' },
  ];

  const filteredTabs = tabsList.filter(t =>
    t.label.toLowerCase().includes(query.toLowerCase()) ||
    t.id.toLowerCase().includes(query.toLowerCase()) ||
    t.category.toLowerCase().includes(query.toLowerCase())
  );

  const filteredQuotes = quotes.filter(q =>
    q.symbol.toLowerCase().includes(query.toLowerCase())
  );

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    onClose();
  };

  const handleSelectQuote = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveTab('markets');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0B0D]/80 backdrop-blur-md flex items-start justify-center pt-20 px-3 animate-in fade-in duration-150">
      <div
        className="bg-[#0E1013] border border-white/15 rounded-xl max-w-xl w-full shadow-2xl overflow-hidden font-mono text-xs flex flex-col max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Search input header */}
        <div className="flex items-center gap-3 p-3.5 border-b border-white/10 bg-[#14161A]">
          <Search className="w-4 h-4 text-[#00FF88]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={language === 'vi' ? 'Nhập lệnh, tên tab hoặc cặp tiền tệ (EURUSD, XAUUSD)...' : 'Type command, tab name or currency pair (EURUSD, XAUUSD)...'}
            className="flex-1 bg-transparent text-white placeholder:text-white/30 text-sm outline-none font-mono"
          />
          <button
            onClick={onClose}
            className="p-1 rounded text-white/40 hover:text-white bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results list */}
        <div className="p-2 overflow-y-auto space-y-3 divide-y divide-white/5">
          {/* Quick Tabs */}
          {filteredTabs.length > 0 && (
            <div className="space-y-1 pt-1 first:pt-0">
              <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold px-2 py-1">
                {language === 'vi' ? 'Chuyển Tab Terminal' : 'Terminal Navigation'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {filteredTabs.map(tab => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleSelectTab(tab.id)}
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 text-left text-white/80 hover:text-white transition-all group border border-transparent hover:border-white/10"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded bg-white/5 text-[#00FF88] group-hover:bg-[#00FF88]/20 transition-colors">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-semibold text-xs text-white">{tab.label}</span>
                      </div>
                      <ArrowRight className="w-3 h-3 text-white/20 group-hover:text-[#00FF88] group-hover:translate-x-0.5 transition-all" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Currency Pairs */}
          {filteredQuotes.length > 0 && (
            <div className="space-y-1 pt-2">
              <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold px-2 py-1">
                {language === 'vi' ? 'Xem Biểu Đồ & Thị Trường' : 'Jump to Symbol Chart'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                {filteredQuotes.slice(0, 6).map(q => (
                  <button
                    key={q.symbol}
                    onClick={() => handleSelectQuote(q.symbol)}
                    className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 text-left border border-white/5 transition-all"
                  >
                    <span className="font-bold text-white text-xs">{q.symbol}</span>
                    <span className="text-[10px] text-[#00FF88] font-mono">{q.bid.toFixed(q.digits || 4)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="space-y-1 pt-2">
            <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold px-2 py-1">
              {language === 'vi' ? 'Hành động nhanh' : 'Quick Actions'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              <button
                onClick={() => {
                  setIsPaymentModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30 font-bold"
              >
                <span>👑</span>
                <span>{language === 'vi' ? 'Thanh Toán USDT Tự Động (TRC20/BEP20/ERC20)' : 'Automated USDT Payment & VIP Activation'}</span>
              </button>

              <button
                onClick={() => {
                  setIsAdminPaymentModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold"
              >
                <span>📊</span>
                <span>{language === 'vi' ? 'Hub Quản Trị & Đối Soát Doanh Thu USDT' : 'Admin USDT Payment & Reconciliation Hub'}</span>
              </button>

              <button
                onClick={() => {
                  setIsDataVaultModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
              >
                <span>🛡️</span>
                <span>{language === 'vi' ? 'Kho Dữ Liệu Đám Mây (Data Vault & Anti-Loss)' : 'Cloud Data Vault & Anti-Loss Protection'}</span>
              </button>

              <button
                onClick={() => {
                  setIsLanguageModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-white/5 text-white/80 hover:text-white"
              >
                <span>🌐</span>
                <span>{t.common.selectLanguage} (6 Quốc Gia / 6 Languages)</span>
              </button>

              <button
                onClick={() => {
                  setAudioAlertsEnabled(!audioAlertsEnabled);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-white/5 text-white/80 hover:text-white"
              >
                {audioAlertsEnabled ? <VolumeX className="w-3.5 h-3.5 text-[#FF3B3B]" /> : <Volume2 className="w-3.5 h-3.5 text-[#00FF88]" />}
                <span>{audioAlertsEnabled ? 'Tắt âm thanh cảnh báo' : 'Bật âm thanh cảnh báo'}</span>
              </button>

              <button
                onClick={() => {
                  setIsTermsModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/20"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>{language === 'vi' ? 'Xem Điều Khoản Dịch Vụ (Terms of Service)' : 'View Terms of Service & Risk Disclosure'}</span>
              </button>

              <button
                onClick={() => {
                  setIsEmergencyModalOpen(true);
                  onClose();
                }}
                className="flex items-center gap-2 p-2 rounded-lg hover:bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/20"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{t.common.killSwitch}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer shortcuts hint */}
        <div className="p-2.5 border-t border-white/10 bg-[#14161A] text-[10px] text-white/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span>Navigation:</span>
            <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10">↑</kbd>
            <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10">↓</kbd>
            <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10">Enter</kbd>
          </div>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
