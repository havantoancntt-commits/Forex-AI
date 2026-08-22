import React, { useState, useEffect } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { Clock, Crown, Sparkles, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

interface VipCountdownCardProps {
  compact?: boolean;
  onRenewClick?: () => void;
}

export const VipCountdownCard: React.FC<VipCountdownCardProps> = ({ compact = false, onRenewClick }) => {
  const { user, isVip, setIsPaymentModalOpen } = useAuthAndPayment();
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    isExpired: boolean;
    percentRemaining: number;
    formattedExpiry: string;
  }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isExpired: false,
    percentRemaining: 100,
    formattedExpiry: '',
  });

  useEffect(() => {
    const calculateTime = () => {
      if (!user?.vipExpiresAt) {
        setTimeLeft({
          days: 0,
          hours: 0,
          minutes: 0,
          seconds: 0,
          isExpired: true,
          percentRemaining: 0,
          formattedExpiry: 'Chưa kích hoạt',
        });
        return;
      }

      const expiryTime = new Date(user.vipExpiresAt).getTime();
      const startTime = user.vipStartDate
        ? new Date(user.vipStartDate).getTime()
        : expiryTime - 30 * 24 * 60 * 60 * 1000;
      const now = Date.now();
      const diff = expiryTime - now;

      const totalDuration = Math.max(expiryTime - startTime, 1);
      const elapsed = Math.max(now - startTime, 0);
      const percent = Math.max(0, Math.min(100, 100 - (elapsed / totalDuration) * 100));

      const expiryDateObj = new Date(expiryTime);
      const formattedExpiry = expiryDateObj.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (diff <= 0) {
        setTimeLeft({
          days: 0,
          hours: 0,
          minutes: 0,
          seconds: 0,
          isExpired: true,
          percentRemaining: 0,
          formattedExpiry,
        });
      } else {
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        setTimeLeft({
          days,
          hours,
          minutes,
          seconds,
          isExpired: false,
          percentRemaining: percent,
          formattedExpiry,
        });
      }
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [user?.vipExpiresAt, user?.vipStartDate]);

  const handleRenew = () => {
    if (onRenewClick) {
      onRenewClick();
    } else {
      setIsPaymentModalOpen(true);
    }
  };

  if (!isVip && timeLeft.isExpired) {
    return (
      <div className="bg-[#12151B] border border-amber-400/30 rounded-xl p-3 text-center space-y-2 font-mono">
        <div className="flex items-center justify-center gap-1.5 text-amber-400 text-xs font-bold">
          <AlertTriangle className="w-4 h-4" />
          <span>GÓI VIP CHƯA KÍCH HOẠT / ĐÃ HẾT HẠN</span>
        </div>
        <p className="text-[11px] text-white/50 font-sans">
          Kích hoạt gói VIP 1 tháng để mở khóa toàn bộ tín hiệu AI và thuật toán khớp lệnh tự động.
        </p>
        <button
          onClick={handleRenew}
          className="w-full py-2 rounded-lg bg-gradient-to-r from-[#00FF88] to-cyan-400 text-black font-bold text-xs uppercase tracking-wider hover:opacity-95 transition-all shadow-[0_0_12px_rgba(0,255,136,0.25)] cursor-pointer flex items-center justify-center gap-1.5"
        >
          <Crown className="w-3.5 h-3.5" />
          <span>Kích Hoạt Gói VIP 1 Tháng ($100 USDT)</span>
        </button>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 bg-[#12151D] border border-[#00FF88]/30 px-2.5 py-1 rounded-lg font-mono text-[11px]">
        <Crown className="w-3.5 h-3.5 text-[#00FF88]" />
        <span className="text-white/60">VIP còn:</span>
        <span className="text-[#00FF88] font-bold">
          {timeLeft.days}d {String(timeLeft.hours).padStart(2, '0')}h {String(timeLeft.minutes).padStart(2, '0')}m
        </span>
      </div>
    );
  }

  return (
    <div
      id="vip-countdown-card"
      className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#121620] via-[#10141C] to-[#0A0D12] border border-[#00FF88]/30 p-3.5 space-y-3 font-mono shadow-[0_4px_20px_rgba(0,0,0,0.5)]"
    >
      {/* Background glow */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-[#00FF88]/10 rounded-full blur-2xl pointer-events-none" />

      {/* Top Title & Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
          <Crown className="w-4 h-4 text-[#00FF88]" />
          <span>THỜI HẠN GÓI VIP 1 THÁNG (QUANTUM PRO)</span>
        </div>

        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88] text-[10px] font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-pulse" />
          <span>{timeLeft.isExpired ? 'HẾT HẠN' : 'HOẠT ĐỘNG'}</span>
        </div>
      </div>

      {/* Futuristic Real-Time Countdown Segment Display */}
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {/* Days */}
        <div className="bg-black/50 border border-white/10 rounded-lg p-2 flex flex-col justify-center">
          <span className="text-lg sm:text-xl font-black text-[#00FF88] leading-none">
            {String(timeLeft.days).padStart(2, '0')}
          </span>
          <span className="text-[9px] text-white/40 uppercase mt-1 font-sans">NGÀY</span>
        </div>

        {/* Hours */}
        <div className="bg-black/50 border border-white/10 rounded-lg p-2 flex flex-col justify-center">
          <span className="text-lg sm:text-xl font-black text-cyan-300 leading-none">
            {String(timeLeft.hours).padStart(2, '0')}
          </span>
          <span className="text-[9px] text-white/40 uppercase mt-1 font-sans">GIỜ</span>
        </div>

        {/* Minutes */}
        <div className="bg-black/50 border border-white/10 rounded-lg p-2 flex flex-col justify-center">
          <span className="text-lg sm:text-xl font-black text-amber-300 leading-none">
            {String(timeLeft.minutes).padStart(2, '0')}
          </span>
          <span className="text-[9px] text-white/40 uppercase mt-1 font-sans">PHÚT</span>
        </div>

        {/* Seconds */}
        <div className="bg-black/50 border border-white/10 rounded-lg p-2 flex flex-col justify-center">
          <span className="text-lg sm:text-xl font-black text-emerald-400 leading-none">
            {String(timeLeft.seconds).padStart(2, '0')}
          </span>
          <span className="text-[9px] text-white/40 uppercase mt-1 font-sans">GIÂY</span>
        </div>
      </div>

      {/* Progress Bar & Expiry Details */}
      <div className="space-y-1.5 pt-0.5">
        <div className="flex justify-between text-[10px] text-white/50">
          <span>Chu kỳ còn lại: {Math.round(timeLeft.percentRemaining)}%</span>
          <span className="text-white/70">Hết hạn: {timeLeft.formattedExpiry}</span>
        </div>

        <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-[#00FF88] to-cyan-400 transition-all duration-1000"
            style={{ width: `${timeLeft.percentRemaining}%` }}
          />
        </div>
      </div>

      {/* Action: Renew Button */}
      <button
        onClick={handleRenew}
        className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#00FF88] via-emerald-400 to-[#00D4FF] text-black font-bold text-xs uppercase tracking-wider hover:opacity-95 transition-all shadow-[0_0_15px_rgba(0,255,136,0.25)] flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Gia Hạn Thêm 1 Tháng VIP ($100 USDT)</span>
      </button>
    </div>
  );
};
