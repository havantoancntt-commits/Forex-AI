import React, { useState, useEffect, useCallback } from 'react';
import {
  useAuthAndPayment,
  PaymentNetwork,
  OrderStatus,
  EXPLORER_TX_URLS,
} from '../../context/AuthAndPaymentContext';
import {
  X,
  RefreshCw,
  Sliders,
  DollarSign,
  Layers,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Activity,
  FileSpreadsheet,
  Search,
  Filter,
  Check,
  Ban,
  RotateCcw,
  Sparkles,
  Database,
  Lock,
} from 'lucide-react';
import { soundEngine } from '../../utils/audioEngine';

interface AdminStats {
  totalOrders: number;
  paidOrdersCount: number;
  totalVolumeUsdt: number;
  todayVolumeUsdt: number;
  revenueByNetwork: Record<PaymentNetwork, number>;
  statusCounts: Record<OrderStatus, number>;
  unresolvedManualReviewCount: number;
  underpaidCount: number;
  overpaidCount: number;
}

interface ReconciliationLogItem {
  id: string;
  orderId?: string;
  txHash?: string;
  action: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  reason: string;
  createdAt: number;
}

export const AdminPaymentAuditModal: React.FC = () => {
  const {
    isAdminPaymentModalOpen,
    setIsAdminPaymentModalOpen,
    setIsPaymentModalOpen,
  } = useAuthAndPayment();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [logs, setLogs] = useState<ReconciliationLogItem[]>([]);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ORDERS' | 'LOGS'>('OVERVIEW');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [networkFilter, setNetworkFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileReport, setReconcileReport] = useState<any>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [statsRes, ordersRes, logsRes] = await Promise.all([
        fetch('/api/payments/admin/stats', { headers }),
        fetch('/api/payments/admin/orders?limit=150', { headers }),
        fetch('/api/payments/admin/logs?limit=50', { headers }),
      ]);

      if (statsRes.ok) {
        const d = await statsRes.json();
        setStats(d.stats);
      }
      if (ordersRes.ok) {
        const d = await ordersRes.json();
        setOrders(d.orders || []);
      }
      if (logsRes.ok) {
        const d = await logsRes.json();
        setLogs(d.logs || []);
      }
    } catch (e) {
      console.warn('Failed to fetch admin payment data:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdminPaymentModalOpen) {
      fetchAdminData();
    }
  }, [isAdminPaymentModalOpen, fetchAdminData]);

  if (!isAdminPaymentModalOpen) return null;

  const handleTriggerReconciliation = async () => {
    setIsReconciling(true);
    setReconcileReport(null);
    setActionFeedback(null);
    soundEngine.playTick();

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch('/api/payments/admin/reconcile', { method: 'POST', headers });
      if (res.ok) {
        const data = await res.json();
        setReconcileReport(data.report);
        if (data.stats) setStats(data.stats);
        await fetchAdminData();
        soundEngine.playTakeProfitHit();
      }
    } catch (err: any) {
      setActionFeedback(`Lỗi khi kích hoạt đối soát: ${err.message}`);
    } finally {
      setIsReconciling(false);
    }
  };

  const handleOrderAction = async (orderId: string, action: 'APPROVE_VIP' | 'MARK_REFUNDED' | 'REJECT' | 'REVERIFY') => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
      const res = await fetch(`/api/payments/admin/orders/${orderId}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action, notes: `Manual action ${action} by Admin` }),
      });

      if (res.ok) {
        const data = await res.json();
        setActionFeedback(data.message);
        soundEngine.playTakeProfitHit();
        await fetchAdminData();
      }
    } catch (e: any) {
      setActionFeedback(`Thao tác thất bại: ${e.message}`);
    }
  };

  const handleExportAuditJson = () => {
    const payload = {
      exportTime: new Date().toISOString(),
      stats,
      orders,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forexai_payment_reconciliation_audit_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    soundEngine.playTakeProfitHit();
  };

  // Filter orders
  const filteredOrders = orders.filter(o => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (networkFilter !== 'ALL' && o.network !== networkFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = o.orderId.toLowerCase().includes(q);
      const matchEmail = (o.userEmail || '').toLowerCase().includes(q);
      const matchHash = (o.txHash || '').toLowerCase().includes(q);
      if (!matchId && !matchEmail && !matchHash) return false;
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="relative w-full max-w-5xl bg-[#0D0F14] border border-[#00FF88]/40 rounded-2xl p-4 sm:p-6 shadow-[0_0_70px_rgba(0,255,136,0.2)] my-auto max-h-[92vh] flex flex-col font-mono">
        {/* Top Glow Ambient */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#00FF88]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-cyan-500/20 border border-[#00FF88]/40 flex items-center justify-center text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.25)] shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  TRUNG TÂM ĐỐI SOÁT & QUẢN TRỊ DOANH THU USDT
                </h2>
                <span className="text-[9px] bg-cyan-500/15 text-cyan-300 px-2 py-0.5 rounded-full border border-cyan-500/30 font-bold uppercase">
                  MASTER AUDIT LEDGER
                </span>
              </div>
              <p className="text-xs text-white/50 font-sans mt-0.5">
                Blockchain Provider Query Node • PostgreSQL Reconciler • Idempotent VIP Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportAuditJson}
              title="Xuất File Kiểm Toán JSON"
              className="p-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-[#00FF88] transition-all cursor-pointer text-xs flex items-center gap-1.5 border border-white/10"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Xuất Audit JSON</span>
            </button>

            <button
              onClick={fetchAdminData}
              disabled={isLoading}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => setIsAdminPaymentModalOpen(false)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-white/5 my-3 text-xs shrink-0">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'OVERVIEW'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            TỔNG QUAN DOANH THU & METRICS
          </button>
          <button
            onClick={() => setActiveTab('ORDERS')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'ORDERS'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            SỔ CÁI ĐƠN HÀNG ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('LOGS')}
            className={`flex-1 py-2 text-center font-bold transition-all border-b-2 cursor-pointer ${
              activeTab === 'LOGS'
                ? 'border-[#00FF88] text-[#00FF88] bg-[#00FF88]/5'
                : 'border-transparent text-white/40 hover:text-white'
            }`}
          >
            NHẬT KÝ ĐỐI SOÁT AUDIT ({logs.length})
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div className="p-3 rounded-xl bg-[#00FF88]/15 border border-[#00FF88]/40 text-[#00FF88] text-xs flex items-center justify-between">
              <span>{actionFeedback}</span>
              <button onClick={() => setActionFeedback(null)} className="text-white/40 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* ======================================================================= */}
          {/* TAB 1: OVERVIEW & RECONCILIATION SWEEP */}
          {/* ======================================================================= */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-4">
              {/* Financial KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#12151B] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-white/40 uppercase">TỔNG DOANH THU USDT:</div>
                  <div className="text-xl font-black text-[#00FF88] mt-1">
                    ${stats ? stats.totalVolumeUsdt.toLocaleString() : '0'} <span className="text-xs text-white/50">USDT</span>
                  </div>
                  <div className="text-[10px] text-white/40 mt-1">Đã xác nhận on-chain 100%</div>
                </div>

                <div className="bg-[#12151B] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-white/40 uppercase">DOANH THU HÔM NAY:</div>
                  <div className="text-xl font-black text-cyan-300 mt-1">
                    ${stats ? stats.todayVolumeUsdt.toLocaleString() : '0'} <span className="text-xs text-white/50">USDT</span>
                  </div>
                  <div className="text-[10px] text-white/40 mt-1">Trong 24h qua</div>
                </div>

                <div className="bg-[#12151B] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-white/40 uppercase">ĐƠN ĐÃ THANH TOÁN:</div>
                  <div className="text-xl font-black text-white mt-1">
                    {stats ? stats.paidOrdersCount : 0} <span className="text-xs text-white/50">/ {stats ? stats.totalOrders : 0}</span>
                  </div>
                  <div className="text-[10px] text-[#00FF88] mt-1">VIP Kích hoạt tự động</div>
                </div>

                <div className="bg-[#12151B] p-3.5 rounded-xl border border-white/10">
                  <div className="text-[10px] text-white/40 uppercase">CẦN DUYỆT THỦ CÔNG:</div>
                  <div className="text-xl font-black text-amber-400 mt-1">
                    {stats ? stats.unresolvedManualReviewCount : 0}
                  </div>
                  <div className="text-[10px] text-amber-400/80 mt-1">Underpaid / Overpaid / Late</div>
                </div>
              </div>

              {/* Revenue by Network */}
              <div className="bg-[#14171E] p-4 rounded-xl border border-white/10 space-y-3">
                <div className="text-xs font-bold text-white flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#00FF88]" />
                    <span>CƠ CẤU DOANH THU THEO MẠNG LƯỚI BLOCKCHAIN</span>
                  </span>
                  <span className="text-[10px] text-white/40">Multi-Chain Settled</span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-black/50 p-3 rounded-lg border border-[#EF0027]/30">
                    <div className="text-[10px] text-[#EF0027] font-bold">TRON (TRC20)</div>
                    <div className="text-base font-bold text-white mt-1">
                      ${stats?.revenueByNetwork.TRC20 || 0} USDT
                    </div>
                  </div>

                  <div className="bg-black/50 p-3 rounded-lg border border-[#F3BA2F]/30">
                    <div className="text-[10px] text-[#F3BA2F] font-bold">BNB CHAIN (BEP20)</div>
                    <div className="text-base font-bold text-white mt-1">
                      ${stats?.revenueByNetwork.BEP20 || 0} USDT
                    </div>
                  </div>

                  <div className="bg-black/50 p-3 rounded-lg border border-[#627EEA]/30">
                    <div className="text-[10px] text-[#627EEA] font-bold">ETHEREUM (ERC20)</div>
                    <div className="text-base font-bold text-white mt-1">
                      ${stats?.revenueByNetwork.ERC20 || 0} USDT
                    </div>
                  </div>
                </div>
              </div>

              {/* Trigger Instant Reconciliation Sweep */}
              <div className="bg-[#14171E] p-4 rounded-xl border border-[#00FF88]/30 space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-[#00FF88]" />
                      <span>ĐỐI SOÁT BLOCKCHAIN TOÀN HỆ THỐNG ON-DEMAND</span>
                    </h3>
                    <p className="text-[11px] text-white/50 font-sans mt-0.5">
                      Background worker tự động chạy 15s/lần. Bạn có thể bấm nút để quét ngay lập tức tất cả đơn hàng đang mở.
                    </p>
                  </div>

                  <button
                    onClick={handleTriggerReconciliation}
                    disabled={isReconciling}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00FF88] to-cyan-400 text-black font-bold text-xs flex items-center gap-2 hover:opacity-95 transition-all shadow-[0_0_15px_rgba(0,255,136,0.25)] shrink-0 cursor-pointer"
                  >
                    {isReconciling ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        <span>Đang Quét Sổ Cái...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Kích Hoạt Quét Đối Soát Ngay</span>
                      </>
                    )}
                  </button>
                </div>

                {reconcileReport && (
                  <div className="p-3 rounded-lg bg-black/60 border border-[#00FF88]/40 text-xs text-[#00FF88] space-y-1 animate-in fade-in">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Báo Cáo Chu Kỳ Đối Soát Vừa Hoàn Thành:</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-white/70 pt-1">
                      <div>Đã quét: {reconcileReport.processedCount} đơn</div>
                      <div>Xác nhận mới: {reconcileReport.confirmedCount} đơn</div>
                      <div>Hết hạn: {reconcileReport.expiredCount} đơn</div>
                      <div>Cần duyệt: {reconcileReport.manualReviewCount} đơn</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ======================================================================= */}
          {/* TAB 2: ORDERS LEDGER & ACTIONS */}
          {/* ======================================================================= */}
          {activeTab === 'ORDERS' && (
            <div className="space-y-3">
              {/* Filter and Search Bar */}
              <div className="flex flex-wrap items-center gap-2 bg-[#14171E] p-2.5 rounded-xl border border-white/10 text-xs">
                <div className="flex-1 min-w-[200px] flex items-center gap-1.5 bg-black/60 px-2.5 py-1.5 rounded-lg border border-white/10">
                  <Search className="w-3.5 h-3.5 text-white/40" />
                  <input
                    type="text"
                    placeholder="Tìm theo Order ID, Email, hoặc TxHash..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full bg-transparent text-xs text-white focus:outline-none placeholder:text-white/30"
                  />
                </div>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="bg-black/60 border border-white/10 text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-none"
                >
                  <option value="ALL">Tất cả Trạng thái</option>
                  <option value="PAID">PAID (Đã thanh toán)</option>
                  <option value="PENDING">PENDING (Chờ)</option>
                  <option value="VERIFYING">VERIFYING (Đang xác nhận)</option>
                  <option value="UNDERPAID">UNDERPAID (Thiếu tiền)</option>
                  <option value="MANUAL_REVIEW">MANUAL_REVIEW (Cần duyệt)</option>
                  <option value="EXPIRED">EXPIRED (Hết hạn)</option>
                  <option value="REFUNDED">REFUNDED (Đã hoàn)</option>
                </select>

                {/* Network Filter */}
                <select
                  value={networkFilter}
                  onChange={e => setNetworkFilter(e.target.value)}
                  className="bg-black/60 border border-white/10 text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-none"
                >
                  <option value="ALL">Tất cả Mạng</option>
                  <option value="TRC20">TRON (TRC20)</option>
                  <option value="BEP20">BNB Chain (BEP20)</option>
                  <option value="ERC20">Ethereum (ERC20)</option>
                </select>
              </div>

              {/* Orders List */}
              <div className="space-y-2">
                {filteredOrders.length === 0 ? (
                  <div className="text-center py-8 text-xs text-white/30 bg-black/30 rounded-xl border border-white/5">
                    Không tìm thấy đơn hàng nào khớp với bộ lọc.
                  </div>
                ) : (
                  filteredOrders.map(order => (
                    <div
                      key={order.orderId}
                      className="bg-[#12151B] p-3.5 rounded-xl border border-white/10 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{order.orderId}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-white/70 font-bold">
                            {order.network}
                          </span>
                          <span className="text-[10px] text-[#00FF88]">{order.planName}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-bold text-base text-[#00FF88]">${order.amount} USDT</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                              order.status === 'PAID'
                                ? 'bg-[#00FF88]/15 text-[#00FF88] border-[#00FF88]/40'
                                : order.status === 'VERIFYING' || order.status === 'DETECTED'
                                ? 'bg-cyan-400/15 text-cyan-400 border-cyan-400/40'
                                : order.status === 'UNDERPAID' || order.status === 'MANUAL_REVIEW'
                                ? 'bg-amber-400/15 text-amber-400 border-amber-400/40'
                                : 'bg-white/5 text-white/50 border-white/10'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                      </div>

                      {/* Details row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-white/60 bg-black/40 p-2 rounded-lg">
                        <div>
                          <span>User: </span>
                          <span className="text-white">{order.userEmail || order.userId}</span>
                        </div>
                        <div>
                          <span>Confirmations: </span>
                          <span className="text-white">
                            {order.confirmations} / {order.requiredConfirmations} Blocks
                          </span>
                        </div>
                        {order.txHash && (
                          <div className="sm:col-span-2">
                            <span>TxHash: </span>
                            <a
                              href={`${EXPLORER_TX_URLS[order.network as PaymentNetwork]}${order.txHash}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-cyan-400 underline inline-flex items-center gap-1 font-mono"
                            >
                              <span>{order.txHash}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          </div>
                        )}
                        {order.reconciliationNotes && (
                          <div className="sm:col-span-2 text-[10px] text-white/40">
                            <span>Audit note: </span>
                            <span className="italic">{order.reconciliationNotes}</span>
                          </div>
                        )}
                      </div>

                      {/* Admin Quick Actions */}
                      <div className="flex flex-wrap gap-2 pt-1 border-t border-white/5 text-[11px]">
                        {order.status !== 'PAID' && (
                          <button
                            onClick={() => handleOrderAction(order.orderId, 'APPROVE_VIP')}
                            className="px-2.5 py-1 rounded bg-[#00FF88]/20 hover:bg-[#00FF88]/30 text-[#00FF88] border border-[#00FF88]/40 flex items-center gap-1 cursor-pointer font-bold"
                          >
                            <Check className="w-3 h-3" />
                            <span>Duyệt & Kích Hoạt VIP</span>
                          </button>
                        )}

                        {order.txHash && (
                          <button
                            onClick={() => handleOrderAction(order.orderId, 'REVERIFY')}
                            className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Tái Đối Soát Node</span>
                          </button>
                        )}

                        {order.status === 'PAID' && (
                          <button
                            onClick={() => handleOrderAction(order.orderId, 'MARK_REFUNDED')}
                            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Đánh Dấu Hoàn Tiền</span>
                          </button>
                        )}

                        {order.status !== 'FAILED' && order.status !== 'CANCELLED' && order.status !== 'PAID' && (
                          <button
                            onClick={() => handleOrderAction(order.orderId, 'REJECT')}
                            className="px-2.5 py-1 rounded bg-[#FF3B3B]/20 hover:bg-[#FF3B3B]/30 text-[#FF3B3B] border border-[#FF3B3B]/40 flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Từ Chối Đơn</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ======================================================================= */}
          {/* TAB 3: RECONCILIATION LOGS AUDIT TRAIL */}
          {/* ======================================================================= */}
          {activeTab === 'LOGS' && (
            <div className="space-y-2">
              <div className="text-xs text-white/50 flex items-center justify-between">
                <span>Nhật ký đối soát blockchain append-only (Bảo mật 100%):</span>
                <span>{logs.length} bản ghi</span>
              </div>

              <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                {logs.length === 0 ? (
                  <div className="text-center py-8 text-xs text-white/30 bg-black/30 rounded-xl border border-white/5">
                    Chưa có sự kiện đối soát nào.
                  </div>
                ) : (
                  logs.map(log => (
                    <div
                      key={log.id}
                      className="bg-[#12151B] p-3 rounded-xl border border-white/10 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#00FF88] flex items-center gap-1.5">
                          <Activity className="w-3 h-3" />
                          <span>{log.action}</span>
                        </span>
                        <span className="text-white/40">
                          {new Date(log.createdAt).toLocaleTimeString('vi-VN')} {new Date(log.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      </div>

                      <div className="text-white/80 font-sans text-[11px] leading-relaxed">
                        {log.reason}
                      </div>

                      <div className="flex items-center gap-2 text-[10px] text-white/40 pt-1 border-t border-white/5">
                        <span>Order: {log.orderId || 'N/A'}</span>
                        <span>•</span>
                        <span>
                          Status: {log.previousStatus} → <strong className="text-white">{log.newStatus}</strong>
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
