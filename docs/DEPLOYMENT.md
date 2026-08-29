# 🚢 Production Deployment Guide

## 1. Cloud Infrastructure Overview
The ForexAI platform is architected for containerized deployment on Google Cloud Run, AWS ECS, or Kubernetes (EKS/GKE) with PostgreSQL 14+ managed database instances (Cloud SQL, RDS, Supabase, Neon).

---

## 2. Pre-Deployment Verification Pipeline

Before deploying to production, execute the 5-step CI/CD verification checklist:

```bash
# 1. Static Type Checking & Linting
npm run lint

# 2. Comprehensive Automated Test Suite
npm test

# 3. Production Compilation & Backend Bundling
npm run build

# 4. Database Schema Migration Verification
# (Apply schema.sql to the target PostgreSQL cluster)
psql "$DATABASE_URL" -f server/infrastructure/database/schema.sql
```

---

## 3. Production Container Execution

The production image launches the standalone CommonJS bundled server:
```bash
npm start
# Executes: node dist/server.cjs
```

### Health & Readiness Probes
- **Liveness Probe**: `GET /health` (Returns HTTP 200 with process uptime and service statuses)
- **Readiness Probe**: `GET /readiness` (Verifies core subsystems and returns HTTP 200 when ready, HTTP 503 if initializing)
