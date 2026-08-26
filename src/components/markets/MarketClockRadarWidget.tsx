import React, { useState, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Clock,
  Globe,
  Zap,
  Activity,
  Flame,
  AlertCircle,
  Bell,
  BellOff,
  ChevronRight,
  TrendingUp,
  ShieldAlert,
  Info,
  Calendar,
} from 'lucide-react';

interface MarketClockRadarWidgetProps {
  compact?: boolean;
  onOpenDetailsModal?: () => void;
}

export const MarketClockRadarWidget: React.FC<MarketClockRadarWidgetProps> = ({
  compact = false,
  onOpenDetailsModal,
}) => {
  const {
    marketSessions,
    language,
    t,
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    setIsMarketClockModalOpen,
  } = useTrading();

  // Local second-by-second ticker for ultra-smooth live countdown
  const [localSecondsOffset, setLocalSecondsOffset] = useState<number>(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setLocalSecondsOffset(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format seconds to HH:MM:SS or DDd HH:MM:SS
  const formatSeconds = (totalSec?: number) => {
    if (typeof totalSec !== 'number' || isNaN(totalSec)) return '00:00:00';
    const sec = Math.max(0, totalSec - localSecondsOffset);
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = Math.floor(sec % 60);
    const pad = (n: number) => n.toString().padStart(2, '0');

    if (days > 0) {
      return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  if (!marketSessions) {
    return (
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-4 animate-pulse flex items-center justify-center text-xs font-mono text-white/40">
        <Clock className="w-4 h-4 mr-2 animate-spin text-[#00FF88]" />
        Đang đồng bộ hóa đồng hồ phiên giao dịch toàn cầu...
      </div>
    );
  }

  const {
    isMarketOpen = true,
    utcTime = '',
    isLondonNewYorkOverlap = false,
    activeSessionName = 'Global Session',
    totalMarketVolatilityScore = 50,
    marketPhase = 'MEDIUM_LIQUIDITY',
    marketPhaseLabel = 'Active Institutional Market Phase',
    weekendCountdown = { isWeekend: false, secondsRemaining: 0, formattedTime: '00:00:00', eventLabel: '', targetUtcTime: '' },
    nextSessionEvent = { sessionName: '', action: 'OPENS', secondsRemaining: 0, formattedCountdown: '00:00:00', label: '', city: '' },
    sessions = [],
  } = marketSessions;

  // Calculate current UTC progress in 24h for the visual timeline (0-100%)
  const now = new Date();
  const utcHoursDecimal = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const currentUtcPositionPct = (utcHoursDecimal / 24) * 100;

  const handleOpenModal = () => {
    if (onOpenDetailsModal) {
      onOpenDetailsModal();
    } else {
      setIsMarketClockModalOpen(true);
    }
  };

  return (
    <div
      id="forex-market-clock-radar"
      className="bg-[#0E1013] border border-white/10 rounded-xl p-3.5 sm:p-5 shadow-2xl space-y-4 relative overflow-hidden transition-all duration-300"
    >
      {/* Background ambient liquidity glow */}
      <div
        className={`absolute -right-20 -top-20 w-64 h-64 rounded-full blur-3xl pointer-events-none transition-all duration-1000 ${
          !isMarketOpen
            ? 'bg-amber-600/10'
            : isLondonNewYorkOverlap
            ? 'bg-[#00FF88]/15'
            : 'bg-cyan-500/10'
        }`}
      />

      {/* Top Banner: Status + Big Live Countdown */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border-b border-white/5 pb-3">
        {/* Left: Market Live / Weekend Closed Badge */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className={`flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs font-mono font-bold tracking-wider uppercase transition-all shadow-md ${
              isMarketOpen
                ? isLondonNewYorkOverlap
                  ? 'bg-[#00FF88]/20 border-[#00FF88]/50 text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.3)]'
                  : 'bg-[#00FF88]/10 border-[#00FF88]/30 text-[#00FF88]'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
            }`}
          >
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isMarketOpen ? 'bg-[#00FF88]' : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  isMarketOpen ? 'bg-[#00FF88]' : 'bg-amber-400'
                }`}
              />
            </span>
            <span>
              {isMarketOpen
                ? language === 'vi'
                  ? 'THỊ TRƯỜNG ĐANG MỞ CỬA 24/5'
                  : 'GLOBAL FOREX 24/5 ACTIVE'
                : language === 'vi'
                ? 'THỊ TRƯỜNG ĐÓNG CỬA CUỐI TUẦN'
                : 'WEEKEND MARKET CLOSED'}
            </span>
          </div>

          {/* Overlap Liquidity Flag */}
          {isLondonNewYorkOverlap && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#00FF88]/20 to-[#00D4FF]/20 border border-[#00FF88]/40 text-white font-mono text-[10px] font-black uppercase tracking-wider animate-pulse">
              <Zap className="w-3 h-3 text-[#00FF88] fill-[#00FF88]" />
              <span>{language === 'vi' ? 'ĐỈNH THANH KHOẢN (LONDON - NY)' : 'PEAK OVERLAP'}</span>
            </div>
          )}

          {/* Volatility Index Gauge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-white/70">
            <Flame className="w-3 h-3 text-[#F27D26]" />
            <span>
              {language === 'vi' ? 'Chỉ số biến động' : 'Market Volatility'}:{' '}
              <strong className="text-white">{totalMarketVolatilityScore}%</strong>
            </span>
          </div>
        </div>

        {/* Right: Master Clock & Target Countdown Ticker */}
        <div className="flex items-center gap-3 self-stretch md:self-auto justify-between md:justify-end">
          {/* Real-time Clock Badge */}
          <div className="bg-[#14161A] px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[#00FF88]" />
            <div className="text-right">
              <div className="text-[9px] uppercase font-mono text-white/40 leading-none">
                {language === 'vi' ? 'Giờ Chuẩn UTC' : 'Global UTC Time'}
              </div>
              <div className="text-xs font-mono font-black text-white tracking-widest leading-tight mt-0.5">
                {utcTime}
              </div>
            </div>
          </div>

          {/* Weekend / Session Countdown Matrix Pill */}
          <div className="bg-gradient-to-r from-[#16171A] to-[#1A1C23] px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-2.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
            <div>
              <div className="text-[9px] uppercase font-mono text-white/40 leading-none truncate max-w-[130px] sm:max-w-none">
                {isMarketOpen
                  ? language === 'vi'
                    ? 'Đóng cửa tuần sau'
                    : 'Weekend Close In'
                  : language === 'vi'
                  ? 'Mở cửa tuần mới sau'
                  : 'Market Reopen In'}
              </div>
              <div className="text-xs font-mono font-black text-[#00FF88] tracking-wider leading-tight mt-0.5">
                {formatSeconds(weekendCountdown?.secondsRemaining)}
              </div>
            </div>
          </div>

          {/* Full Radar Details Button */}
          <button
            onClick={handleOpenModal}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
            title={language === 'vi' ? 'Mở bản đồ radar chi tiết múi giờ' : 'Open World Sessions Radar'}
          >
            <ChevronRight className="w-4 h-4 text-[#00FF88]" />
          </button>
        </div>
      </div>

      {/* Visual 24-Hour Market Session Timeline Strip */}
      <div className="bg-[#0B0D10] border border-white/10 rounded-xl p-3 sm:p-4 space-y-3 shadow-inner">
        {/* Timeline Header with Clean Responsive Flex */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono border-b border-white/5 pb-2">
          <div className="flex items-center gap-1.5 text-white/80">
            <Globe className="w-3.5 h-3.5 text-[#00FF88]" />
            <span className="font-bold tracking-tight">
              {language === 'vi' ? 'Dải 24h Phiên Giao Dịch Toàn Cầu' : '24-Hour Global Trading Timeline'}
            </span>
          </div>

          <div className="flex items-center gap-2 bg-white/5 px-2.5 py-1 rounded-md border border-white/5 text-white/70">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00FF88] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00FF88]" />
            </span>
            <span className="text-[10px] text-white/50 uppercase">
              {language === 'vi' ? 'Thời gian' : 'Current'}:
            </span>
            <strong className="text-white font-bold font-mono tracking-wider">
              {now.toISOString().slice(11, 19)} UTC
            </strong>
          </div>
        </div>

        {/* 24h Dual-Lane Visual Gantt Container */}
        <div className="relative w-full bg-[#121418] rounded-lg border border-white/10 p-1.5 space-y-1.5 select-none overflow-hidden">
          {/* Overlap Liquidity Zone Highlight across all tracks (12:00 - 16:00 UTC) */}
          <div
            className="absolute top-0 bottom-0 bg-gradient-to-b from-[#00FF88]/15 via-[#00D4FF]/10 to-[#00FF88]/15 border-x border-[#00FF88]/50 shadow-[0_0_15px_rgba(0,255,136,0.15)] pointer-events-none z-0"
            style={{ left: `${(12 / 24) * 100}%`, width: `${(4 / 24) * 100}%` }}
          >
            <div className="absolute top-0.5 inset-x-0 flex justify-center">
              <span className="text-[7.5px] font-mono font-black text-[#00FF88] bg-[#0E1013]/90 px-1 rounded border border-[#00FF88]/40 uppercase tracking-tighter shadow-sm">
                ⚡ Overlap
              </span>
            </div>
          </div>

          {/* Track 1: Sydney & London (Never overlap each other: Syd 21-06, Lon 07-16) */}
          <div className="relative h-6 w-full bg-black/20 rounded z-10">
            {/* Sydney Split A: 00:00 - 06:00 (left 0%, width 25%) */}
            <div
              className="absolute top-0.5 bottom-0.5 bg-gradient-to-r from-amber-500/25 to-amber-600/30 border border-amber-500/50 rounded flex items-center px-1.5 overflow-hidden transition-all hover:bg-amber-500/40"
              style={{ left: '0%', width: `${(6 / 24) * 100}%` }}
              title="Sydney Session (00:00 - 06:00 UTC)"
            >
              <span className="text-[9px] font-mono font-bold text-amber-300 truncate">
                Sydney (ASX)
              </span>
            </div>

            {/* London: 07:00 - 16:00 (left 29.17%, width 37.5%) */}
            <div
              className="absolute top-0.5 bottom-0.5 bg-gradient-to-r from-cyan-500/25 to-blue-600/30 border border-cyan-400/50 rounded flex items-center justify-between px-2 overflow-hidden transition-all hover:bg-cyan-500/40"
              style={{ left: `${(7 / 24) * 100}%`, width: `${(9 / 24) * 100}%` }}
              title="London Session (07:00 - 16:00 UTC)"
            >
              <span className="text-[9px] font-mono font-bold text-cyan-200 truncate">
                London (LSE)
              </span>
              <span className="text-[8px] font-mono text-cyan-300/70 hidden sm:inline">07-16h</span>
            </div>

            {/* Sydney Split B: 21:00 - 24:00 (left 87.5%, width 12.5%) */}
            <div
              className="absolute top-0.5 bottom-0.5 bg-gradient-to-r from-amber-600/30 to-amber-500/25 border border-amber-500/50 rounded flex items-center px-1.5 overflow-hidden transition-all hover:bg-amber-500/40"
              style={{ left: `${(21 / 24) * 100}%`, width: `${(3 / 24) * 100}%` }}
              title="Sydney Session (21:00 - 24:00 UTC)"
            >
              <span className="text-[9px] font-mono font-bold text-amber-300 truncate">
                Sydney
              </span>
            </div>
          </div>

          {/* Track 2: Tokyo & New York (Never overlap each other: Tokyo 00-09, NY 12-21) */}
          <div className="relative h-6 w-full bg-black/20 rounded z-10">
            {/* Tokyo: 00:00 - 09:00 (left 0%, width 37.5%) */}
            <div
              className="absolute top-0.5 bottom-0.5 bg-gradient-to-r from-rose-500/25 to-pink-600/30 border border-rose-500/50 rounded flex items-center justify-between px-2 overflow-hidden transition-all hover:bg-rose-500/40"
              style={{ left: '0%', width: `${(9 / 24) * 100}%` }}
              title="Tokyo Session (00:00 - 09:00 UTC)"
            >
              <span className="text-[9px] font-mono font-bold text-rose-300 truncate">
                Tokyo (TSE)
              </span>
              <span className="text-[8px] font-mono text-rose-300/70 hidden sm:inline">00-09h</span>
            </div>

            {/* New York: 12:00 - 21:00 (left 50%, width 37.5%) */}
            <div
              className="absolute top-0.5 bottom-0.5 bg-gradient-to-r from-emerald-500/25 to-teal-600/30 border border-emerald-400/50 rounded flex items-center justify-between px-2 overflow-hidden transition-all hover:bg-emerald-500/40"
              style={{ left: `${(12 / 24) * 100}%`, width: `${(9 / 24) * 100}%` }}
              title="New York Session (12:00 - 21:00 UTC)"
            >
              <span className="text-[9px] font-mono font-bold text-emerald-200 truncate">
                New York (NYSE)
              </span>
              <span className="text-[8px] font-mono text-emerald-300/70 hidden sm:inline">12-21h</span>
            </div>
          </div>

          {/* Real-time Current UTC Needle Indicator */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white z-30 shadow-[0_0_10px_#00FF88] pointer-events-none transition-all duration-300"
            style={{ left: `${Math.min(99.5, Math.max(0.5, currentUtcPositionPct))}%` }}
          >
            <div className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-white ring-2 ring-[#00FF88] shadow-[0_0_8px_#00FF88]" />
            <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 rounded-full bg-white ring-2 ring-[#00FF88]" />
          </div>
        </div>

        {/* Separated Time Scale Ticks (Cleanly outside and below the tracks) */}
        <div className="relative pt-1 border-t border-white/10">
          <div className="flex justify-between items-center text-[9px] font-mono text-white/50 px-0.5">
            <span className="relative flex flex-col items-center">
              <span className="w-0.5 h-1 bg-white/20 mb-0.5" />
              00:00
            </span>
            <span className="relative flex flex-col items-center">
              <span className="w-0.5 h-1 bg-white/20 mb-0.5" />
              04:00
            </span>
            <span className="relative flex flex-col items-center">
              <span className="w-0.5 h-1 bg-white/20 mb-0.5" />
              08:00
            </span>
            <span className="relative flex flex-col items-center text-[#00FF88] font-bold">
              <span className="w-0.5 h-1.5 bg-[#00FF88] mb-0.5" />
              12:00
            </span>
            <span className="relative flex flex-col items-center text-[#00FF88] font-bold">
              <span className="w-0.5 h-1.5 bg-[#00FF88] mb-0.5" />
              16:00
            </span>
            <span className="relative flex flex-col items-center">
              <span className="w-0.5 h-1 bg-white/20 mb-0.5" />
              20:00
            </span>
            <span className="relative flex flex-col items-center">
              <span className="w-0.5 h-1 bg-white/20 mb-0.5" />
              24:00
            </span>
          </div>
        </div>

        {/* Quick Legend Chips */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[9px] font-mono text-white/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-amber-500/80" /> Sydney (21-06)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-rose-500/80" /> Tokyo (00-09)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-cyan-500/80" /> London (07-16)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-emerald-500/80" /> New York (12-21)
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[#00FF88] font-bold bg-[#00FF88]/10 px-1.5 py-0.5 rounded border border-[#00FF88]/20">
            <Zap className="w-2.5 h-2.5" /> Overlap: 12:00 - 16:00 UTC
          </span>
        </div>
      </div>

      {/* Grid of 4 Major Global Sessions with Precision Digital Countdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {sessions.map(sess => {
          const isSessionOpen = sess.isOpen;
          const isClosingSoon = sess.status === 'CLOSING SOON';
          const isOpeningSoon = sess.status === 'OPENING SOON';

          return (
            <div
              key={sess.name}
              className={`p-3 sm:p-3.5 rounded-lg border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
                isSessionOpen
                  ? 'bg-gradient-to-b from-[#14161A] to-[#16191E] border-[#00FF88]/40 shadow-[0_0_15px_rgba(0,255,136,0.1)] text-white'
                  : 'bg-[#121316]/70 border-white/5 text-white/50 hover:border-white/15'
              }`}
            >
              {/* Top Row: City & Status Badge */}
              <div className="flex items-center justify-between gap-1 mb-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSessionOpen
                        ? 'bg-[#00FF88] shadow-[0_0_8px_#00FF88]'
                        : isOpeningSoon
                        ? 'bg-cyan-400 animate-pulse'
                        : 'bg-white/20'
                    }`}
                  />
                  <span className="font-bold text-xs text-white font-mono">{sess.city}</span>
                </div>

                <span
                  className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold tracking-wider uppercase ${
                    isSessionOpen
                      ? isClosingSoon
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse'
                        : 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30'
                      : isOpeningSoon
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 animate-pulse'
                      : 'bg-white/5 text-white/40 border border-white/5'
                  }`}
                >
                  {sess.status}
                </span>
              </div>

              {/* Middle: Big Countdown Clock */}
              <div className="my-1.5 space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-[10px] font-mono text-white/40 uppercase">
                    {sess.nextEvent === 'CLOSES'
                      ? language === 'vi'
                        ? 'Đóng cửa sau:'
                        : 'Closes in:'
                      : language === 'vi'
                      ? 'Mở cửa sau:'
                      : 'Opens in:'}
                  </span>
                  <span className="text-[10px] font-mono text-white/30">
                    UTC {sess.openUtc}:00 - {sess.closeUtc}:00
                  </span>
                </div>

                <div
                  className={`text-sm sm:text-base font-mono font-black tracking-widest transition-all ${
                    isSessionOpen
                      ? isClosingSoon
                        ? 'text-amber-400'
                        : 'text-[#00FF88]'
                      : isOpeningSoon
                      ? 'text-cyan-400'
                      : 'text-white/60'
                  }`}
                >
                  {formatSeconds(sess?.secondsRemaining)}
                </div>

                {/* Progress bar if open */}
                {isSessionOpen && (
                  <div className="space-y-1 pt-1">
                    <div className="w-full bg-white/10 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-[#00FF88] h-full rounded-full transition-all duration-700 shadow-[0_0_6px_#00FF88]"
                        style={{ width: `${sess.progressPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[8.5px] font-mono text-white/40">
                      <span>{language === 'vi' ? 'Tiến độ' : 'Progress'}: {sess.progressPercent}%</span>
                      <span>{language === 'vi' ? 'Hệ số thanh khoản' : 'Liquidity'}: {sess.volatilityMultiplier}x</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom: Recommended Pairs & Local Hub Time */}
              <div className="pt-2 mt-1 border-t border-white/5 flex items-center justify-between text-[9px] font-mono">
                <span className="text-white/40">
                  {sess.localTimezone}: <strong className="text-white">{sess.localTime}</strong>
                </span>
                <span className="text-[#00FF88] font-bold truncate max-w-[120px]">
                  {(sess.optimalPairs || []).slice(0, 2).join(', ')}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Nearest Upcoming Session Alert Banner */}
      <div className="bg-[#14161A] p-2.5 rounded-lg border border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 text-white/70">
          <Zap className="w-3.5 h-3.5 text-[#00FF88]" />
          <span>
            {language === 'vi' ? 'Sự kiện phiên kế tiếp' : 'Next Session Event'}:{' '}
            <strong className="text-white font-bold">{nextSessionEvent?.label || 'Session Update'}</strong>
          </span>
          <span className="px-1.5 py-0.2 rounded bg-[#00FF88]/15 text-[#00FF88] font-bold text-[11px]">
            {formatSeconds(nextSessionEvent?.secondsRemaining)}
          </span>
        </div>

        <button
          onClick={handleOpenModal}
          className="text-[#00FF88] hover:underline text-[11px] flex items-center gap-1 cursor-pointer"
        >
          {language === 'vi' ? 'Xem phân tích chiến lược phiên & giờ thế giới' : 'View session strategies & world clocks'}
          <ChevronRight className="w-3 h-3 inline" />
        </button>
      </div>
    </div>
  );
};
