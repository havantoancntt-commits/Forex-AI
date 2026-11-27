import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Bot,
  Play,
  ChevronDown,
  ChevronUp,
  Sliders,
  ShieldCheck,
  Zap,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Send,
  X,
  RotateCcw,
  Layers,
  Cpu,
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { AgentWorkspaceSceneController } from './AgentScene3D';
import {
  AgentId,
  AgentProfile,
  CameraPreset,
  StrategyCycleReport,
  SyndicateConfig,
  SyndicateState,
} from './types';

const DEFAULT_AGENTS: AgentProfile[] = [
  {
    id: 'MACRO_SENTINEL',
    code: '01',
    nameVi: 'Sentinel Vĩ Mô & Tin Tức',
    nameEn: 'Macro & News Sentinel',
    roleVi: 'Quét DXY, Lịch Kinh Tế & Phiên Toàn Cầu',
    roleEn: 'DXY, Economic Calendar & Session Regime',
    specialty: 'Macro Flow & News Shield',
    accentColor: '#38BDF8',
    status: 'IDLE',
    confidence: 91,
    currentTask: 'Giám sát thanh khoản phiên & lịch kinh tế USD/EUR',
    lastVerdict: 'PENDING',
    lastOutput: 'Sẵn sàng quét cấu trúc vĩ mô đa tiền tệ.',
    metrics: { session: 'London/NY', newsBlackout: 'Clear' },
  },
  {
    id: 'SMC_ARCHITECT',
    code: '02',
    nameVi: 'Kiến Trúc Sư SMC & Thanh Khoản',
    nameEn: 'SMC & Liquidity Architect',
    roleVi: 'Order Block, FVG, Quét Thanh Khoản & DOM',
    roleEn: 'Order Blocks, FVG, Sweeps & L2 DOM',
    specialty: 'Smart Money Structure',
    accentColor: '#00FF88',
    status: 'IDLE',
    confidence: 93,
    currentTask: 'Quét vùng cung cầu thể chế và mất cân bằng FVG',
    lastVerdict: 'PENDING',
    lastOutput: 'Đang theo dõi dòng lệnh Level 2 Order Book.',
    metrics: { structure: 'BOS/CHoCH', imbalance: '+18%' },
  },
  {
    id: 'QUANT_SYNTHESIZER',
    code: '03',
    nameVi: 'Kỹ Sư Tổng Hợp Định Lượng',
    nameEn: 'Quant Strategy Synthesizer',
    roleVi: 'Thiết kế thông số Entry/SL/TP & Backtest nhanh',
    roleEn: 'Entry/SL/TP Synthesis & Rapid Backtest',
    specialty: 'Quantitative Optimization',
    accentColor: '#A78BFA',
    status: 'IDLE',
    confidence: 89,
    currentTask: 'Tối ưu hóa R:R và kiểm chứng lịch sử Walk-Forward',
    lastVerdict: 'PENDING',
    lastOutput: 'Sẵn sàng tổng hợp ma trận chiến lược A-Z.',
    metrics: { winRate: 'Pending', profitFactor: '--' },
  },
  {
    id: 'RED_TEAM_CRITIC',
    code: '04',
    nameVi: 'Chuyên Gia Phản Biện Red-Team',
    nameEn: 'Adversarial Red-Team Critic',
    roleVi: 'Săn bẫy thanh khoản, tương quan & rủi ro ẩn',
    roleEn: 'Liquidity Trap, Correlation & Tail-Risk Audit',
    specialty: 'Adversarial Stress-Test',
    accentColor: '#F59E0B',
    status: 'IDLE',
    confidence: 87,
    currentTask: 'Kiểm tra bẫy giá giả (Fakeout) và tương quan USD',
    lastVerdict: 'PENDING',
    lastOutput: 'Sẵn sàng phản biện đối kháng mọi đề xuất lệnh.',
    metrics: { spreadCheck: 'Nominal', correlation: 'Low' },
  },
  {
    id: 'RISK_GUARDIAN',
    code: '05',
    nameVi: 'Vệ Binh Quản Trị Rủi Ro 12 Lớp',
    nameEn: '12-Layer Risk Guardian',
    roleVi: 'Phê duyệt Drawdown, Lot Sizing & Prop-Firm Guard',
    roleEn: 'Drawdown Cap, Position Sizing & Compliance',
    specialty: 'Capital Preservation',
    accentColor: '#10B981',
    status: 'IDLE',
    confidence: 96,
    currentTask: 'Kiểm soát trần sụt giảm ngày và đòn bẩy danh mục',
    lastVerdict: 'PENDING',
    lastOutput: '12 lớp bảo vệ vốn đang hoạt động chuẩn xác.',
    metrics: { maxDD: '6.0%', riskPerTrade: '0.5%' },
  },
  {
    id: 'EXECUTION_COMMANDER',
    code: '06',
    nameVi: 'Chỉ Huy Thực Thi Tự Động ECN',
    nameEn: 'ECN Execution Commander',
    roleVi: 'Định tuyến khớp lệnh, Auto BE & Trailing Stop',
    roleEn: 'Order Routing, Auto Break-Even & Trailing',
    specialty: 'Autonomous Execution',
    accentColor: '#06B6D4',
    status: 'IDLE',
    confidence: 95,
    currentTask: 'Sẵn sàng định tuyến lệnh vào ECN Bridge',
    lastVerdict: 'PENDING',
    lastOutput: 'Cổng khớp lệnh độ trễ thấp đang trực chiến.',
    metrics: { latency: 'Live', mode: 'SEMI_AUTO' },
  },
];

const DEFAULT_CONFIG: SyndicateConfig = {
  mode: 'SEMI_AUTO',
  minConsensusScore: 80,
  riskPerTradePercent: 0.5,
  targetSymbols: ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY'],
  useGeminiSynthesis: true,
};

const TARGET_PAIRS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];

export const AgentWorkspace3DTab: React.FC = () => {
  const {
    language,
    selectedSymbol,
    setSelectedSymbol,
    accountMode,
    riskSettings,
    quotes,
    addAuditLog,
    refreshMarketData,
    playNotificationSound,
  } = useTrading();

  const lang: 'vi' | 'en' = language === 'vi' ? 'vi' : 'en';
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<AgentWorkspaceSceneController | null>(null);

  const [agents, setAgents] = useState<AgentProfile[]>(DEFAULT_AGENTS);
  const [config, setConfig] = useState<SyndicateConfig>(DEFAULT_CONFIG);
  const [messages, setMessages] = useState<SyndicateState['messages']>([]);
  const [activeCycle, setActiveCycle] = useState<StrategyCycleReport | null>(null);
  const [geminiAvailable, setGeminiAvailable] = useState<boolean>(false);

  const [activePair, setActivePair] = useState<string>(
    TARGET_PAIRS.includes(selectedSymbol) ? selectedSymbol : 'XAUUSD'
  );
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId | null>(null);
  const [hoveredAgentId, setHoveredAgentId] = useState<AgentId | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('command');

  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<'pipeline' | 'agents' | 'command'>('pipeline');
  const [isRunningCycle, setIsRunningCycle] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [directiveInput, setDirectiveInput] = useState<string>('');
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Sync active pair volatility into 3D spectrum
  useEffect(() => {
    const q = quotes.find(item => item.symbol === activePair);
    if (q && sceneRef.current) {
      const vol = Math.min(1.35, Math.max(0.3, Math.abs(q.change24hPercent || 0.4) * 1.4));
      sceneRef.current.setMarketVolatility(vol);
    }
  }, [quotes, activePair]);

  const fetchSyndicateState = useCallback(async () => {
    try {
      const res = await fetch('/api/agents/state');
      if (!res.ok) return;
      const data: SyndicateState = await res.json();
      if (Array.isArray(data.agents)) setAgents(data.agents);
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      if (data.activeCycle) setActiveCycle(data.activeCycle);
      setGeminiAvailable(Boolean(data.geminiAvailable));
    } catch {
      // Keep current local state if server is temporarily restarting
    }
  }, []);

  // Mount Three.js scene once in isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const controller = new AgentWorkspaceSceneController(container, DEFAULT_AGENTS, lang, {
      onSelectAgent: id => {
        setSelectedAgentId(id);
        if (id) {
          setCameraPreset('agent');
          setDrawerTab('agents');
          setIsDrawerOpen(true);
        }
      },
      onHoverAgent: id => {
        setHoveredAgentId(id);
      },
      onContextLost: lost => {
        setContextLost(lost);
      },
    });
    sceneRef.current = controller;

    fetchSyndicateState();

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync agent telemetry changes to 3D holographic screens
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.syncAgents(agents, lang, isRunningCycle);
    }
  }, [agents, lang, isRunningCycle]);

  // Keyboard shortcut 'H' to toggle Zen / HUD visibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.key === 'h' || e.key === 'H') &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setIsDockCollapsed(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSelectCamera = (preset: CameraPreset, agentId?: AgentId) => {
    setCameraPreset(preset);
    if (preset !== 'agent') {
      setSelectedAgentId(null);
    }
    sceneRef.current?.focusCamera(preset, agentId);
  };

  const handleSelectAgentButton = (id: AgentId) => {
    setSelectedAgentId(id);
    setCameraPreset('agent');
    setDrawerTab('agents');
    setIsDrawerOpen(true);
    sceneRef.current?.focusCamera('agent', id);
  };

  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const token = localStorage.getItem('forexai_auth_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // Ignore storage access errors
    }
    return headers;
  };

  const handleUpdateConfig = async (patch: Partial<SyndicateConfig>) => {
    try {
      const res = await fetch('/api/agents/config', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config) setConfig(data.config);
        if (data.state?.agents) setAgents(data.state.agents);
        addAuditLog(
          lang === 'vi'
            ? `Cập nhật cấu hình Nhóm Agent: ${patch.mode || `Consensus ${patch.minConsensusScore ?? config.minConsensusScore}`}`
            : `Updated Agent Syndicate config`,
          'info'
        );
      }
    } catch {
      // Ignore network hiccup
    }
  };

  const handleRunCycle = useCallback(
    async (customDirective?: string) => {
      if (isRunningCycle) return;
      setIsRunningCycle(true);
      setStatusNotice(null);

      try {
        const res = await fetch('/api/agents/run-cycle', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            symbol: activePair,
            language: lang,
            userDirective: customDirective?.trim() || undefined,
            executeIfApproved: config.mode === 'FULL_AUTO' && accountMode !== 'live',
            accountMode,
          }),
        });
        const data = await res.json();
        if (data.success && data.report) {
          setActiveCycle(data.report);
          if (data.state?.agents) setAgents(data.state.agents);
          if (data.state?.messages) setMessages(data.state.messages);
          setDrawerTab('pipeline');
          setIsDrawerOpen(true);

          if (data.report.executed) {
            playNotificationSound('success');
            setStatusNotice(
              lang === 'vi'
                ? `Đã khớp lệnh tự động ${data.report.action} ${data.report.lots} ${data.report.symbol} @ ${data.report.executionPrice}`
                : `Auto-executed ${data.report.action} ${data.report.lots} ${data.report.symbol} @ ${data.report.executionPrice}`
            );
            refreshMarketData();
          } else if (data.report.approved) {
            playNotificationSound('alert');
            setStatusNotice(
              lang === 'vi'
                ? `Chiến lược ${data.report.symbol} đạt ${data.report.consensusScore}/100 điểm đồng thuận — Chờ phê duyệt`
                : `${data.report.symbol} strategy reached ${data.report.consensusScore}/100 consensus — Ready`
            );
          } else {
            setStatusNotice(
              lang === 'vi'
                ? `Hội đồng Agent tạm chặn ${data.report.symbol}: ${data.report.rejectionReason || 'Không đủ điều kiện'}`
                : `Syndicate held ${data.report.symbol}: ${data.report.rejectionReason || 'Criteria not met'}`
            );
          }
        } else if (data.error) {
          setStatusNotice(data.error);
        }
      } catch (err: any) {
        setStatusNotice(err?.message || 'Error running multi-agent cycle');
      } finally {
        setIsRunningCycle(false);
      }
    },
    [
      isRunningCycle,
      activePair,
      lang,
      config.mode,
      accountMode,
      playNotificationSound,
      refreshMarketData,
    ]
  );

  // Autonomous FULL_AUTO background loop when active & not halted
  useEffect(() => {
    if (config.mode !== 'FULL_AUTO' || riskSettings.isTradingHalted) return;
    const timer = setInterval(() => {
      handleRunCycle();
    }, 45000);
    return () => clearInterval(timer);
  }, [config.mode, riskSettings.isTradingHalted, handleRunCycle]);

  const handleApproveCycle = async () => {
    if (!activeCycle || isApproving) return;
    setIsApproving(true);
    try {
      const res = await fetch('/api/agents/approve-cycle', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          cycleId: activeCycle.cycleId,
          accountMode: accountMode === 'live' ? 'paper' : accountMode,
        }),
      });
      const data = await res.json();
      if (data.success && data.cycle) {
        setActiveCycle(data.cycle);
        if (data.state?.agents) setAgents(data.state.agents);
        if (data.state?.messages) setMessages(data.state.messages);
        playNotificationSound('success');
        setStatusNotice(
          lang === 'vi'
            ? `Đã khớp lệnh thành công ${data.cycle.action} ${data.cycle.lots} ${data.cycle.symbol}`
            : `Order filled: ${data.cycle.action} ${data.cycle.lots} ${data.cycle.symbol}`
        );
        refreshMarketData();
      } else {
        setStatusNotice(data.error || 'Approval failed');
      }
    } catch (err: any) {
      setStatusNotice(err?.message || 'Execution error');
    } finally {
      setIsApproving(false);
    }
  };

  const selectedAgent = agents.find(a => a.id === selectedAgentId) || null;
  const hoveredAgent = agents.find(a => a.id === hoveredAgentId) || null;

  const renderVerdictBadge = (verdict: string) => {
    if (verdict === 'PASS') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#00FF88]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          PASS
        </span>
      );
    }
    if (verdict === 'VETO') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-red-400">
          <XCircle className="w-3.5 h-3.5" />
          VETO
        </span>
      );
    }
    if (verdict === 'WARN') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5" />
          WARN
        </span>
      );
    }
    return <span className="text-[11px] font-mono text-slate-400">STANDBY</span>;
  };

  return (
    <div className="relative w-full h-[calc(100vh-145px)] min-h-[580px] overflow-hidden bg-[#07090d] border-y border-white/10 select-none">
      {/* 1. Dedicated Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* WebGL Context Lost Graceful Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07090d]/95 text-slate-200 p-6">
          <div className="max-w-md text-center space-y-2 border border-white/10 rounded-xl p-6 bg-[#0d1117]">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
            <h3 className="font-semibold text-base">
              {lang === 'vi' ? 'Đang khôi phục ngữ cảnh đồ họa 3D' : 'Restoring 3D WebGL Context'}
            </h3>
            <p className="text-xs text-slate-400">
              {lang === 'vi'
                ? 'Trình duyệt đang tạm giải phóng GPU. Dữ liệu chiến lược vẫn được bảo toàn.'
                : 'GPU context paused by browser. Strategy pipeline remains intact.'}
            </p>
          </div>
        </div>
      )}

      {/* 2. Top-Left Minimal Floating Header (No backdrop-filter, No pulsing dots) */}
      <div className="absolute top-4 left-4 z-10 pointer-events-auto max-w-[min(460px,calc(100vw-160px))]">
        <div className="bg-[#0b0e14]/92 border border-white/12 rounded-xl px-4 py-2.5 shadow-xl">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-[#00FF88] shrink-0" />
            <h1 className="text-sm font-semibold text-white tracking-tight truncate">
              {lang === 'vi'
                ? 'Hội Đồng Agent Chiến Lược 3D'
                : '3D Multi-Agent Strategy Syndicate'}
            </h1>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums flex-wrap">
            <span>{activePair}</span>
            <span aria-hidden="true">·</span>
            <span>{config.mode.replace('_', '-')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#00FF88]">
              {activeCycle
                ? `${activeCycle.consensusScore}/100`
                : lang === 'vi'
                ? '6 Agent Sẵn Sàng'
                : '6 Agents Ready'}
            </span>
            {geminiAvailable && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-400">Gemini 4 Live</span>
              </>
            )}
          </div>
        </div>

        {/* Hover Tooltip when pointing at a 3D Agent Station */}
        {hoveredAgent && (
          <div className="mt-2 bg-[#0b0e14]/95 border border-white/15 rounded-lg px-3 py-2 text-xs shadow-lg">
            <div className="font-semibold text-white">
              {hoveredAgent.code}. {lang === 'vi' ? hoveredAgent.nameVi : hoveredAgent.nameEn}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {lang === 'vi' ? hoveredAgent.roleVi : hoveredAgent.roleEn} · {hoveredAgent.confidence}%
            </div>
          </div>
        )}

        {/* Transient status notice */}
        {statusNotice && (
          <div className="mt-2 bg-[#0b0e14]/95 border border-[#00FF88]/40 rounded-lg px-3 py-2 text-xs text-slate-100 flex items-center justify-between gap-3">
            <span className="line-clamp-2">{statusNotice}</span>
            <button
              onClick={() => setStatusNotice(null)}
              className="text-slate-400 hover:text-white shrink-0"
              aria-label="Close notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 3. Top-Right Utility Controls (Inspector Drawer & Zen Toggle) */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2 pointer-events-auto">
        <button
          onClick={() => setIsDrawerOpen(prev => !prev)}
          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
            isDrawerOpen
              ? 'bg-[#00FF88] text-[#07090d] border-[#00FF88] font-semibold'
              : 'bg-[#0b0e14]/92 text-slate-200 border-white/12 hover:border-white/30'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Chi Tiết A-Z' : 'A-Z Inspector'}</span>
        </button>

        <button
          onClick={() => setIsDockCollapsed(prev => !prev)}
          className="px-2.5 py-2 rounded-lg text-xs font-medium bg-[#0b0e14]/92 text-slate-300 border border-white/12 hover:border-white/30 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          title={lang === 'vi' ? 'Ẩn/Hiện bảng điều khiển (Phím H)' : 'Toggle HUD (H)'}
        >
          {isDockCollapsed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Zen</span>
        </button>
      </div>

      {/* 4. Slide-Over Right Inspector Drawer (Only visible when opened; never covers center) */}
      {isDrawerOpen && (
        <aside
          aria-label="Multi-Agent Strategy Inspector"
          className="absolute top-16 right-4 bottom-24 z-20 w-[min(420px,calc(100vw-32px))] bg-[#0b0e14]/95 border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
        >
          {/* Drawer Header & Tabs */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div className="flex items-center gap-1 bg-[#141821] p-1 rounded-lg">
              {(
                [
                  { id: 'pipeline', label: lang === 'vi' ? 'Quy Trình A-Z' : 'A-Z Pipeline' },
                  { id: 'agents', label: lang === 'vi' ? '6 Agent' : '6 Agents' },
                  { id: 'command', label: lang === 'vi' ? 'Chỉ Huy' : 'Command' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setDrawerTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    drawerTab === tab.id
                      ? 'bg-[#00FF88] text-[#07090d] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setIsDrawerOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {drawerTab === 'pipeline' && (
              <>
                {!activeCycle ? (
                  <div className="text-center py-8 space-y-3 border border-white/10 rounded-xl bg-[#10141c] p-5">
                    <Bot className="w-8 h-8 text-[#00FF88] mx-auto" />
                    <div className="text-sm font-semibold text-white">
                      {lang === 'vi'
                        ? 'Chưa có chu kỳ chiến lược nào được chạy'
                        : 'No Strategy Cycle Executed Yet'}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {lang === 'vi'
                        ? 'Nhấn "Chạy Chu Kỳ A-Z" ở thanh điều khiển bên dưới để 6 Agent quét thị trường, phản biện và tổng hợp lệnh chuẩn quỹ.'
                        : 'Click "Run A-Z Cycle" in the bottom dock to orchestrate all 6 agents from macro scan to execution.'}
                    </p>
                    <button
                      onClick={() => handleRunCycle()}
                      disabled={isRunningCycle}
                      className="px-4 py-2 rounded-lg bg-[#00FF88] text-[#07090d] text-xs font-semibold hover:bg-[#00e67a] transition-colors"
                    >
                      {isRunningCycle
                        ? lang === 'vi'
                          ? 'Đang phối hợp 6 Agent...'
                          : 'Coordinating...'
                        : lang === 'vi'
                        ? 'Khởi Chạy Ngay'
                        : 'Run First Cycle'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Cycle Executive Summary */}
                    <div className="border border-white/10 rounded-xl bg-[#10141c] p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-mono text-slate-400">
                            {activeCycle.symbol} · {activeCycle.timeframe} · {activeCycle.cycleId}
                          </div>
                          <div className="text-base font-bold text-white mt-0.5 flex items-center gap-2">
                            <span
                              className={
                                activeCycle.action === 'BUY'
                                  ? 'text-[#00FF88]'
                                  : activeCycle.action === 'SELL'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                              }
                            >
                              {activeCycle.action}
                            </span>
                            <span className="text-slate-400 text-xs font-normal font-mono tabular-nums">
                              {activeCycle.lots} lots · R:R 1:{activeCycle.riskRewardRatio}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">
                            {lang === 'vi' ? 'Đồng thuận' : 'Consensus'}
                          </div>
                          <div className="text-lg font-bold font-mono tabular-nums text-[#00FF88]">
                            {activeCycle.consensusScore}/100
                          </div>
                        </div>
                      </div>

                      {/* Trade Levels Grid */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs font-mono tabular-nums">
                        <div>
                          <div className="text-[10px] text-slate-400">ENTRY</div>
                          <div className="text-white font-semibold">{activeCycle.entryPrice}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">STOP LOSS</div>
                          <div className="text-red-400 font-semibold">{activeCycle.stopLoss}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">TAKE PROFIT</div>
                          <div className="text-[#00FF88] font-semibold">{activeCycle.takeProfit}</div>
                        </div>
                      </div>

                      {/* Real Backtest Validation Strip */}
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-2 border-t border-white/10">
                        <span>WR: {activeCycle.backtestValidation.winRate}%</span>
                        <span>PF: {activeCycle.backtestValidation.profitFactor}</span>
                        <span>Sharpe: {activeCycle.backtestValidation.sharpeRatio}</span>
                        <span>DD: {activeCycle.backtestValidation.maxDrawdownPercent}%</span>
                      </div>

                      {/* Executive Brief */}
                      <p className="text-xs text-slate-200 leading-relaxed pt-2 border-t border-white/10">
                        {activeCycle.executiveBrief}
                      </p>
                      <div className="text-[10px] font-mono text-slate-400">
                        {activeCycle.aiSynthesisStatus === 'GEMINI_LIVE'
                          ? 'Synthesized by Gemini 4 Hydrogen + Quant Engine'
                          : 'Synthesized by Quantitative Institutional Engine'}
                      </div>

                      {/* Approve & Execute Button */}
                      {activeCycle.approved && !activeCycle.executed && (
                        <button
                          onClick={handleApproveCycle}
                          disabled={isApproving}
                          className="w-full py-2.5 px-4 rounded-lg bg-[#00FF88] hover:bg-[#00e67a] text-[#07090d] font-semibold text-xs transition-colors flex items-center justify-center gap-2"
                        >
                          <Zap className="w-4 h-4" />
                          <span>
                            {isApproving
                              ? lang === 'vi'
                                ? 'Đang khớp lệnh...'
                                : 'Executing...'
                              : lang === 'vi'
                              ? `Phê Duyệt & Khớp Lệnh ${activeCycle.action} ${activeCycle.symbol}`
                              : `Approve & Execute ${activeCycle.action} ${activeCycle.symbol}`}
                          </span>
                        </button>
                      )}

                      {activeCycle.executed && (
                        <div className="p-2.5 rounded-lg bg-[#00FF88]/10 border border-[#00FF88]/30 text-[#00FF88] text-xs font-mono">
                          {lang === 'vi'
                            ? `Đã khớp lệnh thành công @ ${activeCycle.executionPrice} (ID: ${activeCycle.executionOrderId?.slice(0, 12)})`
                            : `Executed @ ${activeCycle.executionPrice} (ID: ${activeCycle.executionOrderId?.slice(0, 12)})`}
                        </div>
                      )}
                    </div>

                    {/* 6-Stage Breakdown */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-300">
                        {lang === 'vi' ? 'Nhật Ký Phối Hợp 6 Tầng A-Z' : '6-Stage Pipeline Breakdown'}
                      </div>
                      {activeCycle.stageOutputs.map(stage => {
                        const agentInfo = agents.find(a => a.id === stage.agentId);
                        return (
                          <div
                            key={stage.stage}
                            className="border border-white/10 rounded-lg bg-[#10141c] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() => handleSelectAgentButton(stage.agentId)}
                                className="text-xs font-semibold text-white hover:text-[#00FF88] text-left truncate"
                              >
                                {stage.stage}.{' '}
                                {lang === 'vi' ? agentInfo?.nameVi : agentInfo?.nameEn}
                              </button>
                              {renderVerdictBadge(stage.verdict)}
                            </div>
                            <div className="text-[11px] font-medium text-slate-300">
                              {stage.headline}
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {stage.detail}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {drawerTab === 'agents' && (
              <div className="space-y-3">
                {selectedAgent && (
                  <div className="border border-[#00FF88]/40 rounded-xl bg-[#10141c] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-mono text-[#00FF88]">
                        AGENT {selectedAgent.code} · {selectedAgent.specialty}
                      </div>
                      {renderVerdictBadge(selectedAgent.lastVerdict)}
                    </div>
                    <div className="text-sm font-semibold text-white">
                      {lang === 'vi' ? selectedAgent.nameVi : selectedAgent.nameEn}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {selectedAgent.lastOutput}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px] font-mono">
                      {Object.entries(selectedAgent.metrics).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="text-slate-400 uppercase">{k}:</span>
                          <span className="text-white">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="text-xs font-semibold text-slate-300">
                  {lang === 'vi' ? 'Danh Sách 6 Agent Trong Workspace' : 'All 6 Syndicate Agents'}
                </div>
                <div className="space-y-2">
                  {agents.map(a => (
                    <button
                      key={a.id}
                      onClick={() => handleSelectAgentButton(a.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        selectedAgentId === a.id
                          ? 'bg-[#161d29] border-[#00FF88]/50'
                          : 'bg-[#10141c] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">
                          {a.code}. {lang === 'vi' ? a.nameVi : a.nameEn}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-300">
                          {a.confidence}%
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 truncate">
                        {a.currentTask}
                      </div>
                    </button>
                  ))}
                </div>

                {messages.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="text-xs font-semibold text-slate-300">
                      {lang === 'vi' ? 'Luồng Giao Tiếp Nội Bộ' : 'Inter-Agent Handoff Bus'}
                    </div>
                    {messages.slice(0, 8).map(m => (
                      <div
                        key={m.id}
                        className="text-[11px] border-b border-white/5 pb-2 space-y-0.5"
                      >
                        <div className="font-mono text-slate-300 font-semibold">{m.title}</div>
                        <div className="text-slate-400 leading-snug">{m.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'command' && (
              <div className="space-y-4">
                {/* Strategic Directive Input */}
                <div className="border border-white/10 rounded-xl bg-[#10141c] p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-white">
                    {lang === 'vi'
                      ? 'Ra Lệnh Chiến Lược Cho Nhóm Agent'
                      : 'Issue Strategic Directive'}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'vi'
                      ? 'Nhập chỉ thị cụ thể để 6 Agent phân tích, kiểm thử Backtest và phản biện trực tiếp trên cặp tiền đang chọn.'
                      : 'Send a custom directive for the 6-agent syndicate to evaluate, backtest, and synthesize.'}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={directiveInput}
                      onChange={e => setDirectiveInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && directiveInput.trim()) {
                          handleRunCycle(directiveInput);
                          setDirectiveInput('');
                        }
                      }}
                      placeholder={
                        lang === 'vi'
                          ? 'Ví dụ: Tìm kèo SMC R:R > 2.2 cho XAUUSD...'
                          : 'e.g., Find SMC setup with R:R > 2.2 on XAUUSD...'
                      }
                      className="flex-1 bg-[#07090d] border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#00FF88]"
                    />
                    <button
                      onClick={() => {
                        if (directiveInput.trim()) {
                          handleRunCycle(directiveInput);
                          setDirectiveInput('');
                        }
                      }}
                      disabled={isRunningCycle || !directiveInput.trim()}
                      className="px-3 py-2 rounded-lg bg-[#00FF88] text-[#07090d] font-semibold text-xs disabled:opacity-40"
                      aria-label="Send directive"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Governance Threshold Controls */}
                <div className="border border-white/10 rounded-xl bg-[#10141c] p-3.5 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Sliders className="w-3.5 h-3.5 text-[#00FF88]" />
                    <span>
                      {lang === 'vi'
                        ? 'Tham Số Phê Duyệt Tự Động'
                        : 'Autonomous Governance Parameters'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="text-slate-400">
                        {lang === 'vi' ? 'Ngưỡng đồng thuận tối thiểu' : 'Min Consensus Score'}
                      </span>
                      <span className="text-[#00FF88] font-semibold">
                        {config.minConsensusScore}/100
                      </span>
                    </div>
                    <input
                      type="range"
                      min={65}
                      max={95}
                      step={5}
                      value={config.minConsensusScore}
                      onChange={e =>
                        handleUpdateConfig({ minConsensusScore: Number(e.target.value) })
                      }
                      className="w-full accent-[#00FF88] cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="text-slate-400">
                        {lang === 'vi' ? 'Rủi ro mỗi lệnh (% Vốn)' : 'Risk Per Trade (% Equity)'}
                      </span>
                      <span className="text-sky-400 font-semibold">
                        {config.riskPerTradePercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={2.0}
                      step={0.25}
                      value={config.riskPerTradePercent}
                      onChange={e =>
                        handleUpdateConfig({ riskPerTradePercent: Number(e.target.value) })
                      }
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1 border-t border-white/10">
                    <span>
                      {lang === 'vi'
                        ? 'Tổng hợp chiến lược bằng Gemini AI'
                        : 'Enable Gemini AI Synthesis'}
                    </span>
                    <input
                      type="checkbox"
                      checked={config.useGeminiSynthesis}
                      onChange={e =>
                        handleUpdateConfig({ useGeminiSynthesis: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#00FF88]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* 5. Unified Collapsible Bottom Control Dock (Zero Center Viewport Occlusion) */}
      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(960px,94vw)] pointer-events-auto transition-transform duration-300 ease-out ${
          isDockCollapsed ? 'translate-y-[calc(100%+20px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Handle attached cleanly to top edge of dock */}
        <div className="flex justify-center -mb-px">
          <button
            onClick={() => setIsDockCollapsed(prev => !prev)}
            className="px-3.5 py-1 rounded-t-lg bg-[#0b0e14]/95 border border-b-0 border-white/15 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5"
          >
            {isDockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#00FF88]" />
                <span>{lang === 'vi' ? 'Mở Bảng Điều Khiển' : 'Show Controls'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                <span>{lang === 'vi' ? 'Thu Gọn' : 'Hide Controls'}</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Surface */}
        <div className="bg-[#0b0e14]/94 border border-white/15 rounded-2xl p-3 shadow-2xl space-y-2.5">
          {/* Primary Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Symbol Selector */}
            <div className="flex items-center gap-1 bg-[#141821] p-1 rounded-lg">
              {TARGET_PAIRS.map(sym => (
                <button
                  key={sym}
                  onClick={() => {
                    setActivePair(sym);
                    setSelectedSymbol(sym);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activePair === sym
                      ? 'bg-white text-[#07090d]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>

            {/* Syndicate Mode Switcher */}
            <div className="flex items-center gap-1 bg-[#141821] p-1 rounded-lg">
              {(
                [
                  { id: 'OBSERVE', label: lang === 'vi' ? 'Quan sát' : 'Observe' },
                  { id: 'SEMI_AUTO', label: lang === 'vi' ? 'Bán tự động' : 'Semi-Auto' },
                  { id: 'FULL_AUTO', label: lang === 'vi' ? 'Tự động A-Z' : 'Full-Auto' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  onClick={() => handleUpdateConfig({ mode: m.id })}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    config.mode === m.id
                      ? m.id === 'FULL_AUTO'
                        ? 'bg-[#00FF88] text-[#07090d] font-semibold'
                        : 'bg-sky-500 text-[#07090d] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Camera Presets */}
            <div className="hidden lg:flex items-center gap-1 bg-[#141821] p-1 rounded-lg">
              {(
                [
                  { id: 'command', label: lang === 'vi' ? 'Toàn cảnh' : 'Command' },
                  { id: 'blueprint', label: lang === 'vi' ? 'Từ trên' : 'Top' },
                  { id: 'core', label: lang === 'vi' ? 'Lõi AI' : 'Core' },
                ] as const
              ).map(cam => (
                <button
                  key={cam.id}
                  onClick={() => handleSelectCamera(cam.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-white/15 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                onClick={() => handleSelectCamera('command')}
                className="p-1.5 rounded-md text-slate-400 hover:text-white"
                title={lang === 'vi' ? 'Đặt lại góc nhìn' : 'Reset Camera'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Primary CTA: Run A-Z Cycle */}
            <button
              id="run-agent-cycle-btn"
              onClick={() => handleRunCycle()}
              disabled={isRunningCycle}
              className="px-4 py-2 rounded-lg bg-[#00FF88] hover:bg-[#00e67a] disabled:opacity-50 text-[#07090d] text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {isRunningCycle
                  ? lang === 'vi'
                    ? 'Đang Chạy A-Z...'
                    : 'Running A-Z...'
                  : lang === 'vi'
                  ? 'Chạy Chiến Lược A-Z'
                  : 'Run A-Z Cycle'}
              </span>
            </button>
          </div>

          {/* 6-Agent Quick Focus Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-2 border-t border-white/10">
            {agents.map(agent => {
              const isSelected = selectedAgentId === agent.id;
              return (
                <button
                  key={agent.id}
                  onClick={() => handleSelectAgentButton(agent.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    isSelected
                      ? 'bg-[#161d29] border-[#00FF88]/60 text-white'
                      : 'bg-[#10141c] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span style={{ color: agent.accentColor }}>{agent.code}</span>
                    <span
                      className={
                        agent.lastVerdict === 'PASS'
                          ? 'text-[#00FF88]'
                          : agent.lastVerdict === 'VETO'
                          ? 'text-red-400'
                          : agent.lastVerdict === 'WARN'
                          ? 'text-amber-400'
                          : 'text-slate-500'
                      }
                    >
                      {agent.lastVerdict}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium truncate mt-0.5">
                    {lang === 'vi'
                      ? agent.nameVi.split(' ').slice(0, 3).join(' ')
                      : agent.nameEn.split(' ').slice(0, 2).join(' ')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Collapsed Dock Floating Restore Pill */}
      {isDockCollapsed && (
        <button
          onClick={() => setIsDockCollapsed(false)}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 px-4 py-2 rounded-lg bg-[#0b0e14]/92 border border-white/15 text-xs font-medium text-slate-200 hover:text-white flex items-center gap-2 shadow-xl pointer-events-auto"
        >
          <ChevronUp className="w-3.5 h-3.5 text-[#00FF88]" />
          <span>{lang === 'vi' ? 'Mở Điều Khiển 3D (H)' : 'Show 3D Controls (H)'}</span>
        </button>
      )}
    </div>
  );
};
