import crypto from 'crypto';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is strictly required in production mode.');
    }
    return 'dev-forex-ai-institutional-quantum-secret-key-2026';
  }
  return secret;
}

export function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: ENCRYPTION_KEY environment variable is strictly required in production mode.');
    }
    return 'dev-forex-ai-32-byte-key-for-credentials-dev!';
  }
  return key;
}

export interface UserTokenPayload {
  userId: string;
  email: string;
  role: 'trader' | 'analyst' | 'risk_manager' | 'admin' | 'demo_trader';
  vipTier: 'FREE' | 'VIP_TIER_1' | 'VIP_TIER_2' | 'INSTITUTIONAL';
  isDemo?: boolean;
  exp: number;
  iat: number;
}

/**
 * Generates a signed JWT-compatible HMAC SHA-256 token
 */
export function generateAuthToken(payload: Omit<UserTokenPayload, 'exp' | 'iat'>, expiresInMs: number = 86400000 * 7): string {
  const iat = Math.floor(Date.now() / 1000);
  const exp = Math.floor((Date.now() + expiresInMs) / 1000);
  const fullPayload: UserTokenPayload = { ...payload, exp, iat };

  const header = { alg: 'HS256', typ: 'JWT' };
  const base64Header = Buffer.from(JSON.stringify(header)).toString('base64url');
  const base64Payload = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');

  const secret = getJwtSecret();
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${base64Header}.${base64Payload}`)
    .digest('base64url');

  return `${base64Header}.${base64Payload}.${signature}`;
}

/**
 * Generates a restricted demo session token
 */
export function generateDemoToken(sessionId?: string): string {
  const id = sessionId || `DEMO-${Date.now().toString().slice(-6)}`;
  return generateAuthToken(
    {
      userId: id,
      email: `${id.toLowerCase()}@demo.sandbox`,
      role: 'demo_trader',
      vipTier: 'FREE',
      isDemo: true,
    },
    86400000 // 24 hours
  );
}

/**
 * Verifies and decodes a signed token
 */
export function verifyAuthToken(token: string): UserTokenPayload | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signature] = parts;
    const secret = getJwtSecret();
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf-8');
    const payload: UserTokenPayload = JSON.parse(payloadJson);

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // Expired
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Encrypts sensitive string using AES-256-GCM
 */
export function encryptSecret(plainText: string): string {
  const iv = crypto.randomBytes(16);
  const encKey = getEncryptionKey();
  const key = crypto.createHash('sha256').update(encKey).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypts string encrypted with AES-256-GCM
 */
export function decryptSecret(encryptedPayload: string): string {
  try {
    const parts = encryptedPayload.split(':');
    if (parts.length !== 3) throw new Error('Invalid encrypted payload format');

    const [ivHex, authTagHex, cipherTextHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encKey = getEncryptionKey();
    const key = crypto.createHash('sha256').update(encKey).digest();

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(cipherTextHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch {
    throw new Error('Decryption failed: corrupted payload or invalid key');
  }
}

/**
 * Password Hashing with PBKDF2 (SHA-512, 100,000 iterations)
 */
export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(32).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const computedHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(hash, 'hex'));
}

export function maskSensitive(text: string, visibleChars = 4): string {
  if (!text || text.length <= visibleChars * 2) return '****';
  return `${text.slice(0, visibleChars)}...${text.slice(-visibleChars)}`;
}
