import React, { useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { TrendingUp, TrendingDown, Activity, Clock } from 'lucide-react';

export const TopTickerBar: React.FC = React.memo(() => {
  const {
    quotes,
    selectedSymbol,
    setSelectedSymbol,
    setActiveTab,
    marketSessions,
    setIsMarketClockModalOpen,
  } = useTrading();

  const handlePairClick = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveTab('markets');
  };

  // Duplicate quotes list to create a seamless infinite looping ticker marquee
  const tickerItems = useMemo(() => [...quotes, ...quotes], [quotes]);

  return (
    <div
      id="live-market-ticker"
      className="bg-[#0A0B0D] border-b border-white/5 overflow-hidden py-1 select-none text-[11px] font-mono relative z-30 flex items-center gpu-layer"
    >
      <div className="bg-[#0E1013] border-r border-white/10 px-2.5 py-0.5 z-10 flex items-center gap-2 shrink-0 shadow-md">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-[#00FF88] animate-pulse" />
          <span className="text-[9px] uppercase font-bold tracking-widest text-white/50">LIVE ECN</span>
        </div>

        {marketSessions && (
          <button
            onClick={() => setIsMarketClockModalOpen(true)}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-all cursor-pointer"
            title="Xem Radar phiên giao dịch toàn cầu"
          >
            <Clock className="w-3 h-3 text-[#00FF88]" />
            <span className="text-[9.5px] font-bold text-white uppercase truncate max-w-[130px] sm:max-w-none">
              {marketSessions.activeSessionName}
            </span>
            <span className="text-[9px] text-[#00FF88] font-bold hidden sm:inline">
              ({marketSessions.isMarketOpen ? (marketSessions.weekendCountdown?.formattedTime || 'Active') : 'Closed'})
            </span>
          </button>
        )}
      </div>

      <div className="overflow-hidden w-full relative flex">
        <div className="animate-ticker flex items-center gap-6 whitespace-nowrap will-change-transform gpu-layer">
          {tickerItems.map((q, idx) => {
            const isPositive = (q.change24h || 0) >= 0;
            const isSelected = selectedSymbol === q.symbol;

            return (
              <button
                key={`${q.symbol}-${idx}`}
                onClick={() => handlePairClick(q.symbol)}
                className={`inline-flex items-center gap-2 px-2 py-0.5 rounded transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88]'
                    : 'hover:bg-white/5 text-white/80 hover:text-white border border-transparent'
                }`}
              >
                <span className="font-bold text-white text-[11px] tracking-tight">{q.symbol}</span>
                <span className={`font-mono text-[11px] font-bold tabular-nums px-1 rounded transition-colors duration-150 ${
                  q.tickDirection === 'up' ? 'text-[#00FF88] bg-[#00FF88]/15' : q.tickDirection === 'down' ? 'text-[#FF3B3B] bg-[#FF3B3B]/15' : 'text-white/90'
                }`}>
                  {typeof q.bid === 'number' ? q.bid.toFixed(q.digits || (q.symbol.includes('JPY') ? 3 : 5)) : q.bid}
                </span>
                <span
                  className={`flex items-center text-[10px] font-bold tabular-nums ${
                    isPositive ? 'text-[#00FF88]' : 'text-[#FF3B3B]'
                  }`}
                >
                  {isPositive ? (
                    <TrendingUp className="w-2.5 h-2.5 mr-0.5 inline" />
                  ) : (
                    <TrendingDown className="w-2.5 h-2.5 mr-0.5 inline" />
                  )}
                  {isPositive ? '+' : ''}
                  {(q.changePercent24h ?? q.change24h ?? 0).toFixed(2)}%
                </span>
                <span className="text-[9px] text-white/30 font-mono">
                  {(q.spreadPips || 0.4).toFixed(1)}p
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
