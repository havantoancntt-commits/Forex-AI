# FOREX-AI Database Architecture & Schema Specification

## 1. Relational Engine (PostgreSQL 14+)
The authoritative schema (`/server/infrastructure/database/schema.sql`) implements 3NF normalization, UUID primary keys, strict `CHECK` constraints, foreign key relationships, and PostgreSQL Row-Level Security (RLS).

### Core Tables Overview
- `users`: Core authentication (`uuid_generate_v4()` primary key, `email`, `password_hash` encoded as `<saltHex>:<scryptHashHex>` via `encodeStoredPasswordHash`).
- `profiles`: User preferences, timezone, phone, language.
- `roles`, `permissions`, `role_permissions`, `user_roles`: Role-Based Access Control (RBAC).
- `plans`, `subscriptions`, `entitlements`, `usage_limits`: Subscription tier enforcement (`FREE`, `VIP_TIER_1`, `VIP_TIER_2`, `INSTITUTIONAL`).
- `broker_connections`: Tenant-scoped broker credentials (`MT5`, `cTrader`, `OANDA`, `FIX`) with environment separation.
- `trading_accounts`, `equity_snapshots`: Authoritative account balance, equity, leverage, free margin, and equity snapshots.
- `orders`, `order_events`: Order state machine (`PENDING_RISK`, `RISK_APPROVED`, `RISK_REJECTED`, `SUBMITTED_TO_BROKER`, `CANCEL_REQUESTED`, `PENDING_RECONCILIATION`, `PARTIALLY_FILLED`, `FILLED`, `REJECTED`, `CANCELLED`, `FAILED`) with idempotency keys.
- `positions`, `trades`: Open positions (including `trading_account_id` UUID FK) and closed trade journal entries.
- `risk_limits`, `kill_switch_events`: User and system-wide risk circuit breakers.
- `payment_orders`: Crypto/blockchain webhook reconciliation records with idempotent transaction tracking.
- `audit_logs`: Immutable security and execution event logs.

---

## 2. Incremental Migrations

Located in `/server/infrastructure/database/migrations/`:

- **Apply migration 001 (Forward)**:
  ```bash
  psql "$DATABASE_URL" -f server/infrastructure/database/migrations/001_uuid_identity_and_rls_hardening.up.sql
  ```
  - Ensures `schema_migrations` tracking table (`v001_uuid_identity_rls_hardening`)
  - Aligns `orders.status` CHECK constraint to include `'CANCEL_REQUESTED'`
  - Adds unique partial/composite indexes for active account resolution and order/journal queries
  - Reinforces RLS policies across tenant-scoped tables

- **Rollback migration 001 (Reverse)**:
  ```bash
  psql "$DATABASE_URL" -f server/infrastructure/database/migrations/001_uuid_identity_and_rls_hardening.down.sql
  ```

---

## 3. Row-Level Security (RLS) & UUID Safety
1. Every tenant-isolated query/mutation executes inside `postgresBridge.withUserTransaction(userId, ...)`, binding:
   ```sql
   SELECT set_config('app.current_user_id', $1, true);
   ```
2. Repository lookups guard UUID columns (`UUID_REGEX`) before querying PostgreSQL so legacy non-UUID strings (`ACC-LOCAL-TEST`, `USR-DEMO-001`) fail closed or resolve deterministically without triggering PostgreSQL `22P02 invalid input syntax for type uuid` crashes.
3. Unconfigured/disconnected PostgreSQL in `NODE_ENV=production` triggers `DATABASE_UNAVAILABLE` fail-closed responses rather than silent in-memory fallback.
