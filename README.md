# 🏛️ ForexAI Quantum Terminal — Institutional AI Trading Platform

[![CI/CD Pipeline](https://img.shields.io/badge/CI%2FCD-Passing-brightgreen)](https://github.com/havantoancntt-commits/Forex-AI)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8.2-blue)](https://www.typescriptlang.org/)
[![Security Grade](https://img.shields.io/badge/Security-AAA%2B%20Zero--Trust-gold)](docs/SECURITY.md)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%2014%2B%20RLS-336791)](docs/DATABASE.md)
[![License](https://img.shields.io/badge/License-Proprietary%20Enterprise-black)]()

**ForexAI** is an institutional-grade, multi-user, multi-account, and multi-broker algorithmic trading platform. It bridges high-throughput quantitative execution, Smart Money Concepts (SMC), Gemini AI-powered macro and market regime synthesis, real-time risk controls, and automated multi-chain Web3 USDT subscription settlement.

---

## 🌟 Core Architecture & Pillars

```
                     ┌──────────────────────────────────────────────┐
                     │   Institutional UI / Mobile-First Terminal   │
                     └──────────────────────┬───────────────────────┘
                                            │ HTTPS / WebSockets
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        Enterprise API Gateway & Security Filter                        │
│   • Rate Limiting    • Helmet & HSTS    • JWT & Session RBAC    • Audit Trail RequestId│
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │
        ┌───────────────────────────────────┼───────────────────────────────────┐
        ▼                                   ▼                                   ▼
┌───────────────────────┐       ┌───────────────────────┐       ┌───────────────────────┐
│   Order Execution     │       │   Risk Engine Gate    │       │   Market Data Feed    │
│ • 10-State Machine    │       │ • Pre-Trade Limits    │       │ • ECN Level-2 DOM     │
│ • Idempotency Keys    │       │ • Drawdown / Loss Cap │       │ • Segregated Feeds    │
│ • Slippage Control    │       │ • News Blackout Gate  │       │ • Liquidity Analysis  │
│ • Multi-Broker Adapt  │       │ • Emergency Kill-Stop │       │ • Multi-Currency Conv │
└───────────┬───────────┘       └───────────┬───────────┘       └───────────┬───────────┘
            │                               │                               │
            └───────────────────────────────┼───────────────────────────────┘
                                            │
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          Persistence & Institutional Vault                             │
│   • PostgreSQL 14+ Relational Engine with Row-Level Security (RLS)                     │
│   • AES-256-GCM / PBKDF2-100k Encrypted Broker Credentials & Snapshot Recovery         │
│   • Server-Authoritative Blockchain Payment Reconciliation (BEP20 / TRC20 / ERC20)     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🔑 Key Capabilities

1. **Zero-Trust Multi-Tenant Isolation**:
   - Strict `userId` and `accountId` ownership validation on all mutations (closing orders, modifying leverage, liquidating trades, viewing payment records).
   - PostgreSQL Row Level Security (RLS) enforcement.

2. **10-State Order Engine & Concurrency Safety**:
   - Explicit lifecycle state machine (`CREATED` ➔ `VALIDATING` ➔ `RISK_CHECK` ➔ `SUBMITTING` ➔ `SUBMITTED` ➔ `ACKNOWLEDGED` ➔ `PARTIALLY_FILLED` ➔ `FILLED` ➔ `CLOSING` ➔ `CLOSED`).
   - Server-side idempotency keys preventing double-execution under burst traffic.

3. **Institutional Risk Engine**:
   - Pre-trade risk checks: Max risk per trade (1%), Daily loss limit (3%), Max trailing drawdown (6%), Leverage caps, Spread & Slippage thresholds, Correlated currency exposure.
   - Granular **Emergency Kill-Switch** supporting `GLOBAL`, `USER`, `ACCOUNT`, `STRATEGY`, and `SYMBOL` scopes.

4. **Quant & SMC Indicator Engine**:
   - Deterministic mathematical indicators (EMA, RSI, MACD, Bollinger Bands, ATR, SuperTrend).
   - Smart Money Concepts: Order Blocks (OB), Fair Value Gaps (FVG), Break of Structure (BOS), Change of Character (CHOCH), Liquidity Pools.

5. **AI Hybrid Synthesis (Gemini 2.5 Flash)**:
   - Server-side LLM inference with strict JSON schema enforcement and financial invariant guardrails ($SL < Entry < TP$ for BUY, $SL > Entry > TP$ for SELL).

6. **Web3 Automated USDT Settlement**:
   - Server-authoritative order creation, price locking, and on-chain RPC transaction validation for BEP20 (Binance Smart Chain), TRC20 (Tron), and ERC20 (Ethereum).
   - Double-spend protection and idempotent VIP subscription activation.

---

## 📂 Repository Structure

```
.
├── server/
│   ├── api/                   # Normalized Express API routers (auth, trading, risk, broker, payments, system)
│   ├── copytrading/           # Copy trading engine, Master profiles, proportional allocations
│   ├── domain/
│   │   ├── ai/                # Gemini AI quantitative synthesis & guardrails
│   │   ├── backtest/          # Walk-Forward Analysis, Monte Carlo & anti-lookahead backtest engine
│   │   ├── broker/            # Multi-broker adapter interface & encryption at rest
│   │   ├── market/            # ECN market feed, currency conversion, SMC structure, indicators
│   │   ├── risk/              # Institutional Risk Engine & multi-scope Emergency Kill Switch
│   │   ├── signals/           # Signal generation & quantitative confluence engine
│   │   └── trading/           # 10-state Order Service & position state machine
│   ├── infrastructure/
│   │   └── database/          # PostgreSQL schema.sql, pgAdapter, repositories & fail-safe engine
│   ├── middleware/            # JWT auth, RBAC roles, rate limiters, validation
│   ├── payments/              # On-chain USDT node verification, subscription service & webhooks
│   └── security/              # Cryptographic utilities (AES-256-GCM, PBKDF2), headers, sanitization
├── src/                       # Institutional React UI, Charts, DOM, Modals & Contexts
├── tests/                     # 19 Test Suites / 70+ automated unit, integration, & security tests
└── docs/                      # Comprehensive enterprise technical documentation
```

---

## 🚀 Quickstart & Verification

### 1. Install & Build
```bash
# Install dependencies
npm install

# Run static type checks & linter
npm run lint

# Run entire test suite (19 test files, 70+ tests)
npm test

# Build production bundle
npm run build

# Start production server
npm start
```

### 2. Environment Configuration
Copy `.env.example` to `.env` and configure required secrets:
```bash
cp .env.example .env
```

---

## 📚 Technical Documentation

- 📐 [Architecture Specification](docs/ARCHITECTURE.md)
- 🔒 [Security & Zero-Trust Audit](docs/SECURITY.md)
- 📊 [Database Schema & RLS Guide](docs/DATABASE.md)
- ⚡ [Trading & Order Engine](docs/TRADING_ENGINE.md)
- 🛡️ [Risk Management & Kill Switch](docs/RISK_ENGINE.md)
- 🤖 [AI & Quant Synthesis Engine](docs/AI_ENGINE.md)
- 💰 [Blockchain Payment & Reconciliation](docs/PAYMENT.md)
- 🌐 [API Reference](docs/API.md)
- 🧪 [Testing & Verification Guide](docs/TESTING.md)
- 🚨 [Disaster Recovery & Backup](docs/DISASTER_RECOVERY.md)
- ⚙️ [Environment Configuration](docs/ENVIRONMENT.md)
- 🚢 [Production Deployment Guide](docs/DEPLOYMENT.md)

---

## 🛡️ Institutional License & Compliance
Proprietary Quantitative Software. All rights reserved. Compliant with ISO/IEC 25010 and OWASP Top 10 Enterprise Guidelines.
