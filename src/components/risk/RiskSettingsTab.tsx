import React from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  ShieldCheck,
  ShieldAlert,
  Sliders,
  AlertTriangle,
  Lock,
  Zap,
  Activity,
  CheckCircle2,
} from 'lucide-react';

export const RiskSettingsTab: React.FC = () => {
  const { riskSettings, updateRiskSettings, account, t } = useTrading();

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-1">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.risk.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.risk.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* 12-Point Risk Architecture Overview */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
            {t.risk.pointsTitle}
          </h2>
          <span className="text-[10px] text-[#00FF88] font-bold">Strict Enforcement</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          {[
            '1. Dynamic Risk % Position Sizing',
            '2. Max Daily Loss Hard Circuit Breaker',
            '3. Max Cumulative Drawdown Safeguard',
            '4. Currency Correlation Basket Cap',
            '5. Max Open Positions Throttle',
            '6. Spread Expansion Filter (>2.5p Block)',
            '7. High-Impact News Buffer (+/- 15m)',
            '8. Consecutive Loss Cooldown Lock',
            '9. Minimum 1:2.0 Risk/Reward Filter',
            '10. Flash Crash & Slippage Ceiling',
            '11. Weekend Gap Risk Flattener',
            '12. Emergency Hardware Kill Switch',
          ].map((check, i) => (
            <div key={i} className="bg-[#16171A] p-3 rounded border border-white/5 flex items-center gap-2.5 text-white/80">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00FF88] shrink-0" />
              <span>{check}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Controls */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-4 font-mono text-xs">
        <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold border-b border-white/5 pb-3">
          {t.risk.title}
        </h2>

        <div className="space-y-4">
          {/* Risk Per Trade */}
          <div className="space-y-2">
            <div className="flex justify-between text-white/70 text-xs">
              <span>{t.risk.riskPerTrade}:</span>
              <span className="text-[#00FF88] font-bold">
                {riskSettings.riskPerTradePercent}% (${(account.balance * (riskSettings.riskPerTradePercent / 100)).toFixed(0)})
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0.25, 0.5, 1.0, 1.5].map(val => (
                <button
                  key={val}
                  onClick={() => updateRiskSettings({ riskPerTradePercent: val })}
                  className={`py-2 rounded font-bold text-xs transition-all border ${
                    riskSettings.riskPerTradePercent === val
                      ? 'bg-[#00FF88] text-[#0A0B0D] border-[#00FF88] shadow-[0_0_8px_rgba(0,255,136,0.3)]'
                      : 'bg-[#16171A] text-white/50 border-white/5 hover:text-white'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>

          {/* Max Daily Loss */}
          <div className="space-y-2">
            <div className="flex justify-between text-white/70 text-xs">
              <span>{t.risk.maxDailyLoss}:</span>
              <span className="text-[#F27D26] font-bold">{riskSettings.maxDailyLossPercent}%</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={5.0}
              step={0.5}
              value={riskSettings.maxDailyLossPercent}
              onChange={e => updateRiskSettings({ maxDailyLossPercent: Number(e.target.value) })}
              className="w-full accent-[#F27D26]"
            />
            <div className="flex justify-between text-[10px] text-white/40">
              <span>1.0% (Conservative)</span>
              <span>3.0% (Recommended)</span>
              <span>5.0% (Aggressive)</span>
            </div>
          </div>

          {/* Max Open Positions */}
          <div className="space-y-2">
            <div className="flex justify-between text-white/70 text-xs">
              <span>{t.risk.maxOpenPositions}:</span>
              <span className="text-white font-bold">{riskSettings.maxOpenPositions} positions</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={riskSettings.maxOpenPositions}
              onChange={e => updateRiskSettings({ maxOpenPositions: Number(e.target.value) })}
              className="w-full accent-[#00FF88]"
            />
          </div>

          {/* Max Drawdown */}
          <div className="space-y-2">
            <div className="flex justify-between text-white/70 text-xs">
              <span>{t.risk.maxDrawdown}:</span>
              <span className="text-[#FF3B3B] font-bold">{riskSettings.maxDrawdownPercent}%</span>
            </div>
            <input
              type="range"
              min={3.0}
              max={10.0}
              step={0.5}
              value={riskSettings.maxDrawdownPercent}
              onChange={e => updateRiskSettings({ maxDrawdownPercent: Number(e.target.value) })}
              className="w-full accent-[#FF3B3B]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
