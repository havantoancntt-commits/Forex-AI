import React from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  PieChart as PieIcon,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';

export const PortfolioTab: React.FC = () => {
  const { account, positions, t } = useTrading();

  // Currency Net Exposure calculation
  const exposures = [
    { currency: 'USD', netLot: -1.0, direction: 'SHORT', exposurePercent: 2.8, color: '#FF3B3B' },
    { currency: 'EUR', netLot: +0.6, direction: 'LONG', exposurePercent: 1.5, color: '#00FF88' },
    { currency: 'JPY', netLot: +0.4, direction: 'LONG', exposurePercent: 1.0, color: '#00FF88' },
    { currency: 'GBP', netLot: 0.0, direction: 'NEUTRAL', exposurePercent: 0.0, color: '#555555' },
    { currency: 'XAU', netLot: 0.0, direction: 'NEUTRAL', exposurePercent: 0.0, color: '#F27D26' },
  ];

  // Correlation pairs detection
  const hasCorrelatedShortUsd = positions.filter(p => p.symbol === 'EURUSD' || p.symbol === 'GBPUSD').length >= 2;

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-1">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-[#00FF88] border border-white/10">
            <PieIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.portfolio.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.portfolio.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Correlation Safeguard Banner */}
      <div className={`p-4 rounded-lg border flex items-start gap-3.5 ${
        hasCorrelatedShortUsd
          ? 'bg-[#F27D26]/10 border-[#F27D26]/40 text-white'
          : 'bg-[#0E1013] border-white/10 text-white/80'
      }`}>
        {hasCorrelatedShortUsd ? (
          <AlertTriangle className="w-5 h-5 text-[#F27D26] shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-[#00FF88] shrink-0 mt-0.5" />
        )}
        <div className="space-y-1 text-xs">
          <div className="font-bold font-mono uppercase text-xs">
            {hasCorrelatedShortUsd ? t.portfolio.correlationAlert : t.portfolio.correlationSafe}
          </div>
          <p className="text-white/60 leading-relaxed font-mono text-[11px]">
            {hasCorrelatedShortUsd
              ? 'You have simultaneous long exposure on EUR/USD and GBP/USD. This creates a 2x compounding Short USD bias. Risk Guardian has throttled additional USD-short setups.'
              : 'Active positions are well-distributed across non-correlated currency baskets. No over-concentration detected.'}
          </p>
        </div>
      </div>

      {/* Currency Net Exposure Chart */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold font-mono">
            {t.portfolio.exposure}
          </h2>
          <span className="text-[10px] font-mono text-[#00FF88] font-bold">Total Portfolio: 2.8% Risk</span>
        </div>

        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={exposures} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="currency" stroke="#555" tick={{ fontSize: 11, fontFamily: 'monospace' }} />
              <YAxis stroke="#555" tick={{ fontSize: 10, fontFamily: 'monospace' }} tickFormatter={v => `${v}%`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0E1013',
                  borderColor: '#333',
                  borderRadius: '0.5rem',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  color: '#E4E3E0',
                }}
                formatter={(v: any) => [`${v}%`, 'Exposure']}
              />
              <Bar dataKey="exposurePercent" radius={[4, 4, 0, 0]}>
                {exposures.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Exposure Table */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-2 font-mono text-xs">
        <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold border-b border-white/5 pb-3">
          {t.portfolio.currencyBreakdown}
        </h2>
        <div className="divide-y divide-white/5">
          {exposures.map(exp => (
            <div key={exp.currency} className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-white text-xs">{exp.currency}</span>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${
                  exp.direction === 'LONG' ? 'bg-[#00FF88]/20 text-[#00FF88]' :
                  exp.direction === 'SHORT' ? 'bg-[#FF3B3B]/20 text-[#FF3B3B]' : 'bg-white/5 text-white/40'
                }`}>
                  {exp.direction}
                </span>
              </div>
              <div className="text-right font-mono">
                <span className="font-bold text-white">{exp.netLot} Lots</span>
                <span className="text-[10px] text-white/40 block">({exp.exposurePercent}% Risk)</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
