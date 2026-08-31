import { describe, it, expect } from 'vitest';
import {
  generateAuthToken,
  verifyAuthToken,
  revokeToken,
  hashPassword,
  verifyPassword,
  encryptSecret,
  decryptSecret,
  maskSensitive,
  generatePasswordResetToken,
  verifyPasswordResetToken,
  getJwtSecret,
  getEncryptionKey,
} from '../server/security/crypto';

describe('P0 Security & Authentication Tests', () => {
  it('should generate and verify valid HMAC JWT token with standard claims', () => {
    const payload = {
      userId: 'USR-TEST-001',
      email: 'trader@institutional.test',
      role: 'trader' as const,
      vipTier: 'VIP_TIER_2' as const,
    };

    const token = generateAuthToken(payload, 3600000);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');

    const decoded = verifyAuthToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe('USR-TEST-001');
    expect(decoded?.email).toBe('trader@institutional.test');
    expect(decoded?.role).toBe('trader');
    expect(decoded?.vipTier).toBe('VIP_TIER_2');
    expect(decoded?.iss).toBe('forex-ai-auth');
    expect(decoded?.aud).toBe('forex-ai-api');
    expect(decoded?.jti).toBeDefined();
  });

  it('should reject tampered or corrupted tokens', () => {
    const payload = {
      userId: 'USR-TAMPER-001',
      email: 'hacker@test.com',
      role: 'trader' as const,
      vipTier: 'FREE' as const,
    };

    const token = generateAuthToken(payload, 3600000);
    const tampered = token.slice(0, -4) + 'abcd';
    const decoded = verifyAuthToken(tampered);
    expect(decoded).toBeNull();
  });

  it('should reject tokens with invalid algorithm (e.g. alg: none)', () => {
    const fakeHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const fakePayload = Buffer.from(JSON.stringify({ userId: 'USR-999', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
    const fakeToken = `${fakeHeader}.${fakePayload}.`;
    const decoded = verifyAuthToken(fakeToken);
    expect(decoded).toBeNull();
  });

  it('should reject revoked tokens', () => {
    const payload = {
      userId: 'USR-REVOKE-001',
      email: 'user@revoke.com',
      role: 'trader' as const,
      vipTier: 'FREE' as const,
    };

    const token = generateAuthToken(payload, 3600000);
    const decoded = verifyAuthToken(token);
    expect(decoded).not.toBeNull();

    if (decoded?.jti) {
      revokeToken(decoded.jti);
      const decodedAfterRevocation = verifyAuthToken(token);
      expect(decodedAfterRevocation).toBeNull();
    }
  });

  it('should securely hash and verify passwords using PBKDF2 with unique salt', () => {
    const password = 'QuantumSecurePassword!2026';
    const { hash, salt } = hashPassword(password);

    expect(hash).toBeDefined();
    expect(salt).toBeDefined();
    expect(hash.length).toBe(128); // 64-byte hex

    const isValid = verifyPassword(password, hash, salt);
    expect(isValid).toBe(true);

    const isInvalid = verifyPassword('WrongPassword123', hash, salt);
    expect(isInvalid).toBe(false);
  });

  it('should encrypt and decrypt broker secrets using AES-256-GCM', () => {
    const secretApiKey = 'mt5_api_key_institutional_secret_894210';
    const encrypted = encryptSecret(secretApiKey);

    expect(encrypted).not.toBe(secretApiKey);
    expect(encrypted.split(':').length).toBe(3); // iv:authTag:ciphertext

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(secretApiKey);
  });

  it('should correctly mask sensitive strings', () => {
    const apiKey = 'sk_live_institutional_secret_998877';
    const masked = maskSensitive(apiKey, 4);
    expect(masked).toBe('sk_l...8877');
  });

  it('should generate and verify password reset tokens', () => {
    const { token, hash, expiresAt } = generatePasswordResetToken('usr_123');
    expect(token).toBeDefined();
    expect(hash).toBeDefined();
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const isValid = verifyPasswordResetToken(token, hash, expiresAt);
    expect(isValid).toBe(true);

    const isInvalidToken = verifyPasswordResetToken('invalid_token', hash, expiresAt);
    expect(isInvalidToken).toBe(false);

    const isExpired = verifyPasswordResetToken(token, hash, new Date(Date.now() - 1000));
    expect(isExpired).toBe(false);
  });

  it('should fail-fast in production when JWT_SECRET or ENCRYPTION_KEY is missing', () => {
    const origJwt = process.env.JWT_SECRET;
    const origSession = process.env.SESSION_SECRET;
    const origEnc = process.env.ENCRYPTION_KEY;
    const origNodeEnv = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_SECRET;
      delete process.env.SESSION_SECRET;
      expect(() => getJwtSecret()).toThrowError(/JWT_SECRET/);

      delete process.env.ENCRYPTION_KEY;
      expect(() => getEncryptionKey()).toThrowError(/ENCRYPTION_KEY/);
    } finally {
      process.env.JWT_SECRET = origJwt;
      process.env.SESSION_SECRET = origSession;
      process.env.ENCRYPTION_KEY = origEnc;
      process.env.NODE_ENV = origNodeEnv;
    }
  });
});
