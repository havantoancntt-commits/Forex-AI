import React from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  X,
  GraduationCap,
  Award,
  Cpu,
  ShieldCheck,
  Binary,
  Globe,
  Layers,
  Sparkles,
  Zap,
  Activity,
  CheckCircle2,
  Lock,
  LineChart,
  Terminal,
  BookOpen,
  Mail,
  Copy,
  Check,
} from 'lucide-react';

interface ProfToanArchitectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfToanArchitectModal: React.FC<ProfToanArchitectModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language } = useTrading();
  const [copied, setCopied] = React.useState(false);
  const contactEmail = 'havantoancntt@gmail.com';

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(contactEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-fadeIn select-none">
      <div className="bg-[#0B0D11] border border-[#00FF88]/30 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-[0_0_60px_rgba(0,0,0,0.9)] flex flex-col text-[#E4E3E0] font-sans">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-white/10 sticky top-0 bg-[#0B0D11]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-[#00D4FF]/20 border border-[#00FF88]/40 text-[#00FF88]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-xl font-bold font-mono text-white tracking-tight">
                  {language === 'vi'
                    ? 'KIẾN TRÚC SƯ TRƯỞNG: GIÁO SƯ PROF.TOAN'
                    : 'CHIEF ARCHITECT: PROFESSOR PROF.TOAN'}
                </h2>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30 hidden sm:inline">
                  QUANT RESEARCH LAB
                </span>
              </div>
              <p className="text-xs font-mono text-white/50">
                {language === 'vi'
                  ? 'Bản thiết kế hệ thống giao dịch tự động & Trí tuệ Nhân tạo Định chế'
                  : 'Institutional Algorithmic AI Architecture Blueprint & Mathematical Rigor'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-6 space-y-6">
          {/* Hero Profile Card */}
          <div className="bg-gradient-to-r from-[#11141A] via-[#141822] to-[#0E1015] border border-[#00FF88]/20 rounded-xl p-5 space-y-3 relative overflow-hidden">
            <div className="absolute right-0 top-0 w-64 h-64 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center gap-2 text-xs font-mono text-[#00FF88] font-bold uppercase tracking-widest">
              <Award className="w-4 h-4" />
              <span>
                {language === 'vi' ? 'Tiểu sử & Triết lý Phát triển' : 'Architect Profile & Philosophy'}
              </span>
            </div>

            <h3 className="text-lg sm:text-xl font-black font-mono text-white">
              {language === 'vi'
                ? 'Kỷ nguyên Giao dịch Định Lượng Chuẩn Xác — Không Cảm Xúc, Tuyệt Đối Kỷ Luật'
                : 'The Era of Precision Quantitative Trading — Zero Emotion, Absolute Discipline'}
            </h3>

            <p className="text-xs sm:text-sm text-white/80 leading-relaxed font-sans">
              {language === 'vi'
                ? 'Được sáng lập và xây dựng bởi Giáo sư Prof.TOAN, ForexAI Terminal được thiết kế dựa trên các công trình nghiên cứu sâu rộng về Trí Tuệ Nhân Tạo Tài Chính (Financial AI), lý thuyết Cấu Trúc Thị Trường Liên Ngân Hàng (Interbank Market Structure - SMC/ICT) và Mô Hình Toán Học Xác Suất Bayesian. Ứng dụng loại bỏ 100% tâm lý giao dịch FOMO/sợ hãi của con người, thay thế bằng các thuật toán kiểm chứng đa lớp với tốc độ thực thi siêu vi micro-second.'
                : 'Formulated and engineered by Professor Prof.TOAN, ForexAI Terminal is anchored on extensive academic and empirical research in Financial Artificial Intelligence, Interbank Market Structure (SMC/ICT), and Bayesian Probability Confluence models. The system eliminates 100% of human cognitive biases and FOMO, replacing them with institutional-grade multi-layer verification.'}
            </p>
          </div>

          {/* Key Mathematical & Algorithmic Modules Engineered by Prof.TOAN */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs uppercase font-mono font-bold tracking-wider text-white/60 flex items-center gap-2">
                <Binary className="w-4 h-4 text-[#00FF88]" />
                {language === 'vi'
                  ? 'Các Trụ Cột Công Nghệ Độc Quyền Do Prof.TOAN Kiến Tạo'
                  : 'Core Proprietary Technologies Formulated by Prof.TOAN'}
              </h4>
              <span className="text-[10px] font-mono text-[#00FF88]">Verified Algorithms</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 font-mono">
              {/* Module 1 */}
              <div className="bg-[#12151B] border border-white/5 p-4 rounded-xl space-y-2 hover:border-[#00FF88]/30 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <Layers className="w-4 h-4 text-[#00FF88]" />
                    <span>01. Multi-Timeframe Confluence (0-100 pts)</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88]">
                    Score Engine
                  </span>
                </div>
                <p className="text-xs text-white/60 font-sans leading-relaxed">
                  {language === 'vi'
                    ? 'Thuật toán chấm điểm khách quan từ M1, M5, M15 đến H1, H4, D1. Chỉ kích hoạt lệnh khi tổng điểm đồng thuận vượt ngưỡng an toàn (≥75 điểm), phân bổ tỷ trọng minh bạch từng yếu tố (BOS, CHoCH, Order Block, Liquidity Pool, RSI, MACD, Vĩ mô).'
                    : 'Objective multi-timeframe scoring matrix across M1 to D1. Trades are only validated when confluence reaches ≥75 points with full audit transparency.'}
                </p>
              </div>

              {/* Module 2 */}
              <div className="bg-[#12151B] border border-white/5 p-4 rounded-xl space-y-2 hover:border-[#00D4FF]/30 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 text-[#00D4FF]" />
                    <span>02. Autonomous Risk Guardian Protocol</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400">
                    Risk Engine
                  </span>
                </div>
                <p className="text-xs text-white/60 font-sans leading-relaxed">
                  {language === 'vi'
                    ? 'Bộ giám sát rủi ro độc lập với quyền phủ quyết tuyệt đối (AI không thể vượt quyền). Tự động tính kích thước Lot theo % vốn (0.25%, 0.5%, 1.0%), khóa lệnh khi chạm ngưỡng Drawdown tối đa và kích hoạt cơ chế Emergency Halt khi phát hiện dị thường thị trường.'
                    : 'Independent risk monitoring with veto authority over execution signals. Auto-calculates position size by risk percentage and locks accounts upon hitting drawdown limits.'}
                </p>
              </div>

              {/* Module 3 */}
              <div className="bg-[#12151B] border border-white/5 p-4 rounded-xl space-y-2 hover:border-amber-400/30 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <Globe className="w-4 h-4 text-amber-400" />
                    <span>03. Global 24/5 Interbank Session Radar</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400">
                    Session Clock
                  </span>
                </div>
                <p className="text-xs text-white/60 font-sans leading-relaxed">
                  {language === 'vi'
                    ? 'Đồng hồ đếm ngược thông minh từng giây cho 4 phiên lớn (Sydney, Tokyo, London, New York). Tự động phát hiện vùng trùng phiên hoàng kim (London - New York Overlap) để tăng cường khớp lệnh và cảnh báo giãn Spread khi chuyển phiên Rollover (21:00 - 22:00 UTC).'
                    : 'Second-by-second countdown for all major global sessions with automated liquidity overlap detection and rollover spread expansion shielding.'}
                </p>
              </div>

              {/* Module 4 */}
              <div className="bg-[#12151B] border border-white/5 p-4 rounded-xl space-y-2 hover:border-purple-400/30 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <LineChart className="w-4 h-4 text-purple-400" />
                    <span>04. Quantitative Backtest & Monte Carlo</span>
                  </div>
                  <span className="text-[9px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-400">
                    Strategy Lab
                  </span>
                </div>
                <p className="text-xs text-white/60 font-sans leading-relaxed">
                  {language === 'vi'
                    ? 'Môi trường kiểm thử 100 kịch bản ngẫu nhiên Monte Carlo, đánh giá tỷ lệ Sharpe, Sortino, Profit Factor và tỷ lệ sụt giảm tối đa (Max Drawdown) trước khi đưa bất kỳ chiến lược nào vào vận hành tiền thật.'
                    : '100-iteration Monte Carlo robustness simulation, calculating Sharpe, Sortino, and Walk-Forward efficiency metrics before capital deployment.'}
                </p>
              </div>
            </div>
          </div>

          {/* Academic Statement & Quality Guarantee */}
          <div className="bg-[#14171E] border border-white/10 rounded-xl p-4 sm:p-5 flex items-start gap-3.5">
            <BookOpen className="w-5 h-5 text-[#00FF88] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-bold text-white font-mono uppercase tracking-wider">
                {language === 'vi'
                  ? 'Cam Kết Chuẩn Mực Định Chế Của Giáo Sư Prof.TOAN'
                  : 'Institutional Quality Commitment by Professor Prof.TOAN'}
              </div>
              <p className="text-white/70 font-sans leading-relaxed">
                {language === 'vi'
                  ? 'Mọi dòng lệnh, thuật toán và mô hình dự báo đều tuân thủ các tiêu chuẩn nghiêm ngặt nhất của hệ thống giao dịch tài chính liên ngân hàng. Không sử dụng dữ liệu ảo, luôn bảo vệ vốn và đề cao tính minh bạch tuyệt đối trong từng quyết định đầu tư.'
                  : 'Every algorithm and signal adheres to the highest interbank trading standards. Zero hallucinated data, uncompromising capital protection, and transparent mathematical rigor across all market conditions.'}
              </p>
            </div>
          </div>

          {/* Direct Technical Advisory & Engineering Contact */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-[#0F131A] via-[#131722] to-[#0E1117] border border-[#00FF88]/30 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-mono font-bold text-white">
                  {language === 'vi' ? 'HỢP TÁC KỸ THUẬT & TƯ VẤN ĐỊNH CHẾ' : 'GLOBAL INSTITUTIONAL & TECHNICAL ADVISORY'}
                </div>
                <div className="text-[11px] text-white/60 font-sans">
                  {language === 'vi' ? 'Liên hệ trực tiếp với Giáo sư Prof.TOAN:' : 'Direct advisory with Professor Prof.TOAN:'}{' '}
                  <a href={`mailto:${contactEmail}`} className="text-cyan-400 font-mono font-bold hover:underline">
                    {contactEmail}
                  </a>
                </div>
              </div>
            </div>

            <button
              onClick={handleCopyEmail}
              className="w-full sm:w-auto px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#00FF88]" />
                  <span className="text-[#00FF88]">{language === 'vi' ? 'Đã sao chép' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-white/70" />
                  <span>{language === 'vi' ? 'Sao Chép Email' : 'Copy Email'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#0B0D11]">
          <div className="text-xs font-mono text-white/40 text-center sm:text-left">
            © 2026 ForexAI Quantum Terminal • Developed & Maintained by <strong className="text-[#00FF88]">Prof.TOAN</strong>
          </div>
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#00FF88] text-[#090B0E] font-mono font-black text-xs hover:bg-[#00FF88]/90 transition-all cursor-pointer shadow-[0_0_15px_rgba(0,255,136,0.3)]"
          >
            {language === 'vi' ? 'Đóng Bản Thiết Kế' : 'Close Blueprint'}
          </button>
        </div>
      </div>
    </div>
  );
};
