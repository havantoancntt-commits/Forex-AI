import React, { useEffect, useState, useCallback } from 'react';
import { useTrading } from '../../context/TradingContext';
import { pwaRecoveryCoordinator } from '../../pwa/recoveryCoordinator';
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
  Layers,
  Scale,
} from 'lucide-react';

interface SystemDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SystemDiagnosticsModal: React.FC<SystemDiagnosticsModalProps> = ({ isOpen, onClose }) => {
  const {
    systemHealth,
    pwaLifecycle,
    account,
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

  const recoveryState = pwaRecoveryCoordinator.getState();

  const formatTime = (ts?: number) => {
    if (!ts || ts <= 0) return 'Never';
    return new Date(ts).toLocaleTimeString();
  };

  const statusTone = (status?: string) => {
    const s = String(status || '').toUpperCase();
    if (
      [
        'HEALTHY',
        'LIVE',
        'ACTIVE',
        'CONNECTED',
        'CONNECTED_LIVE',
        'CONNECTED_DEMO',
        'READY',
        'REGISTERED',
        'OFFLINE_READY',
        'ONLINE',
        'CLEAN',
        'SUCCESS',
        'REAL_GATEWAY',
      ].includes(s)
    ) {
      return 'text-[#00FF88] border-[#00FF88]/30 bg-[#00FF88]/10';
    }
    if (
      [
        'DELAYED',
        'DEGRADED',
        'RECONNECTING',
        'LOCAL_DEVELOPMENT_STORE',
        'DEMO',
        'REFERENCE_DATA',
        'SANDBOX_ADAPTER',
        'SSE',
        'POLLING',
        'WEEKEND_CLOSED',
        'UPDATE_AVAILABLE',
        'STANDBY',
        'SKIPPED_COOLDOWN',
        'COALESCED',
      ].includes(s)
    ) {
      return 'text-amber-300 border-amber-400/30 bg-amber-400/10';
    }
    return 'text-[#FF3B3B] border-[#FF3B3B]/30 bg-[#FF3B3B]/10';
  };

  const primaryProvider = diag?.marketFeed?.providers
    ? Object.values(diag.marketFeed.providers).map((p: any) => `${p.provider}:${p.circuitState}`).join(' · ')
    : 'N/A';

  return (
    <div className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-4xl bg-[#0B0D11] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] font-mono text-[#E4E3E0]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0E1117]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                System Truth &amp; Diagnostics
              </h2>
              <p className="text-[10px] text-white/50">
                App v{diag?.appVersion || pwaLifecycle.pwaVersion} · Backend v{diag?.backendVersion || diag?.version || '3.1.0-QUANTUM'} · PWA v{diag?.pwaVersion || pwaLifecycle.pwaVersion}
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
                Uptime: {diag?.uptimeSeconds ?? 0}s · Mem: {diag?.memoryUsageMB ?? 0}MB · RTT: {systemHealth.latencyMs}ms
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
                <span className="flex items-center gap-1.5"><Radio className="w-3.5 h-3.5" /> MARKET GATEWAY</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.marketFeed?.overallStatus || systemHealth.feedOverallStatus)}`}>
                  {diag?.marketFeed?.overallStatus || systemHealth.feedOverallStatus || 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                Binance WS: {diag?.marketFeed?.cryptoWsConnected ? 'UP' : 'DOWN'} · Rejected: {diag?.marketFeed?.rejectedTicksCount ?? 0} · Dedup: {diag?.marketFeed?.deduplicatedTicksCount ?? 0}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Wifi className="w-3.5 h-3.5" /> REALTIME TRANSPORT</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(systemHealth.transportKind === 'WEBSOCKET' ? 'CONNECTED' : systemHealth.transportKind)}`}>
                  {systemHealth.transportKind || 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                WS Clients: {diag?.websocket?.activeConnections ?? 0} · SSE Clients: {diag?.sse?.activeConnections ?? 0} · Polling: {systemHealth.transportKind === 'POLLING' ? 'ACTIVE (3s)' : 'STANDBY'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Server className="w-3.5 h-3.5" /> BROKER GATEWAY</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.broker?.capabilities?.verificationMode || (diag?.broker?.hasVerifiedLiveBroker ? 'CONNECTED_LIVE' : systemHealth.brokerStatus))}`}>
                  {diag?.broker?.hasVerifiedLiveBroker
                    ? 'LIVE VERIFIED'
                    : (diag?.broker?.activeConnectionsCount ?? 0) > 0
                    ? diag?.broker?.capabilities?.verificationMode || 'SANDBOX'
                    : 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                Bridges: {diag?.broker?.activeConnectionsCount ?? 0} · Live Cap: {diag?.broker?.capabilities?.liveTradingSupported ? 'YES' : 'NO'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> ORDER ENGINE</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.execution?.paperExecutionReady ? 'ACTIVE' : 'ERROR')}`}>
                  {diag?.execution?.liveExecutionReady ? 'LIVE + PAPER' : 'PAPER / DEMO'}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                Pending: {diag?.execution?.pendingOrdersCount ?? 0} · Unknown: {diag?.execution?.unknownExecutionCount ?? 0} · Supported: {(diag?.execution?.supportedOrderTypes || ['MARKET']).join(', ')}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Scale className="w-3.5 h-3.5" /> RECONCILIATION</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.reconciliation?.status || 'CLEAN')}`}>
                  {diag?.reconciliation?.status || 'CLEAN'}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                Last: {formatTime(diag?.reconciliation?.lastReconciliationAt)} · Locked: {diag?.reconciliation?.lockedAccountsCount ?? 0}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Layers className="w-3.5 h-3.5" /> ACCOUNT SYNC &amp; AUTH</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(diag?.auth?.demoSessionAllowed ? 'ACTIVE' : 'CONNECTED')}`}>
                  v{diag?.accountSync?.snapshotVersion ?? systemHealth.snapshotVersion ?? 0}
                </span>
              </div>
              <div className="text-[10px] text-white/70">
                Auth: {diag?.auth?.strictFailClosedInProd ? 'PROD STRICT' : 'DEV/DEMO JWT'} · Equity: {account.isProvisionalEquity ? 'Provisional Tick' : 'Server Authoritative'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#12151C] border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-white/50 uppercase">
                <span className="flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5" /> PWA &amp; RECOVERY</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusTone(pwaLifecycle.isOnline ? pwaLifecycle.swStatus : 'OFFLINE')}`}>
                  {pwaLifecycle.isOnline ? pwaLifecycle.swStatus : 'OFFLINE'}
                </span>
              </div>
              <div className="text-[10px] text-white/70 flex items-center justify-between gap-2">
                <span>
                  Recoveries: {recoveryState.recoveryCount} · Coalesced: {recoveryState.coalescedCount}
                </span>
                {pwaLifecycle.needRefresh && (
                  <button
                    type="button"
                    onClick={() => pwaLifecycle.applyUpdate()}
                    className="px-1.5 py-0.5 rounded bg-[#00FF88] text-black font-black text-[9px]"
                  >
                    Update
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sync Timestamps & Last Recovery Event */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#12151C] border border-white/10 rounded-xl p-3 text-[10px]">
            <div className="space-y-1">
              <div className="text-white/50 font-bold uppercase flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> SYNC TIMESTAMPS &amp; LATENCY
              </div>
              <div className="text-white/80">Last Market Update: <strong>{formatTime(systemHealth.lastMarketUpdate)}</strong></div>
              <div className="text-white/80">Last Account Update: <strong>{formatTime(systemHealth.lastAccountUpdate)}</strong></div>
              <div className="text-white/80">Snapshot Version: <strong>v{diag?.accountSync?.snapshotVersion ?? systemHealth.snapshotVersion ?? 0}</strong> · Latency: <strong>{systemHealth.latencyMs}ms</strong></div>
            </div>
            <div className="space-y-1">
              <div className="text-white/50 font-bold uppercase flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> LAST RECOVERY EVENT &amp; PROVIDERS
              </div>
              <div className="text-white/80">
                Recovery:{' '}
                <strong>
                  {recoveryState.lastRecoveryEvent
                    ? `${recoveryState.lastRecoveryEvent.reason} -> ${recoveryState.lastRecoveryEvent.outcome} (${recoveryState.lastRecoveryEvent.durationMs}ms)`
                    : 'None since boot'}
                </strong>
              </div>
              <div className="text-white/70 truncate">Providers: {primaryProvider}</div>
              <div className="text-white/70">
                Polling Intervals: FX {(diag?.marketFeed?.pollingIntervalsMs?.forexReferenceMs ?? 10000) / 1000}s · Crypto {(diag?.marketFeed?.pollingIntervalsMs?.cryptoRestMs ?? 5000) / 1000}s
              </div>
            </div>
          </div>

          {/* Per-Symbol Freshness & Source Classification Table */}
          {diag?.marketFeed?.symbols && (
            <div className="bg-[#12151C] border border-white/10 rounded-xl p-3 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Per-Symbol Gateway Freshness, Source Classification &amp; Execution Eligibility
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {Object.entries(diag.marketFeed.symbols).map(([sym, info]: [string, any]) => (
                  <div key={sym} className="p-2 rounded-lg bg-[#0B0D11] border border-white/5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white text-[11px]">{sym}</div>
                      <div className="text-[9px] text-white/50 truncate">
                        {info.provider} · {info.sourceClassification || 'N/A'}
                      </div>
                      <div className="text-[9px] text-white/40">
                        seq #{info.sequence} · {info.isSyntheticSpread ? 'Synthetic Spread (Ref)' : 'Direct Bid/Ask'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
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

          {/* Reconciliation Locks / Error Codes Notice */}
          {((diag?.reconciliation?.lockedAccountsCount ?? 0) > 0 || (diag?.reconciliation?.errorCodes?.length ?? 0) > 0) && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-[11px]">
                {(diag?.reconciliation?.lockedAccountsCount ?? 0) > 0 && (
                  <div>Reconciliation Safety Lock active on accounts: {diag.reconciliation.lockedAccounts.join(', ')}</div>
                )}
                {(diag?.reconciliation?.errorCodes?.length ?? 0) > 0 && (
                  <div>Reconciliation Error Codes: {diag.reconciliation.errorCodes.join(', ')}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
