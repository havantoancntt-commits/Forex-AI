import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Trash2,
  Filter,
  Search,
  Download,
  Share2,
  RotateCcw,
  Sparkles,
  Layers,
  Calendar,
  DollarSign,
  Award,
  Clock,
  Zap,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  BarChart2,
  Table as TableIcon,
  LayoutGrid,
  FileSpreadsheet,
  CheckSquare,
  Square,
  Info,
} from 'lucide-react';
import { useTrading } from '../../context/TradingContext';
import { JournalEntry } from '../../types/trading';
import { SmartHistoryCleanupModal } from './SmartHistoryCleanupModal';

interface TradeHistoryViewProps {
  onOpenGlobalShareModal?: (trade?: JournalEntry) => void;
  compactMode?: boolean;
}

export const TradeHistoryView: React.FC<TradeHistoryViewProps> = ({
  onOpenGlobalShareModal,
  compactMode = false,
}) => {
  const {
    journalLogs,
    recentlyDeletedTrades,
    undoLastHistoryDelete,
    deleteHistoryEntries,
    exportJournalCsvFile,
    language,
    t,
  } = useTrading();

  const [isSmartCleanupModalOpen, setIsSmartCleanupModalOpen] = useState<boolean>(false);
  const [selectedFilter, setSelectedFilter] = useState<'ALL' | 'WINS' | 'LOSSES' | 'TP' | 'SL' | 'MANUAL'>('ALL');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<'ALL' | 'TODAY' | '7D' | '30D'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewLayout, setViewLayout] = useState<'table' | 'cards'>('table');
  const [expandedTradeId, setExpandedTradeId] = useState<string | null>(null);
  const [selectedTradeIds, setSelectedTradeIds] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [undoToastVisible, setUndoToastVisible] = useState<boolean>(false);
  const [deletedToastCount, setDeletedToastCount] = useState<number>(0);

  // Available unique symbols in the trade logs
  const availableSymbols = useMemo(() => {
    const syms = Array.from(new Set(journalLogs.map(j => j.symbol)));
    return syms;
  }, [journalLogs]);

  // Filtered trade entries
  const filteredTrades = useMemo(() => {
    const now = Date.now();
    return journalLogs.filter(trade => {
      // 1. Result filter
      if (selectedFilter === 'WINS' && (trade.pnl || 0) <= 0) return false;
      if (selectedFilter === 'LOSSES' && (trade.pnl || 0) >= 0) return false;
      if (selectedFilter === 'TP' && !trade.exitReason?.toLowerCase().includes('tp') && !trade.exitReason?.toLowerCase().includes('take profit')) return false;
      if (selectedFilter === 'SL' && !trade.exitReason?.toLowerCase().includes('sl') && !trade.exitReason?.toLowerCase().includes('stop loss')) return false;
      if (selectedFilter === 'MANUAL' && !trade.exitReason?.toLowerCase().includes('manual')) return false;

      // 2. Symbol filter
      if (selectedSymbol !== 'ALL' && trade.symbol !== selectedSymbol) return false;

      // 3. Date range filter
      if (dateRangeFilter === 'TODAY' && (trade.closeTime || 0) < now - 86400000) return false;
      if (dateRangeFilter === '7D' && (trade.closeTime || 0) < now - 7 * 86400000) return false;
      if (dateRangeFilter === '30D' && (trade.closeTime || 0) < now - 30 * 86400000) return false;

      // 4. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          trade.id.toLowerCase().includes(q) ||
          trade.symbol.toLowerCase().includes(q) ||
          trade.strategyName?.toLowerCase().includes(q) ||
          trade.exitReason?.toLowerCase().includes(q) ||
          trade.aiPostMortem?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [journalLogs, selectedFilter, selectedSymbol, dateRangeFilter, searchQuery]);

  // Overall Statistics Calculation
  const stats = useMemo(() => {
    const totalTrades = journalLogs.length;
    if (totalTrades === 0) {
      return {
        totalTrades: 0,
        winCount: 0,
        lossCount: 0,
        winRate: 0,
        netPnl: 0,
        grossProfit: 0,
        grossLoss: 0,
        profitFactor: 0,
        totalLots: 0,
        totalPips: 0,
        avgWin: 0,
        avgLoss: 0,
      };
    }

    const wins = journalLogs.filter(t => (t.pnl || 0) > 0);
    const losses = journalLogs.filter(t => (t.pnl || 0) < 0);
    const grossProfit = wins.reduce((sum, t) => sum + (t.pnl || 0), 0);
    const grossLoss = Math.abs(losses.reduce((sum, t) => sum + (t.pnl || 0), 0));
    const netPnl = journalLogs.reduce((sum, t) => sum + (t.pnl || 0), 0);
    const totalLots = journalLogs.reduce((sum, t) => sum + (t.lots || 0), 0);
    const totalPips = journalLogs.reduce((sum, t) => sum + (t.pips || 0), 0);

    const winRate = (wins.length / totalTrades) * 100;
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;
    const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
    const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;

    return {
      totalTrades,
      winCount: wins.length,
      lossCount: losses.length,
      winRate: Math.round(winRate * 10) / 10,
      netPnl,
      grossProfit,
      grossLoss,
      profitFactor: Math.round(profitFactor * 100) / 100,
      totalLots: Math.round(totalLots * 100) / 100,
      totalPips: Math.round(totalPips * 10) / 10,
      avgWin: Math.round(avgWin * 100) / 100,
      avgLoss: Math.round(avgLoss * 100) / 100,
    };
  }, [journalLogs]);

  // Bulk Selection Handlers
  const toggleSelectTrade = (id: string) => {
    setSelectedTradeIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedTradeIds(new Set(filteredTrades.map(t => t.id)));
  };

  const clearSelection = () => {
    setSelectedTradeIds(new Set());
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedTradeIds);
    if (ids.length === 0) return;
    const ok = await deleteHistoryEntries(ids);
    if (ok) {
      setDeletedToastCount(ids.length);
      setUndoToastVisible(true);
      setSelectedTradeIds(new Set());
      setTimeout(() => setUndoToastVisible(false), 10000);
    }
  };

  const handleDeleteSingle = async (id: string) => {
    const ok = await deleteHistoryEntries([id]);
    if (ok) {
      setDeletedToastCount(1);
      setUndoToastVisible(true);
      setConfirmDeleteId(null);
      if (expandedTradeId === id) setExpandedTradeId(null);
      setTimeout(() => setUndoToastVisible(false), 10000);
    }
  };

  const handleUndo = async () => {
    await undoLastHistoryDelete();
    setUndoToastVisible(false);
  };

  const formatDuration = (ms?: number) => {
    if (!ms || ms <= 0) return '--';
    const totalSecs = Math.floor(ms / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* 1. Executive Performance Metrics Header Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Net Realized PnL */}
        <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{language === 'vi' ? 'Lợi Nhuận Ròng' : 'Net Realized PnL'}</span>
            <DollarSign className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-xl font-bold font-mono ${
                stats.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {stats.netPnl >= 0 ? '+' : ''}${stats.netPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            {stats.totalPips >= 0 ? '+' : ''}{stats.totalPips} pips
          </div>
        </div>

        {/* Win Rate % */}
        <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{language === 'vi' ? 'Tỷ Lệ Thắng' : 'Win Rate'}</span>
            <Award className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-bold font-mono text-white">{stats.winRate}%</span>
            <span className="text-xs font-mono text-slate-400">
              ({stats.winCount}W / {stats.lossCount}L)
            </span>
          </div>
          <div className="mt-2 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, stats.winRate))}%` }}
            />
          </div>
        </div>

        {/* Total Trades & Volume */}
        <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{language === 'vi' ? 'Tổng Số Lệnh' : 'Closed Trades'}</span>
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-white">{stats.totalTrades}</div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            {stats.totalLots} {language === 'vi' ? 'Lots khối lượng' : 'Total Lots'}
          </div>
        </div>

        {/* Profit Factor */}
        <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{language === 'vi' ? 'Profit Factor' : 'Profit Factor'}</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-emerald-400">{stats.profitFactor}</div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            +{stats.grossProfit.toFixed(0)} / -{stats.grossLoss.toFixed(0)}
          </div>
        </div>

        {/* Avg Win vs Avg Loss */}
        <div className="p-3.5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{language === 'vi' ? 'TB Lời / Lỗ' : 'Avg Win / Loss'}</span>
            <BarChart2 className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-xs">
            <span className="text-emerald-400 font-bold">+${stats.avgWin}</span>
            <span className="text-slate-600">/</span>
            <span className="text-rose-400 font-bold">-${stats.avgLoss}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Ratio: {stats.avgLoss > 0 ? (stats.avgWin / stats.avgLoss).toFixed(2) : '--'}
          </div>
        </div>

        {/* Action Callout: Smart Cleanup & Reset */}
        <div className="p-3.5 bg-gradient-to-br from-cyan-950/40 via-slate-900 to-slate-900 border border-cyan-500/30 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {language === 'vi' ? 'Dọn Dẹp AI' : 'Smart Cleaner'}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-mono">
              Pro
            </span>
          </div>
          <button
            onClick={() => setIsSmartCleanupModalOpen(true)}
            className="mt-2 w-full py-1.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {language === 'vi' ? 'Xóa & Quản Lý' : 'Clear & Reset'}
          </button>
        </div>
      </div>

      {/* 2. Floating Undo Bar if items were recently deleted */}
      {undoToastVisible && (
        <div className="p-3.5 bg-gradient-to-r from-amber-950/90 via-slate-900 to-slate-900 border border-amber-500/40 rounded-2xl shadow-xl flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">
                {language === 'vi'
                  ? `Đã xóa an toàn ${deletedToastCount} lệnh khỏi lịch sử`
                  : `Successfully cleared ${deletedToastCount} trades`}
              </div>
              <div className="text-[11px] text-slate-400">
                {language === 'vi'
                  ? 'Bản ghi được lưu trong bộ nhớ đệm phục hồi.'
                  : 'Cached snapshot ready for instant undo.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleUndo}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {language === 'vi' ? 'Hoàn Tác Ngay' : 'Undo Now'}
            </button>
            <button
              onClick={() => setUndoToastVisible(false)}
              className="px-2 py-1 text-slate-400 hover:text-white text-xs"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 3. Filter Bar & Bulk Control Toolbar */}
      <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Result Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {[
              { id: 'ALL', label: language === 'vi' ? 'Tất Cả' : 'All' },
              { id: 'WINS', label: language === 'vi' ? 'Lệnh Lời' : 'Wins', color: 'text-emerald-400' },
              { id: 'LOSSES', label: language === 'vi' ? 'Lệnh Lỗ' : 'Losses', color: 'text-rose-400' },
              { id: 'TP', label: 'TP Hit' },
              { id: 'SL', label: 'SL Hit' },
              { id: 'MANUAL', label: language === 'vi' ? 'Đóng Tay' : 'Manual' },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setSelectedFilter(f.id as any)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                  selectedFilter === f.id
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                    : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Right Toolbar Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Symbol Dropdown */}
            <select
              value={selectedSymbol}
              onChange={e => setSelectedSymbol(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 border border-slate-700 rounded-xl text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">{language === 'vi' ? 'Tất cả các cặp' : 'All Pairs'}</option>
              {availableSymbols.map(sym => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>

            {/* Date Range Selector */}
            <select
              value={dateRangeFilter}
              onChange={e => setDateRangeFilter(e.target.value as any)}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 border border-slate-700 rounded-xl text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">{language === 'vi' ? 'Toàn bộ thời gian' : 'All Time'}</option>
              <option value="TODAY">{language === 'vi' ? 'Hôm nay' : 'Today'}</option>
              <option value="7D">{language === 'vi' ? '7 ngày qua' : 'Last 7 Days'}</option>
              <option value="30D">{language === 'vi' ? '30 ngày qua' : 'Last 30 Days'}</option>
            </select>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={language === 'vi' ? 'Tìm ticket, lý do...' : 'Search trade...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-36 sm:w-48"
              />
            </div>

            {/* Layout Toggle */}
            <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-0.5">
              <button
                onClick={() => setViewLayout('table')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewLayout === 'table' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="Bảng chi tiết"
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewLayout('cards')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewLayout === 'cards' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
                title="Dạng thẻ"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Export CSV Button */}
            <button
              onClick={exportJournalCsvFile}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-xl transition-colors"
              title="Xuất file CSV"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bulk Action Bar when items selected */}
        {selectedTradeIds.size > 0 && (
          <div className="p-2.5 bg-cyan-950/40 border border-cyan-500/30 rounded-xl flex items-center justify-between text-xs animate-fadeIn">
            <div className="flex items-center gap-2 text-cyan-300 font-medium">
              <CheckSquare className="w-4 h-4 text-cyan-400" />
              <span>
                {language === 'vi' ? 'Đã chọn' : 'Selected'}{' '}
                <span className="font-bold font-mono">{selectedTradeIds.size}</span>{' '}
                {language === 'vi' ? 'lệnh' : 'trades'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={clearSelection}
                className="px-2.5 py-1 text-slate-400 hover:text-white rounded-lg bg-slate-800"
              >
                {language === 'vi' ? 'Bỏ chọn' : 'Deselect'}
              </button>
              <button
                onClick={handleDeleteSelected}
                className="px-3 py-1 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 shadow-md shadow-rose-600/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {language === 'vi' ? `Xóa ${selectedTradeIds.size} Lệnh Đã Chọn` : `Delete ${selectedTradeIds.size} Trades`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. Trade History Content Area */}
      {filteredTrades.length === 0 ? (
        <div className="p-12 text-center bg-slate-900/40 border border-slate-800 rounded-2xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-800/80 text-slate-500 flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-white">
            {language === 'vi' ? 'Chưa Có Bản Ghi Lịch Sử Nào' : 'No Trade Records Found'}
          </div>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {language === 'vi'
              ? 'Khi bạn đóng lệnh giao dịch hoặc lệnh chạm TP/SL, lịch sử chi tiết và phân tích định lượng AI sẽ xuất hiện tại đây.'
              : 'Closed trades, TP/SL triggers, and automated post-mortem analytics will be stored here.'}
          </p>
        </div>
      ) : viewLayout === 'table' ? (
        /* TABLE VIEW (Dense Institutional Style) */
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="p-3 w-10 text-center">
                    <button
                      onClick={selectedTradeIds.size === filteredTrades.length ? clearSelection : selectAll}
                      className="text-slate-500 hover:text-white"
                    >
                      {selectedTradeIds.size === filteredTrades.length && filteredTrades.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-cyan-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="p-3">Ticket / Symbol</th>
                  <th className="p-3">Type / Lots</th>
                  <th className="p-3">Entry / Exit</th>
                  <th className="p-3">SL / TP</th>
                  <th className="p-3">Duration / Time</th>
                  <th className="p-3">Exit Reason</th>
                  <th className="p-3 text-right">Pips / PnL</th>
                  <th className="p-3 text-center w-24">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredTrades.map(trade => {
                  const isSelected = selectedTradeIds.has(trade.id);
                  const isExpanded = expandedTradeId === trade.id;
                  const isConfirmingDelete = confirmDeleteId === trade.id;
                  const isWin = (trade.pnl || 0) > 0;

                  return (
                    <React.Fragment key={trade.id}>
                      <tr
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-cyan-950/20'
                            : isWin
                            ? 'hover:bg-emerald-950/10'
                            : 'hover:bg-rose-950/10'
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="p-3 text-center">
                          <button
                            onClick={() => toggleSelectTrade(trade.id)}
                            className="text-slate-500 hover:text-white"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-cyan-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        {/* Ticket / Symbol */}
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setExpandedTradeId(isExpanded ? null : trade.id)}
                              className="text-slate-500 hover:text-slate-200"
                            >
                              <ChevronRight
                                className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90 text-cyan-400' : ''}`}
                              />
                            </button>
                            <div>
                              <div className="font-bold text-white font-mono flex items-center gap-1.5">
                                {trade.symbol}
                                {trade.strategyName && (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 font-sans font-normal">
                                    {trade.strategyName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">#{trade.id}</div>
                            </div>
                          </div>
                        </td>

                        {/* Type / Lots */}
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                                trade.type === 'BUY'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {trade.type}
                            </span>
                            <span className="font-mono text-slate-300 font-semibold">{trade.lots}L</span>
                          </div>
                        </td>

                        {/* Entry / Exit */}
                        <td className="p-3 font-mono text-[11px]">
                          <div className="text-slate-300">In: {trade.entryPrice}</div>
                          <div className="text-slate-400">Out: {trade.exitPrice || '--'}</div>
                        </td>

                        {/* SL / TP */}
                        <td className="p-3 font-mono text-[11px]">
                          <div className="text-rose-400/80">SL: {trade.stopLoss || '--'}</div>
                          <div className="text-emerald-400/80">TP: {trade.takeProfit || '--'}</div>
                        </td>

                        {/* Duration / Time */}
                        <td className="p-3 text-[11px]">
                          <div className="text-slate-300 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {formatDuration(trade.durationMs)}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {trade.closeTime
                              ? new Date(trade.closeTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : '--'}
                          </div>
                        </td>

                        {/* Exit Reason */}
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium inline-block max-w-[130px] truncate ${
                              trade.exitReason?.toLowerCase().includes('tp') || trade.exitReason?.toLowerCase().includes('take profit')
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : trade.exitReason?.toLowerCase().includes('sl') || trade.exitReason?.toLowerCase().includes('stop loss')
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {trade.exitReason || 'Closed'}
                          </span>
                        </td>

                        {/* Pips / PnL */}
                        <td className="p-3 text-right font-mono">
                          <div
                            className={`font-bold text-sm ${
                              (trade.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {(trade.pnl || 0) >= 0 ? '+' : ''}${trade.pnl?.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {trade.pips ? `${trade.pips >= 0 ? '+' : ''}${trade.pips} pips` : ''}
                            {trade.rMultiple ? ` (${trade.rMultiple >= 0 ? '+' : ''}${trade.rMultiple}R)` : ''}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="p-3 text-center">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleDeleteSingle(trade.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                              >
                                Xóa
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 text-[10px]"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5">
                              {onOpenGlobalShareModal && (
                                <button
                                  onClick={() => onOpenGlobalShareModal(trade)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-300 transition-colors"
                                  title="Chia sẻ kết quả PnL"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => setConfirmDeleteId(trade.id)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors"
                                title="Xóa lệnh này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* Expandable Trade Details & AI Post-Mortem */}
                      {isExpanded && (
                        <tr className="bg-slate-950/90 border-b border-slate-800/80 animate-fadeIn">
                          <td colSpan={9} className="p-4 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              {/* Trade Breakdown */}
                              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5 text-xs">
                                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                  {language === 'vi' ? 'Chi Tiết Tài Chính' : 'Financial Breakdown'}
                                </div>
                                <div className="flex justify-between text-slate-300">
                                  <span>Gross PnL:</span>
                                  <span className="font-mono font-bold text-white">
                                    ${trade.grossPnl ? trade.grossPnl.toFixed(2) : trade.pnl?.toFixed(2)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-slate-400 text-[11px]">
                                  <span>Commission:</span>
                                  <span className="font-mono">-${trade.commission || '0.00'}</span>
                                </div>
                                <div className="flex justify-between text-slate-400 text-[11px]">
                                  <span>Swap:</span>
                                  <span className="font-mono">${trade.swap || '0.00'}</span>
                                </div>
                                <div className="flex justify-between text-cyan-400 pt-1 border-t border-slate-800 font-bold">
                                  <span>Net Realized PnL:</span>
                                  <span className="font-mono">${trade.pnl?.toFixed(2)}</span>
                                </div>
                              </div>

                              {/* AI Post-Mortem Analytics */}
                              <div className="md:col-span-2 p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px] uppercase tracking-wider">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    {language === 'vi' ? 'AI Trade Post-Mortem Review' : 'AI Post-Mortem Quant Audit'}
                                  </div>
                                  {trade.aiScore && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold text-[10px]">
                                      Score: {trade.aiScore}/100
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-300 text-[11px] leading-relaxed">
                                  {trade.aiPostMortem && trade.aiPostMortem !== 'AI_ANALYSIS_UNAVAILABLE'
                                    ? trade.aiPostMortem
                                    : (trade.pnl && trade.pnl > 0
                                        ? (language === 'vi' ? 'Lệnh giao dịch tuân thủ chặt chẽ kế hoạch quản lý rủi ro và đạt mục tiêu tỷ lệ R:R dự kiến.' : 'Trade executed according to risk parameters and reached target R:R.')
                                        : (language === 'vi' ? 'Lệnh đã được kích hoạt dừng lỗ an toàn bởi Risk Engine để bảo vệ số dư tài khoản.' : 'Stop-loss executed safely by Risk Engine to preserve capital.'))}
                                </p>

                                {/* Tags */}
                                {trade.mistakeTags && trade.mistakeTags.length > 0 && (
                                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                                    {trade.mistakeTags.map((tag, idx) => (
                                      <span
                                        key={idx}
                                        className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-mono border border-slate-700"
                                      >
                                        #{tag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Mobile & Desktop Quick Action Strip inside Expanded Row */}
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800/70">
                              {onOpenGlobalShareModal && (
                                <button
                                  onClick={() => onOpenGlobalShareModal(trade)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                  <span>{language === 'vi' ? 'Chia sẻ PnL' : 'Share PnL'}</span>
                                </button>
                              )}
                              {isConfirmingDelete ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleDeleteSingle(trade.id)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{language === 'vi' ? 'Xác nhận xóa dứt điểm' : 'Confirm Delete'}</span>
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                                  >
                                    {language === 'vi' ? 'Hủy' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(trade.id)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{language === 'vi' ? 'Xóa lệnh khỏi lịch sử' : 'Delete Trade Record'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* CARDS GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredTrades.map(trade => {
            const isWin = (trade.pnl || 0) > 0;
            const isConfirmingDelete = confirmDeleteId === trade.id;

            return (
              <div
                key={trade.id}
                className={`p-4 bg-slate-900/90 border rounded-2xl transition-all space-y-3 relative overflow-hidden ${
                  isWin
                    ? 'border-emerald-500/20 hover:border-emerald-500/40 hover:shadow-emerald-950/20'
                    : 'border-rose-500/20 hover:border-rose-500/40 hover:shadow-rose-950/20'
                }`}
              >
                {/* Top Row: Symbol, Type, Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white font-mono text-base">{trade.symbol}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                        trade.type === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {trade.type}
                    </span>
                    <span className="text-xs font-mono text-slate-400 font-semibold">{trade.lots}L</span>
                  </div>

                  <div className="flex items-center gap-1">
                    {onOpenGlobalShareModal && (
                      <button
                        onClick={() => onOpenGlobalShareModal(trade)}
                        className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-cyan-400"
                        title="Chia sẻ PnL"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : trade.id)}
                      className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400"
                      title="Xóa lệnh"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline delete confirmation */}
                {isConfirmingDelete && (
                  <div className="p-2 bg-rose-950/40 border border-rose-500/40 rounded-xl flex items-center justify-between text-xs animate-fadeIn">
                    <span className="text-rose-300 font-medium">{language === 'vi' ? 'Xóa lệnh này?' : 'Delete this trade?'}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleDeleteSingle(trade.id)}
                        className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]"
                      >
                        {language === 'vi' ? 'Xác nhận' : 'Confirm'}
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]"
                      >
                        {language === 'vi' ? 'Hủy' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Price & Execution Stats */}
                <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-slate-950/50 p-2.5 rounded-xl border border-slate-800/80">
                  <div>
                    <span className="text-slate-500 text-[10px]">Entry:</span>{' '}
                    <span className="text-slate-200">{trade.entryPrice}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px]">Exit:</span>{' '}
                    <span className="text-slate-200">{trade.exitPrice || '--'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px]">SL:</span>{' '}
                    <span className="text-rose-400/80">{trade.stopLoss || '--'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px]">TP:</span>{' '}
                    <span className="text-emerald-400/80">{trade.takeProfit || '--'}</span>
                  </div>
                </div>

                {/* PnL & Exit Details */}
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="text-[10px] text-slate-500">{trade.exitReason || 'Closed'}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3 text-slate-500" />
                      {formatDuration(trade.durationMs)}
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <div
                      className={`text-base font-bold ${
                        (trade.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {(trade.pnl || 0) >= 0 ? '+' : ''}${trade.pnl?.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {trade.pips ? `${trade.pips >= 0 ? '+' : ''}${trade.pips} pips` : ''}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Smart History Cleanup & Reset Modal */}
      <SmartHistoryCleanupModal
        isOpen={isSmartCleanupModalOpen}
        onClose={() => setIsSmartCleanupModalOpen(false)}
        onUndoToastTrigger={count => {
          setDeletedToastCount(count);
          setUndoToastVisible(true);
          setTimeout(() => setUndoToastVisible(false), 10000);
        }}
      />
    </div>
  );
};
