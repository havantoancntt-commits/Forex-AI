import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';

export const LiveConfirmModal: React.FC = () => {
  const { isLiveConfirmModalOpen, setIsLiveConfirmModalOpen, setAccountMode, setExecutionMode, riskSettings, t } = useTrading();
  const [confirmInput, setConfirmInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isLiveConfirmModalOpen) return null;

  const targetPhrase = 'ENABLE LIVE TRADING';

  const handleConfirmLive = () => {
    if (confirmInput.trim().toUpperCase() !== targetPhrase) {
      setErrorMsg(`Please type "${targetPhrase}" exactly to confirm.`);
      return;
    }
    setAccountMode('live', true);
    setExecutionMode('full-auto');
    setConfirmInput('');
    setErrorMsg('');
    setIsLiveConfirmModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0B0D]/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[#0E1013] border-2 border-[#F27D26] rounded-lg max-w-md w-full p-6 shadow-[0_0_30px_rgba(242,125,38,0.25)] space-y-4 text-[#E4E3E0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded bg-[#F27D26]/10 text-[#F27D26] border border-[#F27D26]/30">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-sm text-[#F27D26] uppercase tracking-wider font-mono">{t.modals.liveTitle}</h1>
              <p className="text-xs text-white/50 font-mono">{t.modals.liveSubtitle}</p>
            </div>
          </div>
          <button
            onClick={() => setIsLiveConfirmModalOpen(false)}
            className="p-1.5 rounded bg-[#16171A] text-white/50 hover:text-white border border-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Risk Summary Verification */}
        <div className="bg-[#16171A] p-3.5 rounded border border-white/5 space-y-2 text-xs font-mono">
          <div className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-1">
            {t.modals.liveRiskSummary}
          </div>
          <div className="flex justify-between text-white/70">
            <span>{t.modals.liveRiskPerTrade}:</span>
            <span className="font-bold text-[#00FF88]">{riskSettings.riskPerTradePercent}% per position</span>
          </div>
          <div className="flex justify-between text-white/70">
            <span>{t.modals.liveMaxDailyLoss}:</span>
            <span className="font-bold text-[#F27D26]">{riskSettings.maxDailyLossPercent}% max</span>
          </div>
          <div className="flex justify-between text-white/70">
            <span>{t.risk.maxPositions}:</span>
            <span className="font-bold text-white">{riskSettings.maxOpenPositions} positions</span>
          </div>
          <div className="flex justify-between text-white/70">
            <span>{t.risk.maxDrawdown}:</span>
            <span className="font-bold text-[#FF3B3B]">{riskSettings.maxDrawdownPercent}%</span>
          </div>
        </div>

        <p className="text-xs font-mono text-white/60 leading-relaxed">
          {t.modals.liveWarning}
        </p>

        {/* Input Confirmation */}
        <div className="space-y-1.5">
          <label className="block text-xs font-mono text-white/70">
            {t.modals.liveTypeConfirm} <strong className="text-[#00FF88] font-mono select-all">{targetPhrase}</strong>
          </label>
          <input
            type="text"
            value={confirmInput}
            onChange={e => {
              setConfirmInput(e.target.value);
              setErrorMsg('');
            }}
            placeholder={targetPhrase}
            className="w-full bg-[#16171A] border border-white/10 rounded px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-white/20 focus:border-[#00FF88] outline-none"
          />
          {errorMsg && <p className="text-[#FF3B3B] text-[11px] font-mono">{errorMsg}</p>}
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-2">
          <button
            onClick={() => setIsLiveConfirmModalOpen(false)}
            className="flex-1 py-2.5 px-4 rounded bg-white/5 hover:bg-white/10 text-white/70 text-xs font-mono uppercase tracking-wider"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={handleConfirmLive}
            className="flex-1 py-2.5 px-4 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-black text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(0,255,136,0.3)]"
          >
            <ShieldCheck className="w-4 h-4" />
            {t.modals.liveActivateBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
