import React, { useState, useEffect } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  TrendingUp,
  Crown,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Users,
  Flame,
  ArrowUpRight,
} from 'lucide-react';

interface VerifiedEvent {
  id: string;
  type: 'TRADE_WIN' | 'VIP_UPGRADE' | 'PROP_PASS';
  user: string;
  location: string;
  details: string;
  profit?: string;
  pips?: string;
  timeAgo: string;
  network?: string;
}

const SAMPLE_EVENTS: VerifiedEvent[] = [
  {
    id: '1',
    type: 'TRADE_WIN',
    user: 'Trader #4892 (nguyen***)',
    location: 'Hà Nội',
    details: 'Chốt lời XAUUSD (Buy @ 2642.50) bằng AI Confluence',
    profit: '+$485.00 USDT',
    pips: '+68.5 Pips',
    timeAgo: 'Vừa xong',
  },
  {
    id: '2',
    type: 'VIP_UPGRADE',
    user: 'Trader #1048 (alex_***)',
    location: 'Singapore',
    details: 'Vừa nâng cấp Gói VIP Thể Chế 1 Năm',
    network: 'TRC20',
    timeAgo: '1 phút trước',
  },
  {
    id: '3',
    type: 'TRADE_WIN',
    user: 'Trader #7721 (hoang_fx***)',
    location: 'TP.HCM',
    details: 'Hit Full TP2 GBPJPY Liquidity Sweep',
    profit: '+$620.00 USDT',
    pips: '+82.0 Pips',
    timeAgo: '3 phút trước',
  },
  {
    id: '4',
    type: 'PROP_PASS',
    user: 'Trader #3319 (david_***)',
    location: 'London',
    details: 'Vượt qua vòng 1 Quỹ FTMO $100K với AI Risk Shield',
    profit: '+$10,000 Funded',
    timeAgo: '5 phút trước',
  },
  {
    id: '5',
    type: 'VIP_UPGRADE',
    user: 'Trader #9012 (minh_quant***)',
    location: 'Đà Nẵng',
    details: 'Gia hạn Gói VIP Quantum 1 Tháng',
    network: 'BEP20',
    timeAgo: '7 phút trước',
  },
  {
    id: '6',
    type: 'TRADE_WIN',
    user: 'Trader #6120 (trung_btc***)',
    location: 'Cần Thơ',
    details: 'Chốt lãi EURUSD London Killzone Breakout',
    profit: '+$340.00 USDT',
    pips: '+45.0 Pips',
    timeAgo: '9 phút trước',
  },
];

export const VipSocialProofTicker: React.FC = () => {
  const { isVip, setIsPaymentModalOpen } = useAuthAndPayment();
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % SAMPLE_EVENTS.length);
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  const currentEvent = SAMPLE_EVENTS[currentIndex];

  return (
    <div className="w-full bg-gradient-to-r from-[#0C1017] via-[#0E1520] to-[#0C1017] border border-[#00FF88]/20 rounded-xl p-2.5 sm:px-4 sm:py-2 text-xs font-mono shadow-[0_4px_16px_rgba(0,0,0,0.4)] flex flex-col sm:flex-row items-center justify-between gap-2.5 overflow-hidden backdrop-blur-md">
      {/* Left: Global Institutional Stats */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] text-[10px] font-bold tracking-wider uppercase shadow-[0_0_10px_rgba(0,255,136,0.2)]">
          <Flame className="w-3.5 h-3.5 fill-current animate-pulse text-[#00FF88]" />
          <span>LIVE VIP PROOF</span>
        </div>

        <div className="hidden md:flex items-center gap-2 text-[11px] text-white/70">
          <span className="text-white font-bold">88.6% Win Rate</span>
          <span className="text-white/20">•</span>
          <span className="text-[#00FF88] font-bold">1,420+ Lệnh Thắng Đã Kiểm Toán</span>
        </div>
      </div>

      {/* Center: Dynamic Animated Ticker Item */}
      <div className="flex-1 min-w-0 w-full sm:w-auto overflow-hidden">
        <div
          key={currentEvent.id}
          className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-300 truncate"
        >
          {currentEvent.type === 'TRADE_WIN' && (
            <span className="p-1 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          )}
          {currentEvent.type === 'VIP_UPGRADE' && (
            <span className="p-1 rounded bg-amber-400/10 text-amber-400 border border-amber-400/30 shrink-0">
              <Crown className="w-3.5 h-3.5" />
            </span>
          )}
          {currentEvent.type === 'PROP_PASS' && (
            <span className="p-1 rounded bg-cyan-400/10 text-cyan-400 border border-cyan-400/30 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          )}

          <div className="truncate text-[11px] sm:text-xs">
            <span className="text-white/50">{currentEvent.user} ({currentEvent.location}): </span>
            <span className="text-white font-semibold">{currentEvent.details}</span>
            {currentEvent.profit && (
              <span className="text-[#00FF88] font-black ml-1.5 drop-shadow-[0_0_6px_rgba(0,255,136,0.3)]">
                {currentEvent.profit} ({currentEvent.pips})
              </span>
            )}
            {currentEvent.network && (
              <span className="text-amber-400 font-bold ml-1.5">
                [{currentEvent.network}]
              </span>
            )}
          </div>

          <span className="text-[10px] text-white/40 shrink-0 hidden lg:inline">
            • {currentEvent.timeAgo}
          </span>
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
