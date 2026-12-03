import React, { useState, useEffect, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useSyncedSecondNow, computeKillzoneLiveCountdown } from '../../utils/countdownClock';
import {
  FairValueGap,
  LiquiditySweepEvent,
  SessionKillzone,
  SMCConfluenceSetup,
  SMCLiquidityHeatmapPair,
} from '../../types/smc';
import {
  Radar,
  Zap,
  Target,
  Flame,
  Clock,
  Shield,
  Layers,
  TrendingUp,
  TrendingDown,
  Activity,
  Send,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  SlidersHorizontal,
  ChevronRight,
  Eye,
  Radio,
  Share2,
} from 'lucide-react';

export const SMCLiquidityRadarTab: React.FC = () => {
  const {
    quotes,
    openOrderModal,
    addAuditLog,
    playNotificationSound,
    pwaLifecycle,
    language,
    t,
  } = useTrading();

  // Active Sub-view inside SMC Radar
  const [activeSubTab, setActiveSubTab] = useState<'setups' | 'fvg' | 'sweeps' | 'heatmap' | 'killzones' | 'telegram'>('setups');
  
  // Data states (hydrated from real server SMC engine on /api/market/smc)
  const [killzones, setKillzones] = useState<SessionKillzone[]>([]);
  const [fvgList, setFvgList] = useState<FairValueGap[]>([]);
  const [sweeps, setSweeps] = useState<LiquiditySweepEvent[]>([]);
  const [setups, setSetups] = useState<SMCConfluenceSetup[]>([]);
  const [heatmapPairs, setHeatmapPairs] = useState<SMCLiquidityHeatmapPair[]>([]);
  const [smcComputeMs, setSmcComputeMs] = useState<number | null>(null);
  const [isRefreshingSmc, setIsRefreshingSmc] = useState<boolean>(false);

  // Filter states
  const [selectedSymbolFilter, setSelectedSymbolFilter] = useState<string>('ALL');
  const [selectedTfFilter, setSelectedTfFilter] = useState<string>('ALL');
  const [fvgStatusFilter, setFvgStatusFilter] = useState<string>('ALL');

  // Webhook alert states
  const [webhookChannel, setWebhookChannel] = useState<string>('Telegram VIP Bot');
  const [webhookDestination, setWebhookDestination] = useState<string>('@smc_signals_quant');
  const [isSendingWebhook, setIsSendingWebhook] = useState<boolean>(false);
  const [webhookSuccessMessage, setWebhookSuccessMessage] = useState<string | null>(null);

  const smcFetchInFlightRef = React.useRef<boolean>(false);
  const lastSmcResumeAtRef = React.useRef<number>(pwaLifecycle.lastResumeAt);

  const fetchLiveSmcData = React.useCallback(async () => {
    if (smcFetchInFlightRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    smcFetchInFlightRef.current = true;
    setIsRefreshingSmc(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch('/api/market/smc', {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.setups) && data.setups.length > 0) setSetups(data.setups);
        if (Array.isArray(data.fvgList)) setFvgList(data.fvgList);
        if (Array.isArray(data.sweeps)) setSweeps(data.sweeps);
        if (Array.isArray(data.heatmapPairs) && data.heatmapPairs.length > 0) setHeatmapPairs(data.heatmapPairs);
        if (Array.isArray(data.killzones) && data.killzones.length > 0) setKillzones(data.killzones);
        if (typeof data.computeMs === 'number') setSmcComputeMs(data.computeMs);
      }
    } catch {
      // Retain last valid SMC state on transient network error
    } finally {
      clearTimeout(timeoutId);
      smcFetchInFlightRef.current = false;
      setIsRefreshingSmc(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveSmcData();
    const timer = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchLiveSmcData();
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchLiveSmcData]);

  useEffect(() => {
    if (pwaLifecycle.lastResumeAt !== lastSmcResumeAtRef.current) {
      lastSmcResumeAtRef.current = pwaLifecycle.lastResumeAt;
      if (pwaLifecycle.isOnline) {
        fetchLiveSmcData();
      }
    }
  }, [pwaLifecycle.lastResumeAt, pwaLifecycle.isOnline, fetchLiveSmcData]);

  // Wall-clock synced 1Hz Killzone live countdown matrix
  const nowMs = useSyncedSecondNow();
  const liveKillzones = useMemo(() => {
    return killzones.map(kz => {
      const live = computeKillzoneLiveCountdown(kz.timeUtc, nowMs);
      return {
        ...kz,
        status: live.status,
        formattedCountdown: live.formattedCountdown,
        minutesRemaining: Math.round(live.secondsRemaining / 60),
        progressPercent: live.progressPercent,
        nextActionLabel: live.nextActionLabel,
      };
    });
  }, [killzones, nowMs]);

  // Sync real-time quotes to setups & heatmap
  useEffect(() => {
    setHeatmapPairs(prev =>
      prev.map(p => {
        const liveQ = quotes.find(q => q.symbol === p.symbol);
        if (liveQ) {
          return {
            ...p,
            currentPrice: liveQ.bid,
            change24h: liveQ.changePercent24h,
          };
        }
        return p;
      })
    );
  }, [quotes]);

  // Handle 1-Click Open Smart Order Execution Modal
  const handleExecuteSMC = (setup: SMCConfluenceSetup) => {
    playNotificationSound?.('success');
    addAuditLog(`[SMC Radar] Mở Smart Order cho ${setup.symbol} (${setup.bias}) tại OTE: ${setup.optimalEntryPrice}`, 'info');
    
    openOrderModal({
      symbol: setup.symbol,
      defaultType: setup.bias.includes('BULLISH') ? 'BUY' : 'SELL',
      defaultLots: 0.5,
      signal: {
        id: setup.id,
        symbol: setup.symbol,
        action: setup.bias.includes('BULLISH') ? 'BUY' : 'SELL',
        timeframe: (setup.timeframe as any) || 'H1',
        entryZone: `${setup.entryZoneLow} - ${setup.entryZoneHigh}`,
        stopLoss: setup.invalidationSL,
        takeProfit1: setup.tp1LiquidityTarget,
        takeProfit2: setup.tp2HtfTarget,
        takeProfit3: setup.tp3ExpansionTarget,
        riskRewardRatio: setup.tp1Ratio,
        strategyName: `SMC Institutional ${setup.grade} (${setup.institutionalIntent})`,
        confidenceScore: setup.confluenceScore,
        marketRegime: 'Strong Bullish Trend',
        reasoning: setup.reasoning,
        suggestedLotSize: 0.5,
        status: 'ACTIVE',
        timestamp: setup.timestamp,
        expiresAt: setup.timestamp + 3600000 * 4,
      },
    });
  };

  // Dispatch Instant Telegram / Webhook Alert
  const handleDispatchTelegramAlert = async (setup: SMCConfluenceSetup) => {
    if (!setup) return;
    setIsSendingWebhook(true);
    try {
      const res = await fetch('/api/smc/trigger-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setupId: setup.id,
          symbol: setup.symbol,
          channel: webhookChannel,
          destination: webhookDestination,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        playNotificationSound?.('success');
        setWebhookSuccessMessage(data.message || 'Đã phát cảnh báo thành công!');
        addAuditLog(`[SMC Dispatcher] Đã phát sóng cảnh báo ${setup.symbol} tới ${webhookDestination}`, 'success');
      } else {
        setWebhookSuccessMessage(`Không thể gửi cảnh báo: ${data?.error || `HTTP ${res.status}`}`);
        addAuditLog(`[SMC Dispatcher] Lỗi gửi cảnh báo ${setup.symbol}: ${data?.error || res.status}`, 'danger');
      }
      setTimeout(() => setWebhookSuccessMessage(null), 5000);
    } catch (err: any) {
      setWebhookSuccessMessage(`Lỗi kết nối máy chủ webhook: ${err?.message || 'Network Error'}`);
      setTimeout(() => setWebhookSuccessMessage(null), 5000);
    } finally {
      setIsSendingWebhook(false);
    }
  };

  // Filtered setups
  const filteredSetups = useMemo(() => {
    return setups.filter(s => {
      if (selectedSymbolFilter !== 'ALL' && s.symbol !== selectedSymbolFilter) return false;
      return true;
    });
  }, [setups, selectedSymbolFilter]);

  // Filtered FVG list
  const filteredFvgs = useMemo(() => {
    return fvgList.filter(f => {
      if (selectedSymbolFilter !== 'ALL' && f.symbol !== selectedSymbolFilter) return false;
      if (selectedTfFilter !== 'ALL' && f.timeframe !== selectedTfFilter) return false;
      if (fvgStatusFilter !== 'ALL' && f.status !== fvgStatusFilter) return false;
      return true;
    });
  }, [fvgList, selectedSymbolFilter, selectedTfFilter, fvgStatusFilter]);

  return (
    <div className="space-y-6 px-3 sm:px-6 py-4">
      {/* Top Banner: Institutional SMC Liquidity Header */}
      <div className="bg-gradient-to-r from-[#0E1318] via-[#121820] to-[#0A0D12] border border-[#00FF88]/20 rounded-2xl p-4 sm:p-6 shadow-[0_4px_24px_rgba(0,0,0,0.4)] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#00FF88]/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping" />
                SMC ORDER FLOW & LIQUIDITY RADAR v4.5
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                ICT Killzones 24/7
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <Radar className="w-6 h-6 text-[#00FF88]" />
              {language === 'vi' ? 'Radar Thanh Khoản & Dòng Tiền Thông Minh (SMC)' : 'Smart Money Concepts & Liquidity Radar'}
            </h1>
            <p className="text-xs sm:text-sm text-white/60 mt-1 max-w-2xl">
              {language === 'vi'
                ? 'Tự động quét Fair Value Gap (FVG), Order Block (OB), Quét thanh khoản BSL/SSL và bẫy giá Judas Swing chuẩn xác theo thời gian thực.'
                : 'Automated real-time scanner for Fair Value Gaps, Institutional Order Blocks, Liquidity Sweeps, and Judas Swings across major FX pairs & Gold.'}
            </p>
          </div>

          {/* Real Dynamic Institutional SMC Stats Counter */}
          {(() => {
            const activeKz = liveKillzones.find(k => k.status === 'ACTIVE_NOW');
            const freshFvgCount = fvgList.filter(f => f.status !== 'FULLY_MITIGATED').length;
            const confirmedSweeps = sweeps.length;
            const ratios = setups
              .map(s => parseFloat(String(s.tp1Ratio || '').replace('1:', '')))
              .filter(n => Number.isFinite(n) && n > 0);
            const avgRr = ratios.length > 0 ? (ratios.reduce((a, b) => a + b, 0) / ratios.length).toFixed(2) : '--';

            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div className="bg-[#161B22]/80 border border-white/5 p-2.5 rounded-xl text-center">
                  <div className="text-[10px] font-mono uppercase text-white/40">Active Killzone</div>
                  <div className="text-xs font-mono font-bold text-[#00FF88] mt-0.5 flex items-center justify-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${activeKz ? 'bg-[#00FF88]' : 'bg-amber-400'}`} />
                    {activeKz ? activeKz.session : 'Off-Session'}
                  </div>
                </div>
                <div className="bg-[#161B22]/80 border border-white/5 p-2.5 rounded-xl text-center">
                  <div className="text-[10px] font-mono uppercase text-white/40">Unfilled FVGs</div>
                  <div className="text-sm font-mono font-bold text-amber-400 mt-0.5">{freshFvgCount} Vùng</div>
                </div>
                <div className="bg-[#161B22]/80 border border-white/5 p-2.5 rounded-xl text-center">
                  <div className="text-[10px] font-mono uppercase text-white/40">BOS / Sweeps</div>
                  <div className="text-sm font-mono font-bold text-blue-400 mt-0.5">{confirmedSweeps} Sự kiện</div>
                </div>
                <div className="bg-[#161B22]/80 border border-white/5 p-2.5 rounded-xl text-center">
                  <div className="text-[10px] font-mono uppercase text-white/40">Avg SMC R:R</div>
                  <div className="text-sm font-mono font-bold text-[#00FF88] mt-0.5">1 : {avgRr}</div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Sub-Navigation Pills */}
        <div className="flex items-center gap-1.5 mt-5 overflow-x-auto pb-1 scrollbar-none border-t border-white/5 pt-3">
          <button
            onClick={() => setActiveSubTab('setups')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'setups'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Kèo Vào Lệnh SMC (A+)' : 'SMC A+ Setups'}
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-black/20 font-bold">
              {setups.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('fvg')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'fvg'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Ma Trận Fair Value Gap (FVG)' : 'FVG Imbalance Matrix'}
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-black/20 font-bold">
              {fvgList.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('sweeps')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'sweeps'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Quét Thanh Khoản (BSL/SSL)' : 'Liquidity Sweeps'}
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-black/20 font-bold">
              {sweeps.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('heatmap')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'heatmap'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Bản Đồ Nhiệt Premium/Discount' : 'Premium / Discount Heatmap'}
          </button>

          <button
            onClick={() => setActiveSubTab('killzones')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'killzones'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Đồng Hồ ICT Killzones' : 'ICT Killzone Timers'}
          </button>

          <button
            onClick={() => setActiveSubTab('telegram')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeSubTab === 'telegram'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)] font-bold'
                : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Send className="w-3.5 h-3.5 text-sky-400" />
            {language === 'vi' ? 'Telegram Webhook Bot' : 'Telegram Signals Bot'}
          </button>
        </div>
      </div>

      {/* Quick Pair Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121418] border border-white/10 p-3 rounded-xl">
        <div className="flex items-center gap-2 overflow-x-auto py-0.5 scrollbar-none">
          <span className="text-xs font-mono text-white/40 uppercase font-bold mr-1 flex items-center gap-1">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Cặp Tiền:
          </span>
          {['ALL', 'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'BTCUSD'].map(sym => (
            <button
              key={sym}
              onClick={() => setSelectedSymbolFilter(sym)}
              className={`px-2.5 py-1 rounded text-xs font-mono transition-all ${
                selectedSymbolFilter === sym
                  ? 'bg-white/20 text-white font-bold border border-white/30'
                  : 'bg-white/5 text-white/50 hover:text-white'
              }`}
            >
              {sym === 'ALL' ? 'Tất Cả Cặp' : sym}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLiveSmcData}
            disabled={isRefreshingSmc}
            className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/5 hover:bg-white/10 text-white/70 border border-white/10 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshingSmc ? 'animate-spin text-[#00FF88]' : ''}`} />
            <span>Quét lại</span>
          </button>
          <span className="text-xs font-mono text-white/40">Engine Compute:</span>
          <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
            {smcComputeMs !== null ? `${smcComputeMs}ms Live OHLCV` : 'Live OHLCV Engine'}
          </span>
        </div>
      </div>

      {/* Webhook notification banner */}
      {webhookSuccessMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs font-mono flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{webhookSuccessMessage}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. SUB-TAB: LIVE SMC CONFLUENCE SETUPS (A+ GRADE) */}
      {/* ========================================================================= */}
      {activeSubTab === 'setups' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white uppercase font-mono tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00FF88]" />
              Thiết Lập Giao Dịch SMC Chuẩn Định Chế (High-Confluence A+ Setups)
            </h2>
            <span className="text-xs font-mono text-white/50">
              Đã lọc {filteredSetups.length} cơ hội tiềm năng
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredSetups.map(setup => {
              const isBullish = setup.bias.includes('BULLISH');

              return (
                <div
                  key={setup.id}
                  className="bg-[#121418] border border-white/10 hover:border-[#00FF88]/40 rounded-xl p-4 sm:p-5 transition-all shadow-md flex flex-col justify-between group"
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-white/5 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-mono font-black text-white group-hover:text-[#00FF88] transition-colors">
                            {setup.symbol}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white/70">
                            {setup.timeframe}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold flex items-center gap-1 ${
                              isBullish
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-red-500/15 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {isBullish ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                            {setup.bias.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-white/50 mt-1 flex items-center gap-1.5">
                          <Target className="w-3 h-3 text-[#00FF88]" />
                          <span>Hành vi: <strong className="text-white/80">{setup.institutionalIntent}</strong></span>
                        </div>
                      </div>

                      {/* Confluence Score Pill */}
                      <div className="text-right">
                        <div className="text-[10px] font-mono text-white/40 uppercase">Confluence</div>
                        <div className="text-base font-mono font-black text-[#00FF88]">
                          {setup.confluenceScore}%
                        </div>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-[#00FF88]/20 text-[#00FF88]">
                          GRADE {setup.grade}
                        </span>
                      </div>
                    </div>

                    {/* Price Matrix Grid */}
                    <div className="grid grid-cols-3 gap-2 my-3.5 bg-[#171A20] p-3 rounded-lg border border-white/5">
                      <div>
                        <div className="text-[10px] font-mono text-white/40 uppercase">Vùng Vào Lệnh (OTE)</div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-white mt-0.5">
                          {setup.optimalEntryPrice}
                        </div>
                        <div className="text-[10px] font-mono text-white/40">
                          {setup.entryZoneLow} - {setup.entryZoneHigh}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-mono text-red-400 uppercase">Cắt Lỗ (Invalidation SL)</div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-red-400 mt-0.5">
                          {setup.invalidationSL}
                        </div>
                        <div className="text-[10px] font-mono text-red-400/70">
                          -{setup.slPips} pips
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-mono text-emerald-400 uppercase">Mục Tiêu TP1 (R:R {setup.tp1Ratio})</div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-emerald-400 mt-0.5">
                          {setup.tp1LiquidityTarget}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-400/70">
                          +{setup.tp1Pips} pips
                        </div>
                      </div>
                    </div>

                    {/* Multi-Target SMC Roadmap */}
                    <div className="space-y-1.5 mb-3.5 text-xs font-mono">
                      <div className="flex items-center justify-between text-white/60 bg-white/5 px-2.5 py-1 rounded">
                        <span>🎯 TP2 (HTF Liquidity Pool):</span>
                        <strong className="text-emerald-400">{setup.tp2HtfTarget} (+{setup.tp2Pips}p / R:R {setup.tp2Ratio})</strong>
                      </div>
                      <div className="flex items-center justify-between text-white/60 bg-white/5 px-2.5 py-1 rounded">
                        <span>🚀 TP3 (Expansion Target):</span>
                        <strong className="text-emerald-400">{setup.tp3ExpansionTarget} (+{setup.tp3Pips}p / R:R {setup.tp3Ratio})</strong>
                      </div>
                    </div>

                    {/* Rationale & Order Block Ref */}
                    <p className="text-xs text-white/70 bg-[#0E1013] p-2.5 rounded-lg border border-white/5 leading-relaxed">
                      💡 <strong className="text-white/90">Luận điểm SMC:</strong> {setup.reasoning}
                    </p>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/5">
                    <button
                      onClick={() => handleDispatchTelegramAlert(setup)}
                      disabled={isSendingWebhook}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-white/70 hover:text-white flex items-center gap-1.5 transition-all border border-white/10"
                      title="Phát cảnh báo qua Telegram Bot"
                    >
                      <Send className="w-3.5 h-3.5 text-sky-400" />
                      <span>Telegram Alert</span>
                    </button>

                    <button
                      onClick={() => handleExecuteSMC(setup)}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00FF88] to-[#00F090] hover:brightness-110 active:scale-95 text-[#0A0B0D] text-xs font-mono font-black uppercase tracking-tight flex items-center gap-2 transition-all shadow-[0_0_12px_rgba(0,255,136,0.3)]"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Khớp Lệnh SMC (Smart Order)</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. SUB-TAB: FAIR VALUE GAPS (FVG) MATRIX */}
      {/* ========================================================================= */}
      {activeSubTab === 'fvg' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#121418] p-3 rounded-xl border border-white/10">
            <h3 className="text-sm font-bold text-white uppercase font-mono flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00FF88]" />
              Ma Trận Vùng Mất Cân Bằng Giá (Fair Value Gaps Real-Time)
            </h3>

            <div className="flex items-center gap-2 text-xs font-mono">
              <select
                value={selectedTfFilter}
                onChange={e => setSelectedTfFilter(e.target.value)}
                className="bg-[#171A20] text-white border border-white/10 rounded px-2.5 py-1"
              >
                <option value="ALL">Mọi Khung Giờ</option>
                <option value="M5">M5 (Scalp)</option>
                <option value="M15">M15 (Day Trade)</option>
                <option value="H1">H1 (Swing)</option>
                <option value="H4">H4 (Macro)</option>
              </select>

              <select
                value={fvgStatusFilter}
                onChange={e => setFvgStatusFilter(e.target.value)}
                className="bg-[#171A20] text-white border border-white/10 rounded px-2.5 py-1"
              >
                <option value="ALL">Mọi Trạng Thái</option>
                <option value="FRESH">Vùng Mới (Fresh)</option>
                <option value="PARTIALLY_MITIGATED">Đang Lấp (Partial)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredFvgs.map(fvg => {
              const isBullish = fvg.type === 'BULLISH_FVG';
              return (
                <div
                  key={fvg.id}
                  className="bg-[#121418] border border-white/10 hover:border-white/20 p-4 rounded-xl space-y-3 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white text-base">{fvg.symbol}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white/70">
                        {fvg.timeframe}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        isBullish ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {isBullish ? 'BULLISH FVG (Demand)' : 'BEARISH FVG (Supply)'}
                    </span>
                  </div>

                  <div className="bg-[#171A20] p-3 rounded-lg space-y-1.5 text-xs font-mono border border-white/5">
                    <div className="flex justify-between text-white/60">
                      <span>Đỉnh FVG (Top):</span>
                      <strong className="text-white">{fvg.topPrice}</strong>
                    </div>
                    <div className="flex justify-between text-white/60">
                      <span>Đáy FVG (Bottom):</span>
                      <strong className="text-white">{fvg.bottomPrice}</strong>
                    </div>
                    <div className="flex justify-between text-white/60">
                      <span>Điểm Cân Bằng (CE 50%):</span>
                      <strong className="text-amber-400">{fvg.midpointPrice}</strong>
                    </div>
                    <div className="flex justify-between text-white/60 pt-1 border-t border-white/5">
                      <span>Độ rộng Imbalance:</span>
                      <strong className="text-[#00FF88]">{fvg.imbalancePips} pips</strong>
                    </div>
                  </div>

                  {/* Mitigation Progress Bar */}
                  <div>
                    <div className="flex justify-between text-[10px] font-mono text-white/50 mb-1">
                      <span>Tiến độ lấp đầy (Mitigation):</span>
                      <span className="text-white font-bold">{fvg.mitigationPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          fvg.mitigationPercent > 50 ? 'bg-amber-400' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${fvg.mitigationPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-white/40 pt-1">
                    <span>Hình thành: {fvg.formedTime}</span>
                    <span className="text-[#00FF88]">Confluence: {fvg.confluenceScore}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. SUB-TAB: LIQUIDITY SWEEPS & STOP HUNTS */}
      {/* ========================================================================= */}
      {activeSubTab === 'sweeps' && (
        <div className="space-y-4">
          <div className="bg-[#121418] border border-white/10 p-4 rounded-xl flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white uppercase font-mono flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" />
                Rà Soát Quét Thanh Khoản Định Chế (Liquidity Sweeps & Stop Hunts)
              </h3>
              <p className="text-xs text-white/50 mt-0.5">
                Theo dõi các pha săn thanh khoản BSL/SSL và bẫy giá Judas Swing của các Market Maker.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded bg-orange-500/10 text-orange-400 text-xs font-mono font-bold border border-orange-500/20">
              Live Feed
            </span>
          </div>

          <div className="space-y-3">
            {sweeps.map(swp => (
              <div
                key={swp.id}
                className="bg-[#121418] border border-white/10 hover:border-orange-500/30 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-lg bg-orange-500/10 text-orange-400 border border-orange-500/20 shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white text-base">{swp.symbol}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-orange-500/20 text-orange-400">
                        {swp.type.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-white/40 font-mono">{swp.timeAgo}</span>
                    </div>
                    <div className="text-xs text-white/70 mt-1 flex flex-wrap items-center gap-2 font-mono">
                      <span>Mức giá bị quét: <strong className="text-red-400">{swp.sweepPrice}</strong></span>
                      <span>•</span>
                      <span>Đảo chiều về: <strong className="text-emerald-400">{swp.reversalPrice}</strong></span>
                      <span>•</span>
                      <span>Biên độ: <strong className="text-[#00FF88]">+{swp.sweepPips} pips</strong></span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-white/5">
                  <span className="text-[10px] font-mono uppercase text-white/40">Ý đồ Smart Money</span>
                  <span className="text-xs font-mono font-bold text-sky-400">
                    {swp.institutionalIntent}
                  </span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-emerald-500/20 text-emerald-400 mt-0.5">
                    Xác nhận đảo chiều ✓
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. SUB-TAB: PREMIUM / DISCOUNT HEATMAP */}
      {/* ========================================================================= */}
      {activeSubTab === 'heatmap' && (
        <div className="space-y-4">
          <div className="bg-[#121418] border border-white/10 p-4 rounded-xl">
            <h3 className="text-sm font-bold text-white uppercase font-mono flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#00FF88]" />
              Bản Đồ Vị Thế Định Giá Premium / Discount (Fibonacci 50% Equilibrium)
            </h3>
            <p className="text-xs text-white/50 mt-0.5">
              Quy tắc cốt lõi SMC: <strong>Chỉ Mua ở vùng Discount (Rẻ)</strong> và <strong>Chỉ Bán ở vùng Premium (Đắt)</strong>.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#121418]">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#16191F] text-white/50 border-b border-white/10 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Cặp Tiền</th>
                  <th className="py-3 px-4">Giá Hiện Tại</th>
                  <th className="py-3 px-4">Xu Hướng Order Flow</th>
                  <th className="py-3 px-4">Vị Thế Giá (SMC Valuation)</th>
                  <th className="py-3 px-4">Demand OB Gần Nhất</th>
                  <th className="py-3 px-4">Supply OB Gần Nhất</th>
                  <th className="py-3 px-4 text-right">Smart Money Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-white/80">
                {heatmapPairs.map(item => {
                  const isDiscount = item.premiumDiscountZone.includes('DISCOUNT');
                  const isPremium = item.premiumDiscountZone.includes('PREMIUM');

                  return (
                    <tr key={item.symbol} className="hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4 font-bold text-white">{item.symbol}</td>
                      <td className="py-3 px-4 font-bold">{item.currentPrice}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.orderFlowBias === 'Bullish'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : item.orderFlowBias === 'Bearish'
                              ? 'bg-red-500/15 text-red-400'
                              : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {item.orderFlowBias}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 ${
                            isDiscount
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : isPremium
                              ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {isDiscount ? '🟢 DISCOUNT (Ưu tiên BUY)' : isPremium ? '🔴 PREMIUM (Ưu tiên SELL)' : '🟡 EQUILIBRIUM'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-emerald-400">{item.nearestDemandOB}</td>
                      <td className="py-3 px-4 text-red-400">{item.nearestSupplyOB}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-bold text-[#00FF88]">{item.smartMoneyActivityScore}/100</span>
                          <div className="w-12 h-1.5 bg-white/10 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className="h-full bg-[#00FF88] rounded-full"
                              style={{ width: `${item.smartMoneyActivityScore}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. SUB-TAB: ICT KILLZONES CLOCK */}
      {/* ========================================================================= */}
      {activeSubTab === 'killzones' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveKillzones.map(kz => {
              const isActive = kz.status === 'ACTIVE_NOW';
              return (
                <div
                  key={kz.id}
                  className={`bg-[#121418] border rounded-xl p-5 space-y-3 transition-all ${
                    isActive
                      ? 'border-[#00FF88]/50 shadow-[0_0_20px_rgba(0,255,136,0.15)] bg-gradient-to-b from-[#141A20] to-[#0F1318]'
                      : 'border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className={`w-5 h-5 ${isActive ? 'text-[#00FF88]' : 'text-white/40'}`} />
                      <div>
                        <h4 className="font-mono font-bold text-white text-base">{kz.name}</h4>
                        <span className="text-[10px] font-mono text-white/40">{kz.timeUtc}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold whitespace-nowrap ${
                        isActive
                          ? 'bg-[#00FF88] text-[#0A0B0D] animate-pulse'
                          : kz.status === 'UPCOMING'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-white/10 text-white/40'
                      }`}
                    >
                      {isActive ? 'ĐANG MỞ (HIGH VOLATILITY)' : kz.status}
                    </span>
                  </div>

                  {/* Live 1-Second Synchronized Countdown Strip */}
                  <div className="bg-[#0B0D11] border border-white/10 rounded-lg p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-white/40">
                        {kz.nextActionLabel === 'CLOSES'
                          ? language === 'vi'
                            ? 'Killzone đóng sau:'
                            : 'Killzone closes in:'
                          : language === 'vi'
                          ? 'Killzone mở sau:'
                          : 'Killzone opens in:'}
                      </div>
                      <div
                        className={`text-lg sm:text-xl font-mono font-black tracking-widest tabular-nums ${
                          isActive
                            ? 'text-[#00FF88]'
                            : kz.status === 'UPCOMING'
                            ? 'text-amber-400'
                            : 'text-white/70'
                        }`}
                      >
                        {kz.formattedCountdown}
                      </div>
                    </div>

                    {isActive && (
                      <div className="flex-1 max-w-[160px] space-y-1 text-right">
                        <span className="text-[10px] font-mono text-[#00FF88] font-bold tabular-nums">
                          {kz.progressPercent}% Complete
                        </span>
                        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#00FF88] rounded-full transition-all duration-700 shadow-[0_0_8px_#00FF88]"
                            style={{ width: `${kz.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-[#171A20] p-3 rounded-lg text-xs font-mono border border-white/5">
                    <div>
                      <span className="text-white/40">Giờ Việt Nam (VN):</span>
                      <div className="text-white font-bold mt-0.5">{kz.timeLocalVN}</div>
                    </div>
                    <div>
                      <span className="text-white/40">Giờ New York (EST):</span>
                      <div className="text-white font-bold mt-0.5">{kz.timeLocalEST}</div>
                    </div>
                    <div className="pt-1">
                      <span className="text-white/40">Tỷ lệ thắng SMC:</span>
                      <div className="text-[#00FF88] font-bold mt-0.5">{kz.historicalWinRate}%</div>
                    </div>
                    <div className="pt-1">
                      <span className="text-white/40">Chỉ số biến động:</span>
                      <div className="text-amber-400 font-bold mt-0.5">{kz.volatilityIndex}/100</div>
                    </div>
                  </div>

                  <div className="text-xs font-mono text-white/70">
                    <span className="text-white/40">Đặc tính phiên:</span> {kz.keyCharacteristic}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">
                    <span className="text-[10px] font-mono uppercase text-white/40">Cặp tiền tối ưu:</span>
                    {kz.recommendedPairs.map(pair => (
                      <span key={pair} className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/10 text-white">
                        {pair}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. SUB-TAB: TELEGRAM WEBHOOK BOT */}
      {/* ========================================================================= */}
      {activeSubTab === 'telegram' && (
        <div className="bg-[#121418] border border-white/10 p-5 sm:p-6 rounded-2xl space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-sky-400" />
                <h3 className="text-lg font-bold text-white font-mono">
                  Hệ Thống Bắn Tín Hiệu Telegram / Webhook Tự Động
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-white/60 mt-1 max-w-2xl">
                Cấu hình truyền phát tín hiệu SMC Real-time về Telegram Channel, Group VIP hoặc Discord Webhook của bạn để khai thác dòng tiền và mở rộng cộng đồng người dùng quốc tế.
              </p>
            </div>
            <span className="px-3 py-1 rounded bg-sky-500/10 text-sky-400 text-xs font-mono font-bold border border-sky-500/20 shrink-0">
              Webhooks v2.4 Active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#171A20] p-4 rounded-xl border border-white/5 space-y-3">
              <label className="text-xs font-mono text-white/60 block">Kênh phát sóng (Channel / Destination):</label>
              <input
                type="text"
                value={webhookDestination}
                onChange={e => setWebhookDestination(e.target.value)}
                placeholder="@your_telegram_channel_or_bot"
                className="w-full bg-[#0E1013] text-white border border-white/15 rounded-lg px-3 py-2 text-xs font-mono focus:border-[#00FF88] outline-none"
              />

              <label className="text-xs font-mono text-white/60 block pt-1">Định dạng phát:</label>
              <select
                value={webhookChannel}
                onChange={e => setWebhookChannel(e.target.value)}
                className="w-full bg-[#0E1013] text-white border border-white/15 rounded-lg px-3 py-2 text-xs font-mono focus:border-[#00FF88] outline-none"
              >
                <option value="Telegram VIP Bot">Telegram VIP Bot (Instant Markdown)</option>
                <option value="Discord Webhook">Discord Webhook (Rich Embeds)</option>
                <option value="Custom REST API">Custom REST API Webhook Endpoint</option>
              </select>

              <div className="pt-2">
                <button
                  onClick={() => handleDispatchTelegramAlert(setups[0])}
                  disabled={isSendingWebhook}
                  className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shadow-[0_0_12px_rgba(56,189,248,0.3)]"
                >
                  <Send className="w-4 h-4 fill-current" />
                  {isSendingWebhook ? 'Đang phát sóng...' : 'Bắn Thử 1 Tín Hiệu Mẫu (Test Ping)'}
                </button>
              </div>
            </div>

            {/* Preview Box */}
            <div className="bg-[#0E1013] p-4 rounded-xl border border-sky-500/20 font-mono text-xs text-white/80 space-y-2">
              <div className="text-[10px] uppercase text-sky-400 font-bold flex items-center gap-1.5 pb-1 border-b border-white/5">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
                Mẫu Tín Hiệu Telegram Render Sẵn (Institutional Preview)
              </div>
              <div className="text-emerald-400 font-bold">🔔 [SMC LIQUIDITY ALERT] XAUUSD BUY (A+)</div>
              <div className="text-white/70">
                • <strong>Entry (OTE):</strong> 2644.20<br />
                • <strong>Stop Loss:</strong> 2636.80 (-74 pips)<br />
                • <strong>TP1 (BSL Target):</strong> 2658.00 (+138 pips / R:R 1:1.86)<br />
                • <strong>TP2 (HTF Target):</strong> 2672.50 (+283 pips / R:R 1:3.82)<br />
                • <strong>Lý do:</strong> Quét sạch Sell-Side Liquidity tại đáy Á + CHoCH M15.<br />
                • <strong>Cổng phát:</strong> Live ECN Institutional Bridge.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
