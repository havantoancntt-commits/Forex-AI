import React, { useState, useEffect, useMemo } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { useTrading } from '../../context/TradingContext';
import {
  TrendingUp,
  Zap,
  ShieldCheck,
  Activity,
} from 'lucide-react';

interface TelemetryEvent {
  id: string;
  type: 'SIGNAL_LIVE' | 'MARKET_QUOTE' | 'TRADE_HISTORY';
  label: string;
  details: string;
  metric?: string;
}

export const VipSocialProofTicker: React.FC = () => {
  const { isVip, setIsPaymentModalOpen } = useAuthAndPayment();
  const { quotes, signals, journalLogs, account, systemHealth } = useTrading();
  const [currentIndex, setCurrentIndex] = useState(0);

  const liveEvents: TelemetryEvent[] = useMemo(() => {
    const items: TelemetryEvent[] = [];

    for (const trade of journalLogs.slice(0, 4)) {
      const sign = trade.pnl >= 0 ? '+' : '';
      items.push({
        id: `trd-${trade.id}`,
        type: 'TRADE_HISTORY',
        label: trade.symbol,
        details: `${trade.type} ${trade.lots}L (${trade.strategyName || 'Execution'})`,
        metric: `${sign}$${trade.pnl.toFixed(2)}`,
      });
    }

    for (const sig of signals.filter(s => s.action !== 'NO_TRADE').slice(0, 4)) {
      items.push({
        id: `sig-${sig.id}`,
        type: 'SIGNAL_LIVE',
        label: sig.symbol,
        details: `${sig.action} • ${sig.strategyName}`,
        metric: `${sig.confidenceScore ?? '--'}/100 • 1:${sig.riskRewardRatio}`,
      });
    }

    for (const q of quotes.slice(0, 4)) {
      const sign = q.changePercent24h >= 0 ? '+' : '';
      items.push({
        id: `qt-${q.symbol}`,
        type: 'MARKET_QUOTE',
        label: q.symbol,
        details: `Bid ${q.bid.toFixed(q.digits)} / Ask ${q.ask.toFixed(q.digits)} (Spread ${q.spreadPips}p)`,
        metric: `${sign}${q.changePercent24h.toFixed(2)}%`,
      });
    }

    if (items.length === 0) {
      items.push({
        id: 'sync-1',
        type: 'MARKET_QUOTE',
        label: 'SYSTEM',
        details: 'Đang đồng bộ dữ liệu liên ngân hàng thời gian thực',
        metric: systemHealth.latencyMs > 0 ? `${systemHealth.latencyMs}ms` : 'Live',
      });
    }

    return items;
  }, [journalLogs, signals, quotes, systemHealth.latencyMs]);

  useEffect(() => {
    setCurrentIndex(0);
    if (liveEvents.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % liveEvents.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [liveEvents.length]);

  const currentEvent = liveEvents[currentIndex % liveEvents.length];
  const activeSignalsCount = signals.filter(s => s.action !== 'NO_TRADE').length;

  return (
    <div className="w-full bg-gradient-to-r from-[#0C1017] via-[#0E1520] to-[#0C1017] border border-[#00FF88]/20 rounded-xl p-2.5 sm:px-4 sm:py-2 text-xs font-mono shadow-[0_4px_16px_rgba(0,0,0,0.4)] flex flex-col sm:flex-row items-center justify-between gap-2.5 overflow-hidden backdrop-blur-md">
      {/* Left: Live Account & Engine Telemetry */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] text-[10px] font-bold tracking-wider uppercase shadow-[0_0_10px_rgba(0,255,136,0.2)]">
          <Activity className="w-3.5 h-3.5 animate-pulse text-[#00FF88]" />
          <span>LIVE TELEMETRY</span>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-white/70">
          <span className="text-white font-bold">
            {journalLogs.length > 0 ? `WR ${account.winRate.toFixed(1)}%` : `${activeSignalsCount} Tín Hiệu Hoạt Động`}
          </span>
          <span className="text-white/20">•</span>
          <span className="text-[#00FF88] font-bold">
            {journalLogs.length > 0 ? `${journalLogs.length} Lệnh Đã Khớp` : `${quotes.length} Cặp Real-Time`}
          </span>
        </div>
      </div>

      {/* Center: Dynamic Live Ticker Item */}
      <div className="flex-1 min-w-0 w-full sm:w-auto overflow-hidden">
        <div
          key={currentEvent.id}
          className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-300 truncate"
        >
          {currentEvent.type === 'SIGNAL_LIVE' && (
            <span className="p-1 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 shrink-0">
              <Zap className="w-3.5 h-3.5" />
            </span>
          )}
          {currentEvent.type === 'MARKET_QUOTE' && (
            <span className="p-1 rounded bg-cyan-400/10 text-cyan-400 border border-cyan-400/30 shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          )}
          {currentEvent.type === 'TRADE_HISTORY' && (
            <span className="p-1 rounded bg-amber-400/10 text-amber-400 border border-amber-400/30 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          )}

          <div className="truncate text-[11px] sm:text-xs">
            <span className="text-white/50 font-bold">{currentEvent.label}: </span>
            <span className="text-white font-semibold">{currentEvent.details}</span>
            {currentEvent.metric && (
              <span className="text-[#00FF88] font-black ml-1.5 drop-shadow-[0_0_6px_rgba(0,255,136,0.3)]">
                {currentEvent.metric}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Instant Trigger CTA Button */}
      {!isVip && (
        <button
          onClick={() => setIsPaymentModalOpen(true)}
          className="shrink-0 px-3 py-1 rounded-lg bg-gradient-to-r from-[#00FF88] to-cyan-400 hover:from-[#00FF88]/90 hover:to-cyan-400/90 text-black font-black text-[11px] uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(0,255,136,0.3)] active:scale-95 cursor-pointer flex items-center gap-1.5"
        >
          <Zap className="w-3 h-3 fill-current" />
          <span>MỞ KHÓA VIP ($100)</span>
        </button>
      )}
    </div>
  );
};

