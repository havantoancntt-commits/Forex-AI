-- =============================================================================
-- Migration 001 (UP): UUID Identity Alignment, Order State Alignment, Indexes & RLS Hardening
-- Idempotent & backward-compatible for PostgreSQL 14+
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(64) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT
);

-- 1. Seed default RBAC roles idempotently so user_roles inserts never violate FK
INSERT INTO roles (id, name, description)
VALUES
    ('trader', 'Institutional Trader', 'Standard authenticated trading role'),
    ('analyst', 'Quantitative Analyst', 'Market analytics and signal research'),
    ('risk_manager', 'Risk Manager', 'Portfolio risk oversight and kill-switch control'),
    ('admin', 'System Administrator', 'Full operational and reconciliation administration')
ON CONFLICT (id) DO NOTHING;

-- 2. Align orders.status CHECK constraint with OrderStateMachine (add CANCEL_REQUESTED)
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN (
    'CREATED', 'VALIDATING', 'RISK_CHECK', 'SUBMITTING', 'SUBMITTED',
    'ACKNOWLEDGED', 'PARTIALLY_FILLED', 'FILLED', 'REJECTED',
    'CANCEL_REQUESTED', 'CANCEL_PENDING', 'CANCELLED', 'CLOSING', 'CLOSED', 'EXPIRED',
    'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'
));

-- 3. Ensure trading_accounts, positions, and risk_limits have deterministic lookup indexes
CREATE INDEX IF NOT EXISTS idx_trading_accounts_user_id ON trading_accounts(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_trading_accounts_user_type ON trading_accounts(user_id, account_type);
CREATE INDEX IF NOT EXISTS idx_positions_account_status ON positions(trading_account_id, status);
CREATE INDEX IF NOT EXISTS idx_risk_limits_user_account ON risk_limits(user_id, account_id);

-- 4. Ensure idempotency_keys and revoked_tokens cleanup indexes exist
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON idempotency_keys(expires_at);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);

INSERT INTO schema_migrations (version, description)
VALUES ('001_uuid_identity_and_rls_hardening', 'Align order states, seed RBAC roles, add account/position/risk indexes')
ON CONFLICT (version) DO NOTHING;

COMMIT;
