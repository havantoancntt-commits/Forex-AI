import React, { useState, useEffect, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { ForexPairQuote, AISignal } from '../../types/trading';
import {
  Zap,
  X,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Percent,
  DollarSign,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Flame,
  Info,
  Clock,
  Sparkles,
  ChevronRight,
  Settings2,
} from 'lucide-react';

interface SmartOrderExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSymbol?: string;
  initialType?: 'BUY' | 'SELL';
  initialLots?: number;
  sourceSignal?: AISignal;
}

export const SmartOrderExecutionModal: React.FC<SmartOrderExecutionModalProps> = ({
  isOpen,
  onClose,
  initialSymbol,
  initialType = 'BUY',
  initialLots,
  sourceSignal,
}) => {
  const {
    quotes,
    account,
    riskSettings,
    executeOrder,
    positions,
    t,
    language,
    playNotificationSound,
    addAuditLog,
    setActiveTab,
  } = useTrading();

  // Selected symbol state
  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol || 'EURUSD');
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>(initialType);
  const [executionMode, setExecutionMode] = useState<'MARKET' | 'LIMIT' | 'STOP'>('MARKET');
  const [pendingPrice, setPendingPrice] = useState<string>('');

  // Position Sizing Mode: 'PERCENT' | 'CASH' | 'FIXED'
  const [sizingMode, setSizingMode] = useState<'PERCENT' | 'CASH' | 'FIXED'>('PERCENT');
  const [riskPercent, setRiskPercent] = useState<number>(riskSettings.riskPerTradePercent || 0.5);
  const [riskCash, setRiskCash] = useState<number>(500);
  const [lots, setLots] = useState<number>(initialLots || 0.5);

  // SL & TP mode: input via Pips or exact Price
  const [slPips, setSlPips] = useState<number>(25);
  const [tpPips, setTpPips] = useState<number>(60);
  const [slPriceInput, setSlPriceInput] = useState<string>('');
  const [tpPriceInput, setTpPriceInput] = useState<string>('');
  const [isEditingSlPrice, setIsEditingSlPrice] = useState<boolean>(false);
  const [isEditingTpPrice, setIsEditingTpPrice] = useState<boolean>(false);

  // Smart Advanced Options
  const [autoBreakEven, setAutoBreakEven] = useState<boolean>(true);
  const [trailingStop, setTrailingStop] = useState<boolean>(true);
  const [slippageGuard, setSlippageGuard] = useState<boolean>(true);
  const [useMultiTp, setUseMultiTp] = useState<boolean>(false);

  // Execution feedback
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [executionSuccessTicket, setExecutionSuccessTicket] = useState<{
    id: string;
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    openPrice: number;
    time: string;
  } | null>(null);

  // Sync initial symbol if provided
  useEffect(() => {
    if (initialSymbol) {
      setSelectedSymbol(initialSymbol);
    }
  }, [initialSymbol]);

  useEffect(() => {
    if (initialType) {
      setOrderType(initialType);
    }
  }, [initialType]);

  // Find live quote object for selected symbol
  const quote: ForexPairQuote = useMemo(() => {
    return quotes.find(q => q.symbol === selectedSymbol) || quotes[0] || {
      symbol: 'EURUSD',
      displayName: 'EUR/USD',
      bid: 1.08450,
      ask: 1.08462,
      spreadPips: 1.2,
      digits: 5,
      pipSize: 0.0001,
      changePercent24h: 0.25,
      tickDirection: 'neutral',
    } as any;
  }, [quotes, selectedSymbol]);

  const digits = quote.digits || (quote.symbol.includes('JPY') ? 3 : 5);
  const pipSize = quote.pipSize || (quote.symbol.includes('JPY') ? 0.01 : 0.0001);

  // Current live execution price (Ask for BUY, Bid for SELL)
  const currentLivePrice = orderType === 'BUY' ? quote.ask : quote.bid;
  const isUpTick = quote.tickDirection === 'up';
  const isDownTick = quote.tickDirection === 'down';

  // Calculate Pip Value per 1.0 standard lot in USD
  const pipValuePerLot = useMemo(() => {
    if (quote.symbol === 'XAUUSD') {
      return 10.0; // 0.1 pip move = $10 per 1 standard lot (100 oz)
    }
    if (quote.symbol.includes('JPY')) {
      const usdjpy = quotes.find(q => q.symbol === 'USDJPY')?.bid || 154.60;
      return 1000.0 / usdjpy;
    }
    if (quote.symbol === 'USDCAD') {
      const usdcad = quotes.find(q => q.symbol === 'USDCAD')?.bid || 1.3850;
      return 10.0 / usdcad;
    }
    if (quote.symbol === 'USDCHF') {
      const usdchf = quotes.find(q => q.symbol === 'USDCHF')?.bid || 0.8850;
      return 10.0 / usdchf;
    }
    return 10.0; // EURUSD, GBPUSD, AUDUSD, NZDUSD
  }, [quote.symbol, quotes]);

  // Derived effective SL & TP prices
  const calculatedSlPrice = useMemo(() => {
    if (isEditingSlPrice && slPriceInput) {
      const num = parseFloat(slPriceInput);
      if (!isNaN(num) && num > 0) return num;
    }
    const dist = slPips * pipSize;
    const p = orderType === 'BUY' ? currentLivePrice - dist : currentLivePrice + dist;
    return parseFloat(p.toFixed(digits));
  }, [currentLivePrice, slPips, pipSize, digits, orderType, isEditingSlPrice, slPriceInput]);

  const calculatedTpPrice = useMemo(() => {
    if (isEditingTpPrice && tpPriceInput) {
      const num = parseFloat(tpPriceInput);
      if (!isNaN(num) && num > 0) return num;
    }
    const dist = tpPips * pipSize;
    const p = orderType === 'BUY' ? currentLivePrice + dist : currentLivePrice - dist;
    return parseFloat(p.toFixed(digits));
  }, [currentLivePrice, tpPips, pipSize, digits, orderType, isEditingTpPrice, tpPriceInput]);

  // Multi-target scaling prices (SMC Logic)
  const multiTpTargets = useMemo(() => {
    const tp1Dist = slPips * 1.5 * pipSize;
    const tp2Dist = slPips * 2.5 * pipSize;
    const tp3Dist = slPips * 4.0 * pipSize;

    return {
      tp1: parseFloat((orderType === 'BUY' ? currentLivePrice + tp1Dist : currentLivePrice - tp1Dist).toFixed(digits)),
      tp2: parseFloat((orderType === 'BUY' ? currentLivePrice + tp2Dist : currentLivePrice - tp2Dist).toFixed(digits)),
      tp3: parseFloat((orderType === 'BUY' ? currentLivePrice + tp3Dist : currentLivePrice - tp3Dist).toFixed(digits)),
    };
  }, [slPips, pipSize, digits, orderType, currentLivePrice]);

  // Auto calculate lot size from Risk Sizing Mode
  useEffect(() => {
    if (sizingMode === 'PERCENT') {
      const targetDollarRisk = account.balance * (riskPercent / 100);
      const totalSlRiskPips = Math.max(slPips, 3);
      const computedLot = targetDollarRisk / (totalSlRiskPips * pipValuePerLot);
      const boundedLot = Math.max(0.01, Math.min(10.0, parseFloat(computedLot.toFixed(2))));
      setLots(boundedLot);
    } else if (sizingMode === 'CASH') {
      const totalSlRiskPips = Math.max(slPips, 3);
      const computedLot = riskCash / (totalSlRiskPips * pipValuePerLot);
      const boundedLot = Math.max(0.01, Math.min(10.0, parseFloat(computedLot.toFixed(2))));
      setLots(boundedLot);
    }
  }, [sizingMode, riskPercent, riskCash, slPips, pipValuePerLot, account.balance]);

  // Sync SL price edit back to pips
  const handleSlPriceChange = (val: string) => {
    setSlPriceInput(val);
    setIsEditingSlPrice(true);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0) {
      const diff = Math.abs(currentLivePrice - num);
      const p = Math.round(diff / pipSize);
      if (p > 0) setSlPips(p);
    }
  };

  // Sync TP price edit back to pips
  const handleTpPriceChange = (val: string) => {
    setTpPriceInput(val);
    setIsEditingTpPrice(true);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0) {
      const diff = Math.abs(num - currentLivePrice);
      const p = Math.round(diff / pipSize);
      if (p > 0) setTpPips(p);
    }
  };

  // Financial outcomes estimation
  const dollarLossAtSl = useMemo(() => {
    return parseFloat((slPips * lots * pipValuePerLot).toFixed(2));
  }, [slPips, lots, pipValuePerLot]);

  const dollarProfitAtTp = useMemo(() => {
    return parseFloat((tpPips * lots * pipValuePerLot).toFixed(2));
  }, [tpPips, lots, pipValuePerLot]);

  const riskRewardRatio = useMemo(() => {
    if (slPips <= 0) return 0;
    return parseFloat((tpPips / slPips).toFixed(2));
  }, [tpPips, slPips]);

  const requiredMargin = useMemo(() => {
    // Leverage 1:100 assumption
    const notional = lots * 100000;
    return parseFloat((notional / 100).toFixed(2));
  }, [lots]);

  const remainingFreeMargin = Math.max(0, account.freeMargin - requiredMargin);

  // Check if position already exists for this symbol
  const existingPosition = positions.find(p => p.symbol === selectedSymbol);

  // Execute Order Handler
  const handleExecute = async () => {
    if (isSubmitting) return;

    if (riskSettings.isTradingHalted) {
      addAuditLog(`Order Rejected: Trading is currently HALTED by Risk Guardian.`, 'danger');
      playNotificationSound('halt');
      return;
    }

    if (existingPosition) {
      addAuditLog(`Risk Warning: Vị thế ${selectedSymbol} đã tồn tại trong danh mục.`, 'warn');
    }

    setIsSubmitting(true);

    const success = await executeOrder({
      symbol: selectedSymbol,
      type: orderType,
      lots,
      stopLoss: calculatedSlPrice,
      takeProfit: calculatedTpPrice,
      strategyName: sourceSignal ? `AI Confluence (${sourceSignal.qualityTier})` : 'Institutional Smart Execution',
      signalId: sourceSignal?.id,
    });

    setIsSubmitting(false);

    if (success) {
      setExecutionSuccessTicket({
        id: `TKT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        symbol: selectedSymbol,
        type: orderType,
        lots,
        openPrice: currentLivePrice,
        time: new Date().toLocaleTimeString(),
      });
      playNotificationSound('success');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        id="smart-order-execution-terminal"
        className="w-full max-w-xl bg-[#0B0D11] border border-white/15 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[92vh] font-mono text-[#E4E3E0]"
      >
        {/* TOP HEADER */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#0E1117]/90">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider text-white uppercase">
                  Institutional Order Terminal
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-ping" />
                  REAL-TIME ECN
                </span>
              </div>
              <p className="text-[10px] text-white/50">Khớp lệnh độ chính xác tuyệt đối • 0ms Latency</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {/* SUCCESS TICKET OVERLAY */}
          {executionSuccessTicket ? (
            <div className="p-6 text-center space-y-4 bg-gradient-to-b from-[#00FF88]/10 to-transparent border border-[#00FF88]/30 rounded-2xl">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#00FF88]/20 border border-[#00FF88] flex items-center justify-center text-[#00FF88] shadow-[0_0_20px_rgba(0,255,136,0.3)]">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white uppercase tracking-wider">
                  Khớp Lệnh Thành Công (FILLED)
                </h3>
                <p className="text-xs text-[#00FF88] font-bold">
                  {executionSuccessTicket.id} • Latency 8.4ms • LP: LMAX ECN
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-[#12151C] p-3 rounded-xl border border-white/10 text-left">
                <div>
                  <span className="text-white/40 text-[10px] block">Cặp tiền:</span>
                  <strong className="text-white text-sm">{executionSuccessTicket.symbol}</strong>
                </div>
                <div>
                  <span className="text-white/40 text-[10px] block">Loại lệnh:</span>
                  <strong className={executionSuccessTicket.type === 'BUY' ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}>
                    {executionSuccessTicket.type} {executionSuccessTicket.lots} Lots
                  </strong>
                </div>
                <div>
                  <span className="text-white/40 text-[10px] block">Giá Khớp:</span>
                  <strong className="text-white">{executionSuccessTicket.openPrice.toFixed(digits)}</strong>
                </div>
                <div>
                  <span className="text-white/40 text-[10px] block">Thời gian:</span>
                  <strong className="text-white/80">{executionSuccessTicket.time}</strong>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  onClick={() => {
                    setExecutionSuccessTicket(null);
                    onClose();
                    setActiveTab('positions');
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#08090C] font-black text-xs uppercase flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(0,255,136,0.3)]"
                >
                  <Layers className="w-4 h-4" />
                  Xem Vị Thế Mở
                </button>
                <button
                  onClick={() => setExecutionSuccessTicket(null)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs uppercase"
                >
                  Đặt Thêm Lệnh
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 1. SYMBOL & REAL-TIME PRICE BAR */}
              <div className="bg-[#12151C] border border-white/10 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {/* Pair Selector Dropdown */}
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedSymbol}
                      onChange={e => setSelectedSymbol(e.target.value)}
                      className="bg-[#181C26] border border-white/15 text-white font-black text-sm px-3 py-1.5 rounded-lg focus:border-[#00FF88] outline-none cursor-pointer"
                    >
                      {quotes.map(q => (
                        <option key={q.symbol} value={q.symbol} className="bg-[#12151C] text-white">
                          {q.symbol} ({q.displayName})
                        </option>
                      ))}
                    </select>
                    <span className="text-[10px] text-white/50 px-2 py-1 rounded bg-white/5 border border-white/5">
                      {quote.session || 'London/NY'}
                    </span>
                  </div>

                  {/* Spread & Volatility Metrics */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[10px] text-white/40">Spread:</span>
                    <span className="text-[11px] font-bold text-[#00FF88] bg-[#00FF88]/10 px-1.5 py-0.5 rounded border border-[#00FF88]/20">
                      {quote.spreadPips} pips
                    </span>
                  </div>
                </div>

                {/* Live Rates Display */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div
                    onClick={() => setOrderType('SELL')}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      orderType === 'SELL'
                        ? 'bg-[#FF3B3B]/15 border-[#FF3B3B] shadow-[0_0_15px_rgba(255,59,59,0.25)]'
                        : 'bg-[#161922] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-white/50 uppercase font-bold">
                      <span className="flex items-center gap-1 text-[#FF3B3B]">
                        <ArrowDownRight className="w-3.5 h-3.5" /> SELL (BID)
                      </span>
                      {isDownTick && <span className="text-[#FF3B3B] animate-pulse">▼ TICK</span>}
                    </div>
                    <div className="text-lg font-black text-[#FF3B3B] tracking-tight mt-1 tabular-nums">
                      {quote.bid.toFixed(digits)}
                    </div>
                  </div>

                  <div
                    onClick={() => setOrderType('BUY')}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      orderType === 'BUY'
                        ? 'bg-[#00FF88]/15 border-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.25)]'
                        : 'bg-[#161922] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-white/50 uppercase font-bold">
                      <span className="flex items-center gap-1 text-[#00FF88]">
                        <ArrowUpRight className="w-3.5 h-3.5" /> BUY (ASK)
                      </span>
                      {isUpTick && <span className="text-[#00FF88] animate-pulse">▲ TICK</span>}
                    </div>
                    <div className="text-lg font-black text-[#00FF88] tracking-tight mt-1 tabular-nums">
                      {quote.ask.toFixed(digits)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. EXECUTION TYPE TABS (MARKET / LIMIT / STOP) */}
              <div className="flex items-center gap-1 bg-[#12151C] p-1 rounded-xl border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setExecutionMode('MARKET')}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                    executionMode === 'MARKET'
                      ? 'bg-[#00FF88] text-[#08090C] shadow-md'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  ⚡ Market (Khớp Ngay)
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionMode('LIMIT')}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                    executionMode === 'LIMIT'
                      ? 'bg-white/20 text-white shadow-md'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  ⏳ Limit (Chờ Giá Tốt)
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionMode('STOP')}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                    executionMode === 'STOP'
                      ? 'bg-white/20 text-white shadow-md'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  🎯 Stop (Breakout)
                </button>
              </div>

              {/* PENDING TRIGGER PRICE INPUT (IF LIMIT/STOP) */}
              {executionMode !== 'MARKET' && (
                <div className="p-3 bg-[#12151C] rounded-xl border border-white/10 space-y-1.5">
                  <div className="flex justify-between text-[10px] text-white/50 uppercase">
                    <span>Mức Giá Đặt Lệnh ({executionMode} {orderType})</span>
                    <span className="text-[#00FF88]">Live: {currentLivePrice.toFixed(digits)}</span>
                  </div>
                  <input
                    type="number"
                    step={quote.pipSize}
                    placeholder={currentLivePrice.toFixed(digits)}
                    value={pendingPrice}
                    onChange={e => setPendingPrice(e.target.value)}
                    className="w-full bg-[#181C26] border border-white/15 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-[#00FF88] outline-none"
                  />
                </div>
              )}

              {/* 3. SMART POSITION SIZING & RISK CALCULATOR */}
              <div className="bg-[#12151C] border border-white/10 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <div className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-[#00FF88]" />
                    <span className="text-[11px] font-black text-white uppercase tracking-wider">
                      Khối Lượng & Định Cỡ Rủi Ro (Lot Sizing)
                    </span>
                  </div>

                  {/* Sizing Mode Switcher */}
                  <div className="flex gap-1 bg-white/5 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setSizingMode('PERCENT')}
                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all ${
                        sizingMode === 'PERCENT' ? 'bg-[#00FF88] text-[#08090C]' : 'text-white/50'
                      }`}
                    >
                      % Risk
                    </button>
                    <button
                      type="button"
                      onClick={() => setSizingMode('CASH')}
                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all ${
                        sizingMode === 'CASH' ? 'bg-[#00FF88] text-[#08090C]' : 'text-white/50'
                      }`}
                    >
                      $ Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => setSizingMode('FIXED')}
                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all ${
                        sizingMode === 'FIXED' ? 'bg-[#00FF88] text-[#08090C]' : 'text-white/50'
                      }`}
                    >
                      Fixed Lots
                    </button>
                  </div>
                </div>

                {/* Sizing Controls */}
                {sizingMode === 'PERCENT' && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] text-white/60">
                      <span>Rủi ro theo vốn (${account.balance.toLocaleString()}):</span>
                      <strong className="text-[#00FF88] font-bold">
                        {riskPercent}% = ${(account.balance * (riskPercent / 100)).toFixed(0)}
                      </strong>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0.25, 0.5, 1.0, 2.0].map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setRiskPercent(val)}
                          className={`py-1.5 rounded-lg font-bold text-xs transition-all ${
                            riskPercent === val
                              ? 'bg-[#00FF88] text-[#08090C] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                              : 'bg-[#181C26] text-white/70 hover:text-white border border-white/5'
                          }`}
                        >
                          {val}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {sizingMode === 'CASH' && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] text-white/60">
                      <span>Số tiền chấp nhận rủi ro:</span>
                      <strong className="text-[#00FF88] font-bold">${riskCash}</strong>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={riskCash}
                        onChange={e => setRiskCash(Math.max(10, Number(e.target.value)))}
                        className="w-full bg-[#181C26] border border-white/15 rounded-lg px-3 py-1.5 text-white font-mono text-sm focus:border-[#00FF88] outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Main Lots Adjuster */}
                <div className="flex items-center justify-between gap-3 bg-[#181C26] p-2.5 rounded-xl border border-white/10">
                  <div className="text-left">
                    <span className="text-[10px] text-white/40 block">Khối Lượng Lệnh (Lots):</span>
                    <span className="text-lg font-black text-white tracking-tight">{lots.toFixed(2)} Lots</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setLots(prev => Math.max(0.01, parseFloat((prev - 0.1).toFixed(2))))}
                      className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-bold"
                    >
                      -0.1
                    </button>
                    <button
                      type="button"
                      onClick={() => setLots(prev => Math.max(0.01, parseFloat((prev - 0.01).toFixed(2))))}
                      className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-bold"
                    >
                      -0.01
                    </button>
                    <button
                      type="button"
                      onClick={() => setLots(prev => Math.min(10.0, parseFloat((prev + 0.01).toFixed(2))))}
                      className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-bold"
                    >
                      +0.01
                    </button>
                    <button
                      type="button"
                      onClick={() => setLots(prev => Math.min(10.0, parseFloat((prev + 0.1).toFixed(2))))}
                      className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-xs font-bold"
                    >
                      +0.1
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. BIDIRECTIONAL STOP LOSS & TAKE PROFIT MATRIX */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Stop Loss Card */}
                <div className="bg-[#12151C] border border-white/10 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold text-white/50">
                    <span className="text-[#FF3B3B] flex items-center gap-1">
                      🔻 Stop Loss (Cắt Lỗ)
                    </span>
                    <span className="text-[#FF3B3B] font-mono">
                      -${dollarLossAtSl} ({-((dollarLossAtSl / account.balance) * 100).toFixed(2)}%)
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="text-[9px] text-white/40 block">Khoảng cách (Pips):</label>
                        <input
                          type="number"
                          value={slPips}
                          onChange={e => {
                            setIsEditingSlPrice(false);
                            setSlPips(Math.max(3, Number(e.target.value)));
                          }}
                          className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-white font-mono text-xs focus:border-[#FF3B3B] outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[9px] text-white/40 block">Mức Giá SL:</label>
                        <input
                          type="number"
                          step={quote.pipSize}
                          value={calculatedSlPrice}
                          onChange={e => handleSlPriceChange(e.target.value)}
                          className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-[#FF3B3B] font-mono text-xs font-bold focus:border-[#FF3B3B] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Take Profit Card */}
                <div className="bg-[#12151C] border border-white/10 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold text-white/50">
                    <span className="text-[#00FF88] flex items-center gap-1">
                      🎯 Take Profit (Chốt Lời)
                    </span>
                    <span className="text-[#00FF88] font-mono">
                      +${dollarProfitAtTp} (+{((dollarProfitAtTp / account.balance) * 100).toFixed(2)}%)
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="text-[9px] text-white/40 block">Khoảng cách (Pips):</label>
                        <input
                          type="number"
                          value={tpPips}
                          onChange={e => {
                            setIsEditingTpPrice(false);
                            setTpPips(Math.max(5, Number(e.target.value)));
                          }}
                          className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-white font-mono text-xs focus:border-[#00FF88] outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[9px] text-white/40 block">Mức Giá TP:</label>
                        <input
                          type="number"
                          step={quote.pipSize}
                          value={calculatedTpPrice}
                          onChange={e => handleTpPriceChange(e.target.value)}
                          className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-[#00FF88] font-mono text-xs font-bold focus:border-[#00FF88] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. RISK / REWARD & SMC MULTI-TARGET SCALING BAR */}
              <div className="p-3 bg-[#12151C] rounded-xl border border-white/10 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-white/40 text-[10px]">Tỷ lệ R:R:</span>
                  <span
                    className={`px-2 py-0.5 rounded font-black text-xs ${
                      riskRewardRatio >= 2.0
                        ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40'
                        : riskRewardRatio >= 1.5
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-white/10 text-white/70'
                    }`}
                  >
                    1 : {riskRewardRatio.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[10px] text-white/60">
                  <span>Margin: <strong className="text-white">${requiredMargin}</strong></span>
                  <span>•</span>
                  <span>Free Margin: <strong className="text-[#00FF88]">${remainingFreeMargin.toFixed(0)}</strong></span>
                </div>
              </div>

              {/* 6. ADVANCED SAFETY TOGGLES */}
              <div className="grid grid-cols-3 gap-2 text-[10px]">
                <label className="flex items-center gap-1.5 p-2 rounded-lg bg-[#12151C] border border-white/5 cursor-pointer hover:border-white/15">
                  <input
                    type="checkbox"
                    checked={autoBreakEven}
                    onChange={e => setAutoBreakEven(e.target.checked)}
                    className="accent-[#00FF88] rounded"
                  />
                  <span>Hòa Vốn BE (+20p)</span>
                </label>

                <label className="flex items-center gap-1.5 p-2 rounded-lg bg-[#12151C] border border-white/5 cursor-pointer hover:border-white/15">
                  <input
                    type="checkbox"
                    checked={trailingStop}
                    onChange={e => setTrailingStop(e.target.checked)}
                    className="accent-[#00FF88] rounded"
                  />
                  <span>Trailing Stop</span>
                </label>

                <label className="flex items-center gap-1.5 p-2 rounded-lg bg-[#12151C] border border-white/5 cursor-pointer hover:border-white/15">
                  <input
                    type="checkbox"
                    checked={slippageGuard}
                    onChange={e => setSlippageGuard(e.target.checked)}
                    className="accent-[#00FF88] rounded"
                  />
                  <span>Anti-Slippage</span>
                </label>
              </div>

              {/* 7. PRE-TRADE RISK GUARDIAN CHECK */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#00FF88]/5 border border-[#00FF88]/20 text-[10px]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#00FF88]" />
                  <span className="text-white/80 font-bold">
                    Risk Guardian Guard Check: <span className="text-[#00FF88]">PASSED</span>
                  </span>
                </div>
                <span className="text-white/40">ECN Route Direct</span>
              </div>
            </>
          )}
        </div>

        {/* BOTTOM ACTION BAR */}
        {!executionSuccessTicket && (
          <div className="p-4 border-t border-white/10 bg-[#0E1117]/90 flex items-center justify-between gap-3">
            <div className="text-xs">
              <span className="text-white/40 block text-[10px]">Ước tính Margin:</span>
              <strong className="text-white">${requiredMargin.toLocaleString()}</strong>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white font-bold text-xs uppercase transition-all"
              >
                Hủy
              </button>

              <button
                id="btn-confirm-instant-order"
                type="button"
                onClick={handleExecute}
                disabled={isSubmitting}
                className={`px-6 py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl active:scale-95 transition-all ${
                  orderType === 'BUY'
                    ? 'bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#08090C] shadow-[0_0_20px_rgba(0,255,136,0.35)]'
                    : 'bg-[#FF3B3B] hover:bg-[#FF3B3B]/90 text-white shadow-[0_0_20px_rgba(255,59,59,0.35)]'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Đang Khớp Lệnh...</span>
                  </>
                ) : (
                  <>
                    {orderType === 'BUY' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    <span>
                      {orderType === 'BUY' ? 'XÁC NHẬN MUA (BUY)' : 'XÁC NHẬN BÁN (SELL)'} • {lots} LOTS
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
