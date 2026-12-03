-- =============================================================================
-- FOREX-AI INSTITUTIONAL RELATIONAL DATABASE SCHEMA (PostgreSQL 14+)
-- Strict UUIDv4 Primary Keys, Foreign Keys, Check Constraints & RLS Policies
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS & IDENTITY
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_email_verified BOOLEAN NOT NULL DEFAULT false,
    two_factor_enabled BOOLEAN NOT NULL DEFAULT false,
    two_factor_secret VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_url TEXT,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    preferred_language VARCHAR(8) NOT NULL DEFAULT 'vi',
    phone_number VARCHAR(32),
    country_code VARCHAR(8),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ROLES, PERMISSIONS & RBAC
CREATE TABLE IF NOT EXISTS roles (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
    id VARCHAR(128) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    module VARCHAR(64) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id VARCHAR(64) REFERENCES roles(id) ON DELETE CASCADE,
    permission_id VARCHAR(128) REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_id VARCHAR(64) REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

-- 3. SUBSCRIPTIONS, PLANS & ENTITLEMENTS (ROLE != SUBSCRIPTION != PERMISSION)
CREATE TABLE IF NOT EXISTS plans (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    tier VARCHAR(32) NOT NULL CHECK (tier IN ('FREE', 'VIP_TIER_1', 'VIP_TIER_2', 'INSTITUTIONAL')),
    price_usd NUMERIC(12, 2) NOT NULL,
    billing_period VARCHAR(32) NOT NULL CHECK (billing_period IN ('MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME')),
    max_active_strategies INT NOT NULL DEFAULT 1,
    max_live_accounts INT NOT NULL DEFAULT 1,
    ai_copilot_requests_per_day INT NOT NULL DEFAULT 20,
    has_custom_quant_engine BOOLEAN NOT NULL DEFAULT false,
    has_dedicated_fix_gateway BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id VARCHAR(64) NOT NULL REFERENCES plans(id),
    status VARCHAR(32) NOT NULL CHECK (status IN ('ACTIVE', 'PENDING', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end TIMESTAMPTZ NOT NULL,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
    payment_method VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS entitlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_key VARCHAR(128) NOT NULL,
    is_granted BOOLEAN NOT NULL DEFAULT true,
    granted_reason VARCHAR(255),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, feature_key)
);

CREATE TABLE IF NOT EXISTS usage_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    metric_name VARCHAR(64) NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    used_count INT NOT NULL DEFAULT 0,
    max_limit INT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, metric_name, period_start)
);

-- 4. BROKER ACCOUNTS & CREDENTIALS
CREATE TABLE IF NOT EXISTS broker_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    broker_name VARCHAR(128) NOT NULL,
    account_number VARCHAR(128) NOT NULL,
    server_address VARCHAR(255) NOT NULL,
    platform VARCHAR(32) NOT NULL CHECK (platform IN ('MT5', 'cTrader', 'OANDA', 'FIX')),
    encrypted_credentials TEXT NOT NULL,
    environment VARCHAR(16) NOT NULL CHECK (environment IN ('DEMO', 'LIVE')),
    status VARCHAR(32) NOT NULL DEFAULT 'UNCONFIGURED' CHECK (status IN ('CONNECTED', 'DISCONNECTED', 'CONNECTING', 'ERROR', 'UNCONFIGURED')),
    is_verified_live BOOLEAN NOT NULL DEFAULT false,
    last_ping_ms INT,
    last_connected_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TRADING ACCOUNTS & BALANCE SNAPSHOTS
CREATE TABLE IF NOT EXISTS trading_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    broker_connection_id UUID REFERENCES broker_connections(id) ON DELETE SET NULL,
    account_type VARCHAR(16) NOT NULL CHECK (account_type IN ('PAPER', 'DEMO', 'LIVE')),
    currency VARCHAR(8) NOT NULL DEFAULT 'USD',
    balance NUMERIC(18, 2) NOT NULL DEFAULT 100000.00,
    equity NUMERIC(18, 2) NOT NULL DEFAULT 100000.00,
    margin NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
    free_margin NUMERIC(18, 2) NOT NULL DEFAULT 100000.00,
    margin_level_percent NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    leverage INT NOT NULL DEFAULT 100,
    max_drawdown_percent NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    daily_pnl NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS equity_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trading_account_id UUID NOT NULL REFERENCES trading_accounts(id) ON DELETE CASCADE,
    balance NUMERIC(18, 2) NOT NULL,
    equity NUMERIC(18, 2) NOT NULL,
    margin NUMERIC(18, 2) NOT NULL,
    floating_pnl NUMERIC(18, 2) NOT NULL,
    drawdown_percent NUMERIC(6, 2) NOT NULL,
    snapshot_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ORDERS, EXECUTIONS, POSITIONS & TRADES
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(128) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trading_account_id UUID NOT NULL REFERENCES trading_accounts(id) ON DELETE CASCADE,
    symbol VARCHAR(32) NOT NULL,
    side VARCHAR(8) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    order_type VARCHAR(16) NOT NULL CHECK (order_type IN ('MARKET', 'LIMIT', 'STOP')),
    lots NUMERIC(10, 2) NOT NULL CHECK (lots > 0),
    requested_price NUMERIC(18, 5),
    stop_loss NUMERIC(18, 5),
    take_profit NUMERIC(18, 5),
    status VARCHAR(32) NOT NULL CHECK (status IN (
        'CREATED', 'VALIDATING', 'RISK_CHECK', 'SUBMITTING', 'SUBMITTED',
        'ACKNOWLEDGED', 'PARTIALLY_FILLED', 'FILLED', 'REJECTED',
        'CANCEL_REQUESTED', 'CANCEL_PENDING', 'CANCELLED', 'CLOSING', 'CLOSED', 'EXPIRED',
        'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'
    )),
    rejection_code VARCHAR(64),
    rejection_reason TEXT,
    broker_order_id VARCHAR(128),
    execution_price NUMERIC(18, 5),
    filled_lots NUMERIC(10, 2) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    event_type VARCHAR(64) NOT NULL,
    from_status VARCHAR(32),
    to_status VARCHAR(32) NOT NULL,
    payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS positions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trading_account_id UUID NOT NULL REFERENCES trading_accounts(id) ON DELETE CASCADE,
    order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    symbol VARCHAR(32) NOT NULL,
    side VARCHAR(8) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    lots NUMERIC(10, 2) NOT NULL,
    open_price NUMERIC(18, 5) NOT NULL,
    current_price NUMERIC(18, 5) NOT NULL,
    stop_loss NUMERIC(18, 5) DEFAULT 0,
    take_profit NUMERIC(18, 5) DEFAULT 0,
    take_profit_2 NUMERIC(18, 5),
    take_profit_3 NUMERIC(18, 5),
    trailing_stop_active BOOLEAN NOT NULL DEFAULT false,
    trailing_stop_pips NUMERIC(8, 2) DEFAULT 15,
    is_break_even BOOLEAN NOT NULL DEFAULT false,
    floating_pnl NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
    pnl_pips NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    commission NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    swap NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIALLY_CLOSED', 'CLOSED')),
    strategy_name VARCHAR(128),
    signal_id VARCHAR(128),
    open_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trading_account_id UUID NOT NULL REFERENCES trading_accounts(id) ON DELETE CASCADE,
    position_id UUID REFERENCES positions(id) ON DELETE SET NULL,
    symbol VARCHAR(32) NOT NULL,
    side VARCHAR(8) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    lots NUMERIC(10, 2) NOT NULL,
    entry_price NUMERIC(18, 5) NOT NULL,
    exit_price NUMERIC(18, 5) NOT NULL,
    stop_loss NUMERIC(18, 5),
    take_profit NUMERIC(18, 5),
    gross_pnl NUMERIC(18, 2) NOT NULL,
    commission NUMERIC(12, 2) NOT NULL,
    swap NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    net_pnl NUMERIC(18, 2) NOT NULL,
    pnl_pips NUMERIC(10, 2) NOT NULL,
    pnl_percent NUMERIC(8, 2) NOT NULL,
    r_multiple NUMERIC(8, 2) NOT NULL,
    duration_ms BIGINT NOT NULL,
    exit_reason VARCHAR(128) NOT NULL,
    strategy_name VARCHAR(128),
    market_regime VARCHAR(128),
    ai_score INT,
    open_time TIMESTAMPTZ NOT NULL,
    close_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. RISK LIMITS & PER-ACCOUNT RISK POLICIES
CREATE TABLE IF NOT EXISTS risk_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_id UUID REFERENCES trading_accounts(id) ON DELETE CASCADE,
    max_risk_per_trade_percent NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
    max_daily_loss_percent NUMERIC(5, 2) NOT NULL DEFAULT 3.00,
    max_total_drawdown_percent NUMERIC(5, 2) NOT NULL DEFAULT 6.00,
    max_open_positions INT NOT NULL DEFAULT 5,
    max_leverage INT NOT NULL DEFAULT 100,
    max_correlated_exposure_percent NUMERIC(5, 2) DEFAULT 10.00,
    max_spread_pips NUMERIC(6, 2) DEFAULT 4.00,
    max_slippage_pips NUMERIC(6, 2) DEFAULT 1.00,
    hard_stop_loss_required BOOLEAN NOT NULL DEFAULT true,
    enforce_risk_reward_minimum NUMERIC(4, 2) NOT NULL DEFAULT 1.50,
    weekend_trading_allowed BOOLEAN NOT NULL DEFAULT false,
    news_blackout_minutes INT NOT NULL DEFAULT 15,
    trading_sessions JSONB DEFAULT '{"asian": true, "london": true, "newYork": true}',
    symbol_restrictions JSONB DEFAULT '[]',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7b. PERSISTENT IDEMPOTENCY KEYS TABLE
CREATE TABLE IF NOT EXISTS idempotency_keys (
    key VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(128),
    account_id VARCHAR(128),
    operation VARCHAR(64) NOT NULL,
    request_hash VARCHAR(128),
    status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'SUCCEEDED', 'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION')),
    response JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON idempotency_keys(expires_at);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user ON idempotency_keys(user_id, operation);

-- 7c. DURABLE EXECUTION ATTEMPTS FOR BROKER RECONCILIATION
CREATE TABLE IF NOT EXISTS execution_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    idempotency_key VARCHAR(128) NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    account_id VARCHAR(128) NOT NULL,
    symbol VARCHAR(32) NOT NULL,
    side VARCHAR(8) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    lots NUMERIC(10, 2) NOT NULL,
    status VARCHAR(32) NOT NULL CHECK (status IN ('INITIATED', 'SUBMITTING', 'ACKNOWLEDGED', 'FILLED', 'REJECTED', 'UNKNOWN', 'PENDING_RECONCILIATION', 'FAILED')),
    broker_order_id VARCHAR(128),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_execution_attempts_order ON execution_attempts(order_id);
CREATE INDEX IF NOT EXISTS idx_execution_attempts_status ON execution_attempts(status);

CREATE TABLE IF NOT EXISTS kill_switch_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope VARCHAR(32) NOT NULL CHECK (scope IN ('GLOBAL', 'USER', 'ACCOUNT', 'STRATEGY', 'SYMBOL')),
    target_id VARCHAR(128) NOT NULL,
    triggered_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reason VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    orders_cancelled_count INT NOT NULL DEFAULT 0,
    positions_closed_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deactivated_at TIMESTAMPTZ
);

-- 8. PAYMENTS & WEBHOOK RECONCILIATION
CREATE TABLE IF NOT EXISTS payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id VARCHAR(64) NOT NULL REFERENCES plans(id),
    amount_usd NUMERIC(12, 2) NOT NULL,
    amount_crypto NUMERIC(24, 8),
    crypto_currency VARCHAR(16),
    recipient_address VARCHAR(255),
    network VARCHAR(32),
    status VARCHAR(32) NOT NULL CHECK (status IN (
        'CREATED', 'PENDING', 'DETECTED', 'VERIFYING', 'CONFIRMED', 'REJECTED', 'EXPIRED', 'REFUNDED'
    )),
    tx_hash VARCHAR(255) UNIQUE,
    block_confirmations INT DEFAULT 0,
    required_confirmations INT DEFAULT 12,
    idempotency_key VARCHAR(128) UNIQUE NOT NULL,
    webhook_nonce VARCHAR(128),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ
);

-- 9. AUDIT LOGS & OBSERVABILITY
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(128) NOT NULL,
    target_type VARCHAR(64) NOT NULL,
    target_id VARCHAR(128),
    level VARCHAR(16) NOT NULL DEFAULT 'INFO' CHECK (level IN ('INFO', 'WARNING', 'ERROR', 'CRITICAL')),
    ip_address VARCHAR(64),
    user_agent TEXT,
    request_id VARCHAR(128),
    payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. INDEXES FOR HIGH-THROUGHPUT QUERIES
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_trading_accounts_user_id ON trading_accounts(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_trading_accounts_user_type ON trading_accounts(user_id, account_type);
CREATE INDEX IF NOT EXISTS idx_orders_user_status ON orders(user_id, status);
CREATE INDEX IF NOT EXISTS idx_positions_user_status ON positions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_positions_account_status ON positions(trading_account_id, status);
CREATE INDEX IF NOT EXISTS idx_trades_user_time ON trades(user_id, close_time DESC);
CREATE INDEX IF NOT EXISTS idx_risk_limits_user_account ON risk_limits(user_id, account_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_time ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_equity_snapshots_account ON equity_snapshots(trading_account_id, snapshot_time DESC);

-- 10b. REVOKED TOKENS (PERSISTENT JWT BLACKLIST)
CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(128),
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    reason VARCHAR(255)
);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_user ON revoked_tokens(user_id);

-- 11. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE broker_connections ENABLE ROW LEVEL SECURITY;

-- Dynamic RLS Policies based on session user context (app.current_user_id)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_profiles') THEN
        CREATE POLICY user_isolation_profiles ON profiles FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_trading_accounts') THEN
        CREATE POLICY user_isolation_trading_accounts ON trading_accounts FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_orders') THEN
        CREATE POLICY user_isolation_orders ON orders FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_positions') THEN
        CREATE POLICY user_isolation_positions ON positions FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_trades') THEN
        CREATE POLICY user_isolation_trades ON trades FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_risk_limits') THEN
        CREATE POLICY user_isolation_risk_limits ON risk_limits FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_payment_orders') THEN
        CREATE POLICY user_isolation_payment_orders ON payment_orders FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'user_isolation_broker_connections') THEN
        CREATE POLICY user_isolation_broker_connections ON broker_connections FOR ALL USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    END IF;
END $$;
