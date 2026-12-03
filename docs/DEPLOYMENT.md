# 🚢 Production Deployment & Operations Guide

## 1. Runtime Architecture & Hosting Requirements
Forex-AI Quantum Terminal runs a unified stateful Express server (`server.ts` -> bundled to `dist/server.cjs`) serving:
- REST APIs (`/api/v1/*` and `/api/*`)
- Real-time bidirectional WebSocket Market Gateway (`/ws/market`)
- Server-Sent Events fallback stream (`/api/v1/market/stream`)
- Compiled React SPA & Workbox PWA Service Worker (`dist/index.html`, `dist/sw.js`, `dist/manifest.json`)

> **Important Serverless / Vercel Caveat**:  
> Vercel Serverless Functions or stateless edge workers are **not** suitable as the primary backend host for this codebase because stateful WebSocket upgrades (`/ws/market`), persistent SSE market streams, in-memory broker/quote caches, and `MemoryRateLimiter` require a stateful Node.js container. Deploy on **Google Cloud Run (min-instances >= 1, session affinity / WebSockets enabled)**, **AWS ECS**, **Fly.io**, **Railway**, or a dedicated **VPS (Docker / systemd / Nginx reverse proxy)** backed by managed PostgreSQL 14+.

---

## 2. Required Production Environment Variables

Configure via platform secrets (never commit `.env` secrets):

| Variable | Required in Production | Purpose |
|---|---|---|
| `NODE_ENV` | Yes (`production`) | Enables fail-closed production policies, removes `'unsafe-eval'` CSP, enables HSTS |
| `JWT_SECRET` | Yes (>= 32 chars) | Authoritative HS256 JWT signing/verification secret |
| `BLOCKCHAIN_WEBHOOK_SECRET` | Yes (>= 16 chars) | HMAC secret for payment webhook signature verification |
| `DATABASE_URL` (or `PG*`) | Yes | Authoritative PostgreSQL 14+ connection string |
| `ALLOW_DEMO_AUTH` | Recommended `false` | Disables passwordless demo session login in production |
| `OANDA_API_TOKEN` / `OANDA_ACCOUNT_ID` | Required for live broker | Authoritative OANDA v20 live/practice REST execution & pricing |
| `GEMINI_API_KEY` | Optional | Enables live Gemini executive brief synthesis & AI advisor |

---

## 3. Pre-Deployment CI/CD Checklist

```bash
# 1. Static TypeScript check
npm run lint

# 2. Automated test suite
npx vitest run

# 3. Production build (Frontend + PWA + Server CJS bundle)
npm run build

# 4. Verify compiled outputs exist
test -f dist/server.cjs && test -f dist/sw.js && test -f dist/manifest.json
```

---

## 4. Database Schema & Migrations

1. Apply baseline schema:
   ```bash
   psql "$DATABASE_URL" -f server/infrastructure/database/schema.sql
   ```
2. Apply incremental hardening migration (`001`):
   ```bash
   psql "$DATABASE_URL" -f server/infrastructure/database/migrations/001_uuid_identity_and_rls_hardening.up.sql
   ```
3. Rollback procedure (if ever required):
   ```bash
   psql "$DATABASE_URL" -f server/infrastructure/database/migrations/001_uuid_identity_and_rls_hardening.down.sql
   ```

---

## 5. Health, Liveness, Readiness & Diagnostics Probes

- **Liveness**: `GET /liveness` -> HTTP `200 { status: "ALIVE" }`
- **Health**: `GET /health` -> HTTP `200` with uptime and PostgreSQL configuration/connection flags
- **Readiness**: `GET /readiness` -> Verifies live PostgreSQL connectivity when configured; returns HTTP `503` if PostgreSQL cannot connect
- **System Readiness**: `GET /api/v1/system/ready` -> Verifies both initialized market quotes and authoritative PostgreSQL connection in `NODE_ENV=production`
- **Truth Diagnostics**: `GET /api/v1/system/diagnostics` -> Exposes non-secret telemetry for market feed freshness, WebSocket/SSE stats, broker capabilities, and reconciliation status
