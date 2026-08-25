import React, { useState, useMemo } from 'react';
import {
  Trash2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Filter,
  CheckSquare,
  Square,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Database,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Clock,
  Zap,
  DollarSign,
  Layers,
  X,
  RefreshCw,
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { JournalEntry, SmartDeleteFilterType, SmartDeleteOptions } from '../../types/trading';

interface SmartHistoryCleanupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUndoToastTrigger?: (count: number) => void;
}

export const SmartHistoryCleanupModal: React.FC<SmartHistoryCleanupModalProps> = ({
  isOpen,
  onClose,
  onUndoToastTrigger,
}) => {
  const {
    journalLogs,
    smartDeleteHistory,
    deleteHistoryEntries,
    account,
    t,
    language,
    currencyStrengths,
  } = useTrading();

  const [activeTab, setActiveTab] = useState<'smart_filter' | 'selective' | 'full_reset'>('smart_filter');
  const [selectedFilterType, setSelectedFilterType] = useState<SmartDeleteFilterType>('losses');
  const [filterDays, setFilterDays] = useState<number>(7);
  const [filterSymbol, setFilterSymbol] = useState<string>('EURUSD');
  const [thresholdLoss, setThresholdLoss] = useState<number>(50);
  const [selectedTradeIds, setSelectedTradeIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [resetBalanceToDefault, setResetBalanceToDefault] = useState<boolean>(false);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [showConfirmStep, setShowConfirmStep] = useState<boolean>(false);

  // Available unique symbols in history
  const uniqueSymbols = useMemo(() => {
    const syms = Array.from(new Set(journalLogs.map(j => j.symbol)));
    return syms.length > 0 ? syms : ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'AUDUSD'];
  }, [journalLogs]);

  // Compute matched trades for current smart filter
  const matchedFilterTrades = useMemo(() => {
    const now = Date.now();
    return journalLogs.filter(trade => {
      switch (selectedFilterType) {
        case 'losses':
          return (trade.pnl || 0) < 0;
        case 'wins':
          return (trade.pnl || 0) > 0;
        case 'olderThan':
          return (trade.closeTime || 0) < now - filterDays * 86400000;
        case 'symbol':
          return trade.symbol === filterSymbol;
        case 'manualExits':
          return trade.exitReason?.toLowerCase().includes('manual');
        case 'tpExits':
          return trade.exitReason?.toLowerCase().includes('take profit') || trade.exitReason?.includes('TP');
        case 'slExits':
          return trade.exitReason?.toLowerCase().includes('stop loss') || trade.exitReason?.includes('SL');
        case 'largeLosses':
          return (trade.pnl || 0) <= -thresholdLoss;
        default:
          return false;
      }
    });
  }, [journalLogs, selectedFilterType, filterDays, filterSymbol, thresholdLoss]);

  // Financial impact calculation for filter
  const filterImpact = useMemo(() => {
    const count = matchedFilterTrades.length;
    const totalPnl = matchedFilterTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
    const remainingCount = journalLogs.length - count;
    const remainingTrades = journalLogs.filter(j => !matchedFilterTrades.some(m => m.id === j.id));
    const remainingWins = remainingTrades.filter(j => (j.pnl || 0) > 0).length;
    const projectedWinRate = remainingCount > 0 ? ((remainingWins / remainingCount) * 100).toFixed(1) : '0.0';
    return {
      count,
      totalPnl,
      remainingCount,
      projectedWinRate,
    };
  }, [matchedFilterTrades, journalLogs]);

  // Filtered trades for selective tab
  const filteredSelectiveTrades = useMemo(() => {
    if (!searchQuery.trim()) return journalLogs;
    const q = searchQuery.toLowerCase();
    return journalLogs.filter(
      t =>
        t.id.toLowerCase().includes(q) ||
        t.symbol.toLowerCase().includes(q) ||
        t.strategyName?.toLowerCase().includes(q) ||
        t.exitReason?.toLowerCase().includes(q)
    );
  }, [journalLogs, searchQuery]);

  const selectiveImpact = useMemo(() => {
    const selected = journalLogs.filter(j => selectedTradeIds.has(j.id));
    const count = selected.length;
    const totalPnl = selected.reduce((sum, t) => sum + (t.pnl || 0), 0);
    return { count, totalPnl };
  }, [journalLogs, selectedTradeIds]);

  const toggleSelectTrade = (id: string) => {
    setSelectedTradeIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllSelective = () => {
    setSelectedTradeIds(new Set(filteredSelectiveTrades.map(t => t.id)));
  };

  const clearSelection = () => {
    setSelectedTradeIds(new Set());
  };

  const selectOnlyLosses = () => {
    const lossIds = filteredSelectiveTrades.filter(t => (t.pnl || 0) < 0).map(t => t.id);
    setSelectedTradeIds(new Set(lossIds));
  };

  const selectOnlyWins = () => {
    const winIds = filteredSelectiveTrades.filter(t => (t.pnl || 0) > 0).map(t => t.id);
    setSelectedTradeIds(new Set(winIds));
  };

  // Perform cleanup execution
  const handleExecuteCleanup = async () => {
    setIsProcessing(true);
    try {
      let result;
      if (activeTab === 'smart_filter') {
        const options: SmartDeleteOptions = {
          mode: 'filter',
          filterType: selectedFilterType,
          filterParam: {
            days: filterDays,
            symbol: filterSymbol,
            thresholdLoss: thresholdLoss,
          },
          autoBackup: autoBackupEnabled,
        };
        result = await smartDeleteHistory(options);
      } else if (activeTab === 'selective') {
        const ids = Array.from(selectedTradeIds);
        result = await smartDeleteHistory({
          mode: 'selected',
          tradeIds: ids,
          autoBackup: autoBackupEnabled,
        });
      } else if (activeTab === 'full_reset') {
        result = await smartDeleteHistory({
          mode: 'all',
          resetBalance: resetBalanceToDefault,
          autoBackup: autoBackupEnabled,
        });
      }

      if (result && result.success) {
        if (onUndoToastTrigger) {
          onUndoToastTrigger(result.deletedCount);
        }
        setShowConfirmStep(false);
        onClose();
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-wide">
                  {language === 'vi' ? 'Quản Lý & Dọn Dẹp Lịch Sử Giao Dịch' : 'Smart Trade History Management'}
                </h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  Institutional Quant
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {language === 'vi'
                  ? 'Lọc thông minh, xóa lệnh chọn lọc hoặc hoàn nguyên mô phỏng với bảo vệ sao lưu Data Vault'
                  : 'Smart rule-based deletion, selective cleanup, and full simulation reset with cloud vault backup'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-4 pb-0 bg-slate-900 border-b border-slate-800 flex items-center gap-2">
          <button
            onClick={() => {
              setActiveTab('smart_filter');
              setShowConfirmStep(false);
            }}
            className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'smart_filter'
                ? 'border-cyan-500 text-cyan-400 bg-slate-800/60'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            {language === 'vi' ? 'Lọc Thông Minh' : 'Smart Presets'}
          </button>

          <button
            onClick={() => {
              setActiveTab('selective');
              setShowConfirmStep(false);
            }}
            className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'selective'
                ? 'border-cyan-500 text-cyan-400 bg-slate-800/60'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            {language === 'vi' ? 'Chọn Lệnh Tùy Chỉnh' : 'Custom Selection'}
            {selectedTradeIds.size > 0 && (
              <span className="ml-1 px-1.5 py-0.2 text-xs rounded-full bg-cyan-500/20 text-cyan-300 font-mono">
                {selectedTradeIds.size}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('full_reset');
              setShowConfirmStep(false);
            }}
            className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-all border-b-2 flex items-center gap-2 ${
              activeTab === 'full_reset'
                ? 'border-rose-500 text-rose-400 bg-slate-800/60'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {language === 'vi' ? 'Đặt Lại Toàn Bộ' : 'Full Reset'}
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: SMART FILTER */}
          {activeTab === 'smart_filter' && (
            <div className="space-y-5">
              <div className="text-xs font-semibold uppercase text-slate-400 tracking-wider">
                {language === 'vi' ? 'Chọn Tiêu Chuẩn Lọc Dọn Dẹp:' : 'Select Quantitative Filter Preset:'}
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Preset 1: Losses Only */}
                <div
                  onClick={() => setSelectedFilterType('losses')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'losses'
                      ? 'bg-rose-950/30 border-rose-500/60 ring-1 ring-rose-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                    <TrendingDown className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      {language === 'vi' ? 'Chỉ xóa các lệnh Thua' : 'Delete Losses Only'}
                      <span className="text-xs px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono">
                        PnL &lt; $0
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {language === 'vi'
                        ? 'Xóa tất cả các lệnh mang PnL âm để làm mới tỷ lệ Win Rate mô phỏng.'
                        : 'Wipe all negative PnL trades to reset paper win rate metric.'}
                    </p>
                  </div>
                </div>

                {/* Preset 2: SL Exits */}
                <div
                  onClick={() => setSelectedFilterType('slExits')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'slExits'
                      ? 'bg-amber-950/30 border-amber-500/60 ring-1 ring-amber-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      {language === 'vi' ? 'Xóa lệnh chạm Dừng Lỗ (SL)' : 'Delete Stop Loss Exits'}
                      <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono">
                        Exit: SL
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {language === 'vi'
                        ? 'Xóa các lệnh bị kích hoạt dừng lỗ tự động bởi Risk Engine.'
                        : 'Remove all positions liquidated at Stop Loss trigger.'}
                    </p>
                  </div>
                </div>

                {/* Preset 3: Older Than Days */}
                <div
                  onClick={() => setSelectedFilterType('olderThan')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'olderThan'
                      ? 'bg-cyan-950/30 border-cyan-500/60 ring-1 ring-cyan-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      {language === 'vi' ? 'Xóa lệnh cũ hơn' : 'Delete Trades Older Than'}
                    </div>
                    <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      {[3, 7, 14, 30].map(d => (
                        <button
                          key={d}
                          onClick={() => {
                            setSelectedFilterType('olderThan');
                            setFilterDays(d);
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                            filterDays === d && selectedFilterType === 'olderThan'
                              ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                              : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {d} {language === 'vi' ? 'ngày' : 'days'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Preset 4: Specific Symbol */}
                <div
                  onClick={() => setSelectedFilterType('symbol')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'symbol'
                      ? 'bg-indigo-950/30 border-indigo-500/60 ring-1 ring-indigo-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-white">
                      {language === 'vi' ? 'Xóa theo Cặp tiền' : 'Delete by Currency Pair'}
                    </div>
                    <div className="mt-2" onClick={e => e.stopPropagation()}>
                      <select
                        value={filterSymbol}
                        onChange={e => {
                          setSelectedFilterType('symbol');
                          setFilterSymbol(e.target.value);
                        }}
                        className="w-full px-2.5 py-1 text-xs font-medium bg-slate-800 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        {uniqueSymbols.map(sym => (
                          <option key={sym} value={sym}>
                            {sym} ({journalLogs.filter(j => j.symbol === sym).length} lệnh)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Preset 5: Large Losses */}
                <div
                  onClick={() => setSelectedFilterType('largeLosses')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'largeLosses'
                      ? 'bg-purple-950/30 border-purple-500/60 ring-1 ring-purple-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0 mt-0.5">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-white">
                      {language === 'vi' ? 'Xóa lệnh Lỗ Lớn (> Ngưỡng)' : 'Delete Major Outlier Losses'}
                    </div>
                    <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      {[30, 50, 100, 200].map(amt => (
                        <button
                          key={amt}
                          onClick={() => {
                            setSelectedFilterType('largeLosses');
                            setThresholdLoss(amt);
                          }}
                          className={`px-2 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                            thresholdLoss === amt && selectedFilterType === 'largeLosses'
                              ? 'bg-purple-500 text-slate-950 border-purple-400'
                              : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          &gt; ${amt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Preset 6: Manual Liquidation */}
                <div
                  onClick={() => setSelectedFilterType('manualExits')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                    selectedFilterType === 'manualExits'
                      ? 'bg-emerald-950/30 border-emerald-500/60 ring-1 ring-emerald-500/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {language === 'vi' ? 'Xóa lệnh Đóng Thủ Công' : 'Delete Manual Exits'}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {language === 'vi'
                        ? 'Chỉ giữ lại các lệnh khớp theo chuẩn thuật toán AI tự động.'
                        : 'Retain strictly automated AI algorithm execution trades.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Real-time Impact Simulation Banner */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    {language === 'vi' ? 'Mô Phỏng Tác Động Khi Dọn Dẹp:' : 'Cleanup Impact Simulation:'}
                  </div>
                  <div className="text-base font-bold text-white mt-1 flex items-center gap-3">
                    <span>
                      {filterImpact.count}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        {language === 'vi' ? 'lệnh sẽ bị xóa' : 'trades to delete'}
                      </span>
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className={filterImpact.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {filterImpact.totalPnl >= 0 ? '+' : ''}${filterImpact.totalPnl.toFixed(2)}{' '}
                      <span className="text-xs font-normal text-slate-400">PnL</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div className="text-right">
                    <div className="text-slate-400">{language === 'vi' ? 'Lệnh còn lại' : 'Remaining'}</div>
                    <div className="font-mono font-bold text-white">{filterImpact.remainingCount}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-400">{language === 'vi' ? 'Win Rate mới' : 'New Win Rate'}</div>
                    <div className="font-mono font-bold text-emerald-400">{filterImpact.projectedWinRate}%</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SELECTIVE CLEANUP */}
          {activeTab === 'selective' && (
            <div className="space-y-4">
              {/* Search & Quick Filter Controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <input
                  type="text"
                  placeholder={language === 'vi' ? 'Tìm theo Mã vé, Cặp tiền, Chiến lược...' : 'Search ticket, pair, strategy...'}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full sm:w-72 px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={selectAllSelective}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    {language === 'vi' ? 'Chọn Tất Cả' : 'Select All'}
                  </button>
                  <button
                    onClick={selectOnlyLosses}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-800/50"
                  >
                    {language === 'vi' ? 'Chỉ Lệnh Lỗ' : 'Losses Only'}
                  </button>
                  <button
                    onClick={selectOnlyWins}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300 border border-emerald-800/50"
                  >
                    {language === 'vi' ? 'Chỉ Lệnh Lời' : 'Wins Only'}
                  </button>
                  {selectedTradeIds.size > 0 && (
                    <button
                      onClick={clearSelection}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                    >
                      {language === 'vi' ? 'Bỏ chọn' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>

              {/* Trade List Table */}
              <div className="border border-slate-800 rounded-xl overflow-hidden max-h-72 overflow-y-auto bg-slate-950/50">
                {filteredSelectiveTrades.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs">
                    {language === 'vi' ? 'Không tìm thấy lệnh nào phù hợp' : 'No matching trades found'}
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-slate-400 font-semibold">
                      <tr>
                        <th className="p-3 w-10"></th>
                        <th className="p-3">Ticket / Symbol</th>
                        <th className="p-3">Type / Lots</th>
                        <th className="p-3">Entry / Exit</th>
                        <th className="p-3">Exit Reason</th>
                        <th className="p-3 text-right">PnL ($)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredSelectiveTrades.map(trade => {
                        const isSelected = selectedTradeIds.has(trade.id);
                        return (
                          <tr
                            key={trade.id}
                            onClick={() => toggleSelectTrade(trade.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-cyan-950/20 text-cyan-200' : 'hover:bg-slate-800/40 text-slate-300'
                            }`}
                          >
                            <td className="p-3">
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-cyan-400" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-600" />
                              )}
                            </td>
                            <td className="p-3 font-mono font-medium">
                              <div className="text-white font-bold">{trade.symbol}</div>
                              <div className="text-[10px] text-slate-500">{trade.id}</div>
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  trade.type === 'BUY'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-rose-500/20 text-rose-400'
                                }`}
                              >
                                {trade.type}
                              </span>
                              <span className="ml-1.5 font-mono text-slate-400">{trade.lots}L</span>
                            </td>
                            <td className="p-3 font-mono text-[11px]">
                              <div>In: {trade.entryPrice}</div>
                              <div className="text-slate-500">Out: {trade.exitPrice}</div>
                            </td>
                            <td className="p-3 text-slate-400 text-[11px] truncate max-w-[140px]">
                              {trade.exitReason || 'Closed'}
                            </td>
                            <td className="p-3 text-right font-mono font-bold">
                              <span className={(trade.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {(trade.pnl || 0) >= 0 ? '+' : ''}${trade.pnl?.toFixed(2)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Selection Summary */}
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                <div className="text-slate-400">
                  {language === 'vi' ? 'Đã chọn:' : 'Selected:'}{' '}
                  <span className="font-bold text-white">{selectiveImpact.count} lệnh</span>
                </div>
                <div className="font-mono">
                  <span className="text-slate-400 mr-2">{language === 'vi' ? 'Tổng PnL:' : 'Total PnL:'}</span>
                  <span
                    className={`font-bold ${
                      selectiveImpact.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {selectiveImpact.totalPnl >= 0 ? '+' : ''}${selectiveImpact.totalPnl.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FULL RESET */}
          {activeTab === 'full_reset' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-500/40 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-white">
                    {language === 'vi' ? 'Đặt Lại Toàn Bộ Lịch Sử Lệnh Mô Phỏng' : 'Wipe All Simulated Trade History'}
                  </div>
                  <p className="text-xs text-rose-200/80 mt-1">
                    {language === 'vi'
                      ? 'Thao tác này sẽ xóa sạch tất cả bản ghi nhật ký giao dịch hiện có. Bạn có thể bật tùy chọn Khôi phục Số Dư Tài Khoản về $100,000 USD ban đầu.'
                      : 'This will purge all trade records. You may optionally reset the simulated account balance back to the default $100,000 USD.'}
                  </p>
                </div>
              </div>

              {/* Reset Options Checkboxes */}
              <div className="space-y-3">
                <label className="p-3.5 rounded-xl border border-slate-800 bg-slate-900 flex items-center justify-between cursor-pointer hover:border-slate-700 transition-colors">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={resetBalanceToDefault}
                      onChange={e => setResetBalanceToDefault(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-700 text-rose-500 focus:ring-rose-500 bg-slate-950"
                    />
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {language === 'vi' ? 'Khôi phục số dư tài khoản về $100,000.00 USD' : 'Reset Account Balance to $100,000.00 USD'}
                      </div>
                      <div className="text-xs text-slate-400">
                        {language === 'vi'
                          ? 'Đặt lại Balance, Equity và Free Margin về trạng thái tài khoản mới'
                          : 'Restore initial demo funds and reset daily profit/loss counters'}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-cyan-400">$100,000</span>
                </label>
              </div>
            </div>
          )}

          {/* Auto Backup Safeguard Toggle (Active across all tabs) */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-2">
                  {language === 'vi' ? 'Tự động tạo Snapshot trong Data Vault' : 'Auto Snapshot in Cloud Data Vault'}
                  <span className="px-1.5 py-0.2 text-[10px] font-bold rounded bg-emerald-500/20 text-emerald-400">
                    {language === 'vi' ? 'Khuyên Dùng' : 'Recommended'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {language === 'vi'
                    ? 'Tự động lưu bản dự phòng trước khi xóa để bạn có thể khôi phục bất cứ lúc nào'
                    : 'Creates an automatic recovery point before executing any deletion'}
                </div>
              </div>
            </div>

            <input
              type="checkbox"
              checked={autoBackupEnabled}
              onChange={e => setAutoBackupEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-700 text-cyan-500 focus:ring-cyan-500 bg-slate-900"
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 rounded-xl border border-slate-800 transition-colors"
          >
            {language === 'vi' ? 'Hủy Bỏ' : 'Cancel'}
          </button>

          <div className="flex items-center gap-3">
            {!showConfirmStep ? (
              <button
                onClick={() => {
                  if (activeTab === 'selective' && selectedTradeIds.size === 0) return;
                  if (activeTab === 'smart_filter' && matchedFilterTrades.length === 0) return;
                  setShowConfirmStep(true);
                }}
                disabled={
                  (activeTab === 'selective' && selectedTradeIds.size === 0) ||
                  (activeTab === 'smart_filter' && matchedFilterTrades.length === 0) ||
                  journalLogs.length === 0
                }
                className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20 flex items-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {activeTab === 'full_reset'
                  ? language === 'vi'
                    ? 'Đặt Lại Toàn Bộ Lịch Sử'
                    : 'Purge Entire History'
                  : activeTab === 'selective'
                  ? language === 'vi'
                    ? `Xóa ${selectedTradeIds.size} Lệnh Đã Chọn`
                    : `Delete ${selectedTradeIds.size} Selected`
                  : language === 'vi'
                  ? `Xóa ${matchedFilterTrades.length} Lệnh Phù Hợp`
                  : `Delete ${matchedFilterTrades.length} Matched`}
              </button>
            ) : (
              <div className="flex items-center gap-2 animate-fadeIn">
                <span className="text-xs text-rose-300 font-medium mr-2">
                  {language === 'vi' ? 'Xác nhận xóa ngay?' : 'Confirm permanent delete?'}
                </span>
                <button
                  onClick={() => setShowConfirmStep(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white bg-slate-900 rounded-lg border border-slate-800"
                >
                  {language === 'vi' ? 'Quay lại' : 'Back'}
                </button>
                <button
                  onClick={handleExecuteCleanup}
                  disabled={isProcessing}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white shadow-lg shadow-rose-600/30 flex items-center gap-2 transition-all"
                >
                  {isProcessing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  {language === 'vi' ? 'Tôi Chắc Chắn, Thực Thi' : 'Yes, Execute Now'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
