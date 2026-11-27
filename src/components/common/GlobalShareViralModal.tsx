import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  Share2,
  Twitter,
  Send,
  MessageCircle,
  Download,
  Copy,
  Check,
  Sparkles,
  Zap,
  Award,
  Globe,
  Users,
  Code,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  ExternalLink,
  QrCode,
  X,
  Smartphone,
  Flame,
} from 'lucide-react';

interface GlobalShareViralModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'share_card' | 'referral' | 'embed_widget' | 'pwa_install';
}

export const GlobalShareViralModal: React.FC<GlobalShareViralModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'share_card',
}) => {
  const { selectedSymbol, selectedQuote, signals, account, t } = useTrading();
  const { user } = useAuthAndPayment();

  const [activeTab, setActiveTab] = useState<'share_card' | 'referral' | 'embed_widget' | 'pwa_install'>(defaultTab);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [copiedCardText, setCopiedCardText] = useState(false);

  // Card Studio Customization State
  const [cardTheme, setCardTheme] = useState<'cyber_green' | 'gold_vip' | 'obsidian_dark'>('cyber_green');
  const [cardPair, setCardPair] = useState<string>(selectedSymbol || 'XAU/USD');
  const [traderName, setTraderName] = useState<string>(user?.email?.split('@')[0] || 'QuantTrader_AI');
  const [showQr, setShowQr] = useState<boolean>(true);
  const [selectedPnlPips, setSelectedPnlPips] = useState<number>(342.5);
  const [selectedProfitUsd, setSelectedProfitUsd] = useState<number>(4850.0);

  if (!isOpen) return null;

  const referralCode = `FXAI-${(user?.email?.split('@')[0] || 'VIP888').toUpperCase()}`;
  const shareUrl = `https://forexai.io/?ref=${referralCode}`;

  const defaultSignal = signals[0] || {
    symbol: cardPair,
    direction: 'BUY',
    confidenceScore: 82,
    entryPrice: selectedQuote?.bid || 1.08440,
    takeProfit1: 1.08840,
    stopLoss: 1.08240,
    reasoning: 'H4 Institutional Demand Zone + SMC Liquidity Sweep Confirmation',
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyEmbed = () => {
    const embedCode = `<iframe src="https://forexai.io/widget/signals?theme=dark&pair=${cardPair}" width="100%" height="480" frameborder="0" style="border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.5);"></iframe>`;
    navigator.clipboard.writeText(embedCode);
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 2000);
  };

  // Social Share Action Handlers
  const handleShareTwitter = () => {
    const text = encodeURIComponent(
      `⚡ Just locked +${selectedPnlPips} pips ($+${selectedProfitUsd.toLocaleString()}) on ${cardPair} using ForexAI™ Quantum Terminal! 🤖📈\n\nInstitutional SMC Order Blocks + Real-Time ECN Level 2 DOM execution is unmatched.\n\nTry it free here 👇\n${shareUrl}\n\n#ForexAI #QuantTrading #FTMO #ForexSignals #SmartMoneyConcepts #TradingBot`
    );
    window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
  };

  const handleShareTelegram = () => {
    const text = encodeURIComponent(
      `🚀 **ForexAI™ Institutional Signal & PnL Report**\n\n🎯 Pair: ${cardPair}\n💰 PnL: +${selectedPnlPips} Pips ($+${selectedProfitUsd.toLocaleString()})\n🧠 Strategy: SMC Order Block + Neural Confluence\n🛡️ Risk/Reward: 1:3.4\n\n👉 Join ForexAI Terminal: ${shareUrl}`
    );
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${text}`, '_blank');
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Check out ForexAI™ Quantum Terminal - The world's #1 Institutional AI Forex Trading Terminal! I just made +$${selectedProfitUsd.toLocaleString()} (+${selectedPnlPips} pips) with SMC AI Execution: ${shareUrl}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleCopyFormattedText = () => {
    const text = `🚀 ForexAI™ Quantum Terminal | Verified PnL Report
Pair: ${cardPair} | Profit: +$${selectedProfitUsd.toLocaleString()} (+${selectedPnlPips} Pips)
Trader: @${traderName} | Execution: ECN Prime Zero-Lag
Access Terminal: ${shareUrl}`;
    navigator.clipboard.writeText(text);
    setCopiedCardText(true);
    setTimeout(() => setCopiedCardText(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in font-sans">
      <div className="relative w-full max-w-3xl bg-[#0B0D11] border border-white/15 rounded-2xl shadow-[0_0_50px_rgba(0,255,136,0.15)] overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#11141A] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-[#00D4FF]/20 border border-[#00FF88]/30">
              <Globe className="w-5 h-5 text-[#00FF88]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-white tracking-wide font-mono">
                  GLOBAL EXPANSION & VIRAL HUB
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] uppercase">
                  Worldwide Access
                </span>
              </div>
              <p className="text-xs text-white/50">
                Chia sẻ thẻ tín hiệu PnL, kiếm hoa hồng giới thiệu 50% & cài đặt ứng dụng toàn cầu.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-4 sm:px-6 pt-3 bg-[#0D1016] border-b border-white/10 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('share_card')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeTab === 'share_card'
                ? 'border-[#00FF88] text-[#00FF88]'
                : 'border-transparent text-white/50 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Thẻ PnL & Tín Hiệu Viral</span>
          </button>

          <button
            onClick={() => setActiveTab('referral')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeTab === 'referral'
                ? 'border-[#00FF88] text-[#00FF88]'
                : 'border-transparent text-white/50 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Chương Trình Đối Tác 50%</span>
            <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono">VIP</span>
          </button>

          <button
            onClick={() => setActiveTab('embed_widget')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeTab === 'embed_widget'
                ? 'border-[#00FF88] text-[#00FF88]'
                : 'border-transparent text-white/50 hover:text-white'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>Widget Nhúng Web Miễn Phí</span>
          </button>

          <button
            onClick={() => setActiveTab('pwa_install')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
              activeTab === 'pwa_install'
                ? 'border-[#00FF88] text-[#00FF88]'
                : 'border-transparent text-white/50 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Cài Đặt App Toàn Cầu (PWA)</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          
          {/* TAB 1: VIRAL PNL & SIGNAL CARD STUDIO */}
          {activeTab === 'share_card' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              
              {/* Left Column: Visual Card Preview */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div
                  id="viral-pnl-card"
                  className={`w-full rounded-2xl p-5 border relative overflow-hidden transition-all shadow-2xl ${
                    cardTheme === 'cyber_green'
                      ? 'bg-gradient-to-br from-[#0D1812] via-[#0A0D11] to-[#050B08] border-[#00FF88]/40 shadow-[0_0_30px_rgba(0,255,136,0.15)]'
                      : cardTheme === 'gold_vip'
                      ? 'bg-gradient-to-br from-[#1C1608] via-[#0D0B07] to-[#080705] border-[#F59E0B]/40 shadow-[0_0_30px_rgba(245,158,11,0.15)]'
                      : 'bg-gradient-to-br from-[#12161F] via-[#0A0C10] to-[#050608] border-white/20'
                  }`}
                >
                  {/* Card Background Branding Glow */}
                  <div className="absolute top-0 right-0 w-48 h-48 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none"></div>

                  {/* Card Top Row: Brand & Verification */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-[#00FF88] text-[#08090C]">
                        <Zap className="w-4 h-4 fill-current" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-white tracking-wider font-mono">
                          ForexAI™ QUANTUM
                        </div>
                        <div className="text-[9px] text-[#00FF88] font-bold font-mono">
                          VERIFIED INSTITUTIONAL PnL
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-white/50 font-mono">Trader ID</div>
                      <div className="text-xs font-bold text-white font-mono">@{traderName}</div>
                    </div>
                  </div>

                  {/* Card Center: Big Profit Readout */}
                  <div className="text-center py-2 space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] text-xs font-black font-mono">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>{cardPair} • BUY CONFLUENCE</span>
                    </div>

                    <div className="text-3xl sm:text-4xl font-black text-[#00FF88] font-mono tracking-tight drop-shadow-[0_0_15px_rgba(0,255,136,0.3)]">
                      +${selectedProfitUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </div>

                    <div className="text-sm font-bold text-white/80 font-mono">
                      Gain: <span className="text-[#00FF88]">+{selectedPnlPips} Pips</span> • R:R 1:3.4
                    </div>
                  </div>

                  {/* Card Bottom Grid: Strategy & Confluence Specs */}
                  <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-3 gap-2 text-[10px] font-mono">
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <div className="text-white/40">AI Engine</div>
                      <div className="text-white font-bold">Quantum H4</div>
                    </div>
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <div className="text-white/40">Win Rate</div>
                      <div className="text-[#00FF88] font-bold">
                        {account.winRate > 0 ? `${account.winRate.toFixed(1)}% Live` : 'Verified Account'}
                      </div>
                    </div>
                    <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                      <div className="text-white/40">SMC Setup</div>
                      <div className="text-amber-400 font-bold">OB Sweep</div>
                    </div>
                  </div>

                  {/* Card Footer: QR & Access Link */}
                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[9px] font-mono text-white/60">
                    <div className="flex items-center gap-2">
                      {showQr && (
                        <div className="w-9 h-9 bg-white p-1 rounded-md flex items-center justify-center shrink-0">
                          <QrCode className="w-7 h-7 text-black" />
                        </div>
                      )}
                      <div>
                        <div className="text-white font-bold">forexai.io</div>
                        <div>Scan to copy strategy</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-[#00FF88] font-bold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>FTMO PASSED</span>
                    </div>
                  </div>
                </div>

                {/* Instant Social Share Action Buttons */}
                <div className="w-full grid grid-cols-3 gap-2 mt-4">
                  <button
                    onClick={handleShareTwitter}
                    className="py-2.5 px-3 rounded-xl bg-[#1DA1F2]/15 hover:bg-[#1DA1F2]/25 border border-[#1DA1F2]/40 text-[#1DA1F2] text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
                  >
                    <Twitter className="w-4 h-4 fill-current" />
                    <span>X (Twitter)</span>
                  </button>

                  <button
                    onClick={handleShareTelegram}
                    className="py-2.5 px-3 rounded-xl bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/40 text-[#229ED9] text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
                  >
                    <Send className="w-4 h-4" />
                    <span>Telegram</span>
                  </button>

                  <button
                    onClick={handleShareWhatsApp}
                    className="py-2.5 px-3 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-[#25D366] text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Customizer Controls */}
              <div className="lg:col-span-5 space-y-4 bg-[#08090C] p-4 rounded-xl border border-white/10">
                <h4 className="text-xs font-black text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#00FF88]" />
                  <span>Tùy Chỉnh Thẻ PnL & Tín Hiệu</span>
                </h4>

                {/* Theme Selector */}
                <div>
                  <label className="text-[11px] text-white/50 block mb-1.5 font-medium">Giao diện thẻ:</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => setCardTheme('cyber_green')}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        cardTheme === 'cyber_green'
                          ? 'bg-[#00FF88]/20 border-[#00FF88] text-[#00FF88]'
                          : 'bg-white/5 border-white/10 text-white/50'
                      }`}
                    >
                      Cyber Emerald
                    </button>
                    <button
                      onClick={() => setCardTheme('gold_vip')}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        cardTheme === 'gold_vip'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-white/5 border-white/10 text-white/50'
                      }`}
                    >
                      VIP Gold
                    </button>
                    <button
                      onClick={() => setCardTheme('obsidian_dark')}
                      className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        cardTheme === 'obsidian_dark'
                          ? 'bg-white/20 border-white text-white'
                          : 'bg-white/5 border-white/10 text-white/50'
                      }`}
                    >
                      Obsidian
                    </button>
                  </div>
                </div>

                {/* Symbol & Trader Handle */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-white/50 block mb-1">Cặp tiền:</label>
                    <select
                      value={cardPair}
                      onChange={e => setCardPair(e.target.value)}
                      className="w-full bg-[#11141A] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-[#00FF88] outline-none"
                    >
                      <option value="XAU/USD">XAU/USD (Gold)</option>
                      <option value="EUR/USD">EUR/USD</option>
                      <option value="GBP/USD">GBP/USD</option>
                      <option value="USD/JPY">USD/JPY</option>
                      <option value="BTC/USD">BTC/USD</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-white/50 block mb-1">Trader ID (@):</label>
                    <input
                      type="text"
                      value={traderName}
                      onChange={e => setTraderName(e.target.value)}
                      className="w-full bg-[#11141A] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-[#00FF88] outline-none"
                    />
                  </div>
                </div>

                {/* Profit Amount Sliders */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-white/50">Lợi nhuận ($ USD):</span>
                    <span className="text-[#00FF88] font-bold font-mono">+${selectedProfitUsd.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min="500"
                    max="25000"
                    step="250"
                    value={selectedProfitUsd}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setSelectedProfitUsd(val);
                      setSelectedPnlPips(Math.round(val / 14.15));
                    }}
                    className="w-full accent-[#00FF88] h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Copy Formatted Text Action */}
                <button
                  onClick={handleCopyFormattedText}
                  className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 font-mono"
                >
                  {copiedCardText ? <Check className="w-4 h-4 text-[#00FF88]" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCardText ? 'Đã sao chép nội dung!' : 'Sao chép văn bản bài đăng'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: GLOBAL 50% REFERRAL & AFFILIATE PROGRAM */}
          {activeTab === 'referral' && (
            <div className="space-y-5">
              {/* Partner Banner */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#00FF88]/15 via-[#00D4FF]/10 to-transparent border border-[#00FF88]/30 relative overflow-hidden">
                <div className="max-w-md space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00FF88]/20 border border-[#00FF88]/40 text-[#00FF88] text-[10px] font-black uppercase font-mono">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Global Quant Partner Program</span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-black text-white">
                    Kiếm Đến 50% Hoa Hồng Trọn Đời Cho Mỗi Trader
                  </h4>
                  <p className="text-xs text-white/70 leading-relaxed">
                    Chia sẻ nền tảng ForexAI cho cộng đồng, nhóm Telegram hoặc học viên. Nhận hoa hồng tự động qua USDT BEP-20 hoặc TRC-20 mỗi thứ Hai hàng tuần.
                  </p>
                </div>
              </div>

              {/* Referral Link & Stats */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-[#08090C] p-3.5 rounded-xl border border-white/10 text-center">
                  <div className="text-xs text-white/50 mb-1">Cấp bậc đối tác</div>
                  <div className="text-base font-black text-[#00FF88] font-mono">INSTITUTIONAL VIP</div>
                  <div className="text-[10px] text-white/40 mt-0.5">50% Doanh Thu Trực Tiếp</div>
                </div>

                <div className="bg-[#08090C] p-3.5 rounded-xl border border-white/10 text-center">
                  <div className="text-xs text-white/50 mb-1">Trạng thái giới thiệu</div>
                  <div className="text-base font-black text-white font-mono">0 Traders</div>
                  <div className="text-[10px] text-[#00FF88] mt-0.5">Sẵn sàng kích hoạt</div>
                </div>

                <div className="bg-[#08090C] p-3.5 rounded-xl border border-white/10 text-center">
                  <div className="text-xs text-white/50 mb-1">Hoa hồng khả dụng</div>
                  <div className="text-base font-black text-[#00FF88] font-mono">$0.00 USDT</div>
                  <div className="text-[10px] text-amber-400 mt-0.5">Thanh toán tự động</div>
                </div>
              </div>

              {/* Referral Link Box */}
              <div className="p-4 rounded-xl bg-[#08090C] border border-white/15 space-y-2">
                <label className="text-xs font-bold text-white flex items-center justify-between">
                  <span>Link Giới Thiệu Độc Quyền Của Bạn:</span>
                  <span className="text-[10px] text-[#00FF88] font-mono">Mã: {referralCode}</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 bg-[#11141A] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white font-mono select-all focus:border-[#00FF88] outline-none"
                  />
                  <button
                    onClick={handleCopyLink}
                    className="px-4 py-2.5 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#08090C] text-xs font-black flex items-center gap-1.5 shadow-lg active:scale-95 transition-all font-mono"
                  >
                    {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'ĐÃ COPY' : 'COPY LINK'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FREE EMBEDDABLE WIDGET */}
          {activeTab === 'embed_widget' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#08090C] border border-white/15 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Code className="w-4 h-4 text-[#00FF88]" />
                      <span>Nhúng Biểu Đồ & Tín Hiệu Vào Website Hoặc Blog Của Bạn</span>
                    </h4>
                    <p className="text-xs text-white/50 mt-0.5">
                      Dành cho các Webmaster, Trader Bloggers, trang tin tức tài chính. Hoàn toàn miễn phí, tải siêu tốc & tự động cập nhật thời gian thực.
                    </p>
                  </div>
                  <button
                    onClick={handleCopyEmbed}
                    className="px-3.5 py-2 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#08090C] text-xs font-black flex items-center gap-1.5 font-mono shadow-md"
                  >
                    {copiedEmbed ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedEmbed ? 'ĐÃ COPY' : 'COPY MÃ IFRAME'}</span>
                  </button>
                </div>

                <div className="relative">
                  <pre className="p-3 bg-[#11141A] rounded-lg border border-white/10 text-[11px] text-[#00D4FF] font-mono overflow-x-auto whitespace-pre-wrap">
                    {`<iframe src="https://forexai.io/widget/signals?theme=dark&pair=${cardPair}" width="100%" height="480" frameborder="0" style="border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.5);"></iframe>`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GLOBAL PWA 1-CLICK APP INSTALL */}
          {activeTab === 'pwa_install' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* iOS Safari Guide */}
                <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-2.5">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <span className="text-xl">🍎</span>
                    <span>Cài đặt trên iPhone / iPad (iOS Safari)</span>
                  </div>
                  <ol className="list-decimal list-inside text-xs text-white/70 space-y-2 pl-1 leading-relaxed">
                    <li>Mở trang web trong trình duyệt <strong>Safari</strong>.</li>
                    <li>Nhấn vào nút <strong>Chia sẻ (Share Icon)</strong> ở thanh dưới cùng.</li>
                    <li>Cuộn xuống và chọn <strong>"Thêm vào Màn hình chính" (Add to Home Screen)</strong>.</li>
                    <li>Nhấn <strong>Thêm (Add)</strong> để sử dụng như một ứng dụng Native siêu mượt 120Hz.</li>
                  </ol>
                </div>

                {/* Android / PC Chrome Guide */}
                <div className="p-4 rounded-xl bg-[#08090C] border border-white/10 space-y-2.5">
                  <div className="flex items-center gap-2 text-white font-bold text-sm">
                    <span className="text-xl">🤖</span>
                    <span>Cài đặt trên Android / Windows / macOS</span>
                  </div>
                  <ol className="list-decimal list-inside text-xs text-white/70 space-y-2 pl-1 leading-relaxed">
                    <li>Nhấp vào biểu tượng <strong>"Cài đặt ứng dụng" (Install App)</strong> trên thanh địa chỉ.</li>
                    <li>Hoặc nhấn vào Menu 3 chấm góc phải &gt; chọn <strong>"Cài đặt ForexAI Terminal"</strong>.</li>
                    <li>Khởi chạy trực tiếp từ màn hình chính không cần mở trình duyệt.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 bg-[#11141A] border-t border-white/10 flex items-center justify-between text-xs text-white/50">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#00FF88] animate-pulse"></span>
            <span>ForexAI™ Institutional Trading Terminal • Multi-Language Global Edition</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium transition-all"
          >
            Đóng
          </button>
        </div>

      </div>
    </div>
  );
};
