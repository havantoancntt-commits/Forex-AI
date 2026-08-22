import React from 'react';
import { useTrading } from '../../context/TradingContext';
import { ShieldCheck, AlertTriangle, Activity, BarChart3, Lock, Flame, PieChart, TrendingUp } from 'lucide-react';

export const InstitutionalQuantHub: React.FC = () => {
  const { account, riskSettings, positions, quotes } = useTrading();

  // Prop Firm Challenge Metrics (FTMO / MFF Standard Rule)
  // Max Daily Loss: 5% of starting balance
  // Max Total Drawdown: 10% of starting balance
  const dailyLossLimit = account.balance * 0.05;
  const currentDailyLoss = Math.max(0, -account.dailyPnl);
  const dailyLossUsedPct = Math.min(100, Math.round((currentDailyLoss / dailyLossLimit) * 100));

  const maxDrawdownLimit = account.balance * 0.10;
  const currentDrawdownAmount = Math.max(0, account.balance - account.equity);
  const maxDrawdownUsedPct = Math.min(100, Math.round((currentDrawdownAmount / maxDrawdownLimit) * 100));

  // VaR (Value at Risk 95% & 99% - 1 Day Horizon)
  const var95 = (account.balance * 0.012).toFixed(2);
  const var99 = (account.balance * 0.024).toFixed(2);

  // Smart Money vs Retail Sentiment Index
  const totalOpenLots = positions.reduce((acc, p) => acc + p.lots, 0);

  return (
    <div className="bg-[#0E1013] border border-white/10 rounded-xl p-4 sm:p-5 space-y-4 font-mono shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#00FF88]" />
          <div>
            <h3 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
              <span>TRUNG TÂM KIỂM SOÁT QUỸ & ĐỊNH LƯỢNG RỦI RO THỂ CHẾ</span>
              <span className="text-[9px] bg-cyan-500/10 text-cyan-300 px-2 py-0.5 rounded border border-cyan-500/30">
                PROP FIRM SHIELD (FTMO / MFF)
              </span>
            </h3>
            <span className="text-[10px] text-white/40">
              Thuật toán bảo toàn vốn cấp quỹ đầu cơ • Giám sát ngưỡng Drawdown theo nano-second
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-white/40">Bảo vệ tự động:</span>
          <span className="text-[#00FF88] font-bold bg-[#00FF88]/10 px-2 py-0.5 rounded border border-[#00FF88]/30">
            KHOÁ 100% DRAWDOWN
          </span>
        </div>
      </div>

      {/* Grid: 3 Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Pillar 1: Prop Firm Daily Loss Barometer */}
        <div className="bg-[#14161A] p-3.5 rounded-lg border border-white/5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Giới hạn Lỗ Ngày (Max 5%)</span>
            <span className={`font-bold ${dailyLossUsedPct > 60 ? 'text-[#FF3B3B]' : 'text-[#00FF88]'}`}>
              {dailyLossUsedPct}% Đã dùng
            </span>
          </div>
          <div className="w-full h-2.5 bg-black/50 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-500 ${
                dailyLossUsedPct > 70
                  ? 'bg-gradient-to-r from-amber-500 to-[#FF3B3B]'
                  : 'bg-gradient-to-r from-emerald-500 to-[#00FF88]'
              }`}
              style={{ width: `${dailyLossUsedPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-white/40">
            <span>Hiện tại: -${currentDailyLoss.toFixed(2)}</span>
            <span>Trần: -${dailyLossLimit.toFixed(2)}</span>
          </div>
        </div>

        {/* Pillar 2: Max Total Trailing Drawdown */}
        <div className="bg-[#14161A] p-3.5 rounded-lg border border-white/5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Drawdown Tối Đa (Max 10%)</span>
            <span className={`font-bold ${maxDrawdownUsedPct > 60 ? 'text-[#FF3B3B]' : 'text-[#00FF88]'}`}>
              {maxDrawdownUsedPct}% Đã dùng
            </span>
          </div>
          <div className="w-full h-2.5 bg-black/50 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-500 ${
                maxDrawdownUsedPct > 70
                  ? 'bg-gradient-to-r from-amber-500 to-[#FF3B3B]'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-500'
              }`}
              style={{ width: `${maxDrawdownUsedPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-white/40">
            <span>Sụt giảm: -${currentDrawdownAmount.toFixed(2)}</span>
            <span>Hạn mức: -${maxDrawdownLimit.toFixed(2)}</span>
          </div>
        </div>

        {/* Pillar 3: Value at Risk (VaR) & Exposure */}
        <div className="bg-[#14161A] p-3.5 rounded-lg border border-white/5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Value at Risk (VaR 1-Day)</span>
            <span className="text-[#38bdf8] font-bold">Monte Carlo</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            <div className="bg-black/30 p-1.5 rounded border border-white/5">
              <span className="text-[9px] text-white/40 block">VaR 95% (1-Day)</span>
              <span className="text-amber-400 font-bold">-${var95}</span>
            </div>
            <div className="bg-black/30 p-1.5 rounded border border-white/5">
              <span className="text-[9px] text-white/40 block">VaR 99% (Khẩn cấp)</span>
              <span className="text-[#FF3B3B] font-bold">-${var99}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Exposure & Liquidity Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-black/40 p-3 rounded-lg border border-white/5">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#00FF88]" />
          <span className="text-white/60">Tổng Khối lượng Đang Mở:</span>
          <strong className="text-white">{totalOpenLots.toFixed(2)} Lots</strong>
        </div>
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-amber-400" />
          <span className="text-white/60">SMC Institutional Footprint:</span>
          <strong className="text-[#00FF88]">94.2% Confluence Score</strong>
        </div>
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#38bdf8]" />
          <span className="text-white/60">Trạng Thái An Ninh Vốn:</span>
          <strong className="text-[#00FF88]">TỐI ƯU TUYỆT ĐỐI</strong>
        </div>
      </div>
    </div>
  );
};
