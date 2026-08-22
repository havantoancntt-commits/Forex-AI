import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  FlaskConical,
  Plus,
  Trash2,
  Play,
  CheckCircle2,
  Sliders,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';

interface RuleCondition {
  id: string;
  indicator: string;
  timeframe: string;
  operator: string;
  value: string;
  logic: 'AND' | 'OR';
}

export const StrategyLabTab: React.FC = () => {
  const { t } = useTrading();
  const [selectedPreset, setSelectedPreset] = useState('smc_liquidity');
  const [strategyName, setStrategyName] = useState('Smart Money Concepts - Order Flow');
  const [minRiskReward, setMinRiskReward] = useState<number>(2.5);
  const [rules, setRules] = useState<RuleCondition[]>([
    { id: '1', indicator: 'Market Structure (BOS / CHoCH)', timeframe: 'H4', operator: 'Equals', value: 'BOS Bullish Break', logic: 'AND' },
    { id: '2', indicator: 'Order Block Mitigation', timeframe: 'H1', operator: 'Touches', value: 'Unmitigated Demand Zone', logic: 'AND' },
    { id: '3', indicator: 'RSI Momentum', timeframe: 'M15', operator: 'Crosses Above', value: '50.0 Level', logic: 'AND' },
    { id: '4', indicator: 'Spread Filter', timeframe: 'Current', operator: 'Less Than', value: '2.0 Pips', logic: 'AND' },
  ]);

  const presets = [
    {
      id: 'smc_liquidity',
      name: 'Smart Money Concepts (SMC)',
      description: 'Break of Structure, Liquidity Sweeps, Order Block entries, and Imbalance fills.',
      winRate: '68.4%',
      pf: '2.45',
      timeframe: 'H4 + H1 + M15',
    },
    {
      id: 'trend_expansion',
      name: 'EMA Trend Following',
      description: 'Triple EMA alignment (20/50/200) with ADX trend strength confirmation.',
      winRate: '62.1%',
      pf: '2.10',
      timeframe: 'H1 + M5',
    },
    {
      id: 'breakout_expansion',
      name: 'London/NY Session Breakout',
      description: 'Asian range consolidation breakout during London open high liquidity surge.',
      winRate: '58.7%',
      pf: '1.92',
      timeframe: 'M15 + M5',
    },
    {
      id: 'pullback_scalper',
      name: 'Mean Reversion Pullback',
      description: 'Overbought / Oversold Bollinger band rejection within dominant trend.',
      winRate: '64.5%',
      pf: '1.85',
      timeframe: 'M5 + M1',
    },
  ];

  const handleAddRule = () => {
    setRules(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        indicator: 'EMA Cross (20 / 50)',
        timeframe: 'H1',
        operator: 'Crosses Above',
        value: '0',
        logic: 'AND',
      },
    ]);
  };

  const handleRemoveRule = (id: string) => {
    setRules(prev => prev.filter(r => r.id !== id));
  };

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-1">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-[#00FF88] border border-white/10">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.strategyLab.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.strategyLab.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Preset Strategies Selection */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono font-bold text-white/40 uppercase tracking-[0.2em]">
          {t.strategyLab.presets}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {presets.map(p => {
            const isSelected = selectedPreset === p.id;
            return (
              <div
                key={p.id}
                onClick={() => {
                  setSelectedPreset(p.id);
                  setStrategyName(p.name);
                }}
                className={`p-4 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#16171A] border-[#00FF88] shadow-[0_0_10px_rgba(0,255,136,0.15)]'
                    : 'bg-[#0E1013] hover:bg-[#16171A] border-white/5'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-xs text-white font-mono">{p.name}</span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-[#00FF88]" />}
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed mb-3">{p.description}</p>
                <div className="flex items-center justify-between text-[10px] font-mono text-white/40 pt-2.5 border-t border-white/5">
                  <span>TF: <strong className="text-white">{p.timeframe}</strong></span>
                  <span>Historical WR: <strong className="text-[#00FF88]">{p.winRate}</strong> (PF {p.pf})</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Visual Rule Condition Builder */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#00FF88]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
              {t.strategyLab.conditionMatrix}: {strategyName}
            </h2>
          </div>
          <button
            onClick={handleAddRule}
            className="py-1 px-3 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] text-xs font-mono font-bold flex items-center gap-1.5 transition-all shadow-[0_0_8px_rgba(0,255,136,0.25)]"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.strategyLab.addRule}
          </button>
        </div>

        {/* Rule conditions list */}
        <div className="space-y-2 font-mono text-xs">
          {rules.map((rule, idx) => (
            <div
              key={rule.id}
              className="bg-[#16171A] p-3 rounded border border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[9px] text-white/40 px-1.5 py-0.5 rounded bg-[#0A0B0D] border border-white/5 uppercase font-bold">
                  Rule #{idx + 1}
                </span>
                <span className="text-white font-semibold">{rule.indicator}</span>
                <span className="text-white/40">[{rule.timeframe}]</span>
                <span className="text-[#F27D26]">{rule.operator}</span>
                <span className="text-[#00FF88] font-bold">"{rule.value}"</span>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <span className="text-[10px] font-bold text-white/30">{rule.logic}</span>
                <button
                  onClick={() => handleRemoveRule(rule.id)}
                  className="p-1 rounded text-white/30 hover:text-[#FF3B3B] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Parameters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/5 font-mono text-xs">
          <div>
            <label className="text-white/50 block mb-1 text-[10px] uppercase tracking-wider">{t.strategyLab.minRR}</label>
            <input
              type="number"
              step="0.5"
              value={minRiskReward}
              onChange={e => setMinRiskReward(Number(e.target.value))}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2 text-white focus:border-[#00FF88] outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              className="w-full py-2.5 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-[0_0_10px_rgba(0,255,136,0.3)]"
            >
              <Zap className="w-4 h-4" />
              {t.strategyLab.saveBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
