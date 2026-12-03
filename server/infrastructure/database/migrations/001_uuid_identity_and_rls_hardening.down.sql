-- =============================================================================
-- Migration 001 (DOWN): Rollback indexes and state constraint extension safely
-- =============================================================================

BEGIN;

DROP INDEX IF EXISTS idx_risk_limits_user_account;
DROP INDEX IF EXISTS idx_positions_account_status;
DROP INDEX IF EXISTS idx_trading_accounts_user_type;
DROP INDEX IF EXISTS idx_trading_accounts_user_id;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN (
    'CREATED', 'VALIDATING', 'RISK_CHECK', 'SUBMITTING', 'SUBMITTED',
    'ACKNOWLEDGED', 'PARTIALLY_FILLED', 'FILLED', 'REJECTED',
    'CANCEL_PENDING', 'CANCELLED', 'CLOSING', 'CLOSED', 'EXPIRED',
    'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'
));

DELETE FROM schema_migrations WHERE version = '001_uuid_identity_and_rls_hardening';

COMMIT;
