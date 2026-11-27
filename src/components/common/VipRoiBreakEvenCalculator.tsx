import React, { useState } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  TrendingUp,
  DollarSign,
  Calculator,
  ShieldCheck,
  Zap,
  Crown,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  HelpCircle,
} from 'lucide-react';
import { soundEngine } from '../../utils/audioEngine';

interface VipRoiBreakEvenCalculatorProps {
  onActivateClick?: () => void;
  compact?: boolean;
}

export const VipRoiBreakEvenCalculator: React.FC<VipRoiBreakEvenCalculatorProps> = ({
  onActivateClick,
  compact = false,
}) => {
  const { setIsPaymentModalOpen, isVip } = useAuthAndPayment();
  const [accountCapital, setAccountCapital] = useState<number>(2000);
  const [riskTier, setRiskTier] = useState<'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE'>('MODERATE');

  // Hypothetical Quantitative Scenario Parameters (Illustrative Only)
  const monthlyReturnPercent =
    riskTier === 'CONSERVATIVE' ? 8.0 : riskTier === 'MODERATE' ? 14.0 : 22.0;
  const riskPercentPerTrade = riskTier === 'CONSERVATIVE' ? 0.5 : riskTier === 'MODERATE' ? 1.0 : 1.5;
  const scenarioAvgRR = 2.2;
  const vipCost = 100;

  const estimatedMonthlyGrossProfit = (accountCapital * monthlyReturnPercent) / 100;
  const netMonthlyProfit = Math.max(0, estimatedMonthlyGrossProfit - vipCost);
  const roiMultiplier = (estimatedMonthlyGrossProfit / vipCost).toFixed(1);

  const avgProfitPerWin = Math.max(10, accountCapital * (riskPercentPerTrade / 100) * scenarioAvgRR);
  const winsToBreakEven = Math.max(1, vipCost / avgProfitPerWin).toFixed(1);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAccountCapital(Number(e.target.value));
    soundEngine.playTick();
  };

  const handleActivate = () => {
    if (onActivateClick) {
      onActivateClick();
    } else {
      setIsPaymentModalOpen(true);
    }
  };

  return (
    <div
      id="vip-roi-calculator"
      className="bg-gradient-to-br from-[#0D1117] via-[#10141C] to-[#0A0D12] border border-[#00FF88]/30 rounded-2xl p-4 sm:p-5 text-white font-mono space-y-4 shadow-[0_8px_30px_rgba(0,0,0,0.6)] relative overflow-hidden"
    >
      {/* Background ambient light */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_12px_rgba(0,255,136,0.2)]">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs uppercase tracking-widest text-[#00FF88] font-bold">
                BẢNG TÍNH LỢI NHUẬN & ĐIỂM HÒA VỐN VIP
              </h3>
              <span className="text-[9px] bg-white/10 text-white/80 px-1.5 py-0.5 rounded font-bold">
                MÔ PHỎNG KỊCH BẢN
              </span>
            </div>
            <p className="text-xs text-white/60 font-sans mt-0.5">
              Ước tính toán học minh họa dựa trên kỷ luật Risk/Reward (kết quả thực tế phụ thuộc thị trường).
            </p>
          </div>
        </div>

        {/* Quick Capital Preset Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[500, 1000, 2000, 5000, 10000, 50000].map((preset) => (
            <button
              key={preset}
              onClick={() => {
                setAccountCapital(preset);
                soundEngine.playTick();
              }}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                accountCapital === preset
                  ? 'bg-[#00FF88] text-black shadow-[0_0_8px_rgba(0,255,136,0.3)]'
                  : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              ${preset >= 1000 ? `${preset / 1000}k` : preset}
            </button>
          ))}
        </div>
      </div>

      {/* Slider & Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#141822] p-3.5 rounded-xl border border-white/5">
        {/* Capital Slider */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-white/60 uppercase text-[10px] tracking-wider font-bold">
              Vốn Giao Dịch Của Bạn ($ USDT):
            </span>
            <span className="text-base font-black text-[#00FF88] drop-shadow-[0_0_6px_rgba(0,255,136,0.3)]">
              ${accountCapital.toLocaleString('en-US')}
            </span>
          </div>
          <input
            type="range"
            min="300"
            max="20000"
            step="100"
            value={accountCapital}
            onChange={handleSliderChange}
            className="w-full accent-[#00FF88] cursor-pointer bg-white/10 h-1.5 rounded-lg"
          />
          <div className="flex justify-between text-[9px] text-white/40">
            <span>$300 (Tối thiểu)</span>
            <span>$5,000 (Trung bình)</span>
            <span>$20,000+ (Chuyên nghiệp)</span>
          </div>
        </div>

        {/* Risk Profile Selection */}
        <div className="space-y-2">
          <span className="text-white/60 uppercase text-[10px] tracking-wider font-bold block">
            Khẩu Vị Rủi Ro / Phong Cách Giao Dịch:
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'CONSERVATIVE', label: 'Bảo Thủ (0.5%)', est: '+8.0%' },
              { id: 'MODERATE', label: 'Chuẩn (1.0%)', est: '+14.0%' },
              { id: 'AGGRESSIVE', label: 'Nâng Cao (1.5%)', est: '+22.0%' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setRiskTier(t.id as any);
                  soundEngine.playTick();
                }}
                className={`py-1.5 px-2 rounded-lg text-center transition-all ${
                  riskTier === t.id
                    ? 'bg-[#00FF88]/20 border border-[#00FF88] text-[#00FF88]'
                    : 'bg-white/5 border border-transparent text-white/50 hover:text-white'
                }`}
              >
                <div className="text-[10px] font-bold">{t.label}</div>
                <div className="text-[9px] opacity-70 font-semibold">{t.est}/tháng</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main ROI Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* Metric 1: Estimated Profit */}
        <div className="bg-[#141822] p-3 rounded-xl border border-white/5">
          <span className="text-[9px] uppercase tracking-wider text-white/50 block font-bold">
            Lợi Nhuận Dự Kiến / Tháng
          </span>
          <span className="text-lg sm:text-xl font-black text-[#00FF88] block mt-1">
            +${estimatedMonthlyGrossProfit.toFixed(0)} <span className="text-[10px] text-white/50">USDT</span>
          </span>
          <span className="text-[9px] text-[#00FF88]/80 block mt-0.5">
            Tăng trưởng ~{monthlyReturnPercent}% / tháng
          </span>
        </div>

        {/* Metric 2: Net Profit After VIP Fee */}
        <div className="bg-[#141822] p-3 rounded-xl border border-[#00FF88]/30 relative overflow-hidden">
          <span className="text-[9px] uppercase tracking-wider text-[#00FF88] block font-bold">
            LỢI NHUẬN RÒNG (ĐÃ TRỪ $100 VIP)
          </span>
          <span className="text-lg sm:text-xl font-black text-white block mt-1">
            +${netMonthlyProfit.toFixed(0)} <span className="text-[10px] text-[#00FF88]">USDT</span>
          </span>
          <span className="text-[9px] text-white/60 block mt-0.5">
            Gấp <strong className="text-[#00FF88]">{roiMultiplier}x</strong> chi phí đầu tư
          </span>
        </div>

        {/* Metric 3: Break-Even Speed */}
        <div className="bg-[#141822] p-3 rounded-xl border border-white/5">
          <span className="text-[9px] uppercase tracking-wider text-white/50 block font-bold">
            Tốc Độ Hòa Vốn VIP
          </span>
          <span className="text-lg sm:text-xl font-black text-amber-400 block mt-1">
            {winsToBreakEven} Lệnh Thắng
          </span>
          <span className="text-[9px] text-white/50 block mt-0.5 font-sans">
            Ước tính ở mức {riskPercentPerTrade}% rủi ro/lệnh
          </span>
        </div>

        {/* Metric 4: Risk / Reward Assurance */}
        <div className="bg-[#141822] p-3 rounded-xl border border-white/5">
          <span className="text-[9px] uppercase tracking-wider text-white/50 block font-bold">
            Kịch Bản R:R Chuẩn
          </span>
          <span className="text-lg sm:text-xl font-black text-cyan-400 block mt-1">
            1:{scenarioAvgRR} <span className="text-[10px] text-white/50">| Auto BE</span>
          </span>
          <span className="text-[9px] text-cyan-400/80 block mt-0.5">
            Risk Guardian bảo vệ Drawdown
          </span>
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2 text-xs text-white/70 font-sans">
          <CheckCircle2 className="w-4 h-4 text-[#00FF88] shrink-0" />
          <span>
            Thanh toán tự động qua <strong>TRC20, BEP20, ERC20</strong> • Kích hoạt ngay trong 30 giây.
          </span>
        </div>

        {!isVip && (
          <button
            onClick={handleActivate}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 hover:from-[#00FF88]/90 hover:to-cyan-400/90 text-black font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(0,255,136,0.35)] active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          >
            <Crown className="w-4 h-4 fill-current" />
            <span>KÍCH HOẠT GÓI VIP 1 THÁNG ($100 USDT)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
