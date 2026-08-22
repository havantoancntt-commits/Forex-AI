import React from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  BookOpen,
  Award,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Brain,
  ThumbsUp,
  ThumbsDown,
  Clock,
  Download,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react';

export const JournalTab: React.FC = () => {
  const { journalLogs, account, t, exportJournalCsvFile, setIsDataVaultModalOpen } = useTrading();

  const behavioralMistakes = [
    { name: 'Overtrading (Max daily limit)', status: 'PASS', detail: '0 violation instances this week' },
    { name: 'Revenge Trading after loss', status: 'PASS', detail: 'Cooldown buffers strictly respected' },
    { name: 'Premature Exit before Take Profit 1', status: 'WARN', detail: '1 trade closed manually at 0.8R' },
    { name: 'Moving Stop Loss against trade', status: 'PASS', detail: '0 violations (Enforced by engine)' },
  ];

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header with Anti-Loss Data Vault Actions */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-[#00FF88] border border-white/10">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.journal.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.journal.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={exportJournalCsvFile}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Xuất lịch sử lệnh đóng ra file .CSV phục vụ kiểm toán thuế"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Xuất CSV Kiểm Toán</span>
          </button>

          <button
            onClick={() => setIsDataVaultModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Mở Data Vault để tạo snapshot hoặc sao lưu đám mây"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Kho Dữ Liệu Đám Mây (L3)</span>
          </button>
        </div>
      </div>

      {/* Behavioral Discipline Matrix */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold font-mono">
              {t.journal.behaviorMatrix}
            </h2>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 font-bold">
            {t.journal.disciplineScore}: 94%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
          {behavioralMistakes.map((item, idx) => (
            <div
              key={idx}
              className="bg-[#16171A] p-3 rounded border border-white/5 flex items-start justify-between gap-2"
            >
              <div className="space-y-0.5">
                <div className="font-semibold text-white text-[11px]">{item.name}</div>
                <div className="text-[10px] text-white/40 font-mono">{item.detail}</div>
              </div>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${
                item.status === 'PASS' ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'bg-[#F27D26]/20 text-[#F27D26]'
              }`}>
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Trade History Journal Logs */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
        <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold font-mono border-b border-white/5 pb-3">
          {t.journal.postMortemTitle} ({journalLogs.length})
        </h2>

        <div className="space-y-3">
          {journalLogs.map(log => {
            const isProfit = log.pnl >= 0;
            return (
              <div
                key={log.id}
                className="bg-[#16171A] border border-white/5 rounded p-4 space-y-3 font-mono text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                      log.type === 'BUY' ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'bg-[#FF3B3B]/20 text-[#FF3B3B]'
                    }`}>
                      {log.type}
                    </span>
                    <span className="font-bold text-white text-sm tracking-wider">{log.symbol}</span>
                    <span className="text-white/40 text-[11px]">{log.lots} Lots</span>
                  </div>

                  <div className="text-right">
                    <span className={`text-sm font-bold ${isProfit ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                      {isProfit ? '+' : ''}${log.pnl.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-white/40 block">
                      ({log.pips >= 0 ? '+' : ''}{log.pips} pips)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] text-white/50 bg-[#0A0B0D] p-2.5 rounded border border-white/5">
                  <div>Strategy: <strong className="text-white font-mono">{log.strategyName}</strong></div>
                  <div>Exit Reason: <strong className="text-white font-mono">{log.exitReason}</strong></div>
                </div>

                {/* AI Post-Mortem Insight */}
                <div className="bg-[#0A0B0D] p-3 rounded border border-white/5 text-[11px] font-mono text-white/70 leading-relaxed">
                  <span className="text-[9px] font-bold text-[#00FF88] block uppercase mb-1 tracking-wider">
                    {t.journal.auditInsight}:
                  </span>
                  {log.aiPostMortem}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
