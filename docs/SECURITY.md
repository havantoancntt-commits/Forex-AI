# FOREX-AI Security & Compliance Specification

## 1. Cryptography Standards
- **Password Storage**: PBKDF2 with SHA-512, 10,000 iterations, and 32-byte cryptographic salts.
- **Sensitive Data at Rest**: AES-256-GCM authenticated encryption with random 16-byte initialization vectors (IV) for API tokens and broker passwords.
- **Data Masking**: Account numbers and secret keys are automatically masked before being output in logs or API responses.

## 2. Authorization & Middleware Gates
- **JWT Tokens**: Signed with HMAC-SHA256 containing userId, email, role, and vipTier with strict expiration check.
- **Role Enforcement**: `requireRole(['admin', 'risk_manager'])` gates privileged actions.
- **VIP Tier Enforcement**: `requireVipTier('VIP_TIER_2')` restricts advanced quant and copy-trading engines.
- **Rate Limiting**: Tiered IP rate limiting protecting authentication and trading routes against brute-force and DDoS attacks.
- **Security Headers**: Standard OWASP Helmet headers including Strict-Transport-Security (HSTS), X-Content-Type-Options, and Content-Security-Policy (CSP).
