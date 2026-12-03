import { marketDataProvider, PAIR_CONFIGS } from './marketDataProvider';
import { DataMode } from './types';

export interface CurrencyConversionResult {
  pipValue: number;
  tickValue: number;
  contractSize: number;
  conversionRate: number;
  quoteCurrency: string;
  accountCurrency: string;
  isRateEstimated: boolean;
  status: 'AVAILABLE' | 'DATA_UNAVAILABLE' | 'STALE_DATA' | 'INVALID_RATE' | 'UNSUPPORTED_SYMBOL' | 'MARKET_CLOSED';
  errorCode?: string;
}

export interface PositionSizingCalculation {
  lots: number;
  riskAmountUSD: number;
  stopDistancePips: number;
  pipValueUSD: number;
  requiredMarginUSD: number;
  marginLevelAfterTrade: number;
  isValid: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export class CurrencyConversionService {
  private isQuoteFreshAndValid(quote: any, mode: DataMode): { valid: boolean; status: CurrencyConversionResult['status'] } {
    if (!quote || !Number.isFinite(quote.mid) || quote.mid <= 0) {
      return { valid: false, status: 'INVALID_RATE' };
    }
    if (mode === 'LIVE') {
      const ts = quote.receivedAt || quote.timestamp || 0;
      if (quote.feedStatus === 'STALE' || quote.feedStatus === 'DISCONNECTED' || (ts > 0 && Date.now() - ts > 15000)) {
        return { valid: false, status: 'STALE_DATA' };
      }
    }
    return { valid: true, status: 'AVAILABLE' };
  }

  /**
   * Compute notional exposure in USD using real instrument contract sizes (e.g., XAUUSD=100oz, BTCUSD=1, EURUSD=100k)
   */
  public getInstrumentExposureUSD(symbol: string, lots: number, mode: DataMode = 'LIVE'): number {
    const config = PAIR_CONFIGS[symbol.toUpperCase()];
    if (!config || !Number.isFinite(lots) || lots <= 0) return 0;

    if (config.baseAsset === 'USD') {
      return lots * config.contractSize;
    }

    if (config.quoteAsset === 'USD') {
      const quote = marketDataProvider.getQuote(symbol, mode);
      if (!quote || !Number.isFinite(quote.mid) || quote.mid <= 0) return 0;
      return lots * config.contractSize * quote.mid;
    }

    const baseBridge = marketDataProvider.getQuote(`${config.baseAsset}USD`, mode);
    if (baseBridge && Number.isFinite(baseBridge.mid) && baseBridge.mid > 0) {
      return lots * config.contractSize * baseBridge.mid;
    }

    const invBaseBridge = marketDataProvider.getQuote(`USD${config.baseAsset}`, mode);
    if (invBaseBridge && Number.isFinite(invBaseBridge.mid) && invBaseBridge.mid > 0) {
      return (lots * config.contractSize) / invBaseBridge.mid;
    }

    return 0;
  }

  /**
   * Calculate exact pip value in user account currency (default USD)
   */
  public getPipValue(
    symbol: string,
    lots: number,
    accountCurrency: string = 'USD',
    mode: DataMode = 'LIVE'
  ): CurrencyConversionResult {
    const config = PAIR_CONFIGS[symbol.toUpperCase()];
    if (!config) {
      return {
        pipValue: 0,
        tickValue: 0,
        contractSize: 0,
        conversionRate: 0,
        quoteCurrency: 'USD',
        accountCurrency,
        isRateEstimated: false,
        status: 'DATA_UNAVAILABLE',
        errorCode: 'UNSUPPORTED_SYMBOL',
      };
    }

    const contractSize = config.contractSize;
    const pipMultiplier = config.pipMultiplier;
    const quoteCurrency = config.quoteAsset;
    const baseAsset = config.baseAsset;

    // 1 pip in quote currency per 1 contract = (1 / pipMultiplier) * contractSize
    // For EURUSD: 0.0001 * 100,000 = 10 USD per standard lot
    const rawPipValueInQuote = (1 / pipMultiplier) * contractSize * lots;
    const rawTickValueInQuote = (1 / Math.pow(10, config.digits)) * contractSize * lots;

    // Direct match: quote currency is already account currency
    if (quoteCurrency === accountCurrency) {
      return {
        pipValue: parseFloat(rawPipValueInQuote.toFixed(2)),
        tickValue: parseFloat(rawTickValueInQuote.toFixed(2)),
        contractSize,
        conversionRate: 1.0,
        quoteCurrency,
        accountCurrency,
        isRateEstimated: false,
        status: 'AVAILABLE',
      };
    }

    // Direct Conversion via Pair (e.g. USDJPY where quote is JPY, account is USD -> conversion rate = 1 / USDJPY)
    if (baseAsset === accountCurrency && quoteCurrency !== accountCurrency) {
      const quote = marketDataProvider.getQuote(symbol, mode);
      if (!quote) {
        return {
          pipValue: 0,
          tickValue: 0,
          contractSize,
          conversionRate: 0,
          quoteCurrency,
          accountCurrency,
          isRateEstimated: false,
          status: 'DATA_UNAVAILABLE',
        };
      }
      const check = this.isQuoteFreshAndValid(quote, mode);
      if (!check.valid) {
        return {
          pipValue: 0,
          tickValue: 0,
          contractSize,
          conversionRate: 0,
          quoteCurrency,
          accountCurrency,
          isRateEstimated: false,
          status: check.status,
        };
      }

      const conversionRate = 1 / quote.mid;
      const convertedPipVal = rawPipValueInQuote * conversionRate;
      const convertedTickVal = rawTickValueInQuote * conversionRate;

      return {
        pipValue: parseFloat(convertedPipVal.toFixed(2)),
        tickValue: parseFloat(convertedTickVal.toFixed(2)),
        contractSize,
        conversionRate: parseFloat(conversionRate.toFixed(6)),
        quoteCurrency,
        accountCurrency,
        isRateEstimated: false,
        status: 'AVAILABLE',
      };
    }

    // Cross Pair Conversion (e.g. EURGBP where quote is GBP, account is USD -> requires GBPUSD rate)
    const bridgeSymbol = `${quoteCurrency}${accountCurrency}`;
    const bridgeQuote = marketDataProvider.getQuote(bridgeSymbol, mode);

    if (bridgeQuote) {
      const check = this.isQuoteFreshAndValid(bridgeQuote, mode);
      if (check.valid) {
        const conversionRate = bridgeQuote.mid;
        const convertedPipVal = rawPipValueInQuote * conversionRate;
        const convertedTickVal = rawTickValueInQuote * conversionRate;

        return {
          pipValue: parseFloat(convertedPipVal.toFixed(2)),
          tickValue: parseFloat(convertedTickVal.toFixed(2)),
          contractSize,
          conversionRate: parseFloat(conversionRate.toFixed(6)),
          quoteCurrency,
          accountCurrency,
          isRateEstimated: false,
          status: 'AVAILABLE',
        };
      }
    }

    // Inverse Bridge (e.g. USDCHF where quote is CHF, account is USD -> 1 / USDCHF)
    const inverseBridge = `${accountCurrency}${quoteCurrency}`;
    const invQuote = marketDataProvider.getQuote(inverseBridge, mode);
    if (invQuote) {
      const check = this.isQuoteFreshAndValid(invQuote, mode);
      if (check.valid) {
        const conversionRate = 1 / invQuote.mid;
        const convertedPipVal = rawPipValueInQuote * conversionRate;
        const convertedTickVal = rawTickValueInQuote * conversionRate;

        return {
          pipValue: parseFloat(convertedPipVal.toFixed(2)),
          tickValue: parseFloat(convertedTickVal.toFixed(2)),
          contractSize,
          conversionRate: parseFloat(conversionRate.toFixed(6)),
          quoteCurrency,
          accountCurrency,
          isRateEstimated: false,
          status: 'AVAILABLE',
        };
      }
      return {
        pipValue: 0,
        tickValue: 0,
        contractSize,
        conversionRate: 0,
        quoteCurrency,
        accountCurrency,
        isRateEstimated: false,
        status: check.status,
      };
    }

    // Fail closed if conversion cannot be deterministically resolved
    return {
      pipValue: 0,
      tickValue: 0,
      contractSize,
      conversionRate: 0,
      quoteCurrency,
      accountCurrency,
      isRateEstimated: false,
      status: 'DATA_UNAVAILABLE',
    };
  }

  /**
   * Deterministic Position Sizing based on Account Risk % and Stop Loss distance
   */
  public calculatePositionSize(params: {
    symbol: string;
    accountBalance: number;
    riskPercentage: number;
    entryPrice: number;
    stopLossPrice: number;
    leverage: number;
    accountCurrency?: string;
    mode?: DataMode;
  }): PositionSizingCalculation {
    const {
      symbol,
      accountBalance,
      riskPercentage,
      entryPrice,
      stopLossPrice,
      leverage,
      accountCurrency = 'USD',
      mode = 'LIVE',
    } = params;

    const config = PAIR_CONFIGS[symbol.toUpperCase()];
    if (!config) {
      return {
        lots: 0,
        riskAmountUSD: 0,
        stopDistancePips: 0,
        pipValueUSD: 0,
        requiredMarginUSD: 0,
        marginLevelAfterTrade: 0,
        isValid: false,
        errorCode: 'UNSUPPORTED_SYMBOL',
        errorMessage: `Symbol ${symbol} is not configured in currency conversion registry.`,
      };
    }

    if (entryPrice <= 0 || stopLossPrice <= 0 || entryPrice === stopLossPrice) {
      return {
        lots: 0,
        riskAmountUSD: 0,
        stopDistancePips: 0,
        pipValueUSD: 0,
        requiredMarginUSD: 0,
        marginLevelAfterTrade: 0,
        isValid: false,
        errorCode: 'INVALID_SL_DISTANCE',
        errorMessage: 'Entry price and Stop Loss must be positive and non-equal.',
      };
    }

    const stopDistancePrice = Math.abs(entryPrice - stopLossPrice);
    const stopDistancePips = parseFloat((stopDistancePrice * config.pipMultiplier).toFixed(1));

    if (stopDistancePips < 1.0) {
      return {
        lots: 0,
        riskAmountUSD: 0,
        stopDistancePips,
        pipValueUSD: 0,
        requiredMarginUSD: 0,
        marginLevelAfterTrade: 0,
        isValid: false,
        errorCode: 'SL_TOO_TIGHT',
        errorMessage: `Stop loss distance (${stopDistancePips} pips) is too tight. Minimum is 1.0 pip.`,
      };
    }

    const riskAmount = (accountBalance * (riskPercentage / 100));

    // Get 1 standard lot pip value
    const conv1Lot = this.getPipValue(symbol, 1.0, accountCurrency, mode);
    if (conv1Lot.status !== 'AVAILABLE' || conv1Lot.pipValue <= 0) {
      return {
        lots: 0,
        riskAmountUSD: riskAmount,
        stopDistancePips,
        pipValueUSD: 0,
        requiredMarginUSD: 0,
        marginLevelAfterTrade: 0,
        isValid: false,
        errorCode: 'CONVERSION_RATE_UNAVAILABLE',
        errorMessage: `Cannot determine exact pip value conversion for ${symbol} in ${mode} mode.`,
      };
    }

    // Raw calculated lots = Risk Amount / (Stop Distance Pips * 1-Lot Pip Value)
    const rawLots = riskAmount / (stopDistancePips * conv1Lot.pipValue);
    // Step quantize lots to broker lotStep (e.g. 0.01)
    const step = config.lotStep || 0.01;
    const clampedLots = Math.max(
      config.minLot,
      Math.min(config.maxLot, Math.floor(rawLots / step) * step)
    );
    const finalLots = parseFloat(clampedLots.toFixed(2));

    const finalPipValue = parseFloat((conv1Lot.pipValue * finalLots).toFixed(2));
    const effectiveRiskUSD = parseFloat((stopDistancePips * finalPipValue).toFixed(2));

    // Calculate required margin in account currency (USD):
    // - quoteAsset === USD (e.g. EURUSD, XAUUSD, BTCUSD): notionalUSD = lots * contractSize * entryPrice
    // - baseAsset === USD (e.g. USDJPY, USDCAD, USDCHF): notionalUSD = lots * contractSize
    // - Cross pairs (e.g. EURGBP, EURJPY): notionalUSD = lots * contractSize * baseToUsdRate
    let notionalUSD = 0;
    if (config.quoteAsset === accountCurrency) {
      notionalUSD = finalLots * config.contractSize * entryPrice;
    } else if (config.baseAsset === accountCurrency) {
      notionalUSD = finalLots * config.contractSize;
    } else {
      const baseBridge = marketDataProvider.getQuote(`${config.baseAsset}${accountCurrency}`, mode);
      if (baseBridge && baseBridge.mid > 0) {
        notionalUSD = finalLots * config.contractSize * baseBridge.mid;
      } else {
        const invBaseBridge = marketDataProvider.getQuote(`${accountCurrency}${config.baseAsset}`, mode);
        if (!invBaseBridge || invBaseBridge.mid <= 0) {
          return {
            lots: 0,
            riskAmountUSD: riskAmount,
            stopDistancePips,
            pipValueUSD: finalPipValue,
            requiredMarginUSD: 0,
            marginLevelAfterTrade: 0,
            isValid: false,
            errorCode: 'CONVERSION_RATE_UNAVAILABLE',
            errorMessage: `Cannot determine base-to-${accountCurrency} margin conversion rate for ${symbol} in ${mode} mode.`,
          };
        }
        notionalUSD = (finalLots * config.contractSize) / invBaseBridge.mid;
      }
    }

    const requiredMargin = parseFloat((notionalUSD / Math.max(1, leverage)).toFixed(2));
    const marginLevel = requiredMargin > 0 ? parseFloat(((accountBalance / requiredMargin) * 100).toFixed(2)) : 9999;

    return {
      lots: finalLots,
      riskAmountUSD: effectiveRiskUSD,
      stopDistancePips,
      pipValueUSD: finalPipValue,
      requiredMarginUSD: requiredMargin,
      marginLevelAfterTrade: marginLevel,
      isValid: finalLots >= config.minLot && requiredMargin < accountBalance,
      errorMessage: requiredMargin >= accountBalance ? 'Insufficient balance for required margin' : undefined,
    };
  }
}

export const currencyConversionService = new CurrencyConversionService();
