import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  useAuthAndPayment,
  OFFICIAL_USDT_WALLETS,
  USDT_TOKEN_CONTRACTS,
  EXPLORER_TX_URLS,
  PaymentNetwork,
  PlanKey,
} from '../../context/AuthAndPaymentContext';
import { VipCountdownCard } from '../common/VipCountdownCard';
import { useSyncedSecondNow, pad2 } from '../../utils/countdownClock';
import {
  X,
  Copy,
  Check,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Clock,
  ArrowRight,
  ExternalLink,
  Zap,
  Activity,
  Sparkles,
  AlertCircle,
  FileCheck,
  Crown,
  RefreshCw,
  TrendingUp,
  Sliders,
  ChevronRight,
  HelpCircle,
  Layers,
} from 'lucide-react';
import { soundEngine } from '../../utils/audioEngine';

export const UsdtPaymentModal: React.FC = () => {
  const {
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    setIsAdminPaymentModalOpen,
    setIsTermsModalOpen,
    user,
    isVip,
    orders,
    activeOrder,
    setActiveOrder,
    createPaymentOrder,
    submitTxHashToOrder,
    pollOrderStatus,
  } = useAuthAndPayment();

  const [network, setNetwork] = useState<PaymentNetwork>('TRC20');
  const [selectedPlanKey, setSelectedPlanKey] = useState<PlanKey>('VIP_1_MONTH');
  const [currentStep, setCurrentStep] = useState<'SELECT' | 'PAY' | 'AUDIT'>('SELECT');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [txHashInput, setTxHashInput] = useState('');
  const [fromAddressInput, setFromAddressInput] = useState('');
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditMessage, setAuditMessage] = useState<{ type: 'success' | 'error' | 'warning' | 'info'; text: string } | null>(null);
  const [showQrExpanded, setShowQrExpanded] = useState<boolean>(false);

  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const expiredPolledOrderIdRef = useRef<string | null>(null);

  const isOrderActive = Boolean(
    isPaymentModalOpen && activeOrder && activeOrder.status !== 'PAID' && activeOrder.status !== 'EXPIRED'
  );
  const nowMs = useSyncedSecondNow(isOrderActive);
  const timeLeftSeconds = activeOrder
    ? Math.max(0, Math.floor((activeOrder.expiresAt - nowMs) / 1000))
    : 3600;

  // Trigger status sync once when order reaches expiration boundary
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'PENDING') return;
    if (timeLeftSeconds <= 0 && expiredPolledOrderIdRef.current !== activeOrder.orderId) {
      expiredPolledOrderIdRef.current = activeOrder.orderId;
      pollOrderStatus(activeOrder.orderId);
    }
  }, [activeOrder, timeLeftSeconds, pollOrderStatus]);

  // Real-time status polling when waiting on an active order
  useEffect(() => {
    if (!isPaymentModalOpen || !activeOrder || activeOrder.status === 'PAID' || activeOrder.status === 'EXPIRED') {
      if (pollingRef.current) clearInterval(pollingRef.current);
      return;
    }

    const checkStatus = async () => {
      const updated = await pollOrderStatus(activeOrder.orderId);
      if (updated && updated.status === 'PAID') {
        soundEngine.playTakeProfitHit();
        setAuditMessage({
          type: 'success',
          text: `Đã xác thực 100% on-chain trên mạng ${updated.network}! Gói VIP đã được kích hoạt thành công.`,
        });
      }
    };

    pollingRef.current = setInterval(checkStatus, 6000);
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [isPaymentModalOpen, activeOrder, pollOrderStatus]);

  if (!isPaymentModalOpen) return null;

  const currentWallet = activeOrder?.receivingAddress || OFFICIAL_USDT_WALLETS[network];
  const currentContract = activeOrder?.tokenContract || USDT_TOKEN_CONTRACTS[network];
  const activeAmount = activeOrder ? activeOrder.amount : selectedPlanKey === 'VIP_LIFETIME' ? 1500 : selectedPlanKey === 'VIP_ANNUAL' ? 500 : 100;

  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    soundEngine.playTick();
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSelectPackageAndCreateOrder = async (planKey: PlanKey, chosenNetwork: PaymentNetwork) => {
    setSelectedPlanKey(planKey);
    setNetwork(chosenNetwork);
    setAuditMessage(null);
    setTxHashInput('');

    try {
      const order = await createPaymentOrder(chosenNetwork, planKey);
      setActiveOrder(order);
      setCurrentStep('PAY');
      soundEngine.playOrderPlaced();
    } catch (e: any) {
      setAuditMessage({
        type: 'error',
        text: e?.message || 'Không thể khởi tạo đơn thanh toán. Vui lòng đăng nhập và thử lại.',
      });
    }
  };

  const handleStartAudit = async () => {
    if (!txHashInput.trim()) {
      setAuditMessage({ type: 'warning', text: 'Vui lòng dán mã băm TxHash / Transaction ID từ sàn hoặc ví của bạn!' });
      return;
    }

    if (!activeOrder) {
      setAuditMessage({ type: 'error', text: 'Không tìm thấy đơn hàng đang hoạt động. Vui lòng tạo đơn mới.' });
      return;
    }

    setIsAuditing(true);
    setAuditMessage({ type: 'info', text: `Đang kết nối node mạng ${activeOrder.network} & truy vấn sổ cái Blockchain...` });

    try {
      const res = await submitTxHashToOrder(activeOrder.orderId, txHashInput.trim(), fromAddressInput.trim());
      setIsAuditing(false);

      if (res.status === 'PAID') {
        soundEngine.playTakeProfitHit();
        setAuditMessage({ type: 'success', text: res.message });
      } else if (res.status === 'VERIFYING') {
        soundEngine.playTick();
        setAuditMessage({ type: 'info', text: res.message });
      } else if (res.status === 'UNDERPAID' || res.status === 'OVERPAID' || res.status === 'MANUAL_REVIEW') {
        soundEngine.playStopLossHit();
        setAuditMessage({ type: 'warning', text: res.message });
      } else {
        setAuditMessage({ type: 'error', text: res.message });
      }
    } catch (e: any) {
      setIsAuditing(false);
      setAuditMessage({ type: 'error', text: e.message || 'Lỗi khi gửi yêu cầu đối soát tới máy chủ.' });
    }
  };

  const formatMinutes = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
  };

  // Subscription Tiers
  const quantPackages = [
    {
      id: 'VIP_1_MONTH' as const,
      name: 'Gói VIP Quantum 1 Tháng',
      priceUsdt: 100,
      badge: 'CHU KỲ 30 NGÀY',
      period: '/ 30 Ngày',
      popular: true,
      features: [
        'Mở khóa toàn bộ 28 Cặp Tiền Tệ + Vàng Spot (XAUUSD)',
        'Đồng pha Đa khung thời gian M1-D1 AI Confluence',
        'Bộ lọc Khớp lệnh Sổ Level 2 DOM & Phân tích khối lượng',
        'Đếm ngược thời gian VIP theo từng giây',
        'Gia hạn linh hoạt hàng tháng qua TRC20 / BEP20 / ERC20',
      ],
    },
    {
      id: 'VIP_ANNUAL' as const,
      name: 'Gói VIP Thể Chế 1 Năm',
      priceUsdt: 500,
      badge: 'TIẾT KIỆM 60%',
      period: '/ 365 Ngày (Tặng 2 Tháng)',
      popular: false,
      features: [
        'Toàn bộ quyền lợi gói VIP Quantum trong 365 ngày',
        'Tặng kèm 2 tháng VIP miễn phí',
        'Động cơ Khớp lệnh ECN Sub-millisecond',
        'Cố vấn chiến lược 1-1 trực tiếp cùng GS. Prof.TOAN',
        'Ưu tiên kết nối máy chủ máy học Dedicated Quant Server',
      ],
    },
    {
      id: 'VIP_LIFETIME' as const,
      name: 'Gói VIP Vĩnh Viễn (Lifetime)',
      priceUsdt: 1500,
      badge: 'TRỌN ĐỜI 10 NĂM',
      period: '/ Vĩnh Viễn',
      popular: false,
      features: [
        'Quyền truy cập toàn bộ các bản cập nhật thuật toán trong 10 năm',
        'Kết nối Fix API Bridge tới Quỹ Prop Firm (FTMO / MFF)',
        'Tham gia Hội đồng Cố vấn Định lượng Cấp cao',
        'Kênh tín hiệu nội bộ Real-Time Streaming',
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="relative w-full max-w-3xl bg-[#0D0F14] border border-[#00FF88]/30 rounded-2xl p-4 sm:p-6 shadow-[0_0_60px_rgba(0,255,136,0.18)] my-auto max-h-[92vh] overflow-y-auto">
        {/* Glow ambient effects */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-cyan-500/20 border border-[#00FF88]/40 flex items-center justify-center text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.25)] shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  CỔNG THANH TOÁN USDT TỰ ĐỘNG MULTI-CHAIN
                </h2>
                <span className="text-[9px] font-mono bg-[#00FF88]/15 text-[#00FF88] px-2 py-0.5 rounded-full border border-[#00FF88]/30 font-bold uppercase tracking-wider">
                  REAL-TIME ON-CHAIN RECONCILIATION
                </span>
              </div>
              <p className="text-xs text-white/50 mt-0.5">
                Hỗ trợ TRC20 • BEP20 • ERC20 • Máy học tự động đối soát sổ cái & kích hoạt tức thì
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setIsPaymentModalOpen(false);
                setIsAdminPaymentModalOpen(true);
              }}
              title="Mở Hub Quản Trị & Đối Soát Doanh Thu"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-[#00FF88] transition-all cursor-pointer text-xs flex items-center gap-1 border border-white/10"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin Hub</span>
            </button>
            <button
              onClick={() => setIsPaymentModalOpen(false)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live VIP Status Card if currently active */}
        {isVip && (
          <div className="mt-3">
            <VipCountdownCard compact />
          </div>
        )}

        {/* Multi-Step Navigation Tabs */}
        <div className="flex border-b border-white/5 my-3.5 text-xs font-mono">
          <button
            onClick={() => setCurrentStep('SELECT')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer flex items-center justify-center gap-1.5 ${
              currentStep === 'SELECT'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            <span>1. CHỌN GÓI & MẠNG</span>
          </button>
          <button
            onClick={() => setCurrentStep('PAY')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer flex items-center justify-center gap-1.5 ${
              currentStep === 'PAY'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            <span>2. CHUYỂN USDT VÍ CHÍNH THỨC</span>
          </button>
          <button
            onClick={() => setCurrentStep('AUDIT')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer flex items-center justify-center gap-1.5 ${
              currentStep === 'AUDIT'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            <span>3. ĐỐI SOÁT & LỊCH SỬ</span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* STEP 1: SELECT PACKAGE & NETWORK */}
        {/* ========================================================================= */}
        {currentStep === 'SELECT' && (
          <div className="space-y-4 pt-1">
            {/* Network Selector Pill */}
            <div className="bg-[#14171E] p-3 rounded-xl border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#00FF88]" />
                  <span>Chọn Mạng Lưới Blockchain Thanh Toán:</span>
                </span>
                <span className="text-[10px] text-white/40 font-mono">Xác thực độc lập On-Chain</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setNetwork('TRC20')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                    network === 'TRC20'
                      ? 'bg-[#EF0027]/10 border-[#EF0027] text-white shadow-[0_0_15px_rgba(239,0,39,0.2)]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">TRON TRC20</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#EF0027]/20 text-[#EF0027] font-mono font-bold">
                      PHÍ THẤP NHẤT
                    </span>
                  </div>
                  <div className="text-[10px] text-white/50 mt-1">19 Khối Xác Nhận • 6 Decimals</div>
                </button>

                <button
                  type="button"
                  onClick={() => setNetwork('BEP20')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                    network === 'BEP20'
                      ? 'bg-[#F3BA2F]/10 border-[#F3BA2F] text-white shadow-[0_0_15px_rgba(243,186,47,0.2)]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">BNB CHAIN BEP20</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#F3BA2F]/20 text-[#F3BA2F] font-mono font-bold">
                      TỐC ĐỘ CAO
                    </span>
                  </div>
                  <div className="text-[10px] text-white/50 mt-1">15 Khối Xác Nhận • 18 Decimals</div>
                </button>

                <button
                  type="button"
                  onClick={() => setNetwork('ERC20')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                    network === 'ERC20'
                      ? 'bg-[#627EEA]/10 border-[#627EEA] text-white shadow-[0_0_15px_rgba(98,126,234,0.2)]'
                      : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">ETHEREUM ERC20</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#627EEA]/20 text-[#627EEA] font-mono font-bold">
                      THỂ CHẾ
                    </span>
                  </div>
                  <div className="text-[10px] text-white/50 mt-1">12 Khối Xác Nhận • 6 Decimals</div>
                </button>
              </div>
            </div>

            {/* Limited Time Early Bird Incentive Banner */}
            <div className="bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-cyan-500/15 border border-amber-400/40 rounded-xl p-3 flex items-start gap-3 shadow-lg">
              <div className="p-2 rounded-lg bg-amber-400/20 text-amber-400 shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                    🎁 ĐẶC QUYỀN GIA HẠN HÔM NAY
                  </span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-mono font-bold">
                    CHỈ CÒN 3 SUẤT
                  </span>
                </div>
                <p className="text-[11px] text-white/80 font-sans leading-relaxed">
                  Tặng thêm <strong>+5 Ngày VIP Không Tính Phí</strong> + Trọn bộ <em>Bí Kíp Vượt Quỹ FTMO $100K trị giá $299</em> khi hoàn tất chuyển USDT mạng <strong>{network}</strong>.
                </p>
              </div>
            </div>

            {/* Packages Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {quantPackages.map(pkg => (
                <div
                  key={pkg.id}
                  onClick={() => handleSelectPackageAndCreateOrder(pkg.id, network)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between group ${
                    pkg.popular
                      ? 'bg-gradient-to-b from-[#151E28] to-[#0E131A] border-[#00FF88]/50 shadow-[0_0_25px_rgba(0,255,136,0.15)] ring-1 ring-[#00FF88]/30 hover:border-[#00FF88]'
                      : 'bg-[#111317] border-white/10 hover:border-white/25'
                  }`}
                >
                  {pkg.popular && (
                    <span className="absolute -top-2.5 right-4 bg-[#00FF88] text-black font-black text-[9px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm">
                      PHỔ BIẾN NHẤT
                    </span>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-[#00FF88] font-bold uppercase font-mono">{pkg.badge}</span>
                      <Crown className={`w-4 h-4 ${pkg.popular ? 'text-[#00FF88]' : 'text-amber-400'}`} />
                    </div>

                    <h3 className="text-xs font-bold text-white tracking-wide">{pkg.name}</h3>

                    <div className="text-2xl font-black text-[#00FF88] flex items-baseline gap-1 font-mono">
                      ${pkg.priceUsdt} <span className="text-xs text-white/50 font-normal">USDT</span>
                      <span className="text-[10px] text-white/40 font-normal">{pkg.period}</span>
                    </div>

                    <ul className="space-y-1.5 text-[11px] text-white/70 pt-2 border-t border-white/5">
                      {pkg.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#00FF88] shrink-0 mt-0.5" />
                          <span className="leading-snug">{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#00FF88] to-emerald-400 text-black text-xs font-bold transition-all group-hover:opacity-95 shadow-[0_0_12px_rgba(0,255,136,0.2)] flex items-center justify-center gap-1">
                    <span>Chọn Gói ({network})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Institutional Verification Micro-Bar */}
            <div className="grid grid-cols-3 gap-2 text-center font-mono py-2 bg-white/[0.02] rounded-xl border border-white/5">
              <div>
                <div className="text-[9px] text-white/40 uppercase">KIẾN TRÚC TÍN HIỆU</div>
                <div className="text-xs font-black text-[#00FF88]">SMC + ADX + MTF</div>
              </div>
              <div>
                <div className="text-[9px] text-white/40 uppercase">BẢO VỆ RỦI RO</div>
                <div className="text-xs font-black text-white">12-LAYER GUARDIAN</div>
              </div>
              <div>
                <div className="text-[9px] text-white/40 uppercase">ĐỐI SOÁT ON-CHAIN</div>
                <div className="text-xs font-black text-cyan-400">TRC20 / BEP20 / ERC20</div>
              </div>
            </div>

            {/* Trust Footer */}
            <div className="bg-[#12151B] p-3 rounded-xl border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
              <span className="flex items-center gap-1.5 text-[#00FF88]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Idempotent Ledger • Chống ghi đè thanh toán • Không lưu Private Key</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsPaymentModalOpen(false);
                  setIsTermsModalOpen(true);
                }}
                className="text-white/50 hover:text-[#00FF88] underline text-[11px] cursor-pointer"
              >
                Điều Khoản Dịch Vụ & Hoàn Phí Quốc Tế →
              </button>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 2: TRANSFER USDT & LIVE STATUS */}
        {/* ========================================================================= */}
        {currentStep === 'PAY' && (
          <div className="space-y-4 pt-1">
            {/* Order Summary & Expiration Header */}
            <div className="bg-[#14171E] p-3.5 rounded-xl border border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] text-white/40 uppercase font-mono">MÃ ĐƠN HÀNG HỆ THỐNG:</div>
                <div className="text-xs font-bold text-cyan-300 font-mono flex items-center gap-2">
                  <span>{activeOrder ? activeOrder.orderId : `ORD-USDT-${network}-PREVIEW`}</span>
                  <button
                    onClick={() => handleCopy(activeOrder?.orderId || '', 'order_id')}
                    className="text-white/40 hover:text-[#00FF88]"
                  >
                    {copiedField === 'order_id' ? <Check className="w-3 h-3 text-[#00FF88]" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[10px] text-white/40 uppercase font-mono">TRẠNG THÁI:</div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        activeOrder?.status === 'PAID'
                          ? 'bg-[#00FF88] shadow-[0_0_8px_#00FF88]'
                          : activeOrder?.status === 'VERIFYING' || activeOrder?.status === 'DETECTED'
                          ? 'bg-cyan-400 animate-pulse'
                          : activeOrder?.status === 'UNDERPAID' || activeOrder?.status === 'OVERPAID'
                          ? 'bg-amber-400'
                          : 'bg-yellow-400 animate-pulse'
                      }`}
                    />
                    <span className="text-xs font-bold text-white font-mono">
                      {activeOrder?.status === 'PAID'
                        ? 'ĐÃ THANH TOÁN (100%)'
                        : activeOrder?.status === 'VERIFYING'
                        ? `ĐANG XÁC NHẬN (${activeOrder.confirmations}/${activeOrder.requiredConfirmations})`
                        : activeOrder?.status === 'DETECTED'
                        ? 'ĐÃ PHÁT HIỆN GIAO DỊCH'
                        : activeOrder?.status === 'UNDERPAID'
                        ? 'THANH TOÁN THIẾU'
                        : activeOrder?.status === 'MANUAL_REVIEW'
                        ? 'CHỜ DUYỆT THỦ CÔNG'
                        : 'CHỜ CHUYỂN TIỀN'}
                    </span>
                  </div>
                </div>

                {/* Expiration Timer */}
                <div className="bg-black/50 px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5 font-mono text-xs text-amber-400 tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatMinutes(timeLeftSeconds)}</span>
                </div>
              </div>
            </div>

            {/* Transfer Card with QR Code and Wallet Details */}
            <div className="bg-[#12151B] p-4 sm:p-5 rounded-xl border border-[#00FF88]/30 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                {/* QR Code Container */}
                <div className="flex flex-col items-center justify-center p-3 bg-black/70 rounded-xl border border-white/10">
                  <div className="p-2 bg-white rounded-lg shadow-md">
                    <QRCodeSVG
                      value={currentWallet}
                      size={130}
                      level="H"
                      includeMargin={false}
                    />
                  </div>
                  <div className="text-[10px] text-white/50 font-mono mt-2 flex items-center gap-1">
                    <QrCode className="w-3 h-3 text-[#00FF88]" />
                    <span>Quét mã ví USDT ({network})</span>
                  </div>
                </div>

                {/* Wallet Address & Payment Details */}
                <div className="md:col-span-2 space-y-3">
                  {/* Amount to send */}
                  <div className="bg-black/60 p-2.5 rounded-lg border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-white/40 block font-mono">SỐ TIỀN CHÍNH XÁC CẦN GỬI:</span>
                      <span className="text-base font-black text-[#00FF88] font-mono">
                        ${activeAmount} USDT <span className="text-xs text-white/50 font-normal">({network})</span>
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopy(activeAmount.toString(), 'amount')}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-mono flex items-center gap-1 cursor-pointer"
                    >
                      {copiedField === 'amount' ? <Check className="w-3 h-3 text-[#00FF88]" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'amount' ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>

                  {/* Receiving Address */}
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-white/40 font-mono mb-1">
                      <span>ĐỊA CHỈ VÍ NHẬN CHÍNH THỨC:</span>
                      <span className="text-[#00FF88] font-bold">Mạng {network}</span>
                    </div>
                    <div className="flex items-center gap-2 bg-black/70 p-2.5 rounded-lg border border-white/15">
                      <code className="text-xs text-cyan-300 font-mono break-all flex-1 select-all font-bold">
                        {currentWallet}
                      </code>
                      <button
                        onClick={() => handleCopy(currentWallet, 'wallet')}
                        className="px-3 py-1.5 rounded-md bg-[#00FF88] text-black font-bold text-xs flex items-center gap-1 hover:bg-[#00FF88]/90 transition-all shrink-0 cursor-pointer font-mono shadow-[0_0_10px_rgba(0,255,136,0.3)]"
                      >
                        {copiedField === 'wallet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedField === 'wallet' ? 'Đã Chép' : 'Sao Chép'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Official Token Contract Badge (Anti-Fake Token Shield) */}
                  <div className="bg-black/40 p-2 rounded-lg border border-white/5 text-[10px] text-white/60 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-white/40 font-mono">Hợp đồng USDT chính thức:</span>
                      <span className="text-cyan-400 font-mono truncate max-w-[180px]">{currentContract}</span>
                    </div>
                    <div className="flex items-center justify-between text-white/40 font-mono">
                      <span>Yêu cầu xác nhận khối:</span>
                      <span className="text-white">{network === 'TRC20' ? '19 Blocks' : network === 'BEP20' ? '15 Blocks' : '12 Blocks'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fast TxHash Input inside Payment Step */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <label className="text-xs font-bold text-white flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-[#00FF88]" />
                  <span>Đã chuyển tiền? Nhập mã Hash (TxHash / TXID) để đối soát tức thì:</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={`Dán mã TxHash ${network}... (Ví dụ: 0x9a8b... hoặc tron txid)`}
                    value={txHashInput}
                    onChange={e => setTxHashInput(e.target.value)}
                    className="flex-1 bg-black/70 border border-white/15 rounded-lg px-3 py-2 text-xs text-cyan-300 font-mono focus:border-[#00FF88] focus:outline-none"
                  />
                  <button
                    onClick={handleStartAudit}
                    disabled={isAuditing}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00FF88] to-emerald-400 text-black font-bold text-xs flex items-center gap-1.5 hover:opacity-95 transition-all shadow-[0_0_15px_rgba(0,255,136,0.3)] shrink-0 cursor-pointer font-mono"
                  >
                    {isAuditing ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        <span>Đang Check...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Đối Soát Ngay</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Live Audit Feedback Message */}
              {auditMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono animate-in fade-in flex items-start gap-2 ${
                    auditMessage.type === 'success'
                      ? 'bg-[#00FF88]/15 border-[#00FF88]/40 text-[#00FF88]'
                      : auditMessage.type === 'error'
                      ? 'bg-[#FF3B3B]/15 border-[#FF3B3B]/40 text-[#FF3B3B]'
                      : auditMessage.type === 'warning'
                      ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                      : 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                  }`}
                >
                  <Activity className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-bold">{auditMessage.text}</p>
                    {activeOrder?.txHash && (
                      <a
                        href={`${EXPLORER_TX_URLS[activeOrder.network]}${activeOrder.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] underline flex items-center gap-1 mt-1 opacity-80 hover:opacity-100"
                      >
                        <span>Xem chi tiết giao dịch trên Block Explorer ({activeOrder.network})</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2 Bottom Navigation */}
            <div className="flex justify-between items-center pt-2">
              <button
                onClick={() => setCurrentStep('SELECT')}
                className="px-4 py-2 rounded-lg bg-white/5 text-white/60 hover:text-white text-xs cursor-pointer font-mono"
              >
                ← Chọn Lại Gói Khác
              </button>

              <button
                onClick={() => setCurrentStep('AUDIT')}
                className="px-4 py-2 rounded-lg bg-white/10 text-white hover:text-[#00FF88] text-xs flex items-center gap-1.5 cursor-pointer font-mono"
              >
                <span>Xem Lịch Sử Đối Soát Sổ Cái</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 3: AUDIT HISTORY & SƠ ĐỒ ĐỐI SOÁT */}
        {/* ========================================================================= */}
        {currentStep === 'AUDIT' && (
          <div className="space-y-4 pt-1">
            {/* Direct Verification Form */}
            <div className="bg-[#14171E] p-4 rounded-xl border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#00FF88]" />
                  <span>TRUNG TÂM KIỂM ĐỊNH GIAO DỊCH BLOCKCHAIN</span>
                </span>
                <span className="text-[10px] text-[#00FF88] bg-[#00FF88]/10 px-2 py-0.5 rounded border border-[#00FF88]/30 font-mono">
                  RPC NODE ACTIVE
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-white/40 block font-mono">MÃ TXHASH / TRANSACTION ID:</label>
                <input
                  type="text"
                  placeholder="Dán mã Hash (TXID) giao dịch của bạn tại đây..."
                  value={txHashInput}
                  onChange={e => setTxHashInput(e.target.value)}
                  className="w-full bg-black/70 border border-white/15 rounded-lg px-3 py-2 text-xs text-cyan-300 font-mono focus:border-[#00FF88] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-white/40 block font-mono">ĐỊA CHỈ VÍ GỬI CỦA BẠN (TÙY CHỌN):</label>
                <input
                  type="text"
                  placeholder="Ví dụ: T... hoặc 0x..."
                  value={fromAddressInput}
                  onChange={e => setFromAddressInput(e.target.value)}
                  className="w-full bg-black/70 border border-white/15 rounded-lg px-3 py-2 text-xs text-white/80 font-mono focus:border-[#00FF88] focus:outline-none"
                />
              </div>

              <button
                onClick={handleStartAudit}
                disabled={isAuditing}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#00FF88] via-emerald-400 to-[#00D4FF] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-95 transition-all shadow-[0_0_20px_rgba(0,255,136,0.3)] cursor-pointer font-mono"
              >
                {isAuditing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>ĐANG TRUY VẤN ON-CHAIN & ĐỐI SOÁT NODE...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>XÁC THỰC SỔ CÁI & GIA HẠN NGAY</span>
                  </>
                )}
              </button>

              {auditMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono animate-in fade-in flex items-start gap-2 ${
                    auditMessage.type === 'success'
                      ? 'bg-[#00FF88]/15 border-[#00FF88]/40 text-[#00FF88]'
                      : auditMessage.type === 'error'
                      ? 'bg-[#FF3B3B]/15 border-[#FF3B3B]/40 text-[#FF3B3B]'
                      : 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{auditMessage.text}</span>
                </div>
              )}
            </div>

            {/* Orders Ledger History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-white/40 font-mono">
                <span>LỊCH SỬ ĐỐI SOÁT ĐƠN HÀNG CỦA BẠN:</span>
                <span>{orders.length} bản ghi</span>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {orders.length === 0 ? (
                  <div className="text-center py-6 text-xs text-white/30 font-mono bg-black/30 rounded-xl border border-white/5">
                    Chưa có lịch sử giao dịch. Hãy tạo đơn hàng ở Bước 1.
                  </div>
                ) : (
                  orders.map(o => (
                    <div
                      key={o.orderId}
                      className="bg-[#12151B] p-3 rounded-xl border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">${o.amount} USDT</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/5 text-white/70">
                            {o.network}
                          </span>
                          <span className="text-[10px] text-[#00FF88]">{o.planName}</span>
                        </div>
                        <div className="text-[10px] text-white/40 truncate max-w-xs">{o.orderId}</div>
                        {o.txHash && (
                          <a
                            href={`${EXPLORER_TX_URLS[o.network]}${o.txHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[9px] text-cyan-400 underline flex items-center gap-1 truncate max-w-xs"
                          >
                            <span>Hash: {o.txHash}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        )}
                      </div>

                      <div className="text-right">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            o.status === 'PAID'
                              ? 'bg-[#00FF88]/15 text-[#00FF88] border-[#00FF88]/40'
                              : o.status === 'VERIFYING' || o.status === 'DETECTED'
                              ? 'bg-cyan-400/15 text-cyan-400 border-cyan-400/40'
                              : o.status === 'UNDERPAID'
                              ? 'bg-amber-400/15 text-amber-400 border-amber-400/40'
                              : 'bg-white/5 text-white/50 border-white/10'
                          }`}
                        >
                          {o.status}
                        </span>
                        <div className="text-[9px] text-white/30 mt-1">
                          {new Date(o.createdAt).toLocaleDateString('vi-VN')}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Back Button */}
            <div className="flex justify-start pt-2">
              <button
                onClick={() => setCurrentStep('PAY')}
                className="px-4 py-2 rounded-lg bg-white/5 text-white/60 hover:text-white text-xs cursor-pointer font-mono"
              >
                ← Quay lại trang Thanh Toán
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
