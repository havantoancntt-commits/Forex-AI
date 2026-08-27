# FOREX-AI Database Architecture & Schema Specification

## 1. Relational Engine (PostgreSQL 14+)
The database schema (`/server/infrastructure/database/schema.sql`) implements strict 3NF normalization, foreign key constraints with cascade/null actions, and Row-Level Security (RLS).

### Tables Overview
- `users`: Core authentication, verification, and credentials.
- `profiles`: User preferences, timezone, phone, language.
- `roles`, `permissions`, `role_permissions`, `user_roles`: Fine-grained Role-Based Access Control (RBAC).
- `plans`, `subscriptions`, `entitlements`, `usage_limits`: Tiered subscription enforcement (`FREE`, `VIP_TIER_1`, `VIP_TIER_2`, `INSTITUTIONAL`).
- `broker_connections`: Encrypted broker credentials (MT5, cTrader, OANDA, FIX) with connection status.
- `trading_accounts`, `equity_snapshots`: Account balance, equity, leverage, free margin, and high-frequency equity curves.
- `orders`, `order_events`: Order state machine audit trail with idempotency keys.
- `positions`, `trades`: Open positions, historical closed trades with PnL, pip metrics, and AI trade grading.
- `risk_limits`, `kill_switch_events`: User and system-wide circuit breakers.
- `payment_orders`: Crypto/blockchain webhook reconciliation records with idempotent tx tracking.
- `audit_logs`: Immutable security event logs.

## 2. Row Level Security (RLS)
Every multi-tenant table restricts access to the authenticated user via `user_id = current_setting('app.current_user_id')::uuid`.
