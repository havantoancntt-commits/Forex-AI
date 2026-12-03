import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import { Position } from '../../types/trading';
import { TradeHistoryView } from '../history/TradeHistoryView';
import {
  Briefcase,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Lock,
  ArrowUpRight,
  ArrowDownRight,
  Sliders,
  XCircle,
  CheckCircle2,
  Clock,
  History,
  Percent,
  Edit3,
  Flame,
  PieChart,
  Layers,
  Sparkles,
  Zap,
  Check,
  RotateCcw,
  Share2,
  PlusCircle,
} from 'lucide-react';

export const PositionsTab: React.FC = () => {
  const { positions, journalLogs, closePosition, closeAllPositions, modifyPosition, account, language, t, setIsGlobalShareModalOpen, openOrderModal } = useTrading();
  const [activeSubTab, setActiveSubTab] = useState<'OPEN' | 'HISTORY'>('OPEN');
  const [editingPosition, setEditingPosition] = useState<Position | null>(null);
  const [modSl, setModSl] = useState<number>(0);
  const [modTp, setModTp] = useState<number>(0);
  const [showCloseAllConfirm, setShowCloseAllConfirm] = useState<boolean>(false);
  const [partialModalPos, setPartialModalPos] = useState<Position | null>(null);
  const [closingIds, setClosingIds] = useState<Record<string, boolean>>({});
  const [modifyingIds, setModifyingIds] = useState<Record<string, boolean>>({});
  const [isClosingAll, setIsClosingAll] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const getPriceStepForSymbol = (symbol: string): string => {
    const s = symbol.toUpperCase();
    if (s.includes('JPY') || s === 'SOLUSD') return '0.001';
    if (s === 'XAUUSD' || s === 'BTCUSD' || s === 'ETHUSD') return '0.01';
    return '0.0001';
  };

  const handleQuickClose = async (posId: string, ratio = 1.0): Promise<boolean> => {
    if (closingIds[posId]) return false;
    setActionError(null);
    setClosingIds(prev => ({ ...prev, [posId]: true }));
    try {
      const ok = await closePosition(posId, ratio);
      if (!ok) {
        setActionError('Không thể đóng lệnh lúc này. Vui lòng thử lại hoặc kiểm tra Nhật ký thực thi.');
      }
      return ok;
    } finally {
      setClosingIds(prev => {
        const next = { ...prev };
        delete next[posId];
        return next;
      });
    }
  };

  const totalFloatingPnl = positions.reduce((acc, p) => acc + p.pnl, 0);

  const handleOpenModifyModal = (pos: Position) => {
    setActionError(null);
    setEditingPosition(pos);
    setModSl(pos.stopLoss);
    setModTp(pos.takeProfit);
  };

  const handleSaveModification = async () => {
    if (!editingPosition || modifyingIds[editingPosition.id]) return;
    const posId = editingPosition.id;
    setActionError(null);
    setModifyingIds(prev => ({ ...prev, [posId]: true }));
    try {
      const ok = await modifyPosition(posId, { stopLoss: modSl, takeProfit: modTp });
      if (ok) {
        setEditingPosition(null);
      } else {
        setActionError('Không thể cập nhật SL/TP. Kiểm tra khoảng cách giá hợp lệ.');
      }
    } finally {
      setModifyingIds(prev => {
        const next = { ...prev };
        delete next[posId];
        return next;
      });
    }
  };

  const handleSetBreakEven = async (pos: Position) => {
    if (modifyingIds[pos.id]) return;
    setActionError(null);
    setModifyingIds(prev => ({ ...prev, [pos.id]: true }));
    try {
      const ok = await modifyPosition(pos.id, { stopLoss: pos.openPrice, isBreakEven: true });
      if (!ok) {
        setActionError('Không thể dời SL về hòa vốn lúc này.');
      }
    } finally {
      setModifyingIds(prev => {
        const next = { ...prev };
        delete next[pos.id];
        return next;
      });
    }
  };

  const handleToggleTrailing = async (pos: Position) => {
    if (modifyingIds[pos.id]) return;
    setActionError(null);
    setModifyingIds(prev => ({ ...prev, [pos.id]: true }));
    try {
      const ok = await modifyPosition(pos.id, { trailingStopActive: !pos.trailingStopActive });
      if (!ok) {
        setActionError('Không thể cập nhật Trailing Stop lúc này.');
      }
    } finally {
      setModifyingIds(prev => {
        const next = { ...prev };
        delete next[pos.id];
        return next;
      });
    }
  };

  const handleConfirmCloseAll = async () => {
    if (isClosingAll) return;
    setActionError(null);
    setIsClosingAll(true);
    try {
      const ok = await closeAllPositions();
      if (ok) {
        setShowCloseAllConfirm(false);
      } else {
        setActionError('Không thể đóng toàn bộ vị thế. Vui lòng thử lại.');
      }
    } finally {
      setIsClosingAll(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 max-w-7xl mx-auto px-2.5 sm:px-6 pt-4 text-[#E4E3E0] font-mono">
      {/* 1. Header & Summary Bar */}
      <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-[#00FF88]/5 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_15px_rgba(0,255,136,0.2)]">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs uppercase tracking-[0.2em] text-white/50 font-bold">
                  {t.positions.title}
                </h2>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-pulse"></span>
                  ANTI-DUPLICATE GUARD
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-xs text-white/70 flex-wrap">
                <span>{positions.length} {t.positions.activePositions}</span>
                <span>•</span>
                <span>
                  {t.dashboard.floatingPnl}:
                  <strong className={`ml-1 text-sm ${totalFloatingPnl >= 0 ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                    {totalFloatingPnl >= 0 ? '+' : ''}${totalFloatingPnl.toFixed(2)}
                  </strong>
                </span>
                <span>•</span>
                <span className="text-white/40 text-[11px]">Chỉ 1 lệnh/cặp</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap self-stretch sm:self-auto">
            <button
              onClick={() => openOrderModal()}
              className="flex-1 sm:flex-initial py-2 px-3.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-[#00F090] hover:brightness-110 text-[#08090C] text-xs font-mono font-black flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(0,255,136,0.35)] active:scale-95 whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Mở Lệnh Mới</span>
            </button>

            {/* Close All Button (High-End ECN Action) */}
            {positions.length > 0 && (
              <button
                onClick={() => setShowCloseAllConfirm(true)}
                className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-[#FF3B3B]/20 to-[#FF3B3B]/10 hover:from-[#FF3B3B]/30 hover:to-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/40 hover:border-[#FF3B3B] text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all shadow-[0_0_12px_rgba(255,59,59,0.2)] active:scale-95 whitespace-nowrap"
              >
                <Flame className="w-4 h-4 text-[#FF3B3B]" />
                <span>{t.positions.closeAllPositions} ({positions.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub Tabs Switcher */}
        <div className="flex gap-2 p-1 bg-[#14161A] rounded-xl border border-white/5">
          <button
            onClick={() => setActiveSubTab('OPEN')}
            className={`flex-1 py-2.5 px-3 rounded-lg font-mono text-xs uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 ${
              activeSubTab === 'OPEN'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.35)]'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t.positions.activePositions}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                activeSubTab === 'OPEN' ? 'bg-[#0A0B0D] text-[#00FF88]' : 'bg-white/10 text-white/70'
              }`}
            >
              {positions.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('HISTORY')}
            className={`flex-1 py-2.5 px-3 rounded-lg font-mono text-xs uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 ${
              activeSubTab === 'HISTORY'
                ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_rgba(0,255,136,0.35)]'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{t.positions.orderHistory}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                activeSubTab === 'HISTORY' ? 'bg-[#0A0B0D] text-[#00FF88]' : 'bg-white/10 text-white/70'
              }`}
            >
              {journalLogs.length}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Open Positions Cards */}
      {activeSubTab === 'OPEN' && (
        <div className="space-y-3">
          {actionError && (
            <div className="px-4 py-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-[#FF3B3B] text-xs font-mono flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button onClick={() => setActionError(null)} className="text-white/60 hover:text-white px-1">
                ✕
              </button>
            </div>
          )}
          {positions.length === 0 ? (
            <div className="bg-[#0E1013] border border-white/10 rounded-2xl p-10 text-center text-white/40 font-mono text-xs space-y-3 shadow-xl">
              <Briefcase className="w-10 h-10 text-white/20 mx-auto animate-pulse" />
              <div className="font-bold text-sm text-white/70 uppercase tracking-wider">
                {t.positions.noOpenPositions}
              </div>
              <p className="text-white/40 text-xs max-w-sm mx-auto">
                Tất cả nguồn vốn đang ở trạng thái an toàn. Thuật toán đang quét tín hiệu có điểm số &ge;85 để tự động khớp lệnh thông minh.
              </p>
            </div>
          ) : (
            positions.map(pos => {
              const isBuy = pos.type === 'BUY';
              const isProfit = pos.pnl >= 0;

              return (
                <div
                  key={pos.id}
                  className={`bg-[#0E1013] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl relative overflow-hidden transition-all hover:border-white/20 border-l-4 ${
                    isBuy ? 'border-l-[#00FF88]' : 'border-l-[#FF3B3B]'
                  }`}
                >
                  {/* Position Header Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {/* BUY / SELL Badge */}
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono font-black text-xs uppercase flex items-center gap-1 shadow-sm ${
                          isBuy
                            ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                            : 'bg-[#FF3B3B] text-white shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                        }`}
                      >
                        {isBuy ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                        {pos.type}
                      </span>

                      {/* Symbol */}
                      <span className="font-black text-base sm:text-lg font-mono text-white tracking-tight">
                        {pos.symbol}
                      </span>

                      {/* Lots */}
                      <span className="text-xs px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-white/80 font-mono font-semibold whitespace-nowrap">
                        {pos.lots.toFixed(2)} Lots
                      </span>

                      {/* Break-Even Armed Badge */}
                      {pos.isBreakEven && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40 font-bold flex items-center gap-1 shadow-[0_0_8px_rgba(0,255,136,0.2)]">
                          <ShieldCheck className="w-3 h-3" />
                          <span>BE ARMED</span>
                        </span>
                      )}

                      {/* Trailing Stop Badge */}
                      {pos.trailingStopActive && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/40 font-bold flex items-center gap-1">
                          <Zap className="w-3 h-3 text-[#38bdf8]" />
                          <span>TRAILING</span>
                        </span>
                      )}
                    </div>

                    {/* Live P&L Display & Share Action */}
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setIsGlobalShareModalOpen(true)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-[#00FF88]/20 border border-white/10 hover:border-[#00FF88]/40 text-white/70 hover:text-[#00FF88] transition-all cursor-pointer"
                        title="Tạo thẻ PnL Viral & Chia sẻ kết quả"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>

                      <div className="text-right font-mono">
                        <div className={`text-base sm:text-lg font-black tracking-tight ${isProfit ? 'text-[#00FF88]' : 'text-[#FF3B3B]'}`}>
                          {isProfit ? '+' : ''}${pos.pnl.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-white/50 font-semibold">
                          {pos.pnlPips >= 0 ? '+' : ''}{pos.pnlPips} pips
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Level Details Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono bg-[#14161A] p-3 rounded-xl border border-white/5">
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-wider font-bold">{t.positions.openPrice}</span>
                      <span className="text-white font-bold">{pos.openPrice}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-wider font-bold">{t.positions.currentPrice}</span>
                      <span className="text-white font-bold">{pos.currentPrice}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-wider font-bold">{t.positions.sl}</span>
                      <span className="text-[#FF3B3B] font-bold">{pos.stopLoss > 0 ? pos.stopLoss : 'NONE'}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block text-[9px] uppercase tracking-wider font-bold">{t.positions.tp}</span>
                      <span className="text-[#00FF88] font-bold">{pos.takeProfit > 0 ? pos.takeProfit : 'NONE'}</span>
                    </div>
                  </div>

                  {/* Redesigned Clean Unified Action Bar */}
                  <div className="pt-2 border-t border-white/5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {/* Button 1: Break-Even / Trailing */}
                      {!pos.isBreakEven ? (
                        <button
                          onClick={() => handleSetBreakEven(pos)}
                          disabled={Boolean(modifyingIds[pos.id])}
                          className={`h-10 px-2.5 rounded-xl bg-[#00FF88]/10 hover:bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/30 hover:border-[#00FF88]/60 text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 active:scale-95 shadow-xs whitespace-nowrap ${
                            modifyingIds[pos.id] ? 'opacity-60 cursor-not-allowed' : ''
                          }`}
                          title="Dời Cắt Lỗ Về Giá Vào (Hòa Vốn)"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#00FF88] shrink-0" />
                          <span>{t.positions.setBreakEven}</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleTrailing(pos)}
                          disabled={Boolean(modifyingIds[pos.id])}
                          className={`h-10 px-2.5 rounded-xl border text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 active:scale-95 whitespace-nowrap ${
                            pos.trailingStopActive
                              ? 'bg-[#38bdf8]/15 text-[#38bdf8] border-[#38bdf8]/40'
                              : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
                          } ${modifyingIds[pos.id] ? 'opacity-60 cursor-not-allowed' : ''}`}
                          title="Bật/Tắt Trailing Stop"
                        >
                          <Zap className="w-4 h-4 text-[#38bdf8] shrink-0" />
                          <span>{pos.trailingStopActive ? 'Trailing ON' : 'Trailing OFF'}</span>
                        </button>
                      )}

                      {/* Button 2: Partial Close Quick Modal */}
                      <button
                        onClick={() => setPartialModalPos(pos)}
                        className="h-10 px-2.5 rounded-xl bg-[#14161A] hover:bg-white/10 text-white/90 hover:text-white border border-white/10 text-xs font-mono font-medium transition-all flex items-center justify-center gap-1.5 active:scale-95 shadow-xs whitespace-nowrap"
                        title="Chốt lời từng phần (25%, 50%, 75%)"
                      >
                        <PieChart className="w-4 h-4 text-[#38bdf8] shrink-0" />
                        <span>{t.positions.partialClose}</span>
                      </button>

                      {/* Button 3: Modify SL/TP Button */}
                      <button
                        onClick={() => handleOpenModifyModal(pos)}
                        className="h-10 px-2.5 rounded-xl bg-[#14161A] hover:bg-white/10 text-white/90 hover:text-white border border-white/10 text-xs font-mono font-medium transition-all flex items-center justify-center gap-1.5 active:scale-95 shadow-xs whitespace-nowrap"
                        title="Chỉnh sửa mức Stop Loss và Take Profit"
                      >
                        <Sliders className="w-4 h-4 text-[#F27D26] shrink-0" />
                        <span>{t.positions.modifyLevels}</span>
                      </button>

                      {/* Button 4: Direct Fast Liquidation */}
                      <button
                        onClick={() => handleQuickClose(pos.id, 1.0)}
                        disabled={Boolean(closingIds[pos.id])}
                        className={`h-10 px-3 rounded-xl bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:from-[#FF4D4D] hover:to-[#E53935] text-white text-xs font-mono font-bold uppercase tracking-wider transition-all shadow-[0_0_10px_rgba(255,59,59,0.3)] active:scale-95 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          closingIds[pos.id] ? 'opacity-60 cursor-not-allowed' : ''
                        }`}
                        title="Đóng vị thế ngay lập tức theo giá thị trường"
                      >
                        <XCircle className={`w-4 h-4 shrink-0 ${closingIds[pos.id] ? 'animate-spin' : ''}`} />
                        <span>{closingIds[pos.id] ? 'Đang đóng...' : t.positions.fastClose}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. Trade History View */}
      {activeSubTab === 'HISTORY' && (
        <div className="space-y-4">
          <TradeHistoryView
            onOpenGlobalShareModal={trade => {
              setIsGlobalShareModalOpen(true);
            }}
          />
        </div>
      )}

      {/* Partial Close Preset Modal */}
      {partialModalPos && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0D]/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#0E1013] border border-white/15 rounded-2xl p-5 max-w-sm w-full space-y-4 font-mono text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[#38bdf8]" />
                <h3 className="font-bold text-sm text-white">
                  Chốt Lời Từng Phần: {partialModalPos.symbol}
                </h3>
              </div>
              <button
                onClick={() => setPartialModalPos(null)}
                className="text-white/40 hover:text-white text-base"
              >
                ✕
              </button>
            </div>

            <div className="text-white/70 text-xs">
              Vị thế hiện tại: <strong className="text-white">{partialModalPos.lots.toFixed(2)} Lots</strong> ({partialModalPos.type}). Chọn tỷ lệ chốt lời:
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                disabled={Boolean(closingIds[partialModalPos.id])}
                onClick={async () => {
                  const ok = await handleQuickClose(partialModalPos.id, 0.25);
                  if (ok) setPartialModalPos(null);
                }}
                className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold border border-white/10 hover:border-[#38bdf8] transition-all flex flex-col items-center gap-1 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-sm font-black text-[#38bdf8]">25%</span>
                <span className="text-[10px] text-white/50">{(partialModalPos.lots * 0.25).toFixed(2)} Lots</span>
              </button>

              <button
                disabled={Boolean(closingIds[partialModalPos.id])}
                onClick={async () => {
                  const ok = await handleQuickClose(partialModalPos.id, 0.50);
                  if (ok) setPartialModalPos(null);
                }}
                className="py-3 rounded-xl bg-[#00FF88]/10 hover:bg-[#00FF88]/20 text-[#00FF88] font-bold border border-[#00FF88]/30 hover:border-[#00FF88] transition-all flex flex-col items-center gap-1 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-sm font-black text-[#00FF88]">50%</span>
                <span className="text-[10px] text-white/50">{(partialModalPos.lots * 0.50).toFixed(2)} Lots</span>
              </button>

              <button
                disabled={Boolean(closingIds[partialModalPos.id])}
                onClick={async () => {
                  const ok = await handleQuickClose(partialModalPos.id, 0.75);
                  if (ok) setPartialModalPos(null);
                }}
                className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold border border-white/10 hover:border-[#38bdf8] transition-all flex flex-col items-center gap-1 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-sm font-black text-[#38bdf8]">75%</span>
                <span className="text-[10px] text-white/50">{(partialModalPos.lots * 0.75).toFixed(2)} Lots</span>
              </button>
            </div>

            <button
              onClick={() => setPartialModalPos(null)}
              className="w-full py-2.5 rounded-xl bg-white/5 text-white/60 hover:text-white font-bold transition-all text-xs"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Modify SL/TP Modal Dialog */}
      {editingPosition && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0D]/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#0E1013] border border-white/15 rounded-2xl p-5 max-w-sm w-full space-y-4 font-mono text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#00FF88]" />
                <h3 className="font-bold text-sm text-white">
                  {t.positions.modifyLevels} {editingPosition.symbol}
                </h3>
              </div>
              <span className="text-[10px] text-white/50">{editingPosition.type} • {editingPosition.lots}L</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-white/60 block mb-1 text-[10px] uppercase font-bold">
                  {t.positions.sl} (Stop Loss)
                </label>
                <input
                  type="number"
                  step={getPriceStepForSymbol(editingPosition.symbol)}
                  value={modSl}
                  onChange={e => setModSl(Number(e.target.value))}
                  className="w-full bg-[#14161A] border border-white/10 rounded-xl p-2.5 text-white font-mono text-xs focus:border-[#FF3B3B] outline-none"
                />
              </div>

              <div>
                <label className="text-white/60 block mb-1 text-[10px] uppercase font-bold">
                  {t.positions.tp} (Take Profit)
                </label>
                <input
                  type="number"
                  step={getPriceStepForSymbol(editingPosition.symbol)}
                  value={modTp}
                  onChange={e => setModTp(Number(e.target.value))}
                  className="w-full bg-[#14161A] border border-white/10 rounded-xl p-2.5 text-white font-mono text-xs focus:border-[#00FF88] outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-white/10">
              <button
                onClick={() => setEditingPosition(null)}
                disabled={Boolean(modifyingIds[editingPosition.id])}
                className="flex-1 py-2.5 rounded-xl bg-white/5 text-white/70 hover:text-white font-bold transition-all disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                onClick={handleSaveModification}
                disabled={Boolean(modifyingIds[editingPosition.id])}
                className="flex-1 py-2.5 rounded-xl bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(0,255,136,0.35)] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {modifyingIds[editingPosition.id] ? t.common.loading : t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close All Confirm Modal Dialog */}
      {showCloseAllConfirm && (
        <div className="fixed inset-0 z-50 bg-[#0A0B0D]/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#0E1013] border border-[#FF3B3B]/40 rounded-2xl p-5 max-w-sm w-full space-y-4 font-mono text-xs shadow-2xl">
            <div className="flex items-center gap-2.5 text-[#FF3B3B] border-b border-white/10 pb-3">
              <Flame className="w-5 h-5" />
              <h3 className="font-bold text-sm text-white">
                {t.positions.closeAllPositions}
              </h3>
            </div>

            <p className="text-white/80 leading-relaxed">
              {t.positions.closeAllConfirm} (Tổng cộng {positions.length} vị thế đang mở).
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowCloseAllConfirm(false)}
                disabled={isClosingAll}
                className="flex-1 py-2.5 rounded-xl bg-white/5 text-white/70 hover:text-white font-bold transition-all disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                onClick={handleConfirmCloseAll}
                disabled={isClosingAll}
                className="flex-1 py-2.5 rounded-xl bg-[#FF3B3B] hover:bg-[#FF4D4D] text-white font-black uppercase tracking-wider shadow-[0_0_12px_rgba(255,59,59,0.35)] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isClosingAll ? t.common.loading : `${t.positions.closeMarket} (${positions.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


