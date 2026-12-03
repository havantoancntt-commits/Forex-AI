import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext';
import { Timeframe } from '../../types/trading';
import { ChartType, SubChartType } from '../../types/chart';
import { enrichCandleData, detectSmartMoneyConcepts } from '../../utils/technicalIndicators';
import {
  useSyncedSecondNow,
  getNextCandleCloseRemainingSec,
  formatCandleCountdown,
} from '../../utils/countdownClock';
import {
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  BarChart2,
  Target,
  ChevronDown,
  ChevronUp,
  Activity,
  Compass,
} from 'lucide-react';

interface AdvancedTradingChartProps {
  candles: any[];
  isLoading?: boolean;
  candleSource?: string;
  syncError?: boolean;
  onInstantTrade?: (type: 'BUY' | 'SELL') => void;
  onCandleClose?: () => void;
  onRetrySync?: () => void;
}

const TIMEFRAME_MS_MAP: Record<string, number> = {
  M1: 60_000,
  M5: 300_000,
  M15: 900_000,
  M30: 1_800_000,
  H1: 3_600_000,
  H4: 14_400_000,
  D1: 86_400_000,
  W1: 604_800_000,
};

function formatCandleSourceLabel(candleSource: string, isLoading: boolean, hasCandles = false): string {
  if (!hasCandles && (isLoading || candleSource === 'LOADING' || candleSource === 'RETRYING')) {
    return 'SYNCING...';
  }
  if (candleSource === 'CACHED_OFFLINE') return 'CACHED (OFFLINE)';
  if (candleSource === 'UNAVAILABLE') return 'UNAVAILABLE';
  if (candleSource === 'LOADING' || candleSource === 'RETRYING') return 'SYNCING...';
  return candleSource.replace(/_/g, ' ');
}

export const AdvancedTradingChart: React.FC<AdvancedTradingChartProps> = ({
  candles: rawCandles,
  isLoading = false,
  candleSource = 'LIVE_OHLCV',
  syncError = false,
  onInstantTrade,
  onCandleClose,
  onRetrySync,
}) => {
  const {
    selectedSymbol,
    selectedQuote,
    timeframe,
    setTimeframe,
    signals,
    positions,
    systemHealth,
    refreshMarketData,
  } = useTrading();

  // Chart Presentation States
  const [chartType, setChartType] = useState<ChartType>('CANDLE');
  const [subChart, setSubChart] = useState<SubChartType>('RSI');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(55);
  const [scrollOffset, setScrollOffset] = useState<number>(0);
  const [showQuickTrade, setShowQuickTrade] = useState(true);

  // Indicators & SMC Toggles
  const [showEMA, setShowEMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showSMC, setShowSMC] = useState(true);
  const [showFibo, setShowFibo] = useState(false);
  const [showPositionLevels, setShowPositionLevels] = useState(true);
  const [showCrosshair, setShowCrosshair] = useState(true);

  // Mouse Hover / Crosshair HUD State
  const [hoveredCandleIndex, setHoveredCandleIndex] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const lastClosedCandleBucketRef = useRef<string>('');
  const digits = selectedQuote?.digits || 5;

  const timeframes: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];

  // Wall-clock synchronized UTC bar close countdown
  const nowMs = useSyncedSecondNow();
  const timeRemainingSec = getNextCandleCloseRemainingSec(timeframe, nowMs);
  const formattedCandleCountdown = formatCandleCountdown(timeRemainingSec, timeframe);

  // Trigger fresh OHLCV bar sync right as each candle closes
  useEffect(() => {
    if (!onCandleClose) return;
    if (timeRemainingSec <= 1) {
      const bucketKey = `${selectedSymbol}_${timeframe}_${Math.floor(nowMs / 10000)}`;
      if (lastClosedCandleBucketRef.current !== bucketKey) {
        lastClosedCandleBucketRef.current = bucketKey;
        const tId = setTimeout(() => {
          onCandleClose();
        }, 1200);
        return () => clearTimeout(tId);
      }
    }
  }, [timeRemainingSec, selectedSymbol, timeframe, nowMs, onCandleClose]);

  // Enrich real server candles with full technical calculations + live quote attachment & bucket rollover
  const currentBucketTs = useMemo(() => {
    const tfMs = TIMEFRAME_MS_MAP[timeframe] || 3_600_000;
    return Math.floor(nowMs / tfMs) * tfMs;
  }, [timeframe, nowMs]);

  const allEnrichedCandles = useMemo(() => {
    if (!rawCandles || rawCandles.length === 0) {
      return [];
    }

    let sourceCandles = rawCandles;
    if (selectedQuote && typeof selectedQuote.bid === 'number' && selectedQuote.bid > 0) {
      const liveCandles = [...sourceCandles];
      const lastIndex = liveCandles.length - 1;
      const last = { ...liveCandles[lastIndex] };
      const tfMs = TIMEFRAME_MS_MAP[timeframe] || 3_600_000;

      if (typeof last.timestamp === 'number' && currentBucketTs >= last.timestamp + tfMs) {
        const d = new Date(currentBucketTs);
        const hh = String(d.getUTCHours()).padStart(2, '0');
        const mm = String(d.getUTCMinutes()).padStart(2, '0');
        liveCandles.push({
          time: `${hh}:${mm}`,
          timestamp: currentBucketTs,
          open: last.close,
          high: Math.max(last.close, selectedQuote.bid),
          low: Math.min(last.close, selectedQuote.bid),
          close: selectedQuote.bid,
          volume: 1,
        });
      } else {
        last.close = selectedQuote.bid;
        last.high = Math.max(last.high, selectedQuote.bid);
        last.low = Math.min(last.low, selectedQuote.bid);
        liveCandles[lastIndex] = last;
      }
      sourceCandles = liveCandles;
    }

    return enrichCandleData(sourceCandles, digits);
  }, [rawCandles, digits, selectedQuote?.bid, timeframe, currentBucketTs]);

  // Sliced candles based on zoom/pan
  const displayCandles = useMemo(() => {
    if (allEnrichedCandles.length === 0) return [];
    const end = allEnrichedCandles.length - scrollOffset;
    const start = Math.max(0, end - visibleCount);
    return allEnrichedCandles.slice(start, end);
  }, [allEnrichedCandles, visibleCount, scrollOffset]);

  // Smart Money Concepts Detection on visible data (memoized to avoid re-evaluating on sub-pip micro-ticks)
  const smcMemoKey = displayCandles.length > 2
    ? `${displayCandles.length}_${displayCandles[0]?.timestamp}_${displayCandles[displayCandles.length - 2]?.close}`
    : 'empty';

  const smcData = useMemo(() => {
    return detectSmartMoneyConcepts(displayCandles, timeframe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [smcMemoKey, timeframe]);

  // Relevant active signals & positions for selected symbol
  const activeSignal = signals.find(s => s.symbol === selectedSymbol && (s.status === 'ACTIVE' || s.status === 'WAITING'));
  const activePos = positions.find(p => p.symbol === selectedSymbol);

  // Balanced Price Range calculation for pristine candlestick auto-framing
  const priceRange = useMemo(() => {
    if (displayCandles.length === 0) {
      const base = selectedQuote && selectedQuote.bid > 0 ? selectedQuote.bid : 1.08500;
      return { min: base * 0.998, max: base * 1.002, range: base * 0.004, candleMin: base, candleMax: base };
    }

    let min = Infinity;
    let max = -Infinity;

    displayCandles.forEach(c => {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
    });

    const candleMin = min;
    const candleMax = max;
    const span = candleMax - candleMin || 0.001;

    // Check EMA / BB closely without blowing up the viewport
    if (showBB) {
      displayCandles.forEach(c => {
        if (c.upperBB && c.upperBB > max && c.upperBB < candleMax + span * 0.25) max = c.upperBB;
        if (c.lowerBB && c.lowerBB < min && c.lowerBB > candleMin - span * 0.25) min = c.lowerBB;
      });
    }
    if (showEMA) {
      displayCandles.forEach(c => {
        if (c.ema20 && c.ema20 > max && c.ema20 < candleMax + span * 0.2) max = c.ema20;
        if (c.ema20 && c.ema20 < min && c.ema20 > candleMin - span * 0.2) min = c.ema20;
      });
    }

    // Apply healthy 9% top and bottom padding so candles are crisp, big and spacious
    const totalSpan = max - min || 0.001;
    const paddedMin = min - totalSpan * 0.09;
    const paddedMax = max + totalSpan * 0.09;

    return {
      min: paddedMin,
      max: paddedMax,
      range: paddedMax - paddedMin || 0.001,
      candleMin,
      candleMax,
    };
  }, [displayCandles, showBB, showEMA, selectedQuote]);

  // Volume range calculation
  const maxVolume = useMemo(() => {
    if (displayCandles.length === 0) return 1000;
    return Math.max(...displayCandles.map(c => c.volume || 0), 1000);
  }, [displayCandles]);

  // SVG Dimension Constants
  const chartHeight = 390;
  const subChartHeight = subChart !== 'NONE' ? 85 : 0;
  const totalSvgHeight = chartHeight + subChartHeight;
  const yAxisWidth = 72;
  const xAxisHeight = 22;

  // Coordinate conversion helper
  const getY = (price: number) => {
    const usableHeight = chartHeight - xAxisHeight - 24;
    const ratio = (price - priceRange.min) / priceRange.range;
    return chartHeight - xAxisHeight - 12 - ratio * usableHeight;
  };

  const getPriceFromY = (y: number) => {
    const usableHeight = chartHeight - xAxisHeight - 24;
    const ratio = (chartHeight - xAxisHeight - 12 - y) / usableHeight;
    return priceRange.min + ratio * priceRange.range;
  };

  // Hover candle inspection
  const activeHoverCandle = hoveredCandleIndex !== null && displayCandles[hoveredCandleIndex]
    ? displayCandles[hoveredCandleIndex]
    : displayCandles[displayCandles.length - 1];

  // Handle Mouse Move over Chart Area for Crosshair HUD
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!containerRef.current || displayCandles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const availableWidth = rect.width - yAxisWidth;
    const candleWidth = availableWidth / displayCandles.length;
    const idx = Math.min(
      displayCandles.length - 1,
      Math.max(0, Math.floor(x / candleWidth))
    );

    setHoveredCandleIndex(idx);
    setMousePos({ x, y });
  };

  const handleMouseLeave = () => {
    setHoveredCandleIndex(null);
    setMousePos(null);
  };

  // Horizontal Grid Lines & Price Axis Labels (7 evenly spaced)
  const gridLines = useMemo(() => {
    const lines = [];
    const count = 6;
    for (let i = 0; i <= count; i++) {
      const price = priceRange.min + (priceRange.range * i) / count;
      const y = getY(price);
      lines.push({ price, y });
    }
    return lines;
  }, [priceRange]);

  // Current Pip Spread calculation
  const spreadPips = typeof selectedQuote?.spreadPips === 'number' ? selectedQuote.spreadPips : null;
  const isPositive24h = (selectedQuote?.changePercent24h || 0) >= 0;

  return (
    <div
      ref={containerRef}
      id="advanced-trading-chart"
      className={`bg-[#0B0D11] border border-white/10 rounded-2xl shadow-2xl overflow-hidden font-sans flex flex-col transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none border-none max-w-none max-h-none h-screen w-screen p-3 bg-[#08090C]'
          : 'relative'
      }`}
    >
      {/* 1. TOP HEADER & TIMEFRAME RIBBON */}
      <div className="px-3 py-2.5 bg-[#11141A] border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Live Symbol, Price & Spread Pill */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00F090] shadow-[0_0_10px_#00F090] animate-pulse"></span>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-wide font-mono">
              {selectedQuote?.displayName || selectedSymbol}
            </h2>
            <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-white/50 font-mono">
              {formatCandleSourceLabel(candleSource, isLoading, displayCandles.length > 0)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="text-white font-black">
              {selectedQuote ? selectedQuote.bid.toFixed(digits) : '--'}
            </span>
            <span
              className={`font-bold text-[10px] px-1.5 py-0.5 rounded ${
                isPositive24h
                  ? 'bg-[#00F090]/15 text-[#00F090] border border-[#00F090]/30'
                  : 'bg-[#FF3366]/15 text-[#FF3366] border border-[#FF3366]/30'
              }`}
            >
              {isPositive24h ? '+' : ''}
              {selectedQuote ? selectedQuote.changePercent24h.toFixed(2) : '0.00'}%
            </span>
            <span className="text-[10px] text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/20 px-1.5 py-0.5 rounded hidden sm:inline">
              {spreadPips !== null ? `${spreadPips}p` : '--'}
            </span>
          </div>
        </div>

        {/* Center: Timeframe Selector */}
        <div className="flex items-center gap-0.5 bg-[#08090C] p-0.5 rounded-lg border border-white/10 font-mono">
          {timeframes.map(tf => (
            <button
              key={tf}
              id={`tf-btn-${tf}`}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all ${
                timeframe === tf
                  ? 'bg-[#00F090] text-[#08090C] shadow-[0_0_10px_rgba(0,240,144,0.4)]'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
            >
              {tf}
            </button>
          ))}

          {/* Candle Close Countdown */}
          <div
            className="hidden md:flex items-center gap-1 px-2 py-0.5 text-[10px] text-[#00F090] border-l border-white/10 ml-0.5 tabular-nums"
            title={`Time until ${timeframe} UTC bar closes`}
          >
            <Clock className="w-3 h-3 text-[#00F090]" />
            <span>{formattedCandleCountdown}</span>
          </div>
        </div>

        {/* Right: Chart Style & Utility Tools */}
        <div className="flex items-center gap-1.5">
          {/* Chart Style Switcher */}
          <div className="flex items-center bg-[#08090C] p-0.5 rounded-lg border border-white/10 text-[10px] font-mono">
            <button
              onClick={() => setChartType('CANDLE')}
              title="Japanese Candlestick"
              className={`px-2 py-1 rounded ${chartType === 'CANDLE' ? 'bg-white/15 text-[#00F090] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Candle
            </button>
            <button
              onClick={() => setChartType('HEIKIN_ASHI')}
              title="Heikin Ashi Smoothed"
              className={`px-2 py-1 rounded ${chartType === 'HEIKIN_ASHI' ? 'bg-white/15 text-[#00F090] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Heikin
            </button>
            <button
              onClick={() => setChartType('AREA_GLOW')}
              title="Area Cyber Glow"
              className={`px-2 py-1 rounded ${chartType === 'AREA_GLOW' ? 'bg-white/15 text-[#00F090] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Area
            </button>
            <button
              onClick={() => setChartType('HOLLOW_CANDLE')}
              title="Hollow Candles"
              className={`px-2 py-1 rounded ${chartType === 'HOLLOW_CANDLE' ? 'bg-white/15 text-[#00F090] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Hollow
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="hidden sm:flex items-center bg-[#08090C] p-0.5 rounded-lg border border-white/10">
            <button
              onClick={() => setVisibleCount(c => Math.max(25, c - 10))}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Zoom In (Fewer Bars)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setVisibleCount(c => Math.min(120, c + 15))}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Zoom Out (More Bars)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => { setVisibleCount(55); setScrollOffset(0); }}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Reset View"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded-lg bg-[#08090C] hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-[#00F090]" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* 2. SECONDARY INDICATORS & SMC CONTROL BAR */}
      <div className="px-3 py-1.5 bg-[#0D1016] border-b border-white/5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        {/* Left: Indicator Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-white/40 font-bold uppercase tracking-wider text-[9px]">
            Indicators:
          </span>

          {/* EMA */}
          <button
            onClick={() => setShowEMA(!showEMA)}
            className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
              showEMA
                ? 'bg-[#00D2FF]/15 border-[#00D2FF]/50 text-[#00D2FF] font-bold'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#00D2FF]"></span>
            <span>EMA 20/50/200</span>
          </button>

          {/* Bollinger Bands */}
          <button
            onClick={() => setShowBB(!showBB)}
            className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
              showBB
                ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300 font-bold'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
            <span>Bollinger Bands</span>
          </button>

          {/* Smart Money Concepts (SMC) */}
          <button
            onClick={() => setShowSMC(!showSMC)}
            className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
              showSMC
                ? 'bg-[#00F090]/20 border-[#00F090]/50 text-[#00F090] font-bold shadow-[0_0_8px_rgba(0,240,144,0.2)]'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3 text-[#00F090]" />
            <span>SMC (OB & FVG)</span>
          </button>

          {/* Fibonacci */}
          <button
            onClick={() => setShowFibo(!showFibo)}
            className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
              showFibo
                ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#F59E0B] font-bold'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span>Fibo Levels</span>
          </button>

          {/* Volume */}
          <button
            onClick={() => setShowVolume(!showVolume)}
            className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
              showVolume
                ? 'bg-white/15 border-white/20 text-white font-bold'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <BarChart2 className="w-3 h-3" />
            <span>Volume</span>
          </button>
        </div>

        {/* Right: Sub-Chart Selectors & Quick Order Pad Toggle */}
        <div className="flex items-center gap-1.5">
          {/* Subchart Switcher */}
          <div className="flex items-center bg-[#08090C] p-0.5 rounded-lg border border-white/10">
            <button
              onClick={() => setSubChart('RSI')}
              className={`px-2 py-0.5 rounded ${subChart === 'RSI' ? 'bg-[#00D2FF] text-[#08090C] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              RSI (14)
            </button>
            <button
              onClick={() => setSubChart('MACD')}
              className={`px-2 py-0.5 rounded ${subChart === 'MACD' ? 'bg-[#00F090] text-[#08090C] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              MACD
            </button>
            <button
              onClick={() => setSubChart('NONE')}
              className={`px-2 py-0.5 rounded ${subChart === 'NONE' ? 'bg-white/20 text-white font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Off
            </button>
          </div>

          {/* Signal Level Visibility Toggle */}
          <button
            onClick={() => setShowPositionLevels(!showPositionLevels)}
            title="Toggle Target Lines (TP / SL / Entry)"
            className={`p-1 rounded-md border ${
              showPositionLevels ? 'bg-[#00F090]/15 border-[#00F090]/40 text-[#00F090]' : 'bg-white/5 border-white/5 text-white/30'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
          </button>

          {/* Quick Trade Toggle */}
          {onInstantTrade && (
            <button
              onClick={() => setShowQuickTrade(!showQuickTrade)}
              title={showQuickTrade ? 'Hide Quick Trade Pad' : 'Show Quick Trade Pad'}
              className={`px-2 py-0.5 rounded-md border flex items-center gap-1 transition-all ${
                showQuickTrade ? 'bg-white/15 border-white/20 text-white' : 'bg-white/5 border-white/5 text-white/30'
              }`}
            >
              <Zap className="w-3 h-3 text-[#F59E0B]" />
              <span className="hidden sm:inline">1-Click</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. OHLCV LIVE HIGH-CONTRAST READOUT BANNER */}
      <div className="px-3 py-1 bg-[#08090C] border-b border-white/5 flex flex-wrap items-center justify-between text-[11px] font-mono text-white/70">
        <div className="flex items-center gap-3 overflow-x-auto py-0.5">
          <span className="text-white/40 font-semibold">{activeHoverCandle?.time || 'Live'}</span>
          <span>O: <strong className="text-white">{activeHoverCandle ? activeHoverCandle.open.toFixed(digits) : '--'}</strong></span>
          <span>H: <strong className="text-[#00F090]">{activeHoverCandle ? activeHoverCandle.high.toFixed(digits) : '--'}</strong></span>
          <span>L: <strong className="text-[#FF3366]">{activeHoverCandle ? activeHoverCandle.low.toFixed(digits) : '--'}</strong></span>
          <span>C: <strong className={activeHoverCandle && activeHoverCandle.close >= activeHoverCandle.open ? 'text-[#00F090]' : 'text-[#FF3366]'}>
            {activeHoverCandle ? activeHoverCandle.close.toFixed(digits) : '--'}
          </strong></span>
          <span>Vol: <strong className="text-white/90">{activeHoverCandle?.volume?.toLocaleString() || '--'}</strong></span>

          {showEMA && activeHoverCandle?.ema20 && (
            <span className="text-[#00D2FF] hidden md:inline">EMA20: {activeHoverCandle.ema20.toFixed(digits)}</span>
          )}
          {showEMA && activeHoverCandle?.ema50 && (
            <span className="text-[#F59E0B] hidden md:inline">EMA50: {activeHoverCandle.ema50.toFixed(digits)}</span>
          )}
          {subChart === 'RSI' && activeHoverCandle?.rsi && (
            <span className="text-[#00D2FF]">RSI: <strong>{activeHoverCandle.rsi.toFixed(1)}</strong></span>
          )}
        </div>

        {/* SMC Regime Tag */}
        {showSMC && (
          <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-[#00F090] uppercase font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00F090] animate-ping"></span>
            <span>Institutional Liquidity • Balanced DOM</span>
          </div>
        )}
      </div>

      {/* 4. MAIN INTERACTIVE SVG CHART CANVAS */}
      <div className="relative w-full h-[400px] sm:h-[450px] lg:h-[480px] bg-[#08090C] select-none overflow-hidden cursor-crosshair">
        {isLoading && (
          <div className="absolute top-2.5 right-20 z-20 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#00F090]/10 border border-[#00F090]/30 text-[10px] text-[#00F090] font-mono shadow-md backdrop-blur-xs pointer-events-none">
            <div className="w-2 h-2 rounded-full border border-[#00F090] border-t-transparent animate-spin"></div>
            <span>LIVE SYNC</span>
          </div>
        )}

        {displayCandles.length === 0 && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#08090C]/85 backdrop-blur-xs pointer-events-none gap-3 px-4 text-center font-mono">
            {isLoading ? (
              <>
                <div className="w-6 h-6 rounded-full border-2 border-[#00F090] border-t-transparent animate-spin"></div>
                <span className="text-xs font-bold text-[#00F090] tracking-wider uppercase">
                  {candleSource === 'RETRYING'
                    ? `Retrying ${selectedSymbol} ${timeframe} OHLCV Stream...`
                    : `Fetching Real ${selectedSymbol} ${timeframe} OHLCV Stream...`}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs font-bold text-amber-400 tracking-wider uppercase">
                  {syncError || candleSource === 'UNAVAILABLE'
                    ? 'Live OHLCV Feed Unavailable — Waiting for Upstream Bar Sync'
                    : `Synchronizing ${selectedSymbol} ${timeframe} Bars...`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onRetrySync?.();
                    refreshMarketData();
                  }}
                  className="pointer-events-auto px-3.5 py-1.5 rounded-lg bg-[#00F090]/15 hover:bg-[#00F090]/25 border border-[#00F090]/40 text-[#00F090] text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Sync Now</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Watermark Logo & Pair in Background */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.035]">
          <span className="text-[110px] font-black tracking-widest text-white uppercase font-mono">
            {selectedSymbol}
          </span>
        </div>

        {/* 1-Click Buy / Sell Floating Quick Pad */}
        {onInstantTrade && showQuickTrade && (
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 bg-[#0D1016]/90 backdrop-blur-md p-1.5 rounded-xl border border-white/15 shadow-2xl">
            <button
              onClick={() => onInstantTrade('BUY')}
              className="px-3 py-1.5 rounded-lg bg-[#00F090] hover:bg-[#00F090]/90 text-[#08090C] font-black text-xs uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(0,240,144,0.35)] active:scale-95 transition-all font-mono"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>BUY</span>
              <span className="text-[10px] opacity-80">{selectedQuote ? selectedQuote.ask.toFixed(digits) : '--'}</span>
            </button>

            <button
              onClick={() => onInstantTrade('SELL')}
              className="px-3 py-1.5 rounded-lg bg-[#FF3366] hover:bg-[#FF3366]/90 text-white font-black text-xs uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(255,51,102,0.35)] active:scale-95 transition-all font-mono"
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>SELL</span>
              <span className="text-[10px] opacity-80">{selectedQuote ? selectedQuote.bid.toFixed(digits) : '--'}</span>
            </button>
          </div>
        )}

        {/* Off-Screen Level Edge Badges */}
        {showPositionLevels && activeSignal && (
          <>
            {/* TP above chart view */}
            {activeSignal.takeProfit1 > priceRange.max && (
              <div className="absolute top-2 right-20 z-10 flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#00F090]/20 border border-[#00F090] text-[#00F090] font-mono text-[10px] font-bold shadow-lg backdrop-blur-md">
                <span>▲ TP1: {activeSignal.takeProfit1.toFixed(digits)}</span>
                <span className="opacity-80">
                  (+{Math.round(Math.abs(activeSignal.takeProfit1 - (selectedQuote?.bid || 0)) * Math.pow(10, digits - 1))}p)
                </span>
              </div>
            )}
            {/* SL below chart view */}
            {activeSignal.stopLoss > 0 && activeSignal.stopLoss < priceRange.min && (
              <div className="absolute bottom-6 right-20 z-10 flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF3366]/20 border border-[#FF3366] text-[#FF3366] font-mono text-[10px] font-bold shadow-lg backdrop-blur-md">
                <span>▼ SL: {activeSignal.stopLoss.toFixed(digits)}</span>
                <span className="opacity-80">
                  (-{Math.round(Math.abs((selectedQuote?.bid || 0) - activeSignal.stopLoss) * Math.pow(10, digits - 1))}p)
                </span>
              </div>
            )}
          </>
        )}

        {/* SVG Drawing Canvas */}
        <svg
          className="w-full h-full min-h-[380px]"
          viewBox={`0 0 1000 ${totalSvgHeight}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <defs>
            {/* Area Gradient */}
            <linearGradient id="areaCyberGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00F090" stopOpacity="0.3" />
              <stop offset="60%" stopColor="#00F090" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#00F090" stopOpacity="0.0" />
            </linearGradient>

            {/* Bollinger Band Gradient */}
            <linearGradient id="bbGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.03" />
            </linearGradient>

            {/* SMC Demand & Supply Zone Gradients */}
            <linearGradient id="demandObGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#00F090" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#00F090" stopOpacity="0.04" />
            </linearGradient>
            <linearGradient id="supplyObGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FF3366" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#FF3366" stopOpacity="0.04" />
            </linearGradient>

            {/* Neon Glow Filters */}
            <filter id="glowGreen" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id="glowRed" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* 1. HORIZONTAL GRID LINES & RIGHT PRICE LABELS */}
          {gridLines.map((gl, i) => (
            <g key={i}>
              <line
                x1={0}
                y1={gl.y}
                x2={1000 - yAxisWidth}
                y2={gl.y}
                stroke="#171A21"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <text
                x={1000 - yAxisWidth + 8}
                y={gl.y + 3.5}
                fill="#4D5766"
                fontSize={10}
                fontFamily="monospace"
              >
                {gl.price.toFixed(digits)}
              </text>
            </g>
          ))}

          {/* Y-Axis Dividing Line */}
          <line
            x1={1000 - yAxisWidth}
            y1={0}
            x2={1000 - yAxisWidth}
            y2={chartHeight - xAxisHeight}
            stroke="#1C212B"
            strokeWidth={1}
          />

          {/* 2. SMART MONEY CONCEPTS (SMC) ZONES & STRUCTURE */}
          {showSMC && displayCandles.length > 0 && (
            <>
              {/* Order Blocks */}
              {smcData.orderBlocks.map(ob => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = ob.startIndex * candleWidth;
                const width = (1000 - yAxisWidth) - startX;
                const topY = getY(ob.topPrice);
                const botY = getY(ob.bottomPrice);
                const height = Math.max(3, Math.abs(botY - topY));
                const isDemand = ob.type === 'BULLISH_DEMAND';

                if (Math.min(topY, botY) > chartHeight - xAxisHeight || Math.max(topY, botY) < 0) return null;

                return (
                  <g key={ob.id}>
                    <rect
                      x={startX}
                      y={Math.min(topY, botY)}
                      width={width}
                      height={height}
                      rx={2}
                      fill={isDemand ? 'url(#demandObGradient)' : 'url(#supplyObGradient)'}
                      stroke={isDemand ? '#00F090' : '#FF3366'}
                      strokeWidth={0.8}
                      strokeDasharray="3 3"
                      opacity={ob.mitigated ? 0.35 : 0.8}
                    />
                    <text
                      x={startX + 6}
                      y={Math.min(topY, botY) + 10}
                      fill={isDemand ? '#00F090' : '#FF3366'}
                      fontSize={8}
                      fontWeight="bold"
                      fontFamily="monospace"
                      opacity={0.9}
                    >
                      {ob.label}
                    </text>
                  </g>
                );
              })}

              {/* Fair Value Gaps (FVG) */}
              {smcData.fvgList.slice(-4).map(fvg => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = fvg.index * candleWidth;
                const width = Math.min(240, (1000 - yAxisWidth) - startX);
                const topY = getY(fvg.topPrice);
                const botY = getY(fvg.bottomPrice);
                const height = Math.max(2, Math.abs(botY - topY));
                const isBull = fvg.type === 'BULLISH';

                if (Math.min(topY, botY) > chartHeight - xAxisHeight || Math.max(topY, botY) < 0) return null;

                return (
                  <g key={fvg.id}>
                    <rect
                      x={startX}
                      y={Math.min(topY, botY)}
                      width={width}
                      height={height}
                      rx={1.5}
                      fill={isBull ? '#00F090' : '#F59E0B'}
                      fillOpacity={0.1}
                      stroke={isBull ? '#00F090' : '#F59E0B'}
                      strokeWidth={0.6}
                      strokeDasharray="2 2"
                    />
                  </g>
                );
              })}

              {/* BOS Structural Break Lines */}
              {smcData.structures.filter(s => s.type.startsWith('BOS')).slice(-3).map(st => {
                const y = getY(st.price);
                if (y < 0 || y > chartHeight - xAxisHeight) return null;
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = Math.max(0, (st.index - 4) * candleWidth);
                const endX = Math.min(1000 - yAxisWidth, (st.index + 6) * candleWidth);
                const isBull = st.type === 'BOS_BULL';

                return (
                  <g key={st.id}>
                    <line
                      x1={startX}
                      y1={y}
                      x2={endX}
                      y2={y}
                      stroke={isBull ? '#00F090' : '#FF3366'}
                      strokeWidth={1.2}
                      strokeDasharray="2 2"
                    />
                    <rect
                      x={endX - 26}
                      y={y - 7}
                      width={24}
                      height={13}
                      rx={2}
                      fill={isBull ? '#00F090' : '#FF3366'}
                    />
                    <text
                      x={endX - 14}
                      y={y + 2.5}
                      fill="#08090C"
                      fontSize={7.5}
                      fontWeight="black"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      BOS
                    </text>
                  </g>
                );
              })}
            </>
          )}

          {/* 3. FIBONACCI RETRACEMENT */}
          {showFibo && smcData.fibos.map(fib => {
            const y = getY(fib.price);
            if (y < 0 || y > chartHeight - xAxisHeight) return null;
            return (
              <g key={fib.ratio}>
                <line
                  x1={0}
                  y1={y}
                  x2={1000 - yAxisWidth}
                  y2={y}
                  stroke={fib.isGoldenPocket ? '#F59E0B' : '#333D4B'}
                  strokeWidth={fib.isGoldenPocket ? 1.2 : 0.8}
                  strokeDasharray={fib.isGoldenPocket ? 'none' : '3 3'}
                />
                <text
                  x={10}
                  y={y - 3}
                  fill={fib.isGoldenPocket ? '#F59E0B' : '#738094'}
                  fontSize={8}
                  fontWeight={fib.isGoldenPocket ? 'bold' : 'normal'}
                  fontFamily="monospace"
                >
                  {fib.label} ({fib.price.toFixed(digits)})
                </text>
              </g>
            );
          })}

          {/* 4. BOLLINGER BANDS */}
          {showBB && displayCandles.length > 1 && (
            <g>
              <polygon
                points={`
                  ${displayCandles
                    .filter(c => c.upperBB !== undefined)
                    .map((c, i) => {
                      const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                      return `${i * candleWidth + candleWidth / 2},${getY(c.upperBB!)}`;
                    })
                    .join(' ')}
                  ${displayCandles
                    .filter(c => c.lowerBB !== undefined)
                    .reverse()
                    .map((c, i) => {
                      const actualIdx = displayCandles.length - 1 - i;
                      const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                      return `${actualIdx * candleWidth + candleWidth / 2},${getY(c.lowerBB!)}`;
                    })
                    .join(' ')}
                `}
                fill="url(#bbGradient)"
              />
              <polyline
                points={displayCandles
                  .filter(c => c.upperBB !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.upperBB!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#818cf8"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <polyline
                points={displayCandles
                  .filter(c => c.lowerBB !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.lowerBB!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#818cf8"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            </g>
          )}

          {/* 5. EMA RIBBONS */}
          {showEMA && displayCandles.length > 1 && (
            <g>
              {/* EMA 200 */}
              <polyline
                points={displayCandles
                  .filter(c => c.ema200 !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.ema200!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#a855f7"
                strokeWidth={1.3}
                opacity={0.7}
              />
              {/* EMA 50 */}
              <polyline
                points={displayCandles
                  .filter(c => c.ema50 !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.ema50!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#F59E0B"
                strokeWidth={1.3}
                opacity={0.85}
              />
              {/* EMA 20 */}
              <polyline
                points={displayCandles
                  .filter(c => c.ema20 !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.ema20!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#00D2FF"
                strokeWidth={1.5}
              />
            </g>
          )}

          {/* 6. VOLUME BARS (Bottom of Chart) */}
          {showVolume && displayCandles.length > 0 && (
            <g opacity={0.45}>
              {displayCandles.map((c, i) => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const x = i * candleWidth + candleWidth * 0.15;
                const width = Math.max(1, candleWidth * 0.7);
                const volHeight = ((c.volume || 1000) / maxVolume) * 38;
                const y = chartHeight - xAxisHeight - volHeight;
                const isBull = c.close >= c.open;

                return (
                  <rect
                    key={`vol-${i}`}
                    x={x}
                    y={y}
                    width={width}
                    height={volHeight}
                    fill={isBull ? '#00F090' : '#FF3366'}
                  />
                );
              })}
            </g>
          )}

          {/* 7. CANDLESTICKS / AREA GLOW RENDERING */}
          {chartType === 'AREA_GLOW' && displayCandles.length > 1 ? (
            <g>
              <polygon
                points={`
                  ${displayCandles
                    .map((c, i) => {
                      const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                      return `${i * candleWidth + candleWidth / 2},${getY(c.close)}`;
                    })
                    .join(' ')}
                  ${(1000 - yAxisWidth)},${chartHeight - xAxisHeight}
                  0,${chartHeight - xAxisHeight}
                `}
                fill="url(#areaCyberGradient)"
              />
              <polyline
                points={displayCandles
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.close)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#00F090"
                strokeWidth={2}
                filter="url(#glowGreen)"
              />
            </g>
          ) : (
            /* Standard Candlestick / Heikin Ashi / Hollow */
            displayCandles.map((c, i) => {
              const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
              const x = i * candleWidth + candleWidth * 0.15;
              const width = Math.max(1.8, candleWidth * 0.7);
              const centerX = i * candleWidth + candleWidth / 2;

              const isHA = chartType === 'HEIKIN_ASHI';
              const openVal = isHA ? (c.haOpen ?? c.open) : c.open;
              const closeVal = isHA ? (c.haClose ?? c.close) : c.close;
              const highVal = isHA ? (c.haHigh ?? c.high) : c.high;
              const lowVal = isHA ? (c.haLow ?? c.low) : c.low;

              const openY = getY(openVal);
              const closeY = getY(closeVal);
              const highY = getY(highVal);
              const lowY = getY(lowVal);

              const isBull = closeVal >= openVal;
              const bodyTop = Math.min(openY, closeY);
              const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));
              const isHollow = chartType === 'HOLLOW_CANDLE' && isBull;
              const color = isBull ? '#00F090' : '#FF3366';

              return (
                <g key={`candle-${i}`}>
                  {/* High - Low Wick */}
                  <line
                    x1={centerX}
                    y1={highY}
                    x2={centerX}
                    y2={lowY}
                    stroke={color}
                    strokeWidth={1.2}
                    opacity={0.9}
                  />

                  {/* Body */}
                  <rect
                    x={x}
                    y={bodyTop}
                    width={width}
                    height={bodyHeight}
                    rx={width > 5 ? 1.5 : 0}
                    fill={isHollow ? 'none' : color}
                    stroke={color}
                    strokeWidth={isHollow ? 1.5 : 0}
                    filter={i === displayCandles.length - 1 ? (isBull ? 'url(#glowGreen)' : 'url(#glowRed)') : undefined}
                  />
                </g>
              );
            })
          )}

          {/* 8. ACTIVE SIGNAL / POSITION LEVELS (Within visible bounds) */}
          {showPositionLevels && activeSignal && (
            <g>
              {/* Take Profit 1 */}
              {activeSignal.takeProfit1 > 0 &&
                activeSignal.takeProfit1 >= priceRange.min &&
                activeSignal.takeProfit1 <= priceRange.max && (
                  <g>
                    <line
                      x1={0}
                      y1={getY(activeSignal.takeProfit1)}
                      x2={1000 - yAxisWidth}
                      y2={getY(activeSignal.takeProfit1)}
                      stroke="#00F090"
                      strokeWidth={1.2}
                      strokeDasharray="4 2"
                    />
                    <rect
                      x={1000 - yAxisWidth - 85}
                      y={getY(activeSignal.takeProfit1) - 8}
                      width={80}
                      height={15}
                      rx={3}
                      fill="#00F090"
                    />
                    <text
                      x={1000 - yAxisWidth - 45}
                      y={getY(activeSignal.takeProfit1) + 2.5}
                      fill="#08090C"
                      fontSize={8}
                      fontWeight="black"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      TP1 {activeSignal.takeProfit1.toFixed(digits)}
                    </text>
                  </g>
                )}

              {/* Stop Loss */}
              {activeSignal.stopLoss > 0 &&
                activeSignal.stopLoss >= priceRange.min &&
                activeSignal.stopLoss <= priceRange.max && (
                  <g>
                    <line
                      x1={0}
                      y1={getY(activeSignal.stopLoss)}
                      x2={1000 - yAxisWidth}
                      y2={getY(activeSignal.stopLoss)}
                      stroke="#FF3366"
                      strokeWidth={1.2}
                      strokeDasharray="4 2"
                    />
                    <rect
                      x={1000 - yAxisWidth - 85}
                      y={getY(activeSignal.stopLoss) - 8}
                      width={80}
                      height={15}
                      rx={3}
                      fill="#FF3366"
                    />
                    <text
                      x={1000 - yAxisWidth - 45}
                      y={getY(activeSignal.stopLoss) + 2.5}
                      fill="#FFFFFF"
                      fontSize={8}
                      fontWeight="black"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      SL {activeSignal.stopLoss.toFixed(digits)}
                    </text>
                  </g>
                )}

              {/* Entry Zone */}
              {activeSignal.entryZone?.optimal &&
                activeSignal.entryZone.optimal >= priceRange.min &&
                activeSignal.entryZone.optimal <= priceRange.max && (
                  <g>
                    <line
                      x1={0}
                      y1={getY(activeSignal.entryZone.optimal)}
                      x2={1000 - yAxisWidth}
                      y2={getY(activeSignal.entryZone.optimal)}
                      stroke="#00D2FF"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={12}
                      y={getY(activeSignal.entryZone.optimal) - 4}
                      fill="#00D2FF"
                      fontSize={8}
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      AI Entry: {activeSignal.entryZone.optimal.toFixed(digits)}
                    </text>
                  </g>
                )}
            </g>
          )}

          {/* 9. REALTIME LIVE BID LASER LINE */}
          {selectedQuote && (
            <g>
              <line
                x1={0}
                y1={getY(selectedQuote.bid)}
                x2={1000 - yAxisWidth}
                y2={getY(selectedQuote.bid)}
                stroke="#00F090"
                strokeWidth={1.2}
                strokeDasharray="2 2"
                opacity={0.9}
              />
              <circle
                cx={1000 - yAxisWidth}
                cy={getY(selectedQuote.bid)}
                r={3}
                fill="#00F090"
                filter="url(#glowGreen)"
              />
              {/* Bid Tag on Y-Axis */}
              <rect
                x={1000 - yAxisWidth}
                y={getY(selectedQuote.bid) - 9}
                width={yAxisWidth}
                height={18}
                fill="#00F090"
                rx={2}
              />
              <text
                x={1000 - yAxisWidth + yAxisWidth / 2}
                y={getY(selectedQuote.bid) + 3.5}
                fill="#08090C"
                fontSize={9.5}
                fontWeight="black"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {selectedQuote.bid.toFixed(digits)}
              </text>
            </g>
          )}

          {/* 10. INTERACTIVE CROSSHAIR */}
          {showCrosshair && mousePos && (
            <g>
              <line
                x1={mousePos.x}
                y1={0}
                x2={mousePos.x}
                y2={chartHeight - xAxisHeight}
                stroke="#475569"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <line
                x1={0}
                y1={mousePos.y}
                x2={1000 - yAxisWidth}
                y2={mousePos.y}
                stroke="#475569"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <rect
                x={1000 - yAxisWidth}
                y={mousePos.y - 9}
                width={yAxisWidth}
                height={18}
                fill="#1E293B"
                stroke="#475569"
                strokeWidth={1}
                rx={2}
              />
              <text
                x={1000 - yAxisWidth + yAxisWidth / 2}
                y={mousePos.y + 3.5}
                fill="#FFFFFF"
                fontSize={9}
                fontWeight="bold"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {getPriceFromY(mousePos.y).toFixed(digits)}
              </text>
              {activeHoverCandle && (
                <g>
                  <rect
                    x={mousePos.x - 28}
                    y={chartHeight - xAxisHeight}
                    width={56}
                    height={16}
                    fill="#1E293B"
                    stroke="#475569"
                    strokeWidth={1}
                    rx={2}
                  />
                  <text
                    x={mousePos.x}
                    y={chartHeight - xAxisHeight + 11.5}
                    fill="#FFFFFF"
                    fontSize={8.5}
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {activeHoverCandle.time}
                  </text>
                </g>
              )}
            </g>
          )}

          {/* 11. SUB-CHART (RSI / MACD) */}
          {subChart !== 'NONE' && (
            <g transform={`translate(0, ${chartHeight})`}>
              <line
                x1={0}
                y1={0}
                x2={1000}
                y2={0}
                stroke="#1C212B"
                strokeWidth={1.5}
              />

              {subChart === 'RSI' && (
                <g>
                  {/* Overbought 70 */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.3}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.3}
                    stroke="#FF3366"
                    strokeWidth={0.8}
                    strokeDasharray="3 3"
                    opacity={0.6}
                  />
                  <text
                    x={1000 - yAxisWidth + 6}
                    y={subChartHeight * 0.3 + 3}
                    fill="#FF3366"
                    fontSize={7.5}
                    fontFamily="monospace"
                  >
                    70 OB
                  </text>

                  {/* Midline 50 */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.5}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.5}
                    stroke="#333D4B"
                    strokeWidth={0.8}
                    strokeDasharray="2 2"
                  />

                  {/* Oversold 30 */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.7}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.7}
                    stroke="#00F090"
                    strokeWidth={0.8}
                    strokeDasharray="3 3"
                    opacity={0.6}
                  />
                  <text
                    x={1000 - yAxisWidth + 6}
                    y={subChartHeight * 0.7 + 3}
                    fill="#00F090"
                    fontSize={7.5}
                    fontFamily="monospace"
                  >
                    30 OS
                  </text>

                  {/* RSI Curve */}
                  <polyline
                    points={displayCandles
                      .filter(c => c.rsi !== undefined)
                      .map((c, i) => {
                        const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                        const x = i * candleWidth + candleWidth / 2;
                        const rsiVal = Math.min(100, Math.max(0, c.rsi!));
                        const y = subChartHeight - (rsiVal / 100) * subChartHeight;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#00D2FF"
                    strokeWidth={1.5}
                  />
                </g>
              )}

              {subChart === 'MACD' && (
                <g>
                  <line
                    x1={0}
                    y1={subChartHeight / 2}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight / 2}
                    stroke="#333D4B"
                    strokeWidth={1}
                  />
                  {displayCandles.map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    const x = i * candleWidth + candleWidth * 0.2;
                    const width = Math.max(1, candleWidth * 0.6);
                    const hist = c.histogram || 0;
                    const hHeight = Math.min(30, Math.abs(hist) * 20000);
                    const isPositive = hist >= 0;
                    const y = isPositive
                      ? subChartHeight / 2 - hHeight
                      : subChartHeight / 2;

                    return (
                      <rect
                        key={`macd-${i}`}
                        x={x}
                        y={y}
                        width={width}
                        height={Math.max(1, hHeight)}
                        fill={isPositive ? '#00F090' : '#FF3366'}
                        opacity={0.85}
                      />
                    );
                  })}
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      {/* 5. BOTTOM STATUS FOOTER */}
      <div className="px-3 py-2 bg-[#11141A] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/50 font-mono">
        <div className="flex items-center gap-1.5">
          <span className="text-white/40">Bars:</span>
          {[30, 55, 90, 120].map(cnt => (
            <button
              key={cnt}
              onClick={() => setVisibleCount(cnt)}
              className={`px-2 py-0.5 rounded ${
                visibleCount === cnt ? 'bg-[#00F090] text-[#08090C] font-bold' : 'bg-white/5 text-white/50 hover:text-white'
              }`}
            >
              {cnt}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                systemHealth.marketDataStatus === 'CONNECTED'
                  ? 'bg-[#00F090] shadow-[0_0_6px_#00F090]'
                  : 'bg-amber-400 animate-pulse'
              }`}
            ></span>
            <span>
              RTT:{' '}
              <strong className={systemHealth.latencyMs <= 120 ? 'text-white' : 'text-amber-400'}>
                {systemHealth.latencyMs > 0 ? `${systemHealth.latencyMs}ms` : '--'}
              </strong>
            </span>
          </div>
          <span>•</span>
          <span>
            Feed:{' '}
            <strong
              className={
                candleSource === 'UNAVAILABLE'
                  ? 'text-red-400'
                  : candleSource === 'CACHED_OFFLINE' || candleSource === 'RETRYING'
                  ? 'text-amber-400'
                  : 'text-[#00F090]'
              }
            >
              {formatCandleSourceLabel(candleSource, isLoading, displayCandles.length > 0)}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
};
