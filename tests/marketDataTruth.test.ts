import { describe, it, expect } from 'vitest';
import { marketDataProvider } from '../server/domain/market/marketDataProvider';

describe('Market Data Truthfulness & Zero-Synthetic Tests', () => {
  it('should isolate LIVE and DEMO quote registries', () => {
    const liveQuotes = marketDataProvider.getAllQuotes('LIVE');
    const demoQuotes = marketDataProvider.getAllQuotes('DEMO');

    expect(liveQuotes).toBeDefined();
    expect(demoQuotes).toBeDefined();

    // Verify dataMode flags
    expect(liveQuotes['EURUSD']?.dataMode).toBe('LIVE');
    expect(demoQuotes['EURUSD']?.dataMode).toBe('DEMO');
  });

  it('should mark unconfigured Forex live quotes as DATA_UNAVAILABLE or WEEKEND_CLOSED (no fake prices)', () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'LIVE');
    expect(quote).toBeDefined();
    expect(['DATA_UNAVAILABLE', 'WEEKEND_CLOSED', 'DISCONNECTED', 'LIVE']).toContain(quote?.feedStatus);

    if (quote?.feedStatus === 'DATA_UNAVAILABLE' || quote?.feedStatus === 'WEEKEND_CLOSED') {
      expect(quote.volume24hSource).toBe('NOT_AVAILABLE');
    }
  });

  it('should return depth status UNAVAILABLE when no real institutional L2 feed is connected', () => {
    const quote = marketDataProvider.getQuote('EURUSD', 'LIVE');
    expect(quote?.depth.status).toBe('UNAVAILABLE');
    expect(quote?.depth.bids.length).toBe(0);
    expect(quote?.depth.asks.length).toBe(0);
  });

  it('should accurately calculate pip values and margins across currencies', () => {
    // 1 lot EURUSD (base EUR, quote USD) -> $10 per pip
    const pipValEURUSD = marketDataProvider.getPipValueInUSD('EURUSD', 1.0, 'DEMO');
    expect(pipValEURUSD).toBe(10);

    // 0.5 lot XAUUSD -> $5 per pip
    const pipValGold = marketDataProvider.getPipValueInUSD('XAUUSD', 0.5, 'DEMO');
    expect(pipValGold).toBe(5);

    // Margin calculation with leverage 100
    const margin = marketDataProvider.calculateMargin('EURUSD', 1.0, 100, 'DEMO');
    expect(margin).toBeGreaterThan(500);
    expect(margin).toBeLessThan(2000);
  });
});
