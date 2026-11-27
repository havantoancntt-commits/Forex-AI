import React from 'react';
import { useTrading } from '../../context/TradingContext';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import {
  ShieldAlert,
  Zap,
  Activity,
  Cpu,
  Server,
  AlertTriangle,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  HelpCircle,
  Search,
  Radio,
  GraduationCap,
  User,
  CreditCard,
  DollarSign,
  Wallet,
  Crown,
  Scale,
  FileText,
  Globe,
  ChevronDown,
  Cloud,
  ShieldCheck,
  Share2,
  Smartphone,
  Download,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, getLanguageInfo } from '../../i18n/languages';

interface HeaderProps {
  onOpenCommandPalette?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenCommandPalette }) => {
  const {
    language,
    setLanguage,
    isLanguageModalOpen,
    setIsLanguageModalOpen,
    isDataVaultModalOpen,
    setIsDataVaultModalOpen,
    isGlobalShareModalOpen,
    setIsGlobalShareModalOpen,
    isAppInstallModalOpen,
    setIsAppInstallModalOpen,
    backupStatus,
    t,
    systemHealth,
    riskSettings,
    accountMode,
    marketSessions,
    setIsMarketClockModalOpen,
    setIsEmergencyModalOpen,
    setIsOnboardingOpen,
    setIsDiagnosticsModalOpen,
    pwaLifecycle,
    theme,
    toggleTheme,
    audioAlertsEnabled,
    setAudioAlertsEnabled,
  } = useTrading();

  const [isQuickLangMenuOpen, setIsQuickLangMenuOpen] = React.useState(false);
  const currentLangInfo = getLanguageInfo(language);

  const { user, setIsAuthModalOpen, setIsPaymentModalOpen, setIsAdminPaymentModalOpen, setIsTermsModalOpen } = useAuthAndPayment();

  return (
    <header
      id="terminal-header"
      className="sticky top-0 z-40 bg-[#0A0B0D]/95 backdrop-blur-xl border-b border-white/[0.08] text-[#E4E3E0] px-2 sm:px-4 md:px-5 py-1.5 sm:py-2 transition-all shadow-[0_4px_20px_rgba(0,0,0,0.6)] w-full max-w-full"
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-3 max-w-7xl mx-auto w-full">
        {/* Left: Brand & Live Indicator */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Live Market & Session Badge - Interactive Radar Trigger */}
          <button
            onClick={() => setIsMarketClockModalOpen(true)}
            id="header-market-radar-trigger"
            className={`flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full border transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-md ${
              marketSessions?.isMarketOpen
                ? marketSessions?.isLondonNewYorkOverlap
                  ? 'bg-[#00FF88]/20 border-[#00FF88]/50 text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.3)] animate-pulse'
                  : 'bg-[#00FF88]/10 border-[#00FF88]/25 text-[#00FF88] hover:bg-[#00FF88]/20 hover:border-[#00FF88]/40 shadow-[0_0_12px_rgba(0,255,136,0.15)]'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400 hover:bg-amber-500/25'
            }`}
            title="Nhấp để xem Radar phiên giao dịch & đếm ngược toàn cầu"
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  marketSessions?.isMarketOpen ? 'bg-[#00FF88]' : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  marketSessions?.isMarketOpen ? 'bg-[#00FF88] shadow-[0_0_6px_#00FF88]' : 'bg-amber-400'
                }`}
              />
            </span>
            <span className="text-[9.5px] font-bold tracking-wider uppercase font-mono hidden sm:inline">
              {marketSessions?.isMarketOpen
                ? marketSessions?.isLondonNewYorkOverlap
                  ? 'OVERLAP LIVE'
                  : (marketSessions?.activeSessionName || t.common.marketLive)
                : 'WEEKEND CLOSED'}
            </span>
            <span className="text-[8.5px] font-black tracking-widest uppercase font-mono sm:hidden">
              {marketSessions?.isMarketOpen ? 'LIVE' : 'CLOSED'}
            </span>
          </button>

          {/* Logo */}
          <div className="flex items-center gap-1 sm:gap-1.5 font-mono whitespace-nowrap shrink-0">
            <div className="flex items-center gap-1 bg-gradient-to-r from-white/10 to-transparent px-1.5 sm:px-2 py-0.5 rounded-md border border-white/5">
              <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#00FF88] fill-[#00FF88] drop-shadow-[0_0_6px_#00FF88]" />
              <span className="font-black text-xs sm:text-sm tracking-tight text-white">
                Forex<span className="text-[#00FF88]">AI</span>
              </span>
            </div>
            
            {/* Prof.TOAN Badge */}
            <div className="hidden md:flex items-center gap-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-[#00FF88]/15 to-[#00D4FF]/10 border border-[#00FF88]/30 text-[#00FF88] text-[9px] font-bold tracking-wider uppercase">
              <GraduationCap className="w-3 h-3 text-[#00FF88]" />
              <span>Prof.TOAN</span>
            </div>

            <span className="text-[9px] uppercase font-mono font-bold px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-white/50 hidden lg:inline">
              {t.common.terminalVersion}
            </span>
          </div>

          {/* Real-Time Transport / Latency & Diagnostics Trigger */}
          <button
            type="button"
            id="header-diagnostics-btn"
            onClick={() => setIsDiagnosticsModalOpen(true)}
            className="hidden lg:flex items-center gap-1.5 text-[10px] text-white/60 font-mono bg-[#16171A] hover:bg-white/10 px-2 py-0.5 rounded-md border border-white/10 whitespace-nowrap cursor-pointer transition-all"
            title="Open System Truth & Diagnostics"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !pwaLifecycle.isOnline
                  ? 'bg-[#FF3B3B]'
                  : systemHealth.marketDataStatus === 'CONNECTED'
                  ? 'bg-[#00FF88]'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className={!pwaLifecycle.isOnline ? 'text-[#FF3B3B] font-bold' : 'text-[#00FF88] font-bold'}>
              {!pwaLifecycle.isOnline ? 'OFFLINE' : `${systemHealth.latencyMs}ms`}
            </span>
            <span className="text-white/30">•</span>
            <span className="text-white/75 font-bold">
              {!pwaLifecycle.isOnline
                ? 'NET DOWN'
                : systemHealth.transportKind === 'WEBSOCKET'
                ? 'WS LIVE'
                : systemHealth.transportKind === 'SSE'
                ? 'SSE'
                : 'SYNC'}
            </span>
          </button>
        </div>

        {/* Center: System Status Monitors */}
        <div className="hidden xl:flex items-center gap-2 font-mono text-[10px] whitespace-nowrap">
          {/* AI Engine Status */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#14161A] border border-white/5 text-[#E4E3E0] hover:border-white/15 transition-all">
            <Cpu className="w-3 h-3 text-[#00FF88]" />
            <span className="text-[9px] uppercase text-white/40">{t.common.aiEngine}:</span>
            <span className="text-[#00FF88] font-bold">
              {systemHealth.aiEngineStatus === 'ACTIVE' ? t.common.active : systemHealth.aiEngineStatus}
            </span>
          </div>

          {/* Broker Bridge Status (Truthful) */}
          <button
            type="button"
            onClick={() => setIsDiagnosticsModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#14161A] border border-white/5 text-[#E4E3E0] hover:border-white/15 transition-all cursor-pointer"
          >
            <Server
              className={`w-3 h-3 ${
                systemHealth.brokerStatus === 'CONNECTED'
                  ? 'text-[#00FF88]'
                  : systemHealth.brokerStatus === 'STANDBY'
                  ? 'text-amber-300'
                  : 'text-white/40'
              }`}
            />
            <span className="text-[9px] uppercase text-white/40">{t.common.broker}:</span>
            <span
              className={`font-bold ${
                systemHealth.brokerStatus === 'CONNECTED'
                  ? 'text-[#00FF88]'
                  : systemHealth.brokerStatus === 'STANDBY'
                  ? 'text-amber-300'
                  : 'text-white/50'
              }`}
            >
              {systemHealth.brokerStatus === 'CONNECTED' ? t.common.connected : systemHealth.brokerStatus}
            </span>
          </button>

          {/* Risk Guardian Status */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all ${
              riskSettings.isTradingHalted
                ? 'bg-[#FF3B3B]/15 border-[#FF3B3B]/50 text-[#FF3B3B] animate-pulse shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                : 'bg-[#14161A] border-white/5 text-[#E4E3E0] hover:border-white/15'
            }`}
          >
            <Activity className={`w-3 h-3 ${riskSettings.isTradingHalted ? 'text-[#FF3B3B]' : 'text-[#00FF88]'}`} />
            <span className="text-[9px] uppercase text-white/40">{t.common.riskGuard}:</span>
            <span className={riskSettings.isTradingHalted ? 'text-[#FF3B3B] font-bold' : 'text-[#00FF88] font-bold'}>
              {riskSettings.isTradingHalted ? t.common.halted : t.common.active}
            </span>
          </div>
        </div>

        {/* Right: Quick Search, Language, Mode, Audio, Theme, Kill Switch with Responsive Horizontal Scroll */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 overflow-x-auto scrollbar-none py-0.5 max-w-[calc(100vw-135px)] sm:max-w-none">
          {/* Quick Search ⌘K Button (Desktop / Tablet) */}
          {onOpenCommandPalette && (
            <button
              id="header-search-btn"
              onClick={onOpenCommandPalette}
              className="hidden sm:flex p-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/70 hover:text-white transition-all items-center gap-1.5 text-xs font-mono group shadow-xs shrink-0"
              title="Search commands or currency pairs (Cmd+K)"
            >
              <Search className="w-3.5 h-3.5 text-[#00FF88] group-hover:scale-110 transition-transform" />
              <span className="hidden md:inline text-[10px] text-white/50 group-hover:text-white/80">
                {language === 'vi' ? 'Tìm' : 'Search'}
              </span>
              <kbd className="hidden md:inline-block px-1 py-0.2 text-[9px] bg-white/5 border border-white/10 rounded text-white/40 font-mono">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Precision Language Segmented Switcher */}
          <div
            id="language-switcher-pill"
            className="flex items-center bg-[#121417] border border-white/10 rounded-lg p-0.5 font-mono text-[8.5px] sm:text-[10px] shadow-inner shrink-0"
            title="Chuyển đổi ngôn ngữ / Switch Language"
          >
            <button
              id="lang-vi-btn"
              onClick={() => setLanguage('vi')}
              className={`flex items-center gap-0.5 px-1 sm:px-2 py-0.5 sm:py-1 rounded-md transition-all font-bold whitespace-nowrap cursor-pointer ${
                language === 'vi'
                  ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_8px_rgba(0,255,136,0.35)]'
                  : 'text-white/40 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="text-[9.5px] sm:text-[11px]">🇻🇳</span>
              <span className="hidden xs:inline text-[8.5px] sm:text-[10px]">VI</span>
            </button>
            <button
              id="lang-en-btn"
              onClick={() => setLanguage('en')}
              className={`flex items-center gap-0.5 px-1 sm:px-2 py-0.5 sm:py-1 rounded-md transition-all font-bold whitespace-nowrap cursor-pointer ${
                language === 'en'
                  ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_8px_rgba(0,255,136,0.35)]'
                  : 'text-white/40 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="text-[9.5px] sm:text-[11px]">🇬🇧</span>
              <span className="hidden xs:inline text-[8.5px] sm:text-[10px]">EN</span>
            </button>
          </div>

          {/* Global App Install & PWA Hub Button (Cài Đặt App Toàn Cầu) */}
          <button
            id="header-app-install-btn"
            onClick={() => setIsAppInstallModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#00FF88]/20 via-cyan-500/15 to-transparent border border-[#00FF88]/40 hover:border-[#00FF88] text-[#00FF88] font-mono text-[9px] sm:text-[10px] font-bold transition-all shadow-[0_0_12px_rgba(0,255,136,0.25)] shrink-0 cursor-pointer group whitespace-nowrap"
            title="Cài Đặt App Toàn Cầu • 100% Native PWA 120Hz (iOS, Android, Windows, Mac)"
          >
            <Smartphone className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#00FF88] group-hover:scale-110 transition-transform shrink-0" />
            <span className="hidden md:inline">CÀI ĐẶT APP TOÀN CẦU</span>
            <span className="md:hidden">CÀI APP</span>
            <span className="px-1 py-0.2 rounded bg-[#00FF88] text-black text-[7.5px] sm:text-[8px] font-black uppercase tracking-wider">
              PWA
            </span>
          </button>

          {/* Cloud Data Vault Anti-Loss Button */}
          <button
            id="header-data-vault-btn"
            onClick={() => setIsDataVaultModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-500/15 via-blue-500/10 to-transparent border border-cyan-500/30 hover:border-cyan-400 text-cyan-300 font-mono text-[9px] sm:text-[10px] font-bold transition-all shadow-[0_0_10px_rgba(6,182,212,0.15)] shrink-0 cursor-pointer group whitespace-nowrap"
            title="Kho Dữ Liệu Đám Mây & Chống Mất Dữ Liệu Khách Hàng (100% Synced)"
          >
            <Cloud className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400 group-hover:scale-110 transition-transform shrink-0" />
            <span className="hidden md:inline">DATA VAULT</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
          </button>

          {/* USDT Payment & VIP Activation Trigger */}
          <button
            id="header-usdt-payment-btn"
            onClick={() => setIsPaymentModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#00FF88]/20 to-emerald-500/10 border border-[#00FF88]/50 hover:border-[#00FF88] text-[#00FF88] font-mono text-[9px] sm:text-[10px] font-bold transition-all shadow-[0_0_12px_rgba(0,255,136,0.2)] shrink-0 cursor-pointer whitespace-nowrap"
            title="Thanh toán & Đối soát USDT Tự Động (TRC20 / BEP20 / ERC20)"
          >
            <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#00FF88] shrink-0" />
            <span className="hidden sm:inline">NÂNG CẤP VIP (USDT)</span>
            <span className="sm:hidden">VIP</span>
          </button>

          {/* Google Auth User Button */}
          <button
            id="header-google-auth-btn"
            onClick={() => setIsAuthModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-lg bg-[#16181F] hover:bg-white/10 border border-white/15 hover:border-[#00FF88]/40 text-white font-mono text-[9px] sm:text-[10px] font-bold transition-all shrink-0 cursor-pointer whitespace-nowrap"
            title={user ? `Đã đăng nhập: ${user.email} (VIP Active)` : 'Đăng nhập Google'}
          >
            {user ? (
              <>
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name || user.email || 'Trader'}
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full object-cover ring-1 ring-[#00FF88] shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00FF88] shrink-0" />
                )}
                <span className="hidden md:inline text-[10px] text-white/90 truncate max-w-[80px]">
                  {(user.name || (user as any).fullName || user.email?.split('@')[0] || 'Trader').split(' ')[0]}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-pulse shrink-0" />
              </>
            ) : (
              <>
                <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white/70 shrink-0" />
                <span className="hidden md:inline">ĐĂNG NHẬP</span>
              </>
            )}
          </button>

          {/* Account Mode Pill */}
          <div
            id="account-mode-pill"
            className={`px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg font-mono text-[8.5px] sm:text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 sm:gap-1.5 border whitespace-nowrap shrink-0 transition-all ${
              accountMode === 'live'
                ? 'bg-gradient-to-r from-[#FF3B3B]/25 to-[#FF3B3B]/10 text-[#FF3B3B] border-[#FF3B3B]/50 shadow-[0_0_12px_rgba(255,59,59,0.35)]'
                : 'bg-gradient-to-r from-[#00FF88]/20 to-[#00FF88]/5 text-[#00FF88] border-[#00FF88]/30 shadow-[0_0_10px_rgba(0,255,136,0.15)]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                accountMode === 'live'
                  ? 'bg-[#FF3B3B] animate-ping'
                  : 'bg-[#00FF88] shadow-[0_0_6px_#00FF88]'
              }`}
            ></span>
            <span>
              {accountMode === 'live'
                ? t.common.liveMode
                : accountMode === 'demo'
                ? t.common.demoMode
                : t.common.paperMode}
            </span>
          </div>

          {/* Audio Alert Toggle */}
          <button
            id="audio-toggle-btn"
            onClick={() => setAudioAlertsEnabled(!audioAlertsEnabled)}
            className="p-1 sm:p-1.5 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/60 hover:text-white transition-all shadow-xs shrink-0 cursor-pointer"
            title={audioAlertsEnabled ? 'Tắt âm thanh cảnh báo / Disable sound alerts' : 'Bật âm thanh cảnh báo / Enable sound alerts'}
          >
            {audioAlertsEnabled ? (
              <Volume2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#00FF88]" />
            ) : (
              <VolumeX className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white/30" />
            )}
          </button>

          {/* Smart Multi-Language Selector Trigger & Dropdown */}
          <div className="relative hidden md:block shrink-0">
            <button
              id="language-selector-header-btn"
              onClick={() => setIsLanguageModalOpen(true)}
              onContextMenu={e => {
                e.preventDefault();
                setIsQuickLangMenuOpen(!isQuickLangMenuOpen);
              }}
              className="px-2 py-1 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-[#00FF88]/40 text-white transition-all flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer group"
              title={`${t.common.selectLanguage} (6 Quốc Gia/Quản Hạt)`}
            >
              <span className="text-xs sm:text-sm leading-none">{currentLangInfo.flag}</span>
              <span className="text-[10px] font-mono font-bold text-white/90 group-hover:text-[#00FF88] uppercase tracking-wider">
                {currentLangInfo.code}
              </span>
              <Globe className="w-3 h-3 text-white/40 group-hover:text-[#00FF88] transition-colors" />
            </button>
          </div>

          {/* Terms of Service & Institutional Risk Disclosure Button */}
          <button
            id="terms-of-service-header-btn"
            onClick={() => setIsTermsModalOpen(true)}
            className="p-1.5 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-[#00FF88]/40 text-white/60 hover:text-[#00FF88] transition-all hidden md:flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
            title="Điều khoản dịch vụ & Tuyên bố rủi ro định chế (CFTC/ESMA)"
          >
            <Scale className="w-3.5 h-3.5" />
            <span className="text-[9.5px] font-mono font-bold hidden lg:inline">ĐIỀU KHOẢN</span>
          </button>

          {/* Help / Guide */}
          <button
            id="help-btn"
            onClick={() => setIsOnboardingOpen(true)}
            className="p-1.5 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/60 hover:text-white transition-all hidden sm:flex shadow-xs shrink-0 cursor-pointer"
            title={t.common.guide}
          >
            <HelpCircle className="w-3.5 h-3.5 text-white/70" />
          </button>

          {/* Theme Toggle */}
          <button
            id="theme-toggle-btn"
            onClick={toggleTheme}
            className="p-1 sm:p-1.5 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/60 hover:text-white transition-all hidden sm:flex shadow-xs shrink-0 cursor-pointer"
            title={t.common.toggleTheme}
          >
            {theme === 'dark' ? (
              <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#F27D26]" />
            ) : (
              <Moon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white/60" />
            )}
          </button>

          {/* Military-Grade Emergency Kill Switch Button */}
          <button
            id="emergency-stop-header-btn"
            onClick={() => setIsEmergencyModalOpen(true)}
            className={`px-1.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[8.5px] sm:text-[10px] font-black uppercase tracking-tight transition-all active:scale-95 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 font-mono border cursor-pointer ${
              riskSettings.isTradingHalted
                ? 'bg-[#16171A] text-[#FF3B3B] border-[#FF3B3B] animate-pulse shadow-[0_0_12px_rgba(255,59,59,0.5)]'
                : 'bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:from-[#FF4D4D] hover:to-[#E53935] text-white border-[#FF3B3B]/40 shadow-[0_0_14px_rgba(255,59,59,0.45)]'
            }`}
            title="Khóa an toàn khẩn cấp toàn hệ thống / Global Emergency Stop"
          >
            <ShieldAlert className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white animate-bounce shrink-0" />
            <span className="hidden xs:inline">{t.common.killSwitch}</span>
            <span className="xs:hidden">STOP</span>
          </button>
        </div>
      </div>

      {/* Global Risk Halt Banner if Activated */}
      {riskSettings.isTradingHalted && (
        <div
          id="risk-halt-banner"
          className="mt-2 bg-[#FF3B3B]/15 border border-[#FF3B3B]/50 text-[#FF3B3B] px-3.5 py-1.5 rounded-lg text-xs flex items-center justify-between font-mono animate-in fade-in shadow-[0_0_12px_rgba(255,59,59,0.2)]"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <AlertTriangle className="w-4 h-4 text-[#FF3B3B] shrink-0 animate-bounce" />
            <span className="truncate">
              <strong>{t.common.tradingHaltedAlert}</strong> {riskSettings.haltReason || ''}
            </span>
          </div>
          <button
            onClick={() => setIsEmergencyModalOpen(true)}
            className="text-[11px] font-bold text-white hover:text-[#00FF88] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 transition-all shrink-0 ml-2"
          >
            {t.common.manage} →
          </button>
        </div>
      )}

      {/* Offline Network Recovery Notice */}
      {!pwaLifecycle.isOnline && (
        <div
          id="pwa-offline-banner"
          className="mt-2 bg-amber-500/15 border border-amber-400/40 text-amber-200 px-3.5 py-1.5 rounded-lg text-xs flex items-center justify-between font-mono"
        >
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Chế độ ngoại tuyến (Offline) — Đã tạm khóa gửi lệnh mới, dữ liệu đang được bảo vệ cục bộ.
            </span>
          </div>
        </div>
      )}

      {/* Non-Disruptive Service Worker Update Prompt */}
      {pwaLifecycle.needRefresh && (
        <div
          id="pwa-update-banner"
          className="mt-2 bg-[#00FF88]/10 border border-[#00FF88]/40 text-[#00FF88] px-3.5 py-1.5 rounded-lg text-xs flex items-center justify-between font-mono"
        >
          <div className="flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Phiên bản PWA mới sẵn sàng (v{pwaLifecycle.pwaVersion}).</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => pwaLifecycle.applyUpdate()}
              className="px-2.5 py-0.5 rounded bg-[#00FF88] text-[#0A0B0D] font-black text-[10px] uppercase cursor-pointer"
            >
              Cập nhật
            </button>
            <button
              type="button"
              onClick={() => pwaLifecycle.dismissUpdate()}
              className="px-2 py-0.5 rounded bg-white/10 text-white/70 hover:text-white text-[10px] cursor-pointer"
            >
              Để sau
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
