import React, { useState } from 'react';
import { useAuthAndPayment, OFFICIAL_USDT_WALLETS } from '../../context/AuthAndPaymentContext';
import { VipCountdownCard } from '../common/VipCountdownCard';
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
  DollarSign,
  Layers,
  Sparkles,
  AlertCircle,
  FileCheck,
  Crown,
  RefreshCw,
} from 'lucide-react';
import { soundEngine } from '../../utils/audioEngine';

export const UsdtPaymentModal: React.FC = () => {
  const {
    isPaymentModalOpen,
    setIsPaymentModalOpen,
    setIsTermsModalOpen,
    user,
    isVip,
    createDepositOrder,
    submitTxHashAudit,
    transactions,
  } = useAuthAndPayment();

  const [network, setNetwork] = useState<'BEP20' | 'ERC20'>('BEP20');
  const [depositAmount, setDepositAmount] = useState<number>(100);
  const [selectedPlanKey, setSelectedPlanKey] = useState<'VIP_1_MONTH' | 'VIP_ANNUAL'>('VIP_1_MONTH');
  const [copied, setCopied] = useState(false);
  const [txHashInput, setTxHashInput] = useState('');
  const [fromAddressInput, setFromAddressInput] = useState('');
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<{ success: boolean; message: string } | null>(null);
  const [currentStep, setCurrentStep] = useState<'SELECT' | 'PAY' | 'AUDIT'>('SELECT');
  const [activeTxId, setActiveTxId] = useState<string | null>(null);

  if (!isPaymentModalOpen) return null;

  const currentWallet = OFFICIAL_USDT_WALLETS[network];

  const handleCopyWallet = () => {
    navigator.clipboard.writeText(currentWallet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreateOrder = async (amt: number, planKey: 'VIP_1_MONTH' | 'VIP_ANNUAL') => {
    setDepositAmount(amt);
    setSelectedPlanKey(planKey);
    const order = await createDepositOrder(network, amt, planKey);
    setActiveTxId(order.id);
    setCurrentStep('PAY');
  };

  const handleStartAudit = async () => {
    if (!txHashInput.trim()) {
      alert('Vui lòng nhập mã Hash (TXID) giao dịch Blockchain để đối soát!');
      return;
    }

    setIsAuditing(true);
    setAuditResult(null);

    // Run smart audit
    const res = await submitTxHashAudit(
      activeTxId || `TX_${Date.now()}`,
      txHashInput,
      fromAddressInput,
      selectedPlanKey
    );
    setIsAuditing(false);
    setAuditResult(res);

    if (res.success) {
      soundEngine.playTakeProfitHit();
      setCurrentStep('AUDIT');
    }
  };

  // Pre-configured VIP Renewal & Subscription Tiers
  const quantPackages = [
    {
      id: 'VIP_1_MONTH' as const,
      name: 'GÓI VIP QUANTUM (1 THÁNG GIA HẠN)',
      priceUsdt: 100,
      badge: 'CHU KỲ 30 NGÀY',
      period: '/ 1 Tháng (30 Ngày)',
      popular: true,
      features: [
        'Mở khóa toàn bộ 28 Cặp Tiền Tệ + Vàng Spot (XAUUSD)',
        'Đồng pha Đa khung thời gian M1-D1',
        'Bộ lọc Khớp lệnh Sổ Level 2 DOM & Thanh khoản',
        'Tích hợp Đếm ngược thời gian VIP theo từng giây',
        'Gia hạn linh hoạt hàng tháng qua ví USDT BEP20/ERC20',
      ],
    },
    {
      id: 'VIP_ANNUAL' as const,
      name: 'GÓI VIP ĐỊNH CHẾ (1 NĂM / 365 NGÀY)',
      priceUsdt: 500,
      badge: 'TIẾT KIỆM 60%',
      period: '/ 1 Năm (365 Ngày)',
      popular: false,
      features: [
        'Toàn bộ quyền lợi gói VIP Quantum trong 365 ngày',
        'Tặng kèm 2 tháng VIP miễn phí',
        'Động cơ Khớp lệnh ECN Sub-millisecond',
        'Cố vấn chiến lược 1-1 trực tiếp cùng GS. Prof.TOAN',
        'Ưu tiên kết nối máy chủ máy học Dedicated Quant Server',
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#0D0F14] border border-[#00FF88]/30 rounded-2xl p-4 sm:p-6 shadow-[0_0_50px_rgba(0,255,136,0.15)] font-mono my-auto">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00FF88]/15 border border-[#00FF88]/40 flex items-center justify-center text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.2)]">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide flex items-center gap-2">
                <span>KÍCH HOẠT & GIA HẠN GÓI VIP 1 THÁNG</span>
                <span className="text-[9px] bg-[#00FF88]/15 text-[#00FF88] px-2 py-0.5 rounded border border-[#00FF88]/30">
                  AUTO RECONCILIATION
                </span>
              </h2>
              <p className="text-[10px] text-white/40 font-sans">
                Thanh toán USDT BEP20/ERC20 • Hệ thống AI kiểm tra TxHash tự động và gia hạn ngay lập tức
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsPaymentModalOpen(false)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Countdown status if user is VIP */}
        {isVip && (
          <div className="mt-3">
            <VipCountdownCard compact />
          </div>
        )}

        {/* Step Tabs */}
        <div className="flex border-b border-white/5 my-3 text-xs">
          <button
            onClick={() => setCurrentStep('SELECT')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              currentStep === 'SELECT'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            1. CHỌN GÓI VIP
          </button>
          <button
            onClick={() => setCurrentStep('PAY')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              currentStep === 'PAY'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            2. CHUYỂN USDT VÍ CHÍNH THỨC
          </button>
          <button
            onClick={() => setCurrentStep('AUDIT')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              currentStep === 'AUDIT'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            3. ĐỐI SOÁT & GIA HẠN
          </button>
        </div>

        {/* STEP 1: SELECT PACKAGE */}
        {currentStep === 'SELECT' && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {quantPackages.map(pkg => (
                <div
                  key={pkg.id}
                  onClick={() => handleCreateOrder(pkg.priceUsdt, pkg.id)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between ${
                    pkg.popular
                      ? 'bg-gradient-to-b from-[#151B24] to-[#0E1218] border-[#00FF88]/50 shadow-[0_0_25px_rgba(0,255,136,0.15)] ring-1 ring-[#00FF88]/30'
                      : 'bg-[#111317] border-white/10 hover:border-white/25'
                  }`}
                >
                  {pkg.popular && (
                    <span className="absolute -top-2.5 right-4 bg-[#00FF88] text-black font-black text-[9px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm">
                      GÓI TIÊU CHUẨN 1 THÁNG
                    </span>
                  )}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-[#00FF88] font-bold uppercase">{pkg.badge}</span>
                      <Crown className={`w-4 h-4 ${pkg.popular ? 'text-[#00FF88]' : 'text-amber-400'}`} />
                    </div>
                    <h3 className="text-xs font-bold text-white tracking-wide">{pkg.name}</h3>
                    <div className="text-2xl font-black text-[#00FF88] flex items-baseline gap-1">
                      ${pkg.priceUsdt} <span className="text-xs text-white/50 font-normal">USDT</span>
                      <span className="text-[11px] text-white/40 font-normal">{pkg.period}</span>
                    </div>

                    <ul className="space-y-1.5 text-[11px] text-white/70 pt-2 border-t border-white/5">
                      {pkg.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#00FF88] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button className="w-full mt-4 py-2.5 rounded-lg bg-gradient-to-r from-[#00FF88] to-emerald-400 text-black text-xs font-bold transition-all hover:opacity-95 shadow-[0_0_12px_rgba(0,255,136,0.2)]">
                    Chọn Gói & Tiếp Tục →
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-[#12151B] p-3 rounded-xl border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
              <span className="flex items-center gap-1.5 text-[#00FF88]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Bảo mật Smart Contract & Chuẩn hóa rủi ro CFTC/ESMA</span>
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

        {/* STEP 2: TRANSFER USDT */}
        {currentStep === 'PAY' && (
          <div className="space-y-4 pt-1">
            {/* Network Selector */}
            <div className="flex items-center justify-between bg-[#14171E] p-2 rounded-xl border border-white/5">
              <span className="text-xs text-white/60 px-2">Chọn Mạng Lưới:</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setNetwork('BEP20')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    network === 'BEP20'
                      ? 'bg-[#F3BA2F] text-black shadow-md'
                      : 'bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  BEP20 (BNB Smart Chain - Phí Rẻ)
                </button>
                <button
                  onClick={() => setNetwork('ERC20')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    network === 'ERC20'
                      ? 'bg-[#627EEA] text-white shadow-md'
                      : 'bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  ERC20 (Ethereum)
                </button>
              </div>
            </div>

            {/* Wallet Address Display Card */}
            <div className="bg-[#12151B] p-4 rounded-xl border border-[#00FF88]/30 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/50">Địa chỉ ví nhận chính thức:</span>
                <span className="text-[#00FF88] font-bold">Mạng {network}</span>
              </div>

              {/* Address with 1-click copy */}
              <div className="flex items-center gap-2 bg-black/60 p-2.5 rounded-lg border border-white/10">
                <code className="text-xs sm:text-sm text-cyan-300 font-mono break-all flex-1 select-all font-bold">
                  {currentWallet}
                </code>
                <button
                  onClick={handleCopyWallet}
                  className="px-3 py-1.5 rounded-md bg-[#00FF88] text-black font-bold text-xs flex items-center gap-1 hover:bg-[#00FF88]/90 transition-all shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Đã Chép' : 'Sao Chép'}</span>
                </button>
              </div>

              {/* Important Notes */}
              <div className="text-[11px] text-white/50 space-y-1 bg-black/30 p-2.5 rounded-lg border border-white/5">
                <p className="flex items-center gap-1.5 text-amber-400 font-bold">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Số tiền cần chuyển: ${depositAmount} USDT ({network})</span>
                </p>
                <p>• Chỉ chuyển token <strong>USDT</strong> qua mạng <strong>{network}</strong> tới đúng địa chỉ ví trên.</p>
                <p>• Sau khi chuyển thành công trên ví hoặc sàn (Binance, OKX, Bybit, TrustWallet, MetaMask), hãy bấm nút bên dưới để dán mã TXID / TxHash.</p>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex justify-between items-center pt-2">
              <button
                onClick={() => setCurrentStep('SELECT')}
                className="px-4 py-2 rounded-lg bg-white/5 text-white/60 hover:text-white text-xs cursor-pointer"
              >
                ← Chọn Lại Gói
              </button>

              <button
                onClick={() => setCurrentStep('AUDIT')}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 text-black font-bold text-xs flex items-center gap-2 hover:opacity-95 transition-all shadow-[0_0_15px_rgba(0,255,136,0.3)] cursor-pointer"
              >
                <span>Tôi Đã Chuyển Tiền - Tiến Hành Đối Soát</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: AUDIT & RECONCILIATION */}
        {currentStep === 'AUDIT' && (
          <div className="space-y-4 pt-1">
            <div className="bg-[#14171E] p-4 rounded-xl border border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <FileCheck className="w-4 h-4 text-[#00FF88]" />
                <span>HỆ THỐNG ĐỐI SOÁT GIAO DỊCH BLOCKCHAIN TỰ ĐỘNG</span>
              </div>
              <p className="text-[11px] text-white/50">
                Nhập mã băm giao dịch (TxHash / Transaction ID) từ sàn hoặc ví để mạng nơ-ron đối soát đối chiếu trên BSCScan / Etherscan và kích hoạt / gia hạn thêm {selectedPlanKey === 'VIP_ANNUAL' ? '365' : '30'} ngày ngay lập tức.
              </p>

              <div className="space-y-2">
                <label className="text-[10px] text-white/40 block">MÃ TXHASH (BẮT BUỘC):</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 0x7c2a4f6e8b1d9c3a0e5f4a7b2c9d1e3f5a8b7c6d4e2f0a1b3c5d7e9f1a2b3c4d"
                  value={txHashInput}
                  onChange={e => setTxHashInput(e.target.value)}
                  className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-cyan-300 font-mono focus:border-[#00FF88] focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-white/40 block">ĐỊA CHỈ VÍ GỬI CỦA BẠN (TÙY CHỌN):</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B"
                  value={fromAddressInput}
                  onChange={e => setFromAddressInput(e.target.value)}
                  className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-white/80 font-mono focus:border-[#00FF88] focus:outline-none"
                />
              </div>

              {/* Smart Audit Trigger */}
              <button
                onClick={handleStartAudit}
                disabled={isAuditing}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#00FF88] via-emerald-400 to-[#00D4FF] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:opacity-95 transition-all shadow-[0_0_20px_rgba(0,255,136,0.3)] cursor-pointer"
              >
                {isAuditing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>ĐANG TRUY VẤN ON-CHAIN & ĐỐI SOÁT NODE...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>XÁC THỰC & GIA HẠN GÓI VIP NGAY</span>
                  </>
                )}
              </button>

              {/* Audit Result Banner */}
              {auditResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono animate-in fade-in ${
                    auditResult.success
                      ? 'bg-[#00FF88]/15 border-[#00FF88]/40 text-[#00FF88]'
                      : 'bg-[#FF3B3B]/15 border-[#FF3B3B]/40 text-[#FF3B3B]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{auditResult.message}</span>
                  </div>
                  <div className="text-[10px] opacity-80 mt-1">
                    Thời hạn VIP đã được cập nhật thành công và hiển thị trên đồng hồ đếm ngược của tài khoản.
                  </div>
                </div>
              )}
            </div>

            {/* Recent Transaction History */}
            {transactions.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] text-white/40 uppercase tracking-wider block">
                  LỊCH SỬ GIAO DỊCH & ĐỐI SOÁT CỦA BẠN:
                </span>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {transactions.map(tx => (
                    <div
                      key={tx.id}
                      className="bg-[#12151B] p-2.5 rounded-lg border border-white/5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>${tx.amount} USDT</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/5 text-white/60">
                            {tx.network}
                          </span>
                          <span className="text-[9px] text-[#00FF88]">{tx.planPurchased}</span>
                        </div>
                        <div className="text-[9px] text-white/40 font-mono truncate max-w-xs">
                          {tx.txHash || tx.id}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          tx.status === 'CONFIRMED'
                            ? 'bg-[#00FF88]/15 text-[#00FF88] border-[#00FF88]/40'
                            : 'bg-amber-400/15 text-amber-400 border-amber-400/40'
                        }`}
                      >
                        {tx.status === 'CONFIRMED' ? 'ĐÃ ĐỐI SOÁT' : 'CHỜ XÁC NHẬN'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
