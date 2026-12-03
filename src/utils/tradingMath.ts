import { ForexPairQuote } from '../types/trading';

export interface ContractSpec {
  contractSize: number;
  pipSize: number;
  digits: number;
  baseAsset: string;
  quoteAsset: string;
  minLot: number;
  maxLot: number;
  lotStep: number;
}

export const CONTRACT_SPECS: Record<string, ContractSpec> = {
  XAUUSD: { contractSize: 100, pipSize: 0.1, digits: 2, baseAsset: 'XAU', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  EURUSD: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'EUR', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  GBPUSD: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'GBP', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  USDJPY: { contractSize: 100000, pipSize: 0.01, digits: 3, baseAsset: 'USD', quoteAsset: 'JPY', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  AUDUSD: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'AUD', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  USDCAD: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'USD', quoteAsset: 'CAD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  USDCHF: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'USD', quoteAsset: 'CHF', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  NZDUSD: { contractSize: 100000, pipSize: 0.0001, digits: 5, baseAsset: 'NZD', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  BTCUSD: { contractSize: 1, pipSize: 1, digits: 2, baseAsset: 'BTC', quoteAsset: 'USD', minLot: 0.01, maxLot: 50, lotStep: 0.01 },
  ETHUSD: { contractSize: 10, pipSize: 0.1, digits: 2, baseAsset: 'ETH', quoteAsset: 'USD', minLot: 0.01, maxLot: 100, lotStep: 0.01 },
  SOLUSD: { contractSize: 100, pipSize: 0.01, digits: 3, baseAsset: 'SOL', quoteAsset: 'USD', minLot: 0.1, maxLot: 500, lotStep: 0.1 },
};

export function getContractSpec(symbol: string): ContractSpec {
  const sym = symbol.toUpperCase();
  if (CONTRACT_SPECS[sym]) return CONTRACT_SPECS[sym];
  const isJpy = sym.includes('JPY');
  return {
    contractSize: 100000,
    pipSize: isJpy ? 0.01 : 0.0001,
    digits: isJpy ? 3 : 5,
    baseAsset: sym.slice(0, 3) || 'EUR',
    quoteAsset: sym.slice(3, 6) || 'USD',
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
  };
}

/**
 * Exact pip value per 1.0 standard lot in USD, aligned with backend CurrencyConversionService.
 * Returns 0 when conversion bridge quote is unavailable instead of fabricating stale FX rates.
 */
export function getPipValuePerLotUSD(symbol: string, quotes: Pick<ForexPairQuote, 'symbol' | 'bid' | 'ask'>[]): number {
  const sym = symbol.toUpperCase();
  const spec = getContractSpec(sym);
  const rawPipInQuote = spec.pipSize * spec.contractSize; // EURUSD: 10, XAUUSD: 10, BTCUSD: 1, ETHUSD: 1, SOLUSD: 1

  if (spec.quoteAsset === 'USD') {
    return rawPipInQuote;
  }

  if (spec.baseAsset === 'USD') {
    const pairQuote = quotes.find(q => q.symbol === sym);
    if (!pairQuote || pairQuote.bid <= 0 || pairQuote.ask <= 0) {
      return 0;
    }
    const mid = (pairQuote.bid + pairQuote.ask) / 2;
    return rawPipInQuote / Math.max(mid, 0.0001);
  }

  const bridgeQuote = quotes.find(q => q.symbol === `${spec.quoteAsset}USD`);
  if (bridgeQuote && bridgeQuote.bid > 0 && bridgeQuote.ask > 0) {
    return rawPipInQuote * ((bridgeQuote.bid + bridgeQuote.ask) / 2);
  }

  const invBridgeQuote = quotes.find(q => q.symbol === `USD${spec.quoteAsset}`);
  if (invBridgeQuote && invBridgeQuote.bid > 0 && invBridgeQuote.ask > 0) {
    return rawPipInQuote / ((invBridgeQuote.bid + invBridgeQuote.ask) / 2);
  }

  return 0;
}

/**
 * Required margin in USD matching backend marketDataProvider.calculateMargin & CurrencyConversionService.
 * - quoteAsset === USD (EURUSD, XAUUSD, BTCUSD): lots * contractSize * price / leverage
 * - baseAsset === USD (USDJPY, USDCAD, USDCHF): lots * contractSize / leverage
 * - Cross pairs (EURGBP, EURJPY): lots * contractSize * baseToUsdRate / leverage
 */
export function calculateRequiredMarginUSD(
  symbol: string,
  lots: number,
  price: number,
  leverage: number = 100,
  quotes: Pick<ForexPairQuote, 'symbol' | 'bid' | 'ask'>[] = []
): number {
  const spec = getContractSpec(symbol);
  const lev = Math.max(1, leverage);
  const safePrice = price > 0 ? price : 0;

  let notionalUSD = 0;
  if (spec.quoteAsset === 'USD') {
    if (safePrice <= 0) return 0;
    notionalUSD = lots * spec.contractSize * safePrice;
  } else if (spec.baseAsset === 'USD') {
    notionalUSD = lots * spec.contractSize;
  } else {
    const baseBridge = quotes.find(q => q.symbol === `${spec.baseAsset}USD`);
    if (baseBridge && baseBridge.bid > 0 && baseBridge.ask > 0) {
      notionalUSD = lots * spec.contractSize * ((baseBridge.bid + baseBridge.ask) / 2);
    } else {
      const invBridge = quotes.find(q => q.symbol === `USD${spec.baseAsset}`);
      if (invBridge && invBridge.bid > 0 && invBridge.ask > 0) {
        notionalUSD = (lots * spec.contractSize) / ((invBridge.bid + invBridge.ask) / 2);
      } else {
        return 0;
      }
    }
  }

  return parseFloat((notionalUSD / lev).toFixed(2));
}

/**
 * Floor-rounded lot sizing so actual dollar risk never exceeds the user's chosen % or $ budget.
 */
export function calculateSafeRiskLotSize(
  targetDollarRisk: number,
  slPips: number,
  pipValuePerLot: number,
  minLot: number = 0.01,
  maxLot: number = 10.0,
  lotStep: number = 0.01
): number {
  if (!Number.isFinite(targetDollarRisk) || targetDollarRisk <= 0 || !Number.isFinite(slPips) || slPips <= 0 || !Number.isFinite(pipValuePerLot) || pipValuePerLot <= 0) {
    return minLot;
  }
  const rawLot = targetDollarRisk / (slPips * pipValuePerLot);
  const steps = Math.floor((rawLot + 1e-9) / lotStep);
  const floored = parseFloat((steps * lotStep).toFixed(2));
  return Math.max(minLot, Math.min(maxLot, floored));
}

/**
 * Format USD figures consistently in en-US style (comma thousands, dot decimal) regardless of browser locale.
 */
export function formatUsd(amount: number, maxDecimals: number = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  })}`;
}
