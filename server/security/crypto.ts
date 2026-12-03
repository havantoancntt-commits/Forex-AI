import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { tradingDb } from '../infrastructure/database/tradingDb';

let devRuntimeJwtSecret: string | null = null;
let devRuntimeEncryptionKey: string | null = null;
const DEV_SECRETS_PATH = path.join(os.tmpdir(), 'forex-ai-dev-runtime-secrets.json');

function loadOrCreateDevSecret(field: 'jwtSecret' | 'encryptionKey'): string {
  if (!process.env.VITEST) {
    try {
      if (fs.existsSync(DEV_SECRETS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(DEV_SECRETS_PATH, 'utf-8'));
        if (typeof parsed?.[field] === 'string' && parsed[field].length >= 32) {
          return parsed[field];
        }
      }
    } catch {
      // Ignore corrupt file and regenerate below
    }
  }

  const generated = crypto.randomBytes(32).toString('hex');
  if (!process.env.VITEST) {
    try {
      const dir = path.dirname(DEV_SECRETS_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let existing: Record<string, string> = {};
      if (fs.existsSync(DEV_SECRETS_PATH)) {
        try {
          existing = JSON.parse(fs.readFileSync(DEV_SECRETS_PATH, 'utf-8')) || {};
        } catch {
          existing = {};
        }
      }
      existing[field] = generated;
      fs.writeFileSync(DEV_SECRETS_PATH, JSON.stringify(existing, null, 2), { mode: 0o600 });
    } catch {
      // Fall back to in-memory secret if disk write is unavailable
    }
  }
  return generated;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (!secret || secret.trim() === '') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is strictly required in production.');
    }
    if (!devRuntimeJwtSecret) {
      devRuntimeJwtSecret = loadOrCreateDevSecret('jwtSecret');
    }
    return devRuntimeJwtSecret;
  }
  return secret;
}

export function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.trim() === '') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY ERROR: ENCRYPTION_KEY environment variable is strictly required in production.');
    }
    if (!devRuntimeEncryptionKey) {
      devRuntimeEncryptionKey = loadOrCreateDevSecret('encryptionKey');
    }
    return devRuntimeEncryptionKey;
  }
  return key;
}

export interface UserTokenPayload {
  userId: string;
  email: string;
  role: 'trader' | 'analyst' | 'risk_manager' | 'admin' | 'demo_trader';
  vipTier: 'FREE' | 'VIP_TIER_1' | 'VIP_TIER_2' | 'INSTITUTIONAL';
  isDemo?: boolean;
  jti?: string;
  iss?: string;
  aud?: string;
  exp: number;
  iat: number;
}

// In-memory fast cache for revoked tokens
const memoryRevokedJtis = new Set<string>();

export function revokeToken(jti: string, userId?: string, expiresAt?: number, reason?: string): void {
  if (!jti) return;
  memoryRevokedJtis.add(jti);
  try {
    tradingDb.addRevokedToken(jti, userId, expiresAt, reason);
  } catch (err) {
    console.error('[Crypto] Error persisting revoked token:', err);
  }
}

export function isTokenRevoked(jti?: string): boolean {
  if (!jti || typeof jti !== 'string' || jti.trim() === '') return true; // Fail-closed on missing jti
  if (memoryRevokedJtis.has(jti)) return true;
  try {
    const inDb = tradingDb.isTokenRevoked(jti);
    if (inDb) {
      memoryRevokedJtis.add(jti);
      return true;
    }
  } catch (err) {
    console.error('[Crypto] Error checking persistent token revocation store (Failing closed):', err);
    return true; // Strict Fail-Closed: if revocation store is unavailable, treat token as revoked
  }
  return false;
}

const ALLOWED_ROLES = new Set(['trader', 'analyst', 'risk_manager', 'admin', 'demo_trader']);
const ALLOWED_TIERS = new Set(['FREE', 'VIP_TIER_1', 'VIP_TIER_2', 'INSTITUTIONAL']);

/**
 * Generates a signed JWT HMAC SHA-256 token with strict claims (iss, aud, jti, exp, iat)
 */
export function generateAuthToken(
  payload: Omit<UserTokenPayload, 'exp' | 'iat'>,
  expiresInMs: number = 86400000 * 7
): string {
  const iat = Math.floor(Date.now() / 1000);
  const exp = Math.floor((Date.now() + expiresInMs) / 1000);
  const jti = payload.jti || `jti_${crypto.randomUUID()}`;
  const fullPayload: UserTokenPayload = {
    ...payload,
    iss: payload.iss || 'forex-ai-auth',
    aud: payload.aud || 'forex-ai-api',
    jti,
    exp,
    iat,
  };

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
 * Generates a restricted demo session token with UUID
 */
export function generateDemoToken(sessionId?: string): string {
  const id = sessionId || `usr_demo_${crypto.randomUUID()}`;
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
 * Verifies and decodes a signed token with strict algorithm, claims, structure enforcement and revocation check
 */
export function verifyAuthToken(token: string): UserTokenPayload | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signature] = parts;
    if (!headerB64 || !payloadB64 || !signature) return null;

    // Strict Header & Algorithm Verification (prevent alg: none or algorithm confusion)
    const headerJson = Buffer.from(headerB64, 'base64url').toString('utf-8');
    const header = JSON.parse(headerJson);
    if (header.alg !== 'HS256' || header.typ !== 'JWT') {
      return null;
    }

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

    // 1. Validate required fields
    if (!payload.userId || typeof payload.userId !== 'string' || payload.userId.trim() === '') {
      return null;
    }
    if (!payload.email || typeof payload.email !== 'string' || !payload.email.includes('@')) {
      return null;
    }
    if (!payload.role || !ALLOWED_ROLES.has(payload.role)) {
      return null;
    }
    if (!payload.vipTier || !ALLOWED_TIERS.has(payload.vipTier)) {
      return null;
    }

    // 2. Strict Issuer & Audience claims (REQUIRED - missing or invalid claim strictly rejected)
    if (!payload.iss || payload.iss !== 'forex-ai-auth') {
      return null;
    }
    if (!payload.aud || payload.aud !== 'forex-ai-api') {
      return null;
    }
    if (!payload.jti || typeof payload.jti !== 'string' || payload.jti.trim() === '') {
      return null;
    }

    // 3. Expiration & Not Before validation
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp < now) {
      return null; // Expired
    }
    if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > now + 60) {
      return null; // Issued in future (clock skew tolerance 60s)
    }

    // 4. Token Revocation Check (Fail-closed)
    if (isTokenRevoked(payload.jti)) {
      return null;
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

export function encodeStoredPasswordHash(hash: string, salt?: string): string {
  if (!salt || hash.includes(':')) return hash;
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, hash: string, salt: string = ''): boolean {
  try {
    let effectiveHash = hash;
    let effectiveSalt = salt;
    if ((!effectiveSalt || effectiveSalt === '') && typeof hash === 'string' && hash.includes(':')) {
      const idx = hash.indexOf(':');
      effectiveSalt = hash.slice(0, idx);
      effectiveHash = hash.slice(idx + 1);
    }
    const computedHash = crypto.pbkdf2Sync(password, effectiveSalt, 100000, 64, 'sha512').toString('hex');
    const computedBuf = Buffer.from(computedHash, 'hex');
    const targetBuf = Buffer.from(effectiveHash, 'hex');
    if (computedBuf.length !== targetBuf.length) return false;
    return crypto.timingSafeEqual(computedBuf, targetBuf);
  } catch {
    return false;
  }
}

/**
 * Generates secure password reset token
 */
export function generatePasswordResetToken(userId: string): { token: string; hash: string; expiresAt: Date } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const fullToken = `${userId}_${rawToken}`;
  const hash = crypto.createHash('sha256').update(fullToken).digest('hex');
  const expiresAt = new Date(Date.now() + 3600000); // 1 hour validity
  return { token: fullToken, hash, expiresAt };
}

export function verifyPasswordResetToken(fullToken: string, storedHash: string, expiresAt: Date): boolean {
  if (Date.now() > expiresAt.getTime()) return false;
  const hash = crypto.createHash('sha256').update(fullToken).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(storedHash, 'hex'));
}

export function maskSensitive(text: string, visibleChars = 4): string {
  if (!text || text.length <= visibleChars * 2) return '****';
  return `${text.slice(0, visibleChars)}...${text.slice(-visibleChars)}`;
}
