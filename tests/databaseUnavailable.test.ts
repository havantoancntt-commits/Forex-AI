import { describe, it, expect } from 'vitest';
import { postgresBridge } from '../server/infrastructure/database/pgAdapter';
import { userRepository, positionRepository, tradeJournalRepository } from '../server/infrastructure/database/repositories';

describe('PostgreSQL Source of Truth & Graceful Failure Audit', () => {
  it('must report DATABASE_UNAVAILABLE when DATABASE_URL is not set, never faking isConnected=true', () => {
    const status = postgresBridge.getStatus();
    if (!postgresBridge.isConfigured()) {
      expect(status.status).toBe('DATABASE_UNAVAILABLE');
      expect(status.isConnected).toBe(false);
      expect(postgresBridge.isPostgresActive()).toBe(false);
    }
  });

  it('repositories must gracefully handle unconfigured database without crashing', async () => {
    const defaultUser = await userRepository.findByEmail('trader@forexai.institutional');
    expect(defaultUser).toBeDefined();
    expect(defaultUser?.email).toBe('trader@forexai.institutional');

    const positions = await positionRepository.getOpenPositions();
    expect(Array.isArray(positions)).toBe(true);

    const trades = await tradeJournalRepository.getTrades();
    expect(Array.isArray(trades)).toBe(true);
  });
});
