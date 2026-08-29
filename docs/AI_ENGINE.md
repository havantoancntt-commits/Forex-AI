# 🤖 ForexAI AI & Quantitative Engine Specification

## 1. Overview
The ForexAI AI Engine provides institutional-grade market synthesis, regime classification, and Smart Money Concepts (SMC) order confluence using Google Gemini 2.5 Flash models combined with deterministic quantitative algorithms.

---

## 2. Quantitative & SMC Subsystem

### 2.1 Smart Money Concepts (SMC)
- **Order Block (OB) Identification**: Identifies institutional footprints at supply/demand inflection points where high-volume displacement occurred.
- **Fair Value Gap (FVG)**: Detects 3-candle imbalance ranges ($High[i-2] < Low[i]$ for Bullish FVG).
- **Market Structure Shift**: Flags Break of Structure (BOS) and Change of Character (CHOCH) dynamically across multiple timeframes (M15, H1, H4, D1).

### 2.2 Mathematical Indicator Engine
- Pure deterministic implementations of:
  - Exponential Moving Average (EMA 9, 21, 50, 200)
  - Relative Strength Index (RSI 14) with Wilders Smoothing
  - Moving Average Convergence Divergence (MACD 12/26/9)
  - Bollinger Bands (20 period, 2.0 standard deviations)
  - Average True Range (ATR 14) for dynamic volatility estimation
  - SuperTrend (10 period, 3.0 multiplier)

---

## 3. Gemini 2.5 Flash Institutional Guardrails

The LLM is invoked strictly in server-side isolation with mandatory JSON schema enforcement and rigorous financial validation.

### Schema Contract
```json
{
  "sentiment": "BULLISH" | "BEARISH" | "NEUTRAL",
  "confluenceScore": 88,
  "marketStructure": "H1 Bullish Order Block Retest with Clean Liquidity Sweep",
  "tradeThesis": "Institutional buying pressure at key demand zone with dollar weakness confluence",
  "recommendedAction": "BUY",
  "suggestedStopLoss": 1.08200,
  "suggestedTakeProfit": 1.09650,
  "riskRewardRatio": 2.45,
  "macroFactors": [
    "DXY Dollar Index weakness following dovish rate expectations",
    "Commitment of Traders (COT) report shows institutional long expansion"
  ]
}
```

### Mathematical Anti-Hallucination Invariants
- **BUY Orders**: $\text{StopLoss} < \text{Entry Price} < \text{TakeProfit}$
- **SELL Orders**: $\text{StopLoss} > \text{Entry Price} > \text{TakeProfit}$
- **Minimum Confluence Gate**: Minimum score $\ge 70$ required for automated signal generation.
- **Safety Fallback**: If Gemini API encounters rate limits or network degradation, the engine seamlessly transitions to local mathematical indicator fallback with zero user disruption.
