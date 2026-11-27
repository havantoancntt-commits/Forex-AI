import React, { useEffect, useState, useCallback } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Activity,
  X,
  RefreshCw,
  Database,
  Wifi,
  Server,
  ShieldCheck,
  Radio,
  Smartphone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';

interface SystemDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SystemDiagnosticsModal: React.FC<SystemDiagnosticsModalProps> = ({ isOpen, onClose }) => {
  const {
    systemHealth,
    pwaLifecycle,
    refreshMarketData,
    syncTradingAccountState,
  } = useTrading();
  const [diag, setDiag] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/system/diagnostics', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setDiag(data);
    } catch (e: any) {
      setError(e?.message || 'Unable to reach /api/v1/system/diagnostics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadDiagnostics();
  }, [isOpen, loadDiagnostics]);

  if (!isOpen) return null;

  const formatTime = (ts?: number) => {
    if (!ts || ts <= 0) return 'Never';
    return new Date(ts).toLocaleTimeString();
  };

  const statusTone = (status?: string) => {
    const s = String(status || '').toUpperCase();
    if (['HEALTHY', 'LIVE', 'ACTIVE', 'CONNECTED', 'CONNECTED_LIVE', 'CONNECTED_DEMO', 'READY', 'REGISTERED', 'OFFLINE_READY', 'ONLINE'].includes(s)) {
      return 'text-[#00FF88] border-[#00FF88]/30 bg-[#00FF88]/10';
    }
    if (['DELAYED', 'DEGRADED', 'RECONNECTING', 'LOCAL_DEVELOPMENT_STORE', 'DEMO', 'WEEKEND_CLOSED', 'UPDATE_AVAILABLE'].includes(s)) {
      return 'text-amber-300 border-amber-400/30 bg-amber-400/10';
    }
    return 'text-[#FF3B3B] border-[#FF3B3B]/30 bg-[#FF3B3B]/10';
  };

  return (
    <div className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-3xl bg-[#0B0D11] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] font-mono text-[#E4E3E0]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0E1117]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                System Truth & Diagnostics
              </h2>
              <p className="text-[10px] text-white/50">
                Real-time verified state — zero simulated telemetry
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await Promise.allSettled([refreshMarketData(), syncTradingAccountState(), loadDiagnostics()]);
              }}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Re-Verify
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Diagnostics"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-[#FF3B3B]/15 border border-[#FF3B3B]/40 text-[#FF3B3B] flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>Diagnostics Probe Error: {error}</span>
            </div>
          )}

          {/* Core Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> SYSTEM HEALTH</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.systemHealth || systemHealth.marketDataStatus)}`}>
                  {diag?.systemHealth || (pwaLifecycle.isOnline ? 'CHECKING' : 'OFFLINE')}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Uptime: {diag?.uptimeSeconds ?? 0}s · Mem: {diag?.memoryUsageMB ?? 0}MB
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Database className="w-3.5 h-3.5" /> DATABASE</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.database?.isConnected ? 'CONNECTED' : diag?.database?.mode)}`}>
                  {diag?.database?.isConnected ? 'POSTGRES' : diag?.database?.mode || 'UNKNOWN'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                {diag?.database?.isConfigured ? 'PostgreSQL Configured' : 'Local In-Memory/JSON Fallback'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Radio className="w-3.5 h-3.5" /> MARKET FEED</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.marketFeed?.overallStatus || systemHealth.feedOverallStatus)}`}>
                  {diag?.marketFeed?.overallStatus || systemHealth.feedOverallStatus || 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Binance WS: {diag?.marketFeed?.cryptoWsConnected ? 'UP' : 'DOWN'} · Rejected: {diag?.marketFeed?.rejectedTicksCount ?? 0}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Wifi className="w-3.5 h-3.5" /> WEBSOCKET</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(systemHealth.transportKind === 'WEBSOCKET' ? 'CONNECTED' : systemHealth.transportKind)}`}>
                  {systemHealth.transportKind || 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Server WS Clients: {diag?.websocket?.activeConnections ?? 0} · Ping: {systemHealth.latencyMs}ms
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Server className="w-3.5 h-3.5" /> BROKER CONNECTION</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.broker?.hasVerifiedLiveBroker ? 'CONNECTED_LIVE' : systemHealth.brokerStatus)}`}>
                  {diag?.broker?.hasVerifiedLiveBroker
                    ? 'LIVE CONNECTED'
                    : (diag?.broker?.activeConnectionsCount ?? 0) > 0
                    ? 'SANDBOX CONNECTED'
                    : 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Active Bridges: {diag?.broker?.activeConnectionsCount ?? 0}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> ORDER EXECUTION</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.execution?.paperExecutionReady ? 'ACTIVE' : 'ERROR')}`}>
                  {diag?.execution?.liveExecutionReady ? 'LIVE + PAPER' : 'PAPER / DEMO'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Supported: {(diag?.execution?.supportedOrderTypes || ['MARKET']).join(', ')}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> AUTHENTICATION</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.auth?.demoSessionAllowed ? 'ACTIVE' : 'CONNECTED')}`}>
                  {diag?.auth?.strictFailClosedInProd ? 'PROD STRICT JWT' : 'DEV/DEMO JWT'}
                </span>
              </div>
              <div className="text-[11px] text-white/70">
                Secret: {diag?.auth?.jwtSecretConfigured ? 'Configured' : 'Dev Ephemeral'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5" /> PWA VERSION</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(pwaLifecycle.isOnline ? pwaLifecycle.swStatus : 'OFFLINE')}`}>
                  {pwaLifecycle.isOnline ? pwaLifecycle.swStatus : 'OFFLINE'}
                </span>
              </div>
              <div className="text-[11px] text-white/70 flex items-center justify-between">
                <span>v{pwaLifecycle.pwaVersion}</span>
                {pwaLifecycle.needRefresh && (
                  <button
                    type="button"
                    onClick={() => pwaLifecycle.applyUpdate()}
                    className="px-1.5 py-0.5 rounded bg-[#00FF88] text-black font-black text-[9px]"
                  >
                    Update Now
                  </button>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> SYNC TIMESTAMPS</span>
              </div>
              <div className="text-[10px] text-white/75 space-y-0.5">
                <div>LAST MARKET UPDATE: <strong className="text-white">{formatTime(systemHealth.lastMarketUpdate)}</strong></div>
                <div>LAST ACCOUNT UPDATE: <strong className="text-white">{formatTime(systemHealth.lastAccountUpdate)}</strong></div>
              </div>
            </div>
          </div>

          {/* Per-Symbol Freshness Table */}
          {diag?.marketFeed?.symbols && (
            <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Per-Symbol Gateway Freshness & Validation
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {Object.entries(diag.marketFeed.symbols).map(([sym, info]: [string, any]) => (
                  <div key={sym} className="p-2 rounded-lg bg-[#0B0D11] border border-white/5 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-[11px]">{sym}</div>
                      <div className="text-[9px] text-white/40">
                        {info.provider} · seq #{info.sequence}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(info.feedStatus)}`}>
                        {info.feedStatus}
                      </span>
                      <div className="text-[9px] text-white/40 mt-0.5">
                        {info.ageMs >= 0 ? `${Math.round(info.ageMs / 1000)}s ago` : 'no tick'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reconciliation Locks Notice */}
          {(diag?.reconciliation?.lockedAccountsCount ?? 0) > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Reconciliation Safety Lock active on accounts: {diag.reconciliation.lockedAccounts.join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
