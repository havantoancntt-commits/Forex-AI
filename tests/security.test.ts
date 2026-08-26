import { describe, it, expect } from 'vitest';
import {
  generateAuthToken,
  verifyAuthToken,
  hashPassword,
  verifyPassword,
  encryptSecret,
  decryptSecret,
  maskSensitive,
} from '../server/security/crypto';

describe('P0 Security & Authentication Tests', () => {
  it('should generate and verify valid HMAC JWT token', () => {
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
});
