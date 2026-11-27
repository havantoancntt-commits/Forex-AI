import React from 'react';
import { useTrading } from '../../context/TradingContext';
import { useSyncedSecondNow, formatNewsLiveCountdown } from '../../utils/countdownClock';
import {
  Newspaper,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Flame,
  Radio,
  Sliders,
} from 'lucide-react';

export const NewsTab: React.FC = () => {
  const { economicNews, riskSettings, updateRiskSettings, t } = useTrading();
  const nowMs = useSyncedSecondNow();

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-1">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-[#00FF88] border border-white/10">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.news.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.news.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* News Protection Guard Toggle */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00FF88]" />
            <span className="font-bold text-white">{t.news.newsBuffer}</span>
          </div>
          <button
            onClick={() => updateRiskSettings({ haltOnHighImpactNews: !riskSettings.haltOnHighImpactNews })}
            className={`px-3 py-1.5 rounded text-xs font-mono font-bold transition-all ${
              riskSettings.haltOnHighImpactNews
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                : 'bg-white/5 text-white/40'
            }`}
          >
            {riskSettings.haltOnHighImpactNews ? 'BUFFER ACTIVE (+/- 15m)' : 'DISABLED'}
          </button>
        </div>
        <p className="text-[11px] text-white/60 font-mono leading-relaxed">
          {t.news.newsBufferDesc}
        </p>
      </div>

      {/* Events List */}
      <div className="space-y-3">
        {economicNews.map(item => {
          const isHighImpact = item.impact === 'HIGH';
          const isMedImpact = item.impact === 'MEDIUM';
          const liveTiming = formatNewsLiveCountdown(item.timestamp, item.minutesUntil, nowMs, item.impact);

          return (
            <div
              key={item.id}
              className={`bg-[#0E1013] border rounded-lg p-5 space-y-3 font-mono text-xs ${
                liveTiming.isBlackout
                  ? 'border-[#FF3B3B]/70 shadow-[0_0_20px_rgba(255,59,59,0.2)]'
                  : isHighImpact
                  ? 'border-[#FF3B3B]/40 shadow-[0_0_15px_rgba(255,59,59,0.1)]'
                  : 'border-white/5'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className={`px-2 py-0.5 rounded font-black text-[9px] uppercase ${
                    isHighImpact
                      ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/40'
                      : isMedImpact
                      ? 'bg-[#F27D26]/20 text-[#F27D26] border border-[#F27D26]/40'
                      : 'bg-white/5 text-white/40'
                  }`}>
                    {item.impact}
                  </span>
                  <span className="font-bold text-white text-sm tracking-wider">{item.currency}</span>
                  <span className="text-white/80 font-mono text-xs font-semibold">{item.title}</span>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`inline-block font-bold tabular-nums px-2 py-0.5 rounded ${
                      liveTiming.isBlackout
                        ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/40 animate-pulse'
                        : liveTiming.isUpcoming
                        ? 'text-[#F27D26]'
                        : 'text-white/40'
                    }`}
                  >
                    {liveTiming.label}
                  </span>
                  <span className="text-[10px] text-white/40 block mt-0.5">{item.time}</span>
                </div>
              </div>

              {/* Data numbers */}
              <div className="grid grid-cols-3 gap-2 bg-[#16171A] p-3 rounded border border-white/5 text-[11px]">
                <div>
                  <span className="text-[9px] text-white/40 block uppercase">{t.news.forecast}</span>
                  <span className="font-semibold text-white">{item.forecast || '—'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-white/40 block uppercase">{t.news.previous}</span>
                  <span className="font-semibold text-white">{item.previous || '—'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-white/40 block uppercase">{t.news.actual}</span>
                  <span className="font-semibold text-[#00FF88]">{item.actual || 'Pending'}</span>
                </div>
              </div>

              {/* AI Analysis */}
              <div className="bg-[#16171A] p-3 rounded border border-white/5 font-mono text-[11px] text-white/70 leading-relaxed">
                <span className="text-[9px] font-bold text-[#00FF88] block uppercase mb-1 tracking-wider">
                  AI Structural Forecast:
                </span>
                {item.aiAnalysis}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
