/**
 * ProductionTruthPolicy
 * Central authoritative policy enforcing financial safety, fail-closed semantics,
 * and zero tolerance for mock/fake state in production environments.
 */

export interface FinancialContext {
  userId?: string;
  accountId?: string;
  brokerId?: string;
  symbol?: string;
  isLiveOrder?: boolean;
  hasAuthoritativeDb?: boolean;
}

export class ProductionTruthPolicy {
  public static isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  }

  /**
   * Validate that identity is not using hard-coded or generic fallbacks
   */
  public static assertAuthoritativeIdentity(userId?: string, accountId?: string, forceStrict: boolean = false): void {
    if (!userId || typeof userId !== 'string' || userId.trim() === '') {
      throw new Error('FAIL_CLOSED: AUTHENTICATION_REQUIRED - Missing authenticated user identity for financial operation.');
    }

    if (this.isProduction() || forceStrict) {
      const bannedUserIdentities = ['USR-DEFAULT-TRADER', 'USR-DEMO-001', 'DEFAULT', 'USR-DEFAULT', 'ADMIN'];
      if (bannedUserIdentities.includes(userId.toUpperCase().trim())) {
        throw new Error(`FAIL_CLOSED: UNAUTHENTICATED_OR_DEFAULT_IDENTITY_PROHIBITED - Default/placeholder user identity '${userId}' is strictly forbidden in production.`);
      }

      if (accountId) {
        const bannedAccountIdentities = ['ACC-DEFAULT', 'ACC-DEMO-001', 'DEFAULT', 'ACC-DEFAULT-001'];
        if (bannedAccountIdentities.includes(accountId.toUpperCase().trim())) {
          throw new Error(`FAIL_CLOSED: UNAUTHENTICATED_OR_DEFAULT_IDENTITY_PROHIBITED - Default/placeholder account identity '${accountId}' is strictly forbidden in production.`);
        }
      }
    }
  }

  /**
   * Validate that database persistence is authoritative in production
   */
  public static assertAuthoritativePersistence(isPostgresActive: boolean, forceStrict: boolean = false): void {
    if ((this.isProduction() || forceStrict) && !isPostgresActive) {
      throw new Error('FAIL_CLOSED: DATABASE_UNAVAILABLE - Authoritative PostgreSQL database is required for production financial state.');
    }
  }

  /**
   * Validate broker status does not contain fabricated connectivity in production
   */
  public static enforceBrokerTruth(brokerStatus: {
    status: string;
    isVerifiedLive?: boolean;
    server?: string;
    accountNumber?: string;
    environment?: string;
  }, forceStrict: boolean = false): void {
    if (this.isProduction() || forceStrict) {
      if (brokerStatus.status === 'CONNECTED' && (!brokerStatus.server || !brokerStatus.accountNumber)) {
        throw new Error('FAIL_CLOSED: Incomplete broker connection cannot be marked as CONNECTED in production.');
      }
      if (brokerStatus.isVerifiedLive && brokerStatus.environment === 'demo') {
        throw new Error('FAIL_CLOSED: Demo environment cannot be marked as verified live in production.');
      }
    }
  }

  /**
   * Validate that a broker state object contains realistic and authoritative connection metrics
   */
  public static assertAuthoritativeBrokerState(brokerState: any, forceStrict: boolean = false): void {
    if (!brokerState) {
      throw new Error('FAIL_CLOSED: Missing broker state object.');
    }

    if (this.isProduction() || forceStrict) {
      if (brokerState.status === 'CONNECTED' && (brokerState.pingMs === 0 || brokerState.pingMs === undefined)) {
        throw new Error('FAIL_CLOSED: FAKE_METRIC_DETECTED - Active broker connection cannot have 0ms artificial ping.');
      }
      if (brokerState.status === 'CONNECTED' && (!brokerState.accountInfo || !brokerState.accountInfo.accountNumber)) {
        throw new Error('FAIL_CLOSED: Broker account info missing for connected broker.');
      }
    }
  }

  /**
   * Validate that market data quote is authoritative and fresh
   */
  public static assertAuthoritativeMarketData(quote: {
    bid: number;
    ask: number;
    timestamp: number;
    isStale?: boolean;
    source?: string;
    environment?: string;
  }): void {
    if (!quote || quote.bid <= 0 || quote.ask <= 0 || quote.ask < quote.bid) {
      throw new Error('FAIL_CLOSED: Invalid market data prices (bid/ask anomaly).');
    }

    if (quote.isStale) {
      throw new Error('FAIL_CLOSED: Stale market data feed. Live execution locked.');
    }

    if (this.isProduction()) {
      const maxAgeMs = 10000; // 10s max staleness in production
      if (Date.now() - quote.timestamp > maxAgeMs) {
        throw new Error('FAIL_CLOSED: Market quote expired (>10s). Order execution rejected.');
      }
      if (quote.environment === 'demo' && quote.source === 'mock') {
        throw new Error('FAIL_CLOSED: Simulated mock feed is forbidden for production live execution.');
      }
    }
  }

  /**
   * Validate that live order execution possesses valid broker confirmation
   */
  public static assertLiveExecutionEvidence(evidence: {
    brokerOrderId?: string;
    brokerExecutionId?: string;
    actualFillPrice?: number;
    filledLots?: number;
  }, forceStrict: boolean = false): void {
    if (this.isProduction() || forceStrict) {
      if (!evidence.brokerOrderId || !evidence.brokerExecutionId) {
        throw new Error('FAIL_CLOSED: BROKER_FILL_TICKET_MISSING - Live order cannot transition to FILLED without verified broker evidence.');
      }
      if (!evidence.actualFillPrice || evidence.actualFillPrice <= 0) {
        throw new Error('FAIL_CLOSED: Live order fill requires authoritative fill price from broker.');
      }
      if (!evidence.filledLots || evidence.filledLots <= 0) {
        throw new Error('FAIL_CLOSED: Live order fill requires non-zero filled lots from broker.');
      }
    }
  }
}
