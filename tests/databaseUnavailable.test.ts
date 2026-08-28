import { describe, it, expect } from 'vitest';
import { postgresBridge } from '../server/infrastructure/database/pgAdapter';
import { userRepository, positionRepository, tradeJournalRepository, tradingAccountRepository } from '../server/infrastructure/database/repositories';

describe('PostgreSQL Source of Truth & Fail-Closed Audit', () => {
  it('must report DATABASE_UNAVAILABLE when DATABASE_URL is not set, never faking isConnected=true', () => {
    const status = postgresBridge.getStatus();
    if (!postgresBridge.isConfigured()) {
      expect(status.status).toBe('DATABASE_UNAVAILABLE');
      expect(status.isConnected).toBe(false);
      expect(postgresBridge.isPostgresActive()).toBe(false);
    }
  });

  it('In development/test, repositories fallback to local store if DB is unconfigured', async () => {
    const defaultUser = await userRepository.findByEmail('trader@forexai.institutional');
    expect(defaultUser).toBeDefined();
    expect(defaultUser?.email).toBe('trader@forexai.institutional');

    const positions = await positionRepository.getOpenPositions();
    expect(Array.isArray(positions)).toBe(true);

    const trades = await tradeJournalRepository.getTrades();
    expect(Array.isArray(trades)).toBe(true);
  });

  it('In production, repositories MUST FAIL-CLOSED and throw DATABASE_UNAVAILABLE if PostgreSQL is not active', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      if (!postgresBridge.isPostgresActive()) {
        await expect(positionRepository.getOpenPositions('USR-TEST-01')).rejects.toThrow('DATABASE_UNAVAILABLE');
        await expect(tradeJournalRepository.getTrades('USR-TEST-01')).rejects.toThrow('DATABASE_UNAVAILABLE');
        await expect(tradingAccountRepository.getAccount('USR-TEST-01')).rejects.toThrow('DATABASE_UNAVAILABLE');
        await expect(userRepository.findByEmail('trader@forexai.institutional')).rejects.toThrow('DATABASE_UNAVAILABLE');
      }
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });
});
