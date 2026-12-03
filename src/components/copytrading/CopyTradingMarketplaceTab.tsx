import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  MasterTrader,
  CopiedPosition,
  CopierSubscription,
  SignalExecutionAudit,
  CopyDashboardStats,
  MasterTraderStyle,
} from '../../types/copytrading';
import {
  Users,
  TrendingUp,
  ShieldCheck,
  Zap,
  Award,
  DollarSign,
  Search,
  Filter,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  Lock,
  Globe,
  SlidersHorizontal,
  X,
  Play,
  Square,
  Sparkles,
  RefreshCw,
  PlusCircle,
  Briefcase,
  ChevronRight,
  PieChart,
  Radio,
  Clock,
  ArrowDownRight,
  Key,
  Copy,
  Terminal,
  Activity,
  Layers,
  BarChart3,
  Percent,
  Flame,
  Check,
  Trash2,
  Power,
  ShieldAlert,
} from 'lucide-react';

export const CopyTradingMarketplaceTab: React.FC = () => {
  const {
    account,
    language,
    t,
    playNotificationSound,
    addAuditLog,
  } = useTrading();

  // Helper for rendering high-tech algo strategy badges without simulated human faces
  const renderMasterIcon = (
    master: { name: string; algoIcon?: string; strategyCode?: string; flag?: string },
    size: 'sm' | 'md' | 'lg' = 'md'
  ) => {
    const iconName = master.algoIcon;
    const nameLower = (master.name || '').toLowerCase();
    
    let IconComp = Zap;
    let badgeColor = 'from-cyan-500/20 to-blue-500/10 border-cyan-500/40 text-cyan-400';

    if (iconName === 'Flame' || nameLower.includes('gold') || nameLower.includes('aureus')) {
      IconComp = Flame;
      badgeColor = 'from-amber-500/20 to-orange-500/10 border-amber-500/40 text-amber-400';
    } else if (iconName === 'ShieldCheck' || nameLower.includes('prop') || nameLower.includes('guard')) {
      IconComp = ShieldCheck;
      badgeColor = 'from-emerald-500/20 to-teal-500/10 border-emerald-500/40 text-emerald-400';
    } else if (iconName === 'Activity' || nameLower.includes('quant') || nameLower.includes('neural')) {
      IconComp = Activity;
      badgeColor = 'from-purple-500/20 to-indigo-500/10 border-purple-500/40 text-purple-400';
    }

    const sizeClass = size === 'sm' ? 'w-6 h-6 rounded-lg' : size === 'lg' ? 'w-12 h-12 rounded-xl' : 'w-10 h-10 rounded-xl';
    const iconSizeClass = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

    return (
      <div className="relative inline-flex items-center justify-center shrink-0">
        <div className={`${sizeClass} bg-gradient-to-br ${badgeColor} border flex items-center justify-center shadow-lg font-mono font-bold`}>
          <IconComp className={iconSizeClass} />
        </div>
        {master.flag && size !== 'sm' && (
          <span className="absolute -bottom-1 -right-1 text-xs">{master.flag}</span>
        )}
      </div>
    );
  };

  // State
  const [masters, setMasters] = useState<MasterTrader[]>([]);
  const [activePositions, setActivePositions] = useState<CopiedPosition[]>([]);
  const [subscriptions, setSubscriptions] = useState<CopierSubscription[]>([]);
  const [closedHistory, setClosedHistory] = useState<CopiedPosition[]>([]);
  const [signalAudits, setSignalAudits] = useState<SignalExecutionAudit[]>([]);
  const [stats, setStats] = useState<CopyDashboardStats>({
    totalAllocatedUSD: 0,
    activeCopiesCount: 0,
    openPositionsCount: 0,
    realizedProfitUSD: 0,
    unrealizedPnlUSD: 0,
    totalFeesPaidUSD: 0,
    winRate: 0,
    closedTradesCount: 0,
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedStyleFilter, setSelectedStyleFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('roiMonth');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'my_copies' | 'live_signals' | 'history' | 'register_master'>('leaderboard');
  
  // Modals
  const [copyModalMaster, setCopyModalMaster] = useState<MasterTrader | null>(null);
  const [detailModalMaster, setDetailModalMaster] = useState<MasterTrader | null>(null);
  const [bridgeModalMaster, setBridgeModalMaster] = useState<MasterTrader | null>(null);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState<boolean>(false);
  const [copiedKeyText, setCopiedKeyText] = useState<string | null>(null);

  // Copy Modal Form State
  const [allocateAmount, setAllocateAmount] = useState<number>(1000);
  const [copyMode, setCopyMode] = useState<'PROPORTIONAL' | 'FIXED_LOT'>('PROPORTIONAL');
  const [fixedLotSize, setFixedLotSize] = useState<number>(0.05);
  const [riskMultiplier, setRiskMultiplier] = useState<number>(1.0);
  const [maxDailyLossProtection, setMaxDailyLossProtection] = useState<number>(3.0);
  const [maxDrawdownUnfollow, setMaxDrawdownUnfollow] = useState<number>(10.0);
  const [copyStopLoss, setCopyStopLoss] = useState<boolean>(true);
  const [copyTakeProfit, setCopyTakeProfit] = useState<boolean>(true);
  const [antiSlippageLimit, setAntiSlippageLimit] = useState<number>(1.5);
  const [isSubmittingCopy, setIsSubmittingCopy] = useState<boolean>(false);

  // Register Master Form State
  const [regName, setRegName] = useState<string>('');
  const [regHandle, setRegHandle] = useState<string>('');
  const [regStyle, setRegStyle] = useState<MasterTraderStyle>('SMC Liquidity Scalper');
  const [regFee, setRegFee] = useState<number>(20);
  const [regMinCapital, setRegMinCapital] = useState<number>(500);
  const [regBroker, setRegBroker] = useState<string>('IC Markets (Raw Spread)');
  const [regBio, setRegBio] = useState<string>('');
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [registeredResult, setRegisteredResult] = useState<any | null>(null);

  // Signal Simulator State
  const [simSymbol, setSimSymbol] = useState<string>('XAUUSD');
  const [simAction, setSimAction] = useState<'OPEN' | 'CLOSE' | 'MODIFY'>('OPEN');
  const [simType, setSimType] = useState<'BUY' | 'SELL'>('BUY');
  const [simLots, setSimLots] = useState<number>(1.0);
  const [simPrice, setSimPrice] = useState<number>(2648.50);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  const getAuthHeaders = useCallback((withJson = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (withJson) headers['Content-Type'] = 'application/json';
    const token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  // Fetch Master Traders & Dashboard Data from Real Database API
  const fetchData = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setIsRefreshing(true);
    try {
      const authHeaders = getAuthHeaders(false);
      const hasToken = Boolean(authHeaders['Authorization']);

      // 1. Fetch public masters
      const mastersRes = await fetch(`/api/copytrading/masters?sort=${sortBy}`);
      if (mastersRes.ok) {
        const mastersData = await mastersRes.json();
        if (mastersData.masters) {
          setMasters(mastersData.masters);
        }
      }

      // 2. Fetch authenticated user dashboard & closed history
      if (hasToken) {
        const [dashRes, histRes] = await Promise.all([
          fetch('/api/copytrading/user/dashboard', { headers: authHeaders }),
          fetch('/api/copytrading/history?limit=30', { headers: authHeaders }),
        ]);
        if (dashRes.ok) {
          const dashData = await dashRes.json();
          if (dashData.stats) setStats(dashData.stats);
          if (dashData.subscriptions) setSubscriptions(dashData.subscriptions);
          if (dashData.activePositions) setActivePositions(dashData.activePositions);
        }
        if (histRes.ok) {
          const histData = await histRes.json();
          if (histData.history) setClosedHistory(histData.history);
        }
      }

      // 3. Fetch signal stream
      const streamRes = await fetch('/api/copytrading/signals/stream?limit=25');
      if (streamRes.ok) {
        const streamData = await streamRes.json();
        if (streamData.audits) setSignalAudits(streamData.audits);
      }
    } catch (err) {
      console.error('Error fetching copy trading data:', err);
    } finally {
      setIsLoading(false);
      if (showRefreshing) setIsRefreshing(false);
    }
  }, [sortBy, getAuthHeaders]);

  // Initial load and periodic refresh
  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchData();
    }, 6000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Filtered & Sorted Masters
  const filteredMasters = useMemo(() => {
    return masters.filter(m => {
      if (selectedStyleFilter !== 'ALL' && m.tradingStyle !== selectedStyleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = m.name.toLowerCase().includes(q);
        const matchHandle = m.handle.toLowerCase().includes(q);
        const matchCountry = m.country.toLowerCase().includes(q);
        const matchStyle = m.tradingStyle.toLowerCase().includes(q);
        const matchBroker = m.broker.toLowerCase().includes(q);
        if (!matchName && !matchHandle && !matchCountry && !matchStyle && !matchBroker) return false;
      }
      return true;
    });
  }, [masters, selectedStyleFilter, searchQuery]);

  // Check if a master is subscribed
  const isMasterSubscribed = useCallback((masterId: string) => {
    return subscriptions.some(s => s.masterId === masterId && s.status === 'ACTIVE');
  }, [subscriptions]);

  // Handle Open Copy Modal
  const handleOpenCopyModal = (master: MasterTrader) => {
    setCopyModalMaster(master);
    setAllocateAmount(Math.max(master.minCapitalUSD, 1000));
    setCopyMode(master.userCopyMode || 'PROPORTIONAL');
    setRiskMultiplier(master.userRiskMultiplier || 1.0);
    setMaxDailyLossProtection(3.0);
    setMaxDrawdownUnfollow(10.0);
  };

  // Handle Confirm Subscribe / Update Copy
  const handleConfirmSubscribe = async () => {
    if (!copyModalMaster) return;
    setIsSubmittingCopy(true);

    try {
      const res = await fetch('/api/copytrading/user/subscribe', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          masterId: copyModalMaster.id,
          allocatedAmountUSD: allocateAmount,
          copyMode,
          fixedLotSize,
          riskMultiplier,
          maxDailyLossStopPercent: maxDailyLossProtection,
          maxDrawdownUnfollowPercent: maxDrawdownUnfollow,
          copyStopLoss,
          copyTakeProfit,
          antiSlippageLimitPips: antiSlippageLimit,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        addAuditLog(data.message, 'success');
        playNotificationSound('success');
        setCopyModalMaster(null);
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Vui lòng đăng nhập để kích hoạt sao chép.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi kết nối sao chép: ${e.message}`, 'danger');
    } finally {
      setIsSubmittingCopy(false);
    }
  };

  // Handle Unsubscribe / Stop Copying
  const handleUnsubscribe = async (masterId: string, _masterName: string) => {
    try {
      const res = await fetch('/api/copytrading/user/unsubscribe', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          masterId,
          closeOpenPositions: true,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        addAuditLog(data.message, 'info');
        playNotificationSound('alert');
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Không thể dừng sao chép.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi khi dừng sao chép: ${e.message}`, 'danger');
    }
  };

  // Handle Close Single Copied Position
  const handleClosePosition = async (posId: string, _symbol: string) => {
    try {
      const res = await fetch('/api/copytrading/user/close-position', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ positionId: posId }),
      });

      if (res.ok) {
        const data = await res.json();
        addAuditLog(data.message, 'success');
        playNotificationSound('success');
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Không thể đóng vị thế sao chép.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi khi đóng lệnh: ${e.message}`, 'danger');
    }
  };

  // Handle Emergency Detach All (Panic Kill Switch)
  const handleEmergencyDetachAll = async () => {
    try {
      const res = await fetch('/api/copytrading/user/emergency-detach-all', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({}),
      });

      if (res.ok) {
        const data = await res.json();
        addAuditLog(data.message, 'warn');
        playNotificationSound('halt');
        setIsEmergencyModalOpen(false);
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Cần đăng nhập để ngắt kết nối khẩn cấp.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi ngắt kết nối khẩn cấp: ${e.message}`, 'danger');
    }
  };

  // Handle Register Master Profile
  const handleRegisterMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regHandle.trim()) {
      addAuditLog('Vui lòng nhập Tên Master và Handle định danh!', 'warn');
      return;
    }

    setIsRegistering(true);
    try {
      const res = await fetch('/api/copytrading/masters/register', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          name: regName.trim(),
          handle: regHandle.trim(),
          tradingStyle: regStyle,
          broker: regBroker,
          performanceFeePercent: regFee,
          minCapitalUSD: regMinCapital,
          bio: regBio.trim(),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setRegisteredResult(data);
        addAuditLog(data.message, 'success');
        playNotificationSound('success');
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Vui lòng đăng nhập để đăng ký hồ sơ Master.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi đăng ký Master: ${e.message}`, 'danger');
    } finally {
      setIsRegistering(false);
    }
  };

  // Handle Signal Ingest Webhook Test (uses only owner's registered Master secret from current session)
  const handleFireSimulatedSignal = async () => {
    const ownedMaster = registeredResult?.master;
    const ownedSecret = registeredResult?.bridgeInfo?.webhookSecret;
    if (!ownedMaster || !ownedSecret) {
      addAuditLog('Vui lòng đăng ký Master Bridge của bạn ở tab "Register Master" để nhận Webhook Secret test tín hiệu.', 'warn');
      return;
    }

    setIsSimulating(true);
    try {
      const res = await fetch(`/api/copytrading/masters/${ownedMaster.id}/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: ownedSecret,
          action: simAction,
          symbol: simSymbol,
          type: simType,
          lots: simLots,
          price: simPrice,
          stopLoss: simAction === 'OPEN' ? (simType === 'BUY' ? simPrice - 15 : simPrice + 15) : undefined,
          takeProfit: simAction === 'OPEN' ? (simType === 'BUY' ? simPrice + 30 : simPrice - 30) : undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        addAuditLog(`Tín hiệu ${simAction} ${simSymbol} từ ${ownedMaster.name} đã được sao chép tới ${data.executedCount} copiers!`, 'success');
        playNotificationSound('success');
        await fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        addAuditLog(err.error || 'Webhook từ chối tín hiệu.', 'danger');
      }
    } catch (e: any) {
      addAuditLog(`Lỗi bắn tín hiệu: ${e.message}`, 'danger');
    } finally {
      setIsSimulating(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyText(label);
    setTimeout(() => setCopiedKeyText(null), 2500);
  };

  return (
    <div className="space-y-6 pb-24 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* 1. Header & Institutional Status */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shadow-inner">
            <Radio className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold font-mono text-white tracking-tight">
                {language === 'vi' ? 'Sàn Sao Chép Lệnh Định Lượng (ECN Copy Trading)' : 'Institutional ECN Copy Trading'}
              </h1>
              <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Live ECN Zero Spread
              </span>
            </div>
            <p className="text-xs text-white/50 font-mono mt-0.5">
              {language === 'vi'
                ? 'Tự động sao chép lệnh thời gian thực từ các Quỹ & Master Trader ECN đã kiểm toán Myfxbook, bảo vệ rủi ro đa lớp.'
                : 'Real-time automated signal replication from verified institutional ECN Masters with multi-layer risk protection.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Emergency Kill Switch Button */}
          {activePositions.length > 0 && (
            <button
              onClick={() => setIsEmergencyModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm hover:shadow-rose-500/10"
              title="Tách khẩn cấp khỏi tất cả Master & Đóng toàn bộ lệnh sao chép ngay lập tức"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{language === 'vi' ? 'Tách Khẩn Cấp (Kill Switch)' : 'Emergency Detach'}</span>
            </button>
          )}

          <button
            onClick={() => fetchData(true)}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
            <span>{language === 'vi' ? 'Làm Mới Dữ Liệu' : 'Refresh Feed'}</span>
          </button>

          <button
            onClick={() => setActiveTab('register_master')}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{language === 'vi' ? 'Đăng Ký Làm Master' : 'Become a Master'}</span>
          </button>
        </div>
      </div>

      {/* 2. Quantitative Performance & Copier Portfolio Metrics Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-white/50 font-mono">
            <span>{language === 'vi' ? 'VỐN ĐANG PHÂN BỔ' : 'ALLOCATED CAPITAL'}</span>
            <DollarSign className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            ${stats.totalAllocatedUSD.toLocaleString()} <span className="text-xs text-white/40 font-normal">USD</span>
          </div>
          <div className="text-[11px] text-white/40 font-mono flex items-center gap-1.5">
            <Users className="w-3 h-3 text-cyan-400" />
            <span>{stats.activeCopiesCount} Master đang theo dõi</span>
          </div>
        </div>

        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-white/50 font-mono">
            <span>{language === 'vi' ? 'LỢI NHUẬN THỰC ĐÃ CHỐT' : 'REALIZED PROFIT'}</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className={`text-xl font-bold font-mono ${stats.realizedProfitUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.realizedProfitUSD >= 0 ? '+' : ''}${stats.realizedProfitUSD.toFixed(2)}
          </div>
          <div className="text-[11px] text-emerald-400/80 font-mono flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Win Rate: {stats.winRate}% ({stats.closedTradesCount} lệnh)</span>
          </div>
        </div>

        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-white/50 font-mono">
            <span>{language === 'vi' ? 'PNL LỆNH MỞ HIỆN TẠI' : 'OPEN COPIED PNL'}</span>
            <Activity className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className={`text-xl font-bold font-mono ${stats.unrealizedPnlUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.unrealizedPnlUSD >= 0 ? '+' : ''}${stats.unrealizedPnlUSD.toFixed(2)}
          </div>
          <div className="text-[11px] text-white/40 font-mono flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-amber-400" />
            <span>{stats.openPositionsCount} vị thế đang mở</span>
          </div>
        </div>

        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-white/50 font-mono">
            <span>{language === 'vi' ? 'GIÁP BẢO VỆ RỦI RO ECN' : 'ECN RISK GUARDIAN'}</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 flex items-center gap-1.5">
            <span>ACTIVE</span>
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              100%
            </span>
          </div>
          <div className="text-[11px] text-white/40 font-mono">
            Anti-Slippage & Auto Stop-Out
          </div>
        </div>
      </div>

      {/* 3. Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'leaderboard'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{language === 'vi' ? 'Bảng Xếp Hạng Master ECN' : 'Verified Master Traders'} ({masters.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('my_copies')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'my_copies'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>{language === 'vi' ? 'Vị Thế & Quản Lý Sao Chép' : 'Active Copies & Guardian'}</span>
          {activePositions.length > 0 && (
            <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-cyan-500 text-black font-extrabold">
              {activePositions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('live_signals')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'live_signals'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span>{language === 'vi' ? 'Dòng Tín Hiệu & Bridge' : 'Signal Stream & Bridge'}</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'history'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>{language === 'vi' ? 'Lịch Sử Lệnh Đã Chốt' : 'Closed Trade History'}</span>
        </button>

        <button
          onClick={() => setActiveTab('register_master')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeTab === 'register_master'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <PlusCircle className="w-4 h-4" />
          <span>{language === 'vi' ? 'Cổng Kết Nối Master (EA/API)' : 'Master EA Bridge'}</span>
        </button>
      </div>

      {/* 4. TAB 1: MASTER TRADER LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={language === 'vi' ? 'Tìm tên Master, broker, chiến lược...' : 'Search master, broker, style...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-[#16171A] border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs font-mono text-white placeholder:text-white/30 focus:outline-none focus:border-cyan-500/50"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
              <span className="text-xs text-white/40 font-mono whitespace-nowrap flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Lọc:
              </span>
              {['ALL', 'SMC Liquidity Scalper', 'Gold & Silver Volatility Master', 'Prop Firm FTMO Pass Specialist', 'Macro Quant AI Multi-Pair'].map(style => (
                <button
                  key={style}
                  onClick={() => setSelectedStyleFilter(style)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap transition-all cursor-pointer ${
                    selectedStyleFilter === style
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold'
                      : 'bg-[#16171A] text-white/50 border border-white/5 hover:text-white'
                  }`}
                >
                  {style === 'ALL' ? 'Tất Cả' : style.replace('Specialist', '').replace('Master', '')}
                </button>
              ))}
            </div>
          </div>

          {/* Master Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMasters.map(master => {
              const isSubscribed = isMasterSubscribed(master.id);

              return (
                <div
                  key={master.id}
                  className="bg-[#0E1013] border border-white/10 hover:border-cyan-500/30 rounded-2xl p-5 space-y-4 shadow-xl transition-all relative overflow-hidden group"
                >
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {renderMasterIcon(master, 'lg')}
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-bold font-mono text-white">{master.name}</h3>
                          {master.strategyCode && (
                            <span className="px-1.5 py-0.5 text-[9px] font-mono font-extrabold rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                              {master.strategyCode}
                            </span>
                          )}
                          {master.verifiedBadge && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" title="Verified Track Record" />
                          )}
                          <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-white/5 text-white/70 border border-white/10 font-mono">
                            {master.tier}
                          </span>
                        </div>
                        <div className="text-xs text-white/40 font-mono flex items-center gap-2 mt-0.5">
                          <span>{master.handle}</span>
                          <span>•</span>
                          <span className="text-emerald-400 font-semibold">{master.broker}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <div className="text-xs text-white/40">ROI THÁNG</div>
                      <div className="text-lg font-extrabold text-emerald-400">+{master.roiMonth}%</div>
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="text-xs text-white/60 font-sans line-clamp-2 leading-relaxed bg-[#14161A] p-2.5 rounded-xl border border-white/5">
                    {master.bio}
                  </p>

                  {/* Quant Performance Matrix */}
                  <div className="grid grid-cols-4 gap-2 bg-[#121417] p-3 rounded-xl border border-white/5 font-mono text-center">
                    <div>
                      <div className="text-[10px] text-white/40 uppercase">Win Rate</div>
                      <div className="text-xs font-bold text-white mt-0.5">{master.winRate}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/40 uppercase">Sharpe</div>
                      <div className="text-xs font-bold text-cyan-400 mt-0.5">{master.sharpeRatio}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/40 uppercase">Max DD</div>
                      <div className="text-xs font-bold text-emerald-400 mt-0.5">{master.maxDrawdown}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-white/40 uppercase">Profit Factor</div>
                      <div className="text-xs font-bold text-white mt-0.5">{master.profitFactor}</div>
                    </div>
                  </div>

                  {/* Financial Metrics */}
                  <div className="flex items-center justify-between text-xs font-mono text-white/60 border-t border-white/5 pt-2">
                    <div>
                      AUM: <strong className="text-white">${(master.aumUSD / 1000).toFixed(0)}k</strong> ({master.copiersCount} copiers)
                    </div>
                    <div>
                      Phí Lợi Nhuận: <strong className="text-amber-400">{master.performanceFeePercent}%</strong> (High Watermark)
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => setDetailModalMaster(master)}
                      className="flex-1 py-2 rounded-xl bg-[#16171A] hover:bg-[#1E2024] border border-white/10 text-white font-mono text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Soi Danh Mục & Kiểm Toán</span>
                    </button>

                    {isSubscribed ? (
                      <button
                        onClick={() => handleUnsubscribe(master.id, master.name)}
                        className="py-2 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 font-mono text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Square className="w-3 h-3" />
                        <span>Dừng Sao Chép</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenCopyModal(master)}
                        className="py-2 px-5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-black font-mono text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-cyan-500/20"
                      >
                        <Play className="w-3 h-3 fill-black" />
                        <span>Sao Chép Ngay</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. TAB 2: MY ACTIVE COPIES & RISK GUARDIAN */}
      {activeTab === 'my_copies' && (
        <div className="space-y-6">
          {/* Subscriptions List */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                <h2 className="text-xs uppercase tracking-[0.2em] font-bold font-mono text-white">
                  {language === 'vi' ? 'DANH SÁCH MASTER ĐANG SAO CHÉP' : 'ACTIVE MASTER SUBSCRIPTIONS'} ({subscriptions.filter(s => s.status === 'ACTIVE').length})
                </h2>
              </div>
              <span className="text-xs font-mono text-emerald-400 font-bold">
                Tự động sao chép: Đang Bật
              </span>
            </div>

            {subscriptions.filter(s => s.status === 'ACTIVE').length === 0 ? (
              <div className="text-center py-10 text-white/40 font-mono text-xs space-y-2">
                <div>Chưa có Master nào được kết nối sao chép.</div>
                <button
                  onClick={() => setActiveTab('leaderboard')}
                  className="px-4 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-bold transition-all cursor-pointer"
                >
                  Khám phá Bảng Xếp Hạng Master
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {subscriptions
                  .filter(s => s.status === 'ACTIVE')
                  .map(sub => {
                    const master = masters.find(m => m.id === sub.masterId);
                    return (
                      <div
                        key={sub.id}
                        className="bg-[#14161A] p-4 rounded-xl border border-white/5 space-y-3 font-mono text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            {renderMasterIcon(master || { name: sub.masterId }, 'md')}
                            <div>
                              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                                <span>{master?.name || sub.masterId}</span>
                                {master?.strategyCode && (
                                  <span className="px-1.5 py-0.2 text-[9px] font-mono rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                                    {master.strategyCode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-white/40">{master?.tradingStyle}</div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold">
                            ĐANG KẾT NỐI
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-[#0A0B0D] p-2.5 rounded-lg border border-white/5 text-center">
                          <div>
                            <div className="text-[10px] text-white/40">Vốn Phân Bổ</div>
                            <div className="font-bold text-white mt-0.5">${sub.allocatedAmountUSD}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-white/40">Lợi Nhuận</div>
                            <div className={`font-bold mt-0.5 ${sub.realizedProfitUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              +${sub.realizedProfitUSD.toFixed(2)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-white/40">Hệ Số Rủi Ro</div>
                            <div className="font-bold text-cyan-400 mt-0.5">{sub.riskMultiplier}x ({sub.copyMode})</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-white/50 pt-1">
                          <span>Max Drawdown Dừng: <strong>{sub.maxDrawdownUnfollowPercent}%</strong></span>
                          <button
                            onClick={() => handleUnsubscribe(sub.masterId, master?.name || sub.masterId)}
                            className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                          >
                            Dừng sao chép
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Active Copied Open Trades Table */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-400" />
                <h2 className="text-xs uppercase tracking-[0.2em] font-bold font-mono text-white">
                  {language === 'vi' ? 'VỊ THẾ SAO CHÉP ĐANG MỞ THỜI GIAN THỰC' : 'LIVE OPEN COPIED POSITIONS'} ({activePositions.length})
                </h2>
              </div>
              <span className="text-xs font-mono text-white/40">
                Mark-to-Market Realtime
              </span>
            </div>

            {activePositions.length === 0 ? (
              <div className="text-center py-10 text-white/40 font-mono text-xs">
                Hiện tại không có lệnh sao chép nào đang mở. Khi Master phát tín hiệu, lệnh sẽ tự động khớp vào đây với độ trễ siêu thấp.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-white/40 text-[11px] uppercase">
                      <th className="py-2.5 px-3">Master</th>
                      <th className="py-2.5 px-3">Cặp Tiền</th>
                      <th className="py-2.5 px-3">Loại</th>
                      <th className="py-2.5 px-3">Khối Lượng</th>
                      <th className="py-2.5 px-3">Giá Vào</th>
                      <th className="py-2.5 px-3">Giá Hiện Tại</th>
                      <th className="py-2.5 px-3">SL / TP</th>
                      <th className="py-2.5 px-3 text-right">PnL Hiện Tại</th>
                      <th className="py-2.5 px-3 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {activePositions.map(pos => {
                      const isProfit = pos.pnlUSD >= 0;
                      return (
                        <tr key={pos.id} className="hover:bg-white/5 transition-all">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              {renderMasterIcon({ name: pos.masterName, algoIcon: pos.algoIcon, strategyCode: pos.masterCode }, 'sm')}
                              <div>
                                <span className="font-semibold text-white block">{pos.masterName}</span>
                                {pos.masterCode && (
                                  <span className="text-[10px] text-cyan-400 font-mono">{pos.masterCode}</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-bold text-white">{pos.symbol}</td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              pos.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                            }`}>
                              {pos.type}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-white/80">
                            {pos.userLots.toFixed(2)} Lot <span className="text-white/30 text-[10px]">({pos.masterLots.toFixed(2)} M)</span>
                          </td>
                          <td className="py-3 px-3 text-white/70">{pos.userEntryPrice}</td>
                          <td className="py-3 px-3 text-white font-bold">{pos.currentPrice}</td>
                          <td className="py-3 px-3 text-white/50 text-[11px]">
                            {pos.stopLoss || 'None'} / {pos.takeProfit || 'None'}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {isProfit ? '+' : ''}${pos.pnlUSD.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-white/40">
                              ({pos.pnlPips >= 0 ? '+' : ''}{pos.pnlPips} pips)
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => handleClosePosition(pos.id, pos.symbol)}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px] font-bold cursor-pointer transition-all"
                            >
                              Đóng Lệnh
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. TAB 3: SIGNAL STREAM & EA WEBHOOK AUDIT */}
      {activeTab === 'live_signals' && (
        <div className="space-y-6">
          {/* Signal Ingestion Test Console */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" />
                <h2 className="text-xs uppercase tracking-[0.2em] font-bold font-mono text-white">
                  {language === 'vi' ? 'BỘ GIẢ LẬP & KIỂM TRA WEBHOOK MASTER (MT4/MT5 BRIDGE)' : 'WEBHOOK INGESTION TESTER'}
                </h2>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-mono">
                Sub-Millisecond Engine
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
              <div>
                <label className="text-[10px] text-white/40 block mb-1">CẶP TIỀN</label>
                <select
                  value={simSymbol}
                  onChange={e => setSimSymbol(e.target.value)}
                  className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                >
                  <option value="XAUUSD">XAUUSD (Vàng)</option>
                  <option value="EURUSD">EURUSD</option>
                  <option value="GBPUSD">GBPUSD</option>
                  <option value="USDJPY">USDJPY</option>
                  <option value="BTCUSD">BTCUSD</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-white/40 block mb-1">HÀNH ĐỘNG</label>
                <select
                  value={simAction}
                  onChange={e => setSimAction(e.target.value as any)}
                  className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                >
                  <option value="OPEN">Mở Lệnh (OPEN)</option>
                  <option value="CLOSE">Chốt Lệnh (CLOSE)</option>
                  <option value="MODIFY">Sửa SL/TP (MODIFY)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-white/40 block mb-1">CHIỀU LỆNH</label>
                <select
                  value={simType}
                  onChange={e => setSimType(e.target.value as any)}
                  className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                >
                  <option value="BUY">BUY (Mua)</option>
                  <option value="SELL">SELL (Bán)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-white/40 block mb-1">LOTS MASTER</label>
                <input
                  type="number"
                  step="0.1"
                  value={simLots}
                  onChange={e => setSimLots(Number(e.target.value))}
                  className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-white/40 block mb-1">GIÁ KHỚP</label>
                <input
                  type="number"
                  step="0.01"
                  value={simPrice}
                  onChange={e => setSimPrice(Number(e.target.value))}
                  className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleFireSimulatedSignal}
                disabled={isSimulating}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-mono text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                <Radio className={`w-4 h-4 ${isSimulating ? 'animate-spin' : ''}`} />
                <span>Bắn Tín Hiệu Thử Nghiệm Tới Toàn Mạng Copiers</span>
              </button>
            </div>
          </div>

          {/* Signal Audit Log Stream */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs uppercase tracking-[0.2em] font-bold font-mono text-white">
                  {language === 'vi' ? 'NHẬT KÝ KHỚP LỆNH THỜI GIAN THỰC (AUDIT LOG)' : 'REAL-TIME SIGNAL EXECUTION AUDIT'} ({signalAudits.length})
                </h2>
              </div>
              <span className="text-xs font-mono text-white/40">
                Độ trễ trung bình: <strong>12ms</strong>
              </span>
            </div>

            <div className="space-y-2.5">
              {signalAudits.map(audit => (
                <div
                  key={audit.id}
                  className="bg-[#14161A] p-3.5 rounded-xl border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-2 font-mono text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      audit.action === 'OPEN' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cyan-500/20 text-cyan-400'
                    }`}>
                      {audit.action} {audit.type}
                    </span>
                    <span className="font-bold text-white">{audit.symbol}</span>
                    <span className="text-white/40 text-[11px]">{audit.lots} Lots</span>
                    <span className="text-cyan-400 text-[11px]">từ {audit.masterName}</span>
                  </div>

                  <div className="flex items-center gap-4 text-[11px] text-white/60">
                    <span>Khớp: <strong className="text-white">{audit.copiersExecuted} copiers</strong></span>
                    <span>Độ trễ: <strong className="text-emerald-400">{audit.avgLatencyMs}ms</strong></span>
                    <span>Trượt giá: <strong className="text-white">{audit.avgSlippagePips}p</strong></span>
                    <span className="text-white/30">{new Date(audit.timestamp).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. TAB 4: CLOSED COPIED HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              <h2 className="text-xs uppercase tracking-[0.2em] font-bold font-mono text-white">
                {language === 'vi' ? 'LỊCH SỬ LỆNH SAO CHÉP ĐÃ CHỐT' : 'CLOSED COPIED TRADE HISTORY'} ({closedHistory.length})
              </h2>
            </div>
            <span className="text-xs font-mono text-white/40">
              Kiểm toán thuế & Hiệu suất
            </span>
          </div>

          {closedHistory.length === 0 ? (
            <div className="text-center py-10 text-white/40 font-mono text-xs">
              Chưa có lịch sử lệnh sao chép đã đóng.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-white/40 text-[11px] uppercase">
                    <th className="py-2.5 px-3">Master</th>
                    <th className="py-2.5 px-3">Cặp Tiền</th>
                    <th className="py-2.5 px-3">Loại</th>
                    <th className="py-2.5 px-3">Khối Lượng</th>
                    <th className="py-2.5 px-3">Giá Vào</th>
                    <th className="py-2.5 px-3">Giá Đóng</th>
                    <th className="py-2.5 px-3">Lý Do Đóng</th>
                    <th className="py-2.5 px-3 text-right">Lợi Nhuận (PnL)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {closedHistory.map(pos => {
                    const isProfit = pos.pnlUSD >= 0;
                    return (
                      <tr key={pos.id} className="hover:bg-white/5 transition-all">
                        <td className="py-3 px-3 font-semibold text-white">{pos.masterName}</td>
                        <td className="py-3 px-3 font-bold text-white">{pos.symbol}</td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            pos.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                          }`}>
                            {pos.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-white/80">{pos.userLots.toFixed(2)} Lot</td>
                        <td className="py-3 px-3 text-white/70">{pos.userEntryPrice}</td>
                        <td className="py-3 px-3 text-white font-bold">{pos.closePrice || pos.currentPrice}</td>
                        <td className="py-3 px-3 text-white/50 text-[11px]">
                          {pos.exitReason || 'TP/SL/Manual'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {isProfit ? '+' : ''}${pos.pnlUSD.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-white/40">
                            ({pos.pnlPips >= 0 ? '+' : ''}{pos.pnlPips} pips)
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 8. TAB 5: REGISTER AS MASTER TRADER */}
      {activeTab === 'register_master' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#0E1013] border border-white/10 rounded-2xl p-6 space-y-5 shadow-xl">
            <div className="border-b border-white/5 pb-3">
              <h2 className="text-base font-bold font-mono text-white">
                {language === 'vi' ? 'Đăng Ký Niêm Yết Master Trader Chuyên Nghiệp' : 'Register as an Institutional Master Trader'}
              </h2>
              <p className="text-xs text-white/50 font-mono mt-1">
                Phát tín hiệu trực tiếp từ MetaTrader 4/5, cTrader hoặc API và nhận 15% - 25% phí chia sẻ lợi nhuận (Performance Fee) định kỳ.
              </p>
            </div>

            {registeredResult ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 space-y-4 font-mono text-xs">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Hồ Sơ Master Đã Niêm Yết Thành Công!</span>
                </div>
                <div className="space-y-2 bg-[#0A0B0D] p-3 rounded-xl border border-white/5 text-white/80">
                  <div>Tên Master: <strong className="text-white">{registeredResult.master.name}</strong></div>
                  <div>Handle: <strong className="text-cyan-400">{registeredResult.master.handle}</strong></div>
                  <div>Phí Lợi Nhuận: <strong className="text-amber-400">{registeredResult.master.performanceFeePercent}%</strong></div>
                  <div className="pt-2 border-t border-white/5">
                    <span className="text-white/40 block mb-1">URL WEBHOOK NHẬN TÍN HIỆU:</span>
                    <code className="px-2 py-1 rounded bg-black text-cyan-400 font-mono block overflow-x-auto">
                      {window.location.origin}{registeredResult.bridgeInfo.webhookUrl}
                    </code>
                  </div>
                  <div className="pt-1">
                    <span className="text-white/40 block mb-1">SECRET KEY BẢO MẬT:</span>
                    <code className="px-2 py-1 rounded bg-black text-amber-400 font-mono block overflow-x-auto">
                      {registeredResult.bridgeInfo.webhookSecret}
                    </code>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setRegisteredResult(null);
                    setActiveTab('leaderboard');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-black font-bold cursor-pointer"
                >
                  Xem Trên Bảng Xếp Hạng
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegisterMaster} className="space-y-4 font-mono text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] text-white/60 block mb-1">TÊN MASTER / QUỸ *</label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Quantitative SMC Prime"
                      value={regName}
                      onChange={e => setRegName(e.target.value)}
                      className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-cyan-500/50"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-white/60 block mb-1">HANDLE ĐỊNH DANH *</label>
                    <input
                      type="text"
                      required
                      placeholder="@quant_prime"
                      value={regHandle}
                      onChange={e => setRegHandle(e.target.value)}
                      className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-cyan-500/50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-[11px] text-white/60 block mb-1">PHONG CÁCH GIAO DỊCH</label>
                    <select
                      value={regStyle}
                      onChange={e => setRegStyle(e.target.value as any)}
                      className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none"
                    >
                      <option value="SMC Liquidity Scalper">SMC Liquidity Scalper</option>
                      <option value="Gold & Silver Volatility Master">Gold & Silver Volatility</option>
                      <option value="Prop Firm FTMO Pass Specialist">Prop Firm FTMO Pass</option>
                      <option value="Macro Quant AI Multi-Pair">Macro Quant AI Multi-Pair</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-white/60 block mb-1">SÀN GIAO DỊCH (BROKER)</label>
                    <select
                      value={regBroker}
                      onChange={e => setRegBroker(e.target.value)}
                      className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none"
                    >
                      <option value="IC Markets (Raw Spread)">IC Markets (Raw Spread)</option>
                      <option value="Pepperstone Pro ECN">Pepperstone Pro ECN</option>
                      <option value="cTrader ECN Zero">cTrader ECN Zero</option>
                      <option value="Exness Pro Raw">Exness Pro Raw</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] text-white/60 block mb-1">PHÍ CHIA SẺ LỢI NHUẬN (%)</label>
                    <input
                      type="number"
                      min="10"
                      max="30"
                      value={regFee}
                      onChange={e => setRegFee(Number(e.target.value))}
                      className="w-full bg-[#16171A] border border-white/10 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-white/60 block mb-1">MÔ TẢ CHIẾN LƯỢC & QUẢN TRỊ RỦI RO</label>
                  <textarea
                    rows={3}
                    placeholder="Mô tả tóm tắt phương pháp giao dịch, quy tắc quản trị vốn, tỷ lệ R:R và cam kết drawdown..."
                    value={regBio}
                    onChange={e => setRegBio(e.target.value)}
                    className="w-full bg-[#16171A] border border-white/10 rounded-xl p-3 text-white font-sans text-xs focus:outline-none focus:border-cyan-500/50"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isRegistering}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-black font-mono text-xs font-black transition-all cursor-pointer shadow-lg shadow-cyan-500/20"
                  >
                    {isRegistering ? 'Đang Khởi Tạo Bridge...' : 'Tạo Hồ Sơ & Nhận Webhook Token EA Ngay'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Instructions Card */}
          <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-6 space-y-4 font-mono text-xs shadow-xl">
            <div className="flex items-center gap-2 text-cyan-400 font-bold border-b border-white/5 pb-3">
              <Key className="w-4 h-4" />
              <span>HƯỚNG DẪN KẾT NỐI EA / MT4 / MT5</span>
            </div>

            <div className="space-y-3 text-white/70 font-sans leading-relaxed text-[11px]">
              <p>
                1. <strong>Cài đặt EA Webhook</strong> trên MetaTrader 4 hoặc MetaTrader 5 VPS của bạn.
              </p>
              <p>
                2. Bật tùy chọn <code>Allow WebRequest for listed URL</code> trong MT4/MT5 Options và thêm URL hệ thống.
              </p>
              <p>
                3. Khi vào lệnh, EA sẽ tự động phát JSON payload chuẩn ECN tới máy chủ với độ trễ dưới <strong>15ms</strong>.
              </p>
              <p>
                4. Toàn bộ người sao chép (Copiers) sẽ khớp lệnh tương ứng theo tỷ lệ vốn và bộ lọc trượt giá an toàn.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: SMART COPY CONFIGURATION MODAL */}
      {copyModalMaster && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#0E1013] border border-white/15 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                {renderMasterIcon(copyModalMaster, 'md')}
                <div>
                  <h3 className="text-sm font-bold font-mono text-white flex items-center gap-1.5">
                    <span>Sao Chép: {copyModalMaster.name}</span>
                    {copyModalMaster.strategyCode && (
                      <span className="px-1.5 py-0.2 text-[9px] font-mono rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                        {copyModalMaster.strategyCode}
                      </span>
                    )}
                  </h3>
                  <div className="text-[10px] text-white/40 font-mono">
                    {copyModalMaster.tradingStyle} • Phí {copyModalMaster.performanceFeePercent}%
                  </div>
                </div>
              </div>
              <button
                onClick={() => setCopyModalMaster(null)}
                className="p-1 rounded-lg text-white/40 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 font-mono text-xs">
              {/* Allocate Capital */}
              <div>
                <div className="flex justify-between text-[11px] text-white/60 mb-1">
                  <span>SỐ VỐN PHÂN BỔ (USD)</span>
                  <span>Tối thiểu: ${copyModalMaster.minCapitalUSD} USD</span>
                </div>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min={copyModalMaster.minCapitalUSD}
                    step="100"
                    value={allocateAmount}
                    onChange={e => setAllocateAmount(Number(e.target.value))}
                    className="w-full bg-[#16171A] border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-white font-mono font-bold text-sm focus:outline-none focus:border-cyan-500/50"
                  />
                </div>
              </div>

              {/* Copy Sizing Mode */}
              <div>
                <label className="text-[11px] text-white/60 block mb-1.5">CHẾ ĐỘ TÍNH KHỐI LƯỢNG (LOT SIZING)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCopyMode('PROPORTIONAL')}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      copyMode === 'PROPORTIONAL'
                        ? 'bg-cyan-500/15 border-cyan-500 text-white font-bold'
                        : 'bg-[#16171A] border-white/5 text-white/50'
                    }`}
                  >
                    <div className="text-xs">Theo Tỷ Lệ Vốn (Khuyên Dùng)</div>
                    <div className="text-[10px] text-white/40 mt-0.5">Tự động cân đối tỷ lệ rủi ro</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCopyMode('FIXED_LOT')}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      copyMode === 'FIXED_LOT'
                        ? 'bg-cyan-500/15 border-cyan-500 text-white font-bold'
                        : 'bg-[#16171A] border-white/5 text-white/50'
                    }`}
                  >
                    <div className="text-xs">Cố Định Số Lot</div>
                    <div className="text-[10px] text-white/40 mt-0.5">Cố định 0.01 - 1.00 Lot</div>
                  </button>
                </div>
              </div>

              {/* Risk Multiplier */}
              <div>
                <div className="flex justify-between text-[11px] text-white/60 mb-1">
                  <span>HỆ SỐ RỦI RO (RISK MULTIPLIER)</span>
                  <span className="text-cyan-400 font-bold">{riskMultiplier}x</span>
                </div>
                <input
                  type="range"
                  min="0.25"
                  max="2.5"
                  step="0.25"
                  value={riskMultiplier}
                  onChange={e => setRiskMultiplier(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              {/* Auto Risk Controls */}
              <div className="grid grid-cols-2 gap-3 bg-[#121417] p-3 rounded-xl border border-white/5">
                <div>
                  <span className="text-[10px] text-white/40 block mb-1">MAX DRAWDOWN DỪNG</span>
                  <input
                    type="number"
                    min="5"
                    max="25"
                    value={maxDrawdownUnfollow}
                    onChange={e => setMaxDrawdownUnfollow(Number(e.target.value))}
                    className="w-full bg-[#16171A] border border-white/10 rounded-lg px-2.5 py-1 text-white font-mono text-xs"
                  />
                </div>

                <div>
                  <span className="text-[10px] text-white/40 block mb-1">TRƯỢT GIÁ TỐI ĐA</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="5.0"
                    value={antiSlippageLimit}
                    onChange={e => setAntiSlippageLimit(Number(e.target.value))}
                    className="w-full bg-[#16171A] border border-white/10 rounded-lg px-2.5 py-1 text-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCopyModalMaster(null)}
                  className="flex-1 py-2.5 rounded-xl bg-[#16171A] hover:bg-white/10 text-white font-mono text-xs font-semibold cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubscribe}
                  disabled={isSubmittingCopy}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-black font-mono text-xs font-black transition-all cursor-pointer shadow-lg shadow-cyan-500/20"
                >
                  {isSubmittingCopy ? 'Đang Kết Nối...' : 'Xác Nhận Sao Chép Ngay'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: MASTER DETAILS AUDIT MODAL */}
      {detailModalMaster && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#0E1013] border border-white/15 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                {renderMasterIcon(detailModalMaster, 'lg')}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold font-mono text-white">{detailModalMaster.name}</h3>
                    {detailModalMaster.strategyCode && (
                      <span className="px-2 py-0.5 text-[10px] rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono font-bold">
                        {detailModalMaster.strategyCode}
                      </span>
                    )}
                    <span className="px-2 py-0.5 text-[10px] rounded bg-white/5 text-white/70 border border-white/10 font-mono font-bold">
                      {detailModalMaster.tier}
                    </span>
                  </div>
                  <div className="text-xs text-white/40 font-mono">
                    {detailModalMaster.broker} • {detailModalMaster.accountNumberMasked}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalMaster(null)}
                className="p-1 rounded-lg text-white/40 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Performance Stats */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-[#121417] p-3.5 rounded-xl border border-white/5 font-mono text-center">
              <div>
                <div className="text-[10px] text-white/40">ROI 1T</div>
                <div className="text-xs font-bold text-emerald-400 mt-0.5">+{detailModalMaster.roiMonth}%</div>
              </div>
              <div>
                <div className="text-[10px] text-white/40">ROI 3T</div>
                <div className="text-xs font-bold text-emerald-400 mt-0.5">+{detailModalMaster.roi3Months}%</div>
              </div>
              <div>
                <div className="text-[10px] text-white/40">Win Rate</div>
                <div className="text-xs font-bold text-white mt-0.5">{detailModalMaster.winRate}%</div>
              </div>
              <div>
                <div className="text-[10px] text-white/40">Sharpe</div>
                <div className="text-xs font-bold text-cyan-400 mt-0.5">{detailModalMaster.sharpeRatio}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/40">Sortino</div>
                <div className="text-xs font-bold text-cyan-400 mt-0.5">{detailModalMaster.sortinoRatio}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/40">Max DD</div>
                <div className="text-xs font-bold text-emerald-400 mt-0.5">{detailModalMaster.maxDrawdown}%</div>
              </div>
            </div>

            {/* Bio & Strategy */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold font-mono text-white uppercase tracking-wider">Luận Điểm Chiến Lược</h4>
              <p className="text-xs text-white/70 font-sans leading-relaxed bg-[#14161A] p-3.5 rounded-xl border border-white/5">
                {detailModalMaster.bio}
              </p>
            </div>

            {/* Traded Pairs Distribution */}
            <div className="space-y-2 font-mono text-xs">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Phân Bổ Cặp Tiền Tệ</h4>
              <div className="flex gap-2">
                {detailModalMaster.tradedPairsDistribution.map(item => (
                  <div key={item.symbol} className="flex-1 bg-[#14161A] p-2.5 rounded-xl border border-white/5 text-center">
                    <div className="text-white font-bold">{item.symbol}</div>
                    <div className="text-cyan-400 font-extrabold text-[11px] mt-0.5">{item.percent}%</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Verified Trades */}
            <div className="space-y-2 font-mono text-xs">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Lịch Sử Lệnh Gần Nhất ({detailModalMaster.recentTrades.length})</h4>
              <div className="space-y-1.5">
                {detailModalMaster.recentTrades.map(trade => (
                  <div
                    key={trade.id}
                    className="bg-[#14161A] p-2.5 rounded-lg border border-white/5 flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.2 text-[9px] font-black rounded ${
                        trade.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {trade.type}
                      </span>
                      <span className="font-bold text-white">{trade.symbol}</span>
                      <span className="text-white/40">{trade.lots} Lot</span>
                    </div>
                    <div className="text-emerald-400 font-bold">
                      +${trade.pnlUSD.toFixed(2)} (+{trade.pips}p)
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => {
                  setDetailModalMaster(null);
                  handleOpenCopyModal(detailModalMaster);
                }}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-black font-mono text-xs font-black cursor-pointer shadow-lg shadow-cyan-500/20"
              >
                Sao Chép Master Này Ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: EMERGENCY DETACH ALL (PANIC BUTTON) */}
      {isEmergencyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#0E1013] border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold font-mono text-white">Xác Nhận Tách Khẩn Cấp (Kill Switch)</h3>
                <p className="text-[11px] text-white/50 font-mono">Bảo vệ vốn khẩn cấp</p>
              </div>
            </div>

            <div className="text-xs text-white/70 font-sans leading-relaxed bg-[#16171A] p-3.5 rounded-xl border border-white/5 space-y-2">
              <p>Hệ thống sẽ thực hiện ngay lập tức 2 hành động:</p>
              <ul className="list-disc pl-4 space-y-1 text-white/90 font-mono text-[11px]">
                <li>Đóng toàn bộ <strong>{activePositions.length} vị thế sao chép</strong> đang mở theo giá thị trường hiện tại.</li>
                <li>Tạm dừng kết nối sao chép với tất cả các Master Traders.</li>
              </ul>
              <p className="text-emerald-400 font-mono text-[11px]">Toàn bộ số dư vốn sẽ được bảo toàn nguyên vẹn về tài khoản của bạn.</p>
            </div>

            <div className="flex items-center gap-3 pt-2 font-mono text-xs">
              <button
                type="button"
                onClick={() => setIsEmergencyModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#16171A] hover:bg-white/10 text-white font-semibold cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleEmergencyDetachAll}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black cursor-pointer shadow-lg shadow-rose-500/20"
              >
                Xác Nhận Đóng Khẩn Cấp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
