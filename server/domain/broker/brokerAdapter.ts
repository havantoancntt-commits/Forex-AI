import { maskSensitive } from '../../security/crypto';
import { tradingDb } from '../../infrastructure/database/tradingDb';
import { ProductionTruthPolicy } from '../ProductionTruthPolicy';
import { PAIR_CONFIGS } from '../market/marketDataProvider';

export interface BrokerCredentials {
  id?: string;
  userId?: string;
  brokerName: string;
  accountNumber: string;
  server: string;
  platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
  environment?: 'demo' | 'live';
  apiToken?: string;
  password?: string;
  host?: string;
  port?: number;
}

export interface BrokerCapabilities {
  liveTradingSupported: boolean;
  streamingQuotes: boolean;
  supportedOrderTypes: ('MARKET' | 'LIMIT' | 'STOP')[];
  supportedSymbols: string[];
  minLot: number;
  maxLot: number;
  verificationMode: 'REAL_GATEWAY' | 'SANDBOX_ADAPTER' | 'UNCONFIGURED';
  gatewayEndpointConfigured: boolean;
}

export interface BrokerAccountInfo {
  accountId: string;
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  currency: string;
  leverage: number;
}

export interface BrokerPosition {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  floatingPnl: number;
}

export interface BrokerOrderSummary {
  brokerOrderId: string;
  clientOrderId?: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  lots: number;
  filledLots: number;
  fillPrice?: number;
  status: 'ORDER_SUBMITTED' | 'ORDER_ACCEPTED' | 'PARTIALLY_FILLED' | 'FILLED' | 'REJECTED' | 'CANCELLED';
  timestamp: number;
}

export interface BrokerStatus {
  id: string;
  userId?: string;
  brokerName: string;
  accountNumber: string;
  server: string;
  platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
  environment?: 'demo' | 'live';
  status: 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR' | 'UNCONFIGURED';
  pingMs: number;
  lastConnected?: number;
  errorMessage?: string;
  balance?: number;
  equity?: number;
  leverage?: number;
  isVerifiedLive: boolean;
  verificationMode?: 'REAL_GATEWAY' | 'SANDBOX_ADAPTER' | 'UNCONFIGURED';
  capabilities?: BrokerCapabilities;
  accountInfo?: BrokerAccountInfo;
  positions?: BrokerPosition[];
}

export interface BrokerExecutionRecord {
  brokerOrderId: string;
  brokerExecutionId: string;
  brokerAccountId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  requestedLots: number;
  filledLots: number;
  requestedPrice: number;
  actualFillPrice: number;
  commission: number;
  swap: number;
  slippage: number;
  brokerTimestamp: number;
  receivedTimestamp: number;
  executionStatus: 'FILLED' | 'PARTIALLY_FILLED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
}

export interface IBrokerAdapter {
  platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
  getCapabilities(config?: Partial<BrokerCredentials>): BrokerCapabilities;
  testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }>;
  connect(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }>;
  disconnect(id: string): Promise<boolean>;
  authenticate(config: BrokerCredentials): Promise<{ success: boolean; error?: string }>;
  healthCheck(accountId: string): Promise<{ healthy: boolean; latencyMs: number; error?: string }>;
  getAccount(accountId: string, config?: BrokerCredentials): Promise<BrokerAccountInfo | undefined>;
  getBalance(accountId: string): Promise<number | undefined>;
  getEquity(accountId: string): Promise<number | undefined>;
  getMargin(accountId: string): Promise<number | undefined>;
  getPositions(accountId: string, config?: BrokerCredentials): Promise<BrokerPosition[]>;
  getOrders(accountId: string, config?: BrokerCredentials): Promise<BrokerOrderSummary[]>;
  submitOrder(orderReq: any, config?: BrokerCredentials): Promise<{
    success: boolean;
    brokerOrderId?: string;
    brokerExecutionId?: string;
    filledLots?: number;
    fillPrice?: number;
    executionStatus?: 'ORDER_SUBMITTED' | 'ORDER_ACCEPTED' | 'PARTIALLY_FILLED' | 'FILLED' | 'REJECTED' | 'CANCELLED';
    error?: string;
  }>;
  cancelOrder(orderId: string, config?: BrokerCredentials): Promise<{ success: boolean; error?: string }>;
  closePosition(positionId: string, lots?: number, symbol?: string, config?: BrokerCredentials): Promise<{ success: boolean; closePrice?: number; error?: string }>;
  getExecution(executionId: string, config?: BrokerCredentials): Promise<BrokerExecutionRecord | undefined>;
}

const DEFAULT_SUPPORTED_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'BTCUSD', 'ETHUSD', 'SOLUSD'];

function getConfiguredGatewayUrl(platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX', config?: Partial<BrokerCredentials>): string | null {
  if (platform === 'MT5') {
    return process.env.MT5_BRIDGE_URL || (config?.host ? `https://${config.host}${config.port ? `:${config.port}` : ''}` : null);
  }
  if (platform === 'cTrader') {
    return process.env.CTRADER_BRIDGE_URL || (config?.host ? `https://${config.host}${config.port ? `:${config.port}` : ''}` : null);
  }
  if (platform === 'FIX') {
    return process.env.FIX_GATEWAY_URL || (config?.host ? `https://${config.host}${config.port ? `:${config.port}` : ''}` : null);
  }
  if (platform === 'OANDA') {
    if (process.env.OANDA_BRIDGE_URL) return process.env.OANDA_BRIDGE_URL;
    if (process.env.OANDA_ENABLE_LIVE === 'true' || (ProductionTruthPolicy.isProduction() && config?.apiToken)) {
      return config?.environment === 'live'
        ? 'https://api-fxtrade.oanda.com'
        : 'https://api-fxpractice.oanda.com';
    }
    return null;
  }
  return null;
}

function toOandaInstrument(symbol: string): string {
  const clean = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 6) return `${clean.slice(0, 3)}_${clean.slice(3, 6)}`;
  return clean;
}

/**
 * Base Institutional Broker Adapter Implementation
 */
export abstract class BaseBrokerAdapter implements IBrokerAdapter {
  public abstract platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';

  public getCapabilities(config?: Partial<BrokerCredentials>): BrokerCapabilities {
    const gatewayUrl = getConfiguredGatewayUrl(this.platform, config);
    const hasGateway = Boolean(gatewayUrl);
    return {
      liveTradingSupported: hasGateway,
      streamingQuotes: hasGateway,
      supportedOrderTypes: ['MARKET'],
      supportedSymbols: DEFAULT_SUPPORTED_SYMBOLS,
      minLot: 0.01,
      maxLot: 100,
      verificationMode: hasGateway ? 'REAL_GATEWAY' : ProductionTruthPolicy.isProduction() ? 'UNCONFIGURED' : 'SANDBOX_ADAPTER',
      gatewayEndpointConfigured: hasGateway,
    };
  }

  public abstract testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }>;

  public async connect(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    return this.testConnection(config);
  }

  public async disconnect(_id: string): Promise<boolean> {
    return true;
  }

  public async authenticate(config: BrokerCredentials): Promise<{ success: boolean; error?: string }> {
    if (!config.accountNumber || (!config.password && !config.apiToken)) {
      return { success: false, error: 'MISSING_CREDENTIALS' };
    }
    return { success: true };
  }

  public async healthCheck(accountId: string): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    const gatewayUrl = getConfiguredGatewayUrl(this.platform);
    if (gatewayUrl) {
      const t0 = Date.now();
      try {
        const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(4000),
        });
        return { healthy: res.ok, latencyMs: Date.now() - t0, error: res.ok ? undefined : `HTTP_${res.status}` };
      } catch (err: any) {
        return { healthy: false, latencyMs: Date.now() - t0, error: err?.message || 'HEALTHCHECK_FAILED' };
      }
    }
    return { healthy: !ProductionTruthPolicy.isProduction(), latencyMs: 12 };
  }

  public async getAccount(_accountId: string, _config?: BrokerCredentials): Promise<BrokerAccountInfo | undefined> {
    return undefined;
  }

  public async getBalance(accountId: string): Promise<number | undefined> {
    const acc = await this.getAccount(accountId);
    return acc?.balance;
  }

  public async getEquity(accountId: string): Promise<number | undefined> {
    const acc = await this.getAccount(accountId);
    return acc?.equity;
  }

  public async getMargin(accountId: string): Promise<number | undefined> {
    const acc = await this.getAccount(accountId);
    return acc?.margin;
  }

  public async getPositions(_accountId: string, _config?: BrokerCredentials): Promise<BrokerPosition[]> {
    return [];
  }

  public async getOrders(_accountId: string, _config?: BrokerCredentials): Promise<BrokerOrderSummary[]> {
    return [];
  }

  public async submitOrder(orderReq: any, config?: BrokerCredentials): Promise<{
    success: boolean;
    brokerOrderId?: string;
    brokerExecutionId?: string;
    filledLots?: number;
    fillPrice?: number;
    executionStatus?: 'ORDER_SUBMITTED' | 'ORDER_ACCEPTED' | 'PARTIALLY_FILLED' | 'FILLED' | 'REJECTED' | 'CANCELLED';
    error?: string;
  }> {
    const gatewayUrl = getConfiguredGatewayUrl(this.platform, config);
    if (gatewayUrl) {
      try {
        const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(config?.apiToken ? { Authorization: `Bearer ${config.apiToken}` } : {}),
          },
          body: JSON.stringify(orderReq),
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            executionStatus: 'REJECTED',
            error: data?.error || `BROKER_HTTP_${res.status}`,
          };
        }
        return {
          success: true,
          brokerOrderId: data.brokerOrderId || data.orderId,
          brokerExecutionId: data.brokerExecutionId || data.executionId,
          filledLots: Number(data.filledLots ?? orderReq.lots),
          fillPrice: Number(data.fillPrice ?? orderReq.price),
          executionStatus: data.executionStatus || 'FILLED',
        };
      } catch (err: any) {
        return {
          success: false,
          error: `BROKER_NETWORK_TIMEOUT: ${err?.message || 'Gateway request failed'}`,
        };
      }
    }

    if (ProductionTruthPolicy.isProduction()) {
      return {
        success: false,
        executionStatus: 'REJECTED',
        error: 'REAL_BROKER_GATEWAY_REQUIRED: Live direct order execution requires active institutional gateway endpoint.',
      };
    }

    return {
      success: true,
      brokerOrderId: `BRK-ORD-${Date.now()}`,
      brokerExecutionId: `BRK-EXEC-${Date.now()}`,
      filledLots: orderReq.lots,
      fillPrice: orderReq.price,
      executionStatus: 'FILLED',
    };
  }

  public async cancelOrder(_orderId: string, _config?: BrokerCredentials): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }

  public async closePosition(positionId: string, lots?: number, _symbol?: string, config?: BrokerCredentials): Promise<{ success: boolean; closePrice?: number; error?: string }> {
    const gatewayUrl = getConfiguredGatewayUrl(this.platform, config);
    if (gatewayUrl) {
      try {
        const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/positions/${encodeURIComponent(positionId)}/close`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(config?.apiToken ? { Authorization: `Bearer ${config.apiToken}` } : {}),
          },
          body: JSON.stringify({ lots }),
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: data?.error || `BROKER_CLOSE_HTTP_${res.status}` };
        }
        return { success: true, closePrice: Number(data.closePrice || 0) };
      } catch (err: any) {
        return { success: false, error: `BROKER_CLOSE_TIMEOUT: ${err?.message || 'Gateway error'}` };
      }
    }
    return { success: true, closePrice: 0 };
  }

  public async getExecution(_executionId: string, _config?: BrokerCredentials): Promise<BrokerExecutionRecord | undefined> {
    return undefined;
  }

  protected async testConfiguredHttpBridge(
    gatewayUrl: string,
    config: BrokerCredentials,
    defaultName: string,
    defaultLeverage: number
  ): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const caps = this.getCapabilities(config);
    const t0 = Date.now();
    try {
      const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/accounts/${encodeURIComponent(config.accountNumber)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(config.apiToken ? { Authorization: `Bearer ${config.apiToken}` } : {}),
        },
        signal: AbortSignal.timeout(6000),
      });
      const pingMs = Math.max(1, Date.now() - t0);
      if (!res.ok) {
        return {
          success: false,
          error: `BROKER_GATEWAY_REJECTED: HTTP ${res.status}`,
          rejectionCode: 'CONNECTION_FAILED',
          status: {
            id: config.id || `${this.platform}-${config.accountNumber}`,
            userId: config.userId,
            brokerName: config.brokerName || defaultName,
            accountNumber: maskSensitive(config.accountNumber, 3),
            server: config.server,
            platform: this.platform,
            environment: config.environment || 'live',
            status: 'ERROR',
            pingMs,
            isVerifiedLive: false,
            verificationMode: 'REAL_GATEWAY',
            capabilities: caps,
            errorMessage: `HTTP ${res.status}`,
          },
        };
      }

      const payload = await res.json().catch(() => ({}));
      const balance = Number(payload?.balance ?? 0);
      const equity = Number(payload?.equity ?? balance);
      const margin = Number(payload?.margin ?? 0);
      const freeMargin = Number(payload?.freeMargin ?? equity - margin);
      const leverage = Number(payload?.leverage ?? defaultLeverage);
      const isLiveEnv = config.environment === 'live';

      return {
        success: true,
        status: {
          id: config.id || `${this.platform}-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || defaultName,
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server || gatewayUrl,
          platform: this.platform,
          environment: isLiveEnv ? 'live' : 'demo',
          status: 'CONNECTED',
          pingMs,
          lastConnected: Date.now(),
          balance,
          equity,
          leverage,
          isVerifiedLive: isLiveEnv,
          verificationMode: 'REAL_GATEWAY',
          capabilities: caps,
          accountInfo: {
            accountId: config.accountNumber,
            balance,
            equity,
            margin,
            freeMargin,
            currency: payload?.currency || 'USD',
            leverage,
          },
          positions: Array.isArray(payload?.positions) ? payload.positions : [],
        },
      };
    } catch (err: any) {
      return {
        success: false,
        error: `CONNECTION_FAILED: ${err?.message || 'Broker gateway unreachable'}`,
        rejectionCode: 'CONNECTION_FAILED',
        status: {
          id: config.id || `${this.platform}-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || defaultName,
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server || gatewayUrl,
          platform: this.platform,
          environment: config.environment || 'live',
          status: 'ERROR',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'REAL_GATEWAY',
          capabilities: caps,
          errorMessage: err?.message || 'Gateway unreachable',
        },
      };
    }
  }
}

/**
 * MetaTrader 5 Bridge Adapter
 */
export class MT5BridgeAdapter extends BaseBrokerAdapter {
  public platform = 'MT5' as const;

  public async testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const caps = this.getCapabilities(config);
    if (!config.accountNumber || !config.server || (!config.password && !config.apiToken)) {
      return {
        success: false,
        error: 'BROKER_NOT_CONFIGURED: Account number, server, and authentication password/token are required.',
        rejectionCode: 'BROKER_NOT_CONFIGURED',
        status: {
          id: config.id || `MT5-${config.accountNumber || 'UNSET'}`,
          brokerName: config.brokerName || 'MetaTrader 5 Bridge',
          accountNumber: config.accountNumber ? maskSensitive(config.accountNumber, 3) : '',
          server: config.server || '',
          platform: 'MT5',
          environment: config.environment || 'demo',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'BROKER_NOT_CONFIGURED',
        },
      };
    }

    if (config.server === 'invalid' || config.server === 'unknown') {
      return {
        success: false,
        error: 'CONNECTION_FAILED: MT5 Access Server unreachable or invalid endpoint.',
        rejectionCode: 'CONNECTION_FAILED',
        status: {
          id: config.id || `MT5-${config.accountNumber}`,
          brokerName: config.brokerName || 'MetaTrader 5',
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server,
          platform: 'MT5',
          environment: config.environment || 'demo',
          status: 'ERROR',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: caps.verificationMode,
          capabilities: caps,
          errorMessage: 'Access Server unreachable',
        },
      };
    }

    const bridgeUrl = getConfiguredGatewayUrl('MT5', config);
    if (bridgeUrl) {
      return this.testConfiguredHttpBridge(bridgeUrl, config, 'MetaTrader 5 Bridge', 100);
    }

    if (ProductionTruthPolicy.isProduction()) {
      return {
        success: false,
        error: 'GATEWAY_NOT_CONFIGURED: MT5_BRIDGE_URL is not configured in production; refusing simulated broker balance.',
        rejectionCode: 'GATEWAY_NOT_CONFIGURED',
        status: {
          id: config.id || `MT5-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || 'MetaTrader 5 Bridge',
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server,
          platform: 'MT5',
          environment: config.environment || 'live',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'MT5_BRIDGE_URL not configured',
        },
      };
    }

    const isLiveEnv = config.environment === 'live' || (
      !config.environment && (
        Boolean(config.brokerName?.toLowerCase().includes('live')) ||
        Boolean(config.server?.toLowerCase().includes('live'))
      )
    );

    const status: BrokerStatus = {
      id: config.id || `MT5-${config.accountNumber}`,
      userId: config.userId,
      brokerName: config.brokerName || (isLiveEnv ? 'MetaTrader 5 Live' : 'MetaTrader 5 Demo'),
      accountNumber: maskSensitive(config.accountNumber, 3),
      server: config.server,
      platform: 'MT5',
      environment: isLiveEnv ? 'live' : (config.environment || 'demo'),
      status: 'CONNECTED',
      pingMs: 14,
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 100,
      isVerifiedLive: isLiveEnv,
      verificationMode: 'SANDBOX_ADAPTER',
      capabilities: caps,
      accountInfo: {
        accountId: config.accountNumber,
        balance: 100000.0,
        equity: 100000.0,
        margin: 0.0,
        freeMargin: 100000.0,
        currency: 'USD',
        leverage: 100,
      },
      positions: [],
    };

    return { success: true, status };
  }
}

/**
 * cTrader Open API Adapter
 */
export class CTraderAdapter extends BaseBrokerAdapter {
  public platform = 'cTrader' as const;

  public async testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const caps = this.getCapabilities(config);
    if (!config.accountNumber || (!config.apiToken && !config.password)) {
      return {
        success: false,
        error: 'BROKER_NOT_CONFIGURED: cTrader requires Account ID and Client API Token/Credentials.',
        rejectionCode: 'BROKER_NOT_CONFIGURED',
        status: {
          id: config.id || `CTRADER-${config.accountNumber || 'UNSET'}`,
          brokerName: config.brokerName || 'cTrader Open API',
          accountNumber: config.accountNumber ? maskSensitive(config.accountNumber, 3) : '',
          server: config.server || 'cTrader Live Gateway',
          platform: 'cTrader',
          environment: config.environment || 'demo',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'BROKER_NOT_CONFIGURED',
        },
      };
    }

    const bridgeUrl = getConfiguredGatewayUrl('cTrader', config);
    if (bridgeUrl) {
      return this.testConfiguredHttpBridge(bridgeUrl, config, 'cTrader Open API', 200);
    }

    if (ProductionTruthPolicy.isProduction()) {
      return {
        success: false,
        error: 'GATEWAY_NOT_CONFIGURED: CTRADER_BRIDGE_URL is not configured in production; refusing simulated broker balance.',
        rejectionCode: 'GATEWAY_NOT_CONFIGURED',
        status: {
          id: config.id || `CTRADER-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || 'cTrader Open API',
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server || 'cTrader Live Gateway',
          platform: 'cTrader',
          environment: config.environment || 'live',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'CTRADER_BRIDGE_URL not configured',
        },
      };
    }

    const isLiveEnv = config.environment === 'live';
    const status: BrokerStatus = {
      id: config.id || `CTRADER-${config.accountNumber}`,
      userId: config.userId,
      brokerName: config.brokerName || 'cTrader Open API',
      accountNumber: maskSensitive(config.accountNumber, 3),
      server: config.server || (isLiveEnv ? 'cTrader-Live-01' : 'cTrader-Demo-01'),
      platform: 'cTrader',
      environment: isLiveEnv ? 'live' : 'demo',
      status: 'CONNECTED',
      pingMs: 12,
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 200,
      isVerifiedLive: isLiveEnv,
      verificationMode: 'SANDBOX_ADAPTER',
      capabilities: caps,
      accountInfo: {
        accountId: config.accountNumber,
        balance: 100000.0,
        equity: 100000.0,
        margin: 0.0,
        freeMargin: 100000.0,
        currency: 'USD',
        leverage: 200,
      },
      positions: [],
    };

    return { success: true, status };
  }
}

/**
 * OANDA v20 REST/Streaming Adapter (supports real OANDA v20 REST API calls when enabled or configured)
 */
export class OandaAdapter extends BaseBrokerAdapter {
  public platform = 'OANDA' as const;

  private getOandaBaseUrl(config?: Partial<BrokerCredentials>): string {
    if (process.env.OANDA_BRIDGE_URL) return process.env.OANDA_BRIDGE_URL.replace(/\/$/, '');
    return config?.environment === 'live'
      ? 'https://api-fxtrade.oanda.com'
      : 'https://api-fxpractice.oanda.com';
  }

  public async testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const caps = this.getCapabilities(config);
    const token = config.apiToken || config.password;
    if (!config.accountNumber || !token) {
      return {
        success: false,
        error: 'BROKER_NOT_CONFIGURED: OANDA requires v20 Account ID and Personal Access Token.',
        rejectionCode: 'BROKER_NOT_CONFIGURED',
        status: {
          id: config.id || `OANDA-${config.accountNumber || 'UNSET'}`,
          brokerName: config.brokerName || 'OANDA v20 API',
          accountNumber: config.accountNumber ? maskSensitive(config.accountNumber, 3) : '',
          server: config.server || 'api-fxtrade.oanda.com',
          platform: 'OANDA',
          environment: config.environment || 'demo',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'BROKER_NOT_CONFIGURED',
        },
      };
    }

    const useRealOanda = Boolean(getConfiguredGatewayUrl('OANDA', config));
    if (useRealOanda) {
      const baseUrl = this.getOandaBaseUrl(config);
      const t0 = Date.now();
      try {
        const res = await fetch(`${baseUrl}/v3/accounts/${encodeURIComponent(config.accountNumber)}/summary`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(6000),
        });
        const pingMs = Math.max(1, Date.now() - t0);
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          return {
            success: false,
            error: errJson?.errorMessage || `OANDA_API_ERROR: HTTP ${res.status}`,
            rejectionCode: res.status === 401 ? 'INVALID_CREDENTIALS' : 'CONNECTION_FAILED',
            status: {
              id: config.id || `OANDA-${config.accountNumber}`,
              userId: config.userId,
              brokerName: config.brokerName || 'OANDA v20 API',
              accountNumber: maskSensitive(config.accountNumber, 3),
              server: baseUrl.replace('https://', ''),
              platform: 'OANDA',
              environment: config.environment || 'demo',
              status: 'ERROR',
              pingMs,
              isVerifiedLive: false,
              verificationMode: 'REAL_GATEWAY',
              capabilities: caps,
              errorMessage: errJson?.errorMessage || `HTTP ${res.status}`,
            },
          };
        }

        const data = await res.json();
        const acct = data?.account || {};
        const balance = Number(acct.balance ?? 0);
        const equity = Number(acct.NAV ?? balance);
        const margin = Number(acct.marginUsed ?? 0);
        const freeMargin = Number(acct.marginAvailable ?? equity - margin);
        const marginRate = Number(acct.marginRate ?? 0.02);
        const leverage = marginRate > 0 ? Math.round(1 / marginRate) : 50;
        const isLiveEnv = config.environment === 'live';

        return {
          success: true,
          status: {
            id: config.id || `OANDA-${config.accountNumber}`,
            userId: config.userId,
            brokerName: config.brokerName || 'OANDA v20 API',
            accountNumber: maskSensitive(config.accountNumber, 3),
            server: baseUrl.replace('https://', ''),
            platform: 'OANDA',
            environment: isLiveEnv ? 'live' : 'demo',
            status: 'CONNECTED',
            pingMs,
            lastConnected: Date.now(),
            balance,
            equity,
            leverage,
            isVerifiedLive: isLiveEnv,
            verificationMode: 'REAL_GATEWAY',
            capabilities: {
              ...caps,
              liveTradingSupported: true,
              streamingQuotes: true,
              verificationMode: 'REAL_GATEWAY',
              gatewayEndpointConfigured: true,
            },
            accountInfo: {
              accountId: config.accountNumber,
              balance,
              equity,
              margin,
              freeMargin,
              currency: acct.currency || 'USD',
              leverage,
            },
            positions: [],
          },
        };
      } catch (err: any) {
        return {
          success: false,
          error: `OANDA_CONNECTION_FAILED: ${err?.message || 'OANDA API unreachable'}`,
          rejectionCode: 'CONNECTION_FAILED',
          status: {
            id: config.id || `OANDA-${config.accountNumber}`,
            userId: config.userId,
            brokerName: config.brokerName || 'OANDA v20 API',
            accountNumber: maskSensitive(config.accountNumber, 3),
            server: config.server || 'api-fxtrade.oanda.com',
            platform: 'OANDA',
            environment: config.environment || 'demo',
            status: 'ERROR',
            pingMs: 0,
            isVerifiedLive: false,
            verificationMode: 'REAL_GATEWAY',
            capabilities: caps,
            errorMessage: err?.message || 'OANDA unreachable',
          },
        };
      }
    }

    if (ProductionTruthPolicy.isProduction()) {
      return {
        success: false,
        error: 'GATEWAY_NOT_CONFIGURED: Enable OANDA_ENABLE_LIVE=true or supply an authenticated OANDA gateway.',
        rejectionCode: 'GATEWAY_NOT_CONFIGURED',
        status: {
          id: config.id || `OANDA-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || 'OANDA v20 API',
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server || 'api-fxpractice.oanda.com',
          platform: 'OANDA',
          environment: config.environment || 'demo',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'OANDA gateway not enabled in production',
        },
      };
    }

    const isLiveEnv = config.environment === 'live';
    const status: BrokerStatus = {
      id: config.id || `OANDA-${config.accountNumber}`,
      userId: config.userId,
      brokerName: config.brokerName || 'OANDA v20 API',
      accountNumber: maskSensitive(config.accountNumber, 3),
      server: config.server || (isLiveEnv ? 'api-fxtrade.oanda.com' : 'api-fxpractice.oanda.com'),
      platform: 'OANDA',
      environment: isLiveEnv ? 'live' : 'demo',
      status: 'CONNECTED',
      pingMs: 18,
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 50,
      isVerifiedLive: isLiveEnv,
      verificationMode: 'SANDBOX_ADAPTER',
      capabilities: caps,
      accountInfo: {
        accountId: config.accountNumber,
        balance: 100000.0,
        equity: 100000.0,
        margin: 0.0,
        freeMargin: 100000.0,
        currency: 'USD',
        leverage: 50,
      },
      positions: [],
    };

    return { success: true, status };
  }

  public override async getAccount(accountId: string, config?: BrokerCredentials): Promise<BrokerAccountInfo | undefined> {
    if (!config || !getConfiguredGatewayUrl('OANDA', config)) return undefined;
    const token = config.apiToken || config.password;
    if (!token) return undefined;
    try {
      const res = await fetch(`${this.getOandaBaseUrl(config)}/v3/accounts/${encodeURIComponent(accountId)}/summary`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return undefined;
      const data = await res.json();
      const acct = data?.account;
      if (!acct) return undefined;
      const balance = Number(acct.balance ?? 0);
      const equity = Number(acct.NAV ?? balance);
      const margin = Number(acct.marginUsed ?? 0);
      return {
        accountId,
        balance,
        equity,
        margin,
        freeMargin: Number(acct.marginAvailable ?? equity - margin),
        currency: acct.currency || 'USD',
        leverage: acct.marginRate ? Math.round(1 / Number(acct.marginRate)) : 50,
      };
    } catch {
      return undefined;
    }
  }

  public override async getPositions(accountId: string, config?: BrokerCredentials): Promise<BrokerPosition[]> {
    if (!config || !getConfiguredGatewayUrl('OANDA', config)) return [];
    const token = config.apiToken || config.password;
    if (!token) return [];
    try {
      const res = await fetch(`${this.getOandaBaseUrl(config)}/v3/accounts/${encodeURIComponent(accountId)}/openPositions`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const data = await res.json();
      const positions: BrokerPosition[] = [];
      for (const p of data?.positions || []) {
        const sym = String(p.instrument || '').replace('_', '');
        const contractSize = PAIR_CONFIGS[sym]?.contractSize || 100000;
        const longUnits = Number(p.long?.units || 0);
        const shortUnits = Math.abs(Number(p.short?.units || 0));
        if (longUnits > 0) {
          positions.push({
            id: `${sym}-LONG`,
            symbol: sym,
            side: 'BUY',
            lots: parseFloat((longUnits / contractSize).toFixed(2)),
            openPrice: Number(p.long?.averagePrice || 0),
            currentPrice: Number(p.long?.averagePrice || 0),
            floatingPnl: Number(p.long?.unrealizedPL || 0),
          });
        }
        if (shortUnits > 0) {
          positions.push({
            id: `${sym}-SHORT`,
            symbol: sym,
            side: 'SELL',
            lots: parseFloat((shortUnits / contractSize).toFixed(2)),
            openPrice: Number(p.short?.averagePrice || 0),
            currentPrice: Number(p.short?.averagePrice || 0),
            floatingPnl: Number(p.short?.unrealizedPL || 0),
          });
        }
      }
      return positions;
    } catch {
      return [];
    }
  }

  public override async getOrders(accountId: string, config?: BrokerCredentials): Promise<BrokerOrderSummary[]> {
    if (!config || !getConfiguredGatewayUrl('OANDA', config)) return [];
    const token = config.apiToken || config.password;
    if (!token) return [];
    try {
      const res = await fetch(`${this.getOandaBaseUrl(config)}/v3/accounts/${encodeURIComponent(accountId)}/orders?state=ALL&count=50`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.orders || []).map((o: any) => {
        const sym = String(o.instrument || '').replace('_', '');
        const contractSize = PAIR_CONFIGS[sym]?.contractSize || 100000;
        return {
          brokerOrderId: String(o.id),
          clientOrderId: o.clientExtensions?.id,
          symbol: sym,
          side: Number(o.units || 0) >= 0 ? 'BUY' : 'SELL',
          lots: Math.abs(Number(o.units || 0)) / contractSize,
          filledLots: o.state === 'FILLED' ? Math.abs(Number(o.units || 0)) / contractSize : 0,
          fillPrice: o.price ? Number(o.price) : undefined,
          status: o.state === 'FILLED' ? 'FILLED' : o.state === 'CANCELLED' ? 'CANCELLED' : 'ORDER_ACCEPTED',
          timestamp: o.createTime ? Date.parse(o.createTime) : Date.now(),
        };
      });
    } catch {
      return [];
    }
  }

  public override async submitOrder(orderReq: any, config?: BrokerCredentials) {
    if (!config || !getConfiguredGatewayUrl('OANDA', config)) {
      return super.submitOrder(orderReq, config);
    }
    const token = config.apiToken || config.password;
    if (!token) {
      return { success: false, executionStatus: 'REJECTED' as const, error: 'OANDA_TOKEN_MISSING' };
    }
    const sym = String(orderReq.symbol || '').toUpperCase();
    const contractSize = PAIR_CONFIGS[sym]?.contractSize || 100000;
    const unitsNum = Math.round(Number(orderReq.lots || 0) * contractSize) * (orderReq.type === 'SELL' ? -1 : 1);
    const body: any = {
      order: {
        type: 'MARKET',
        instrument: toOandaInstrument(orderReq.symbol),
        units: String(unitsNum),
        timeInForce: 'FOK',
        positionFill: 'DEFAULT',
      },
    };
    if (orderReq.stopLoss && Number(orderReq.stopLoss) > 0) {
      body.order.stopLossOnFill = { price: String(orderReq.stopLoss) };
    }
    if (orderReq.takeProfit && Number(orderReq.takeProfit) > 0) {
      body.order.takeProfitOnFill = { price: String(orderReq.takeProfit) };
    }
    try {
      const res = await fetch(`${this.getOandaBaseUrl(config)}/v3/accounts/${encodeURIComponent(config.accountNumber)}/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          executionStatus: 'REJECTED' as const,
          error: json?.errorMessage || `OANDA_ORDER_HTTP_${res.status}`,
        };
      }
      const fillTx = json?.orderFillTransaction;
      const createTx = json?.orderCreateTransaction;
      if (!fillTx) {
        const cancelTx = json?.orderCancelTransaction;
        return {
          success: false,
          brokerOrderId: createTx?.id,
          executionStatus: (cancelTx ? 'CANCELLED' : 'ORDER_ACCEPTED') as any,
          error: cancelTx?.reason || 'OANDA_ORDER_NOT_FILLED',
        };
      }
      return {
        success: true,
        brokerOrderId: createTx?.id || fillTx.orderID || fillTx.id,
        brokerExecutionId: fillTx.id,
        filledLots: Math.abs(Number(fillTx.units || unitsNum)) / contractSize,
        fillPrice: Number(fillTx.price || orderReq.price),
        executionStatus: 'FILLED' as const,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `OANDA_NETWORK_TIMEOUT: ${err?.message || 'Request interrupted'}`,
      };
    }
  }
}

/**
 * FIX Protocol (Financial Information eXchange 4.4 / 5.0) Adapter
 */
export class FixAdapter extends BaseBrokerAdapter {
  public platform = 'FIX' as const;

  public async testConnection(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const caps = this.getCapabilities(config);
    if (!config.accountNumber || !config.server || (!config.apiToken && !config.password)) {
      return {
        success: false,
        error: 'BROKER_NOT_CONFIGURED: FIX 4.4 requires TargetCompID, SenderCompID/Account, and Host/Port credentials.',
        rejectionCode: 'BROKER_NOT_CONFIGURED',
        status: {
          id: config.id || `FIX-${config.accountNumber || 'UNSET'}`,
          userId: config.userId,
          brokerName: config.brokerName || 'FIX Protocol 4.4 Engine',
          accountNumber: config.accountNumber ? maskSensitive(config.accountNumber, 3) : '',
          server: config.server || '',
          platform: 'FIX',
          environment: config.environment || 'demo',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'BROKER_NOT_CONFIGURED',
        },
      };
    }

    const bridgeUrl = getConfiguredGatewayUrl('FIX', config);
    if (bridgeUrl) {
      return this.testConfiguredHttpBridge(bridgeUrl, config, 'Institutional FIX 4.4 Gateway', 100);
    }

    if (ProductionTruthPolicy.isProduction()) {
      return {
        success: false,
        error: 'GATEWAY_NOT_CONFIGURED: FIX_GATEWAY_URL is not configured in production; refusing simulated broker balance.',
        rejectionCode: 'GATEWAY_NOT_CONFIGURED',
        status: {
          id: config.id || `FIX-${config.accountNumber}`,
          userId: config.userId,
          brokerName: config.brokerName || 'Institutional FIX 4.4 Gateway',
          accountNumber: maskSensitive(config.accountNumber, 3),
          server: config.server,
          platform: 'FIX',
          environment: config.environment || 'live',
          status: 'UNCONFIGURED',
          pingMs: 0,
          isVerifiedLive: false,
          verificationMode: 'UNCONFIGURED',
          capabilities: caps,
          errorMessage: 'FIX_GATEWAY_URL not configured',
        },
      };
    }

    const isLiveEnv = config.environment === 'live';
    const status: BrokerStatus = {
      id: config.id || `FIX-${config.accountNumber}`,
      userId: config.userId,
      brokerName: config.brokerName || 'Institutional FIX 4.4 Gateway',
      accountNumber: maskSensitive(config.accountNumber, 3),
      server: config.server,
      platform: 'FIX',
      environment: isLiveEnv ? 'live' : 'demo',
      status: 'CONNECTED',
      pingMs: 4,
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 100,
      isVerifiedLive: isLiveEnv,
      verificationMode: 'SANDBOX_ADAPTER',
      capabilities: caps,
      accountInfo: {
        accountId: config.accountNumber,
        balance: 100000.0,
        equity: 100000.0,
        margin: 0.0,
        freeMargin: 100000.0,
        currency: 'USD',
        leverage: 100,
      },
      positions: [],
    };

    return { success: true, status };
  }
}

/**
 * Institutional Broker Manager
 * Manages verified broker connections and strict capability reporting.
 */
export class InstitutionalBrokerManager {
  private connections = new Map<string, BrokerStatus>();
  private connectionCredentials = new Map<string, BrokerCredentials>();
  private adapters = new Map<'MT5' | 'cTrader' | 'OANDA' | 'FIX', IBrokerAdapter>();

  constructor() {
    this.adapters.set('MT5', new MT5BridgeAdapter());
    this.adapters.set('cTrader', new CTraderAdapter());
    this.adapters.set('OANDA', new OandaAdapter());
    this.adapters.set('FIX', new FixAdapter());
  }

  public getAdapter(platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX'): IBrokerAdapter | undefined {
    return this.adapters.get(platform);
  }

  public getConnections(userId?: string): BrokerStatus[] {
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction && !userId) {
      return [];
    }
    const all = Array.from(this.connections.values());
    if (!userId) return all;
    return all.filter(c => c.userId === userId);
  }

  public getConnection(id: string, userId?: string): BrokerStatus | undefined {
    const conn = this.connections.get(id);
    if (!conn) return undefined;
    if (userId && conn.userId && conn.userId !== userId) return undefined;
    if (process.env.NODE_ENV === 'production' && !userId) return undefined;
    return conn;
  }

  public hasActiveLiveBroker(userId?: string): boolean {
    for (const conn of this.connections.values()) {
      if (conn.status === 'CONNECTED' && conn.isVerifiedLive) {
        if (!userId) {
          return true;
        }
        if (conn.userId && conn.userId === userId) {
          return true;
        }
      }
    }
    return false;
  }

  public getCapabilitiesSummary(userId?: string) {
    const conns = this.getConnections(userId);
    const active = conns.find(c => c.status === 'CONNECTED');
    if (!active) {
      return {
        connected: false,
        verificationMode: 'UNCONFIGURED' as const,
        liveTradingSupported: false,
        streamingQuotes: false,
        gatewayEndpointConfigured: false,
      };
    }
    return {
      connected: true,
      platform: active.platform,
      brokerName: active.brokerName,
      environment: active.environment,
      verificationMode: active.verificationMode || active.capabilities?.verificationMode || 'SANDBOX_ADAPTER',
      liveTradingSupported: Boolean(active.capabilities?.liveTradingSupported),
      streamingQuotes: Boolean(active.capabilities?.streamingQuotes),
      gatewayEndpointConfigured: Boolean(active.capabilities?.gatewayEndpointConfigured),
    };
  }

  public async connectBroker(config: BrokerCredentials): Promise<{ success: boolean; status: BrokerStatus; error?: string; rejectionCode?: string }> {
    const isProduction = process.env.NODE_ENV === 'production';

    if (isProduction || config.environment === 'live') {
      if (!config.userId || typeof config.userId !== 'string' || config.userId.trim() === '') {
        return {
          success: false,
          error: 'INVALID_BROKER_OWNERSHIP: Live or production broker connection requires an authenticated userId.',
          rejectionCode: 'INVALID_BROKER_OWNERSHIP',
          status: {
            id: config.id || `BRK-INVALID`,
            brokerName: config.brokerName || 'Unknown',
            accountNumber: '',
            server: '',
            platform: config.platform || 'MT5',
            environment: config.environment || 'live',
            status: 'ERROR',
            pingMs: 0,
            isVerifiedLive: false,
            verificationMode: 'UNCONFIGURED',
            errorMessage: 'INVALID_BROKER_OWNERSHIP',
          },
        };
      }

      if (!config.accountNumber || !config.brokerName || !config.environment) {
        return {
          success: false,
          error: 'INVALID_BROKER_PARAMETERS: Missing accountId, brokerName, or environment for broker connection.',
          rejectionCode: 'INVALID_BROKER_PARAMETERS',
          status: {
            id: config.id || `BRK-INVALID`,
            userId: config.userId,
            brokerName: config.brokerName || 'Unknown',
            accountNumber: '',
            server: '',
            platform: config.platform || 'MT5',
            environment: config.environment || 'live',
            status: 'ERROR',
            pingMs: 0,
            isVerifiedLive: false,
            verificationMode: 'UNCONFIGURED',
            errorMessage: 'INVALID_BROKER_PARAMETERS',
          },
        };
      }
    }

    if (!config.accountNumber || (!config.server && config.platform !== 'OANDA' && config.platform !== 'cTrader') || (!config.password && !config.apiToken)) {
      const unconfiguredStatus: BrokerStatus = {
        id: config.id || `BRK-${Date.now()}`,
        userId: config.userId,
        brokerName: config.brokerName || 'Unconfigured Broker',
        accountNumber: config.accountNumber ? maskSensitive(config.accountNumber, 3) : '',
        server: config.server || '',
        platform: config.platform || 'MT5',
        environment: config.environment || 'demo',
        status: 'UNCONFIGURED',
        pingMs: 0,
        isVerifiedLive: false,
        verificationMode: 'UNCONFIGURED',
        errorMessage: 'BROKER_NOT_CONFIGURED',
      };
      return {
        success: false,
        error: 'BROKER_NOT_CONFIGURED: Complete broker credentials required before establishing connection.',
        rejectionCode: 'BROKER_NOT_CONFIGURED',
        status: unconfiguredStatus,
      };
    }

    const adapter = this.adapters.get(config.platform || 'MT5') || this.adapters.get('MT5')!;
    const result = await adapter.testConnection(config);

    if (result.success && result.status) {
      result.status.userId = config.userId;
      if (!result.status.accountInfo) {
        result.status.accountInfo = {
          accountId: config.accountNumber,
          balance: result.status.balance ?? 0,
          equity: result.status.equity ?? 0,
          margin: 0.0,
          freeMargin: result.status.balance ?? 0,
          currency: 'USD',
          leverage: result.status.leverage || 100,
        };
      }
      if (!result.status.positions) {
        result.status.positions = [];
      }
      this.connections.set(result.status.id, result.status);
      this.connectionCredentials.set(result.status.id, { ...config });
      tradingDb.addAuditLog(
        `Broker connected: ${config.brokerName} (${config.platform}) Server ${config.server || 'API'}. Account: ${maskSensitive(config.accountNumber, 3)}. Mode: ${result.status.verificationMode || 'SANDBOX_ADAPTER'}.`,
        'success'
      );
    }

    return result;
  }

  private findConnectionForAccount(accountId: string): BrokerStatus | undefined {
    if (!accountId) return undefined;
    for (const conn of this.connections.values()) {
      if (
        conn.accountNumber === accountId ||
        conn.id === accountId ||
        conn.id === `BRK-${accountId}` ||
        conn.accountInfo?.accountId === accountId ||
        (conn.accountNumber && accountId.startsWith(conn.accountNumber.replace(/\*/g, '')))
      ) {
        return conn;
      }
    }
    return undefined;
  }

  public getAccount(accountId: string): BrokerAccountInfo | undefined {
    return this.findConnectionForAccount(accountId)?.accountInfo;
  }

  public getPositions(accountId: string): BrokerPosition[] {
    return this.findConnectionForAccount(accountId)?.positions || [];
  }

  public async getOrders(accountId: string): Promise<BrokerOrderSummary[]> {
    const conn = this.findConnectionForAccount(accountId);
    if (!conn) return [];
    const adapter = this.adapters.get(conn.platform);
    const creds = this.connectionCredentials.get(conn.id);
    if (!adapter) return [];
    return adapter.getOrders(conn.accountInfo?.accountId || conn.accountNumber, creds);
  }

  public async getExecution(accountId: string, executionId: string): Promise<BrokerExecutionRecord | undefined> {
    const conn = this.findConnectionForAccount(accountId);
    if (!conn) return undefined;
    const adapter = this.adapters.get(conn.platform);
    const creds = this.connectionCredentials.get(conn.id);
    if (!adapter) return undefined;
    return adapter.getExecution(executionId, creds);
  }

  public async executeOrder(orderReq: {
    symbol: string;
    type: 'BUY' | 'SELL';
    lots: number;
    price: number;
    stopLoss?: number;
    takeProfit?: number;
    userId?: string;
  }) {
    const activeConns = Array.from(this.connections.values()).filter(c => {
      if (c.status !== 'CONNECTED') return false;
      if (orderReq.userId) {
        return Boolean(c.userId && c.userId === orderReq.userId);
      }
      return process.env.NODE_ENV !== 'production';
    });
    if (activeConns.length === 0) {
      return { success: false, executionStatus: 'REJECTED' as const, error: 'NO_ACTIVE_BROKER_CONNECTION' };
    }
    const conn = activeConns[0];
    const adapter = this.adapters.get(conn.platform) || this.adapters.get('MT5');
    if (!adapter) {
      return { success: false, executionStatus: 'REJECTED' as const, error: `NO_ADAPTER_FOUND_FOR_PLATFORM: ${conn.platform}` };
    }
    const creds = this.connectionCredentials.get(conn.id);
    return adapter.submitOrder(
      {
        ...orderReq,
        accountId: conn.accountInfo?.accountId || conn.accountNumber,
      },
      creds
    );
  }

  public disconnectBroker(id: string, userId?: string): boolean {
    const existing = this.connections.get(id);
    if (!existing) return false;
    if (userId && existing.userId && existing.userId !== userId) return false;
    if (process.env.NODE_ENV === 'production' && !userId) return false;
    existing.status = 'DISCONNECTED';
    existing.isVerifiedLive = false;
    this.connections.delete(id);
    this.connectionCredentials.delete(id);
    tradingDb.addAuditLog(`Broker disconnected: ${existing.brokerName} (${id})`, 'info');
    return true;
  }
}

export const brokerManager = new InstitutionalBrokerManager();
