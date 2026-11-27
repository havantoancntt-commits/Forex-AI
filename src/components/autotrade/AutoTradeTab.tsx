import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { ExecutionMode } from '../../types/trading';
import {
  Zap,
  Shield,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Sliders,
  Radio,
  Server,
  Lock,
  Cpu,
  RefreshCw,
  Power,
  Layers,
  Globe,
  SlidersHorizontal,
  Flame,
  Check,
  Sparkles,
  TrendingUp,
  Clock,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Terminal as TerminalIcon,
  Crosshair,
  Volume2,
} from 'lucide-react';

interface StrategyToggle {
  id: string;
  name: string;
  category: string;
  timeframe: string;
  enabled: boolean;
  color: string;
}

export const AutoTradeTab: React.FC = () => {
  const {
    executionMode,
    setExecutionMode,
    accountMode,
    riskSettings,
    updateRiskSettings,
    systemHealth,
    recentAuditLogs,
    addAuditLog,
    signals,
    positions,
    quotes,
    executeOrder,
    refreshMarketData,
    setIsEmergencyModalOpen,
    t,
  } = useTrading();

  // Local config states for Auto-Trading
  const [minScoreThreshold, setMinScoreThreshold] = useState<number>(85);
  const [autoTrailingStop, setAutoTrailingStop] = useState<boolean>(true);
  const [autoBreakEven, setAutoBreakEven] = useState<boolean>(true);
  const [newsFilterEnabled, setNewsFilterEnabled] = useState<boolean>(riskSettings.haltOnHighImpactNews);
  const [isSimulatingTest, setIsSimulatingTest] = useState<boolean>(false);
  const [testNotification, setTestNotification] = useState<string | null>(null);

  // Active sessions filter state
  const [activeSessions, setActiveSessions] = useState<{ [key: string]: boolean }>({
    London: true,
    NewYork: true,
    Tokyo: false,
    Sydney: false,
  });

  // Whitelisted pairs state
  const [activePairs, setActivePairs] = useState<{ [key: string]: boolean }>({
    EURUSD: true,
    GBPUSD: true,
    USDJPY: true,
    XAUUSD: true,
    AUDUSD: true,
    USDCHF: false,
  });

  // AI Strategies list
  const [strategies, setStrategies] = useState<StrategyToggle[]>([
    {
      id: 'smc-orderflow',
      name: 'Institutional SMC & Order Flow',
      category: 'Smart Money Concepts',
      timeframe: 'M15 / H1',
      enabled: true,
      color: '#00FF88',
    },
    {
      id: 'mtf-trend',
      name: 'Multi-Timeframe Trend Confluence',
      category: 'Momentum & Flow',
      timeframe: 'H1 / H4 / D1',
      enabled: true,
      color: '#00D2FF',
    },
    {
      id: 'liquidity-fvg',
      name: 'Liquidity Sweep & FVG Reversal',
      category: 'Imbalance & Fair Value',
      timeframe: 'M5 / M15',
      enabled: true,
      color: '#F27D26',
    },
    {
      id: 'asian-breakout',
      name: 'London Open Range Breakout',
      category: 'Volatility Expansion',
      timeframe: 'M15 / H1',
      enabled: false,
      color: '#A78BFA',
    },
  ]);

  const toggleStrategy = (id: string) => {
    setStrategies(prev =>
      prev.map(s => {
        if (s.id === id) {
          const next = !s.enabled;
          addAuditLog(`Strategy ${s.name}: ${next ? 'ENABLED' : 'DISABLED'}`, next ? 'success' : 'warn');
          return { ...s, enabled: next };
        }
        return s;
      })
    );
  };

  const toggleSession = (sess: string) => {
    setActiveSessions(prev => {
      const next = !prev[sess];
      addAuditLog(`Trading session filter [${sess}]: ${next ? 'ACTIVE' : 'MUTED'}`, 'info');
      return { ...prev, [sess]: next };
    });
  };

  const togglePair = (symbol: string) => {
    setActivePairs(prev => {
      const next = !prev[symbol];
      addAuditLog(`Asset whitelist [${symbol}]: ${next ? 'ALLOWED' : 'BLOCKED'}`, 'info');
      return { ...prev, [symbol]: next };
    });
  };

  const isMasterActive = executionMode === 'full-auto' && !riskSettings.isTradingHalted;
  const isSemiActive = executionMode === 'semi-auto' && !riskSettings.isTradingHalted;
  const isHaltedOrStandby = executionMode === 'manual' || riskSettings.isTradingHalted;

  // Master Power Switch Toggle Handler
  const handleMasterPowerToggle = () => {
    if (riskSettings.isTradingHalted) {
      // If halted by emergency, prompt
      updateRiskSettings({ isTradingHalted: false });
      setExecutionMode('full-auto');
      addAuditLog('Master Switch: AUTO-TRADING RESUMED (Full Autonomous)', 'success');
      return;
    }

    if (executionMode === 'full-auto') {
      setExecutionMode('manual');
      addAuditLog('Master Switch: AUTO-TRADING PAUSED (Switched to Manual Standby)', 'warn');
    } else {
      setExecutionMode('full-auto');
      addAuditLog('Master Switch: AUTO-TRADING ACTIVATED (100% Full Auto)', 'success');
    }
  };

  // Test-fire real 6-Agent + 12-Layer Risk Engine gate evaluation (Non-destructive dry run)
  const handleTestSimulation = async () => {
    setIsSimulatingTest(true);
    setTestNotification(null);

    const targetSymbol = Object.keys(activePairs).find(k => activePairs[k]) || 'EURUSD';
    addAuditLog(`[Auto-Engine Audit] Đang chạy kiểm định 6-Agent & 12-Layer Risk Gate cho ${targetSymbol}...`, 'info');

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/agents/run-cycle', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          symbol: targetSymbol,
          accountMode,
          executeIfApproved: false,
          userDirective: 'Non-destructive pre-flight Risk Guardian & SMC Gate dry-run audit.',
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.report) {
        const rep = data.report;
        const msg = rep.approved
          ? `✓ Kiểm định ${rep.symbol} ĐẠT (${rep.consensusScore}/100, R:R 1:${rep.riskRewardRatio}, PF Backtest: ${rep.backtestValidation?.profitFactor ?? 'N/A'}).`
          : `⚠ ${rep.symbol} bị chặn để bảo toàn vốn (${rep.consensusScore}/100): ${rep.rejectionReason || 'Chưa đạt ngưỡng đồng thuận'}`;
        setTestNotification(msg);
        addAuditLog(msg, rep.approved ? 'success' : 'warn');
      } else {
        const errMsg = data?.error || `Lỗi kiểm định HTTP ${res.status}`;
        setTestNotification(`✕ ${errMsg}`);
        addAuditLog(errMsg, 'danger');
      }
    } catch (err: any) {
      const errMsg = `Lỗi kết nối máy chủ kiểm định: ${err?.message || 'Network Error'}`;
      setTestNotification(`✕ ${errMsg}`);
      addAuditLog(errMsg, 'danger');
    } finally {
      setIsSimulatingTest(false);
      setTimeout(() => setTestNotification(null), 6500);
    }
  };

  const activeAutoSignals = signals.filter(
    s => s.action !== 'NO_TRADE' && (s.confidenceScore ?? 0) >= minScoreThreshold && s.status === 'ACTIVE'
  );

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 max-w-7xl mx-auto px-2.5 sm:px-4 md:px-6 pt-3 sm:pt-4 text-[#E4E3E0] w-full overflow-hidden">
      {/* 1. Master High-Class Power Hub / On-Off Control */}
      <div
        id="autotrade-master-hub"
        className={`relative overflow-hidden rounded-2xl border transition-all duration-300 ${
          isMasterActive
            ? 'bg-gradient-to-br from-[#0A1812] via-[#0E1013] to-[#0A0B0D] border-[#00FF88]/40 shadow-[0_0_30px_rgba(0,255,136,0.15)]'
            : isSemiActive
            ? 'bg-gradient-to-br from-[#1A140B] via-[#0E1013] to-[#0A0B0D] border-[#F27D26]/40 shadow-[0_0_24px_rgba(242,125,38,0.12)]'
            : 'bg-gradient-to-br from-[#121417] via-[#0E1013] to-[#0A0B0D] border-white/10 shadow-lg'
        } p-4 sm:p-6`}
      >
        {/* Glow ambient background aura */}
        <div
          className={`absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl pointer-events-none transition-opacity duration-500 ${
            isMasterActive
              ? 'bg-[#00FF88]/15 opacity-100'
              : isSemiActive
              ? 'bg-[#F27D26]/15 opacity-100'
              : 'bg-white/5 opacity-40'
          }`}
        />

        <div className="relative z-10 flex flex-col gap-4">
          {/* Header Row: Title, Mode Indicator & Status Telemetry */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              {/* Pulsing Status Reactor Icon */}
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center border transition-all duration-300 shrink-0 ${
                  isMasterActive
                    ? 'bg-[#00FF88]/20 border-[#00FF88] text-[#00FF88] shadow-[0_0_20px_rgba(0,255,136,0.4)]'
                    : isSemiActive
                    ? 'bg-[#F27D26]/20 border-[#F27D26] text-[#F27D26] shadow-[0_0_16px_rgba(242,125,38,0.3)]'
                    : 'bg-white/5 border-white/10 text-white/40'
                }`}
              >
                <Power className={`w-6 h-6 ${isMasterActive ? 'animate-pulse' : ''}`} />
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-white font-mono uppercase">
                    {t.autotrade.title}
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded text-[9px] font-mono font-black uppercase tracking-wider ${
                      isMasterActive
                        ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_10px_#00FF88]'
                        : isSemiActive
                        ? 'bg-[#F27D26] text-[#0A0B0D]'
                        : 'bg-white/10 text-white/50'
                    }`}
                  >
                    {isMasterActive ? '100% FULL-AUTO' : isSemiActive ? 'SEMI-AUTO' : 'STANDBY'}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-white/60 font-mono mt-0.5">
                  {isMasterActive
                    ? t.autotrade.masterPowerDescOn
                    : isSemiActive
                    ? t.autotrade.semiAutoDesc
                    : t.autotrade.masterPowerDescOff}
                </p>
              </div>
            </div>

            {/* Master Smart Toggle Switch */}
            <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
              <button
                id="autotrade-master-power-btn"
                onClick={handleMasterPowerToggle}
                className={`relative px-4 py-2.5 rounded-xl font-mono text-xs font-black uppercase tracking-wider flex items-center gap-2.5 transition-all duration-200 active:scale-95 shadow-md border ${
                  isMasterActive
                    ? 'bg-gradient-to-r from-[#00FF88] to-[#00CC6A] text-[#0A0B0D] border-[#00FF88] shadow-[0_0_20px_rgba(0,255,136,0.45)]'
                    : 'bg-[#16171A] hover:bg-white/10 text-white/80 hover:text-white border-white/20'
                }`}
                title="Bật/Tắt tức thì chế độ tự động hóa toàn phần / Master Power Switch"
              >
                <Power className={`w-4 h-4 ${isMasterActive ? 'stroke-[3]' : ''}`} />
                <span>{isMasterActive ? t.autotrade.masterPowerOn : t.autotrade.masterPowerOff}</span>
              </button>
            </div>
          </div>

          {/* 3-Way Mode Segmented Selector (Thủ Công - Bán Tự Động - Tự Động Hoàn Toàn) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {([
              {
                id: 'manual',
                title: t.autotrade.manualMode,
                desc: t.autotrade.manualDesc,
                icon: Shield,
                badge: 'OFF / STANDBY',
                activeColor: 'border-white/30 bg-white/5 text-white',
              },
              {
                id: 'semi-auto',
                title: t.autotrade.semiAutoMode,
                desc: t.autotrade.semiAutoDesc,
                icon: Activity,
                badge: '1-CLICK CONFIRM',
                activeColor: 'border-[#F27D26] bg-[#F27D26]/15 text-[#F27D26] shadow-[0_0_15px_rgba(242,125,38,0.2)]',
              },
              {
                id: 'full-auto',
                title: t.autotrade.fullAutoMode,
                desc: t.autotrade.fullAutoDesc,
                icon: Zap,
                badge: '100% AUTONOMOUS',
                activeColor: 'border-[#00FF88] bg-[#00FF88]/15 text-[#00FF88] shadow-[0_0_18px_rgba(0,255,136,0.25)]',
              },
            ] as const).map(mode => {
              const isSelected = executionMode === mode.id;
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  id={`execution-mode-${mode.id}-btn`}
                  onClick={() => {
                    setExecutionMode(mode.id as ExecutionMode);
                    addAuditLog(`Operating mode switched to [${mode.id.toUpperCase()}]`, 'info');
                  }}
                  className={`p-3 sm:p-3.5 rounded-xl border text-left transition-all duration-200 active:scale-[0.98] relative ${
                    isSelected
                      ? mode.activeColor
                      : 'bg-[#141619]/80 hover:bg-white/5 border-white/5 text-[#E4E3E0]/70'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono font-bold text-xs">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{mode.title}</span>
                    </div>
                    {isSelected ? (
                      <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
                      </span>
                    ) : (
                      <span className="text-[9px] text-white/30 font-mono">{mode.badge}</span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-white/50 mt-1.5 leading-relaxed font-sans">{mode.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Quick Engine Telemetry Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/5 font-mono text-[11px]">
            <div className="bg-[#121417] px-3 py-2 rounded-lg border border-white/5 flex items-center justify-between">
              <span className="text-white/40 text-[10px] uppercase">{t.autotrade.executionSpeed}:</span>
              <span className="font-bold text-[#00FF88] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping" />
                {systemHealth.latencyMs > 0 ? `${systemHealth.latencyMs}ms ECN` : 'Syncing ECN'}
              </span>
            </div>

            <div className="bg-[#121417] px-3 py-2 rounded-lg border border-white/5 flex items-center justify-between">
              <span className="text-white/40 text-[10px] uppercase">{t.autotrade.activeAlgorithms}:</span>
              <span className="font-bold text-white">
                {strategies.filter(s => s.enabled).length} / {strategies.length} AI
              </span>
            </div>

            <div className="bg-[#121417] px-3 py-2 rounded-lg border border-white/5 flex items-center justify-between">
              <span className="text-white/40 text-[10px] uppercase">{t.autotrade.queueReady}:</span>
              <span className="font-bold text-[#00D2FF]">
                {activeAutoSignals.length} Setups (&ge;{minScoreThreshold}pts)
              </span>
            </div>

            <div className="bg-[#121417] px-3 py-2 rounded-lg border border-white/5 flex items-center justify-between">
              <span className="text-white/40 text-[10px] uppercase">Account Mode:</span>
              <span className="font-bold text-white uppercase">{accountMode} ({positions.length} Open)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Automated Execution Pipeline Stages Flowchart */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
              {t.autotrade.pipelineTitle}
            </h2>
          </div>
          <span className="text-[9px] font-mono text-[#00FF88] font-bold uppercase tracking-widest flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] shadow-[0_0_6px_#00FF88]" />
            Continuous 24/5
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono">
          <div className="bg-[#16171A] p-3 rounded-xl border border-white/5 space-y-1 relative">
            <div className="text-[9px] text-white/40 uppercase">{t.autotrade.stage1}</div>
            <div className="font-bold text-[#00FF88] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] shadow-[0_0_4px_#00FF88]" />
              Live Tick Stream
            </div>
            <div className="text-[10px] text-white/50">M1 to W1 Multi-TF Matrix</div>
          </div>

          <div className="bg-[#16171A] p-3 rounded-xl border border-white/5 space-y-1">
            <div className="text-[9px] text-white/40 uppercase">{t.autotrade.stage2}</div>
            <div className="font-bold text-white">Score &ge; {minScoreThreshold} pts</div>
            <div className="text-[10px] text-white/50">{activeAutoSignals.length} setups pass neural gate</div>
          </div>

          <div className="bg-[#16171A] p-3 rounded-xl border border-white/5 space-y-1">
            <div className="text-[9px] text-white/40 uppercase">{t.autotrade.stage3}</div>
            <div className="font-bold text-[#00FF88] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00FF88]" />
              12-Point Gate Passed
            </div>
            <div className="text-[10px] text-white/50">Spread &le; {riskSettings.maxSpreadPipsAllowed}p • Max Drawdown Cap</div>
          </div>

          <div className="bg-[#16171A] p-3 rounded-xl border border-white/5 space-y-1">
            <div className="text-[9px] text-white/40 uppercase">{t.autotrade.stage4}</div>
            <div className="font-bold text-white flex items-center justify-between">
              <span>ECN Broker Fill</span>
              <span className="text-[#00D2FF] text-[10px]">{positions.length} Active</span>
            </div>
            <div className="text-[10px] text-white/50">Auto BE at 1R • Trailing Active</div>
          </div>
        </div>
      </div>

      {/* 3. AI Quantitative Strategy Selector & Toggle Grid */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-md">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
              {t.autotrade.strategySelectTitle}
            </h2>
          </div>
          <span className="text-[9px] font-mono text-white/40">
            {strategies.filter(s => s.enabled).length} Enabled
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {strategies.map(strat => (
            <div
              key={strat.id}
              onClick={() => toggleStrategy(strat.id)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                strat.enabled
                  ? 'bg-[#16171A] border-white/15 shadow-sm'
                  : 'bg-[#101214] border-white/5 opacity-50 hover:opacity-75'
              }`}
            >
              <div className="space-y-1 min-w-0 pr-2">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: strat.color, boxShadow: `0 0 6px ${strat.color}` }}
                  />
                  <span className="font-bold text-xs text-white font-mono truncate">{strat.name}</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-white/50 font-mono">
                  <span>{strat.category}</span>
                  <span>•</span>
                  <span>TF: {strat.timeframe}</span>
                  <span>•</span>
                  <span className="text-[#00FF88] font-bold">{strat.enabled ? 'ACTIVE' : 'STANDBY'}</span>
                </div>
              </div>

              {/* Toggle Switch Pill */}
              <div
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  strat.enabled ? 'bg-[#00FF88]' : 'bg-white/10'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-[#0A0B0D] transition-transform flex items-center justify-center ${
                    strat.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {strat.enabled ? (
                    <Check className="w-3 h-3 text-[#00FF88]" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Session & Pair Whitelist Filters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Trading Sessions Filter */}
        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
          <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#00D2FF]" />
              <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
                {t.autotrade.activeSessionsTitle}
              </h2>
            </div>
            <span className="text-[9px] font-mono text-[#00D2FF] font-bold">GMT Synchronization</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            {[
              { id: 'London', label: '🇬🇧 London', hours: '08:00 - 17:00 GMT', desc: 'Highest Volume' },
              { id: 'NewYork', label: '🇺🇸 New York', hours: '13:00 - 22:00 GMT', desc: 'High Volatility' },
              { id: 'Tokyo', label: '🇯🇵 Tokyo / Asia', hours: '00:00 - 09:00 GMT', desc: 'Ranging / Scalp' },
              { id: 'Sydney', label: '🇦🇺 Sydney', hours: '21:00 - 06:00 GMT', desc: 'Pacific Session' },
            ].map(sess => {
              const active = !!activeSessions[sess.id];
              return (
                <button
                  key={sess.id}
                  onClick={() => toggleSession(sess.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-[#00D2FF]/10 border-[#00D2FF]/40 text-white'
                      : 'bg-[#141619] border-white/5 text-white/40 hover:text-white/60'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{sess.label}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded ${active ? 'bg-[#00D2FF] text-[#0A0B0D]' : 'bg-white/5'}`}>
                      {active ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-white/50 mt-1">{sess.hours}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Currency Pairs Whitelist */}
        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
          <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-[#F27D26]" />
              <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
                {t.autotrade.pairsWhitelistTitle}
              </h2>
            </div>
            <span className="text-[9px] font-mono text-[#F27D26] font-bold">
              {Object.values(activePairs).filter(Boolean).length} / {Object.keys(activePairs).length} Pairs Active
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            {Object.keys(activePairs).map(sym => {
              const active = activePairs[sym];
              return (
                <button
                  key={sym}
                  onClick={() => togglePair(sym)}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    active
                      ? 'bg-[#F27D26]/10 border-[#F27D26]/50 text-[#F27D26] font-black shadow-xs'
                      : 'bg-[#141619] border-white/5 text-white/40 hover:text-white/60'
                  }`}
                >
                  <div className="text-xs">{sym}</div>
                  <div className="text-[9px] text-white/50 mt-0.5">{active ? 'AUTO ON' : 'DISABLED'}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Auto-Trading Safety & Execution Configuration */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 shadow-md">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
              {t.autotrade.rulesTitle}
            </h2>
          </div>
          <span className="text-[9px] font-mono text-[#00FF88] uppercase tracking-widest font-bold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            12-Point Risk Guardian Active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          {/* Min Score Threshold */}
          <div className="bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
            <div className="flex justify-between text-white">
              <span>{t.autotrade.minScore}:</span>
              <span className="text-[#00FF88] font-bold text-sm">{minScoreThreshold}/100</span>
            </div>
            <input
              type="range"
              min={70}
              max={95}
              step={5}
              value={minScoreThreshold}
              onChange={e => {
                const val = Number(e.target.value);
                setMinScoreThreshold(val);
                addAuditLog(`Min confluence threshold set to ${val} pts`, 'info');
              }}
              className="w-full accent-[#00FF88] bg-white/10 h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[9px] text-white/40">
              <span>70 (Aggressive Scalp)</span>
              <span>85 (Recommended ECN)</span>
              <span>95 (Sniper Mode)</span>
            </div>
          </div>

          {/* Spread Tolerance Limit */}
          <div className="bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
            <div className="flex justify-between text-white">
              <span>{t.autotrade.maxSpread}:</span>
              <span className="text-[#F27D26] font-bold text-sm">{riskSettings.maxSpreadPipsAllowed} pips</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={5.0}
              step={0.5}
              value={riskSettings.maxSpreadPipsAllowed}
              onChange={e => updateRiskSettings({ maxSpreadPipsAllowed: Number(e.target.value) })}
              className="w-full accent-[#F27D26] bg-white/10 h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[9px] text-white/40">
              <span>1.0 pip (Ultra Tight)</span>
              <span>2.5 pips (Institutional)</span>
              <span>5.0 pips (Wide)</span>
            </div>
          </div>
        </div>

        {/* Protection Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          {/* Dynamic Trailing Stop */}
          <label className="flex items-start gap-3 p-3 rounded-xl bg-[#16171A] border border-white/5 cursor-pointer hover:bg-white/5 transition-colors">
            <input
              type="checkbox"
              checked={autoTrailingStop}
              onChange={e => {
                setAutoTrailingStop(e.target.checked);
                addAuditLog(`Auto Trailing Stop: ${e.target.checked ? 'ON' : 'OFF'}`, 'info');
              }}
              className="mt-0.5 w-4 h-4 rounded text-[#00FF88] focus:ring-[#00FF88] bg-[#0A0B0D] border-white/20"
            />
            <div>
              <div className="font-semibold text-white">{t.autotrade.trailingStop}</div>
              <div className="text-[10.5px] text-white/50 mt-0.5 leading-snug">{t.autotrade.trailingStopDesc}</div>
            </div>
          </label>

          {/* Auto Break-Even at 1R */}
          <label className="flex items-start gap-3 p-3 rounded-xl bg-[#16171A] border border-white/5 cursor-pointer hover:bg-white/5 transition-colors">
            <input
              type="checkbox"
              checked={autoBreakEven}
              onChange={e => {
                setAutoBreakEven(e.target.checked);
                addAuditLog(`Auto Break-Even at 1R: ${e.target.checked ? 'ON' : 'OFF'}`, 'info');
              }}
              className="mt-0.5 w-4 h-4 rounded text-[#00FF88] focus:ring-[#00FF88] bg-[#0A0B0D] border-white/20"
            />
            <div>
              <div className="font-semibold text-white">{t.autotrade.breakEven}</div>
              <div className="text-[10.5px] text-white/50 mt-0.5 leading-snug">{t.autotrade.breakEvenDesc}</div>
            </div>
          </label>

          {/* Red News Filter */}
          <label className="flex items-start gap-3 p-3 rounded-xl bg-[#16171A] border border-white/5 cursor-pointer hover:bg-white/5 transition-colors">
            <input
              type="checkbox"
              checked={newsFilterEnabled}
              onChange={e => {
                setNewsFilterEnabled(e.target.checked);
                updateRiskSettings({ haltOnHighImpactNews: e.target.checked });
                addAuditLog(`High-impact news circuit breaker: ${e.target.checked ? 'ON' : 'OFF'}`, 'info');
              }}
              className="mt-0.5 w-4 h-4 rounded text-[#FF3B3B] focus:ring-[#FF3B3B] bg-[#0A0B0D] border-white/20"
            />
            <div>
              <div className="font-semibold text-white">{t.autotrade.newsGuard}</div>
              <div className="text-[10.5px] text-white/50 mt-0.5 leading-snug">{t.autotrade.newsGuardDesc}</div>
            </div>
          </label>
        </div>

        {/* Test-Fire Simulation Button & Global Kill Switch */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/5">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              id="autotrade-test-simulation-btn"
              onClick={handleTestSimulation}
              disabled={isSimulatingTest}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#00FF88] border border-[#00FF88]/30 hover:border-[#00FF88]/60 text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shadow-xs active:scale-95 disabled:opacity-50"
            >
              {isSimulatingTest ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5 fill-current" />
              )}
              <span>{isSimulatingTest ? 'Evaluating Gate & Executing...' : t.autotrade.testExecutionBtn}</span>
            </button>
          </div>

          <button
            id="autotrade-emergency-halt-btn"
            onClick={() => setIsEmergencyModalOpen(true)}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF3B3B]/20 to-[#FF3B3B]/10 hover:from-[#FF3B3B]/30 hover:to-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/40 text-xs font-mono font-bold uppercase transition-all flex items-center justify-center gap-2 active:scale-95"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{t.autotrade.emergencyHaltBtn}</span>
          </button>
        </div>

        {/* Test notification toast */}
        {testNotification && (
          <div className="p-3 rounded-xl bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88] font-mono text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{testNotification}</span>
          </div>
        )}
      </div>

      {/* 6. Live Engine Audit Log */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TerminalIcon className="w-4 h-4 text-white/60" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold font-mono">
              {t.dashboard.streamTitle}
            </h2>
          </div>
          <span className="text-[9px] font-mono text-[#00FF88] uppercase tracking-widest font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] shadow-[0_0_6px_#00FF88]" />
            {t.dashboard.streamActive}
          </span>
        </div>

        <div className="bg-[#141619] rounded-xl p-3 border border-white/5 space-y-2 font-mono text-xs max-h-52 overflow-y-auto">
          {recentAuditLogs.map(log => (
            <div key={log.id} className="flex items-start gap-2.5 border-b border-white/5 pb-1.5 last:border-none">
              <span className="text-white/40 text-[10px] shrink-0 font-mono">{log.time}</span>
              <span
                className={`text-[11px] ${
                  log.type === 'success'
                    ? 'text-[#00FF88]'
                    : log.type === 'danger'
                    ? 'text-[#FF3B3B]'
                    : log.type === 'warn'
                    ? 'text-[#F27D26]'
                    : 'text-white/80'
                }`}
              >
                {log.message}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
