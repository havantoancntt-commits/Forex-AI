import React, { useState, Suspense, lazy } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  GraduationCap,
  Mail,
  ShieldCheck,
  Cpu,
  Globe2,
  Layers,
  Award,
  Terminal,
  ChevronRight,
  Copy,
  Check,
  Lock,
} from 'lucide-react';

const ProfToanArchitectModal = lazy(() =>
  import('./ProfToanArchitectModal').then(m => ({ default: m.ProfToanArchitectModal }))
);

export const InstitutionalFooter: React.FC = () => {
  const { language } = useTrading();
  const [copied, setCopied] = useState(false);
  const [isArchitectModalOpen, setIsArchitectModalOpen] = useState(false);

  const contactEmail = 'havantoancntt@gmail.com';

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(contactEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const isVi = language === 'vi';

  return (
    <>
      <footer
        id="institutional-footer"
        className="w-full bg-gradient-to-b from-[#090B0E] via-[#0B0D12] to-[#060709] border-t border-white/10 text-white font-sans relative overflow-hidden"
      >
        {/* Subtle Ambient Top Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 max-w-4xl h-px bg-gradient-to-r from-transparent via-[#00FF88]/50 to-transparent pointer-events-none" />
        <div className="absolute top-0 right-10 w-96 h-96 bg-[#00FF88]/[0.03] rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-[#00D4FF]/[0.02] rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 relative z-10 space-y-10">
          
          {/* Top Banner: Architect Master Profile & Direct Global Contact */}
          <div className="p-5 sm:p-7 rounded-2xl bg-gradient-to-r from-[#0F131A] via-[#121722] to-[#0D1016] border border-[#00FF88]/25 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-[#00FF88]/10 via-transparent to-transparent pointer-events-none" />

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
              {/* Left Info: Prof.TOAN Identity */}
              <div className="space-y-3 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#00FF88]/15 border border-[#00FF88]/40 shadow-[0_0_15px_rgba(0,255,136,0.15)]">
                    <GraduationCap className="w-4 h-4 text-[#00FF88]" />
                    <span className="text-xs font-mono font-black text-[#00FF88] uppercase tracking-wider">
                      DEVELOPED BY PROF.TOAN
                    </span>
                    <span className="w-2 h-2 rounded-full bg-[#00FF88] animate-pulse" />
                  </div>

                  <span className="text-[11px] font-mono font-bold text-white/60 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                    CHIEF QUANTITATIVE ARCHITECT
                  </span>

                  <span className="text-[11px] font-mono text-[#00D4FF] bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/20 font-bold inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" /> INSTITUTIONAL GRADE v4.2
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-2xl font-black font-mono tracking-tight text-white flex items-center gap-2.5">
                    <span>ForexAI Quantum Terminal™</span>
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-white/10 text-cyan-300 border border-cyan-500/30">
                      High-Precision FinTech
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-white/75 leading-relaxed font-sans">
                    {isVi
                      ? 'Nền tảng giao dịch định chế quốc tế được nghiên cứu, kiến trúc và phát triển liên tục bởi Giáo sư Prof.TOAN. Tích hợp ma trận hợp lưu Bayesian đa khung thời gian, cấu trúc dòng tiền liên ngân hàng (SMC/ICT), và bộ bảo vệ vốn tự động tiêu chuẩn quỹ đầu cơ Wall Street.'
                      : 'World-class institutional trading infrastructure engineered and continuously maintained by Professor Prof.TOAN. Powered by multi-timeframe Bayesian neural confluence, interbank Smart Money Concepts (SMC/ICT), and proprietary Autonomous Risk Guardian protocol.'}
                  </p>
                </div>
              </div>

              {/* Right Action: Direct Email Contact & Profile Trigger */}
              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
                {/* Email Action Box */}
                <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-3 shadow-inner">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/20 shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-white/40 tracking-wider font-semibold">
                        {isVi ? 'Liên Hệ & Hợp Tác Kỹ Thuật' : 'Direct Engineering Contact'}
                      </div>
                      <a
                        href={`mailto:${contactEmail}`}
                        className="text-xs font-mono font-bold text-white hover:text-[#00FF88] transition-colors truncate block"
                      >
                        {contactEmail}
                      </a>
                    </div>
                  </div>

                  <button
                    onClick={handleCopyEmail}
                    title={isVi ? 'Sao chép Email' : 'Copy Email'}
                    className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/70 hover:text-white transition-all cursor-pointer shrink-0"
                  >
                    {copied ? (
                      <span className="flex items-center gap-1 text-[10px] font-mono text-[#00FF88]">
                        <Check className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Copied</span>
                      </span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Blueprint Modal Button */}
                <button
                  onClick={() => setIsArchitectModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-[#00D4FF] hover:brightness-110 text-[#07090C] font-mono font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(0,255,136,0.3)] transition-all cursor-pointer"
                >
                  <Terminal className="w-4 h-4" />
                  <span>{isVi ? 'Hồ Sơ Kiến Trúc Sư Prof.TOAN' : 'Prof.TOAN Architect Blueprint'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 4 Pillars of Institutional Technology */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 font-mono text-xs">
            {/* Pillar 1 */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 hover:border-[#00FF88]/30 transition-all space-y-2.5">
              <div className="flex items-center gap-2 text-[#00FF88] font-bold text-sm">
                <Cpu className="w-4 h-4" />
                <span>01. QUANTITATIVE AI LAB</span>
              </div>
              <p className="text-white/60 font-sans text-[11px] leading-relaxed">
                {isVi
                  ? 'Mô hình Bayesian Neural Confluence kết hợp phân tích sóng đa khung thời gian (M1 đến D1), tính toán xác suất định lượng với độ chính xác cao.'
                  : 'Deep Bayesian Confluence Network integrating multi-timeframe wave mechanics with mathematical probability rigor.'}
              </p>
            </div>

            {/* Pillar 2 */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 hover:border-[#00D4FF]/30 transition-all space-y-2.5">
              <div className="flex items-center gap-2 text-[#00D4FF] font-bold text-sm">
                <ShieldCheck className="w-4 h-4" />
                <span>02. RISK GUARDIAN</span>
              </div>
              <p className="text-white/60 font-sans text-[11px] leading-relaxed">
                {isVi
                  ? 'Cơ chế tự động kiểm soát Drawdown, giới hạn đòn bẩy, bảo vệ vốn FTMO và khóa khẩn cấp khi thị trường biến động cực đoan.'
                  : 'Autonomous Capital Shield with hard drawdown cut-offs, dynamic leverage throttling, and emergency circuit breakers.'}
              </p>
            </div>

            {/* Pillar 3 */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 hover:border-amber-400/30 transition-all space-y-2.5">
              <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                <Layers className="w-4 h-4" />
                <span>03. SMC & ECN LIQUIDITY</span>
              </div>
              <p className="text-white/60 font-sans text-[11px] leading-relaxed">
                {isVi
                  ? 'Nhận diện dòng tiền thông minh Smart Money (Order Block, FVG, Liquidity Sweeps) kết nối trực tiếp cổng ECN / Level 2 DOM.'
                  : 'Algorithmic Smart Money detection with Order Block/FVG sweeps routed directly into Level 2 ECN Market Depth.'}
              </p>
            </div>

            {/* Pillar 4 */}
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/10 hover:border-purple-400/30 transition-all space-y-2.5">
              <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
                <Globe2 className="w-4 h-4" />
                <span>04. GLOBAL CONTINUOUS R&D</span>
              </div>
              <p className="text-white/60 font-sans text-[11px] leading-relaxed">
                {isVi
                  ? 'Cập nhật và tối ưu liên tục 24/7 bởi Prof.TOAN cùng mạng lưới kết nối FIX Protocol, MT5 Bridge và cơ sở dữ liệu PostgreSQL RLS.'
                  : 'Continuous 24/7 R&D led by Prof.TOAN, reinforced with FIX Protocol, MT5 Gateway, and Fail-Closed PostgreSQL RLS.'}
              </p>
            </div>
          </div>

          {/* Institutional Compliance & Risk Disclosure Statement */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#090B0E] border border-white/5 space-y-2 text-[11px] text-white/50 leading-relaxed font-sans">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase font-bold text-white/60 tracking-wider">
              <Lock className="w-3.5 h-3.5 text-[#00FF88]" />
              <span>{isVi ? 'Tuyên Bố Miễn Trừ Trách Nhiệm & Chuẩn Mực Quản Trị Rủi Ro' : 'Institutional Compliance & Risk Governance'}</span>
            </div>
            <p>
              {isVi
                ? 'ForexAI Quantum Terminal™ là hệ thống hỗ trợ phân tích định lượng và thực thi giao dịch tự động cấp tổ chức. Giao dịch ngoại hối (Forex), Hợp đồng chênh lệch (CFDs) và Kim loại quý mang mức độ rủi ro vốn cao và có thể không phù hợp với mọi nhà đầu tư. Cơ chế Autonomous Risk Guardian được xây dựng nhằm giảm thiểu tối đa sai số tâm lý nhưng không cấu thành lời mời chào tài chính cam kết lợi nhuận cố định. Người dùng luôn cần kiểm soát rủi ro và tuân thủ kỷ luật quản lý vốn cá nhân.'
                : 'ForexAI Quantum Terminal™ is an institutional-grade quantitative intelligence and algorithmic execution platform. Trading Foreign Exchange (Forex), CFDs, and Precious Metals carries substantial risk and is not suitable for all investors. The Autonomous Risk Guardian is engineered to eliminate emotional cognitive biases; however, algorithmic systems do not guarantee fixed future yields. Strict risk management and personal discipline must remain paramount.'}
            </p>
          </div>

          {/* Bottom Copyright, Version, Server Status Bar */}
          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-white/50">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <span>© 2026 ForexAI Quantum Terminal™</span>
              <span className="hidden sm:inline">•</span>
              <span>
                Architected & Engineered by <strong className="text-[#00FF88] font-bold">Prof.TOAN</strong>
              </span>
              <span className="hidden sm:inline">•</span>
              <a
                href={`mailto:${contactEmail}`}
                className="text-cyan-400 hover:underline inline-flex items-center gap-1"
              >
                <Mail className="w-3 h-3" /> {contactEmail}
              </a>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                SYSTEM 100% OPERATIONAL
              </span>
              <span className="text-white/40">BUILD v4.2.0-PRO</span>
            </div>
          </div>

        </div>
      </footer>

      {/* Architect Modal (Loaded only when opened) */}
      <Suspense fallback={null}>
        {isArchitectModalOpen && (
          <ProfToanArchitectModal
            isOpen={isArchitectModalOpen}
            onClose={() => setIsArchitectModalOpen(false)}
          />
        )}
      </Suspense>
    </>
  );
};
