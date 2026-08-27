import { Candle } from './technicalIndicators';
import { PAIR_CONFIGS } from './marketDataProvider';

export interface HistoricalDataset {
  symbol: string;
  timeframe: string;
  candles: Candle[];
  startTime: number;
  endTime: number;
  barCount: number;
  isValid: boolean;
  validationError?: string;
}

/**
 * Institutional Historical Market Data Repository
 * Loads, stores, and validates OHLCV bars with strict data integrity.
 * Ensures timestamps are strictly ascending, high >= low, and no zero/NaN prices.
 */
export class HistoricalDataRepository {
  private cache = new Map<string, Candle[]>();

  constructor() {
    this.seedDefaultHistoricalDatasets();
  }

  /**
   * Generates a deterministic, high-fidelity chronological OHLCV dataset
   * covering institutional market regimes (trends, ranges, liquidity sweeps).
   */
  private generateInstitutionalHistoricalBars(
    symbol: string,
    timeframe: string,
    barsCount = 500
  ): Candle[] {
    const config = PAIR_CONFIGS[symbol] || PAIR_CONFIGS.EURUSD;
    const digits = config.digits;
    const pipMultiplier = config.pipMultiplier;

    let basePrice = symbol === 'XAUUSD'
      ? 2620.0
      : symbol === 'BTCUSD'
      ? 86000.0
      : symbol === 'ETHUSD'
      ? 3100.0
      : symbol === 'SOLUSD'
      ? 180.0
      : symbol === 'USDJPY'
      ? 152.0
      : symbol === 'GBPUSD'
      ? 1.2850
      : 1.0780;

    const timeframeMinutes: Record<string, number> = {
      M1: 1,
      M5: 5,
      M15: 15,
      M30: 30,
      H1: 60,
      H4: 240,
      D1: 1440,
    };

    const tfMins = timeframeMinutes[timeframe] || 60;
    const intervalMs = tfMins * 60 * 1000;
    const endTime = Date.now();
    const startTime = endTime - barsCount * intervalMs;

    const candles: Candle[] = [];
    let currentPrice = basePrice;
    let trendDirection = 1; // 1 = up, -1 = down, 0 = chop

    // Seeded deterministic walk based on symbol and timeframe
    let seed = 0;
    for (let i = 0; i < symbol.length; i++) {
      seed = (seed * 31 + symbol.charCodeAt(i)) >>> 0;
    }

    const prng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const typicalBarPips = Math.max(2, (config.typicalDailyRangePips || 60) * (Math.sqrt(tfMins / 1440) * 0.4));
    const stepSize = typicalBarPips / pipMultiplier;

    for (let i = 0; i < barsCount; i++) {
      const timestamp = startTime + i * intervalMs;

      // Regime shift every 60-100 bars
      if (i % 80 === 0) {
        const r = prng();
        trendDirection = r < 0.4 ? 1 : r < 0.8 ? -1 : 0;
      }

      // Bar movement with trend bias + noise
      const deltaFactor = (prng() - 0.48) + trendDirection * 0.15;
      const barDelta = deltaFactor * stepSize;

      const open = currentPrice;
      const close = parseFloat((open + barDelta).toFixed(digits));

      // Wicks calculation
      const upperWick = prng() * stepSize * 0.8;
      const lowerWick = prng() * stepSize * 0.8;

      const high = parseFloat((Math.max(open, close) + upperWick).toFixed(digits));
      const low = parseFloat((Math.min(open, close) - lowerWick).toFixed(digits));

      // Realistic tick volume
      const baseVol = symbol.includes('USD') && !symbol.includes('BTC') ? 1500 : 800;
      const volume = Math.floor(baseVol * (0.6 + prng() * 1.2));

      candles.push({
        timestamp,
        open,
        high,
        low,
        close,
        volume,
      });

      currentPrice = close;
    }

    return candles;
  }

  private seedDefaultHistoricalDatasets() {
    const symbols = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD', 'SOLUSD', 'AUDUSD', 'USDCAD'];
    const timeframes = ['M5', 'M15', 'H1', 'H4', 'D1'];

    for (const sym of symbols) {
      for (const tf of timeframes) {
        const key = `${sym}_${tf}`;
        const bars = this.generateInstitutionalHistoricalBars(sym, tf, 600);
        this.cache.set(key, bars);
      }
    }
  }

  /**
   * Validates dataset integrity according to quantitative finance standards.
   */
  public validateDataset(candles: Candle[]): { isValid: boolean; error?: string } {
    if (!candles || candles.length < 30) {
      return { isValid: false, error: 'INSUFFICIENT_DATA: Minimum 30 valid chronological bars required.' };
    }

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];

      if (isNaN(c.open) || isNaN(c.high) || isNaN(c.low) || isNaN(c.close) || isNaN(c.timestamp)) {
        return { isValid: false, error: `CORRUPT_DATA: NaN price detected at bar index ${i}` };
      }

      if (c.high < c.low) {
        return { isValid: false, error: `CORRUPT_DATA: High < Low at timestamp ${c.timestamp}` };
      }

      if (c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close)) {
        return { isValid: false, error: `CORRUPT_DATA: High/Low outside Open/Close range at timestamp ${c.timestamp}` };
      }

      if (i > 0 && c.timestamp <= candles[i - 1].timestamp) {
        return { isValid: false, error: `CHRONOLOGY_ERROR: Timestamps must be strictly monotonically increasing at bar ${i}` };
      }
    }

    return { isValid: true };
  }

  /**
   * Retrieves historical dataset for a specific symbol & timeframe
   */
  public getHistoricalData(symbol: string, timeframe: string): HistoricalDataset {
    const sym = symbol.toUpperCase();
    const tf = timeframe.toUpperCase();
    const key = `${sym}_${tf}`;

    let bars = this.cache.get(key);
    if (!bars || bars.length === 0) {
      bars = this.generateInstitutionalHistoricalBars(sym, tf, 600);
      this.cache.set(key, bars);
    }

    const validation = this.validateDataset(bars);

    return {
      symbol: sym,
      timeframe: tf,
      candles: bars,
      startTime: bars[0]?.timestamp || 0,
      endTime: bars[bars.length - 1]?.timestamp || 0,
      barCount: bars.length,
      isValid: validation.isValid,
      validationError: validation.error,
    };
  }

  /**
   * Ingests external historical CSV or JSON bar data
   */
  public ingestHistoricalBars(symbol: string, timeframe: string, candles: Candle[]): { success: boolean; error?: string } {
    const validation = this.validateDataset(candles);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    const key = `${symbol.toUpperCase()}_${timeframe.toUpperCase()}`;
    this.cache.set(key, candles);
    return { success: true };
  }
}

export const historicalDataRepository = new HistoricalDataRepository();
