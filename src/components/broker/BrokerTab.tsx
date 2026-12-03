import React, { useState, useEffect, useCallback } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Server,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  PlugZap,
  Unplug,
  Scale,
} from 'lucide-react';

type BrokerPlatform = 'MT5' | 'cTrader' | 'OANDA' | 'FIX';

interface BrokerCapabilitiesView {
  liveTradingSupported: boolean;
  streamingQuotes: boolean;
  supportedOrderTypes: string[];
  supportedSymbols: string[];
  minLot: number;
  maxLot: number;
  verificationMode: 'REAL_GATEWAY' | 'SANDBOX_ADAPTER' | 'UNCONFIGURED';
  gatewayEndpointConfigured: boolean;
}

interface BrokerConnectionView {
  id: string;
  brokerName: string;
  platform: BrokerPlatform;
  accountNumber: string;
  server: string;
  environment: 'demo' | 'live';
  status: string;
  pingMs: number;
  isVerifiedLive?: boolean;
  verificationMode?: 'REAL_GATEWAY' | 'SANDBOX_ADAPTER' | 'UNCONFIGURED';
  capabilities?: BrokerCapabilitiesView;
  lastHeartbeat: number;
}

const PLATFORMS: { id: BrokerPlatform; name: string; type: string; defaultServer: string }[] = [
  { id: 'MT5', name: 'MetaTrader 5 (MT5)', type: 'ZeroMQ / WebAPI Gateway', defaultServer: 'access.icmarkets.com:443' },
  { id: 'cTrader', name: 'cTrader Open API', type: 'Protobuf FIX Gateway', defaultServer: 'demo.ctraderapi.com:5035' },
  { id: 'OANDA', name: 'OANDA v20', type: 'REST / Streaming WebSocket', defaultServer: 'api-fxpractice.oanda.com' },
  { id: 'FIX', name: 'Institutional FIX 4.4', type: 'FIX Engine Bridge', defaultServer: 'fix-gateway.local:443' },
];

export const BrokerTab: React.FC = () => {
  const { accountMode, setAccountMode, systemHealth, addAuditLog, syncTradingAccountState, t } = useTrading();
  const [selectedPlatform, setSelectedPlatform] = useState<BrokerPlatform>('MT5');
  const [serverAddress, setServerAddress] = useState('access.icmarkets.com:443');
  const [accountNumber, setAccountNumber] = useState('');
  const [secretToken, setSecretToken] = useState('');
  const [connections, setConnections] = useState<BrokerConnectionView[]>([]);
  const [isTesting, setIsTesting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isTokenExpired = (token?: string | null): boolean => {
    if (!token || token.split('.').length !== 3) return false;
    try {
      const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(b64));
      return typeof payload?.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000) + 30;
    } catch {
      return false;
    }
  };

  const getAuthHeaders = useCallback(async (forceRefreshDemo = false): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    let token = typeof window !== 'undefined' ? localStorage.getItem('forexai_auth_token') : null;
    if (token && isTokenExpired(token)) {
      if (typeof window !== 'undefined') localStorage.removeItem('forexai_auth_token');
      token = null;
    }
    if ((forceRefreshDemo || !token) && accountMode !== 'live') {
      try {
        const res = await fetch('/api/auth/demo-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (res.ok) {
          const d = await res.json();
          if (d?.token) {
            token = d.token;
            localStorage.setItem('forexai_auth_token', d.token);
            if (d.user) localStorage.setItem('forexai_demo_user', JSON.stringify(d.user));
          }
        }
      } catch {
        // ignore
      }
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [accountMode]);

  const authorizedBrokerFetch = useCallback(async (url: string, init: RequestInit): Promise<Response> => {
    let headers = await getAuthHeaders(false);
    let res = await fetch(url, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
    if (res.status === 401 && accountMode !== 'live') {
      headers = await getAuthHeaders(true);
      res = await fetch(url, {
        ...init,
        headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      });
    }
    return res;
  }, [accountMode, getAuthHeaders]);

  const fetchConnections = useCallback(async () => {
    try {
      const res = await authorizedBrokerFetch('/api/broker/connections', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.connections)) {
        setConnections(data.connections);
      }
    } catch {
      // keep empty list when disconnected
    }
  }, [authorizedBrokerFetch]);

  useEffect(() => {
    fetchConnections();
  }, [fetchConnections]);

  const handlePlatformSelect = (platform: BrokerPlatform, defaultServer: string) => {
    setSelectedPlatform(platform);
    setServerAddress(defaultServer);
    setStatusFeedback(null);
  };

  const handleTestConnection = async () => {
    setStatusFeedback(null);
    if (!accountNumber.trim() || !secretToken.trim()) {
      setStatusFeedback({
        ok: false,
        text: 'Vui lòng nhập Account Login / ID và Password hoặc API Token trước khi kiểm tra kết nối.',
      });
      return;
    }

    setIsTesting(true);
    try {
      const res = await authorizedBrokerFetch('/api/broker/test-connection', {
        method: 'POST',
        body: JSON.stringify({
          platform: selectedPlatform,
          brokerType: PLATFORMS.find(p => p.id === selectedPlatform)?.name || selectedPlatform,
          environment: accountMode === 'live' ? 'live' : 'demo',
          accountNumber: accountNumber.trim(),
          server: serverAddress.trim(),
          password: secretToken.trim(),
          apiToken: secretToken.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const modeTag = data.verificationMode || (data.isVerifiedLive ? 'REAL_GATEWAY' : 'SANDBOX_ADAPTER');
        const msg = `${data.status} (${data.pingMs}ms) — ${data.executionType || 'Verified'} · Mode: ${modeTag} · Live Trading: ${data.capabilities?.liveTradingSupported ? 'ENABLED' : 'DEMO/SANDBOX ONLY'}.`;
        setStatusFeedback({ ok: true, text: msg });
        addAuditLog(`Broker handshake verified: ${selectedPlatform} (${data.pingMs}ms, ${modeTag})`, 'success');
      } else {
        const err = data?.error || `Kết nối thất bại (HTTP ${res.status})`;
        setStatusFeedback({ ok: false, text: err });
        addAuditLog(`Broker handshake failed: ${err}`, 'warn');
      }
    } catch (err: any) {
      setStatusFeedback({ ok: false, text: err?.message || 'Network error testing broker bridge' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleConnect = async () => {
    setStatusFeedback(null);
    if (!accountNumber.trim() || !secretToken.trim()) {
      setStatusFeedback({
        ok: false,
        text: 'Account ID và Password/API Token là bắt buộc để thiết lập phiên Broker.',
      });
      return;
    }
    setIsConnecting(true);
    try {
      const res = await authorizedBrokerFetch('/api/broker/connect', {
        method: 'POST',
        body: JSON.stringify({
          platform: selectedPlatform,
          brokerName: PLATFORMS.find(p => p.id === selectedPlatform)?.name || selectedPlatform,
          environment: accountMode === 'live' ? 'live' : 'demo',
          accountNumber: accountNumber.trim(),
          server: serverAddress.trim(),
          password: secretToken.trim(),
          apiToken: secretToken.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setStatusFeedback({
          ok: true,
          text: `Đã kết nối ${selectedPlatform} (${data.status?.status || 'CONNECTED'} · ${data.status?.verificationMode || 'SANDBOX_ADAPTER'}).`,
        });
        addAuditLog(`Broker connected: ${selectedPlatform} #${accountNumber.trim()}`, 'success');
        await Promise.allSettled([fetchConnections(), syncTradingAccountState()]);
      } else {
        setStatusFeedback({
          ok: false,
          text: data?.error || `Không thể kết nối Broker (HTTP ${res.status}). Lưu ý: Phiên Demo cần đăng nhập tài khoản thực để lưu cầu nối Broker.`,
        });
      }
    } catch (err: any) {
      setStatusFeedback({ ok: false, text: err?.message || 'Lỗi mạng khi kết nối Broker.' });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    try {
      const res = await authorizedBrokerFetch('/api/broker/disconnect', {
        method: 'POST',
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        addAuditLog(`Broker session ${id} disconnected.`, 'info');
        await Promise.allSettled([fetchConnections(), syncTradingAccountState()]);
      }
    } catch {
      // ignore
    }
  };

  const handleReconcile = async () => {
    setIsReconciling(true);
    try {
      const res = await authorizedBrokerFetch('/api/broker/reconcile', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setStatusFeedback({
          ok: true,
          text: `Đối soát hoàn tất (${data.totalAccounts ?? 1} tài khoản đã kiểm tra).`,
        });
        addAuditLog('Broker position reconciliation completed.', 'info');
        await syncTradingAccountState();
      } else {
        setStatusFeedback({ ok: false, text: data?.error || `Reconciliation HTTP ${res.status}` });
      }
    } catch (err: any) {
      setStatusFeedback({ ok: false, text: err?.message || 'Reconciliation error' });
    } finally {
      setIsReconciling(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-white/5 text-white border border-white/10">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white tracking-tight">
              {t.broker.title}
            </h1>
            <p className="text-xs text-white/50 font-mono">
              {t.broker.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span
            className={`px-2.5 py-1 rounded border font-bold ${
              systemHealth.brokerStatus === 'CONNECTED'
                ? 'bg-[#00FF88]/10 border-[#00FF88]/40 text-[#00FF88]'
                : systemHealth.brokerStatus === 'STANDBY'
                ? 'bg-amber-400/10 border-amber-400/40 text-amber-300'
                : 'bg-[#FF3B3B]/10 border-[#FF3B3B]/40 text-[#FF3B3B]'
            }`}
          >
            BRIDGE: {systemHealth.brokerStatus}
          </span>

          <button
            type="button"
            onClick={handleReconcile}
            disabled={isReconciling}
            className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Scale className={`w-3.5 h-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
            Reconcile
          </button>
        </div>
      </div>

      {/* Account Mode Switcher */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
            {t.broker.modeSelect}
          </h2>
          <span className="text-[10px] text-[#00FF88] font-bold uppercase">{accountMode} ACTIVE</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(['paper', 'demo', 'live'] as const).map(mode => (
            <button
              key={mode}
              type="button"
              onClick={() => setAccountMode(mode)}
              className={`py-3 rounded font-bold uppercase text-xs transition-all border cursor-pointer ${
                accountMode === mode
                  ? mode === 'live'
                    ? 'bg-[#FF3B3B] text-white border-[#FF3B3B] shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                    : 'bg-[#00FF88] text-[#0A0B0D] border-[#00FF88] shadow-[0_0_10px_rgba(0,255,136,0.3)]'
                  : 'bg-[#16171A] text-white/50 border-white/5 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Broker Bridges Status */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono font-bold text-white/40 uppercase tracking-[0.2em]">
          {t.broker.bridges}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
          {PLATFORMS.map(b => {
            const isSelected = selectedPlatform === b.id;
            const activeConn = connections.find(c => c.platform === b.id);
            const isUp =
              activeConn &&
              (activeConn.status === 'CONNECTED' ||
                activeConn.status === 'CONNECTED_LIVE' ||
                activeConn.status === 'CONNECTED_DEMO');
            const vMode = activeConn?.verificationMode || activeConn?.capabilities?.verificationMode;
            return (
              <div
                key={b.id}
                onClick={() => handlePlatformSelect(b.id, b.defaultServer)}
                className={`p-4 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#16171A] border-[#00FF88] text-white shadow-[0_0_10px_rgba(0,255,136,0.15)]'
                    : 'bg-[#0E1013] hover:bg-[#16171A] border-white/5 text-white/70'
                }`}
              >
                <div className="flex items-center justify-between mb-1 gap-2">
                  <span className="font-bold text-white text-xs">{b.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded bg-[#0A0B0D] border border-white/10 font-bold ${
                      isUp ? 'text-[#00FF88]' : 'text-white/40'
                    }`}
                  >
                    {isUp
                      ? `${activeConn.pingMs}ms · ${activeConn.status}${vMode ? ` · ${vMode}` : ''}`
                      : 'DISCONNECTED'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-white/40 font-sans">
                  <span>
                    {b.type}
                    {activeConn?.capabilities && (
                      <span className="ml-1.5 text-[10px] font-mono text-white/50">
                        · {activeConn.capabilities.liveTradingSupported ? 'LIVE READY' : 'SANDBOX'}
                      </span>
                    )}
                  </span>
                  {activeConn && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleDisconnect(activeConn.id);
                      }}
                      className="text-[10px] font-mono text-[#FF3B3B] hover:underline flex items-center gap-1"
                    >
                      <Unplug className="w-3 h-3" /> Disconnect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Configuration Form */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-4 font-mono text-xs">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold">
            Gateway Configuration ({selectedPlatform})
          </h2>
          <span className="text-[10px] text-white/40 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00FF88]" /> Zero Hardcoded Credentials
          </span>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">Broker Access Server</label>
            <input
              type="text"
              value={serverAddress}
              onChange={e => setServerAddress(e.target.value)}
              placeholder="e.g. access.icmarkets.com:443"
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white focus:border-[#00FF88] outline-none"
            />
          </div>

          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">Account Login / ID</label>
            <input
              type="text"
              value={accountNumber}
              onChange={e => setAccountNumber(e.target.value)}
              placeholder="Enter broker account number"
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white focus:border-[#00FF88] outline-none"
            />
          </div>

          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">Password / API Token (Sent Over TLS Only)</label>
            <input
              type="password"
              value={secretToken}
              onChange={e => setSecretToken(e.target.value)}
              placeholder="Enter broker password or API token"
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white focus:border-[#00FF88] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting}
              className="w-full py-3 rounded bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all border border-white/10 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
              {isTesting ? t.broker.testing : t.broker.testBtn}
            </button>

            <button
              type="button"
              onClick={handleConnect}
              disabled={isConnecting}
              className="w-full py-3 rounded bg-[#00FF88] hover:bg-[#00FF88]/90 text-[#0A0B0D] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <PlugZap className={`w-3.5 h-3.5 ${isConnecting ? 'animate-pulse' : ''}`} />
              {isConnecting ? 'Connecting...' : 'Establish Broker Session'}
            </button>
          </div>

          {statusFeedback && (
            <div
              className={`bg-[#16171A] p-3 rounded border text-[11px] flex items-center gap-2.5 ${
                statusFeedback.ok ? 'border-[#00FF88]/40 text-[#00FF88]' : 'border-[#FF3B3B]/40 text-[#FF3B3B]'
              }`}
            >
              {statusFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusFeedback.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
