import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  Share,
  PlusSquare,
  Monitor,
  Apple,
  Globe,
  Sparkles,
  Zap,
  ShieldCheck,
  QrCode,
  Copy,
  Check,
  X,
  ExternalLink,
  ChevronRight,
  Cpu,
  Layers,
  Bell,
  WifiOff,
  Maximize2,
} from 'lucide-react';

interface GlobalAppInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PlatformType = 'auto' | 'ios' | 'android' | 'windows' | 'macos';

export const GlobalAppInstallModal: React.FC<GlobalAppInstallModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformType>('auto');
  const [detectedPlatform, setDetectedPlatform] = useState<string>('browser');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [installSuccess, setInstallSuccess] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [showQrCode, setShowQrCode] = useState<boolean>(false);

  // Detect platform and check PWA standalone mode
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = navigator.userAgent || '';
    let platform = 'windows';

    if (/iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream) {
      platform = 'ios';
    } else if (/android/i.test(ua)) {
      platform = 'android';
    } else if (/Macintosh|Mac OS X/i.test(ua)) {
      platform = 'macos';
    } else if (/Windows/i.test(ua)) {
      platform = 'windows';
    } else if (/Linux/i.test(ua)) {
      platform = 'linux';
    }

    setDetectedPlatform(platform);

    // Check if already installed & running in standalone mode
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    setIsInstalled(isStandalone);

    // Capture native PWA install prompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallSuccess(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (!isOpen) return null;

  const currentActivePlatform: PlatformType =
    selectedPlatform === 'auto'
      ? (detectedPlatform as PlatformType) || 'android'
      : selectedPlatform;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : 'https://forexai.terminal';

  const handle1ClickInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstallSuccess(true);
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      // If no native prompt available, switch to platform guide
      if (detectedPlatform === 'ios') {
        setSelectedPlatform('ios');
      } else if (detectedPlatform === 'android') {
        setSelectedPlatform('android');
      } else {
        setSelectedPlatform('windows');
      }
    }
  };

  const handleCopyInstallLink = () => {
    navigator.clipboard.writeText(appUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div
      id="global-app-install-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div
        id="global-app-install-modal-container"
        className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#0C0E12] border border-[#00FF88]/40 rounded-2xl sm:rounded-3xl shadow-[0_0_50px_rgba(0,255,136,0.2)] text-[#E4E3E0] font-sans flex flex-col"
      >
        {/* Top Glowing Header Bar */}
        <div className="sticky top-0 z-20 bg-[#0C0E12]/95 backdrop-blur-md px-4 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-cyan-500/20 border border-[#00FF88]/40 text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.3)]">
              <Smartphone className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white font-mono uppercase tracking-wide">
                  Cài Đặt App Toàn Cầu
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 text-[9px] font-mono font-bold tracking-wider uppercase">
                  PWA 120Hz NATIVE
                </span>
              </div>
              <p className="text-xs text-white/60 font-sans mt-0.5">
                ForexAI™ Quantum Terminal • Chạy trực tiếp mượt mà trên iOS, Android, Windows & macOS
              </p>
            </div>
          </div>

          <button
            id="close-app-install-modal-btn"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* 1. Hero 1-Click Action & Status Card */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#12161F] via-[#0F1218] to-[#0A0D12] border border-[#00FF88]/30 p-4 sm:p-6 shadow-xl">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono font-bold">
                    <Cpu className="w-3 h-3 text-cyan-400" />
                    <span>HỆ ĐIỀU HÀNH ĐÃ NHẬN DIỆN: {detectedPlatform.toUpperCase()}</span>
                  </span>
                  {isInstalled && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 text-[10px] font-mono font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>ĐÃ CÀI ĐẶT TRÊN MÁY</span>
                    </span>
                  )}
                </div>

                <h3 className="text-base sm:text-xl font-bold text-white leading-snug">
                  Trải nghiệm Giao dịch Thể chế Toàn Màn Hình Không Trễ
                </h3>
                <p className="text-xs sm:text-sm text-white/70 font-sans leading-relaxed">
                  Cài đặt trực tiếp lên màn hình chính. Tối ưu hóa 120 FPS, không bị che bởi thanh địa chỉ trình duyệt, lưu trữ dữ liệu an toàn và nhận thông báo tín hiệu tức thì.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto shrink-0">
                {isInstalled ? (
                  <div className="px-5 py-3 rounded-xl bg-[#00FF88]/20 border border-[#00FF88]/50 text-[#00FF88] font-mono text-xs font-black flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,255,136,0.2)]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ỨNG DỤNG ĐANG CHẠY NATIVE</span>
                  </div>
                ) : (
                  <button
                    id="trigger-1click-install-btn"
                    onClick={handle1ClickInstall}
                    className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 hover:from-[#00FF88]/90 hover:to-cyan-400/90 text-black font-mono font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_22px_rgba(0,255,136,0.4)] active:scale-95 cursor-pointer flex items-center justify-center gap-2 group"
                  >
                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform" />
                    <span>CÀI ĐẶT NGAY (1-CLICK)</span>
                  </button>
                )}

                <button
                  onClick={() => setShowQrCode(!showQrCode)}
                  className="px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Quét mã QR để cài đặt trên thiết bị di động khác"
                >
                  <QrCode className="w-4 h-4 text-[#00FF88]" />
                  <span>MÃ QR</span>
                </button>
              </div>
            </div>

            {/* QR Code expansion */}
            {showQrCode && (
              <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center gap-4 bg-black/40 p-4 rounded-xl">
                <div className="p-2 bg-white rounded-xl shadow-lg shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(appUrl)}`}
                    alt="QR Code Install ForexAI"
                    className="w-28 h-28"
                  />
                </div>
                <div className="space-y-2 text-center sm:text-left flex-1">
                  <div className="text-xs font-bold text-white font-mono">
                    QUÉT CAMERA TRÊN IPHONE HOẶC ANDROID
                  </div>
                  <p className="text-xs text-white/60 font-sans">
                    Dùng camera điện thoại của bạn quét mã này để mở và cài đặt ForexAI™ Terminal ngay lập tức.
                  </p>
                  <div className="flex items-center gap-2 max-w-md">
                    <input
                      type="text"
                      readOnly
                      value={appUrl}
                      className="flex-1 bg-[#11141A] border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] text-white font-mono select-all outline-none"
                    />
                    <button
                      onClick={handleCopyInstallLink}
                      className="px-3 py-1.5 rounded-lg bg-[#00FF88] text-black text-[11px] font-mono font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'ĐÃ COPY' : 'COPY'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Platform Filter Tabs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-mono text-white/50 uppercase tracking-wider">
                HƯỚNG DẪN CHI TIẾT THEO TỪNG THIẾT BỊ:
              </span>
              <span className="text-[11px] font-mono text-[#00FF88]">
                100% Không Cần Tải File APK Nặng
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'ios', label: 'iPhone / iPad', icon: Apple, badge: 'iOS Safari' },
                { id: 'android', label: 'Android Phone', icon: Smartphone, badge: 'Chrome / Sam' },
                { id: 'windows', label: 'Windows PC', icon: Monitor, badge: 'Edge / Chrome' },
                { id: 'macos', label: 'macOS Apple', icon: Apple, badge: 'Safari / Chrome' },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = currentActivePlatform === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSelectedPlatform(tab.id as PlatformType)}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                      isActive
                        ? 'bg-[#00FF88]/10 border-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.15)] text-white'
                        : 'bg-[#12141A] border-white/5 hover:border-white/20 text-white/60 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-[#00FF88]' : 'text-white/40'}`} />
                      <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-white/5 font-bold">
                        {tab.badge}
                      </span>
                    </div>
                    <div className="text-xs font-bold font-mono">{tab.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Interactive Platform Specific Step-by-Step Visual Guides */}
          <div className="bg-[#12151B] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
            {/* iOS GUIDELINES */}
            {currentActivePlatform === 'ios' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    <Apple className="w-4 h-4 text-[#00FF88]" />
                    <span>CÀI ĐẶT TRÊN IPHONE & IPAD (TRÌNH DUYỆT SAFARI)</span>
                  </h4>
                  <span className="text-[10px] font-mono text-cyan-400 bg-cyan-400/10 px-2 py-0.5 rounded-full border border-cyan-400/30">
                    Khuyến nghị Safari
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs">
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">1</span>
                      <span>Mở Safari & Bấm Share</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Mở link terminal trong trình duyệt <strong>Safari</strong>, sau đó nhấn vào biểu tượng <strong>Chia sẻ (Nút Share)</strong> ở thanh công cụ dưới cùng.
                    </p>
                    <div className="p-2 rounded-lg bg-white/5 flex items-center justify-center gap-1 text-[#00FF88] font-mono text-[11px]">
                      <Share className="w-3.5 h-3.5" />
                      <span>Biểu tượng Share [↑]</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">2</span>
                      <span>Thêm Vào MH Chính</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Cuộn xuống danh sách tùy chọn và chọn <strong>"Thêm vào Màn hình chính"</strong> (hoặc <em>"Add to Home Screen"</em>).
                    </p>
                    <div className="p-2 rounded-lg bg-white/5 flex items-center justify-center gap-1 text-white font-mono text-[11px]">
                      <PlusSquare className="w-3.5 h-3.5 text-cyan-400" />
                      <span>"Add to Home Screen"</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">3</span>
                      <span>Nhấn "Thêm" (Add)</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhấn <strong>"Thêm" (Add)</strong> ở góc trên bên phải. Icon ForexAI™ sẽ xuất hiện trên màn hình chính như một ứng dụng Native độc lập.
                    </p>
                    <div className="p-2 rounded-lg bg-[#00FF88]/10 text-[#00FF88] flex items-center justify-center gap-1 font-mono text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Khởi chạy 120 FPS</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ANDROID GUIDELINES */}
            {currentActivePlatform === 'android' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#00FF88]" />
                    <span>CÀI ĐẶT TRÊN ANDROID (CHROME / SAMSUNG INTERNET / BRAVE)</span>
                  </h4>
                  <span className="text-[10px] font-mono text-[#00FF88] bg-[#00FF88]/10 px-2 py-0.5 rounded-full border border-[#00FF88]/30">
                    Cài đặt 1-Chạm Siêu Nhanh
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs">
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">1</span>
                      <span>Bấm Cài Đặt 1-Click</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Bấm nút <strong>"CÀI ĐẶT NGAY (1-CLICK)"</strong> ở trên. Trình duyệt Chrome sẽ tự động hiển thị popup xác nhận cài đặt.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">2</span>
                      <span>Xác Nhận Cài Đặt</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhấn nút <strong>"Cài đặt" (Install)</strong> trong hộp thoại thông báo. Ứng dụng sẽ được tạo trong menu ứng dụng và màn hình chính.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">3</span>
                      <span>Hoặc Qua Menu 3 Chấm</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nếu không thấy popup: Nhấn vào <strong>Menu (⋮)</strong> góc trên bên phải Chrome &gt; chọn <strong>"Cài đặt ứng dụng"</strong> hoặc <strong>"Thêm vào Màn hình chính"</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* WINDOWS PC GUIDELINES */}
            {currentActivePlatform === 'windows' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-[#00FF88]" />
                    <span>CÀI ĐẶT TRÊN WINDOWS PC / LAPTOP (CHROME / EDGE)</span>
                  </h4>
                  <span className="text-[10px] font-mono text-cyan-400 bg-cyan-400/10 px-2 py-0.5 rounded-full border border-cyan-400/30">
                    Desktop Native PWA
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs">
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">1</span>
                      <span>Biểu Tượng Cài Đặt URL</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhìn vào góc phải thanh nhập địa chỉ URL của trình duyệt Chrome/Edge, nhấp vào biểu tượng <strong>Cài đặt [⊕]</strong>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">2</span>
                      <span>Nhấp "Cài Đặt" (Install)</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhấp <strong>"Cài đặt"</strong> trong hộp thoại thông báo. Ứng dụng sẽ mở trong một cửa sổ độc lập như phần mềm Desktop.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">3</span>
                      <span>Ghim Vào Taskbar</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhấp chuột phải vào biểu tượng ForexAI dưới thanh Taskbar và chọn <strong>"Pin to taskbar"</strong> để mở nhanh mọi lúc.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* macOS GUIDELINES */}
            {currentActivePlatform === 'macos' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                    <Apple className="w-4 h-4 text-[#00FF88]" />
                    <span>CÀI ĐẶT TRÊN macOS (SAFARI / CHROME / APPLE SILICON M1-M4)</span>
                  </h4>
                  <span className="text-[10px] font-mono text-[#00FF88] bg-[#00FF88]/10 px-2 py-0.5 rounded-full border border-[#00FF88]/30">
                    Tối Ưu Dock & Spotlight
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans text-xs">
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">1</span>
                      <span>Trên Safari macOS Sonoma</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Trên menu Safari, nhấp <strong>File (Tệp)</strong> &gt; chọn <strong>"Add to Dock..." (Thêm vào Dock)</strong>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">2</span>
                      <span>Trên Chrome macOS</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Nhấp vào biểu tượng <strong>Cài đặt [⊕]</strong> trên thanh địa chỉ URL của Chrome &gt; chọn <strong>"Install ForexAI"</strong>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 space-y-2">
                    <div className="flex items-center gap-2 text-white font-bold font-mono">
                      <span className="w-5 h-5 rounded-full bg-[#00FF88]/20 text-[#00FF88] flex items-center justify-center text-xs">3</span>
                      <span>Chạy Full Retina 120Hz</span>
                    </div>
                    <p className="text-white/60 leading-relaxed">
                      Chạy độc lập mượt mà, hỗ trợ tìm kiếm Spotlight và phím tắt chuyển app Cmd+Tab tức thì.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Superior Benefits Grid: Browser vs Installed App */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold font-mono text-white/50 uppercase tracking-wider">
              LỢI THẾ VƯỢT TRỘI KHI SỬ DỤNG PHIÊN BẢN CÀI ĐẶT:
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
              <div className="p-3 rounded-xl bg-[#12141A] border border-white/5 space-y-1">
                <div className="flex items-center gap-1.5 text-[#00FF88] font-bold text-[11px]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>ĐỘ TRỄ &lt; 0.5MS</span>
                </div>
                <p className="text-[10px] text-white/60 font-sans">
                  Không bị ngốn RAM hay phân mảnh bởi các tiện ích mở rộng của trình duyệt.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#12141A] border border-white/5 space-y-1">
                <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px]">
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>TOÀN MÀN HÌNH ECN</span>
                </div>
                <p className="text-[10px] text-white/60 font-sans">
                  Tận dụng 100% diện tích màn hình để phân tích biểu đồ và Sổ lệnh DOM.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#12141A] border border-white/5 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 font-bold text-[11px]">
                  <Bell className="w-3.5 h-3.5" />
                  <span>PUSH THÔNG BÁO VIP</span>
                </div>
                <p className="text-[10px] text-white/60 font-sans">
                  Nhận chuông báo khớp lệnh và cảnh báo SL/TP ngay cả khi tắt màn hình.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#12141A] border border-white/5 space-y-1">
                <div className="flex items-center gap-1.5 text-purple-400 font-bold text-[11px]">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>OFFLINE DATA VAULT</span>
                </div>
                <p className="text-[10px] text-white/60 font-sans">
                  Bộ nhớ đệm 3 lớp tự động lưu dữ liệu, bảo toàn an toàn khi mất mạng.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0A0C10] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2 text-white/60 text-[11px]">
            <span className="w-2 h-2 rounded-full bg-[#00FF88] animate-ping" />
            <span>ForexAI™ Progressive Web App v3.7 • Mã hóa SHA-256 Quân Đội</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={handleCopyInstallLink}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#00FF88]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'ĐÃ COPY LINK' : 'COPY LINK CÀI ĐẶT'}</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-[#00FF88] hover:bg-[#00FF88]/90 text-black font-bold text-xs font-mono cursor-pointer shadow-[0_0_10px_rgba(0,255,136,0.2)]"
            >
              HOÀN TẤT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
