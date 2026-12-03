import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTrading } from '../../context/TradingContext';
import { ForexPairQuote, AISignal } from '../../types/trading';
import {
  getContractSpec,
  getPipValuePerLotUSD,
  calculateRequiredMarginUSD,
  calculateSafeRiskLotSize,
  formatUsd,
} from '../../utils/tradingMath';
import {
  Zap,
  X,
  ShieldCheck,
  ShieldAlert,
  DollarSign,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertTriangle,
  Info,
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
  initialType,
  initialLots,
  sourceSignal,
}) => {
  const {
    quotes,
    account,
    accountMode,
    riskSettings,
    systemHealth,
    marketSessions,
    pwaLifecycle,
    executeOrderDetailed,
    verifyOrderStatus,
    positions,
    playNotificationSound,
    addAuditLog,
    setActiveTab,
  } = useTrading();

  // Selected symbol & direction state
  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol || 'EURUSD');
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>(initialType || 'BUY');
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
  const [useMultiTp, setUseMultiTp] = useState<boolean>(false);

  // Execution feedback & stable idempotency key per distinct order attempt
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [pendingVerificationState, setPendingVerificationState] = useState<{
    idempotencyKey: string;
    orderId?: string;
    orderReference?: string;
    executionStatus: string;
    message: string;
    checking?: boolean;
  } | null>(null);
  const attemptIdempotencyKeyRef = useRef<string>('');
  const [executionSuccessTicket, setExecutionSuccessTicket] = useState<{
    id: string;
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    openPrice: number;
    latencyMs: number;
    time: string;
  } | null>(null);

  // Reset transient feedback and hydrate modal defaults whenever opened
  useEffect(() => {
    if (!isOpen) return;

    const targetSym = initialSymbol || sourceSignal?.symbol || 'EURUSD';
    const targetSide: 'BUY' | 'SELL' =
      initialType ?? (sourceSignal?.action === 'SELL' ? 'SELL' : 'BUY');
    const spec = getContractSpec(targetSym);

    setSelectedSymbol(targetSym);
    setOrderType(targetSide);
    setExecutionMode('MARKET');
    setPendingPrice('');
    setExecutionError(null);
    setPendingVerificationState(null);
    setExecutionSuccessTicket(null);
    setIsEditingSlPrice(false);
    setIsEditingTpPrice(false);
    setSlPriceInput('');
    setTpPriceInput('');

    if (initialLots && initialLots > 0) {
      setSizingMode('FIXED');
      setLots(parseFloat(Math.max(spec.minLot, Math.min(spec.maxLot, initialLots)).toFixed(2)));
    } else {
      setSizingMode('PERCENT');
      setRiskPercent(riskSettings.riskPerTradePercent || 0.5);
    }

    if (sourceSignal) {
      const refEntry = sourceSignal.entryZone?.optimal || 0;
      if (refEntry > 0 && sourceSignal.stopLoss > 0) {
        const calcSlPips = Math.max(5, Math.round(Math.abs(refEntry - sourceSignal.stopLoss) / spec.pipSize));
        setSlPips(calcSlPips);
      } else {
        setSlPips(25);
      }
      const primaryTp = sourceSignal.takeProfit1 || sourceSignal.takeProfit2 || 0;
      if (refEntry > 0 && primaryTp > 0) {
        const calcTpPips = Math.max(10, Math.round(Math.abs(primaryTp - refEntry) / spec.pipSize));
        setTpPips(calcTpPips);
      } else {
        setTpPips(60);
      }
      setUseMultiTp(Boolean(sourceSignal.takeProfit2 || sourceSignal.takeProfit3));
    } else {
      setSlPips(25);
      setTpPips(60);
      setUseMultiTp(false);
    }
  }, [isOpen, initialSymbol, initialType, initialLots, sourceSignal, riskSettings.riskPerTradePercent]);

  // Clear stale error & regenerate attempt idempotency key ONLY when not in-flight or awaiting unknown reconciliation
  useEffect(() => {
    if (isSubmitting || pendingVerificationState) return;
    if (executionError) setExecutionError(null);
    attemptIdempotencyKeyRef.current =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }, [isOpen, selectedSymbol, orderType, executionMode, lots, slPips, tpPips, slPriceInput, tpPriceInput]);

  // Find live quote object for selected symbol
  const quote: ForexPairQuote | undefined = useMemo(() => {
    return quotes.find(q => q.symbol === selectedSymbol) || quotes[0];
  }, [quotes, selectedSymbol]);

  const activeSymbol = quote?.symbol || selectedSymbol;
  const spec = useMemo(() => getContractSpec(activeSymbol), [activeSymbol]);
  const digits = quote?.digits || spec.digits;
  const pipSize = quote?.pipSize || spec.pipSize;

  // Current live execution price (Ask for BUY, Bid for SELL)
  const currentLivePrice = quote ? (orderType === 'BUY' ? quote.ask : quote.bid) : 0;
  const isUpTick = quote?.tickDirection === 'up';
  const isDownTick = quote?.tickDirection === 'down';

  // Exact Pip Value per 1.0 standard lot in USD
  const pipValuePerLot = useMemo(() => {
    return getPipValuePerLotUSD(activeSymbol, quotes);
  }, [activeSymbol, quotes]);

  // Derived effective SL & TP prices
  const calculatedSlPrice = useMemo(() => {
    if (isEditingSlPrice && slPriceInput) {
      const num = parseFloat(slPriceInput);
      if (!isNaN(num) && num > 0) return num;
    }
    if (currentLivePrice <= 0) return 0;
    const dist = slPips * pipSize;
    const p = orderType === 'BUY' ? currentLivePrice - dist : currentLivePrice + dist;
    return parseFloat(Math.max(pipSize, p).toFixed(digits));
  }, [currentLivePrice, slPips, pipSize, digits, orderType, isEditingSlPrice, slPriceInput]);

  const calculatedTpPrice = useMemo(() => {
    if (isEditingTpPrice && tpPriceInput) {
      const num = parseFloat(tpPriceInput);
      if (!isNaN(num) && num > 0) return num;
    }
    if (currentLivePrice <= 0) return 0;
    const dist = tpPips * pipSize;
    const p = orderType === 'BUY' ? currentLivePrice + dist : currentLivePrice - dist;
    return parseFloat(Math.max(pipSize, p).toFixed(digits));
  }, [currentLivePrice, tpPips, pipSize, digits, orderType, isEditingTpPrice, tpPriceInput]);

  // Multi-target scaling prices (synchronized with signalService 1.65R / 2.65R / 3.85R or exact sourceSignal ratios)
  const multiTpTargets = useMemo(() => {
    if (currentLivePrice <= 0) return { tp1: 0, tp2: 0, tp3: 0 };
    const slDist = Math.max(pipSize, slPips * pipSize);
    let r1 = 1.65;
    let r2 = 2.65;
    let r3 = 3.85;

    if (
      sourceSignal &&
      sourceSignal.symbol === activeSymbol &&
      sourceSignal.action === orderType &&
      sourceSignal.entryZone?.optimal > 0 &&
      sourceSignal.stopLoss > 0
    ) {
      const sigSlDist = Math.abs(sourceSignal.entryZone.optimal - sourceSignal.stopLoss);
      if (sigSlDist > 0) {
        if (sourceSignal.takeProfit1 > 0) r1 = Math.max(1.5, Math.abs(sourceSignal.takeProfit1 - sourceSignal.entryZone.optimal) / sigSlDist);
        if (sourceSignal.takeProfit2 > 0) r2 = Math.max(r1 + 0.5, Math.abs(sourceSignal.takeProfit2 - sourceSignal.entryZone.optimal) / sigSlDist);
        if (sourceSignal.takeProfit3 > 0) r3 = Math.max(r2 + 0.5, Math.abs(sourceSignal.takeProfit3 - sourceSignal.entryZone.optimal) / sigSlDist);
      }
    }

    const tp1Dist = slDist * r1;
    const tp2Dist = slDist * r2;
    const tp3Dist = slDist * r3;

    return {
      tp1: parseFloat((orderType === 'BUY' ? currentLivePrice + tp1Dist : currentLivePrice - tp1Dist).toFixed(digits)),
      tp2: parseFloat((orderType === 'BUY' ? currentLivePrice + tp2Dist : currentLivePrice - tp2Dist).toFixed(digits)),
      tp3: parseFloat((orderType === 'BUY' ? currentLivePrice + tp3Dist : currentLivePrice - tp3Dist).toFixed(digits)),
    };
  }, [slPips, pipSize, digits, orderType, currentLivePrice, sourceSignal, activeSymbol]);

  // Auto calculate lot size from Risk Sizing Mode using floor rounding so risk never overshoots
  useEffect(() => {
    if (sizingMode === 'PERCENT') {
      const targetDollarRisk = account.balance * (riskPercent / 100);
      const safeLot = calculateSafeRiskLotSize(
        targetDollarRisk,
        Math.max(slPips, 3),
        pipValuePerLot,
        spec.minLot,
        Math.min(10.0, spec.maxLot),
        spec.lotStep
      );
      setLots(safeLot);
    } else if (sizingMode === 'CASH') {
      const safeLot = calculateSafeRiskLotSize(
        riskCash,
        Math.max(slPips, 3),
        pipValuePerLot,
        spec.minLot,
        Math.min(10.0, spec.maxLot),
        spec.lotStep
      );
      setLots(safeLot);
    }
  }, [sizingMode, riskPercent, riskCash, slPips, pipValuePerLot, account.balance, spec.minLot, spec.maxLot, spec.lotStep]);

  // Sync SL price edit back to pips
  const handleSlPriceChange = (val: string) => {
    setSlPriceInput(val);
    setIsEditingSlPrice(true);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0 && currentLivePrice > 0) {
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
    if (!isNaN(num) && num > 0 && currentLivePrice > 0) {
      const diff = Math.abs(num - currentLivePrice);
      const p = Math.round(diff / pipSize);
      if (p > 0) setTpPips(p);
    }
  };

  // Financial outcomes estimation
  const effectiveSlPips = useMemo(() => {
    if (currentLivePrice > 0 && calculatedSlPrice > 0) {
      return Math.abs(currentLivePrice - calculatedSlPrice) / pipSize;
    }
    return slPips;
  }, [currentLivePrice, calculatedSlPrice, pipSize, slPips]);

  const effectiveTpPips = useMemo(() => {
    if (currentLivePrice > 0 && calculatedTpPrice > 0) {
      return Math.abs(calculatedTpPrice - currentLivePrice) / pipSize;
    }
    return tpPips;
  }, [currentLivePrice, calculatedTpPrice, pipSize, tpPips]);

  const dollarLossAtSl = useMemo(() => {
    return parseFloat((effectiveSlPips * lots * pipValuePerLot).toFixed(2));
  }, [effectiveSlPips, lots, pipValuePerLot]);

  const dollarProfitAtTp = useMemo(() => {
    return parseFloat((effectiveTpPips * lots * pipValuePerLot).toFixed(2));
  }, [effectiveTpPips, lots, pipValuePerLot]);

  const riskPercentOfEquity = useMemo(() => {
    const denom = account.equity > 0 ? account.equity : Math.max(account.balance, 1);
    return parseFloat(((dollarLossAtSl / denom) * 100).toFixed(2));
  }, [dollarLossAtSl, account.equity, account.balance]);

  const riskRewardRatio = useMemo(() => {
    if (effectiveSlPips <= 0) return 0;
    return parseFloat((effectiveTpPips / effectiveSlPips).toFixed(2));
  }, [effectiveTpPips, effectiveSlPips]);

  const requiredMargin = useMemo(() => {
    return calculateRequiredMarginUSD(activeSymbol, lots, currentLivePrice, 100, quotes);
  }, [activeSymbol, lots, currentLivePrice, quotes]);

  const remainingFreeMargin = Math.max(0, account.freeMargin - requiredMargin);

  // Existing position awareness
  const existingPosition = positions.find(p => p.symbol === activeSymbol);

  // Pre-trade Risk Guardian Check synchronized with server Risk Engine rules
  const riskCheckStatus = useMemo(() => {
    if (!pwaLifecycle.isOnline) {
      return {
        passed: false,
        code: 'OFFLINE',
        message: 'Thiết bị đang ngoại tuyến (Offline). Không thể gửi lệnh khi mất kết nối mạng.',
      };
    }
    if (riskSettings.isTradingHalted) {
      return {
        passed: false,
        code: 'HALTED',
        message: 'Hệ thống đang HALTED bởi Risk Guardian.',
      };
    }
    if (executionMode !== 'MARKET') {
      return {
        passed: false,
        code: 'PENDING_UNSUPPORTED',
        message: `Lệnh ${executionMode} chờ khớp cần kết nối FIX/Broker Order Book. Chuyển sang Market để khớp ngay.`,
      };
    }
    if (!quote || currentLivePrice <= 0) {
      return {
        passed: false,
        code: 'NO_QUOTE',
        message: `Chưa nhận được tỷ giá thực cho ${activeSymbol}.`,
      };
    }
    if (
      accountMode === 'live' &&
      (quote.sourceClassification === 'AGGREGATED_REFERENCE' ||
        quote.isSyntheticSpread === true ||
        quote.isAuthoritativeExecutionPrice === false)
    ) {
      return {
        passed: false,
        code: 'NON_AUTHORITATIVE_QUOTE',
        message: `Giá ${activeSymbol} đang là dữ liệu tham chiếu tổng hợp (${quote.sourceClassification || 'AGGREGATED_REFERENCE'}, spread mô phỏng). Khớp lệnh LIVE yêu cầu Bid/Ask thực từ Broker Gateway.`,
      };
    }
    if (
      accountMode === 'live' &&
      quote.feedStatus &&
      quote.feedStatus !== 'LIVE'
    ) {
      return {
        passed: false,
        code: 'STALE_FEED',
        message: `Nguồn giá LIVE cho ${activeSymbol} hiện đang ${quote.feedStatus}. Hệ thống khóa đặt lệnh thực để chống trượt giá.`,
      };
    }
    if (!Number.isFinite(lots) || lots < spec.minLot || lots > spec.maxLot) {
      return {
        passed: false,
        code: 'INVALID_VOLUME',
        message: `Khối lượng ${lots} lots vượt giới hạn hợp đồng (${spec.minLot} – ${spec.maxLot} lots).`,
      };
    }
    const stepRatio = (lots - spec.minLot) / spec.lotStep;
    if (Math.abs(stepRatio - Math.round(stepRatio)) > 1e-4) {
      return {
        passed: false,
        code: 'INVALID_LOT_STEP',
        message: `Khối lượng ${lots} lots không khớp bước lot chuẩn (${spec.lotStep}).`,
      };
    }
    if (positions.length >= riskSettings.maxOpenPositions) {
      return {
        passed: false,
        code: 'MAX_POSITIONS',
        message: `Đã đạt tối đa ${riskSettings.maxOpenPositions} vị thế mở.`,
      };
    }
    if (requiredMargin > account.freeMargin) {
      return {
        passed: false,
        code: 'MARGIN',
        message: `Không đủ Free Margin (cần ${formatUsd(requiredMargin)}, còn ${formatUsd(account.freeMargin)}).`,
      };
    }
    if (orderType === 'BUY' && calculatedSlPrice >= currentLivePrice) {
      return {
        passed: false,
        code: 'INVALID_SL',
        message: `Với lệnh BUY, Stop Loss (${calculatedSlPrice}) phải thấp hơn giá vào (${currentLivePrice.toFixed(digits)}).`,
      };
    }
    if (orderType === 'SELL' && calculatedSlPrice <= currentLivePrice) {
      return {
        passed: false,
        code: 'INVALID_SL',
        message: `Với lệnh SELL, Stop Loss (${calculatedSlPrice}) phải cao hơn giá vào (${currentLivePrice.toFixed(digits)}).`,
      };
    }
    if (orderType === 'BUY' && calculatedTpPrice <= currentLivePrice) {
      return {
        passed: false,
        code: 'INVALID_TP',
        message: `Với lệnh BUY, Take Profit (${calculatedTpPrice}) phải cao hơn giá vào (${currentLivePrice.toFixed(digits)}).`,
      };
    }
    if (orderType === 'SELL' && calculatedTpPrice >= currentLivePrice) {
      return {
        passed: false,
        code: 'INVALID_TP',
        message: `Với lệnh SELL, Take Profit (${calculatedTpPrice}) phải thấp hơn giá vào (${currentLivePrice.toFixed(digits)}).`,
      };
    }
    if (riskRewardRatio < 1.5) {
      return {
        passed: false,
        code: 'RR_LOW',
        message: `Tỷ lệ R:R (${riskRewardRatio.toFixed(2)}R) thấp hơn chuẩn tối thiểu 1.50R của Risk Engine.`,
      };
    }
    if (riskPercentOfEquity > 2.0) {
      return {
        passed: false,
        code: 'RISK_HIGH',
        message: `Rủi ro ${riskPercentOfEquity}% vượt trần 2.0%/lệnh. Giảm Lots hoặc thu hẹp SL.`,
      };
    }
    return {
      passed: true,
      code: 'PASSED',
      message: 'Đạt toàn bộ 12 tiêu chuẩn an toàn vốn Risk Guardian.',
    };
  }, [
    pwaLifecycle.isOnline,
    riskSettings.isTradingHalted,
    riskSettings.maxOpenPositions,
    executionMode,
    accountMode,
    quote,
    currentLivePrice,
    activeSymbol,
    lots,
    spec.minLot,
    spec.maxLot,
    spec.lotStep,
    positions.length,
    requiredMargin,
    account.freeMargin,
    orderType,
    calculatedSlPrice,
    calculatedTpPrice,
    digits,
    riskRewardRatio,
    riskPercentOfEquity,
  ]);

  // Verify pending/unknown order status against authoritative server ledger
  const handleVerifyPendingOrder = async () => {
    if (!pendingVerificationState) return;
    setPendingVerificationState(prev => (prev ? { ...prev, checking: true } : prev));
    const lookup = await verifyOrderStatus({
      idempotencyKey: pendingVerificationState.idempotencyKey,
      orderId: pendingVerificationState.orderId,
      orderReference: pendingVerificationState.orderReference,
    });

    if (lookup.found && lookup.order) {
      const st = String(lookup.order.executionStatus || lookup.order.state || '').toUpperCase();
      if (st === 'FILLED' || st === 'ORDER_FILLED') {
        attemptIdempotencyKeyRef.current = '';
        setPendingVerificationState(null);
        setExecutionSuccessTicket({
          id: lookup.order.orderReference || lookup.order.orderId || `TKT-${activeSymbol}`,
          symbol: lookup.order.symbol || activeSymbol,
          type: lookup.order.type || orderType,
          lots: lookup.order.filledLots || lots,
          openPrice: lookup.position?.openPrice || lookup.order.executionPrice || currentLivePrice,
          latencyMs: systemHealth.latencyMs || 12,
          time: new Date().toLocaleTimeString(),
        });
        playNotificationSound('success');
        return;
      }
      if (st === 'REJECTED' || st === 'CANCELLED' || st === 'ORDER_REJECTED' || st === 'ORDER_CANCELLED') {
        attemptIdempotencyKeyRef.current = '';
        setPendingVerificationState(null);
        setExecutionError(lookup.order.error || `Lệnh đã chuyển sang trạng thái ${st}.`);
        return;
      }
      setPendingVerificationState(prev =>
        prev
          ? {
              ...prev,
              checking: false,
              executionStatus: st || 'UNKNOWN_EXECUTION_STATE',
              message: `Server trạng thái hiện tại: ${st || 'UNKNOWN'}. Vui lòng đợi đối soát xong trước khi tạo lệnh mới.`,
            }
          : null
      );
      return;
    }

    setPendingVerificationState(prev =>
      prev
        ? {
            ...prev,
            checking: false,
            message: 'Chưa nhận được phản hồi xác nhận cuối từ server. Hãy giữ nguyên trạng thái và kiểm tra lại.',
          }
        : null
    );
  };

  // Execute Order Handler
  const handleExecute = async () => {
    if (isSubmitting || !riskCheckStatus.passed || pendingVerificationState) return;

    setExecutionError(null);

    if (existingPosition) {
      addAuditLog(`Risk Warning: Vị thế ${activeSymbol} đã tồn tại trong danh mục.`, 'warn');
    }

    setIsSubmitting(true);

    if (!attemptIdempotencyKeyRef.current) {
      attemptIdempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ORD-${Date.now()}-${activeSymbol}`;
    }
    const stableKey = attemptIdempotencyKeyRef.current;

    const result = await executeOrderDetailed({
      symbol: activeSymbol,
      type: orderType,
      lots,
      orderType: 'MARKET',
      stopLoss: calculatedSlPrice,
      takeProfit: calculatedTpPrice,
      takeProfit2: useMultiTp ? multiTpTargets.tp2 : undefined,
      takeProfit3: useMultiTp ? multiTpTargets.tp3 : undefined,
      trailingStopActive: trailingStop,
      trailingStopPips: trailingStop ? 15 : undefined,
      strategyName: sourceSignal
        ? `AI Confluence (${sourceSignal.qualityTier})`
        : autoBreakEven
          ? 'Institutional Smart Execution (BE+)'
          : 'Institutional Smart Execution',
      signalId: sourceSignal?.id,
      idempotencyKey: stableKey,
    });

    setIsSubmitting(false);

    if (result.success) {
      attemptIdempotencyKeyRef.current = '';
      setPendingVerificationState(null);
      setExecutionSuccessTicket({
        id: result.orderReference || `TKT-${activeSymbol}-${Date.now().toString().slice(-6)}`,
        symbol: activeSymbol,
        type: orderType,
        lots,
        openPrice: result.openPrice || currentLivePrice,
        latencyMs: result.latencyMs || systemHealth.latencyMs || 12,
        time: new Date().toLocaleTimeString(),
      });
      playNotificationSound('success');
    } else if (result.unknownExecution || result.state === 'PENDING_RECONCILIATION') {
      setPendingVerificationState({
        idempotencyKey: result.idempotencyKey || stableKey,
        orderId: result.orderId,
        orderReference: result.orderReference,
        executionStatus: result.executionStatus || 'UNKNOWN_EXECUTION_STATE',
        message:
          result.error ||
          'Trạng thái thực thi chưa xác định (UNKNOWN / PENDING RECONCILIATION). Đã khóa gửi trùng — hãy xác minh trạng thái lệnh.',
      });
    } else {
      setExecutionError(result.error || 'Không thể khớp lệnh. Vui lòng kiểm tra lại Risk Guardian.');
    }
  };

  if (!isOpen) return null;

  const liveSessionLabel = marketSessions?.activeSessionName || quote?.session || 'Active Session';
  const liveLatencyLabel = systemHealth.latencyMs > 0 ? `${systemHealth.latencyMs}ms Ping` : 'Syncing';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        id="smart-order-execution-terminal"
        className="w-full max-w-xl bg-[#0B0D11] border border-white/15 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[94vh] font-mono text-[#E4E3E0]"
      >
        {/* TOP HEADER */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10 bg-[#0E1117]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black tracking-wider text-white uppercase">
                  Institutional Order Terminal
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 font-bold flex items-center gap-1 whitespace-nowrap">
                  <span className={`w-1.5 h-1.5 rounded-full ${!pwaLifecycle.isOnline || quote?.feedStatus === 'STALE' || quote?.feedStatus === 'DISCONNECTED' ? 'bg-[#FF3B3B]' : 'bg-[#00FF88] animate-ping'}`} />
                  {!pwaLifecycle.isOnline ? 'OFFLINE' : quote?.feedStatus || (accountMode === 'live' ? 'LIVE BROKER' : `${accountMode.toUpperCase()} ECN`)}
                </span>
              </div>
              <p className="text-[10px] text-white/50 truncate">
                Khớp lệnh thực tế • {liveLatencyLabel} • {liveSessionLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đặt lệnh"
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <div className="p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {/* SUCCESS TICKET OVERLAY */}
          {executionSuccessTicket ? (
            <div className="p-5 sm:p-6 text-center space-y-4 bg-gradient-to-b from-[#00FF88]/10 to-transparent border border-[#00FF88]/30 rounded-2xl">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#00FF88]/20 border border-[#00FF88] flex items-center justify-center text-[#00FF88] shadow-[0_0_20px_rgba(0,255,136,0.3)]">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-white uppercase tracking-wider">
                  Khớp Lệnh Thành Công (FILLED)
                </h3>
                <p className="text-xs text-[#00FF88] font-bold">
                  {executionSuccessTicket.id} • {executionSuccessTicket.latencyMs}ms Round-Trip • {accountMode.toUpperCase()}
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
                  type="button"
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
                  type="button"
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
              <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 sm:p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <select
                      value={activeSymbol}
                      onChange={e => {
                        setSelectedSymbol(e.target.value);
                        setIsEditingSlPrice(false);
                        setIsEditingTpPrice(false);
                      }}
                      className="bg-[#181C26] border border-white/15 text-white font-black text-sm px-2.5 py-1.5 rounded-lg focus:border-[#00FF88] outline-none cursor-pointer"
                    >
                      {quotes.map(q => (
                        <option key={q.symbol} value={q.symbol} className="bg-[#12151C] text-white">
                          {q.symbol} ({q.displayName})
                        </option>
                      ))}
                    </select>
                    <span className="text-[10px] text-white/60 px-2 py-1 rounded bg-white/5 border border-white/5 truncate max-w-[140px]">
                      {liveSessionLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[10px] text-white/40">Spread:</span>
                    <span className="text-[11px] font-bold text-[#00FF88] bg-[#00FF88]/10 px-1.5 py-0.5 rounded border border-[#00FF88]/20">
                      {quote ? `${quote.spreadPips} pips` : '—'}
                    </span>
                  </div>
                </div>

                {/* Live Bid / Ask Cards */}
                <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setOrderType('SELL')}
                    className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      orderType === 'SELL'
                        ? 'bg-[#FF3B3B]/15 border-[#FF3B3B] shadow-[0_0_15px_rgba(255,59,59,0.25)]'
                        : 'bg-[#161922] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-white/50 uppercase font-bold">
                      <span className="flex items-center gap-1 text-[#FF3B3B]">
                        <ArrowDownRight className="w-3.5 h-3.5" /> SELL (BID)
                      </span>
                      {isDownTick && <span className="text-[#FF3B3B] animate-pulse">▼</span>}
                    </div>
                    <div className="text-base sm:text-lg font-black text-[#FF3B3B] tracking-tight mt-1 tabular-nums">
                      {quote ? quote.bid.toFixed(digits) : '—'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderType('BUY')}
                    className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      orderType === 'BUY'
                        ? 'bg-[#00FF88]/15 border-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.25)]'
                        : 'bg-[#161922] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-white/50 uppercase font-bold">
                      <span className="flex items-center gap-1 text-[#00FF88]">
                        <ArrowUpRight className="w-3.5 h-3.5" /> BUY (ASK)
                      </span>
                      {isUpTick && <span className="text-[#00FF88] animate-pulse">▲</span>}
                    </div>
                    <div className="text-base sm:text-lg font-black text-[#00FF88] tracking-tight mt-1 tabular-nums">
                      {quote ? quote.ask.toFixed(digits) : '—'}
                    </div>
                  </button>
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
                  ⚡ Market
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionMode('LIMIT')}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                    executionMode === 'LIMIT'
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  ⏳ Limit
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionMode('STOP')}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                    executionMode === 'STOP'
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  🎯 Stop
                </button>
              </div>

              {/* PENDING TRIGGER PRICE INPUT & HONEST CAPABILITY GUARD */}
              {executionMode !== 'MARKET' && (
                <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/30 space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-amber-300 uppercase font-bold">
                    <span>Mức Giá Chờ ({executionMode} {orderType})</span>
                    <span>Live: {currentLivePrice > 0 ? currentLivePrice.toFixed(digits) : '—'}</span>
                  </div>
                  <input
                    type="number"
                    step={pipSize}
                    placeholder={currentLivePrice > 0 ? currentLivePrice.toFixed(digits) : ''}
                    value={pendingPrice}
                    onChange={e => setPendingPrice(e.target.value)}
                    className="w-full bg-[#181C26] border border-white/15 rounded-lg px-3 py-1.5 text-white font-mono text-sm focus:border-amber-400 outline-none"
                  />
                  <div className="flex items-center justify-between gap-2 text-[10px] text-amber-200/80">
                    <span>Sổ lệnh chờ {executionMode} cần kết nối Broker FIX trực tiếp.</span>
                    <button
                      type="button"
                      onClick={() => setExecutionMode('MARKET')}
                      className="px-2 py-1 rounded bg-[#00FF88] text-[#08090C] font-black uppercase whitespace-nowrap shrink-0"
                    >
                      Dùng Market
                    </button>
                  </div>
                </div>
              )}

              {/* 3. SMART POSITION SIZING & RISK CALCULATOR */}
              <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 sm:p-3.5 space-y-2.5">
                <div className="flex items-center justify-between border-b border-white/5 pb-2 gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-[#00FF88]" />
                    <span className="text-[11px] font-black text-white uppercase tracking-wider">
                      Khối Lượng & Rủi Ro
                    </span>
                  </div>

                  {/* Sizing Mode Switcher */}
                  <div className="flex gap-1 bg-white/5 p-0.5 rounded-lg">
                    {(['PERCENT', 'CASH', 'FIXED'] as const).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSizingMode(mode)}
                        className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all ${
                          sizingMode === mode ? 'bg-[#00FF88] text-[#08090C]' : 'text-white/50 hover:text-white'
                        }`}
                      >
                        {mode === 'PERCENT' ? '% Risk' : mode === 'CASH' ? '$ Cash' : 'Fixed Lots'}
                      </button>
                    ))}
                  </div>
                </div>

                {sizingMode === 'PERCENT' && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] text-white/60">
                      <span>Rủi ro theo vốn ({formatUsd(account.balance, 0)}):</span>
                      <strong className="text-[#00FF88] font-bold">
                        {riskPercent}% = {formatUsd(account.balance * (riskPercent / 100), 2)}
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
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] text-white/60">
                      <span>Ngân sách rủi ro tối đa:</span>
                      <strong className="text-[#00FF88] font-bold">{formatUsd(riskCash, 0)}</strong>
                    </div>
                    <input
                      type="number"
                      min={10}
                      step={50}
                      value={riskCash}
                      onChange={e => setRiskCash(Math.max(10, Number(e.target.value)))}
                      className="w-full bg-[#181C26] border border-white/15 rounded-lg px-3 py-1.5 text-white font-mono text-sm focus:border-[#00FF88] outline-none"
                    />
                  </div>
                )}

                {/* Main Lots Adjuster */}
                <div className="flex items-center justify-between gap-2 bg-[#181C26] p-2.5 rounded-xl border border-white/10">
                  <div className="text-left">
                    <span className="text-[10px] text-white/40 block">Khối Lượng (Lots):</span>
                    <span className="text-base sm:text-lg font-black text-white tracking-tight tabular-nums">
                      {lots.toFixed(2)} Lots
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {([-0.1, -0.01, 0.01, 0.1] as const).map(delta => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => {
                          setSizingMode('FIXED');
                          setLots(prev =>
                            Math.max(
                              spec.minLot,
                              Math.min(Math.min(10.0, spec.maxLot), parseFloat((prev + delta).toFixed(2)))
                            )
                          );
                        }}
                        className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-[11px] font-bold tabular-nums"
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. BIDIRECTIONAL STOP LOSS & TAKE PROFIT MATRIX */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {/* Stop Loss Card */}
                <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold">
                    <span className="text-[#FF3B3B]">🔻 Stop Loss</span>
                    <span className="text-[#FF3B3B] font-mono">
                      -{formatUsd(dollarLossAtSl)} (-{riskPercentOfEquity.toFixed(2)}%)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label className="text-[9px] text-white/40 block">Pips:</label>
                      <input
                        type="number"
                        min={3}
                        value={slPips}
                        onChange={e => {
                          setIsEditingSlPrice(false);
                          setSlPips(Math.max(3, Number(e.target.value) || 3));
                        }}
                        className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-white font-mono text-xs focus:border-[#FF3B3B] outline-none"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[9px] text-white/40 block">Giá SL:</label>
                      <input
                        type="number"
                        step={pipSize}
                        value={calculatedSlPrice}
                        onChange={e => handleSlPriceChange(e.target.value)}
                        className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-[#FF3B3B] font-mono text-xs font-bold focus:border-[#FF3B3B] outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Take Profit Card */}
                <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold">
                    <span className="text-[#00FF88]">🎯 Take Profit</span>
                    <span className="text-[#00FF88] font-mono">
                      +{formatUsd(dollarProfitAtTp)} (+{((dollarProfitAtTp / Math.max(account.balance, 1)) * 100).toFixed(2)}%)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label className="text-[9px] text-white/40 block">Pips:</label>
                      <input
                        type="number"
                        min={5}
                        value={tpPips}
                        onChange={e => {
                          setIsEditingTpPrice(false);
                          setTpPips(Math.max(5, Number(e.target.value) || 5));
                        }}
                        className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-white font-mono text-xs focus:border-[#00FF88] outline-none"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[9px] text-white/40 block">Giá TP:</label>
                      <input
                        type="number"
                        step={pipSize}
                        value={calculatedTpPrice}
                        onChange={e => handleTpPriceChange(e.target.value)}
                        className="w-full bg-[#181C26] border border-white/15 rounded-lg px-2.5 py-1 text-[#00FF88] font-mono text-xs font-bold focus:border-[#00FF88] outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. RISK / REWARD & MARGIN SUMMARY */}
              <div className="p-2.5 sm:p-3 bg-[#12151C] rounded-xl border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-white/40 text-[10px]">Tỷ lệ R:R:</span>
                  <span
                    className={`px-2 py-0.5 rounded font-black text-xs ${
                      riskRewardRatio >= 2.0
                        ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40'
                        : riskRewardRatio >= 1.5
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                          : 'bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30'
                    }`}
                  >
                    1 : {riskRewardRatio.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[10px] text-white/60">
                  <span>
                    Margin: <strong className="text-white">{formatUsd(requiredMargin)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Free: <strong className="text-[#00FF88]">{formatUsd(remainingFreeMargin, 0)}</strong>
                  </span>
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
                  <span className="truncate">Auto BE (+20p)</span>
                </label>

                <label className="flex items-center gap-1.5 p-2 rounded-lg bg-[#12151C] border border-white/5 cursor-pointer hover:border-white/15">
                  <input
                    type="checkbox"
                    checked={trailingStop}
                    onChange={e => setTrailingStop(e.target.checked)}
                    className="accent-[#00FF88] rounded"
                  />
                  <span className="truncate">Trailing Stop</span>
                </label>

                <label className="flex items-center gap-1.5 p-2 rounded-lg bg-[#12151C] border border-white/5 cursor-pointer hover:border-white/15">
                  <input
                    type="checkbox"
                    checked={useMultiTp}
                    onChange={e => setUseMultiTp(e.target.checked)}
                    className="accent-[#00FF88] rounded"
                  />
                  <span className="truncate">Multi-TP (3)</span>
                </label>
              </div>

              {/* Existing position info notice */}
              {existingPosition && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[10px] text-cyan-200">
                  <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>
                    Đang có vị thế <strong>{existingPosition.type} {existingPosition.lots}L {activeSymbol}</strong> mở sẵn.
                  </span>
                </div>
              )}

              {/* 7. LIVE PRE-TRADE RISK GUARDIAN GATEKEEPER */}
              <div
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-[10px] ${
                  riskCheckStatus.passed
                    ? 'bg-[#00FF88]/5 border-[#00FF88]/25 text-[#00FF88]'
                    : 'bg-[#FF3B3B]/10 border-[#FF3B3B]/35 text-[#FF3B3B]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {riskCheckStatus.passed ? (
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  )}
                  <span className="font-bold leading-snug">
                    Risk Guardian: {riskCheckStatus.passed ? 'PASSED' : riskCheckStatus.message}
                  </span>
                </div>

                {riskCheckStatus.code === 'RR_LOW' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingTpPrice(false);
                      setTpPips(Math.max(10, Math.ceil(slPips * 2)));
                    }}
                    className="px-2 py-1 rounded bg-[#00FF88] text-[#08090C] font-black uppercase whitespace-nowrap shrink-0"
                  >
                    Chuẩn hóa 1:2.0
                  </button>
                )}

                {riskCheckStatus.code === 'RISK_HIGH' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSizingMode('PERCENT');
                      setRiskPercent(1.0);
                    }}
                    className="px-2 py-1 rounded bg-[#00FF88] text-[#08090C] font-black uppercase whitespace-nowrap shrink-0"
                  >
                    Đặt 1.0%
                  </button>
                )}
              </div>

              {/* UNKNOWN / PENDING RECONCILIATION VERIFICATION BANNER */}
              {pendingVerificationState && (
                <div
                  role="status"
                  className="flex flex-col gap-2 p-3 rounded-xl bg-amber-500/15 border border-amber-400/45 text-xs text-amber-200"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-amber-300 uppercase text-[10px]">
                          {pendingVerificationState.executionStatus} · PENDING RECONCILIATION
                        </strong>
                        <span className="text-[11px] leading-snug">{pendingVerificationState.message}</span>
                        <div className="text-[10px] text-amber-300/70 mt-1">
                          Key: {pendingVerificationState.idempotencyKey}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleVerifyPendingOrder}
                      disabled={pendingVerificationState.checking}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#08090C] font-black text-[10px] uppercase cursor-pointer disabled:opacity-60"
                    >
                      {pendingVerificationState.checking ? 'Đang kiểm tra...' : 'Xác minh trạng thái lệnh'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        attemptIdempotencyKeyRef.current = '';
                        setPendingVerificationState(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 text-white/80 font-bold text-[10px] uppercase cursor-pointer"
                    >
                      Đóng cảnh báo
                    </button>
                  </div>
                </div>
              )}

              {/* SERVER REJECTION ERROR BANNER (NEVER FAIL SILENTLY) */}
              {executionError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 p-3 rounded-xl bg-[#FF3B3B]/15 border border-[#FF3B3B]/45 text-xs text-red-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#FF3B3B] shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-[#FF3B3B] uppercase text-[10px]">
                        Lệnh Bị Từ Chối
                      </strong>
                      <span className="text-[11px] leading-snug">{executionError}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExecutionError(null)}
                    className="p-1 text-white/50 hover:text-white shrink-0"
                    aria-label="Đóng thông báo lỗi"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* RESPONSIVE INSTITUTIONAL BOTTOM ACTION BAR */}
        {!executionSuccessTicket && (
          <div className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0E1117]/95 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center justify-between sm:block text-xs">
              <span className="text-white/40 text-[10px] sm:block">Ước tính Margin:</span>
              <div className="flex items-center gap-2 sm:block">
                <strong className="text-white tabular-nums">{formatUsd(requiredMargin)}</strong>
                <span className="sm:hidden text-[10px] text-white/50">
                  • Risk -{formatUsd(dollarLossAtSl)} ({riskPercentOfEquity.toFixed(2)}%)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 sm:py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white font-bold text-xs uppercase transition-all shrink-0"
              >
                Hủy
              </button>

              <button
                id="btn-confirm-instant-order"
                type="button"
                onClick={handleExecute}
                disabled={isSubmitting || !riskCheckStatus.passed || Boolean(pendingVerificationState)}
                className={`flex-1 sm:flex-initial px-4 sm:px-6 py-3 rounded-xl font-black text-[11px] sm:text-xs uppercase tracking-normal sm:tracking-wider flex items-center justify-center gap-1.5 shadow-xl active:scale-95 transition-all whitespace-nowrap min-h-[46px] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 ${
                  orderType === 'BUY'
                    ? 'bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#08090C] shadow-[0_0_20px_rgba(0,255,136,0.35)]'
                    : 'bg-[#FF3B3B] hover:bg-[#FF3B3B]/90 text-white shadow-[0_0_20px_rgba(255,59,59,0.35)]'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
                    <span>Đang Khớp Lệnh...</span>
                  </>
                ) : (
                  <>
                    {orderType === 'BUY' ? (
                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {orderType === 'BUY' ? 'XÁC NHẬN MUA' : 'XÁC NHẬN BÁN'} • {lots.toFixed(2)} LOTS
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
