# 🚨 Disaster Recovery & High Availability Specification

## 1. Objectives & Metrics
- **RPO (Recovery Point Objective)**: $< 1$ second (Continuous WAL streaming / Atomic snapshots)
- **RTO (Recovery Time Objective)**: $< 30$ seconds (Automated stateless container restart with fail-safe persistence)

---

## 2. Triple-Tier Data Vault Architecture

1. **Tier 1 — Primary Relational Engine (PostgreSQL)**:
   - ACID-compliant relational storage with foreign key constraints, unique idempotency indexes, and Row-Level Security.
2. **Tier 2 — Encrypted Snapshot Vault**:
   - Automated periodic user state snapshots encrypted with AES-256-GCM and stored securely for instant point-in-time state recovery.
3. **Tier 3 — Fail-Safe In-Memory Buffer**:
   - When external databases undergo planned maintenance, the application continues to service read requests gracefully without crash loops.

---

## 3. Incident Management & Recovery Procedures

### Scenario A: PostgreSQL Unavailability
- The engine marks database status as `DISCONNECTED` on `/ready` probe (HTTP 503).
- System enters Read-Only safe mode for live orders to prevent untracked trade exposure.

### Scenario B: Unexpected Container Crash
- Stateless container spins up within 5 seconds on Cloud Run.
- Connects to PostgreSQL, replays active positions, and queries broker adapters for order reconciliation.
