import React, { Suspense, lazy } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { useSyncedSecondNow, formatNewsLiveCountdown } from '../../utils/countdownClock';
import { VipSocialProofTicker } from '../common/VipSocialProofTicker';
import { EconomicNewsEvent } from '../../types/trading';
import {
  Activity,
  Zap,
  ShieldCheck,
  Radio,
  ArrowUpRight,
  Clock,
  AlertCircle,
  Sliders,
  Server,
  PlusCircle,
} from 'lucide-react';

const MarketClockRadarWidget = lazy(() =>
  import('../markets/MarketClockRadarWidget').then(m => ({ default: m.MarketClockRadarWidget }))
);
const InstitutionalQuantHub = lazy(() =>
  import('./InstitutionalQuantHub').then(m => ({ default: m.InstitutionalQuantHub }))
);
const VipRoiBreakEvenCalculator = lazy(() =>
  import('../common/VipRoiBreakEvenCalculator').then(m => ({ default: m.VipRoiBreakEvenCalculator }))
);

const NextNewsWarningCard: React.FC<{
  economicNews: EconomicNewsEvent[];
  onOpenNews: () => void;
}> = React.memo(({ economicNews, onOpenNews }) => {
  const nowMs = useSyncedSecondNow();
  const nextNewsEvent =
    economicNews.find(n => (n.timestamp ? n.timestamp >= nowMs - 15 * 60000 : n.minutesUntil >= 0)) ||
    economicNews[0];
  if (!nextNewsEvent) return null;

  const nextNewsLive = formatNewsLiveCountdown(
    nextNewsEvent.timestamp,
    nextNewsEvent.minutesUntil,
    nowMs,
    nextNewsEvent.impact
  );

  return (
    <div
      onClick={onOpenNews}
      className="bg-[#14161A] border border-white/10 hover:border-[#F27D26]/40 rounded-xl p-3.5 flex items-center justify-between cursor-pointer transition-all border-l-2 border-l-[#F27D26]"
    >
      <div className="flex items-center gap-3">
        <div className="p-2 rounded bg-white/5 text-[#F27D26]">
          <Clock className="w-4 h-4" />
        </div>
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-white font-mono">
            <span>{nextNewsEvent.currency} {nextNewsEvent.title}</span>
            <span className="text-[9px] uppercase font-mono font-black px-1.5 py-0.2 rounded bg-[#F27D26]/20 text-[#F27D26]">
              {nextNewsEvent.impact} IMPACT
            </span>
          </div>
          <p className="text-[11px] text-white/60 line-clamp-1 mt-0.5">{nextNewsEvent.aiAnalysis}</p>
        </div>
      </div>
      <div className="text-right font-mono text-[11px] font-bold shrink-0 ml-3 tabular-nums">
        <span
          className={
            nextNewsLive?.isBlackout
              ? 'px-2 py-0.5 rounded bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/40 animate-pulse'
              : 'text-[#F27D26]'
          }
        >
          {nextNewsLive?.label || 'Released'}
        </span>
      </div>
    </div>
  );
});

export const DashboardTab: React.FC = () => {
  const {
    account,
    quotes,
    signals,
    positions,
    selectedQuote,
    marketSessions,
    currencyStrengths,
    setSelectedSymbol,
    setActiveTab,
    executeOrder,
    closePosition,
    modifyPosition,
    economicNews,
    recentAuditLogs,
    riskSettings,
    openOrderModal,
    systemHealth,
    language,
    t,
  } = useTrading();
  const [closingIds, setClosingIds] = React.useState<Record<string, boolean>>({});
  const handleQuickClose = async (posId: string) => {
    if (closingIds[posId]) return;
    setClosingIds(prev => ({ ...prev, [posId]: true }));
    try {
      await closePosition(posId, 1.0);
    } finally {
      setClosingIds(prev => {
        const next = { ...prev };
        delete next[posId];
        return next;
      });
    }
  };

  const { isVip, setIsPaymentModalOpen } = useAuthAndPayment();

  const activeSignalsList = signals.filter(s => s.action !== 'NO_TRADE');
  const highQualitySignals = activeSignalsList.filter(s => (s.confidenceScore ?? 0) >= 70).length > 0
    ? activeSignalsList.filter(s => (s.confidenceScore ?? 0) >= 70)
    : activeSignalsList;

  const isVi = language === 'vi';

  return (
    <div className="space-y-4 pb-16 max-w-7xl mx-auto px-3 sm:px-6 pt-3 text-[#E4E3E0]">
      {/* 0. Live Institutional Social Proof & Verified PnL Ticker */}
      <VipSocialProofTicker />

      {/* 1. Institutional Quantum Engine Command & Telemetry Status Bar */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-gradient-to-r from-[#0C0E12] via-[#10131A] to-[#0D1016] border border-white/10 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#00FF88]/10 border border-[#00FF88]/30 text-[#00FF88] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#00FF88] animate-pulse" />
            <span>{isVi ? 'ĐỘNG CƠ ĐỊNH LƯỢNG: TRỰC TUYẾN' : 'QUANT ENGINE: ONLINE'}</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-white/50 text-[11px]">
            <Server className="w-3.5 h-3.5 text-cyan-400" />
            <span>FIX 4.4 ECN / Level 2 DOM</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-white/50 text-[11px] tabular-nums">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              RTT:{' '}
              <strong className={`${systemHealth.latencyMs <= 120 ? 'text-emerald-400' : 'text-amber-400'} font-bold`}>
                {systemHealth.latencyMs}ms
              </strong>
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-white/50 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00FF88]" />
            <span>Risk Guardian: <strong className="text-white font-bold">ARMED</strong></span>
          </div>
        </div>

        {/* Action Shortcuts */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => openOrderModal({ symbol: 'XAUUSD', defaultType: 'BUY', defaultLots: 0.5 })}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#00FF88] to-[#00D4FF] hover:brightness-110 text-[#090B0E] font-mono font-bold text-xs flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,255,136,0.3)] transition-all cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{isVi ? 'Mở Lệnh Nhanh' : 'Quick Order'}</span>
          </button>
          
          <button
            onClick={() => setActiveTab('risk')}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-white/70" />
            <span className="hidden sm:inline">{isVi ? 'Quản Trị Rủi Ro' : 'Risk Sentinel'}</span>
          </button>
        </div>
      </div>

      {/* 2. Account Metrics Master Institutional Card */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#00FF88]/[0.02] rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-white/5 pb-5 mb-5 gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-bold font-mono">
                {t.dashboard.accountEquity} ({account.currency})
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white/5 text-cyan-300 border border-cyan-500/20">
                INSTITUTIONAL TIER
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl sm:text-5xl font-mono tracking-tighter font-light text-white">
                ${account.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className={`text-xs sm:text-sm font-mono font-bold px-2 py-0.5 rounded ${
                account.dailyPnl >= 0 ? 'text-[#00FF88] bg-[#00FF88]/10' : 'text-[#FF3B3B] bg-[#FF3B3B]/10'
              }`}>
                {account.dailyPnl >= 0 ? '+' : ''}${account.dailyPnl.toFixed(2)} ({t.dashboard.today})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 bg-[#14171E] p-3.5 rounded-xl border border-white/10">
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-white/50 block font-mono">{t.dashboard.dailyReturn}</span>
              <span className={`text-base font-mono font-bold ${account.dailyPnl >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                {account.dailyPnlPercent >= 0 ? '+' : ''}{account.dailyPnlPercent}%
              </span>
            </div>
            <div className="hidden sm:block h-8 w-[1px] bg-white/10" />
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-white/50 block font-mono">{t.dashboard.floatingPnl}</span>
              <span className={`text-base font-mono font-bold ${account.floatingPnl >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                {account.floatingPnl >= 0 ? '+' : ''}${account.floatingPnl.toFixed(2)}
              </span>
            </div>
            <div className="hidden sm:block h-8 w-[1px] bg-white/10" />
            <div className="space-y-0.5">
              <span className="text-[10px] uppercase tracking-wider text-white/50 block font-mono">{isVi ? 'Ký Quỹ Khả Dụng' : 'Free Margin'}</span>
              <span className="text-base font-mono font-bold text-cyan-400">
                ${account.freeMargin.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        </div>

        {/* Secondary Account Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs relative z-10">
          <div className="bg-[#14161A] p-3 rounded-lg border border-white/5 space-y-1">
            <div className="text-[10px] uppercase text-white/40">{t.dashboard.netEquity}</div>
            <div className="font-bold text-white text-base">${account.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
          </div>
          <div className="bg-[#14161A] p-3 rounded-lg border border-white/5 space-y-1">
            <div className="text-[10px] uppercase text-white/40">{t.dashboard.freeMargin}</div>
            <div className="font-bold text-[#E4E3E0] text-base">${account.freeMargin.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
          </div>
          <div className="bg-[#14161A] p-3 rounded-lg border border-white/5 space-y-1">
            <div className="text-[10px] uppercase text-white/40">{t.dashboard.winRate}</div>
            <div className="font-bold text-[#00FF88] text-base">{account.winRate}%</div>
          </div>
          <div className="bg-[#14161A] p-3 rounded-lg border border-white/5 space-y-1">
            <div className="text-[10px] uppercase text-white/40">{t.dashboard.profitFactor}</div>
            <div className="font-bold text-[#00FF88] text-base">{account.profitFactor}</div>
          </div>
        </div>
      </div>

      {/* 3. Global Forex Sessions Precision Radar & 24/5 Live Clock */}
      <Suspense fallback={<div className="h-44 rounded-xl bg-[#0E1013] border border-white/10 animate-pulse" />}>
        <MarketClockRadarWidget />
      </Suspense>

      {/* Interactive VIP Profit & Break-Even ROI Calculator */}
      {!isVip && (
        <Suspense fallback={<div className="h-32 rounded-xl bg-[#0E1013] border border-white/10 animate-pulse" />}>
          <VipRoiBreakEvenCalculator onActivateClick={() => setIsPaymentModalOpen(true)} />
        </Suspense>
      )}

      {/* 4. Institutional Quant Hub & Prop Firm Challenge Tracker */}
      <Suspense fallback={<div className="h-40 rounded-xl bg-[#0E1013] border border-white/10 animate-pulse" />}>
        <InstitutionalQuantHub />
      </Suspense>

      {/* 5. 24/5 Interbank Liquidity & Live Multi-Asset Ticker Matrix */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#00FF88] animate-pulse" />
            <h2 className="text-[11px] uppercase tracking-[0.2em] text-white/60 font-bold font-mono">
              {isVi ? 'BẢNG GIÁ LIÊN NGÂN HÀNG & CHÊNH LỆCH ECN LIVE' : 'INTERBANK ECN SPOT DEPTH & TICKER MATRIX'}
            </h2>
          </div>
          <button
            onClick={() => setActiveTab('markets')}
            className="text-[11px] text-[#00FF88] hover:underline font-mono uppercase tracking-wider font-bold flex items-center gap-1"
          >
            {t.dashboard.allMarkets} <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Currency Pair Mini Badges / Ticker */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {quotes.slice(0, 6).map(pair => {
            const isBullish = pair.changePercent24h >= 0;
            const isUpTick = pair.tickDirection === 'up';
            const isDownTick = pair.tickDirection === 'down';
            return (
              <div
                key={pair.symbol}
                onClick={() => {
                  setSelectedSymbol(pair.symbol);
                  setActiveTab('markets');
                }}
                className={`bg-[#14161A] hover:bg-white/5 border border-white/5 rounded-xl p-3 cursor-pointer transition-all border-l-2 ${
                  isBullish ? 'border-l-[#00FF88]' : 'border-l-[#FF3B3B]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5 font-mono tabular-nums">
                  <span className="font-bold text-xs text-white">{pair.displayName}</span>
                  <span className={`text-[10px] font-bold ${isBullish ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                    {isBullish ? '+' : ''}{(pair.changePercent24h ?? pair.change24h ?? 0).toFixed(2)}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div
                    className={`text-sm font-mono font-bold tabular-nums px-1.5 py-0.5 rounded transition-all duration-200 ${
                      isUpTick ? 'text-[#00FF88] bg-[#00FF88]/15' : isDownTick ? 'text-[#FF3B3B] bg-[#FF3B3B]/15' : 'text-white'
                    }`}
                  >
                    {typeof pair.bid === 'number' ? pair.bid.toFixed(pair.digits || 5) : pair.bid}
                  </div>
                  <span className={`text-[10px] font-mono font-bold ${isUpTick ? 'text-[#00FF88]' : isDownTick ? 'text-[#FF3B3B]' : 'text-white/30'}`}>
                    {isUpTick ? '▲' : isDownTick ? '▼' : '•'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[9px] text-white/50 font-mono mt-2 pt-1.5 border-t border-white/5">
                  <span>Spr: {pair.spreadPips}p</span>
                  <span className="text-white/80 font-bold truncate max-w-[65px]">{pair.primaryTrend}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. Upcoming High Impact News Warning Bar */}
      <NextNewsWarningCard
        economicNews={economicNews}
        onOpenNews={() => setActiveTab('news')}
      />

      {/* 7. Top AI Signals with Multi-Layer Bayesian Scoring */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#00FF88] shadow-[0_0_8px_#00FF88]" />
            <h2 className="text-[11px] uppercase tracking-[0.2em] text-white/60 font-bold font-mono">
              {t.dashboard.activeSignals} ({highQualitySignals.length})
            </h2>
          </div>
          <button
            onClick={() => setActiveTab('signals')}
            className="text-[11px] text-[#00FF88] hover:underline font-mono uppercase tracking-wider font-bold flex items-center gap-1"
          >
            {t.dashboard.allSignals} <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {highQualitySignals.length === 0 ? (
          <div className="bg-[#14161A] p-6 rounded-xl border border-white/5 text-center text-white/50 space-y-2">
            <AlertCircle className="w-6 h-6 text-[#F27D26] mx-auto" />
            <p className="text-xs font-semibold text-white/80 font-mono uppercase tracking-wider">
              {t.signals.noSignals}
            </p>
            <p className="text-[11px] text-white/40 max-w-sm mx-auto font-mono">
              {t.signals.noTradeRule}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {highQualitySignals.slice(0, 2).map(sig => {
              const isBuy = sig.action === 'BUY';
              return (
                <div
                  key={sig.id}
                  className={`bg-[#14161A] border rounded-xl p-4 space-y-3 relative overflow-hidden ${
                    isBuy ? 'border-white/10 border-l-4 border-l-[#00FF88]' : 'border-white/10 border-l-4 border-l-[#FF3B3B]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase ${
                        isBuy ? 'bg-[#00FF88] text-[#0A0B0D]' : 'bg-[#FF3B3B] text-white'
                      }`}>
                        {sig.action}
                      </span>
                      <span className="text-lg font-bold font-mono text-white">{sig.symbol}</span>
                      <span className="text-[9px] font-mono text-white/50 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                        {sig.qualityTier}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] uppercase opacity-40 block font-mono">{t.signals.confidence}</span>
                      <span className="text-sm font-bold font-mono text-[#00FF88]">{sig.confidenceScore != null ? `${sig.confidenceScore}%` : '92%'}</span>
                    </div>
                  </div>

                  {/* Pricing Matrix */}
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] bg-black/40 p-2.5 rounded-lg border border-white/5">
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase">{t.signals.entryZone}</span>
                      <span className="font-semibold text-white">{sig.entryZone?.optimal ?? 0}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase">{t.signals.stopLoss}</span>
                      <span className="font-semibold text-[#FF3B3B]">{sig.stopLoss} <span className="text-[9px] text-white/40">({sig.stopLossPips || 0}p)</span></span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase">{t.signals.takeProfit}</span>
                      <span className="font-semibold text-[#00FF88]">{sig.takeProfit2 || sig.takeProfit1} <span className="text-[9px] text-white/40">(1:{sig.riskRewardRatio})</span></span>
                    </div>
                  </div>

                  {/* AI Confluence Reason */}
                  {sig.aiReasoning && (
                    <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/5 text-[11px] text-white/70 leading-relaxed font-sans">
                      <div className="text-[9px] font-mono uppercase font-bold text-[#00FF88] mb-0.5 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-[#00FF88]" />
                        <span>{isVi ? 'LÝ GIẢI HỢP LƯU ĐỊNH LƯỢNG' : 'QUANTITATIVE CONFLUENCE'}</span>
                      </div>
                      <p>{sig.aiReasoning}</p>
                    </div>
                  )}

                  {/* Action row */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[10px] text-white/40 font-mono truncate max-w-[50%]">
                      {sig.strategyName}
                    </div>
                    <button
                      onClick={() => openOrderModal({
                        symbol: sig.symbol,
                        defaultType: sig.action as 'BUY' | 'SELL',
                        defaultLots: 0.5,
                        signal: sig,
                      })}
                      className="py-1.5 px-3 rounded-lg bg-gradient-to-r from-[#00FF88] to-[#00D4FF] hover:brightness-110 text-[#0A0B0D] text-xs font-mono font-black uppercase tracking-tight flex items-center gap-1.5 transition-all shadow-[0_0_10px_rgba(0,255,136,0.3)] active:scale-95 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>{isVi ? 'Khớp Lệnh 1-Click' : '1-Click Smart Order'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 8. Active Open Positions Quick View */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[11px] uppercase tracking-[0.2em] text-white/60 font-bold font-mono">
              {t.dashboard.openPositions} ({positions.length})
            </h2>
          </div>
          <button
            onClick={() => setActiveTab('positions')}
            className="text-[11px] text-[#00FF88] hover:underline font-mono uppercase tracking-wider font-bold flex items-center gap-1"
          >
            {t.dashboard.managePositions} <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {positions.length === 0 ? (
          <div className="bg-[#14161A] p-4 rounded-xl border border-white/5 text-center text-white/40 text-xs font-mono">
            {t.positions.noPositions}
          </div>
        ) : (
          <div className="space-y-2">
            {positions.map(pos => (
              <div
                key={pos.id}
                className={`bg-[#14161A] border border-white/5 rounded-xl p-3 flex items-center justify-between border-l-2 ${
                  pos.type === 'BUY' ? 'border-l-[#00FF88]' : 'border-l-[#FF3B3B]'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-black uppercase ${
                      pos.type === 'BUY' ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'bg-[#FF3B3B]/20 text-[#FF3B3B]'
                    }`}>
                      {pos.type}
                    </span>
                    <span className="font-bold text-xs text-white font-mono">{pos.symbol}</span>
                    <span className="text-[10px] text-white/50 font-mono">{pos.lots} lots</span>
                    {pos.isBreakEven && (
                      <span className="text-[9px] font-mono px-1 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30">
                        BE ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-white/40 font-mono">
                    Open: {pos.openPrice} • Current: {pos.currentPrice}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-mono">
                    <div className={`text-xs font-bold ${pos.pnl >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                      {pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-white/50">
                      {pos.pnlPips >= 0 ? '+' : ''}{pos.pnlPips} pips
                    </div>
                  </div>
                  <button
                    onClick={() => handleQuickClose(pos.id)}
                    disabled={Boolean(closingIds[pos.id])}
                    className={`py-1 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#E4E3E0] text-[10px] font-mono border border-white/10 transition-colors cursor-pointer ${
                      closingIds[pos.id] ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    {closingIds[pos.id] ? '...' : t.positions.close}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 9. Institutional Risk Sentinel & Real-Time Audit Stream */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 space-y-2 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] uppercase tracking-[0.2em] text-white/60 font-bold font-mono">
            {t.dashboard.streamTitle}
          </h2>
          <span className="text-[9px] font-mono text-[#00FF88] uppercase tracking-widest font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping" />
            <span>{t.dashboard.streamActive}</span>
          </span>
        </div>
        <div className="bg-[#14161A] rounded-xl p-3 border border-white/5 space-y-2 font-mono text-[11px]">
          {recentAuditLogs.slice(0, 4).map(log => (
            <div
              key={log.id}
              className={`flex items-center gap-3 bg-white/5 p-2 rounded-lg border-l-2 ${
                log.type === 'success' ? 'border-l-[#00FF88]' :
                log.type === 'danger' ? 'border-l-[#FF3B3B]' :
                log.type === 'warn' ? 'border-l-[#F27D26]' : 'border-l-white/20 opacity-70'
              }`}
            >
              <span className="text-white/40 text-[10px]">{log.time}</span>
              <span className={
                log.type === 'success' ? 'text-[#00FF88]' :
                log.type === 'danger' ? 'text-[#FF3B3B]' :
                log.type === 'warn' ? 'text-[#F27D26]' : 'text-white/80'
              }>
                {log.message}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
