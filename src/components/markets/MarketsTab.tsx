import React, { useState, useEffect, useRef } from 'react';
import { useTrading } from '../../context/TradingContext';
import { enrichCandleData, detectSmartMoneyConcepts } from '../../utils/technicalIndicators';
import {
  getPersistedCandles,
  getMemoryCachedCandles,
  persistCandles,
} from '../../pwa/offlineCacheDb';
import { pwaRequestManager } from '../../pwa/requestManager';
import {
  getContractSpec,
  getPipValuePerLotUSD,
  calculateRequiredMarginUSD,
  calculateSafeRiskLotSize,
  formatUsd,
} from '../../utils/tradingMath';
import {
  Search,
  Layers,
  Zap,
  Maximize2,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  BarChart3,
  Flame,
} from 'lucide-react';
import { AdvancedTradingChart } from './AdvancedTradingChart';
import { MarketClockRadarWidget } from './MarketClockRadarWidget';
import { DepthOfMarketDOM } from './DepthOfMarketDOM';
import { MultiTimeframeHeatmap } from './MultiTimeframeHeatmap';

export const MarketsTab: React.FC = () => {
  const {
    quotes,
    selectedSymbol,
    setSelectedSymbol,
    selectedQuote,
    currencyStrengths,
    timeframe,
    account,
    riskSettings,
    executeOrder,
    openOrderModal,
    pwaLifecycle,
    systemHealth,
    t,
  } = useTrading();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'ALL' | 'MAJORS' | 'METALS' | 'CRYPTO'>('ALL');

  const loadCandlesFnRef = useRef<((resetCircuit?: boolean) => void) | null>(null);
  const candlesRef = useRef<any[]>([]);
  const lastCandleResumeRef = useRef<number>(pwaLifecycle.lastResumeAt);
  const lastRecoverySyncRef = useRef<number>(systemHealth.lastRecoveryEvent?.completedAt || 0);
  const wasOnlineRef = useRef<boolean>(pwaLifecycle.isOnline);

  const [candles, setCandles] = useState<any[]>(() => {
    const mem = getMemoryCachedCandles(selectedSymbol, timeframe);
    return mem?.candles || [];
  });
  const [candleSource, setCandleSource] = useState<string>(() => {
    const mem = getMemoryCachedCandles(selectedSymbol, timeframe);
    return mem?.candles?.length ? mem.source : 'LOADING';
  });
  const [isLoadingCandles, setIsLoadingCandles] = useState<boolean>(() => {
    const mem = getMemoryCachedCandles(selectedSymbol, timeframe);
    return !(mem?.candles?.length);
  });
  const [candleSyncError, setCandleSyncError] = useState<boolean>(false);

  // Keep candlesRef aligned for retry/fallback status checks
  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

  // Order Pad State
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY');
  const [riskPercent, setRiskPercent] = useState<number>(riskSettings.riskPerTradePercent || 0.5);
  const [customLots, setCustomLots] = useState<number>(0.5);
  const [customSlPips, setCustomSlPips] = useState<number>(30);
  const [customTpPips, setCustomTpPips] = useState<number>(75);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch & Synchronize REAL OHLCV candles with IndexedDB L1/L2 hydration + single-flight timeout & jittered retry
  useEffect(() => {
    let isMounted = true;
    let activeController: AbortController | null = null;
    const supersededControllers = new WeakSet<AbortController>();
    let inFlightStartedAt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

    const memHit = getMemoryCachedCandles(selectedSymbol, timeframe);
    if (memHit && memHit.candles.length > 0) {
      setCandles(memHit.candles);
      setCandleSource(memHit.source);
      setIsLoadingCandles(false);
      setCandleSyncError(false);
    } else {
      setCandles([]);
      setCandleSource('LOADING');
      setIsLoadingCandles(true);
      setCandleSyncError(false);

      // Hydrate from IndexedDB asynchronously while live network request starts
      getPersistedCandles(selectedSymbol, timeframe)
        .then(idbHit => {
          if (!isMounted || !idbHit || idbHit.candles.length === 0) return;
          setCandles(prev => (prev.length > 0 ? prev : idbHit.candles));
          setCandleSource(prev =>
            prev === 'LOADING' || prev === 'RETRYING' || prev === 'UNAVAILABLE'
              ? typeof navigator !== 'undefined' && navigator.onLine === false
                ? 'CACHED_OFFLINE'
                : idbHit.source
              : prev
          );
          setIsLoadingCandles(false);
        })
        .catch(() => {});
    }

    const loadCandles = (isManualOrNewCycle = false, fromBackgroundTick = false, resetBreaker = false) => {
      if (!isMounted) return;

      // Prevent background timer from aborting healthy in-flight requests on slower mobile networks
      if (fromBackgroundTick && activeController && Date.now() - inFlightStartedAt < 9000) {
        return;
      }

      if (resetBreaker) {
        pwaRequestManager.resetCircuit('candles');
      }

      if (isManualOrNewCycle) {
        retryAttempt = 0;
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        setCandleSyncError(false);
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsLoadingCandles(false);
        setCandleSource(candlesRef.current.length > 0 ? 'CACHED_OFFLINE' : 'UNAVAILABLE');
        setCandleSyncError(candlesRef.current.length === 0);
        return;
      }

      if (activeController) {
        supersededControllers.add(activeController);
        activeController.abort();
      }
      const controller = new AbortController();
      activeController = controller;
      inFlightStartedAt = Date.now();

      if (candlesRef.current.length === 0) {
        setIsLoadingCandles(true);
      }

      pwaRequestManager
        .requestJson<any>(
          `/api/market/candles?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${encodeURIComponent(timeframe)}`,
          {
            signal: controller.signal,
            timeoutMs: 8500,
            retries: 0,
            circuitKey: 'candles',
          }
        )
        .then(data => {
          if (!isMounted || controller.signal.aborted || supersededControllers.has(controller)) return;
          if (data?.candles && Array.isArray(data.candles) && data.candles.length > 0) {
            const src = data.source || 'LIVE_OHLCV';
            retryAttempt = 0;
            activeController = null;
            setCandles(data.candles);
            setCandleSource(src);
            setIsLoadingCandles(false);
            setCandleSyncError(false);
            persistCandles(selectedSymbol, timeframe, data.candles, src, data.fetchedAt || Date.now()).catch(() => {});
            return;
          }
          throw new Error('EMPTY_CANDLES');
        })
        .catch(err => {
          if (!isMounted || supersededControllers.has(controller)) return;
          if (activeController === controller) {
            activeController = null;
          }
          if (err?.name === 'AbortError' && controller.signal.aborted) {
            return;
          }
          const isCircuitOpen = typeof err?.message === 'string' && err.message.startsWith('CIRCUIT_OPEN:');
          if (retryAttempt < 3 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
            const baseDelay = isCircuitOpen ? 12500 : [1200, 2600, 4800][retryAttempt] || 4800;
            const jitter = Math.floor(Math.random() * 400);
            retryAttempt += 1;
            if (candlesRef.current.length === 0) {
              setCandleSource('RETRYING');
              setIsLoadingCandles(true);
            }
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(() => {
              loadCandles(false, false, false);
            }, baseDelay + jitter);
            return;
          }
          setIsLoadingCandles(false);
          setCandleSyncError(candlesRef.current.length === 0);
          setCandleSource(prev =>
            candlesRef.current.length > 0
              ? prev === 'LOADING' || prev === 'RETRYING'
                ? 'CACHED_OFFLINE'
                : prev
              : 'UNAVAILABLE'
          );
        });
    };

    loadCandlesFnRef.current = (resetCircuit = false) => loadCandles(true, false, resetCircuit);
    loadCandles(true, false, false);

    // Background sync every 15 seconds (aligned with backend cache TTL and mobile battery)
    const syncInterval = setInterval(() => {
      if (isMounted && !document.hidden && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        loadCandles(false, true, false);
      }
    }, 15000);

    return () => {
      isMounted = false;
      loadCandlesFnRef.current = null;
      clearInterval(syncInterval);
      if (retryTimer) clearTimeout(retryTimer);
      if (activeController) {
        supersededControllers.add(activeController);
        activeController.abort();
      }
    };
  }, [selectedSymbol, timeframe]);

  // Immediately re-sync OHLCV bars on PWA foreground resume, online reconnect transitions, or network handoff
  useEffect(() => {
    if (pwaLifecycle.lastResumeAt !== lastCandleResumeRef.current) {
      lastCandleResumeRef.current = pwaLifecycle.lastResumeAt;
      if (pwaLifecycle.isOnline) {
        loadCandlesFnRef.current?.();
      }
    }
  }, [pwaLifecycle.lastResumeAt, pwaLifecycle.isOnline]);

  useEffect(() => {
    const prevOnline = wasOnlineRef.current;
    wasOnlineRef.current = pwaLifecycle.isOnline;
    if (!prevOnline && pwaLifecycle.isOnline) {
      loadCandlesFnRef.current?.();
    }
  }, [pwaLifecycle.isOnline]);

  useEffect(() => {
    const completedAt = systemHealth.lastRecoveryEvent?.completedAt || 0;
    if (completedAt > 0 && completedAt !== lastRecoverySyncRef.current) {
      lastRecoverySyncRef.current = completedAt;
      loadCandlesFnRef.current?.();
    }
  }, [systemHealth.lastRecoveryEvent?.completedAt]);

  // Filter quotes aligned with real backend PAIR_CONFIGS instruments
  const filteredQuotes = quotes.filter(q => {
    const matchesSearch = q.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.displayName.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (activeCategory === 'MAJORS') {
      return ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD'].includes(q.symbol);
    }
    if (activeCategory === 'METALS') {
      return ['XAUUSD', 'XAGUSD'].includes(q.symbol);
    }
    if (activeCategory === 'CRYPTO') {
      return ['BTCUSD', 'ETHUSD', 'SOLUSD'].includes(q.symbol);
    }
    return true;
  });

  const currentPipValuePerLot = selectedQuote ? getPipValuePerLotUSD(selectedQuote.symbol, quotes) : 0;

  // Auto-calculated Lot Size from Risk % and SL Pips using canonical contract & pip specs
  useEffect(() => {
    if (!selectedQuote || currentPipValuePerLot <= 0) return;
    const spec = getContractSpec(selectedQuote.symbol);
    const dollarRisk = account.balance * (riskPercent / 100);
    const normalizedLot = calculateSafeRiskLotSize(
      dollarRisk,
      customSlPips,
      currentPipValuePerLot,
      spec.minLot,
      Math.min(10.0, spec.maxLot),
      spec.lotStep
    );
    setCustomLots(normalizedLot);
  }, [account.balance, riskPercent, customSlPips, selectedQuote, currentPipValuePerLot]);

  const currentPrice = selectedQuote ? (orderType === 'BUY' ? selectedQuote.ask : selectedQuote.bid) : 0;
  const estimatedMarginUsd = selectedQuote && currentPrice > 0
    ? calculateRequiredMarginUSD(selectedQuote.symbol, customLots, currentPrice, 100, quotes)
    : 0;
  const estimatedMaxLossUsd = customLots * customSlPips * currentPipValuePerLot;
  const estimatedTargetProfitUsd = customLots * customTpPips * currentPipValuePerLot;
  const calculatedSlPrice = selectedQuote
    ? parseFloat((orderType === 'BUY'
        ? currentPrice - (customSlPips * selectedQuote.pipSize)
        : currentPrice + (customSlPips * selectedQuote.pipSize)
      ).toFixed(selectedQuote.digits))
    : 0;

  const calculatedTpPrice = selectedQuote
    ? parseFloat((orderType === 'BUY'
        ? currentPrice + (customTpPips * selectedQuote.pipSize)
        : currentPrice - (customTpPips * selectedQuote.pipSize)
      ).toFixed(selectedQuote.digits))
    : 0;

  const handleExecuteOrderPad = async () => {
    if (!selectedQuote || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await executeOrder({
        symbol: selectedQuote.symbol,
        type: orderType,
        lots: customLots,
        stopLoss: calculatedSlPrice,
        takeProfit: calculatedTpPrice,
        strategyName: 'Manual / Terminal Direct',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInstantTrade = async (type: 'BUY' | 'SELL') => {
    if (!selectedQuote || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await executeOrder({
        symbol: selectedQuote.symbol,
        type,
        lots: customLots,
        stopLoss: calculatedSlPrice,
        takeProfit: calculatedTpPrice,
        strategyName: 'Instant Chart Execution',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* 1. Global Forex Sessions Precision Radar & 24/5 Live Clock */}
      <MarketClockRadarWidget />

      {/* 2. Category Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {(['ALL', 'MAJORS', 'METALS', 'CRYPTO'] as const).map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-lg font-mono text-[10px] uppercase tracking-wider font-bold whitespace-nowrap transition-all border ${
                activeCategory === cat
                  ? 'bg-[#00FF88] text-[#0A0B0D] border-[#00FF88] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                  : 'bg-[#0E1013] text-white/50 hover:text-white border-white/10 hover:border-white/20'
              }`}
            >
              {cat === 'ALL' ? t.markets.allPairs : cat === 'MAJORS' ? t.markets.majors : cat === 'METALS' ? t.markets.metals : 'Crypto Spot'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t.markets.searchPairs}
            className="w-full bg-[#0E1013] border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-white/30 font-mono focus:border-[#00FF88] outline-none"
          />
        </div>
      </div>

      {/* 3. Institutional Trading Chart */}
      <AdvancedTradingChart
        candles={candles}
        isLoading={isLoadingCandles}
        candleSource={candleSource}
        syncError={candleSyncError}
        onInstantTrade={handleInstantTrade}
        onCandleClose={() => loadCandlesFnRef.current?.(false)}
        onRetrySync={() => loadCandlesFnRef.current?.(true)}
      />

      {/* 4. Currency Strength Heatmap & Order Book Depth Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Real-time Currency Strength Heatmap (7 cols) */}
        <div className="lg:col-span-7 bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#F27D26]" />
              <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
                {t.markets.currencyStrength || 'Real-Time Currency Strength Heatmap'}
              </h2>
            </div>
            <span className="text-[9px] font-mono text-white/40">Multi-Cross Relative Delta</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
            {currencyStrengths.slice(0, 8).map(cs => {
              const isBull = cs.score >= 0;
              return (
                <div key={cs.currency} className="bg-[#16171A] p-2.5 rounded border border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">{cs.currency}</span>
                    <span className={`text-[10px] font-bold ${isBull ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                      {isBull ? '+' : ''}{cs.score}
                    </span>
                  </div>
                  <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isBull ? 'bg-[#00FF88]' : 'bg-[#FF3B3B]'}`}
                      style={{ width: `${cs.relativeStrength}%` }}
                    />
                  </div>
                  <div className="text-[8px] text-white/40 uppercase font-semibold truncate">
                    {cs.bias}
                  </div>
                </div>
              );
            })}
          </div>

          {currencyStrengths.length >= 2 && (
            <div className="bg-[#16171A] p-2.5 rounded border border-white/5 flex items-center justify-between text-xs font-mono">
              <span className="text-white/50 text-[10px]">
                Institutional Confluence Setup:
              </span>
              <span className="text-[#00FF88] font-bold text-[11px]">
                Long {currencyStrengths[0]?.currency} vs Short {currencyStrengths[currencyStrengths.length - 1]?.currency}
              </span>
            </div>
          )}
        </div>

        {/* Level 2 ECN Order Book Depth (5 cols) */}
        <div className="lg:col-span-5 bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#00FF88]" />
              <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
                ECN Level 2 Depth ({selectedQuote?.displayName || selectedSymbol})
              </h2>
            </div>
            <span className="text-[9px] font-mono text-[#00FF88] font-bold">
              Spread: {selectedQuote?.spreadPips ?? '--'}p
            </span>
          </div>

          {selectedQuote?.orderBook ? (
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
              {/* Bids */}
              <div className="space-y-1">
                <div className="text-white/40 text-[9px] uppercase pb-1 border-b border-white/5 flex justify-between">
                  <span>Bid (Lots)</span>
                  <span>Price</span>
                </div>
                {selectedQuote.orderBook.bids.slice(0, 4).map((b, i) => (
                  <div key={i} className="flex justify-between items-center py-0.5 px-1 rounded bg-[#00FF88]/5">
                    <span className="text-white/60">{b.lots}L</span>
                    <span className="text-[#00FF88] font-bold">{b.price}</span>
                  </div>
                ))}
              </div>

              {/* Asks */}
              <div className="space-y-1">
                <div className="text-white/40 text-[9px] uppercase pb-1 border-b border-white/5 flex justify-between">
                  <span>Price</span>
                  <span>Ask (Lots)</span>
                </div>
                {selectedQuote.orderBook.asks.slice(0, 4).map((a, i) => (
                  <div key={i} className="flex justify-between items-center py-0.5 px-1 rounded bg-[#FF3B3B]/5">
                    <span className="text-[#FF3B3B] font-bold">{a.price}</span>
                    <span className="text-white/60">{a.lots}L</span>
                  </div>
                ))}
              </div>
            </div>
          ) : selectedQuote ? (
            <div className="space-y-2 text-[11px] font-mono">
              <div className="flex justify-between items-center p-2.5 rounded bg-[#00FF88]/5 border border-[#00FF88]/15">
                <span className="text-white/60">Best Bid (Live Spot)</span>
                <span className="text-[#00FF88] font-bold">{selectedQuote.bid.toFixed(selectedQuote.digits)}</span>
              </div>
              <div className="flex justify-between items-center p-2.5 rounded bg-[#FF3B3B]/5 border border-[#FF3B3B]/15">
                <span className="text-white/60">Best Ask (Live Spot)</span>
                <span className="text-[#FF3B3B] font-bold">{selectedQuote.ask.toFixed(selectedQuote.digits)}</span>
              </div>
              <div className="text-[10px] text-white/40 pt-1">
                Top-of-Book thực tế. Độ sâu L2 chi tiết khả dụng cho các cặp Crypto Spot (Binance Depth).
              </div>
            </div>
          ) : (
            <div className="text-center py-4 text-xs font-mono text-white/30">
              Waiting for live quote feed...
            </div>
          )}
        </div>
      </div>

      {/* 5. Real-Time Multi-Factor Structure Matrix for Selected Pair */}
      {(() => {
        const enriched = candles.length > 0 ? enrichCandleData(candles, selectedQuote?.digits || 5) : [];
        const latest = enriched[enriched.length - 1];
        const smc = candles.length > 10 ? detectSmartMoneyConcepts(enriched, timeframe) : null;
        const rsiVal = latest?.rsi ? Math.round(latest.rsi) : null;
        const emaAligned = latest?.ema20 && latest?.ema50 ? (latest.ema20 > latest.ema50 ? 'Bullish' : 'Bearish') : (selectedQuote?.primaryTrend || 'Neutral');
        const activeObs = smc?.orderBlocks?.length || 0;
        const activeFvgs = smc?.fvgList?.length || 0;
        const latestBos = smc?.structures?.[smc.structures.length - 1];
        const confluenceScore = Math.min(98, Math.max(40,
          50 + (emaAligned === selectedQuote?.primaryTrend ? 18 : 0) + (activeObs > 0 ? 12 : 0) + (activeFvgs > 0 ? 10 : 0) + (rsiVal && rsiVal > 45 && rsiVal < 70 ? 8 : 0)
        ));

        return (
          <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#00FF88]" />
                <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
                  {t.markets.multiTfStructure} ({selectedSymbol} • {timeframe})
                </h2>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 font-bold">
                Technical Confluence: {candles.length > 0 ? `${confluenceScore}/100` : '--'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px] font-mono">
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">EMA 20/50 Trend</span>
                <span className={`font-bold ${emaAligned === 'Bullish' ? 'text-[#00FF88]' : emaAligned === 'Bearish' ? 'text-[#FF3B3B]' : 'text-white/70'}`}>
                  {emaAligned}
                </span>
                <span className="text-[10px] text-white/50 block mt-0.5">{candleSource}</span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Order Blocks & FVGs</span>
                <span className="text-white font-bold">{activeObs} OB / {activeFvgs} FVG</span>
                <span className="text-[10px] text-white/50 block mt-0.5">Detected on {candles.length} bars</span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">RSI (14) Momentum</span>
                <span className={`font-bold ${rsiVal !== null && rsiVal >= 50 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                  {rsiVal !== null ? `RSI ${rsiVal}` : 'Calculating...'}
                </span>
                <span className="text-[10px] text-white/50 block mt-0.5">
                  {rsiVal === null ? 'Pending bars' : rsiVal > 70 ? 'Overbought' : rsiVal < 30 ? 'Oversold' : 'Active Momentum'}
                </span>
              </div>
              <div className="bg-[#16171A] p-3 rounded border border-white/5">
                <span className="text-white/40 block text-[9px] uppercase">Latest Structure</span>
                <span className="text-[#00FF88] font-bold">{latestBos ? latestBos.label : (selectedQuote?.regime || 'Scanning')}</span>
                <span className="text-[10px] text-white/50 block mt-0.5">
                  {latestBos ? `@ ${latestBos.price.toFixed(selectedQuote?.digits || 5)}` : `${selectedQuote?.volatilityPips || 0}p 24h range`}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 6. Execution Order Pad with Risk Calculator */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#F27D26]" />
            <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
              {t.markets.orderPad} & {t.markets.positionSizing}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[9px] font-mono text-[#00FF88] uppercase font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping" />
              Realtime ECN Tick Engine
            </span>
            <button
              onClick={() => openOrderModal({
                symbol: selectedSymbol,
                defaultType: orderType,
                defaultLots: customLots,
              })}
              className="px-2.5 py-1 rounded bg-[#00FF88]/10 hover:bg-[#00FF88]/20 border border-[#00FF88]/30 text-[#00FF88] font-mono text-[10px] font-bold flex items-center gap-1.5 transition-all"
              title="Mở Smart Order Execution Terminal chuyên nghiệp"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Smart Terminal</span>
            </button>
          </div>
        </div>

        {/* Buy / Sell Selector */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setOrderType('BUY')}
            className={`py-3.5 rounded-xl font-mono font-black text-xs uppercase flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
              orderType === 'BUY'
                ? 'bg-gradient-to-r from-[#00FF88] to-[#00F090] text-[#0A0B0D] shadow-[0_0_15px_rgba(0,255,136,0.35)]'
                : 'bg-[#16171A] text-white/60 border border-white/5 hover:text-white hover:bg-white/5'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>{t.markets.buyLong}</span>
            <span className="text-[11px] opacity-90">
              ({selectedQuote ? selectedQuote.ask.toFixed(selectedQuote.digits) : '--'})
            </span>
          </button>
          <button
            onClick={() => setOrderType('SELL')}
            className={`py-3.5 rounded-xl font-mono font-black text-xs uppercase flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
              orderType === 'SELL'
                ? 'bg-gradient-to-r from-[#FF3366] to-[#FF3B3B] text-white shadow-[0_0_15px_rgba(255,51,102,0.35)]'
                : 'bg-[#16171A] text-white/60 border border-white/5 hover:text-white hover:bg-white/5'
            }`}
          >
            <ArrowDownRight className="w-4 h-4" />
            <span>{t.markets.sellShort}</span>
            <span className="text-[11px] opacity-90">
              ({selectedQuote ? selectedQuote.bid.toFixed(selectedQuote.digits) : '--'})
            </span>
          </button>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          {/* Risk % Selector */}
          <div className="bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
            <div className="flex justify-between text-white/50 text-[10px] uppercase">
              <span>{t.markets.riskPerTrade}</span>
              <span className="text-[#00FF88] font-bold">{riskPercent}% (${(account.balance * (riskPercent / 100)).toFixed(0)})</span>
            </div>
            <div className="flex gap-1">
              {[0.25, 0.5, 1.0, 2.0].map(val => (
                <button
                  key={val}
                  onClick={() => setRiskPercent(val)}
                  className={`flex-1 py-1 rounded font-bold text-[10px] transition-all ${
                    riskPercent === val ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_8px_rgba(0,255,136,0.3)]' : 'bg-white/5 text-white/60 hover:text-white'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>

          {/* Stop Loss Input */}
          <div className="bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
            <div className="flex justify-between text-white/50 text-[10px] uppercase">
              <span>{t.markets.slDistance} ({customSlPips} pips)</span>
              <span className="text-[#FF3B3B] font-bold">{calculatedSlPrice}</span>
            </div>
            <input
              type="number"
              value={customSlPips}
              onChange={e => setCustomSlPips(Math.max(5, Number(e.target.value)))}
              className="w-full bg-[#0A0B0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#00FF88] outline-none"
            />
          </div>

          {/* Take Profit Input */}
          <div className="bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
            <div className="flex justify-between text-white/50 text-[10px] uppercase">
              <span>{t.markets.tpDistance} ({customTpPips} pips)</span>
              <span className="text-[#00FF88] font-bold">{calculatedTpPrice}</span>
            </div>
            <input
              type="number"
              value={customTpPips}
              onChange={e => setCustomTpPips(Math.max(5, Number(e.target.value)))}
              className="w-full bg-[#0A0B0D] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#00FF88] outline-none"
            />
          </div>
        </div>

        {/* Summary and Submit */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#16171A] p-4 rounded-xl border border-white/5">
          <div className="font-mono text-xs text-white/70 space-y-1">
            <div className="flex items-center gap-2">
              <span>{t.markets.calculatedSize}:</span>
              <strong className="text-[#00FF88] text-sm">{customLots} {t.positions.lots}</strong>
              <span className="text-[10px] text-white/40">
                ({estimatedMarginUsd > 0 ? `${formatUsd(estimatedMarginUsd, 0)} Margin` : '-- Margin'})
              </span>
            </div>
            <div className="text-[10px] text-white/40 flex items-center gap-2">
              <span>R:R Ratio: <strong className="text-white">1:{(customTpPips / Math.max(1, customSlPips)).toFixed(2)}</strong></span>
              <span>•</span>
              <span>Max Loss: <strong className="text-[#FF3B3B]">-{currentPipValuePerLot > 0 ? formatUsd(estimatedMaxLossUsd, 1) : '--'}</strong></span>
              <span>•</span>
              <span>Target Profit: <strong className="text-[#00FF88]">+{currentPipValuePerLot > 0 ? formatUsd(estimatedTargetProfitUsd, 1) : '--'}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handleExecuteOrderPad}
              disabled={isSubmitting}
              className={`flex-1 sm:flex-initial px-6 py-3 rounded-xl font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 ${
                orderType === 'BUY'
                  ? 'bg-gradient-to-r from-[#00FF88] to-[#00F090] hover:brightness-110 text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.3)]'
                  : 'bg-gradient-to-r from-[#FF3366] to-[#FF3B3B] hover:brightness-110 text-white shadow-[0_0_12px_rgba(255,51,102,0.3)]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSubmitting ? t.common.loading : `Khớp Lệnh ${orderType === 'BUY' ? t.markets.buyLong : t.markets.sellShort}`}
            </button>
          </div>
        </div>
      </div>

      {/* 6.5 Depth of Market (Level 2 DOM) & Order Flow Tick Tape */}
      {selectedQuote && (
        <DepthOfMarketDOM
          quote={selectedQuote}
          onQuickOrder={async (type, lots) => {
            const entryPrice = type === 'BUY' ? selectedQuote.ask : selectedQuote.bid;
            const sl = type === 'BUY'
              ? parseFloat((entryPrice - customSlPips * selectedQuote.pipSize).toFixed(selectedQuote.digits))
              : parseFloat((entryPrice + customSlPips * selectedQuote.pipSize).toFixed(selectedQuote.digits));
            const tp = type === 'BUY'
              ? parseFloat((entryPrice + customTpPips * selectedQuote.pipSize).toFixed(selectedQuote.digits))
              : parseFloat((entryPrice - customTpPips * selectedQuote.pipSize).toFixed(selectedQuote.digits));

            await executeOrder({
              symbol: selectedQuote.symbol,
              type,
              lots,
              stopLoss: sl,
              takeProfit: tp,
              strategyName: 'Level 2 DOM Fast ECN Scalp',
            });
          }}
        />
      )}

      {/* 6.8 Multi-Timeframe Confluence Matrix */}
      <MultiTimeframeHeatmap
        quotes={quotes}
        selectedSymbol={selectedSymbol}
        onSelectSymbol={setSelectedSymbol}
      />

      {/* 7. Watchlist / Quotes List with Real-time Tick Glow */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3">
        <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
          {t.markets.allMarketsOverview} ({filteredQuotes.length})
        </h2>
        <div className="divide-y divide-white/5">
          {filteredQuotes.map(pair => {
            const isSelected = pair.symbol === selectedSymbol;
            const isBullish = pair.changePercent24h >= 0;
            const isUpTick = pair.tickDirection === 'up';
            const isDownTick = pair.tickDirection === 'down';

            return (
              <div
                key={pair.symbol}
                onClick={() => setSelectedSymbol(pair.symbol)}
                className={`py-3 px-3 rounded flex items-center justify-between cursor-pointer transition-all ${
                  isSelected ? 'bg-white/5 border border-white/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold font-mono text-xs text-white">{pair.displayName}</span>
                    <span className="text-[9px] font-mono text-white/50 bg-[#16171A] px-1.5 py-0.5 rounded border border-white/5">
                      {pair.regime}
                    </span>
                    {pair.isSpreadAbnormal && (
                      <span className="text-[8px] font-mono text-[#FF3B3B] bg-[#FF3B3B]/10 px-1 py-0.2 rounded border border-[#FF3B3B]/20">
                        Spread Alert
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-white/40 font-mono">
                    {t.markets.spread}: {pair.spreadPips}p • {t.markets.volatility}: {pair.volatilityPips}p/day
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums space-y-0.5">
                  <div
                    className={`text-xs font-bold px-1.5 py-0.5 rounded transition-all duration-200 inline-block ${
                      isUpTick ? 'text-[#00FF88] bg-[#00FF88]/15' : isDownTick ? 'text-[#FF3B3B] bg-[#FF3B3B]/15' : 'text-white'
                    }`}
                  >
                    {typeof pair.bid === 'number' ? pair.bid.toFixed(pair.digits || 5) : pair.bid}
                    <span className="ml-1 text-[9px]">{isUpTick ? '▲' : isDownTick ? '▼' : ''}</span>
                  </div>
                  <div className={`text-[10px] font-bold tabular-nums ${isBullish ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                    {isBullish ? '+' : ''}{(pair.changePercent24h ?? pair.change24h ?? 0).toFixed(2)}%
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
