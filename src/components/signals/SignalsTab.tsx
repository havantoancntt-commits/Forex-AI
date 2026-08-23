import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { VipCountdownCard } from '../common/VipCountdownCard';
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
} from 'lucide-react';

export const SignalsTab: React.FC = () => {
  const { signals, executeOrder, riskSettings, t, setIsGlobalShareModalOpen } = useTrading();
  const { isVip, setIsPaymentModalOpen, setIsAuthModalOpen } = useAuthAndPayment();
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [expandedSignalId, setExpandedSignalId] = useState<string | null>('SIG-EURUSD-001');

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
      takeProfit: sig.takeProfit2 || sig.takeProfit1,
      strategyName: sig.strategyName,
      signalId: sig.id,
    });
  };

  return (
    <div className="space-y-4 pb-24 max-w-7xl mx-auto px-2.5 sm:px-6 pt-4 text-[#E4E3E0] font-mono">
      {/* VIP Expiry & Renewal Status Bar */}
      <VipCountdownCard />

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
                  INSTITUTIONAL AI
                </span>
              </div>
              <p className="text-xs text-white/70 mt-0.5">
                {t.signals.subtitle}
              </p>
            </div>
          </div>
        </div>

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
                    </div>
                    <div className="text-xs text-white/50 font-mono mt-0.5">
                      {t.signals.strategy}: <strong className="text-white/90">{sig.strategyName}</strong>
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono">
                  <div className="text-[9px] text-white/40 uppercase tracking-widest font-bold">{t.signals.confidence}</div>
                  <div
                    className={`text-lg font-black ${
                      isNoTrade
                        ? 'text-white/40'
                        : sig.confidenceScore >= 85
                        ? 'text-[#00FF88] drop-shadow-[0_0_8px_rgba(0,255,136,0.4)]'
                        : 'text-[#F27D26]'
                    }`}
                  >
                    {sig.confidenceScore}/100
                  </div>
                </div>
              </div>

              {/* Pricing Grid */}
              {!isNoTrade && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs bg-[#14161A] p-3 rounded-xl border border-white/5">
                  <div>
                    <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.entryZone}</span>
                    <span className="font-bold text-white text-sm">{sig.entryZone.optimal}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.stopLoss}</span>
                    <span className="font-bold text-[#FF3B3B] text-sm">
                      {sig.stopLoss} <span className="text-[10px] text-white/40 font-normal">({sig.stopLossPips}p)</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.takeProfit} 1 / 2</span>
                    <span className="font-bold text-[#00FF88] text-sm">{sig.takeProfit1} / {sig.takeProfit2}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-white/40 block uppercase tracking-wider font-bold">{t.signals.riskReward}</span>
                    <span className="font-bold text-white text-sm">1:{sig.riskRewardRatio}</span>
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
                className="w-full flex items-center justify-between py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs font-mono transition-all border border-white/5"
              >
                <span className="font-semibold">{t.signals.whyThisTrade} ({sig.scoreBreakdown.length} Yếu Tố Xác Thực)</span>
                {isExpanded ? <ChevronUp className="w-4 h-4 text-[#00FF88]" /> : <ChevronDown className="w-4 h-4" />}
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
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/5">
                  <div className="text-xs text-white/50 font-mono">
                    Mức vô hiệu: <strong className="text-[#FF3B3B]">{sig.invalidationLevel}</strong> • Kích hoạt Trailing: <strong className="text-white">+{sig.trailingStopTriggerPips}p</strong>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      onClick={() => setIsGlobalShareModalOpen(true)}
                      className="flex-1 sm:flex-none py-2.5 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 hover:border-[#00FF88]/40 text-white font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all whitespace-nowrap"
                      title="Chia sẻ tín hiệu này lên X/Telegram & Kiếm hoa hồng"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#00FF88]" />
                      <span>Chia sẻ</span>
                    </button>

                    <button
                      onClick={() => handleExecute(sig)}
                      className="flex-2 sm:flex-none py-2.5 px-5 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-mono font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,255,136,0.35)] active:scale-95 transition-all whitespace-nowrap"
                    >
                      <Zap className="w-4 h-4 fill-current" />
                      <span>{t.signals.executeBtn} (0.50 Lot)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
