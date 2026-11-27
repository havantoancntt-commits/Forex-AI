import React from 'react';
import { useAuthAndPayment, PlanKey } from '../../context/AuthAndPaymentContext';
import {
  X,
  Check,
  Crown,
  Zap,
  ShieldCheck,
  TrendingUp,
  Cpu,
  Server,
  Lock,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface InstitutionalPlanComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstitutionalPlanComparisonModal: React.FC<InstitutionalPlanComparisonModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { setIsPaymentModalOpen, isVip, user } = useAuthAndPayment();

  if (!isOpen) return null;

  const handleSelectPlan = (plan: PlanKey) => {
    onClose();
    setIsPaymentModalOpen(true);
  };

  const COMPARISON_ROWS = [
    {
      category: 'Tài Sản & Thị Trường',
      feature: 'Số lượng Cặp Tiền Tệ & Kim Loại Quý',
      free: '3 Cặp Tiền Cơ Bản',
      vipMonthly: 'Toàn Bộ 28 Cặp + Vàng XAUUSD',
      vipAnnual: 'Toàn Bộ 28 Cặp + XAUUSD + BTC/ETH',
      vipLifetime: 'Toàn Bộ FX, Vàng, Dầu & Crypto Full Access',
      highlight: true,
    },
    {
      category: 'Độ Trễ & Khớp Lệnh',
      feature: 'Luồng Dữ Liệu & Khớp Lệnh ECN',
      free: 'Dữ liệu trễ chuẩn',
      vipMonthly: 'Real-Time Streaming Feed',
      vipAnnual: 'Priority SSE Stream & Multi-Agent',
      vipLifetime: 'Direct Institutional Bridge Access',
      highlight: true,
    },
    {
      category: 'Thuật Toán AI Confluence',
      feature: 'Đồng Pha Đa Khung Thời Gian (M1-D1)',
      free: 'Chỉ khung M15 đơn lẻ',
      vipMonthly: 'M1 - D1 Multi-Timeframe Confluence Engine',
      vipAnnual: 'M1 - D1 Confluence + Order Book DOM',
      vipLifetime: 'Full Quant Neural Engine + Custom Weights',
      highlight: false,
    },
    {
      category: 'Sổ Lệnh Level 2',
      feature: 'ECN Depth of Market (DOM) & Dòng Tiền Lớn',
      free: 'Không hỗ trợ',
      vipMonthly: 'Level 2 DOM Radar & SMC Liquidity Sweep',
      vipAnnual: 'Level 2 DOM + Footprint Delta Cluster',
      vipLifetime: 'Institutional Liquidity Hunter + Dark Pools',
      highlight: true,
    },
    {
      category: 'Quản Trị Rủi Ro & Quỹ',
      feature: 'FTMO / Prop Firm Risk Guardian Rule-Engine',
      free: 'Cài đặt SL/TP cơ bản',
      vipMonthly: 'Bảo vệ tài khoản quỹ FTMO Max DD 4%',
      vipAnnual: 'Tự động khóa lệnh khi đạt Daily Target Quỹ',
      vipLifetime: 'Custom Prop Firm Pass Guarantee & Coach 1-1',
      highlight: false,
    },
    {
      category: 'Cố Vấn & Hỗ Trợ',
      feature: 'Kênh Hỗ Trợ & Cố Vấn Định Lượng',
      free: 'Cộng đồng chung',
      vipMonthly: 'Kênh Telegram VIP Tức Thì 24/7',
      vipAnnual: 'Cố vấn 1-1 cùng GS. Prof.TOAN',
      vipLifetime: 'Hội đồng Cố vấn Định lượng Cấp cao',
      highlight: false,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto font-mono text-white">
      <div className="relative w-full max-w-5xl bg-[#0D1017] border border-[#00FF88]/40 rounded-2xl p-4 sm:p-6 shadow-[0_0_60px_rgba(0,255,136,0.2)] my-auto max-h-[94vh] overflow-y-auto">
        {/* Glow ambient */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 shadow-[0_0_15px_rgba(0,255,136,0.3)]">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-wide text-white">
                BẢNG SO SÁNH QUYỀN LỢI THÀNH VIÊN THỂ CHẾ
              </h2>
              <p className="text-xs text-white/60 font-sans mt-0.5">
                Minh bạch 100% tính năng giữa bản Tiêu Chuẩn và các gói VIP chuyên nghiệp
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Table Comparison Grid */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10">
                <th className="py-3 px-3 text-white/40 font-bold uppercase text-[10px] w-1/4">
                  Tính Năng / Đặc Quyền
                </th>
                <th className="py-3 px-3 text-white/60 font-bold uppercase text-[10px] text-center w-1/6 bg-white/[0.02]">
                  MIỄN PHÍ
                </th>
                <th className="py-3 px-3 text-[#00FF88] font-bold uppercase text-[10px] text-center w-1/4 bg-[#00FF88]/10 border-x border-[#00FF88]/20 relative">
                  <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-[#00FF88] text-black text-[8px] font-black px-2 py-0.2 rounded-full uppercase">
                    PHỔ BIẾN NHẤT
                  </div>
                  VIP QUANTUM (1 THÁNG)
                  <div className="text-base font-black text-white mt-0.5">$100 <span className="text-[10px] font-normal text-white/50">USDT</span></div>
                </th>
                <th className="py-3 px-3 text-amber-400 font-bold uppercase text-[10px] text-center w-1/6 bg-amber-400/5">
                  VIP 1 NĂM
                  <div className="text-base font-black text-white mt-0.5">$500 <span className="text-[10px] font-normal text-amber-400">(-60%)</span></div>
                </th>
                <th className="py-3 px-3 text-cyan-400 font-bold uppercase text-[10px] text-center w-1/6 bg-cyan-400/5">
                  VIP LIFETIME
                  <div className="text-base font-black text-white mt-0.5">$1,500 <span className="text-[10px] font-normal text-white/50">TRỌN ĐỜI</span></div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {COMPARISON_ROWS.map((row, idx) => (
                <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-3">
                    <div className="font-bold text-white text-xs">{row.feature}</div>
                    <div className="text-[10px] text-white/40 font-sans mt-0.5">{row.category}</div>
                  </td>
                  <td className="py-3 px-3 text-center text-white/50 bg-white/[0.02]">
                    {row.free}
                  </td>
                  <td className="py-3 px-3 text-center font-bold text-[#00FF88] bg-[#00FF88]/5 border-x border-[#00FF88]/20">
                    {row.vipMonthly}
                  </td>
                  <td className="py-3 px-3 text-center font-semibold text-amber-300 bg-amber-400/[0.02]">
                    {row.vipAnnual}
                  </td>
                  <td className="py-3 px-3 text-center font-semibold text-cyan-300 bg-cyan-400/[0.02]">
                    {row.vipLifetime}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Action Footer Callouts */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-white/70 font-sans">
            Mọi thanh toán đều được thực thi trực tiếp trên Blockchain qua hợp đồng chính thức <strong>USDT TRC20 / BEP20 / ERC20</strong>.
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={() => handleSelectPlan('VIP_1_MONTH')}
              className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-black font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(0,255,136,0.35)] active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>NÂNG CẤP VIP 1 THÁNG ($100 USDT)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
