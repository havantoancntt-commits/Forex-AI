import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Shield,
  Zap,
  TrendingUp,
  Cpu,
  Layers,
  Server,
  Lock,
  X,
} from 'lucide-react';

export const OnboardingModal: React.FC = () => {
  const { isOnboardingOpen, setIsOnboardingOpen, language, t } = useTrading();
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOnboardingOpen) return null;

  const stepsEn = [
    {
      title: 'Welcome to ForexAI Terminal',
      icon: Cpu,
      subtitle: 'Architected & Engineered by Professor Prof.TOAN',
      content:
        'This institutional-grade terminal operates as an AI Trading Copilot + Autonomous Execution Engine with multi-timeframe Bayesian confluence (0-100 pts), independent Risk Guardian validation, and paper/live ECN trading capability, formulated by Professor Prof.TOAN.',
      badge: 'Step 1 of 8: Core Engine by Prof.TOAN',
    },
    {
      title: 'Real-Time Market Data Engine',
      icon: TrendingUp,
      subtitle: 'Ticks, Candles, Spreads & Liquidity',
      content:
        'Live Bid/Ask quotes with anomaly detection (spread spikes, low liquidity, extreme volatility, data gaps). If API connectivity drops, the system explicitly displays DATA CONNECTION ERROR instead of inventing fake quotes.',
      badge: 'Step 2 of 8: Data Layer',
    },
    {
      title: 'Multi-Timeframe Confluence (M1 to W1)',
      icon: Layers,
      subtitle: 'Trend Alignment & Market Structure',
      content:
        'Analyzes Break of Structure (BOS), Change of Character (CHoCH), Order Blocks, and Liquidity Pools across timeframes. If timeframes conflict heavily, the system enforces "NO TRADE IS A VALID DECISION".',
      badge: 'Step 3 of 8: AI Signal Engine',
    },
    {
      title: 'Why This Trade? Mathematical Scoring',
      icon: CheckCircle2,
      subtitle: '0 to 100 Objective Confluence Points',
      content:
        'Every signal delivers a transparent score breakdown: Trend Alignment (+19), Market Structure (+18), Momentum (+15), Liquidity (+13), Volatility (+8), Spread Quality (+9), News Risk buffer. No blind black-box predictions.',
      badge: 'Step 4 of 8: Transparent AI',
    },
    {
      title: 'Risk Guardian — The Highest Priority',
      icon: Shield,
      subtitle: 'Independent Risk Engine',
      content:
        'Calculates exact position sizing based on risk per trade (0.25%, 0.5%, 1.0%), daily loss caps, correlation exposure (e.g. USD Short clustering), and news buffers. The AI cannot bypass the Risk Engine.',
      badge: 'Step 5 of 8: Risk Guardian',
    },
    {
      title: 'Paper Trading & Simulation',
      icon: Zap,
      subtitle: 'Realistic Execution Environment',
      content:
        'Test automated strategies with simulated spreads, slippage, commissions, trailing stops, and break-even automation without risking real capital.',
      badge: 'Step 6 of 8: Paper Engine',
    },
    {
      title: 'Quantitative Backtesting & Monte Carlo',
      icon: Layers,
      subtitle: 'Robustness & Anti-Overfitting',
      content:
        'Run 100-iteration Monte Carlo simulations, Walk-Forward efficiency tests, and analyze Sharpe, Sortino, Profit Factor, and Drawdown curves before deploying any strategy.',
      badge: 'Step 7 of 8: Backtest Lab',
    },
    {
      title: 'Institutional Kill Switch & Broker Bridge',
      icon: Lock,
      subtitle: 'Safety Protocols & Masked Secrets',
      content:
        'A dedicated Emergency Stop button halts trading and closes all positions instantly. Broker API keys (MT5, cTrader, OANDA) are managed strictly server-side and never exposed to client-side bundles.',
      badge: 'Step 8 of 8: Safety & Deploy',
    },
  ];

  const stepsVi = [
    {
      title: 'Chào mừng đến ForexAI Terminal',
      icon: Cpu,
      subtitle: 'Phát triển bởi Giáo sư Prof.TOAN',
      content:
        'Hệ thống giao dịch thuật toán & AI định chế do Giáo sư Prof.TOAN trực tiếp nghiên cứu và phát triển. Vận hành như một AI Trading Copilot + Động cơ Tự động khớp lệnh với hội tụ toán học đa khung thời gian (0-100 điểm), bộ lọc Quản trị Rủi ro Độc lập và giao dịch Paper / Live ECN chuẩn xác.',
      badge: 'Bước 1/8: Động cơ cốt lõi do Prof.TOAN kiến tạo',
    },
    {
      title: 'Động cơ Dữ liệu Thị trường Real-Time',
      icon: TrendingUp,
      subtitle: 'Ticks, Nến, Spread & Thanh khoản',
      content:
        'Dữ liệu giá Bid/Ask trực tiếp kèm thuật toán phát hiện bất thường (giãn spread, thanh khoản mỏng, biến động cực đoan). Khi mất kết nối API, hệ thống cảnh báo rõ ràng thay vì giả lập giá sai lệch.',
      badge: 'Bước 2/8: Tầng dữ liệu',
    },
    {
      title: 'Hội tụ Đa Khung Thời Gian (M1 đến W1)',
      icon: Layers,
      subtitle: 'Đồng pha Xu hướng & Cấu trúc Thị trường',
      content:
        'Phân tích phá vỡ cấu trúc (BOS), đổi tính chất (CHoCH), Order Block và vùng thanh khoản trên nhiều khung. Nếu các khung xung đột mạnh, hệ thống thực thi nguyên tắc "KHÔNG VÀO LỆNH LÀ MỘT QUYẾT ĐỊNH ĐÚNG".',
      badge: 'Bước 3/8: Động cơ Tín hiệu AI',
    },
    {
      title: 'Điểm số Hội tụ Minh bạch (0-100)',
      icon: CheckCircle2,
      subtitle: 'Phân tích Rõ ràng Logic Điểm số',
      content:
        'Mỗi tín hiệu cung cấp bảng phân bổ điểm minh bạch: Đồng pha xu hướng (+19), Cấu trúc (+18), Động lượng (+15), Thanh khoản (+13), Biến động (+8), Chất lượng Spread (+9). Tuyệt đối không có "hộp đen" dự đoán mù quáng.',
      badge: 'Bước 4/8: AI Minh bạch',
    },
    {
      title: 'Risk Guardian — Ưu tiên Cao nhất',
      icon: Shield,
      subtitle: 'Bộ lọc Rủi ro Độc lập Tuyệt đối',
      content:
        'Tự động tính khối lượng lệnh (Lot Size) chuẩn xác dựa trên % rủi ro mỗi lệnh (0.25%, 0.5%, 1.0%), giới hạn lỗ ngày, tương quan tiền tệ (USD Short clustering) và bộ đệm tin tức. AI không thể vượt quyền Risk Engine.',
      badge: 'Bước 5/8: Vệ sĩ Rủi ro',
    },
    {
      title: 'Giao dịch Mô phỏng (Paper Trading)',
      icon: Zap,
      subtitle: 'Môi trường Khớp lệnh Thực tế',
      content:
        'Thử nghiệm chiến lược tự động với spread động, trượt giá (slippage), phí hoa hồng, Trailing Stop và dời Stop Loss về hòa vốn (Break-even) tự động mà không rủi ro vốn thật.',
      badge: 'Bước 6/8: Động cơ Paper',
    },
    {
      title: 'Backtest Định lượng & Monte Carlo',
      icon: Layers,
      subtitle: 'Kiểm định Độ bền vững & Tránh Overfitting',
      content:
        'Chạy kiểm thử Monte Carlo 100 lần lặp, hiệu suất Walk-Forward, phân tích Sharpe Ratio, Profit Factor và đường cong Drawdown trước khi triển khai bất kỳ chiến lược nào.',
      badge: 'Bước 7/8: Phòng Lab Backtest',
    },
    {
      title: 'Kill Switch Khẩn cấp & Kết nối Broker',
      icon: Lock,
      subtitle: 'Giao thức An toàn Tuyệt đối',
      content:
        'Nút Dừng Khẩn cấp (Kill Switch) lập tức dừng giao dịch và đóng toàn bộ vị thế. Khóa API Broker (MT5, cTrader, OANDA) được bảo mật nghiêm ngặt trên máy chủ.',
      badge: 'Bước 8/8: An toàn & Vận hành',
    },
  ];

  const steps = language === 'vi' ? stepsVi : stepsEn;
  const stepData = steps[currentStep];
  const StepIcon = stepData.icon;

  const handleFinish = () => {
    localStorage.setItem('forex_ai_onboarded', 'true');
    setIsOnboardingOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0B0D]/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[#0E1013] border border-white/10 rounded-lg max-w-md w-full p-6 shadow-2xl space-y-4 text-[#E4E3E0]">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 uppercase tracking-wider">
            {stepData.badge}
          </span>
          <button
            onClick={handleFinish}
            className="p-1 rounded bg-[#16171A] text-white/40 hover:text-white border border-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Icon & Content */}
        <div className="text-center pt-2 space-y-3">
          <div className="w-12 h-12 rounded bg-[#16171A] border border-white/10 flex items-center justify-center mx-auto text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.2)]">
            <StepIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-base text-white tracking-tight font-mono">{stepData.title}</h1>
            <p className="text-xs text-[#00FF88] font-mono mt-0.5">{stepData.subtitle}</p>
          </div>
          <p className="text-xs text-white/70 leading-relaxed bg-[#16171A] border border-white/5 p-4 rounded text-left font-mono">
            {stepData.content}
          </p>
        </div>

        {/* Step dots */}
        <div className="flex justify-center gap-1.5 pt-1">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentStep ? 'w-6 bg-[#00FF88]' : 'w-2 bg-white/20'
              }`}
            />
          ))}
        </div>

        {/* Bottom buttons */}
        <div className="flex justify-between items-center pt-3 border-t border-white/5">
          {currentStep > 0 ? (
            <button
              onClick={() => setCurrentStep(prev => prev - 1)}
              className="flex items-center gap-1 py-2 px-3 rounded bg-[#16171A] hover:bg-white/10 text-xs text-white/60 font-mono transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              {t.common.back}
            </button>
          ) : (
            <div />
          )}

          {currentStep < steps.length - 1 ? (
            <button
              onClick={() => setCurrentStep(prev => prev + 1)}
              className="flex items-center gap-1 py-2 px-4 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] text-xs font-bold font-mono uppercase tracking-wider transition-colors shadow-[0_0_10px_rgba(0,255,136,0.3)]"
            >
              {language === 'vi' ? 'Tiếp theo' : 'Next Step'}
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleFinish}
              className="flex items-center gap-1 py-2 px-4 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] text-xs font-bold font-mono uppercase tracking-wider transition-colors shadow-[0_0_15px_rgba(0,255,136,0.4)]"
            >
              {language === 'vi' ? 'Vào Terminal' : 'Enter Terminal'}
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
