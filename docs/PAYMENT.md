# 💰 Web3 USDT Payment & Automated Subscription Engine

## 1. Overview
The ForexAI payment subsystem provides automated, server-authoritative USDT cryptocurrency reconciliation supporting three major blockchain networks:
1. **TRC20** (Tron)
2. **BEP20** (Binance Smart Chain)
3. **ERC20** (Ethereum Mainnet)

---

## 2. Server-Authoritative Architecture

```
[ Frontend Modal ] ──(Request Order)──► [ POST /api/payments/orders ]
                                               │
                                               ▼
                                      • Derives User Context from JWT
                                      • Locks Fixed Plan Price (Never trusts client)
                                      • Generates Unique Order ID
                                      • Inserts Pending Order in PostgreSQL
                                               │
[ Blockchain RPC Node ] ◄──(Query Tx)─── [ Verify Tx Hash / Notify ]
        │                                      │
        ▼                                      ▼
• Validates Recipient Address         • Enforces On-Chain Confirmations
• Validates Token Contract            • Prevents TxHash Reuse (Double Spend)
• Validates Transferred Amount        • Idempotently Activates VIP Entitlements
```

---

## 3. Security & Anti-Fraud Invariants

1. **Strict Zero-Trust Pricing**: Plan costs (\$99, \$699, \$1,499) are hard-coded in the backend configuration and cannot be modified by frontend parameters.
2. **Double-Spend Protection**: Every confirmed `txHash` is stored with a unique database index. Re-submitting an existing transaction hash causes immediate rejection.
3. **Idempotent Subscription Activation**: Multiple calls to activate an order result in a single subscription period extension.
4. **Tenant Isolation**: Only the order owner or verified administrators can query the detailed transaction status or submit transaction hashes.
