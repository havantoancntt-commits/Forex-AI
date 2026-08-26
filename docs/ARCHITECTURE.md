# ForexAI™ Institutional Trading Terminal - System Architecture

## 1. High-Level Architecture Overview

ForexAI™ is designed as an institutional-grade, full-stack trading application running behind strict containerized reverse proxies with high concurrency, real-time Level 2 ECN data pipelines, deterministic risk guardian engines, and AI Smart Money confluence models.

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT LAYER                                      |
|  React 19 + Tailwind CSS + Lucide Icons + Recharts + Motion                       |
|  - Real-time DOM / ECN Depth Viewer                                               |
|  - Interactive Multi-Timeframe Charting & SMC Zone Indicators                    |
|  - Trade History Journal & Quantitative Analytics                                 |
|  - Automated USDT Multi-Chain Crypto Reconciler (TRC20 / BEP20 / ERC20)          |
+------------------------------------------^----------------------------------------+
                                           | HTTP / SSE Stream
+------------------------------------------v----------------------------------------+
|                              API & MIDDLEWARE GATEWAY                             |
|  - Security Headers (HSTS, CSP, X-Frame-Options, X-Content-Type)                  |
|  - Sliding-Window Rate Limiters (Auth, Trading, Payments)                         |
|  - HMAC SHA-256 JWT Authentication & RBAC Engine                                 |
|  - Input Validation via Zod Schemas                                               |
+------------------------------------------^----------------------------------------+
                                           |
+------------------------------------------v----------------------------------------+
|                                CORE DOMAIN SERVICES                               |
|                                                                                   |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|  | Institutional Risk    |  | Institutional Order   |  | Real Market Data Feed |  |
|  | Engine                |  | Execution Service     |  | & Depth Provider      |  |
|  | - Max Drawdown Filter |  | - State Lifecycle     |  | - Live Crypto/FX Feed |  |
|  | - Daily Loss Guard    |  | - Slippage & Spread   |  | - L2 Depth Generation |  |
|  | - Mandatory Hard SL   |  | - Trailing SL / TP    |  | - Weekend FX Status   |  |
|  | - Min R:R Policy      |  | - Partial Liquidation |  | - Zero Math.random    |  |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|                                                                                   |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
|  | Quantitative          |  | Gemini AI Market      |  | Multi-Chain Payment   |  |
|  | Backtesting Engine    |  | Advisory Service      |  | Reconciliation Worker |  |
|  | - 500-Run Monte Carlo |  | - Smart Money Thesis  |  | - TRC20 / BEP20/ ERC20|  |
|  | - Sharpe / Sortino    |  | - Confluence Score    |  | - Anti-Replay Ledger  |  |
|  | - Realistic Slippage  |  | - Post-Mortem Reviews |  | - Auto VIP Activation |  |
|  +-----------------------+  +-----------------------+  +-----------------------+  |
+------------------------------------------^----------------------------------------+
                                           |
+------------------------------------------v----------------------------------------+
|                          PERSISTENCE & STORAGE LAYER                              |
|  - Atomic JSON File Engine with temp-file rename (`fs.renameSync`)                |
|  - User Profiles, Account Balances, Open Positions, Journal History, Audit Logs  |
|  - AES-256-GCM Broker Credentials Vault                                           |
+-----------------------------------------------------------------------------------+
```

## 2. Security & RBAC Policy
- **Authentication**: Cryptographically signed HMAC SHA-256 tokens with server-side validation.
- **Roles**: `trader`, `analyst`, `risk_manager`, `admin`.
- **VIP Tiers**: `FREE`, `VIP_TIER_1`, `VIP_TIER_2`, `INSTITUTIONAL`.
- **Zero Client Trust**: All risk constraints, VIP activations, position calculations, and margin limits are evaluated strictly on the backend.

## 3. Financial Integrity Principles
- **No Math.random()**: Financial prices, quotes, and backtest simulations are driven by verified real-world feeds, order book mechanics, and deterministic statistical drift algorithms.
- **Realistic Friction**: All executions account for bid-ask spreads, broker commissions ($7.00/lot roundturn standard), and realistic slippage.
