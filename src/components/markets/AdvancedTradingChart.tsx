import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext';
import { Timeframe } from '../../types/trading';
import { ChartType, SubChartType, CandleData } from '../../types/chart';
import { enrichCandleData, detectSmartMoneyConcepts } from '../../utils/technicalIndicators';
import {
  CandlestickChart,
  Activity,
  Layers,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
  Sparkles,
  Zap,
  Shield,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Sliders,
  Check,
  Target,
  Clock,
  Crosshair,
  BarChart2,
  HelpCircle,
} from 'lucide-react';

interface AdvancedTradingChartProps {
  candles: any[];
  isLoading?: boolean;
  onInstantTrade?: (type: 'BUY' | 'SELL') => void;
}

export const AdvancedTradingChart: React.FC<AdvancedTradingChartProps> = ({
  candles: rawCandles,
  isLoading = false,
  onInstantTrade,
}) => {
  const {
    selectedSymbol,
    selectedQuote,
    timeframe,
    setTimeframe,
    signals,
    positions,
    language,
    t,
  } = useTrading();

  // Chart Presentation States
  const [chartType, setChartType] = useState<ChartType>('CANDLE');
  const [subChart, setSubChart] = useState<SubChartType>('RSI');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(60);
  const [scrollOffset, setScrollOffset] = useState<number>(0);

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
  const [timeRemainingSec, setTimeRemainingSec] = useState<number>(180);

  const containerRef = useRef<HTMLDivElement>(null);
  const digits = selectedQuote?.digits || 5;

  const timeframes: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];

  // Countdown timer for next candle close
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeRemainingSec(prev => (prev > 1 ? prev - 1 : 180));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeframe]);

  // Enrich candles with full technical calculations
  const allEnrichedCandles = useMemo(() => {
    return enrichCandleData(rawCandles, digits);
  }, [rawCandles, digits]);

  // Sliced candles based on zoom/pan
  const displayCandles = useMemo(() => {
    if (allEnrichedCandles.length === 0) return [];
    const end = allEnrichedCandles.length - scrollOffset;
    const start = Math.max(0, end - visibleCount);
    return allEnrichedCandles.slice(start, end);
  }, [allEnrichedCandles, visibleCount, scrollOffset]);

  // Smart Money Concepts Detection on visible data
  const smcData = useMemo(() => {
    return detectSmartMoneyConcepts(displayCandles, timeframe);
  }, [displayCandles, timeframe]);

  // Relevant active signals & positions for selected symbol
  const activeSignal = signals.find(s => s.symbol === selectedSymbol && (s.status === 'ACTIVE' || s.status === 'WAITING'));
  const activePos = positions.find(p => p.symbol === selectedSymbol);

  // Price range calculation for chart scaling
  const priceRange = useMemo(() => {
    if (displayCandles.length === 0) {
      const base = selectedQuote ? selectedQuote.bid : 1.08500;
      return { min: base * 0.998, max: base * 1.002, range: base * 0.004 };
    }

    let min = Infinity;
    let max = -Infinity;

    displayCandles.forEach(c => {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
      if (showBB) {
        if (c.upperBB && c.upperBB > max) max = c.upperBB;
        if (c.lowerBB && c.lowerBB < min) min = c.lowerBB;
      }
      if (showEMA) {
        if (c.ema200) {
          if (c.ema200 > max) max = c.ema200;
          if (c.ema200 < min) min = c.ema200;
        }
      }
    });

    // Also include active position/signal levels in visible scale if enabled
    if (showPositionLevels) {
      if (activeSignal) {
        if (activeSignal.stopLoss > 0) min = Math.min(min, activeSignal.stopLoss);
        if (activeSignal.takeProfit1 > 0) max = Math.max(max, activeSignal.takeProfit1);
        if (activeSignal.takeProfit2 > 0) max = Math.max(max, activeSignal.takeProfit2);
      }
      if (activePos) {
        if (activePos.stopLoss > 0) min = Math.min(min, activePos.stopLoss);
        if (activePos.takeProfit > 0) max = Math.max(max, activePos.takeProfit);
      }
    }

    // Add 4% padding top and bottom for spacious luxury layout
    const span = max - min || 0.001;
    const paddedMin = min - span * 0.05;
    const paddedMax = max + span * 0.05;

    return {
      min: paddedMin,
      max: paddedMax,
      range: paddedMax - paddedMin || 0.001,
    };
  }, [displayCandles, showBB, showEMA, showPositionLevels, activeSignal, activePos, selectedQuote]);

  // Volume range calculation
  const maxVolume = useMemo(() => {
    if (displayCandles.length === 0) return 1000;
    return Math.max(...displayCandles.map(c => c.volume || 0), 1000);
  }, [displayCandles]);

  // SVG Dimension Constants
  const chartHeight = 360;
  const subChartHeight = subChart !== 'NONE' ? 90 : 0;
  const totalSvgHeight = chartHeight + subChartHeight;
  const yAxisWidth = 68;
  const xAxisHeight = 24;

  // Coordinate conversion helper
  const getY = (price: number) => {
    const ratio = (price - priceRange.min) / priceRange.range;
    return chartHeight - xAxisHeight - ratio * (chartHeight - xAxisHeight - 20) - 10;
  };

  const getPriceFromY = (y: number) => {
    const usableHeight = chartHeight - xAxisHeight - 30;
    const ratio = (chartHeight - xAxisHeight - 10 - y) / usableHeight;
    return priceRange.min + ratio * priceRange.range;
  };

  // Hover candle inspection
  const activeHoverCandle = hoveredCandleIndex !== null && displayCandles[hoveredCandleIndex]
    ? displayCandles[hoveredCandleIndex]
    : displayCandles[displayCandles.length - 1];

  // Format timer
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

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

  // Render Horizontal Grid Lines & Price Axis Labels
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

  return (
    <div
      ref={containerRef}
      id="advanced-trading-chart"
      className={`bg-[#0E1013] border border-white/15 rounded-2xl shadow-2xl overflow-hidden font-mono flex flex-col transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none border-none max-w-none max-h-none h-screen w-screen p-4 bg-[#0A0B0D]'
          : 'relative'
      }`}
    >
      {/* 1. TOP CHART CONTROL RIBBON */}
      <div className="p-3.5 bg-[#14161A] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Symbol Info, Price & Live Spread */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#00FF88] shadow-[0_0_10px_#00FF88] animate-pulse"></div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-1.5">
              {selectedQuote?.displayName || selectedSymbol}
              <span className="text-[10px] text-white/40 uppercase px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                ECN Spot
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`font-bold px-2 py-0.5 rounded ${
                (selectedQuote?.changePercent24h || 0) >= 0
                  ? 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_8px_rgba(0,255,136,0.2)]'
                  : 'bg-[#FF3B3B]/15 text-[#FF3B3B] border border-[#FF3B3B]/30 shadow-[0_0_8px_rgba(255,59,59,0.2)]'
              }`}
            >
              {(selectedQuote?.changePercent24h || 0) >= 0 ? '+' : ''}
              {selectedQuote?.changePercent24h.toFixed(2)}%
            </span>

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-white/50">
              <span>Bid: <strong className="text-white">{selectedQuote?.bid.toFixed(digits)}</strong></span>
              <span>•</span>
              <span>Ask: <strong className="text-white">{selectedQuote?.ask.toFixed(digits)}</strong></span>
              <span>•</span>
              <span className="text-[#F27D26] font-bold">Spread: {selectedQuote?.spreadPips}p</span>
            </div>
          </div>
        </div>

        {/* Center: Timeframe Selector */}
        <div className="flex items-center gap-1 bg-[#0A0B0D] p-1 rounded-lg border border-white/10">
          {timeframes.map(tf => (
            <button
              key={tf}
              id={`tf-btn-${tf}`}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                timeframe === tf
                  ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_8px_rgba(0,255,136,0.3)]'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
            >
              {tf}
            </button>
          ))}

          {/* Candle Close Countdown */}
          <div className="hidden md:flex items-center gap-1 px-2 py-0.5 text-[10px] text-[#00FF88] border-l border-white/10 ml-1">
            <Clock className="w-3 h-3 animate-spin" />
            <span>{formatTimer(timeRemainingSec)}</span>
          </div>
        </div>

        {/* Right: Quick Chart Tools & Fullscreen */}
        <div className="flex items-center gap-1.5">
          {/* Chart Type Selector Dropdown / Pill */}
          <div className="flex items-center bg-[#0A0B0D] p-0.5 rounded-lg border border-white/10 text-[10px]">
            <button
              onClick={() => setChartType('CANDLE')}
              title="Japanese Candlesticks"
              className={`px-2 py-1 rounded ${chartType === 'CANDLE' ? 'bg-white/15 text-[#00FF88] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Candle
            </button>
            <button
              onClick={() => setChartType('HEIKIN_ASHI')}
              title="Heikin Ashi Smoothed"
              className={`px-2 py-1 rounded ${chartType === 'HEIKIN_ASHI' ? 'bg-white/15 text-[#00FF88] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Heikin
            </button>
            <button
              onClick={() => setChartType('AREA_GLOW')}
              title="Area Cyber Glow"
              className={`px-2 py-1 rounded ${chartType === 'AREA_GLOW' ? 'bg-white/15 text-[#00FF88] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Area
            </button>
            <button
              onClick={() => setChartType('HOLLOW_CANDLE')}
              title="Hollow Candles"
              className={`px-2 py-1 rounded ${chartType === 'HOLLOW_CANDLE' ? 'bg-white/15 text-[#00FF88] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              Hollow
            </button>
          </div>

          {/* Zoom Buttons */}
          <div className="hidden sm:flex items-center bg-[#0A0B0D] p-0.5 rounded-lg border border-white/10">
            <button
              onClick={() => setVisibleCount(c => Math.max(25, c - 15))}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setVisibleCount(c => Math.min(150, c + 15))}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => { setVisibleCount(60); setScrollOffset(0); }}
              className="p-1 rounded text-white/50 hover:text-white hover:bg-white/5"
              title="Reset View"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded-lg bg-[#0A0B0D] hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Chart'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-[#00FF88]" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* 2. SECONDARY INDICATORS & SMC TOGGLE BAR */}
      <div className="px-3.5 py-2 bg-[#0E1013] border-b border-white/5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        {/* Left: Indicator Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-white/40 font-bold uppercase tracking-wider text-[9px] mr-1">
            Indicators:
          </span>

          {/* EMA Ribbon */}
          <button
            onClick={() => setShowEMA(!showEMA)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 transition-all ${
              showEMA
                ? 'bg-[#38bdf8]/15 border-[#38bdf8]/50 text-[#38bdf8] font-bold shadow-sm'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]"></span>
            <span>EMA (20/50/200)</span>
          </button>

          {/* Bollinger Bands */}
          <button
            onClick={() => setShowBB(!showBB)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 transition-all ${
              showBB
                ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300 font-bold shadow-sm'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
            <span>Bollinger Bands</span>
          </button>

          {/* SMC Smart Money Concepts */}
          <button
            onClick={() => setShowSMC(!showSMC)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 transition-all ${
              showSMC
                ? 'bg-[#00FF88]/20 border-[#00FF88]/50 text-[#00FF88] font-bold shadow-[0_0_8px_rgba(0,255,136,0.2)]'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3 text-[#00FF88]" />
            <span>SMC Zones & BOS</span>
          </button>

          {/* Fibonacci Golden Pocket */}
          <button
            onClick={() => setShowFibo(!showFibo)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 transition-all ${
              showFibo
                ? 'bg-[#F27D26]/20 border-[#F27D26]/50 text-[#F27D26] font-bold shadow-sm'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <span>Fibo Levels</span>
          </button>

          {/* Volume */}
          <button
            onClick={() => setShowVolume(!showVolume)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 transition-all ${
              showVolume
                ? 'bg-white/10 border-white/20 text-white font-bold'
                : 'bg-white/5 border-white/5 text-white/40 hover:text-white'
            }`}
          >
            <BarChart2 className="w-3 h-3" />
            <span>Volume</span>
          </button>
        </div>

        {/* Right: Sub-chart Selectors & Position Overlay */}
        <div className="flex items-center gap-2">
          {/* Subchart Switcher */}
          <div className="flex items-center bg-[#14161A] p-0.5 rounded-lg border border-white/10">
            <button
              onClick={() => setSubChart('RSI')}
              className={`px-2 py-0.5 rounded ${subChart === 'RSI' ? 'bg-[#00FF88] text-[#0A0B0D] font-bold' : 'text-white/40 hover:text-white'}`}
            >
              RSI (14)
            </button>
            <button
              onClick={() => setSubChart('MACD')}
              className={`px-2 py-0.5 rounded ${subChart === 'MACD' ? 'bg-[#38bdf8] text-[#0A0B0D] font-bold' : 'text-white/40 hover:text-white'}`}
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

          {/* Position Levels Toggle */}
          <button
            onClick={() => setShowPositionLevels(!showPositionLevels)}
            title="Toggle Active Signal & Position Target Lines"
            className={`p-1.5 rounded-md border ${
              showPositionLevels ? 'bg-[#00FF88]/10 border-[#00FF88]/30 text-[#00FF88]' : 'bg-white/5 border-white/5 text-white/30'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3. OHLCV LIVE HUD READOUT BANNER */}
      <div className="px-3.5 py-1.5 bg-[#0A0B0D] border-b border-white/5 flex flex-wrap items-center justify-between text-[10px] text-white/70 font-mono">
        <div className="flex items-center gap-3 overflow-x-auto py-0.5">
          <span className="text-white/40">{activeHoverCandle?.time || 'Live'}</span>
          <span>O: <strong className="text-white">{activeHoverCandle?.open.toFixed(digits)}</strong></span>
          <span>H: <strong className="text-[#00FF88]">{activeHoverCandle?.high.toFixed(digits)}</strong></span>
          <span>L: <strong className="text-[#FF3B3B]">{activeHoverCandle?.low.toFixed(digits)}</strong></span>
          <span>C: <strong className={activeHoverCandle?.close >= activeHoverCandle?.open ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}>
            {activeHoverCandle?.close.toFixed(digits)}
          </strong></span>
          <span>Vol: <strong className="text-white/90">{activeHoverCandle?.volume.toLocaleString()}</strong></span>
          
          {showEMA && activeHoverCandle?.ema20 && (
            <span className="text-[#38bdf8] hidden md:inline">EMA20: {activeHoverCandle.ema20.toFixed(digits)}</span>
          )}
          {showEMA && activeHoverCandle?.ema50 && (
            <span className="text-[#F27D26] hidden md:inline">EMA50: {activeHoverCandle.ema50.toFixed(digits)}</span>
          )}
          {subChart === 'RSI' && activeHoverCandle?.rsi && (
            <span className="text-[#38bdf8]">RSI: <strong>{activeHoverCandle.rsi.toFixed(1)}</strong></span>
          )}
          {subChart === 'MACD' && activeHoverCandle?.histogram !== undefined && (
            <span className={activeHoverCandle.histogram >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}>
              MACD Hist: {activeHoverCandle.histogram > 0 ? '+' : ''}{activeHoverCandle.histogram.toFixed(digits + 1)}
            </span>
          )}
        </div>

        {/* SMC Regime Tag */}
        {showSMC && (
          <div className="hidden lg:flex items-center gap-1.5 text-[9px] text-[#00FF88] uppercase font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping"></span>
            <span>H1 Liquidity Sweep • OB Demand Active</span>
          </div>
        )}
      </div>

      {/* 4. MAIN INTERACTIVE SVG CHART CANVAS */}
      <div className="relative flex-1 w-full bg-[#0A0B0D] select-none overflow-hidden cursor-crosshair">
        {isLoading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0A0B0D]/75 backdrop-blur-xs text-xs text-[#00FF88] font-mono gap-2">
            <div className="w-4 h-4 rounded-full border-2 border-[#00FF88] border-t-transparent animate-spin"></div>
            <span>{t.common.loading}...</span>
          </div>
        )}

        {/* Watermark Logo & Pair in Background */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03]">
          <span className="text-[120px] font-black tracking-widest text-white uppercase font-mono">
            {selectedSymbol}
          </span>
        </div>

        {/* Fast 1-Click Buy / Sell Floating Quick Pad on top right of chart */}
        {onInstantTrade && (
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-[#0E1013]/90 backdrop-blur-md p-1.5 rounded-xl border border-white/15 shadow-xl">
            <button
              onClick={() => onInstantTrade('BUY')}
              className="px-3 py-1.5 rounded-lg bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-black text-xs uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(0,255,136,0.35)] active:scale-95 transition-all"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>BUY</span>
              <span className="text-[10px] opacity-80">{selectedQuote?.ask.toFixed(digits)}</span>
            </button>

            <button
              onClick={() => onInstantTrade('SELL')}
              className="px-3 py-1.5 rounded-lg bg-[#FF3B3B] hover:bg-[#FF3B3B]/90 text-white font-black text-xs uppercase flex items-center gap-1 shadow-[0_0_10px_rgba(255,59,59,0.35)] active:scale-95 transition-all"
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>SELL</span>
              <span className="text-[10px] opacity-80">{selectedQuote?.bid.toFixed(digits)}</span>
            </button>
          </div>
        )}

        {/* SVG Drawing Canvas */}
        <svg
          className="w-full h-full min-h-[360px]"
          viewBox={`0 0 1000 ${totalSvgHeight}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <defs>
            {/* Gradients */}
            <linearGradient id="areaCyberGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00FF88" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#00FF88" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#00FF88" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id="bbGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.05" />
            </linearGradient>

            <linearGradient id="rsiGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id="demandObGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#00FF88" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#00FF88" stopOpacity="0.05" />
            </linearGradient>

            <linearGradient id="supplyObGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FF3B3B" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#FF3B3B" stopOpacity="0.05" />
            </linearGradient>

            <filter id="glowGreen" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            <filter id="glowRed" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* 1. HORIZONTAL GRID LINES & PRICE LABELS */}
          {gridLines.map((gl, i) => (
            <g key={i}>
              <line
                x1={0}
                y1={gl.y}
                x2={1000 - yAxisWidth}
                y2={gl.y}
                stroke="#1E222B"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <text
                x={1000 - yAxisWidth + 8}
                y={gl.y + 3.5}
                fill="#556070"
                fontSize={10}
                fontFamily="monospace"
              >
                {gl.price.toFixed(digits)}
              </text>
            </g>
          ))}

          {/* Y-Axis Dividing Border */}
          <line
            x1={1000 - yAxisWidth}
            y1={0}
            x2={1000 - yAxisWidth}
            y2={chartHeight - xAxisHeight}
            stroke="#222733"
            strokeWidth={1}
          />

          {/* 2. SMART MONEY CONCEPTS (SMC) OVERLAYS */}
          {showSMC && displayCandles.length > 0 && (
            <>
              {/* Order Blocks (Demand / Supply Zones) */}
              {smcData.orderBlocks.map(ob => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = ob.startIndex * candleWidth;
                const width = (1000 - yAxisWidth) - startX;
                const topY = getY(ob.topPrice);
                const botY = getY(ob.bottomPrice);
                const height = Math.max(4, Math.abs(botY - topY));
                const isDemand = ob.type === 'BULLISH_DEMAND';

                return (
                  <g key={ob.id}>
                    <rect
                      x={startX}
                      y={Math.min(topY, botY)}
                      width={width}
                      height={height}
                      fill={isDemand ? 'url(#demandObGradient)' : 'url(#supplyObGradient)'}
                      stroke={isDemand ? '#00FF88' : '#FF3B3B'}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                      opacity={ob.mitigated ? 0.4 : 0.85}
                    />
                    <text
                      x={startX + 6}
                      y={Math.min(topY, botY) + 11}
                      fill={isDemand ? '#00FF88' : '#FF3B3B'}
                      fontSize={8.5}
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {ob.label} {ob.mitigated ? '(Mitigated)' : '(Fresh)'}
                    </text>
                  </g>
                );
              })}

              {/* Fair Value Gaps (FVG) */}
              {smcData.fvgList.map(fvg => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = fvg.index * candleWidth;
                const width = Math.min(300, (1000 - yAxisWidth) - startX);
                const topY = getY(fvg.topPrice);
                const botY = getY(fvg.bottomPrice);
                const height = Math.max(3, Math.abs(botY - topY));
                const isBull = fvg.type === 'BULLISH';

                return (
                  <g key={fvg.id}>
                    <rect
                      x={startX}
                      y={Math.min(topY, botY)}
                      width={width}
                      height={height}
                      fill={isBull ? '#00FF88' : '#F27D26'}
                      fillOpacity={0.12}
                      stroke={isBull ? '#00FF88' : '#F27D26'}
                      strokeWidth={0.75}
                      strokeDasharray="2 2"
                    />
                    <text
                      x={startX + 4}
                      y={Math.min(topY, botY) + 9}
                      fill={isBull ? '#00FF88' : '#F27D26'}
                      fontSize={7.5}
                      fontFamily="monospace"
                    >
                      FVG {isBull ? 'Bullish' : 'Bearish'}
                    </text>
                  </g>
                );
              })}

              {/* BOS & CHoCH Structural Breakout Lines */}
              {smcData.structures.filter(s => s.type.startsWith('BOS')).map(st => {
                const y = getY(st.price);
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const startX = Math.max(0, (st.index - 5) * candleWidth);
                const endX = Math.min(1000 - yAxisWidth, (st.index + 8) * candleWidth);
                const isBull = st.type === 'BOS_BULL';

                return (
                  <g key={st.id}>
                    <line
                      x1={startX}
                      y1={y}
                      x2={endX}
                      y2={y}
                      stroke={isBull ? '#00FF88' : '#FF3B3B'}
                      strokeWidth={1.5}
                      strokeDasharray="2 2"
                    />
                    <rect
                      x={endX - 32}
                      y={y - 8}
                      width={30}
                      height={14}
                      rx={3}
                      fill={isBull ? '#00FF88' : '#FF3B3B'}
                    />
                    <text
                      x={endX - 17}
                      y={y + 2.5}
                      fill="#0A0B0D"
                      fontSize={8}
                      fontWeight="bold"
                      textAnchor="middle"
                      fontFamily="monospace"
                    >
                      {st.label}
                    </text>
                  </g>
                );
              })}
            </>
          )}

          {/* 3. FIBONACCI RETRACEMENT LEVELS */}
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
                  stroke={fib.isGoldenPocket ? '#F27D26' : '#556070'}
                  strokeWidth={fib.isGoldenPocket ? 1.5 : 1}
                  strokeDasharray={fib.isGoldenPocket ? 'none' : '3 3'}
                />
                <text
                  x={10}
                  y={y - 3}
                  fill={fib.isGoldenPocket ? '#F27D26' : '#8892A0'}
                  fontSize={8.5}
                  fontWeight={fib.isGoldenPocket ? 'bold' : 'normal'}
                  fontFamily="monospace"
                >
                  {fib.label} ({fib.price.toFixed(digits)})
                </text>
              </g>
            );
          })}

          {/* 4. BOLLINGER BANDS CLOUD & BOUNDARIES */}
          {showBB && displayCandles.length > 1 && (
            <g>
              {/* Upper & Lower Polygon Cloud */}
              <polygon
                points={`
                  ${displayCandles
                    .filter(c => c.upperBB !== undefined)
                    .map((c, i) => {
                      const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                      const x = i * candleWidth + candleWidth / 2;
                      const y = getY(c.upperBB!);
                      return `${x},${y}`;
                    })
                    .join(' ')}
                  ${displayCandles
                    .filter(c => c.lowerBB !== undefined)
                    .reverse()
                    .map((c, i) => {
                      const actualIdx = displayCandles.length - 1 - i;
                      const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                      const x = actualIdx * candleWidth + candleWidth / 2;
                      const y = getY(c.lowerBB!);
                      return `${x},${y}`;
                    })
                    .join(' ')}
                `}
                fill="url(#bbGradient)"
              />

              {/* Upper Line */}
              <polyline
                points={displayCandles
                  .filter(c => c.upperBB !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.upperBB!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#6366f1"
                strokeWidth={1}
                strokeDasharray="3 3"
              />

              {/* Lower Line */}
              <polyline
                points={displayCandles
                  .filter(c => c.lowerBB !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.lowerBB!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#6366f1"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            </g>
          )}

          {/* 5. EMA RIBBONS (20, 50, 200) */}
          {showEMA && displayCandles.length > 1 && (
            <g>
              {/* EMA 200 Baseline (Purple) */}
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
                strokeWidth={1.5}
                opacity={0.8}
              />

              {/* EMA 50 (Amber) */}
              <polyline
                points={displayCandles
                  .filter(c => c.ema50 !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.ema50!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#F27D26"
                strokeWidth={1.2}
                opacity={0.85}
              />

              {/* EMA 20 (Cyan) */}
              <polyline
                points={displayCandles
                  .filter(c => c.ema20 !== undefined)
                  .map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    return `${i * candleWidth + candleWidth / 2},${getY(c.ema20!)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.5}
              />
            </g>
          )}

          {/* 6. VOLUME SUB-BARS (Bottom of Main Chart) */}
          {showVolume && displayCandles.length > 0 && (
            <g opacity={0.65}>
              {displayCandles.map((c, i) => {
                const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                const x = i * candleWidth + candleWidth * 0.15;
                const width = Math.max(1, candleWidth * 0.7);
                const volHeight = ((c.volume || 1000) / maxVolume) * 45;
                const y = chartHeight - xAxisHeight - volHeight;
                const isBull = c.close >= c.open;

                return (
                  <rect
                    key={`vol-${i}`}
                    x={x}
                    y={y}
                    width={width}
                    height={volHeight}
                    fill={isBull ? '#00FF88' : '#FF3B3B'}
                    opacity={0.35}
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
                stroke="#00FF88"
                strokeWidth={2}
                filter="url(#glowGreen)"
              />
            </g>
          ) : (
            /* Candlestick / Heikin Ashi / Hollow Candles */
            displayCandles.map((c, i) => {
              const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
              const x = i * candleWidth + candleWidth * 0.15;
              const width = Math.max(1.5, candleWidth * 0.7);
              const centerX = i * candleWidth + candleWidth / 2;

              // Use standard or Heikin-Ashi transformed prices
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
              const color = isBull ? '#00FF88' : '#FF3B3B';

              return (
                <g key={`candle-${i}`} className="transition-opacity">
                  {/* High - Low Wick */}
                  <line
                    x1={centerX}
                    y1={highY}
                    x2={centerX}
                    y2={lowY}
                    stroke={color}
                    strokeWidth={1}
                    opacity={0.85}
                  />

                  {/* Open - Close Rectangular Body */}
                  <rect
                    x={x}
                    y={bodyTop}
                    width={width}
                    height={bodyHeight}
                    rx={width > 6 ? 1 : 0}
                    fill={isHollow ? 'none' : color}
                    stroke={color}
                    strokeWidth={isHollow ? 1.5 : 0}
                    filter={i === displayCandles.length - 1 ? (isBull ? 'url(#glowGreen)' : 'url(#glowRed)') : undefined}
                  />
                </g>
              );
            })
          )}

          {/* 8. ACTIVE SIGNAL / POSITION LEVELS OVERLAY */}
          {showPositionLevels && (activeSignal || activePos) && (
            <g>
              {/* If active Signal exists */}
              {activeSignal && (
                <>
                  {/* Take Profit 1 */}
                  {activeSignal.takeProfit1 > 0 && (
                    <g>
                      <line
                        x1={0}
                        y1={getY(activeSignal.takeProfit1)}
                        x2={1000 - yAxisWidth}
                        y2={getY(activeSignal.takeProfit1)}
                        stroke="#00FF88"
                        strokeWidth={1.5}
                        strokeDasharray="4 2"
                      />
                      <rect
                        x={1000 - yAxisWidth - 95}
                        y={getY(activeSignal.takeProfit1) - 9}
                        width={90}
                        height={16}
                        rx={3}
                        fill="#00FF88"
                      />
                      <text
                        x={1000 - yAxisWidth - 50}
                        y={getY(activeSignal.takeProfit1) + 2.5}
                        fill="#0A0B0D"
                        fontSize={8.5}
                        fontWeight="bold"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        TP1 {activeSignal.takeProfit1.toFixed(digits)}
                      </text>
                    </g>
                  )}

                  {/* Stop Loss */}
                  {activeSignal.stopLoss > 0 && (
                    <g>
                      <line
                        x1={0}
                        y1={getY(activeSignal.stopLoss)}
                        x2={1000 - yAxisWidth}
                        y2={getY(activeSignal.stopLoss)}
                        stroke="#FF3B3B"
                        strokeWidth={1.5}
                        strokeDasharray="4 2"
                      />
                      <rect
                        x={1000 - yAxisWidth - 95}
                        y={getY(activeSignal.stopLoss) - 9}
                        width={90}
                        height={16}
                        rx={3}
                        fill="#FF3B3B"
                      />
                      <text
                        x={1000 - yAxisWidth - 50}
                        y={getY(activeSignal.stopLoss) + 2.5}
                        fill="#FFFFFF"
                        fontSize={8.5}
                        fontWeight="bold"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        SL {activeSignal.stopLoss.toFixed(digits)}
                      </text>
                    </g>
                  )}

                  {/* Entry Zone Line */}
                  {activeSignal.entryZone?.optimal && (
                    <g>
                      <line
                        x1={0}
                        y1={getY(activeSignal.entryZone.optimal)}
                        x2={1000 - yAxisWidth}
                        y2={getY(activeSignal.entryZone.optimal)}
                        stroke="#38bdf8"
                        strokeWidth={1.2}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={15}
                        y={getY(activeSignal.entryZone.optimal) - 4}
                        fill="#38bdf8"
                        fontSize={8.5}
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        Entry AI: {activeSignal.entryZone.optimal.toFixed(digits)} (R:R {activeSignal.riskRewardRatio}:1)
                      </text>
                    </g>
                  )}
                </>
              )}
            </g>
          )}

          {/* 9. REALTIME LIVE BID / ASK LASER LINE */}
          {selectedQuote && (
            <g>
              <line
                x1={0}
                y1={getY(selectedQuote.bid)}
                x2={1000 - yAxisWidth}
                y2={getY(selectedQuote.bid)}
                stroke="#00FF88"
                strokeWidth={1.2}
                strokeDasharray="2 2"
                opacity={0.9}
              />
              <circle
                cx={1000 - yAxisWidth}
                cy={getY(selectedQuote.bid)}
                r={3}
                fill="#00FF88"
                filter="url(#glowGreen)"
              />
              {/* Bid Badge on Y-Axis */}
              <rect
                x={1000 - yAxisWidth}
                y={getY(selectedQuote.bid) - 9}
                width={yAxisWidth}
                height={18}
                fill="#00FF88"
                rx={2}
              />
              <text
                x={1000 - yAxisWidth + 34}
                y={getY(selectedQuote.bid) + 3.5}
                fill="#0A0B0D"
                fontSize={9.5}
                fontWeight="black"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {selectedQuote.bid.toFixed(digits)}
              </text>
            </g>
          )}

          {/* 10. INTERACTIVE CROSSHAIR HUD */}
          {showCrosshair && mousePos && (
            <g>
              {/* Vertical Crosshair Line */}
              <line
                x1={mousePos.x}
                y1={0}
                x2={mousePos.x}
                y2={chartHeight - xAxisHeight}
                stroke="#556070"
                strokeWidth={1}
                strokeDasharray="3 3"
              />

              {/* Horizontal Crosshair Line */}
              <line
                x1={0}
                y1={mousePos.y}
                x2={1000 - yAxisWidth}
                y2={mousePos.y}
                stroke="#556070"
                strokeWidth={1}
                strokeDasharray="3 3"
              />

              {/* Price Tag Badge on Right Y-Axis */}
              <rect
                x={1000 - yAxisWidth}
                y={mousePos.y - 9}
                width={yAxisWidth}
                height={18}
                fill="#1E232F"
                stroke="#556070"
                strokeWidth={1}
                rx={2}
              />
              <text
                x={1000 - yAxisWidth + 34}
                y={mousePos.y + 3.5}
                fill="#FFFFFF"
                fontSize={9.5}
                fontWeight="bold"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {getPriceFromY(mousePos.y).toFixed(digits)}
              </text>

              {/* Time Tag Badge on Bottom X-Axis */}
              {activeHoverCandle && (
                <g>
                  <rect
                    x={mousePos.x - 30}
                    y={chartHeight - xAxisHeight}
                    width={60}
                    height={16}
                    fill="#1E232F"
                    stroke="#556070"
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

          {/* 11. SUB-CHART PANEL (RSI / MACD / ATR) */}
          {subChart !== 'NONE' && (
            <g transform={`translate(0, ${chartHeight})`}>
              {/* Subchart Divider Line */}
              <line
                x1={0}
                y1={0}
                x2={1000}
                y2={0}
                stroke="#222733"
                strokeWidth={1.5}
              />

              {/* RSI (14) Sub-Chart */}
              {subChart === 'RSI' && (
                <g>
                  {/* Overbought 70 Level */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.3}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.3}
                    stroke="#FF3B3B"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={0.6}
                  />
                  <text
                    x={1000 - yAxisWidth + 6}
                    y={subChartHeight * 0.3 + 3}
                    fill="#FF3B3B"
                    fontSize={8}
                    fontFamily="monospace"
                  >
                    70 (OB)
                  </text>

                  {/* Midline 50 */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.5}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.5}
                    stroke="#444E5E"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />

                  {/* Oversold 30 Level */}
                  <line
                    x1={0}
                    y1={subChartHeight * 0.7}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight * 0.7}
                    stroke="#00FF88"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={0.6}
                  />
                  <text
                    x={1000 - yAxisWidth + 6}
                    y={subChartHeight * 0.7 + 3}
                    fill="#00FF88"
                    fontSize={8}
                    fontFamily="monospace"
                  >
                    30 (OS)
                  </text>

                  {/* RSI Curve Line */}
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
                    stroke="#38bdf8"
                    strokeWidth={1.5}
                  />
                </g>
              )}

              {/* MACD (12, 26, 9) Sub-Chart */}
              {subChart === 'MACD' && (
                <g>
                  {/* Zero Line */}
                  <line
                    x1={0}
                    y1={subChartHeight / 2}
                    x2={1000 - yAxisWidth}
                    y2={subChartHeight / 2}
                    stroke="#444E5E"
                    strokeWidth={1}
                  />

                  {/* MACD Histogram Bars */}
                  {displayCandles.map((c, i) => {
                    const candleWidth = (1000 - yAxisWidth) / displayCandles.length;
                    const x = i * candleWidth + candleWidth * 0.2;
                    const width = Math.max(1, candleWidth * 0.6);
                    const hist = c.histogram || 0;
                    const hHeight = Math.min(35, Math.abs(hist) * 20000);
                    const isPositive = hist >= 0;
                    const y = isPositive
                      ? subChartHeight / 2 - hHeight
                      : subChartHeight / 2;

                    return (
                      <rect
                        key={`macd-bar-${i}`}
                        x={x}
                        y={y}
                        width={width}
                        height={Math.max(1, hHeight)}
                        fill={isPositive ? '#00FF88' : '#FF3B3B'}
                        opacity={0.8}
                      />
                    );
                  })}
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      {/* 5. BOTTOM TIMEFRAME SCRUBBER & STATUS FOOTER */}
      <div className="p-2.5 bg-[#14161A] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/50 font-mono">
        <div className="flex items-center gap-2">
          <span>Range:</span>
          {[30, 60, 100, 150].map(cnt => (
            <button
              key={cnt}
              onClick={() => setVisibleCount(cnt)}
              className={`px-2 py-0.5 rounded ${
                visibleCount === cnt ? 'bg-[#00FF88] text-[#0A0B0D] font-bold' : 'bg-white/5 text-white/50 hover:text-white'
              }`}
            >
              {cnt} Bars
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] shadow-[0_0_6px_#00FF88]"></span>
            <span>Ultra Low Latency Feed: <strong>1.2ms</strong></span>
          </div>
          <span>•</span>
          <span>Feed: <strong>ECN Institutional Prime</strong></span>
        </div>
      </div>
    </div>
  );
};
