import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Award,
  Cpu,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Sparkles,
  Globe,
  Binary,
  Layers,
  ChevronRight,
  GraduationCap,
  FileCode2,
  Terminal,
  Activity,
} from 'lucide-react';
import { ProfToanArchitectModal } from './ProfToanArchitectModal';

export const ProfToanArchitectShowcase: React.FC = () => {
  const { language } = useTrading();
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <div
        id="prof-toan-architect-showcase"
        className="relative overflow-hidden rounded-xl bg-[#0C0E12] border border-[#00FF88]/20 p-3.5 sm:p-4 shadow-lg transition-all duration-300 hover:border-[#00FF88]/40 select-none"
      >
        {/* Subtle background ambient mesh glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#00FF88]/5 rounded-full blur-2xl pointer-events-none -mr-10 -mt-10" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          {/* Left Column: Author, Title & Compact Executive Statement */}
          <div className="space-y-1.5 min-w-0">
            {/* Top Micro Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#00FF88]/10 border border-[#00FF88]/30">
                <GraduationCap className="w-3.5 h-3.5 text-[#00FF88]" />
                <span className="text-[10px] font-mono font-bold tracking-wider text-[#00FF88] uppercase">
                  {language === 'vi' ? 'GS. PROF.TOAN' : 'PROF.TOAN'}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-pulse" />
              </div>

              <span className="text-[9px] font-mono font-medium text-white/50 px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                CHIEF QUANT ARCHITECT
              </span>

              <span className="text-[9px] font-mono text-[#00D4FF] bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20 font-bold hidden sm:inline-flex items-center gap-1">
                <Award className="w-3 h-3" /> VERIFIED QUANT SYSTEM
              </span>
            </div>

            {/* Title & Concise Summary */}
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
              <h2 className="text-sm sm:text-base font-bold font-mono text-white tracking-tight">
                ForexAI Quantum Terminal™
              </h2>
              <span className="text-[11px] font-mono text-cyan-300 font-semibold">
                Institutional Confluence Architecture
              </span>
            </div>

            <p className="text-[11px] text-white/65 leading-relaxed font-sans max-w-2xl line-clamp-2 sm:line-clamp-none">
              {language === 'vi'
                ? 'Hệ thống giao dịch định chế tích hợp mạng nơ-ron đa khung thời gian (0-100 pts), bộ lọc SMC/ICT và cơ chế Quản trị Rủi ro Tự động chuẩn quỹ đầu cơ.'
                : 'Fund-grade algorithmic architecture combining multi-timeframe neural confluence (0-100 pts), SMC/ICT order-flow filters, and autonomous Risk Guardian protocol.'}
            </p>

            {/* 4 Micro Feature Tags */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-[#00FF88]">
                <Binary className="w-3 h-3" /> Confluence 0-100
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-[#00D4FF]">
                <ShieldCheck className="w-3 h-3" /> Risk Guardian
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-amber-300">
                <Activity className="w-3 h-3" /> Interbank Spot
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-emerald-300">
                <Globe className="w-3 h-3" /> 24/5 Radar
              </span>
            </div>
          </div>

          {/* Right Action: Blueprint Button */}
          <div className="flex items-center shrink-0 pt-1 md:pt-0">
            <button
              onClick={() => setIsModalOpen(true)}
              className="w-full md:w-auto px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#00FF88] to-[#00D4FF] hover:opacity-95 text-[#090B0E] font-mono font-bold text-[11px] uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(0,255,136,0.25)] transition-all cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>{language === 'vi' ? 'Hồ Sơ Kiến Trúc Sư' : 'Architect Profile'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Architect Technical Profile & Whitepaper Modal */}
      <ProfToanArchitectModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};
