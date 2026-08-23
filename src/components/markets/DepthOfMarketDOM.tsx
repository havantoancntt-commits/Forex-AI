import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ForexPairQuote } from '../../types/trading';
import { Layers, Activity, TrendingUp, TrendingDown, Zap, BarChart2, Shield } from 'lucide-react';
import { soundEngine } from '../../utils/audioEngine';

interface DepthOfMarketDOMProps {
  quote: ForexPairQuote;
  onQuickOrder: (type: 'BUY' | 'SELL', lots: number) => void;
}

export const DepthOfMarketDOM: React.FC<DepthOfMarketDOMProps> = React.memo(({ quote, onQuickOrder }) => {
  const [quickLots, setQuickLots] = useState<number>(0.5);
  const [tickTape, setTickTape] = useState<{ id: string; time: string; price: number; type: 'BUY' | 'SELL'; size: number }[]>([]);
  const quoteRef = useRef<ForexPairQuote>(quote);

  useEffect(() => {
    quoteRef.current = quote;
  }, [quote]);

  // Generate dynamic Level 2 Depth Ladders around current Bid/Ask
  const spreadPips = useMemo(() => ((quote.ask - quote.bid) / quote.pipSize).toFixed(1), [quote.ask, quote.bid, quote.pipSize]);
  const step = quote.pipSize;

  const askLevels = useMemo(() => [
    { price: quote.ask + step * 4, volume: 142, pct: 95 },
    { price: quote.ask + step * 3, volume: 118, pct: 80 },
    { price: quote.ask + step * 2, volume: 85, pct: 60 },
    { price: quote.ask + step * 1, volume: 54, pct: 40 },
    { price: quote.ask, volume: 32, pct: 25 },
  ], [quote.ask, step]);

  const bidLevels = useMemo(() => [
    { price: quote.bid, volume: 38, pct: 28 },
    { price: quote.bid - step * 1, volume: 62, pct: 45 },
    { price: quote.bid - step * 2, volume: 94, pct: 68 },
    { price: quote.bid - step * 3, volume: 126, pct: 88 },
    { price: quote.bid - step * 4, volume: 165, pct: 100 },
  ], [quote.bid, step]);

  // Total Buy/Sell Liquidity
  const totalAskVol = useMemo(() => askLevels.reduce((a, b) => a + b.volume, 0), [askLevels]);
  const totalBidVol = useMemo(() => bidLevels.reduce((a, b) => a + b.volume, 0), [bidLevels]);
  const bidRatio = Math.round((totalBidVol / (totalBidVol + totalAskVol)) * 100);
  const askRatio = 100 - bidRatio;

  // Real-time Tick Tape Simulation (steady interval using ref)
  useEffect(() => {
    const interval = setInterval(() => {
      const currentQ = quoteRef.current;
      const isBuy = Math.random() > 0.48;
      const tickPrice = isBuy ? currentQ.ask : currentQ.bid;
      const size = parseFloat((0.1 + Math.random() * 2.5).toFixed(2));
      const now = new Date();
      const timeStr = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');

      setTickTape(prev => [
        {
          id: `${Date.now()}-${Math.random()}`,
          time: timeStr,
          price: tickPrice,
          type: isBuy ? 'BUY' : 'SELL',
          size,
        },
        ...prev.slice(0, 14),
      ]);
    }, 1200);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-[#0D0F12] border border-white/10 rounded-xl p-3 sm:p-4 space-y-4 font-mono shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#00FF88]" />
          <div>
            <h3 className="text-xs font-bold text-white tracking-wide flex items-center gap-1.5">
              <span>SỔ LỆNH ĐỘ SÂU LEVEL 2 (DOM)</span>
              <span className="text-[9px] bg-[#00FF88]/10 text-[#00FF88] px-1.5 py-0.2 rounded border border-[#00FF88]/30">
                ECN FEED
              </span>
            </h3>
            <span className="text-[10px] text-white/40">{quote.symbol} • Spread: {spreadPips} pips</span>
          </div>
        </div>

        {/* Quick Lot Selector */}
        <div className="flex items-center gap-1.5 bg-black/40 px-2 py-1 rounded-lg border border-white/5">
          <span className="text-[10px] text-white/50">Lot:</span>
          {[0.1, 0.5, 1.0, 2.0].map(lot => (
            <button
              key={lot}
              onClick={() => setQuickLots(lot)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all ${
                quickLots === lot
                  ? 'bg-[#00FF88] text-black shadow-sm'
                  : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              {lot}
            </button>
          ))}
        </div>
      </div>

      {/* Buy/Sell Volume Pressure Bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-white/60">
          <span className="text-[#00FF88] font-bold">BID {bidRatio}% (Mua)</span>
          <span className="text-white/40">Tỷ lệ thanh khoản</span>
          <span className="text-[#FF3B3B] font-bold">ASK {askRatio}% (Bán)</span>
        </div>
        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden flex border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-[#00FF88] transition-all duration-500"
            style={{ width: `${bidRatio}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-[#FF3B3B] to-rose-600 transition-all duration-500"
            style={{ width: `${askRatio}%` }}
          />
        </div>
      </div>

      {/* Level 2 Price Ladder Grid */}
      <div className="space-y-1 text-[11px]">
        {/* Asks (Sell Orders - Top down) */}
        <div className="space-y-0.5">
          {askLevels.map((lvl, idx) => (
            <div
              key={`ask-${idx}`}
              className="relative flex items-center justify-between px-2 py-1 rounded bg-[#FF3B3B]/5 border border-[#FF3B3B]/10 overflow-hidden hover:border-[#FF3B3B]/40 transition-all"
            >
              <div
                className="absolute inset-y-0 right-0 bg-[#FF3B3B]/15 transition-all duration-300 pointer-events-none"
                style={{ width: `${lvl.pct}%` }}
              />
              <span className="text-[#FF3B3B] font-bold z-10">{lvl.price.toFixed(quote.digits)}</span>
              <div className="flex items-center gap-3 text-white/50 text-[10px] z-10">
                <span>{lvl.volume} lots</span>
                <button
                  onClick={() => {
                    soundEngine.playOrderPlaced('SELL');
                    onQuickOrder('SELL', quickLots);
                  }}
                  className="bg-[#FF3B3B]/20 hover:bg-[#FF3B3B] text-[#FF3B3B] hover:text-white px-1.5 py-0.5 rounded text-[9px] font-bold border border-[#FF3B3B]/40 transition-all"
                >
                  SELL
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Current Spread Divider */}
        <div className="bg-black/60 border-y border-[#00FF88]/30 py-1.5 px-3 rounded flex items-center justify-between my-1">
          <div className="flex items-center gap-1.5 text-[#00FF88] text-[10px] font-bold">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00FF88] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00FF88]" />
            </span>
            <span>SPREAD: {spreadPips} PIPS</span>
          </div>
          <span className="text-[10px] text-white/50">ECN Matching Engine</span>
        </div>

        {/* Bids (Buy Orders) */}
        <div className="space-y-0.5">
          {bidLevels.map((lvl, idx) => (
            <div
              key={`bid-${idx}`}
              className="relative flex items-center justify-between px-2 py-1 rounded bg-[#00FF88]/5 border border-[#00FF88]/10 overflow-hidden hover:border-[#00FF88]/40 transition-all"
            >
              <div
                className="absolute inset-y-0 left-0 bg-[#00FF88]/15 transition-all duration-300 pointer-events-none"
                style={{ width: `${lvl.pct}%` }}
              />
              <span className="text-[#00FF88] font-bold z-10">{lvl.price.toFixed(quote.digits)}</span>
              <div className="flex items-center gap-3 text-white/50 text-[10px] z-10">
                <span>{lvl.volume} lots</span>
                <button
                  onClick={() => {
                    soundEngine.playOrderPlaced('BUY');
                    onQuickOrder('BUY', quickLots);
                  }}
                  className="bg-[#00FF88]/20 hover:bg-[#00FF88] text-[#00FF88] hover:text-black px-1.5 py-0.5 rounded text-[9px] font-bold border border-[#00FF88]/40 transition-all"
                >
                  BUY
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Real-Time Tick & Sales Tape */}
      <div className="space-y-1.5 border-t border-white/5 pt-3">
        <div className="flex items-center justify-between text-[10px] text-white/50">
          <span className="flex items-center gap-1 font-bold text-white/80">
            <Activity className="w-3 h-3 text-[#38bdf8]" />
            KHỚP LỆNH THỜI GIAN THỰC (TIME & SALES)
          </span>
          <span className="text-[9px] text-[#38bdf8] animate-pulse">● LIVE STREAM</span>
        </div>

        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 select-none text-[10px]">
          {tickTape.map(tick => (
            <div
              key={tick.id}
              className="flex items-center justify-between px-2 py-0.5 rounded bg-white/[0.02] border border-white/5 hover:bg-white/5 font-mono"
            >
              <span className="text-white/40 text-[9px]">{tick.time}</span>
              <span className={`font-bold ${tick.type === 'BUY' ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                {tick.price.toFixed(quote.digits)}
              </span>
              <span className="text-white/70">{tick.size} Lots</span>
              <span
                className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                  tick.type === 'BUY' ? 'bg-[#00FF88]/15 text-[#00FF88]' : 'bg-[#FF3B3B]/15 text-[#FF3B3B]'
                }`}
              >
                {tick.type}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
