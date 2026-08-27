# FOREX-AI Market Data & Quantitative Indicators

## 1. Truth & Integrity Principles
- **No Fake Live Data**: The platform strictly prohibits synthetic generation algorithms (`Math.random()`, `Math.sin()`, etc.) for live financial data feeds.
- **Feed Isolation**: `InstitutionalMarketDataProvider` maintains isolated storage for `LIVE` and `DEMO` modes.
- **Stale Quote Protection**: Quotes older than 10 seconds are automatically rejected for live execution to eliminate slippage risk.

## 2. Quantitative Indicators & SMC Engine
- **Deterministic Indicators (`/server/domain/market/technicalIndicators.ts`)**: Pure mathematical implementations of SMA, EMA, RSI (Wilder's), MACD (12, 26, 9), ATR (14), Bollinger Bands (20, 2), Stochastic Oscillator, CCI, and Pivot Points with zero look-ahead bias.
- **Smart Money Concepts (`/server/domain/market/marketStructureEngine.ts`)**: Automated fractal swing point detection, Break of Structure (BOS), Change of Character (CHOCH), Fair Value Gaps (FVG), and Multi-Timeframe Confluence Scoring.
- **Currency Conversion (`/server/domain/market/currencyConversionService.ts`)**: Direct, cross, and inverse quote-to-account currency conversions with precise pip value and position sizing calculations.
