# ⚙️ Environment Configuration Reference

## 1. Classification of Configuration Parameters

All system configuration variables are categorized as follows without committing sensitive production secrets:

### 1. Database & Persistence
- `DATABASE_URL`: PostgreSQL connection URI (`postgresql://user:password@host:5432/forexai?sslmode=require`)
- `DB_POOL_MIN`: Minimum connection pool size (Default: `2`)
- `DB_POOL_MAX`: Maximum connection pool size (Default: `20`)

### 2. Authentication & Cryptography
- `JWT_SECRET`: High-entropy key for signing user session tokens (Minimum 32 bytes)
- `ENCRYPTION_MASTER_KEY`: Master secret for AES-256-GCM encryption of stored broker credentials

### 3. AI & Google Gemini
- `GEMINI_API_KEY`: Server-side API key for Google Gemini 2.5 Flash model inference

### 4. Blockchain & Web3 Payments
- `PAYMENT_RECEIVING_ADDRESS_TRC20`: Official receiving Tron wallet address for USDT-TRC20
- `PAYMENT_RECEIVING_ADDRESS_BEP20`: Official receiving BSC wallet address for USDT-BEP20
- `PAYMENT_RECEIVING_ADDRESS_ERC20`: Official receiving Ethereum wallet address for USDT-ERC20
- `BSC_RPC_URL`: Optional dedicated Binance Smart Chain RPC node endpoint
- `TRON_RPC_URL`: Optional dedicated TronGrid RPC node endpoint
- `ETH_RPC_URL`: Optional dedicated Ethereum RPC node endpoint

### 5. Observability & Runtime
- `PORT`: Server port (Fixed to `3000` in container sandboxes)
- `NODE_ENV`: Runtime environment (`development` | `production`)
- `LOG_LEVEL`: Log filtering level (`debug` | `info` | `warn` | `error`)
