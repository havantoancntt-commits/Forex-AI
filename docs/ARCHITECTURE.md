# FOREX-AI Enterprise Architecture Specification

## 1. System Overview
FOREX-AI is an institutional-grade, multi-tier quantitative algorithmic trading platform engineered for high-concurrency Forex, Gold (XAUUSD), and Crypto trade execution.

```
[ Institutional Frontend (React / Tailwind / Lucide / Motion) ]
                         │
                    HTTPS / WSS
                         │
     [ Express Server API & Security Gateway ]
     ├─ Rate Limiter & Helmet Headers
     ├─ JWT Authentication & Dynamic RBAC
     ├─ VIP Plan & Entitlement Interceptor
     └─ Request Tracing & Audit Logging
                         │
   ┌─────────────────────┼─────────────────────┐
   │                     │                     │
[ Domain Services ]   [ Core Quant ]    [ Risk Engine ]
├─ Market Feed        ├─ Indicators     ├─ Kill Switch
├─ Order Service      ├─ SMC Structure  ├─ SL/TP Gate
├─ Currency Conv      ├─ Backtesting    ├─ News Blackout
└─ Broker Manager     └─ AI Advisor     └─ Margin / DD
                         │
    [ Storage & Persistence Layer ]
    ├─ PostgreSQL 14+ Relational Engine (RLS)
    └─ Atomic Failover JSON Sync Store
```

## 2. Core Domains & Separation of Concerns
1. **Security & Identity (`/server/security/`, `/server/middleware/`)**:
   - Argon2id/PBKDF2 cryptographic hashing.
   - JWT stateless verification with role, VIP tier, and expiration.
   - Strict Content-Security-Policy, HSTS, X-Frame-Options.
2. **Market Data Authority (`/server/domain/market/`)**:
   - `InstitutionalMarketDataProvider`: Strict segregation between `LIVE` and `DEMO` data feeds.
   - No synthetic or pseudo-random feeds allowed in `LIVE` mode.
   - `CurrencyConversionService`: Multi-currency quote-to-account conversion.
   - `TechnicalIndicatorEngine`: Pure deterministic mathematical indicator library.
   - `MarketStructureEngine`: Smart Money Concepts (BOS, CHOCH, FVG, OB).
3. **Risk Management (`/server/domain/risk/`)**:
   - Pre-trade gatekeeper blocking violations of Max Drawdown, Daily Loss, Risk-Reward ratio, High-Impact News Blackout, and active Kill Switches.
4. **Order Execution (`/server/domain/trading/`)**:
   - Finite State Machine (`CREATED` -> `VALIDATING` -> `RISK_CHECK` -> `SUBMITTED` -> `FILLED` -> `CLOSED`).
   - Idempotency key tracking preventing duplicate executions.
5. **Backtesting (`/server/domain/backtest/`)**:
   - In-Sample (IS) vs. Out-of-Sample (OOS) evaluation.
   - Walk-Forward Analysis (WFA) with walk-forward efficiency metrics.
   - 500-permutation Monte Carlo simulation with 95% confidence intervals.
