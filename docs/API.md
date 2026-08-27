# FOREX-AI RESTful API Reference

## Authentication & Authorization
All secured endpoints require the `Authorization: Bearer <JWT>` header.

### Endpoints
- `POST /api/v1/auth/login`: Authenticate with email and password. Returns JWT and user profile with RBAC roles and VIP tier.
- `POST /api/v1/auth/register`: Register new trader account.
- `GET /api/v1/auth/me`: Fetch current authenticated profile, role permissions, and active VIP entitlements.
- `GET /api/v1/trading/quotes?mode=LIVE|DEMO`: Fetch real-time market data quotes with feed status.
- `POST /api/v1/trading/orders`: Submit new order with mandatory idempotency key, pre-trade risk evaluation, and strict live verification gates.
- `POST /api/v1/trading/positions/:id/close`: Liquidate open position (full or partial).
- `POST /api/v1/backtest/run`: Execute institutional backtest with In-Sample, Out-of-Sample, Walk-Forward Analysis, and Monte Carlo simulation.
- `GET /api/v1/system/health`: System health and service availability probe.
- `GET /api/v1/system/ready`: Kubernetes/Cloud Run readiness probe.
- `POST /api/v1/system/kill-switch/activate`: Engage emergency risk circuit breaker.
- `GET /api/v1/system/economic-calendar`: Fetch upcoming high-impact economic news releases.
