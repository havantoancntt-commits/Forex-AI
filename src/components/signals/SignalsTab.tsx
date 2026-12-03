import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { VipCountdownCard } from '../common/VipCountdownCard';
import { VipSocialProofTicker } from '../common/VipSocialProofTicker';
import { VipRoiBreakEvenCalculator } from '../common/VipRoiBreakEvenCalculator';
import { InstitutionalPlanComparisonModal } from '../common/InstitutionalPlanComparisonModal';
import { AISignal } from '../../types/trading';
import {
  Radio,
  Sliders,
  ShieldCheck,
  AlertTriangle,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  Layers,
  ChevronDown,
  ChevronUp,
  Crown,
  Share2,
  Lock,
  Sparkles,
  TrendingUp,
  Calculator,
} from 'lucide-react';

export const SignalsTab: React.FC = () => {
  const { signals, quotes, executeOrder, riskSettings, systemHealth, t, setIsGlobalShareModalOpen, openOrderModal } = useTrading();
  const { isVip, setIsPaymentModalOpen, setIsAuthModalOpen } = useAuthAndPayment();
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [expandedSignalId, setExpandedSignalId] = useState<string | null>(null);
  const [isComparisonOpen, setIsComparisonOpen] = useState<boolean>(false);
  const [showRoiCalculator, setShowRoiCalculator] = useState<boolean>(false);

  const actionableSignals = signals.filter(s => s.action !== 'NO_TRADE');
  const noTradeCount = signals.filter(s => s.action === 'NO_TRADE').length;
  const avgConfidence = actionableSignals.length > 0
    ? Math.round(
        actionableSignals.reduce((acc, s) => acc + (s.confidenceScore ?? 0), 0) / actionableSignals.length
      )
    : 0;
  const avgRR = actionableSignals.length > 0
    ? (
        actionableSignals.reduce((acc, s) => acc + (s.riskRewardRatio || 0), 0) / actionableSignals.length
      ).toFixed(2)
    : '0.00';
  const avgSpread = quotes.length > 0
    ? (quotes.reduce((acc, q) => acc + (q.spreadPips || 0), 0) / quotes.length).toFixed(1)
    : '--';
  const latencyText = systemHealth.latencyMs > 0 ? `${systemHealth.latencyMs}ms` : 'Syncing';

  const filteredSignals = signals.filter(sig => {
    if (tierFilter === 'ALL') return true;
    if (tierFilter === 'HIGH') return ['EXTREME CONFLUENCE', 'HIGH QUALITY', 'STRONG'].includes(sig.qualityTier);
    if (tierFilter === 'NO_TRADE') return sig.qualityTier === 'NO TRADE';
    return sig.qualityTier === tierFilter;
  });

  const handleExecute = async (sig: AISignal) => {
    await executeOrder({
      symbol: sig.symbol,
      type: sig.action as 'BUY' | 'SELL',
      lots: 0.5,
      stopLoss: sig.stopLoss,
      takeProfit: sig.takeProfit1 || sig.takeProfit2,
      takeProfit2: sig.takeProfit2,
      takeProfit3: sig.takeProfit3,
      trailingStopActive: true,
      trailingStopPips: sig.trailingStopTriggerPips,
      strategyName: sig.strategyName,
      signalId: sig.id,
    });
  };

  return (
    <div className="space-y-4 pb-24 max-w-7xl mx-auto px-2.5 sm:px-6 pt-4 text-[#E4E3E0] font-mono">
      {/* 0. Live Institutional Telemetry Ticker */}
      <VipSocialProofTicker />

      {/* VIP Expiry & Renewal Status Bar */}
      <VipCountdownCard />

      {/* 0b. Institutional Real-Time Quantitative Intelligence Banner */}
      <div className="bg-gradient-to-r from-[#0D121B] via-[#0E1520] to-[#0A1017] border border-[#00FF88]/30 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_15px_rgba(0,255,136,0.25)] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest text-[#00FF88] font-bold">
                  HỆ THỐNG ĐỊNH LƯỢNG HỢP LƯU ĐA KHUNG THỜI GIAN
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88]" />
                  LIVE STREAM
                </span>
              </div>
              <p className="text-xs text-white/70 font-sans mt-0.5">
                Phân tích cấu trúc Order Block, FVG, ADX(14) & EMA(200) theo thời gian thực. Tự động kích hoạt NO_TRADE khi thị trường nhiễu hoặc xung đột xu hướng.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono text-white/60 bg-white/5 px-3 py-1 rounded-xl border border-white/10">
              Ping: <strong className="text-[#00FF88]">{latencyText}</strong>
            </span>
            <span className="text-xs font-mono text-white/60 bg-white/5 px-3 py-1 rounded-xl border border-white/10">
              Spread TB: <strong className="text-[#00FF88]">{avgSpread}p</strong>
            </span>
          </div>
        </div>

        {/* 4-Metric Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-[#12161F] p-3 rounded-xl border border-white/5">
            <span className="text-[9px] uppercase tracking-wider text-white/40 block">Điểm Hợp Lưu TB</span>
            <div className="text-base sm:text-lg font-black text-[#00FF88] flex items-center gap-1.5 mt-0.5">
              <span>{avgConfidence > 0 ? `${avgConfidence}/100` : '--'}</span>
              <span className="text-[10px] text-white/50 font-normal font-sans">({actionableSignals.length} tín hiệu)</span>
            </div>
          </div>

          <div className="bg-[#12161F] p-3 rounded-xl border border-white/5">
            <span className="text-[9px] uppercase tracking-wider text-white/40 block">Tỷ Lệ R:R Bình Quân</span>
            <div className="text-base sm:text-lg font-black text-cyan-400 flex items-center gap-1.5 mt-0.5">
              <span>{actionableSignals.length > 0 ? `1 : ${avgRR}` : '--'}</span>
              <span className="text-[10px] text-white/50 font-normal font-sans">(Thực tế)</span>
            </div>
          </div>

          <div className="bg-[#12161F] p-3 rounded-xl border border-white/5">
            <span className="text-[9px] uppercase tracking-wider text-white/40 block">Bộ Lọc Bảo Toàn Vốn</span>
            <div className="text-base sm:text-lg font-black text-amber-400 flex items-center gap-1.5 mt-0.5">
              <span>{noTradeCount} Cặp</span>
              <span className="text-[10px] text-white/50 font-normal font-sans">(NO_TRADE)</span>
            </div>
          </div>

          <div className="bg-[#12161F] p-3 rounded-xl border border-white/5">
            <span className="text-[9px] uppercase tracking-wider text-white/40 block">Kiểm Định Cấu Trúc</span>
            <div className="text-base sm:text-lg font-black text-purple-400 flex items-center gap-1.5 mt-0.5">
              <span>SMC + ADX</span>
              <span className="text-[10px] text-white/50 font-normal font-sans">(M15 - H4)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Header & Dynamic Tier Filters */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col sm:flex-row gap-4 sm:items-center justify-between backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-[#00FF88]/5 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_12px_rgba(0,255,136,0.2)]">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs uppercase tracking-[0.2em] text-white/50 font-bold">
                  {t.signals.title}
                </h2>
                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white/5 text-[#00FF88] border border-[#00FF88]/30">
                  SMC QUANT ENGINE ({actionableSignals.length} ACTIVE)
                </span>
              </div>
              <p className="text-xs text-white/70 mt-0.5">
                {t.signals.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Action buttons & Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowRoiCalculator(!showRoiCalculator)}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 text-[#00FF88]" />
            <span>{showRoiCalculator ? 'Ẩn Bảng Tính ROI' : 'Tính Lợi Nhuận ROI'}</span>
          </button>

          <button
            onClick={() => setIsComparisonOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-[#00FF88]/10 hover:bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>So Sánh Gói VIP</span>
          </button>

          {/* Filter Pills with Neon Glow */}
          <div className="flex items-center gap-1.5 p-1 bg-[#14161A] rounded-xl border border-white/5 overflow-x-auto">
            {[
              { id: 'ALL', label: t.signals.allFilter },
              { id: 'HIGH', label: t.signals.highFilter },
              { id: 'NO_TRADE', label: t.signals.noTradeFilter },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setTierFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  tierFilter === f.id
                    ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.35)]'
                    : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible ROI Calculator */}
      {showRoiCalculator && (
        <div className="animate-in fade-in duration-200">
          <VipRoiBreakEvenCalculator onActivateClick={() => setIsPaymentModalOpen(true)} />
        </div>
      )}

      {/* 2. Core Rule Banner */}
      <div className="bg-[#121417] border border-[#F27D26]/30 rounded-2xl p-4 space-y-1.5 border-l-4 border-l-[#F27D26] shadow-lg">
        <div className="flex items-center gap-2 text-[#F27D26] font-mono text-xs font-bold uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" />
          <span>{t.signals.noTradeRule}</span>
        </div>
        <p className="text-xs text-white/70 leading-relaxed font-sans">
          {t.signals.noTradeDesc}
        </p>
      </div>

      {/* 3. Signals Cards List */}
      <div className="space-y-3.5">
        {filteredSignals.map(sig => {
          const isBuy = sig.action === 'BUY';
          const isNoTrade = sig.action === 'NO_TRADE';
          const isExpanded = expandedSignalId === sig.id;
          const isVipLocked = !isVip && (sig.symbol === 'XAUUSD' || (sig.confidenceScore != null && sig.confidenceScore >= 95) || sig.qualityTier === 'EXTREME CONFLUENCE');

          // Live quote matching
          const liveQuote = quotes.find(q => q.symbol === sig.symbol);
          const optimalEntry = sig.entryZone?.optimal ?? 0;
          const entryMin = sig.entryZone?.min ?? 0;
          const entryMax = sig.entryZone?.max ?? 0;
          const currentPrice = liveQuote
            ? (sig.action === 'BUY' ? liveQuote.ask : liveQuote.bid)
            : optimalEntry;
          const livePriceFormatted = liveQuote ? currentPrice.toFixed(liveQuote.digits) : currentPrice.toString();
          const pipDistance = liveQuote && optimalEntry > 0
            ? Math.abs((currentPrice - optimalEntry) / liveQuote.pipSize).toFixed(1)
            : '0.0';
          const isInEntryZone = liveQuote && entryMin > 0 && currentPrice >= entryMin && currentPrice <= entryMax;

          return (
            <div
              key={sig.id}
              className={`bg-[#0E1013] border rounded-2xl p-4 sm:p-5 space-y-3.5 transition-all shadow-xl hover:border-white/20 relative overflow-hidden ${
                isNoTrade
                  ? 'border-white/10 opacity-75'
                  : isBuy
                  ? 'border-white/10 border-l-4 border-l-[#00FF88]'
                  : 'border-white/10 border-l-4 border-l-[#FF3B3B]'
              }`}
            >
              {/* Header row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`px-3 py-1 rounded-lg font-mono font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-sm ${
                      isNoTrade
                        ? 'bg-white/10 text-white/60 border border-white/10'
                        : isBuy
                        ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                        : 'bg-[#FF3B3B] text-white shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                    }`}
                  >
                    {isBuy ? <ArrowUpRight className="w-3.5 h-3.5" /> : isNoTrade ? null : <ArrowDownRight className="w-3.5 h-3.5" />}
                    {sig.action}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-base sm:text-lg text-white font-mono">{sig.symbol}</span>
                      <span className="text-[10px] font-mono text-white/60 bg-white/5 px-2 py-0.5 rounded-md border border-white/5 font-semibold">
                        {sig.marketRegime}
                      </span>
                      {liveQuote && (
                        <span className="text-[10px] font-mono text-[#00FF88] bg-[#00FF88]/10 px-2 py-0.5 rounded-md border border-[#00FF88]/20 flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${liveQuote.tickDirection === 'up' ? 'bg-[#00FF88]' : liveQuote.tickDirection === 'down' ? 'bg-[#FF3B3B]' : 'bg-white/50'} animate-ping`} />
                          Live: <strong>{livePriceFormatted}</strong>
                        </span>
                      )}
                      {isVipLocked && (
                        <span className="text-[9px] font-mono bg-amber-400/20 text-amber-400 px-2 py-0.5 rounded-full border border-amber-400/40 font-bold flex items-center gap-1">
                          <Crown className="w-3 h-3" />
                          <span>VIP EXCLUSIVE</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-white/50 font-mono mt-0.5">
                      {t.signals.strategy}: <strong className="text-white/90">{sig.strategyName}</strong>
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono">
                  <div className="text-[9px] text-white/40 uppercase tracking-widest font-bold">Xác Suất Thắng Hợp Lưu</div>
                  <div
                    className={`text-lg font-black ${
                      isNoTrade
                        ? 'text-white/40'
                        : (sig.confidenceScore ?? 0) >= 90
                        ? 'text-[#00FF88] drop-shadow-[0_0_8px_rgba(0,255,136,0.4)]'
                        : 'text-[#F27D26]'
                    }`}
                  >
                    {sig.confidenceScore != null ? `${sig.confidenceScore}% WIN PROBABILITY` : 'QUANTITATIVE PROBABILITY'}
                  </div>
                </div>
              </div>

              {/* VIP Paywall Teaser overlay for locked signals */}
              {isVipLocked ? (
                <div className="relative rounded-xl overflow-hidden border border-amber-400/30 bg-gradient-to-br from-[#181510] via-[#12141A] to-[#0D1016] p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
                        <Lock className="w-4 h-4" />
                        <span>TÍN HIỆU THỂ CHẾ VÀNG / CONFLUENCE CAO ĐANG KHÓA</span>
                      </div>
                      <p className="text-xs text-white/70 font-sans leading-relaxed">
                        Thuật toán Smart Money đã phát hiện điểm vào lệnh cho cặp <strong>{sig.symbol}</strong> với điểm hợp lưu <strong>{sig.confidenceScore ?? '--'}%</strong> (Tỷ lệ R:R 1:{sig.riskRewardRatio || '--'}).
                      </p>
                    </div>

                    <div className="shrink-0 p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-400">
                      <Crown className="w-6 h-6" />
                    </div>
                  </div>

                  {/* Masked protected price grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs bg-black/40 p-3 rounded-xl border border-white/5 select-none pointer-events-none opacity-75">
                    <div>
                      <span className="text-[9px] text-white/40 block">ENTRY ZONE</span>
                      <span className="font-bold text-white/60 text-sm">••••• (VIP)</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-white/40 block">STOP LOSS</span>
                      <span className="font-bold text-[#FF3B3B]/70 text-sm">••••• ({sig.stopLossPips || '--'}p)</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-white/40 block">TAKE PROFIT 1/2</span>
                      <span className="font-bold text-[#00FF88]/70 text-sm">••••• / •••••</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-white/40 block">RISK:REWARD</span>
                      <span className="font-bold text-white text-sm">1:{sig.riskRewardRatio || '--'}</span>
                    </div>
                  </div>

                  {/* Call to action */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <div className="text-[11px] text-white/60 font-sans">
                      Kích hoạt ngay bằng <strong>USDT TRC20/BEP20/ERC20</strong> để nhận điểm Entry, SL, TP tự động.
                    </div>
                    <button
                      onClick={() => setIsPaymentModalOpen(true)}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 hover:from-[#00FF88]/90 hover:to-cyan-400/90 text-black font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_18px_rgba(0,255,136,0.35)] active:scale-95 cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Crown className="w-4 h-4 fill-current" />
                      <span>MỞ KHÓA TÍN HIỆU NÀY ($100 USDT)</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Pricing Grid with Live Distance Indicator */}
                  {!isNoTrade && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs bg-[#14161A] p-3 rounded-xl border border-white/5">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-white/40 uppercase tracking-wider font-bold">{t.signals.entryZone}</span>
                            {isInEntryZone ? (
                              <span className="text-[8px] font-bold text-[#00FF88] bg-[#00FF88]/15 px-1 rounded">TRONG VÙNG ENTRY</span>
                            ) : (
                              <span className="text-[8px] font-bold text-white/50">Cách {pipDistance}p</span>
                            )}
                          </div>
                          <span className="font-bold text-white text-sm block mt-0.5">{sig.entryZone?.optimal ?? 0}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.stopLoss}</span>
                          <span className="font-bold text-[#FF3B3B] text-sm block mt-0.5">
                            {sig.stopLoss} <span className="text-[10px] text-white/40 font-normal">({sig.stopLossPips}p)</span>
                          </span>
                        </div>
                        <div>
                          <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.takeProfit} 1 / 2</span>
                          <span className="font-bold text-[#00FF88] text-sm block mt-0.5">{sig.takeProfit1} / {sig.takeProfit2}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.riskReward}</span>
                          <span className="font-bold text-cyan-400 text-sm block mt-0.5">1:{sig.riskRewardRatio}</span>
                        </div>
                      </div>

                      {/* Real-time confidence & backtest expectancy bar */}
                      <div className="bg-[#14161A] px-3 py-2 rounded-xl border border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#00FF88]" />
                          <span className="text-white/70 font-sans text-xs">Độ tin cậy hợp lưu:</span>
                          <strong className="text-[#00FF88]">{sig.confidenceScore != null ? `${sig.confidenceScore}%` : 'N/A'}</strong>
                          {typeof sig.backtestWinRate === 'number' && sig.backtestWinRate > 0 && (
                            <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                              BT WR {sig.backtestWinRate}% · PF {sig.backtestProfitFactor ?? '--'}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 max-w-[200px] h-2 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-cyan-400 to-[#00FF88] rounded-full transition-all duration-500"
                            style={{ width: `${sig.confidenceScore ?? 50}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-white/40 font-mono uppercase">{sig.qualityTier}</span>
                      </div>
                    </div>
                  )}

                  {/* AI Reasoning Text */}
                  <div className="bg-[#14161A] p-3.5 rounded-xl border border-white/5 text-xs text-white/85 leading-relaxed font-sans shadow-inner">
                    <div className="text-[10px] font-bold font-mono text-[#00FF88] uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>{t.signals.aiAnalysis}</span>
                    </div>
                    {sig.aiReasoning}
                  </div>

                  {/* Accordion Toggle for Mathematical Points */}
                  <button
                    onClick={() => setExpandedSignalId(isExpanded ? null : sig.id)}
                    className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs font-mono transition-all border border-white/5 cursor-pointer"
                  >
                    <span className="font-semibold">{t.signals.whyThisTrade} ({sig.scoreBreakdown.length} Tầng Lọc Xác Thực)</span>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-[#00FF88]" /> : <ChevronDown className="w-4 h-4 text-white/50" />}
                  </button>

                  {/* Expanded Mathematical Points */}
                  {isExpanded && (
                    <div className="bg-[#14161A] p-4 rounded-xl border border-white/5 space-y-3 font-mono text-xs animate-in fade-in duration-150">
                      <div className="text-[10px] font-bold text-[#00FF88] uppercase tracking-widest">
                        Hội Tụ Thuật Toán Định Lượng (Quantitative Confluence)
                      </div>
                      <div className="space-y-2">
                        {sig.scoreBreakdown.map((item, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-2 border-b border-white/5 pb-1.5 text-xs">
                            <div>
                              <div className="font-bold text-white">• {item.name}</div>
                              <div className="text-[11px] text-white/50 font-sans mt-0.5">{item.description}</div>
                            </div>
                            <span className={`font-black shrink-0 ${item.points >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                              {item.points > 0 ? `+${item.points}` : item.points} pts
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Risk Engine Validation */}
                      <div className="pt-2 border-t border-white/5">
                        <div className="text-[10px] font-bold text-white/40 uppercase tracking-widest mb-2">
                          Trạng Thái Kiểm Định Rủi Ro Trước Khi Vào Lệnh
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                          {sig.riskCheckDetails.map((check, i) => (
                            <div key={i} className="flex items-center gap-2 text-white/80">
                              {sig.riskCheckPassed ? (
                                <CheckCircle2 className="w-4 h-4 text-[#00FF88] shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-[#FF3B3B] shrink-0" />
                              )}
                              <span>{check}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Action row if not NO_TRADE */}
                  {!isNoTrade && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-white/5">
                      <div className="text-xs text-white/60 font-mono flex items-center gap-2 flex-wrap">
                        <span>Mức vô hiệu: <strong className="text-[#FF3B3B]">{sig.invalidationLevel}</strong></span>
                        <span className="text-white/20">•</span>
                        <span>Trailing: <strong className="text-white font-bold">+{sig.trailingStopTriggerPips}p</strong></span>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          onClick={() => setIsGlobalShareModalOpen(true)}
                          className="px-3 sm:px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 hover:border-[#00FF88]/40 text-white font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0 cursor-pointer"
                          title="Chia sẻ tín hiệu này lên X/Telegram & Kiếm hoa hồng"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#00FF88]" />
                          <span className="text-xs">Chia sẻ</span>
                        </button>

                        <button
                          onClick={() => openOrderModal({
                            symbol: sig.symbol,
                            defaultType: sig.action as 'BUY' | 'SELL',
                            defaultLots: 0.5,
                            signal: sig,
                          })}
                          className="flex-1 sm:flex-none py-2.5 px-3.5 sm:px-5 rounded-xl bg-gradient-to-r from-[#00FF88] to-[#00F090] hover:brightness-110 text-[#0A0B0D] font-mono font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(0,255,136,0.35)] active:scale-95 transition-all cursor-pointer min-w-0"
                        >
                          <Zap className="w-4 h-4 fill-current shrink-0" />
                          <span className="hidden sm:inline">Khớp Lệnh Chuẩn Xác (1-Click)</span>
                          <span className="sm:hidden text-center truncate">Khớp Lệnh 1-Click</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Conversion Section: Institutional VIP Guarantee */}
      {!isVip && (
        <div className="mt-8 bg-gradient-to-br from-[#121722] via-[#0E121A] to-[#0A0D12] border border-[#00FF88]/30 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="space-y-1.5 text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>CHÍNH SÁCH BẢO HÀNH HIỆU SUẤT THỂ CHẾ</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Sẵn sàng nâng cấp lợi nhuận với Hệ thống Định lượng ForexAI™?
              </h3>
              <p className="text-xs text-white/60 font-sans max-w-2xl">
                Truy cập toàn bộ 28 Cặp Tiền, Vàng XAUUSD, ECN DOM Level 2, thuật toán đồng pha M1-D1 và hệ thống bảo vệ quỹ FTMO. Thanh toán USDT tự động nhận kích hoạt trong 30 giây.
              </p>
            </div>

            <button
              onClick={() => setIsPaymentModalOpen(true)}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 hover:from-[#00FF88]/90 hover:to-cyan-400/90 text-black font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(0,255,136,0.4)] active:scale-95 cursor-pointer flex items-center gap-2 shrink-0"
            >
              <Crown className="w-4 h-4 fill-current" />
              <span>NÂNG CẤP VIP NGAY ($100 USDT)</span>
            </button>
          </div>
        </div>
      )}

      {/* Institutional Plan Comparison Modal */}
      <InstitutionalPlanComparisonModal
        isOpen={isComparisonOpen}
        onClose={() => setIsComparisonOpen(false)}
      />
    </div>
  );
};
