import React, { useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useSyncedSecondNow, computeLiveMarketClockState } from '../../utils/countdownClock';
import {
  X,
  Clock,
  Globe,
  Zap,
  Flame,
  ShieldAlert,
  Calendar,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
  TrendingUp,
  Sliders,
  Sparkles,
} from 'lucide-react';

export const MarketClockModal: React.FC = () => {
  const {
    isMarketClockModalOpen,
    setIsMarketClockModalOpen,
    marketSessions,
    language,
    t,
    audioAlertsEnabled,
    setAudioAlertsEnabled,
  } = useTrading();

  const nowMs = useSyncedSecondNow(isMarketClockModalOpen);
  const liveMarket = useMemo(
    () => (isMarketClockModalOpen ? computeLiveMarketClockState(marketSessions, nowMs) : null),
    [isMarketClockModalOpen, marketSessions, nowMs]
  );

  if (!isMarketClockModalOpen || !liveMarket) return null;

  const {
    isMarketOpen = true,
    statusText = 'Active',
    utcTime = '',
    isLondonNewYorkOverlap = false,
    activeSessionName = 'Global Session',
    marketPhase = 'MEDIUM_LIQUIDITY',
    marketPhaseLabel = 'Active Institutional Market Phase',
    weekendCountdown = { isWeekend: false, secondsRemaining: 0, formattedTime: '00:00:00', eventLabel: 'Market Status', targetUtcTime: 'Friday 22:00 UTC' },
    sessions = [],
    worldClocks = [],
    totalMarketVolatilityScore = 50,
  } = liveMarket;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn select-none">
      <div className="bg-[#0D0F12] border border-white/15 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-[0_0_50px_rgba(0,0,0,0.8)] flex flex-col text-[#E4E3E0] font-sans">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 sticky top-0 bg-[#0D0F12]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#00FF88]/10 border border-[#00FF88]/30 text-[#00FF88]">
              <Globe className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold font-mono text-white tracking-tight">
                  {language === 'vi'
                    ? 'RADAR PHIÊN GIAO DỊCH & ĐỒNG HỒ TÀI CHÍNH TOÀN CẦU'
                    : 'GLOBAL FOREX SESSIONS RADAR & WORLD CLOCKS'}
                </h2>
              </div>
              <p className="text-xs font-mono text-white/50">
                {language === 'vi'
                  ? 'Theo dõi chính xác 24/5 các trung tâm thanh khoản liên ngân hàng'
                  : 'Real-time 24/5 Interbank Liquidity Hub Synchronization'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setAudioAlertsEnabled(!audioAlertsEnabled)}
              className={`p-2 rounded-lg border transition-all ${
                audioAlertsEnabled
                  ? 'bg-[#00FF88]/10 border-[#00FF88]/40 text-[#00FF88]'
                  : 'bg-white/5 border-white/10 text-white/40 hover:text-white'
              }`}
              title={audioAlertsEnabled ? 'Tắt âm báo phiên' : 'Bật âm báo phiên'}
            >
              {audioAlertsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setIsMarketClockModalOpen(false)}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-6">
          {/* Status & Master Countdown Hero Card */}
          <div className="bg-gradient-to-r from-[#14171D] via-[#161B22] to-[#121418] border border-white/10 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isMarketOpen ? 'bg-[#00FF88] shadow-[0_0_10px_#00FF88]' : 'bg-amber-400'
                  }`}
                />
                <span className="text-xs uppercase font-mono font-black tracking-widest text-[#00FF88]">
                  {statusText}
                </span>
                {isLondonNewYorkOverlap && (
                  <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 animate-pulse">
                    ⚡ Overlap Peak
                  </span>
                )}
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-white">
                {marketPhaseLabel}
              </div>
              <div className="text-xs text-white/50 font-mono">
                {language === 'vi' ? 'Phiên đang hoạt động' : 'Active Sessions'}:{' '}
                <strong className="text-white">{activeSessionName}</strong> • {language === 'vi' ? 'Biến động thị trường' : 'Volatility'}:{' '}
                <strong className="text-[#00FF88]">{totalMarketVolatilityScore}%</strong>
              </div>
            </div>

            <div className="bg-[#0A0B0E] p-3.5 rounded-xl border border-white/10 text-right min-w-[220px]">
              <div className="text-[10px] uppercase font-mono text-white/40">
                {weekendCountdown?.eventLabel || 'Market Status'}
              </div>
              <div className="text-xl sm:text-2xl font-mono font-black text-[#00FF88] tracking-widest my-0.5 tabular-nums">
                {weekendCountdown?.formattedTime || '00:00:00'}
              </div>
              <div className="text-[9px] font-mono text-white/30 truncate">
                Target: {weekendCountdown?.targetUtcTime || 'Friday 22:00 UTC'}
              </div>
            </div>
          </div>

          {/* Section 1: Major Financial World Clocks Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs uppercase font-mono font-bold tracking-wider text-white/60 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#00FF88]" />
                {language === 'vi' ? 'Đồng hồ các trung tâm tài chính thế giới' : 'Global Financial Hub Clocks'}
              </h3>
              <span className="text-[10px] font-mono text-[#00FF88] tabular-nums font-bold">
                UTC Master Sync • {utcTime}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 font-mono">
              {worldClocks.map(clk => (
                <div
                  key={clk.city}
                  className="bg-[#14161A] p-3 rounded-lg border border-white/5 space-y-1 hover:border-white/15 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{clk.city}</span>
                    {clk.isDay ? (
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-indigo-300" />
                    )}
                  </div>
                  <div className="text-lg font-black text-white tracking-tight tabular-nums">{clk.time}</div>
                  <div className="flex items-center justify-between text-[9px] text-white/40">
                    <span className="truncate max-w-[75%]">{clk.date} • {clk.code}</span>
                    <span className="font-semibold text-white/60">{clk.isDay ? 'DAY' : 'NGT'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Detailed Session Strategy Playbook Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs uppercase font-mono font-bold tracking-wider text-white/60 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[#00FF88]" />
                {language === 'vi' ? 'Chi tiết phiên & Chiến lược tối ưu' : 'Session Characteristics & Optimal Setups'}
              </h3>
              <span className="text-[10px] font-mono text-[#00FF88]">Institutional Confluence</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
              {sessions.map(sess => (
                <div
                  key={sess.name}
                  className={`p-4 rounded-xl border space-y-2.5 transition-all ${
                    sess.isOpen
                      ? 'bg-gradient-to-b from-[#15191E] to-[#111317] border-[#00FF88]/30 shadow-[0_0_15px_rgba(0,255,136,0.08)]'
                      : 'bg-[#121417]/80 border-white/5 text-white/60'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            sess.isOpen ? 'bg-[#00FF88] shadow-[0_0_6px_#00FF88]' : 'bg-white/20'
                          }`}
                        />
                        <span className="font-bold text-sm text-white">{sess.city}</span>
                        <span className="text-[10px] text-white/40">({sess.country})</span>
                      </div>
                      <div className="text-[10px] text-white/40 mt-0.5">
                        UTC {sess.openUtc}:00 → {sess.closeUtc}:00 ({sess.localTimezone})
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase ${
                          sess.isOpen
                            ? 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30'
                            : 'bg-white/5 text-white/40'
                        }`}
                      >
                        {sess.status}
                      </span>
                      <div className="text-[11px] font-bold text-white mt-1 tabular-nums">
                        {sess.nextEvent === 'CLOSES' ? 'Closes in ' : 'Opens in '}
                        <span className={sess.isOpen ? 'text-[#00FF88]' : 'text-white/80'}>
                          {sess.formattedCountdown}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-white/70 font-sans leading-relaxed">
                    {sess.characteristic}
                  </p>

                  <div className="space-y-1.5 pt-1 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-white/40">
                        {language === 'vi' ? 'Cặp tiền tối ưu' : 'Optimal Pairs'}:
                      </span>
                      <span className="text-[#00FF88] font-bold">
                        {(sess.optimalPairs || []).join(' • ')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-white/40">
                        {language === 'vi' ? 'Chiến lược đề xuất' : 'Algorithmic Setup'}:
                      </span>
                      <span className="text-cyan-300 font-semibold truncate max-w-[200px]">
                        {(sess.bestStrategies || []).join(', ')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Institutional Rules & Rollover Warnings */}
          <div className="bg-[#14161A] border border-amber-500/30 rounded-xl p-4 space-y-2 font-sans text-xs">
            <div className="flex items-center gap-2 text-amber-400 font-mono font-bold text-xs uppercase">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>
                {language === 'vi'
                  ? 'Quy Tắc Quản Trị Rủi Ro Khi Chuyển Phiên (Rollover 21:00 - 22:00 UTC)'
                  : 'Rollover Risk Protocols (21:00 - 22:00 UTC)'}
              </span>
            </div>
            <p className="text-white/70 leading-relaxed">
              {language === 'vi'
                ? 'Lúc 21:00 - 22:00 UTC (khoảng 04:00 - 05:00 sáng giờ VN), các ngân hàng thanh toán thanh khoản toàn cầu thực hiện quyết toán qua đêm (Rollover / Daily Settlement). Trong khung giờ này, Spread có thể giãn nở từ 2x đến 5x. Robot AI sẽ tự động kích hoạt chế độ bảo vệ Spread và hạn chế khớp lệnh Scalping rủi ro cao.'
                : 'During 21:00 - 22:00 UTC, global liquidity providers settle daily rollovers. Spreads may widen 2x to 5x. The AI Execution Engine automatically halts high-frequency scalping to safeguard account equity.'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 flex items-center justify-between bg-[#0D0F12]">
          <div className="text-xs font-mono text-white/40">
            {language === 'vi'
              ? 'Chu kỳ giao dịch Forex 24/5: Mở Chủ Nhật 21:00 UTC - Đóng Thứ Sáu 22:00 UTC'
              : 'Standard 24/5 Schedule: Opens Sun 21:00 UTC - Closes Fri 22:00 UTC'}
          </div>
          <button
            onClick={() => setIsMarketClockModalOpen(false)}
            className="px-4 py-2 rounded-lg bg-[#00FF88] text-[#0A0B0D] font-mono font-bold text-xs hover:bg-[#00FF88]/90 transition-all cursor-pointer"
          >
            {language === 'vi' ? 'Đã Hiểu & Đóng' : 'Close Radar'}
          </button>
        </div>
      </div>
    </div>
  );
};
