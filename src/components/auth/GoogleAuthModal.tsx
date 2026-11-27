import React, { useState } from 'react';
import { useAuthAndPayment } from '../../context/AuthAndPaymentContext';
import { VipCountdownCard } from '../common/VipCountdownCard';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Lock,
  UserCheck,
  ArrowRight,
  Zap,
  Sparkles,
  Crown,
  Database,
  Calendar,
  LogOut,
} from 'lucide-react';

export const GoogleAuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    loginWithGoogle,
    user,
    logout,
    isVip,
    setIsPaymentModalOpen,
    setIsTermsModalOpen,
  } = useAuthAndPayment();
  const [isLoading, setIsLoading] = useState(false);

  if (!isAuthModalOpen) return null;

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    await new Promise(r => setTimeout(r, 600));
    await loginWithGoogle();
    setIsLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="relative w-full max-w-lg bg-[#0D0F14] border border-[#00FF88]/30 rounded-2xl p-5 sm:p-6 shadow-[0_0_60px_rgba(0,255,136,0.15)] overflow-hidden font-mono my-auto">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-56 h-56 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-56 h-56 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={() => setIsAuthModalOpen(false)}
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {user ? (
          // Logged in state
          <div className="space-y-4 pt-1">
            {/* User Profile Header */}
            <div className="flex items-center gap-3.5 pb-2 border-b border-white/10">
              <div className="relative">
                <div className="w-14 h-14 rounded-full ring-2 ring-[#00FF88] p-0.5 bg-[#14171F] flex items-center justify-center overflow-hidden">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name || user.email || 'Trader'}
                      className="w-full h-full rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-lg font-bold text-[#00FF88]">
                      {(user.name || (user as any).fullName || user.email || 'T').charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                {isVip && (
                  <div className="absolute -bottom-1 -right-1 bg-[#00FF88] text-black p-0.5 rounded-full ring-2 ring-[#0D0F14]">
                    <Crown className="w-3.5 h-3.5 fill-black" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white truncate">
                    {user.name || (user as any).fullName || user.email?.split('@')[0] || 'Trader'}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88] text-[9px] font-bold shrink-0">
                    {isVip ? 'VIP QUANTUM' : 'THÀNH VIÊN FREE'}
                  </span>
                </div>
                <p className="text-xs text-white/50 truncate font-sans">{user.email}</p>
                <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 mt-0.5">
                  <Database className="w-3 h-3" />
                  <span>PostgreSQL Cloud Synced & Secured</span>
                </div>
              </div>
            </div>

            {/* Futuristic VIP Countdown Module */}
            <VipCountdownCard
              onRenewClick={() => {
                setIsAuthModalOpen(false);
                setIsPaymentModalOpen(true);
              }}
            />

            {/* Account Details Specs */}
            <div className="bg-[#14171F] p-3 rounded-xl border border-white/5 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-white/40">Gói Giấy Phép Sử Dụng:</span>
                <span className="text-[#00FF88] font-bold flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  <span>{user.plan === 'VIP_ANNUAL' ? 'VIP THỂ CHẾ (1 NĂM)' : 'VIP QUANTUM (1 THÁNG GIA HẠN)'}</span>
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-white/40">Quyền Tín Hiệu AI:</span>
                <span className="text-cyan-300 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF88]" />
                  <span>MỞ KHÓA TOÀN BỘ 28 CẶP + XAUUSD</span>
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-white/40">Phương Thức Gia Hạn:</span>
                <span className="text-white/80 font-bold">Cổng Nạp USDT (BEP20 / ERC20)</span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-white/5">
                <span className="text-white/40">Pháp Lý & Điều Khoản:</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsAuthModalOpen(false);
                    setIsTermsModalOpen(true);
                  }}
                  className="text-[#00FF88] hover:underline font-bold text-xs cursor-pointer flex items-center gap-1"
                >
                  <span>Xem Bản Thỏa Thuận Quốc Tế →</span>
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setIsAuthModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-emerald-400 text-black font-bold text-xs hover:opacity-95 transition-all shadow-[0_0_15px_rgba(0,255,136,0.2)] cursor-pointer text-center"
              >
                Tiếp Tục Giao Dịch
              </button>
              <button
                onClick={logout}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-[#FF3B3B]/20 text-white/60 hover:text-[#FF3B3B] font-bold text-xs border border-white/10 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng Xuất</span>
              </button>
            </div>
          </div>
        ) : (
          // Sign In state
          <div className="space-y-4 pt-1">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 mx-auto rounded-xl bg-[#00FF88]/10 border border-[#00FF88]/30 flex items-center justify-center text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.2)]">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                ĐĂNG NHẬP GOOGLE TÀI KHOẢN QUỸ
              </h3>
              <p className="text-[11px] text-white/50 font-sans">
                Đồng bộ hồ sơ, lệnh giao dịch tự động và thời hạn VIP 1 tháng an toàn vào hệ cơ sở dữ liệu bảo mật cao.
              </p>
            </div>

            {/* Feature List */}
            <div className="space-y-2 bg-[#14171F] p-3 rounded-xl border border-white/5 text-[11px]">
              <div className="flex items-center gap-2 text-white/80">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF88] shrink-0" />
                <span>Lưu trữ cấu hình bot & lịch sử lệnh trọn đời</span>
              </div>
              <div className="flex items-center gap-2 text-white/80">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF88] shrink-0" />
                <span>Kích hoạt và đếm ngược hạn gói VIP 1 tháng chính xác</span>
              </div>
              <div className="flex items-center gap-2 text-white/80">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF88] shrink-0" />
                <span>Bảo mật 2 lớp SSL/TLS chuẩn ngân hàng</span>
              </div>
            </div>

            {/* Google Sign In Button */}
            <button
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-white/90 text-gray-900 font-bold text-xs flex items-center justify-center gap-3 shadow-lg transition-all active:scale-[0.98] cursor-pointer"
            >
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              )}
              <span>{isLoading ? 'ĐANG KẾT NỐI XÁC THỰC...' : 'TIẾP TỤC VỚI GOOGLE'}</span>
            </button>

            <div className="text-center pt-1 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setIsAuthModalOpen(false);
                  setIsTermsModalOpen(true);
                }}
                className="text-[11px] text-[#00FF88] hover:underline cursor-pointer flex items-center justify-center gap-1 mx-auto"
              >
                <span>📜 Xem Điều Khoản Dịch Vụ & Tuyên Bố Rủi Ro Chuẩn Quốc Tế</span>
              </button>
              <div className="text-[10px] text-white/40">
                Chính sách bảo mật dữ liệu định chế ISO 27001 • Tuân thủ GDPR
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
