import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  BookOpen,
  Award,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Brain,
  Clock,
  ShieldCheck,
  FileSpreadsheet,
  Trash2,
  Sparkles,
  Share2,
} from 'lucide-react';
import { TradeHistoryView } from '../history/TradeHistoryView';
import { SmartHistoryCleanupModal } from '../history/SmartHistoryCleanupModal';
import { JournalEntry } from '../../types/trading';

export const JournalTab: React.FC = () => {
  const { journalLogs, account, t, exportJournalCsvFile, setIsDataVaultModalOpen, setIsGlobalShareModalOpen, language } = useTrading();
  const [isSmartCleanupOpen, setIsSmartCleanupOpen] = useState<boolean>(false);

  const behavioralMistakes = [
    { name: 'Overtrading (Max daily limit)', status: 'PASS', detail: '0 violation instances this week' },
    { name: 'Revenge Trading after loss', status: 'PASS', detail: 'Cooldown buffers strictly respected' },
    { name: 'Premature Exit before Take Profit 1', status: 'WARN', detail: '1 trade closed manually at 0.8R' },
    { name: 'Moving Stop Loss against trade', status: 'PASS', detail: '0 violations (Enforced by engine)' },
  ];

  const handleOpenShare = (trade?: JournalEntry) => {
    setIsGlobalShareModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header with Anti-Loss Data Vault Actions & Smart Delete Controls */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-white/5 text-[#00FF88] border border-white/10">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold font-mono text-white tracking-tight">
                {t.journal.title}
              </h1>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                Institutional Quant
              </span>
            </div>
            <p className="text-xs text-white/50 font-mono mt-0.5">
              {t.journal.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Smart History Cleanup Trigger */}
          <button
            onClick={() => setIsSmartCleanupOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm hover:shadow-rose-500/10"
            title="Dọn dẹp lịch sử thông minh / Xóa lệnh chọn lọc / Đặt lại mô phỏng"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{language === 'vi' ? 'Dọn Dẹp Lịch Sử AI' : 'Smart History Clean'}</span>
          </button>

          <button
            onClick={exportJournalCsvFile}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Xuất lịch sử lệnh đóng ra file .CSV phục vụ kiểm toán thuế"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{language === 'vi' ? 'Xuất CSV Kiểm Toán' : 'Export CSV'}</span>
          </button>

          <button
            onClick={() => setIsDataVaultModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Mở Data Vault để tạo snapshot hoặc sao lưu đám mây"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{language === 'vi' ? 'Kho Dữ Liệu (L3 Vault)' : 'Data Vault'}</span>
          </button>
        </div>
      </div>

      {/* Behavioral Discipline Matrix */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-xs uppercase tracking-[0.2em] opacity-60 font-bold font-mono text-white">
              {t.journal.behaviorMatrix}
            </h2>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 font-bold">
            {t.journal.disciplineScore}: 94%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono">
          {behavioralMistakes.map((item, idx) => (
            <div
              key={idx}
              className="bg-[#16171A] p-3 rounded-xl border border-white/5 flex items-start justify-between gap-2"
            >
              <div className="space-y-0.5">
                <div className="font-semibold text-white text-xs">{item.name}</div>
                <div className="text-[11px] text-white/40 font-mono">{item.detail}</div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                item.status === 'PASS' ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'bg-[#F27D26]/20 text-[#F27D26]'
              }`}>
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Full Integrated Institutional Trade History View */}
      <div className="space-y-3">
        <TradeHistoryView onOpenGlobalShareModal={handleOpenShare} />
      </div>

      {/* Smart History Cleanup Modal */}
      <SmartHistoryCleanupModal
        isOpen={isSmartCleanupOpen}
        onClose={() => setIsSmartCleanupOpen(false)}
      />
    </div>
  );
};

