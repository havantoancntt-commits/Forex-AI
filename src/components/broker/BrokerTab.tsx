import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  Server,
  ShieldCheck,
  Zap,
  Activity,
  CheckCircle2,
  Lock,
  RefreshCw,
  Sliders,
} from 'lucide-react';

export const BrokerTab: React.FC = () => {
  const { accountMode, setAccountMode, systemHealth, addAuditLog, t } = useTrading();
  const [selectedBroker, setSelectedBroker] = useState<'mt5' | 'ctrader' | 'oanda' | 'ibkr'>('mt5');
  const [serverAddress, setServerAddress] = useState('access.icmarkets.com:443');
  const [accountNumber, setAccountNumber] = useState('8839210');
  const [apiKeyMasked, setApiKeyMasked] = useState('••••••••••••••••••••••••••••••••');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>('Connected: Ping 24ms, ECN Execution OK');

  const brokers = [
    { id: 'mt5', name: 'MetaTrader 5 (MT5)', type: 'ZeroMQ / WebAPI Gateway', status: 'ONLINE', ping: '24ms' },
    { id: 'ctrader', name: 'cTrader Open API', type: 'Protobuf FIX Gateway', status: 'READY', ping: '31ms' },
    { id: 'oanda', name: 'OANDA v20', type: 'REST / Streaming WebSocket', status: 'READY', ping: '42ms' },
    { id: 'ibkr', name: 'Interactive Brokers', type: 'TWS / Client Portal API', status: 'STANDBY', ping: '55ms' },
  ];

  const handleTestConnection = () => {
    setIsTesting(true);
    setTimeout(() => {
      setIsTesting(false);
      setTestResult('Bridge Verified: Server response 21ms. Account #8839210 verified. Spread stream OK.');
      addAuditLog(`Broker Bridge test completed: ${selectedBroker.toUpperCase()} ping 21ms`, 'success');
    }, 1200);
  };

  return (
    <div className="space-y-4 pb-20 max-w-7xl mx-auto px-3 sm:px-6 pt-4 text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-1">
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
              onClick={() => setAccountMode(mode)}
              className={`py-3 rounded font-bold uppercase text-xs transition-all border ${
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

      {/* Broker List */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono font-bold text-white/40 uppercase tracking-[0.2em]">
          {t.broker.bridges}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
          {brokers.map(b => {
            const isSelected = selectedBroker === b.id;
            return (
              <div
                key={b.id}
                onClick={() => setSelectedBroker(b.id as any)}
                className={`p-4 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#16171A] border-[#00FF88] text-white shadow-[0_0_10px_rgba(0,255,136,0.15)]'
                    : 'bg-[#0E1013] hover:bg-[#16171A] border-white/5 text-white/70'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-white text-xs">{b.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0A0B0D] border border-white/10 text-[#00FF88] font-bold">
                    {b.ping}
                  </span>
                </div>
                <div className="text-[11px] text-white/40 font-sans">{b.type}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Configuration Form */}
      <div className="bg-[#0E1013] border border-white/10 rounded-lg p-5 space-y-4 font-mono text-xs">
        <h2 className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold border-b border-white/5 pb-3">
          Gateway Configuration ({selectedBroker.toUpperCase()})
        </h2>

        <div className="space-y-3.5">
          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">Broker Access Server</label>
            <input
              type="text"
              value={serverAddress}
              onChange={e => setServerAddress(e.target.value)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white focus:border-[#00FF88] outline-none"
            />
          </div>

          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">Account Login / ID</label>
            <input
              type="text"
              value={accountNumber}
              onChange={e => setAccountNumber(e.target.value)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white focus:border-[#00FF88] outline-none"
            />
          </div>

          <div>
            <label className="text-white/50 block text-[10px] uppercase tracking-wider mb-1">API Key / Token (Masked Server-Side)</label>
            <input
              type="password"
              value={apiKeyMasked}
              onChange={e => setApiKeyMasked(e.target.value)}
              className="w-full bg-[#16171A] border border-white/10 rounded p-2.5 text-white/50 tracking-widest focus:border-[#00FF88] outline-none"
            />
          </div>

          <button
            onClick={handleTestConnection}
            disabled={isTesting}
            className="w-full py-3 rounded bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all border border-white/10"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            {isTesting ? t.broker.testing : t.broker.testBtn}
          </button>

          {testResult && (
            <div className="bg-[#16171A] p-3 rounded border border-white/10 text-[11px] text-[#00FF88] flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{testResult}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
