import React, { useState } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  X,
  ShieldAlert,
  ShieldCheck,
  FileText,
  Lock,
  Scale,
  DollarSign,
  Crown,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Search,
  BookOpen,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  Globe,
  Database,
  Cpu,
} from 'lucide-react';

export const TermsOfServiceModal: React.FC = () => {
  const {
    isTermsModalOpen,
    setIsTermsModalOpen,
    hasAcceptedTerms,
    setHasAcceptedTerms,
  } = useAuthAndPayment();

  const [activeTab, setActiveTab] = useState<
    'ALL' | 'RISK' | 'VIP_TERMS' | 'SECURITY' | 'LIABILITY' | 'ARBITRATION'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [lang, setLang] = useState<'vi' | 'en'>('vi');
  const [acceptedCheckbox, setAcceptedCheckbox] = useState(hasAcceptedTerms);

  if (!isTermsModalOpen) return null;

  const handleAccept = () => {
    setHasAcceptedTerms(true);
    setAcceptedCheckbox(true);
    setIsTermsModalOpen(false);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div
        id="terms-of-service-modal"
        className="relative w-full max-w-4xl bg-[#0D0F14] border border-[#00FF88]/30 rounded-2xl shadow-[0_0_60px_rgba(0,255,136,0.15)] flex flex-col max-h-[92vh] font-mono my-auto overflow-hidden text-[#E4E3E0]"
      >
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-[#11141A]/90 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00FF88]/15 border border-[#00FF88]/40 flex items-center justify-center text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.25)]">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  {lang === 'vi'
                    ? 'ĐIỀU KHOẢN DỊCH VỤ & THỎA THUẬN ĐỊNH CHẾ'
                    : 'TERMS OF SERVICE & INSTITUTIONAL AGREEMENT'}
                </h2>
                <span className="text-[9px] px-2 py-0.5 rounded bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88] font-bold">
                  VER 2026.4
                </span>
              </div>
              <p className="text-[11px] text-white/50 font-sans mt-0.5">
                {lang === 'vi'
                  ? 'Bộ quy chuẩn pháp lý quốc tế • Quản trị rủi ro định chế • Bảo vệ dữ liệu GDPR & ISO 27001'
                  : 'International Standard Compliance • Institutional Risk Governance • GDPR & ISO 27001 Protected'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language switch */}
            <button
              onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white/70 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
              title="Đổi ngôn ngữ văn bản pháp lý"
            >
              <Globe className="w-3.5 h-3.5 text-[#00FF88]" />
              <span className="uppercase font-bold">{lang === 'vi' ? 'EN' : 'VI'}</span>
            </button>

            {/* Print button */}
            <button
              onClick={handlePrint}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-all cursor-pointer hidden sm:flex items-center gap-1 text-xs"
              title="In bản Thỏa thuận pháp lý"
            >
              <Printer className="w-4 h-4" />
            </button>

            {/* Close button */}
            <button
              onClick={() => setIsTermsModalOpen(false)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Badges & Search Filter Bar */}
        <div className="p-3 bg-[#0B0D11] border-b border-white/5 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between shrink-0">
          {/* Compliance Badges */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-[10px] scrollbar-none">
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 flex items-center gap-1 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 text-[#00FF88]" />
              <span>CFTC Rule 4.41 Compliant</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 flex items-center gap-1 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 text-cyan-400" />
              <span>ESMA & MiFID II Guidelines</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 flex items-center gap-1 whitespace-nowrap">
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Non-Custodial API Architecture</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 flex items-center gap-1 whitespace-nowrap">
              <Database className="w-3 h-3 text-emerald-400" />
              <span>PostgreSQL AES-256 Encrypted</span>
            </span>
          </div>

          {/* Quick Search */}
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              placeholder={lang === 'vi' ? 'Tìm nhanh điều khoản...' : 'Search terms...'}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-black/50 border border-white/10 rounded-lg pl-8 pr-2.5 py-1 text-xs text-white placeholder-white/30 focus:border-[#00FF88] focus:outline-none"
            />
          </div>
        </div>

        {/* Navigation Category Tabs */}
        <div className="flex border-b border-white/5 bg-[#12151C] overflow-x-auto text-xs shrink-0 scrollbar-none">
          {[
            { id: 'ALL', labelVi: 'TOÀN VĂN ĐIỀU KHOẢN', labelEn: 'ALL CLAUSES', icon: BookOpen },
            { id: 'RISK', labelVi: 'CẢNH BÁO RỦI RO', labelEn: 'RISK DISCLOSURE', icon: ShieldAlert },
            { id: 'VIP_TERMS', labelVi: 'GÓI VIP & THANH TOÁN USDT', labelEn: 'VIP & USDT TERMS', icon: Crown },
            { id: 'SECURITY', labelVi: 'BẢO MẬT DỮ LIỆU & API', labelEn: 'SECURITY & API', icon: Lock },
            { id: 'LIABILITY', labelVi: 'MIỄN TRỪ TRÁCH NHIỆM', labelEn: 'LIABILITY LIMITS', icon: AlertTriangle },
            { id: 'ARBITRATION', labelVi: 'TRỌNG TÀI & PHÁP LUẬT', labelEn: 'ARBITRATION', icon: Scale },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                    : 'border-transparent text-white/40 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? tab.labelVi : tab.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs sm:text-sm font-sans leading-relaxed text-white/80 select-text">
          {/* Clause 1: Service Scope & Definition */}
          {(activeTab === 'ALL' || activeTab === 'VIP_TERMS') && (
            <section className="space-y-2 bg-[#12151D] p-4 rounded-xl border border-white/5">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <Cpu className="w-4 h-4 text-[#00FF88]" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 1: PHẠM VI DỊCH VỤ & TÍNH CHẤT NỀN TẢNG ĐỊNH LƯỢNG'
                    : 'SECTION 1: SCOPE OF SERVICE & QUANTITATIVE NATURE'}
                </span>
              </div>
              <p>
                {lang === 'vi'
                  ? 'Nền tảng ForexAI Auto Trading Terminal & Quant Lab (sau đây gọi là "Nền Tảng" hoặc "Phần Mềm") là giải pháp công nghệ máy tính, nghiên cứu định lượng toán học được phát triển bởi GS. Prof. TOAN và đội ngũ kỹ sư định lượng (Quant Engineers). Phần mềm cung cấp các thuật toán nhận diện cấu trúc thị trường (SMC/ICT), quét sổ lệnh thanh khoản liên ngân hàng (Level 2 DOM), phân tích đa khung thời gian nơ-ron (M1-D1), bộ lọc kinh tế vĩ mô và giao diện kết nối API tự động tới các tài khoản giao dịch cá nhân và quỹ cấp vốn (Proprietary Trading Firms như FTMO, Funding Pips, MetaTrader 5, cTrader, FIX Protocol).'
                  : 'The ForexAI Auto Trading Terminal & Quant Lab (the "Platform" or "Software") is a mathematical quantitative trading software designed by Prof. TOAN and specialized Quant engineers. The platform provides algorithmic market structure recognition (SMC/ICT), Level 2 Depth of Market (DOM) liquidity scanners, neural multi-timeframe correlation, real-time macroeconomic news filters, and non-custodial API interfaces connecting to personal brokerage accounts and proprietary trading firms (e.g., FTMO, Funding Pips, MT5, cTrader, FIX Protocol).'}
              </p>
              <p className="text-white/60 text-xs">
                {lang === 'vi'
                  ? 'Nền tảng hoạt động hoàn toàn theo nguyên tắc Non-Custodial (Không giữ hộ vốn/tiền ký quỹ của người dùng). Mọi khoản tiền gửi và giao dịch thực tế được duy trì trực tiếp giữa người dùng và sàn giao dịch/nhà môi giới có thẩm quyền được cấp phép.'
                  : 'The Platform operates strictly on a Non-Custodial basis (never holds or custodians client brokerage deposits). All trading capital remains securely held by your regulated broker or chosen prop firm.'}
              </p>
            </section>
          )}

          {/* Clause 2: High Risk Warning & CFTC Disclosure */}
          {(activeTab === 'ALL' || activeTab === 'RISK') && (
            <section className="space-y-3 bg-[#1A1313] p-4 rounded-xl border border-[#FF3B3B]/30">
              <div className="flex items-center gap-2 text-[#FF3B3B] font-mono font-bold text-xs sm:text-sm">
                <ShieldAlert className="w-4 h-4 text-[#FF3B3B]" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 2: TUYÊN BỐ CẢNH BÁO RỦI RO QUỐC TẾ (CFTC / NFA / ESMA / MiFID II)'
                    : 'SECTION 2: INSTITUTIONAL RISK DISCLOSURE (CFTC / NFA / ESMA / MiFID II)'}
                </span>
              </div>
              <div className="text-amber-200/90 text-xs sm:text-sm space-y-2">
                <p>
                  {lang === 'vi'
                    ? 'CẢNH BÁO RỦI RO CAO: Giao dịch ngoại hối (Forex), Hợp đồng chênh lệch (CFDs), Hàng hóa kim loại quý (XAUUSD Spot) và phái sinh tài chính sử dụng đòn bẩy chứa đựng mức độ rủi ro vốn rất cao và có thể không phù hợp với tất cả các nhà đầu tư. Đòn bẩy tài chính cao có thể đem lại lợi nhuận vượt trội nhưng đồng thời cũng khuếch đại rủi ro thua lỗ toàn bộ vốn gốc ký quỹ.'
                    : 'HIGH RISK WARNING: Trading Foreign Exchange (Forex), Contracts for Difference (CFDs), Spot Commodities (Gold XAUUSD), and leveraged financial derivatives involves a high level of risk to your capital and may not be suitable for all investors. Financial leverage can work both to your advantage and disadvantage, with the potential of sustaining a total loss of deposited funds.'}
                </p>
                <div className="bg-black/50 p-3 rounded-lg border border-amber-400/20 text-xs font-mono space-y-1 text-white/80">
                  <div className="font-bold text-amber-300">
                    {lang === 'vi' ? '• QUY TẮC CFTC RULE 4.41 (HOA KỲ):' : '• CFTC RULE 4.41 COMPLIANCE:'}
                  </div>
                  <p>
                    {lang === 'vi'
                      ? 'Kết quả kiểm thử quá khứ (Backtesting) hoặc hiệu suất mô phỏng không đại diện và không bảo đảm kết quả sinh lời trong tương lai. Điều kiện thị trường thực tế có thể xuất hiện hiện tượng trượt giá (slippage), giãn spread trong giờ ra tin lãi suất FED, NFP, CPI hoặc các sự kiện biến động Thiên Nga Đen (Black Swan).'
                      : 'Hypothetical or simulated performance results have certain inherent limitations. Unlike an actual performance record, simulated results do not represent actual trading and past performance is not indicative of future results.'}
                  </p>
                </div>
                <p className="text-xs text-white/70">
                  {lang === 'vi'
                    ? 'Người dùng cam kết luôn thiết lập và tuân thủ các quy tắc Quản trị rủi ro tối thượng trong phần mềm: Giới hạn rủi ro mỗi lệnh (Risk Per Trade ≤ 1-2%), Mức sụt giảm tài khoản tối đa ngày (Max Daily Drawdown ≤ 4-5%), Cầu chì ngắt mạch tự động (Circuit Breaker) và Trailing Stoploss.'
                    : 'Users agree to strictly configure and adhere to proper institutional risk parameters: Max Risk Per Trade (≤ 1-2%), Max Daily Drawdown (≤ 4-5%), Automated Circuit Breaker, and Trailing Stop-Loss.'}
                </p>
              </div>
            </section>
          )}

          {/* Clause 3: VIP Subscription & USDT Blockchain Billing */}
          {(activeTab === 'ALL' || activeTab === 'VIP_TERMS') && (
            <section className="space-y-3 bg-[#12151D] p-4 rounded-xl border border-[#00FF88]/20">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <Crown className="w-4 h-4 text-[#00FF88]" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 3: ĐIỀU KHOẢN GÓI VIP, THANH TOÁN USDT & CHU KỲ GIA HẠN'
                    : 'SECTION 3: VIP LICENSE, USDT ON-CHAIN SETTLEMENT & RENEWAL POLICY'}
                </span>
              </div>
              <ul className="list-disc list-inside space-y-2 text-xs sm:text-sm text-white/80">
                <li>
                  <strong>
                    {lang === 'vi' ? 'Chu kỳ cấp phép & Đếm ngược VIP: ' : 'License Cycle & Real-time Countdown: '}
                  </strong>
                  {lang === 'vi'
                    ? 'Gói VIP Quantum Pro được cấp phép sử dụng theo chu kỳ 1 Tháng (30 Ngày) hoặc Gói VIP Định Chế 1 Năm (365 Ngày). Thời hạn sử dụng được hệ thống máy chủ định lượng đồng bộ đếm ngược chính xác theo từng giây và hiển thị trực quan trên giao diện.'
                    : 'The VIP Quantum Pro license operates on a 30-Day monthly renewal or 365-Day institutional annual cycle. Expiration is synchronized with millisecond precision and displayed real-time via the active countdown interface.'}
                </li>
                <li>
                  <strong>
                    {lang === 'vi' ? 'Phương thức thanh toán USDT & Đối soát On-chain: ' : 'USDT Payment & Automated On-chain Audit: '}
                  </strong>
                  {lang === 'vi'
                    ? 'Khoản phí giấy phép được thanh toán thông qua đồng tiền ổn định USDT chuyển tới địa chỉ ví hợp đồng chính thức (mạng BEP20 hoặc ERC20). Hệ thống AI tự động đối soát mã băm giao dịch (TxHash) với các node BSCScan/Etherscan để kích hoạt hoặc cộng dồn thời hạn VIP tức thì.'
                    : 'Subscription fees are settled in USDT via the designated official smart wallet on BEP20 or ERC20 networks. The automated AI reconciliation engine validates the transaction hash (TxHash) against blockchain nodes to instantly activate or extend subscription duration.'}
                </li>
                <li>
                  <strong>
                    {lang === 'vi' ? 'Chính sách Hoàn phí & Giấy phép kỹ thuật số: ' : 'No Refund Policy for Digital Licenses: '}
                  </strong>
                  {lang === 'vi'
                    ? 'Do tính chất đặc thù của phần mềm máy học, phân tích thuật toán thời gian thực và chi phí vận hành cụm máy chủ định lượng riêng biệt, mọi khoản thanh toán sau khi đã được xác nhận On-chain và kích hoạt tính năng VIP sẽ không được hoàn lại dưới mọi hình thức.'
                    : 'Due to the proprietary digital nature of real-time machine learning signals and dedicated institutional server resources, all payments verified on-chain and activated are strictly non-refundable.'}
                </li>
              </ul>
            </section>
          )}

          {/* Clause 4: Data Security & Non-Custodial Broker APIs */}
          {(activeTab === 'ALL' || activeTab === 'SECURITY') && (
            <section className="space-y-3 bg-[#12151D] p-4 rounded-xl border border-white/5">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <Lock className="w-4 h-4 text-cyan-400" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 4: BẢO MẬT DỮ LIỆU, GOOGLE OAUTH & KẾT NỐI API'
                    : 'SECTION 4: DATA PRIVACY, GOOGLE OAUTH & API SECURITY (GDPR & ISO 27001)'}
                </span>
              </div>
              <p>
                {lang === 'vi'
                  ? 'Chúng tôi tuân thủ các tiêu chuẩn bảo mật dữ liệu nghiêm ngặt nhất (ISO/IEC 27001 và GDPR). Việc xác thực tài khoản qua Google OAuth được bảo vệ bằng chữ ký số và mã hóa TLS 1.3. Hồ sơ người dùng, lịch sử lệnh và cấu hình rủi ro được lưu trữ an toàn trong cơ sở dữ liệu PostgreSQL Cloud được cách ly logic.'
                  : 'We enforce stringent information security protocols compliant with ISO/IEC 27001 and GDPR. Google OAuth single sign-on is fortified with cryptographic signatures and TLS 1.3 encryption. User profiles, trade logs, and risk presets are stored in isolated cloud-hosted PostgreSQL clusters.'}
              </p>
              <p className="text-white/60 text-xs">
                {lang === 'vi'
                  ? 'Khóa kết nối môi giới (Broker API Keys) được mã hóa cục bộ phía client hoặc chuyển tiếp an toàn qua kênh bảo mật. Nền tảng tuyệt đối không yêu cầu quyền rút tiền (Withdrawal Permissions) từ tài khoản của bạn.'
                  : 'Broker connection keys are encrypted on the client side. The platform strictly prohibits and never requires withdrawal privileges on any user brokerage account.'}
              </p>
            </section>
          )}

          {/* Clause 5: Intellectual Property & Algorithm Ownership */}
          {activeTab === 'ALL' && (
            <section className="space-y-2 bg-[#12151D] p-4 rounded-xl border border-white/5">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <Scale className="w-4 h-4 text-amber-400" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 5: QUYỀN SỞ HỮU TRÍ TUỆ & BẢN QUYỀN THUẬT TOÁN'
                    : 'SECTION 5: INTELLECTUAL PROPERTY & PROPRIETARY ALGORITHMS'}
                </span>
              </div>
              <p>
                {lang === 'vi'
                  ? 'Toàn bộ mã nguồn, mô hình nơ-ron hồi quy, thuật toán lọc nhiễu sóng nến, thuật toán SMC Order Block Confluence, cấu trúc giao diện, tài liệu hướng dẫn và thương hiệu "ForexAI Terminal / Prof. TOAN Quant Lab" là tài sản trí tuệ độc quyền được pháp luật quốc tế bảo hộ. Nghiêm cấm mọi hành vi dịch ngược (Reverse Engineering), trích xuất mã độc hại, phân phối lại dữ liệu tín hiệu cho bên thứ ba hoặc bán lại quyền truy cập khi chưa có sự chấp thuận bằng văn bản.'
                  : 'All source code, neural regression models, SMC Order Block Confluence engines, user interfaces, documentation, and trademarks belong exclusively to Prof. TOAN Quantitative Research Lab. Reverse engineering, decompiling, automated signal redistribution, or unauthorized reselling is strictly prohibited and subject to legal prosecution.'}
              </p>
            </section>
          )}

          {/* Clause 6: Limitation of Liability & No Financial Advice */}
          {(activeTab === 'ALL' || activeTab === 'LIABILITY') && (
            <section className="space-y-3 bg-[#12151D] p-4 rounded-xl border border-white/5">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 6: GIỚI HẠN TRÁCH NHIỆM & MIỄN TRỪ TƯ VẤN TÀI CHÍNH'
                    : 'SECTION 6: LIMITATION OF LIABILITY & NO FINANCIAL ADVICE DISCLAIMER'}
                </span>
              </div>
              <p>
                {lang === 'vi'
                  ? '1. KHÔNG PHẢI LỜI KHUYÊN ĐẦU TƯ TÀI CHÍNH: Nền tảng và các phân tích kỹ thuật của GS. Prof. TOAN mang tính chất nghiên cứu khoa học máy tính, công nghệ định lượng và công cụ hỗ trợ quyết định cá nhân. Không có bất kỳ nội dung nào trên hệ thống được coi là lời mời chào ủy thác đầu tư, chào mua chứng khoán hoặc cam kết lợi nhuận cố định.'
                  : '1. NOT FINANCIAL OR INVESTMENT ADVICE: Platform analytics and algorithmic indicators serve strictly as technological research tools and computational decision-support systems. Nothing contained herein constitutes personal financial advisory, investment solicitation, or guaranteed returns.'}
              </p>
              <p className="text-white/60 text-xs">
                {lang === 'vi'
                  ? '2. MIỄN TRỪ TRÁCH NHIỆM SỰ CỐ BÊN THỨ BA: Nền tảng không chịu trách nhiệm đối với các thiệt hại phát sinh do: (a) Sự cố ngắt kết nối mạng internet hoặc đứt cáp viễn thông của người dùng; (b) Lỗi máy chủ máy chủ của nhà môi giới (Broker Server Outage); (c) Hiện tượng trượt giá bất khả kháng (Negative Slippage) trong các sự kiện vĩ mô; (d) Người dùng vi phạm quy tắc rút vốn của các công ty cấp quỹ (Prop Firms) do không tuân thủ cài đặt quản lý vốn.'
                  : '2. THIRD-PARTY EXCLUSIONS: The platform disclaims liability for damages resulting from: (a) User ISP or hardware connectivity drops; (b) Brokerage API downtime; (c) Adverse slippage during volatile macroeconomic news; (d) Prop firm rule disqualification caused by user risk overrides.'}
              </p>
            </section>
          )}

          {/* Clause 7: Governing Law & Dispute Resolution */}
          {(activeTab === 'ALL' || activeTab === 'ARBITRATION') && (
            <section className="space-y-3 bg-[#12151D] p-4 rounded-xl border border-white/5">
              <div className="flex items-center gap-2 text-white font-mono font-bold text-xs sm:text-sm">
                <Scale className="w-4 h-4 text-[#00FF88]" />
                <span>
                  {lang === 'vi'
                    ? 'ĐIỀU 7: LUẬT ĐIỀU CHỈNH & GIẢI QUYẾT TRANH CHẤP TRỌNG TÀI'
                    : 'SECTION 7: GOVERNING LAW & INTERNATIONAL ARBITRATION'}
                </span>
              </div>
              <p>
                {lang === 'vi'
                  ? 'Thỏa thuận này được điều chỉnh và giải thích theo các nguyên tắc luật thương mại quốc tế và quy chế trọng tài thương mại quốc tế (UNCITRAL / ICC Arbitration Rules). Mọi tranh chấp nếu không thể giải quyết thông qua thương lượng hòa giải thiện chí trong vòng ba mươi (30) ngày sẽ được chuyển tới Trung tâm Trọng tài Quốc tế có thẩm quyền giải quyết bằng phán quyết chung thẩm có giá trị ràng buộc.'
                  : 'This Agreement shall be governed by and construed in accordance with international commercial law standards and UNCITRAL / ICC Arbitration Rules. Any dispute arising out of or in connection with this agreement shall be settled through amicable negotiation within thirty (30) days or submitted to binding international arbitration.'}
              </p>
            </section>
          )}

          {/* Electronic Acceptance Notice */}
          <div className="p-3.5 bg-black/50 rounded-xl border border-[#00FF88]/25 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#00FF88] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <span className="font-bold text-white block">
                {lang === 'vi' ? 'XÁC NHẬN CHẤP THUẬN ĐIỆN TỬ RÀNG BUỘC PHÁP LÝ' : 'ELECTRONIC SIGNATURE & BINDING ACCEPTANCE'}
              </span>
              <p className="text-white/60">
                {lang === 'vi'
                  ? 'Bằng việc đăng nhập tài khoản Google, kích hoạt bản quyền gói VIP hoặc sử dụng tính năng Auto Trading, bạn xác nhận rằng bạn đã trên 18 tuổi, có đầy đủ năng lực hành vi dân sự, đã đọc kỹ, hiểu rõ và tự nguyện chấp thuận toàn bộ các điều khoản nêu trên.'
                  : 'By authenticating via Google, activating VIP license, or engaging automated trade execution, you certify that you are at least 18 years old, possess full legal capacity, and explicitly accept all terms and risk disclosures.'}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Footer & Acceptance Controls */}
        <div className="p-4 sm:p-5 border-t border-white/10 bg-[#11141A]/95 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {/* Checkbox confirmation */}
          <label className="flex items-center gap-2.5 text-xs text-white/90 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acceptedCheckbox}
              onChange={e => setAcceptedCheckbox(e.target.checked)}
              className="w-4 h-4 rounded border-white/20 text-[#00FF88] focus:ring-[#00FF88] accent-[#00FF88] cursor-pointer"
            />
            <span>
              {lang === 'vi'
                ? 'Tôi đã đọc, hiểu rõ toàn bộ cảnh báo rủi ro tài chính và đồng ý điều khoản dịch vụ'
                : 'I have read, understood all risk disclosures and agree to the institutional Terms of Service'}
            </span>
          </label>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={() => setIsTermsModalOpen(false)}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-xs font-bold transition-all cursor-pointer"
            >
              {lang === 'vi' ? 'Đóng Lại' : 'Close'}
            </button>

            <button
              onClick={handleAccept}
              disabled={!acceptedCheckbox}
              className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                acceptedCheckbox
                  ? 'bg-gradient-to-r from-[#00FF88] to-emerald-400 text-black shadow-[0_0_20px_rgba(0,255,136,0.3)] hover:opacity-95'
                  : 'bg-white/10 text-white/40 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Xác Nhận & Đồng Ý' : 'Accept & Proceed'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
