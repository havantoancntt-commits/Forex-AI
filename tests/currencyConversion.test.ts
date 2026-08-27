import { describe, it, expect } from 'vitest';
import { currencyConversionService } from '../server/domain/market/currencyConversionService';

describe('Currency Conversion & Position Sizing Service', () => {
  it('calculates standard pip value for EURUSD (direct match quote currency)', () => {
    const res = currencyConversionService.getPipValue('EURUSD', 1.0, 'USD', 'DEMO');
    expect(res.status).toBe('AVAILABLE');
    expect(res.contractSize).toBe(100000);
    expect(res.pipValue).toBe(10); // 10 USD per pip for 1 lot EURUSD
  });

  it('calculates position size based on risk and stop loss distance', () => {
    const sizing = currencyConversionService.calculatePositionSize({
      symbol: 'EURUSD',
      accountBalance: 100000,
      riskPercentage: 1.0, // $1,000 risk
      entryPrice: 1.0850,
      stopLossPrice: 1.0825, // 25 pips SL
      leverage: 100,
      accountCurrency: 'USD',
      mode: 'DEMO',
    });

    expect(sizing.isValid).toBe(true);
    expect(sizing.stopDistancePips).toBe(25);
    // Lots = 1000 / (25 * 10) = 4.0 lots
    expect(sizing.lots).toBe(4.0);
    expect(sizing.riskAmountUSD).toBe(1000);
  });

  it('rejects invalid or zero stop loss distance', () => {
    const sizing = currencyConversionService.calculatePositionSize({
      symbol: 'EURUSD',
      accountBalance: 100000,
      riskPercentage: 1.0,
      entryPrice: 1.0850,
      stopLossPrice: 1.0850, // 0 pips SL
      leverage: 100,
    });

    expect(sizing.isValid).toBe(false);
    expect(sizing.errorCode).toBe('INVALID_SL_DISTANCE');
  });

  it('fails closed for unsupported currency symbols', () => {
    const res = currencyConversionService.getPipValue('INVALID_XYZ', 1.0, 'USD', 'LIVE');
    expect(res.status).toBe('DATA_UNAVAILABLE');
    expect(res.pipValue).toBe(0);
  });
});
