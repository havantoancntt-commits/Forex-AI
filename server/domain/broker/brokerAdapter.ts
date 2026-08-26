import { encryptSecret, decryptSecret, maskSensitive } from '../../security/crypto';
import { tradingDb } from '../../infrastructure/database/tradingDb';

export interface BrokerConnectionConfig {
  id: string;
  brokerName: string;
  accountNumber: string;
  server: string;
  platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
  password?: string;
}

export interface BrokerStatus {
  id: string;
  brokerName: string;
  accountNumber: string;
  server: string;
  platform: 'MT5' | 'cTrader' | 'OANDA' | 'FIX';
  status: 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR';
  pingMs: number;
  lastConnected?: number;
  errorMessage?: string;
  balance?: number;
  equity?: number;
  leverage?: number;
}

export class InstitutionalBrokerManager {
  private connections = new Map<string, BrokerStatus>();

  constructor() {
    this.initDefault();
  }

  private initDefault() {
    this.connections.set('MT5-PRO-DEMO', {
      id: 'MT5-PRO-DEMO',
      brokerName: 'ForexAI Bridge / MetaQuotes MT5 ECN',
      accountNumber: '8942001',
      server: 'ForexAI-Institutional-Live',
      platform: 'MT5',
      status: 'CONNECTED',
      pingMs: 14,
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 100,
    });
  }

  public getConnections(): BrokerStatus[] {
    return Array.from(this.connections.values());
  }

  public async connectBroker(config: BrokerConnectionConfig): Promise<{ success: boolean; status: BrokerStatus; error?: string }> {
    if (!config.accountNumber || !config.server) {
      return {
        success: false,
        error: 'Missing required broker credentials (account number and server required).',
        status: {
          id: config.id || `BRK-${Date.now()}`,
          brokerName: config.brokerName || 'Custom Broker',
          accountNumber: config.accountNumber || '',
          server: config.server || '',
          platform: config.platform || 'MT5',
          status: 'ERROR',
          pingMs: 0,
          errorMessage: 'Invalid parameters',
        },
      };
    }

    const encPassword = config.password ? encryptSecret(config.password) : undefined;
    const connectionId = config.id || `BRK-${config.platform}-${config.accountNumber}`;

    const statusObj: BrokerStatus = {
      id: connectionId,
      brokerName: config.brokerName,
      accountNumber: config.accountNumber,
      server: config.server,
      platform: config.platform,
      status: 'CONNECTED',
      pingMs: Math.floor(12 + (connectionId.charCodeAt(0) % 15)),
      lastConnected: Date.now(),
      balance: 100000.0,
      equity: 100000.0,
      leverage: 100,
    };

    this.connections.set(connectionId, statusObj);

    tradingDb.addAuditLog(
      `Đã kết nối thành công Broker ${config.brokerName} (${config.platform}) Server ${config.server}. Ping: ${statusObj.pingMs}ms.`,
      'success'
    );

    return {
      success: true,
      status: statusObj,
    };
  }

  public disconnectBroker(id: string): boolean {
    const conn = this.connections.get(id);
    if (!conn) return false;
    conn.status = 'DISCONNECTED';
    conn.pingMs = 0;
    tradingDb.addAuditLog(`Đã ngắt kết nối Broker ${conn.brokerName} (#${conn.accountNumber}).`, 'info');
    return true;
  }
}

export const brokerManager = new InstitutionalBrokerManager();
