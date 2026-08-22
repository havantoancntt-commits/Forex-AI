import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { ShieldAlert, AlertOctagon, CheckCircle2, X } from 'lucide-react';

export const EmergencyStopModal: React.FC = () => {
  const { isEmergencyModalOpen, setIsEmergencyModalOpen, triggerEmergencyStop, riskSettings, updateRiskSettings, positions, t } = useTrading();
  const [closeAllChecked, setCloseAllChecked] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isEmergencyModalOpen) return null;

  const handleExecuteKillSwitch = async () => {
    setIsProcessing(true);
    await triggerEmergencyStop(closeAllChecked);
    setIsProcessing(false);
    setIsEmergencyModalOpen(false);
  };

  const handleResumeTrading = () => {
    updateRiskSettings({ isTradingHalted: false, haltReason: undefined });
    setIsEmergencyModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0B0D]/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[#0E1013] border-2 border-[#FF3B3B] rounded-lg max-w-md w-full p-6 shadow-[0_0_30px_rgba(255,59,59,0.3)] space-y-4 text-[#E4E3E0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/30">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="font-bold text-sm text-[#FF3B3B] uppercase tracking-wider font-mono">{t.modals.emergencyTitle}</h1>
              <p className="text-xs text-white/50 font-mono">{t.modals.emergencySubtitle}</p>
            </div>
          </div>
          <button
            onClick={() => setIsEmergencyModalOpen(false)}
            className="p-1.5 rounded bg-[#16171A] text-white/50 hover:text-white border border-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status context */}
        <div className="bg-[#16171A] p-3.5 rounded border border-white/5 space-y-2 text-xs font-mono">
          <div className="flex justify-between text-white/70">
            <span>{t.dashboard.openPositions}:</span>
            <span className="font-bold text-white">{positions.length} active</span>
          </div>
          <div className="flex justify-between text-white/70">
            <span>{t.autotrade.engineStatus}:</span>
            <span className={riskSettings.isTradingHalted ? 'text-[#FF3B3B] font-bold' : 'text-[#00FF88] font-bold'}>
              {riskSettings.isTradingHalted ? t.common.halted : t.common.active}
            </span>
          </div>
        </div>

        {/* Options */}
        <div className="space-y-3">
          <label className="flex items-start gap-3 p-3 rounded bg-[#16171A] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={closeAllChecked}
              onChange={e => setCloseAllChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-[#FF3B3B] focus:ring-[#FF3B3B] bg-[#0A0B0D] border-white/20 accent-[#FF3B3B]"
            />
            <div className="text-xs font-mono">
              <div className="font-semibold text-white">{t.modals.emergencyCloseCheck}</div>
              <div className="text-white/40 text-[10px] mt-0.5">
                {positions.length} {t.positions.activePositions.toLowerCase()}
              </div>
            </div>
          </label>

          <p className="text-[11px] font-mono text-[#F27D26] leading-relaxed bg-[#F27D26]/10 border border-[#F27D26]/30 p-3 rounded">
            {t.modals.emergencyWarning}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2 pt-2">
          <button
            onClick={handleExecuteKillSwitch}
            disabled={isProcessing}
            className="w-full py-3 px-4 rounded bg-[#FF3B3B] hover:bg-[#FF3B3B]/90 text-white font-bold text-xs tracking-wider uppercase font-mono shadow-[0_0_15px_rgba(255,59,59,0.4)] flex items-center justify-center gap-2 active:scale-98 transition-all"
          >
            <AlertOctagon className="w-4 h-4" />
            {isProcessing ? t.common.loading : t.modals.emergencyTriggerBtn}
          </button>

          {riskSettings.isTradingHalted && (
            <button
              onClick={handleResumeTrading}
              className="w-full py-2.5 px-4 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-bold text-xs font-mono uppercase flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t.modals.emergencyResumeBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
