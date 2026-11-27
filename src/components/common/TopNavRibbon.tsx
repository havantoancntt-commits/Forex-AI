import React from 'react';
import { useTrading } from '../../context/TradingContext';
import {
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
  Search,
  Radar,
  Users,
  Cpu,
} from 'lucide-react';

interface TopNavRibbonProps {
  onOpenCommandPalette?: () => void;
}

export const TopNavRibbon: React.FC<TopNavRibbonProps> = ({ onOpenCommandPalette }) => {
  const {
    activeTab,
    setActiveTab,
    highQualitySignalsCount,
    positions,
    economicNews,
    executionMode,
    t,
    language,
  } = useTrading();

  // Urgent news count within active ±15m blackout or next 60m
  const nowMs = Date.now();
  const upcomingNewsCount = economicNews.filter(n => {
    if (n.impact !== 'HIGH') return false;
    const diffMin = typeof n.timestamp === 'number' && n.timestamp > 0 ? (n.timestamp - nowMs) / 60000 : n.minutesUntil;
    return diffMin >= -15 && diffMin <= 60;
  }).length;

  const navCategories = [
    {
      name: language === 'vi' ? 'Giao dịch & Dòng Tiền' : 'Trading & Liquidity',
      tabs: [
        { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { id: 'markets', label: t.nav.markets, icon: TrendingUp },
        { id: 'signals', label: t.nav.signals, icon: Radio, badge: highQualitySignalsCount },
        { id: 'smc', label: t.nav.smc, icon: Radar },
        { id: 'copytrade', label: t.nav.copytrade, icon: Users },
        { id: 'autotrade', label: t.nav.autotrade, icon: Zap },
        { id: 'positions', label: t.nav.positions, icon: Briefcase, badge: positions.length },
      ],
    },
    {
      name: language === 'vi' ? 'Định lượng & Chiến Lược' : 'Quant & Strategies',
      tabs: [
        { id: 'agents', label: t.nav.agents, icon: Cpu },
        { id: 'strategies', label: t.nav.strategies, icon: Sliders },
        { id: 'backtest', label: t.nav.backtest, icon: FlaskConical },
      ],
    },
    {
      name: language === 'vi' ? 'Quản trị & Báo cáo' : 'Risk & Analytics',
      tabs: [
        { id: 'portfolio', label: t.nav.portfolio, icon: PieChart },
        { id: 'journal', label: t.nav.journal, icon: BookOpen },
        { id: 'news', label: t.nav.news, icon: Newspaper, badge: upcomingNewsCount > 0 ? upcomingNewsCount : undefined },
        { id: 'risk', label: t.nav.risk, icon: ShieldCheck },
      ],
    },
    {
      name: language === 'vi' ? 'Hạ tầng' : 'Gateway',
      tabs: [
        { id: 'broker', label: t.nav.broker, icon: Server },
      ],
    },
  ];

  return (
    <div
      id="desktop-top-nav-ribbon"
      className="hidden md:block bg-[#0E1013]/95 backdrop-blur-md border-b border-white/10 sticky top-[49px] z-30 transition-all shadow-lg"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-3 overflow-x-auto py-1.5 scrollbar-none">
        {/* Navigation Categories and Tab Pills */}
        <div className="flex items-center gap-4 lg:gap-6 min-w-max">
          {navCategories.map((cat, catIdx) => (
            <div key={cat.name} className="flex items-center gap-1">
              <span className="text-[9px] uppercase font-mono tracking-wider text-white/30 font-bold mr-1 hidden xl:inline">
                {cat.name}
              </span>

              <div className="flex items-center gap-1 bg-[#14161A]/80 p-0.5 rounded-lg border border-white/5">
                {cat.tabs.map(tab => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      id={`top-ribbon-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-mono text-xs font-semibold transition-all select-none ${
                        isActive
                          ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.35)] font-bold'
                          : 'text-white/60 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#0A0B0D]' : 'text-white/50'}`} />
                      <span className="tracking-tight">{tab.label}</span>

                      {/* Dynamic Badge (Signals, Positions, News) */}
                      {typeof tab.badge === 'number' && tab.badge > 0 && (
                        <span
                          className={`ml-0.5 px-1.5 py-0.2 min-w-[15px] h-[15px] rounded-full text-[9px] font-mono font-black flex items-center justify-center ${
                            isActive
                              ? 'bg-[#0A0B0D] text-[#00FF88]'
                              : 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_6px_rgba(0,255,136,0.5)]'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {catIdx < navCategories.length - 1 && (
                <div className="h-4 w-[1px] bg-white/10 mx-1 hidden lg:block"></div>
              )}
            </div>
          ))}
        </div>

        {/* Right Search / Command Palette shortcut button */}
        {onOpenCommandPalette && (
          <button
            onClick={onOpenCommandPalette}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#16171A] hover:bg-white/10 border border-white/10 text-white/50 hover:text-white text-xs font-mono transition-all shrink-0"
            title="Search or jump to command (Cmd+K)"
          >
            <Search className="w-3.5 h-3.5 text-[#00FF88]" />
            <span className="hidden lg:inline text-[11px]">
              {language === 'vi' ? 'Tìm nhanh...' : 'Quick Jump...'}
            </span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] bg-white/5 border border-white/10 rounded text-white/40">
              ⌘K
            </kbd>
          </button>
        )}
      </div>
    </div>
  );
};
