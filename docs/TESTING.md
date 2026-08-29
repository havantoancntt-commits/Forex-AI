# 🧪 ForexAI Comprehensive Testing & Quality Assurance

## 1. Test Suite Architecture
The platform is validated by an automated test suite executed via Vitest across 19 dedicated test files containing 70+ institutional assertions.

---

## 2. Test Suites Breakdown

| Suite | Focus & Scenarios |
| :--- | :--- |
| `tests/auth_rbac_vip.test.ts` | JWT session validation, role hierarchy, VIP plan entitlements |
| `tests/tenantIsolationAndRLS.test.ts` | Cross-tenant access denial, IDOR mitigation, user isolation |
| `tests/security.test.ts` | Timing-safe HMAC matching, cryptographic hashing, timing attack resistance |
| `tests/concurrencyAndIdempotency.test.ts` | Parallel execution under load, duplicate order rejection, atomic VIP activation |
| `tests/orderStateMachine.test.ts` | 10-state transition invariants, illegal transition rejection |
| `tests/orderService.test.ts` | End-to-end order placement, lot sizing, and fill propagation |
| `tests/riskEngine.test.ts` | Pre-trade risk enforcement: Max daily loss, Max drawdown, SL requirement |
| `tests/riskEngineAdvanced.test.ts` | News blackout gate, correlation exposure limits, leverage scaling |
| `tests/marketDataTruth.test.ts` | Pure separation between LIVE and DEMO feeds, anti-synthetic enforcement |
| `tests/marketStructure.test.ts` | Smart Money Concepts (OB, FVG, BOS, CHOCH) detection accuracy |
| `tests/technicalIndicators.test.ts` | Mathematical precision of EMA, RSI, MACD, ATR, Bollinger Bands |
| `tests/brokerAndPayments.test.ts` | Broker interface contract, on-chain USDT verification, double-spend prevention |
| `tests/lookAheadLeakage.test.ts` | Verification that backtest indicators do not leak future candle data |
| `tests/walkForwardMonteCarlo.test.ts` | 500-run Monte Carlo simulations and rolling Out-Of-Sample validation |
| `tests/currencyConversion.test.ts` | Multi-currency quote-to-account exchange rate conversions |
| `tests/databaseUnavailable.test.ts` | Graceful degradation and zero crash loops when database connection is dropped |

---

## 3. Running the Test Suite
```bash
# Run all unit, integration, and security tests
npm test

# Run tests with coverage output
npx vitest run --coverage
```
