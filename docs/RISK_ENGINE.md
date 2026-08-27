# FOREX-AI Risk Engine & Circuit Breaker Specification

## 1. Pre-Trade Gatekeeper
Before an order enters the execution queue, `InstitutionalRiskEngine` enforces:
1. **Emergency Kill Switch Check**: Verifies if a kill switch is active across `GLOBAL`, `USER`, `ACCOUNT`, `STRATEGY`, or `SYMBOL` scopes.
2. **High-Impact News Blackout**: Restricts new market entries within ±15 minutes of major economic releases (e.g. CPI, FOMC, NFP, ECB).
3. **Forex Market Hours**: Rejects live Forex orders during the weekend close.
4. **Max Open Positions**: Prevents exceeding the configured active trade ceiling.
5. **Spread Protection**: Rejects orders when live spreads exceed 4x baseline.
6. **Hard Stop Loss Requirement**: Mandates strict, non-negotiable stop loss placement.
7. **Risk-to-Reward Ratio Minimum**: Ensures trade setups meet the minimum institutional reward threshold (default 1.5R).
8. **Max Risk Per Trade**: Blocks orders risking more than the configured percentage of equity (default 1.0%).
9. **Daily Loss Circuit Breaker**: Suspends trading when daily loss limits are reached.
10. **Drawdown Circuit Breaker**: Activates protective account lockdown when maximum total drawdown threshold is breached.

## 2. Emergency Kill Switch Controls
- `POST /api/v1/system/kill-switch/activate`
- `POST /api/v1/system/kill-switch/deactivate`
- Supports immediate liquidation of all open positions during black-swan events.
