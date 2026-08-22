import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { BacktestResult, Timeframe } from '../../types/trading';
import {
  FlaskConical,
  Play,
  RotateCcw,
  TrendingUp,
  Sliders,
  Award,
  AlertOctagon,
  Percent,
  Layers,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

export const BacktestTab: React.FC = () => {
  const { quotes, t } = useTrading();

  const [symbol, setSymbol] = useState<string>('EURUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [strategyId, setStrategyId] = useState<string>('smc_liquidity');
  const [initialCapital, setInitialCapital] = useState<number>(100000);
  const [riskPercent, setRiskPercent] = useState<number>(0.5);
  const [spreadPips, setSpreadPips] = useState<number>(1.2);
  const [slippagePips, setSlippagePips] = useState<number>(0.5);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [result, setResult] = useState<BacktestResult | null>(null);

  const handleRunBacktest = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/trading/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          timeframe,
          strategyId,
          initialCapital,
          riskPercent,
          spreadPips,
          slippagePips,
        }),
      });
      const data = await res.json();
      if (data.result) {
        setResult(data.result);
      }
    } catch (err) {
      console.error('Backtest error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* 1. Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-[#00FF88] border border-white/5">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
              {t.backtest.title}
            </h2>
            <p className="text-xs text-white/60 font-mono mt-0.5">
              {t.backtest.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Parameter Controls Grid */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-4 font-mono text-xs shadow-2xl">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Symbol */}
          <div>
            <label className="text-white/40 block mb-1 text-[10px] uppercase">Symbol Pair</label>
            <select
              value={symbol}
              onChange={e => setSymbol(e.target.value)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2 text-white font-mono focus:border-[#00FF88] outline-none"
            >
              {quotes.map(q => (
                <option key={q.symbol} value={q.symbol} className="bg-[#0A0B0D]">
                  {q.displayName}
                </option>
              ))}
            </select>
          </div>

          {/* Timeframe */}
          <div>
            <label className="text-white/40 block mb-1 text-[10px] uppercase">Timeframe</label>
            <select
              value={timeframe}
              onChange={e => setTimeframe(e.target.value as Timeframe)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2 text-white font-mono focus:border-[#00FF88] outline-none"
            >
              <option value="M5" className="bg-[#0A0B0D]">M5 (Scalp)</option>
              <option value="M15" className="bg-[#0A0B0D]">M15 (Intraday)</option>
              <option value="H1" className="bg-[#0A0B0D]">H1 (Swing Core)</option>
              <option value="H4" className="bg-[#0A0B0D]">H4 (Macro Trend)</option>
              <option value="D1" className="bg-[#0A0B0D]">D1 (Daily Anchor)</option>
            </select>
          </div>

          {/* Strategy */}
          <div>
            <label className="text-white/40 block mb-1 text-[10px] uppercase">Strategy Model</label>
            <select
              value={strategyId}
              onChange={e => setStrategyId(e.target.value)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2 text-white font-mono focus:border-[#00FF88] outline-none"
            >
              <option value="smc_liquidity" className="bg-[#0A0B0D]">SMC Order Block & Liquidity</option>
              <option value="trend_expansion" className="bg-[#0A0B0D]">Trend Following EMA Expansion</option>
              <option value="breakout_volatility" className="bg-[#0A0B0D]">London Breakout Momentum</option>
              <option value="pullback_scalper" className="bg-[#0A0B0D]">Mean Reversion Pullback</option>
            </select>
          </div>

          {/* Risk per trade */}
          <div>
            <label className="text-white/40 block mb-1 text-[10px] uppercase">Risk / Trade (%)</label>
            <input
              type="number"
              step="0.25"
              value={riskPercent}
              onChange={e => setRiskPercent(Number(e.target.value))}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2 text-white font-mono focus:border-[#00FF88] outline-none"
            />
          </div>
        </div>

        {/* Realistic Friction */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-white/5">
          <div>
            <span className="text-[9px] text-white/40 uppercase block">Spread Friction</span>
            <span className="text-white/80 font-bold">{spreadPips} pips simulated</span>
          </div>
          <div>
            <span className="text-[9px] text-white/40 uppercase block">Execution Slippage</span>
            <span className="text-white/80 font-bold">{slippagePips} pips simulated</span>
          </div>
          <div className="flex items-end">
            <button
              onClick={handleRunBacktest}
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-[0_0_12px_rgba(0,255,136,0.3)] uppercase tracking-wider"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isLoading ? t.backtest.simulating : t.backtest.runSimulation}
            </button>
          </div>
        </div>
      </div>

      {/* 3. Results Section */}
      {result && (
        <div className="space-y-4 animate-in fade-in">
          {/* Top Key Institutional KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
            <div className="bg-[#0E1013] p-4 rounded-lg border border-white/10">
              <span className="text-[9px] text-white/40 uppercase block">{t.backtest.totalReturn}</span>
              <span className="text-xl font-bold text-[#00FF88]">+{result.totalReturnPercent}%</span>
              <span className="text-[10px] text-white/40 block mt-0.5">${result.totalReturnNet.toLocaleString()} net</span>
            </div>

            <div className="bg-[#0E1013] p-4 rounded-lg border border-white/10">
              <span className="text-[9px] text-white/40 uppercase block">{t.backtest.winRate} / PF</span>
              <span className="text-xl font-bold text-white">{result.winRate}%</span>
              <span className="text-[10px] text-[#00FF88] block mt-0.5">PF: {result.profitFactor}</span>
            </div>

            <div className="bg-[#0E1013] p-4 rounded-lg border border-white/10">
              <span className="text-[9px] text-white/40 uppercase block">{t.backtest.maxDrawdown}</span>
              <span className="text-xl font-bold text-[#FF3B3B]">-{result.maxDrawdownPercent}%</span>
              <span className="text-[10px] text-white/40 block mt-0.5">Recovery: {result.recoveryFactor}x</span>
            </div>

            <div className="bg-[#0E1013] p-4 rounded-lg border border-white/10">
              <span className="text-[9px] text-white/40 uppercase block">{t.backtest.sharpeRatio} / Sortino</span>
              <span className="text-xl font-bold text-[#00FF88]">{result.sharpeRatio}</span>
              <span className="text-[10px] text-white/40 block mt-0.5">Sortino: {result.sortinoRatio}</span>
            </div>
          </div>

          {/* Equity Curve & Drawdown Chart */}
          <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold font-mono">
                {t.backtest.equityCurve} (100 Simulations)
              </h2>
              <span className="text-[10px] font-mono text-[#00FF88]">
                WFE: {result.walkForwardEfficiency}%
              </span>
            </div>

            <div className="h-64 sm:h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.equityCurve} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00FF88" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#00FF88" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                  <XAxis dataKey="tradeNumber" stroke="#555" tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                  <YAxis
                    domain={['auto', 'auto']}
                    stroke="#555"
                    orientation="right"
                    tick={{ fontSize: 10, fontFamily: 'monospace' }}
                    tickFormatter={v => `$${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0E1013',
                      borderColor: '#333',
                      borderRadius: '0.5rem',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                      color: '#E4E3E0',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="equity"
                    stroke="#00FF88"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#equityGrad)"
                    name="Account Equity ($)"
                  />
                  <Line
                    type="monotone"
                    dataKey="drawdown"
                    stroke="#FF3B3B"
                    strokeWidth={1}
                    dot={false}
                    name="Drawdown ($)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Trade Distribution Metrics */}
          <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 font-mono text-xs space-y-3">
            <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
              {t.backtest.totalTrades} ({result.totalTrades} Sample Trades)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Winning Trades</span>
                <span className="text-[#00FF88] font-bold">{result.winningTrades} trades</span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Losing Trades</span>
                <span className="text-[#FF3B3B] font-bold">{result.losingTrades} trades</span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Avg Win / Loss</span>
                <span className="text-white font-bold">${result.avgWin} / -${result.avgLoss}</span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Expectancy (R)</span>
                <span className="text-[#00FF88] font-bold">+{result.expectancyR}R per trade</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
