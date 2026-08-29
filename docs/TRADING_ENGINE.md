# ⚡ ForexAI Trading Engine Specification

## 1. Executive Summary
The ForexAI Trading Engine is a deterministic, low-latency execution system built for institutional forex, precious metals, and CFD trading. It manages the complete lifecycle of orders, positions, trades, and portfolio equity with strict multi-user tenant isolation.

---

## 2. Order Finite State Machine (FSM)

The engine enforces a strictly valid transition graph with 10 explicit states:

```
[CREATED]
    │
    ▼
[VALIDATING] ───────────────► [REJECTED]
    │
    ▼
[RISK_CHECK] ───────────────► [REJECTED]
    │
    ▼
[SUBMITTING]
    │
    ▼
[SUBMITTED] ────────────────► [CANCEL_PENDING] ──► [CANCELLED]
    │
    ▼
[ACKNOWLEDGED]
    │
    ▼
[PARTIALLY_FILLED]
    │
    ▼
[FILLED] ───────────────────► [CLOSING] ────────► [CLOSED]
    │
    ▼
 [FAILED]
```

### Transition Invariants
- Direct leaps from terminal states (`CLOSED`, `CANCELLED`, `REJECTED`, `FAILED`) to active states are strictly forbidden.
- Order submission requires a unique client-provided `idempotencyKey` preventing duplicate fills under network retries.

---

## 3. Position Sizing & Currency Conversion Math

### Pip Value Calculation
$$\text{Pip Value (USD)} = \frac{\text{Lot Size} \times \text{Contract Size} \times \text{Pip Decimal}}{\text{Exchange Rate to USD}}$$

Where:
- Standard Lot = 100,000 units
- Pip Decimal for standard pairs = 0.0001 (0.01 for JPY pairs and XAUUSD)

### Floating PnL
$$\text{Long Floating PnL} = (\text{Current Bid} - \text{Open Price}) \times \text{Lots} \times \text{Contract Size} \times \text{Conv Rate}$$
$$\text{Short Floating PnL} = (\text{Open Price} - \text{Current Ask}) \times \text{Lots} \times \text{Contract Size} \times \text{Conv Rate}$$

---

## 4. Multi-Broker Adapter Interface

All broker integrations adhere to the `IBrokerAdapter` contract:

```typescript
export interface IBrokerAdapter {
  connect(credentials: EncryptedCredentials): Promise<ConnectionResult>;
  authenticate(): Promise<boolean>;
  getAccountInfo(accountId: string): Promise<BrokerAccountSummary>;
  getOpenPositions(accountId: string): Promise<BrokerPosition[]>;
  getOpenOrders(accountId: string): Promise<BrokerOrder[]>;
  getQuote(symbol: string): Promise<Quote>;
  placeOrder(order: PlaceOrderCommand): Promise<OrderExecutionResult>;
  modifyOrder(orderId: string, modifications: OrderModifications): Promise<boolean>;
  cancelOrder(orderId: string): Promise<boolean>;
  closePosition(positionId: string, lots?: number): Promise<PositionCloseResult>;
  closeAllPositions(accountId: string): Promise<BulkCloseResult>;
  reconcile(accountId: string, localState: AccountState): Promise<ReconciliationReport>;
}
```

---

## 5. Liquidation Engine
Under margin call conditions (Margin Level $\le 50\%$) or active Kill Switch execution, positions are liquidated systematically:
1. Highest losing positions first (minimizing immediate portfolio variance).
2. Atomic database state updates logging exit price, timestamp, and audit justification.
