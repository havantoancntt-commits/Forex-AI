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
  const [tickTape, setTickTape] = useState<{ id: string; time: string; price: number; type: 'BUY' | 'SELL'; spreadPips: number }[]>([]);
  const lastPriceRef = useRef<{ bid: number; ask: number } | null>(null);

  const spreadPips = useMemo(() => ((quote.ask - quote.bid) / quote.pipSize).toFixed(1), [quote.ask, quote.bid, quote.pipSize]);
  const hasRealL2Depth = Boolean(quote.orderBook && quote.orderBook.bids.length > 0 && quote.orderBook.asks.length > 0);

  const askLevels = useMemo(() => {
    if (quote.orderBook && quote.orderBook.asks.length > 0) {
      const levels = [...quote.orderBook.asks].slice(0, 6).reverse();
      const maxVol = Math.max(...levels.map(l => l.lots), 0.01);
      return levels.map(l => ({
        price: l.price,
        volume: l.lots,
        pct: Math.max(8, Math.round((l.lots / maxVol) * 100)),
      }));
    }
    return [{ price: quote.ask, volume: null as number | null, pct: 100 }];
  }, [quote.orderBook, quote.ask]);

  const bidLevels = useMemo(() => {
    if (quote.orderBook && quote.orderBook.bids.length > 0) {
      const levels = [...quote.orderBook.bids].slice(0, 6);
      const maxVol = Math.max(...levels.map(l => l.lots), 0.01);
      return levels.map(l => ({
        price: l.price,
        volume: l.lots,
        pct: Math.max(8, Math.round((l.lots / maxVol) * 100)),
      }));
    }
    return [{ price: quote.bid, volume: null as number | null, pct: 100 }];
  }, [quote.orderBook, quote.bid]);

  // Real Buy/Sell Liquidity Imbalance from L2 Order Book when available
  const { bidRatio, askRatio } = useMemo(() => {
    if (!hasRealL2Depth) return { bidRatio: 50, askRatio: 50 };
    const totalAskVol = askLevels.reduce((a, b) => a + (b.volume || 0), 0);
    const totalBidVol = bidLevels.reduce((a, b) => a + (b.volume || 0), 0);
    const sum = totalBidVol + totalAskVol;
    if (sum <= 0) return { bidRatio: 50, askRatio: 50 };
    const bRatio = Math.round((totalBidVol / sum) * 100);
    return { bidRatio: bRatio, askRatio: 100 - bRatio };
  }, [hasRealL2Depth, askLevels, bidLevels]);

  // Record real price ticks only when Bid or Ask actually changes from the live server stream
  useEffect(() => {
    if (quote.bid <= 0 || quote.ask <= 0) return;
    const prev = lastPriceRef.current;
    if (prev && prev.bid === quote.bid && prev.ask === quote.ask) return;

    const isUp = prev ? quote.bid >= prev.bid : quote.tickDirection !== 'down';
    lastPriceRef.current = { bid: quote.bid, ask: quote.ask };

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
    const tickPrice = isUp ? quote.ask : quote.bid;
    const sPips = parseFloat(((quote.ask - quote.bid) / quote.pipSize).toFixed(1));

    setTickTape(prevTape => [
      {
        id: `${quote.symbol}-${Date.now()}-${tickPrice}`,
        time: timeStr,
        price: tickPrice,
        type: isUp ? 'BUY' : 'SELL',
        spreadPips: sPips,
      },
      ...prevTape.slice(0, 14),
    ]);
  }, [quote.symbol, quote.bid, quote.ask, quote.pipSize, quote.tickDirection]);

  return (
    <div className="bg-[#0D0F12] border border-white/10 rounded-xl p-3 sm:p-4 space-y-4 font-mono shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#00FF88]" />
          <div>
            <h3 className="text-xs font-bold text-white tracking-wide flex items-center gap-1.5">
              <span>{hasRealL2Depth ? 'SỔ LỆNH ĐỘ SÂU LEVEL 2 (DOM)' : 'GIÁ TOP-OF-BOOK THỰC TẾ'}</span>
              <span className={`text-[9px] px-1.5 py-0.2 rounded border ${
                hasRealL2Depth
                  ? 'bg-[#00FF88]/10 text-[#00FF88] border-[#00FF88]/30'
                  : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
              }`}>
                {hasRealL2Depth ? 'REAL L2 BOOK' : 'LIVE SPOT BBO'}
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

      {/* Buy/Sell Order Book Imbalance Bar (only shown when real L2 volumes exist) */}
      {hasRealL2Depth ? (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] text-white/60">
            <span className="text-[#00FF88] font-bold">BID {bidRatio}% (Mua)</span>
            <span className="text-white/40">Tỷ lệ thanh khoản L2 thực</span>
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
      ) : (
        <div className="text-[10px] text-white/50 bg-white/[0.02] border border-white/5 rounded-lg px-2.5 py-1.5">
          Spot FX/Metals hiển thị giá Bid/Ask Top-of-Book thực tế (độ sâu L2 đầy đủ khả dụng trên cặp Crypto Binance Spot).
        </div>
      )}

      {/* Price Ladder Grid */}
      <div className="space-y-1 text-[11px]">
        {/* Asks */}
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
                <span>{lvl.volume !== null ? `${lvl.volume} units` : 'Best Ask'}</span>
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
          <span className="text-[10px] text-white/50">{hasRealL2Depth ? 'Exchange L2 Depth' : 'Live Spot Feed'}</span>
        </div>

        {/* Bids */}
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
                <span>{lvl.volume !== null ? `${lvl.volume} units` : 'Best Bid'}</span>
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

      {/* Real-Time Tick Tape (Strictly Driven by Real Price Changes) */}
      <div className="space-y-1.5 border-t border-white/5 pt-3">
        <div className="flex items-center justify-between text-[10px] text-white/50">
          <span className="flex items-center gap-1 font-bold text-white/80">
            <Activity className="w-3 h-3 text-[#38bdf8]" />
            NHỊP CẬP NHẬT GIÁ THỰC (LIVE TICK TAPE)
          </span>
          <span className="text-[9px] text-[#38bdf8]">● REAL FEED</span>
        </div>

        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 select-none text-[10px]">
          {tickTape.length === 0 ? (
            <div className="text-center py-3 text-white/40 text-[10px]">
              Đang chờ biến động giá mới từ luồng dữ liệu thực...
            </div>
          ) : (
            tickTape.map(tick => (
              <div
                key={tick.id}
                className="flex items-center justify-between px-2 py-0.5 rounded bg-white/[0.02] border border-white/5 hover:bg-white/5 font-mono"
              >
                <span className="text-white/40 text-[9px]">{tick.time}</span>
                <span className={`font-bold ${tick.type === 'BUY' ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                  {tick.price.toFixed(quote.digits)}
                </span>
                <span className="text-white/60">Spr {tick.spreadPips}p</span>
                <span
                  className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                    tick.type === 'BUY' ? 'bg-[#00FF88]/15 text-[#00FF88]' : 'bg-[#FF3B3B]/15 text-[#FF3B3B]'
                  }`}
                >
                  {tick.type === 'BUY' ? 'UP' : 'DOWN'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
