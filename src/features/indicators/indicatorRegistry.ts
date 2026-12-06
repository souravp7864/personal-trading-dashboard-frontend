import type { IndicatorDefinition } from "../../types/chart";

export const BUILTIN_INDICATORS: IndicatorDefinition[] = [
  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> PINE SCRIPT SPECIALTY
  // ───────────────────────────────────────────────────────────────────
  {
    id: "ema_cloud_signals_v6",
    name: "EMA Cloud + 1H BUY SELL Signal",
    shortName: "EMA Cloud",
    category: "overlay",
    group: "Trend & Signals",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Pine Script v6: EMA 100/200 dynamic trend cloud, volume-filtered 1H BUY/SELL signals with alerts",
    params: { len100: 100, len200: 200, volLen: 13 },
    colors: { ema100: "#26a69a", ema200: "#ef5350" },
    pineScript: `//@version=6
indicator("EMA Cloud + 1H BUY SELL Signal", overlay=true)

// === Inputs ===
len100  = input.int(100, "EMA 100 Length", minval=1)
len200  = input.int(200, "EMA 200 Length", minval=1)
volLen  = input.int(13,  "Volume SMA Length", minval=1)

// === Calculations ===
ema100  = ta.ema(close, len100)
ema200  = ta.ema(close, len200)
volSma  = ta.sma(volume, volLen)

// === Conditions ===
is1H         = timeframe.isminutes and timeframe.multiplier == 60
confirmed    = barstate.isconfirmed
greenCandle  = close > open
redCandle    = close < open
abovePrevHigh = close > high[1]
belowPrevLow  = close < low[1]
bullTrend    = ema100 > ema200
bearTrend    = ema100 < ema200
volCondition = volume > volume[1] and volume > volSma

// === Signals ===
buyCondition  = is1H and confirmed and greenCandle and abovePrevHigh and close > ema100 and bullTrend and volCondition
sellCondition = is1H and confirmed and redCandle and belowPrevLow and close < ema100 and bearTrend and volCondition

// === Plots ===
p1 = plot(ema100, "EMA 100", color=color.green, linewidth=2)
p2 = plot(ema200, "EMA 200", color=color.red, linewidth=2)
fill(p1, p2, color=color.new(bullTrend ? color.green : color.red, 80), title="EMA Cloud")

plotshape(buyCondition,  style=shape.labelup,   location=location.belowbar, color=color.green, size=size.normal, text="BUY")
plotshape(sellCondition, style=shape.labeldown,  location=location.abovebar, color=color.red,   size=size.normal, text="SELL")

// === Alerts ===
alertcondition(buyCondition,  title="BUY Alert",  message="BUY Signal on {{ticker}} at {{close}}")
alertcondition(sellCondition, title="SELL Alert", message="SELL Signal on {{ticker}} at {{close}}")
`,
  },
  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> VOLUME
  // ───────────────────────────────────────────────────────────────────
  {
    id: "volume",
    name: "Volume",
    shortName: "Vol",
    category: "volume",
    group: "Volume",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Displays trading volume as a histogram at the bottom of the chart.",
    params: { showMA: true, maPeriod: 20 },
    colors: { up: "rgba(38, 166, 154, 0.45)", down: "rgba(239, 83, 80, 0.45)", ma: "#2962ff" },
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> TECHNICALS -> INDICATORS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "sma",
    name: "Simple Moving Average",
    shortName: "SMA",
    category: "overlay",
    group: "Moving Averages",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Calculates the average price of an asset over a specified number of periods.",
    params: { period: 20 },
    colors: { line: "#2962ff" },
  },
  {
    id: "ema",
    name: "Exponential Moving Average",
    shortName: "EMA",
    category: "overlay",
    group: "Moving Averages",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Gives greater weight to recent prices to react faster to price changes.",
    params: { period: 20 },
    colors: { line: "#ff9800" },
  },
  {
    id: "wma",
    name: "Weighted Moving Average",
    shortName: "WMA",
    category: "overlay",
    group: "Moving Averages",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Applies a linearly decreasing weight to older price data.",
    params: { period: 20 },
    colors: { line: "#ab47bc" },
  },
  {
    id: "alma",
    name: "Arnaud Legoux Moving Average",
    shortName: "ALMA",
    category: "overlay",
    group: "Moving Averages",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Uses a Gaussian filter to reduce lag while preserving smoothness.",
    params: { windowSize: 9, offset: 0.85, sigma: 6 },
    colors: { line: "#00e676" },
  },
  {
    id: "vwap",
    name: "Volume Weighted Average Price",
    shortName: "VWAP",
    category: "overlay",
    group: "Volume",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Measures the average price traded, weighted by both volume and price.",
    params: {},
    colors: { line: "#ffeb3b" },
  },
  {
    id: "bollinger",
    name: "Bollinger Bands",
    shortName: "BB",
    category: "overlay",
    group: "Volatility",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Consists of an SMA middle band with upper and lower standard deviation bands.",
    params: { period: 20, stdDev: 2 },
    colors: { upper: "#26a69a", middle: "#ff9800", lower: "#ef5350" },
  },
  {
    id: "ichimoku",
    name: "Ichimoku Cloud",
    shortName: "Ichimoku",
    category: "overlay",
    group: "Trend",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Defines support and resistance, gauges momentum, and provides trading signals.",
    params: { conversion: 9, base: 26, spanB: 52 },
    colors: {
      tenkan: "#2962ff",
      kijun: "#e91e63",
      senkouA: "#4caf50",
      senkouB: "#f44336",
    },
  },
  {
    id: "rsi",
    name: "Relative Strength Index",
    shortName: "RSI",
    category: "oscillator",
    group: "Oscillators",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Momentum oscillator measuring speed and magnitude of recent price movements (0–100).",
    params: { period: 14 },
    colors: { line: "#b388ff" },
  },
  {
    id: "macd",
    name: "Moving Average Convergence Divergence",
    shortName: "MACD",
    category: "oscillator",
    group: "Oscillators",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Trend-following momentum indicator comparing short-term and long-term EMAs.",
    params: { fast: 12, slow: 26, signal: 9 },
    colors: { macd: "#2962ff", signal: "#ff9800" },
  },
  {
    id: "stoch_rsi",
    name: "Stochastic RSI",
    shortName: "Stoch RSI",
    category: "oscillator",
    group: "Oscillators",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Applies the Stochastic oscillator formula to RSI values rather than standard price data.",
    params: { rsiPeriod: 14, stochPeriod: 14, kPeriod: 3, dPeriod: 3 },
    colors: { k: "#2962ff", d: "#ff9800" },
  },
  {
    id: "atr",
    name: "Average True Range",
    shortName: "ATR",
    category: "oscillator",
    group: "Volatility",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Measures market volatility by decomposing the entire range of an asset price.",
    params: { period: 14 },
    colors: { line: "#00bcd4" },
  },
  {
    id: "acc_dist",
    name: "Accumulation/Distribution",
    shortName: "A/D",
    category: "oscillator",
    group: "Volume",
    sidebarCategory: "Technicals",
    pill: "Indicators",
    description: "Cumulative indicator using volume and price to assess buying/selling pressure.",
    params: {},
    colors: { line: "#ff4081" },
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> TECHNICALS -> STRATEGIES
  // ───────────────────────────────────────────────────────────────────
  {
    id: "strat_sma_cross",
    name: "SMA Cross Strategy (9/21)",
    shortName: "SMA Cross",
    category: "overlay",
    group: "Trend Strategy",
    sidebarCategory: "Technicals",
    pill: "Strategies",
    description: "Executes long entries on bullish SMA cross (Fast 9 > Slow 21) and exits on bearish cross.",
    params: { fast: 9, slow: 21 },
    colors: { fast: "#26a69a", slow: "#ef5350" },
  },
  {
    id: "strat_rsi_rev",
    name: "RSI Reversal Strategy (30/70)",
    shortName: "RSI Strategy",
    category: "oscillator",
    group: "Mean Reversion",
    sidebarCategory: "Technicals",
    pill: "Strategies",
    description: "Signals oversold bounce long entries when RSI crosses above 30, and short below 70.",
    params: { period: 14, lower: 30, upper: 70 },
    colors: { line: "#b388ff" },
  },
  {
    id: "strat_macd_mom",
    name: "MACD Momentum Cross Strategy",
    shortName: "MACD Strategy",
    category: "oscillator",
    group: "Momentum Strategy",
    sidebarCategory: "Technicals",
    pill: "Strategies",
    description: "Triggers on MACD Line crossing Signal line with confirmation histogram expansion.",
    params: { fast: 12, slow: 26, signal: 9 },
    colors: { macd: "#2962ff", signal: "#ff9800" },
  },
  {
    id: "strat_bb_breakout",
    name: "Bollinger Bands Breakout Strategy",
    shortName: "BB Strategy",
    category: "overlay",
    group: "Volatility Strategy",
    sidebarCategory: "Technicals",
    pill: "Strategies",
    description: "Trades volatility expansion when candle close breaks above Upper BB after a squeeze.",
    params: { period: 20, stdDev: 2 },
    colors: { upper: "#26a69a", middle: "#ff9800", lower: "#ef5350" },
  },
  {
    id: "strat_supertrend",
    name: "SuperTrend 10/3 Trend-Following",
    shortName: "SuperTrend Strat",
    category: "overlay",
    group: "Trend Strategy",
    sidebarCategory: "Technicals",
    pill: "Strategies",
    description: "ATR-based dynamic trailing stop strategy identifying sustained uptrend and downtrend regimes.",
    params: { period: 10, multiplier: 3 },
    colors: { line: "#26a69a" },
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> TECHNICALS -> PROFILES
  // ───────────────────────────────────────────────────────────────────
  {
    id: "vol_profile",
    name: "Session Volume Profile",
    shortName: "Volume Profile",
    category: "overlay",
    group: "Volume Profiles",
    sidebarCategory: "Technicals",
    pill: "Profiles",
    description: "Displays trading activity over specified session periods at exact price nodes.",
    params: {},
    colors: { line: "#90caf9" },
    isPro: true,
  },
  {
    id: "fixed_range_vp",
    name: "Fixed Range Volume Profile",
    shortName: "Fixed VP",
    category: "overlay",
    group: "Volume Profiles",
    sidebarCategory: "Technicals",
    pill: "Profiles",
    description: "Calculates Point of Control (POC), Value Area High (VAH), and Value Area Low (VAL).",
    params: {},
    colors: { line: "#64b5f6" },
    isPro: true,
  },
  {
    id: "visible_range_vp",
    name: "Visible Range Volume Profile",
    shortName: "Visible VP",
    category: "overlay",
    group: "Volume Profiles",
    sidebarCategory: "Technicals",
    pill: "Profiles",
    description: "Dynamically plots volume distribution for all candles visible in the current viewport.",
    params: {},
    colors: { line: "#42a5f5" },
    isPro: true,
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> TECHNICALS -> PATTERNS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "pattern_double",
    name: "Double Top / Double Bottom Detector",
    shortName: "Double Top/Bottom",
    category: "overlay",
    group: "Chart Patterns",
    sidebarCategory: "Technicals",
    pill: "Patterns",
    description: "Automated pattern recognition for M-shape double tops and W-shape double bottoms.",
    params: { threshold: 0.03 },
    colors: { line: "#ffd700" },
    isPro: true,
  },
  {
    id: "pattern_hs",
    name: "Head and Shoulders Pattern",
    shortName: "H&S Pattern",
    category: "overlay",
    group: "Chart Patterns",
    sidebarCategory: "Technicals",
    pill: "Patterns",
    description: "Identifies left shoulder, head, and right shoulder reversal formations with neckline projection.",
    params: {},
    colors: { line: "#ffb74d" },
    isPro: true,
  },
  {
    id: "pattern_engulfing",
    name: "Bullish & Bearish Engulfing Candles",
    shortName: "Engulfing",
    category: "overlay",
    group: "Candlestick Patterns",
    sidebarCategory: "Technicals",
    pill: "Patterns",
    description: "Highlights high-probability two-candle reversal engulfing structures on key support/resistance.",
    params: {},
    colors: { line: "#26a69a" },
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> TECHNICALS -> OPTIONS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "options_iv",
    name: "Implied Volatility Rank (IV Rank)",
    shortName: "IV Rank",
    category: "oscillator",
    group: "Options & Derivatives",
    sidebarCategory: "Technicals",
    pill: "Options",
    description: "Percentile measure comparing current implied volatility against the annual IV range (0–100).",
    params: { lookback: 252 },
    colors: { line: "#e040fb" },
    isPro: true,
  },
  {
    id: "options_hv",
    name: "Historical 30-Day Volatility (HV30)",
    shortName: "HV 30",
    category: "oscillator",
    group: "Options & Derivatives",
    sidebarCategory: "Technicals",
    pill: "Options",
    description: "Annualized standard deviation of daily log returns over the past 30 trading days.",
    params: { period: 30 },
    colors: { line: "#00e5ff" },
  },
  {
    id: "options_pc",
    name: "Put/Call Volume Ratio",
    shortName: "P/C Ratio",
    category: "oscillator",
    group: "Options & Derivatives",
    sidebarCategory: "Technicals",
    pill: "Options",
    description: "Measures overall derivatives market sentiment by comparing put option volume to call option volume.",
    params: {},
    colors: { line: "#ff9100" },
    isPro: true,
  },

  // ───────────────────────────────────────────────────────────────────
  // BUILT-IN -> FUNDAMENTALS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "fund_24h_vol",
    name: "24-Hour Rolling Volume & Turnover",
    shortName: "24h Volume",
    category: "oscillator",
    group: "Fundamentals",
    sidebarCategory: "Fundamentals",
    pill: "Indicators",
    description: "Tracks exchange aggregate base and quote volume turnover over the trailing 24 hours.",
    params: {},
    colors: { line: "#00b0ff" },
  },
  {
    id: "fund_orderbook",
    name: "Orderbook Liquidity Imbalance",
    shortName: "Book Imbalance",
    category: "oscillator",
    group: "Market Microstructure",
    sidebarCategory: "Fundamentals",
    pill: "Indicators",
    description: "Evaluates the bid-ask volume differential across top 20 orderbook depth levels.",
    params: {},
    colors: { line: "#76ff03" },
  },
  {
    id: "fund_range",
    name: "Daily Price Range & Amplitude",
    shortName: "Daily Range",
    category: "oscillator",
    group: "Fundamentals",
    sidebarCategory: "Fundamentals",
    pill: "Indicators",
    description: "Monitors daily high-to-low percentage spread compared to 30-day median volatility.",
    params: {},
    colors: { line: "#ffc400" },
  },

  // ───────────────────────────────────────────────────────────────────
  // PERSONAL -> MY SCRIPTS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "my_script_cloud",
    name: "Custom 20/50 Trend Ribbon",
    shortName: "Trend Ribbon",
    category: "overlay",
    group: "User Scripts",
    sidebarCategory: "My scripts",
    pill: "Indicators",
    author: "User",
    description: "Dual EMA dynamic trend ribbon highlighting trend acceleration and exhaustion zones.",
    params: { fast: 20, slow: 50 },
    colors: { line: "#2962ff" },
  },
  {
    id: "my_script_rsi",
    name: "Custom Multi-Timeframe RSI Filter",
    shortName: "MTF RSI",
    category: "oscillator",
    group: "User Scripts",
    sidebarCategory: "My scripts",
    pill: "Indicators",
    author: "User",
    description: "Custom user script calculating RSI combined with volume momentum confirmation.",
    params: { period: 14 },
    colors: { line: "#b388ff" },
  },
  {
    id: "my_script_supertrend",
    name: "Custom SuperTrend Volatility Filter",
    shortName: "SuperTrend Custom",
    category: "overlay",
    group: "User Scripts",
    sidebarCategory: "My scripts",
    pill: "Strategies",
    author: "User",
    description: "My custom trailing ATR stop algorithm built in the custom script workspace.",
    params: { period: 10, mult: 3 },
    colors: { line: "#26a69a" },
  },

  // ───────────────────────────────────────────────────────────────────
  // PERSONAL -> PURCHASED
  // ───────────────────────────────────────────────────────────────────
  {
    id: "purchased_orderflow",
    name: "OrderFlow Pro Footprint & Delta Suite",
    shortName: "OrderFlow Pro",
    category: "overlay",
    group: "Premium",
    sidebarCategory: "Purchased",
    pill: "Indicators",
    author: "DeltaTrading",
    description: "Licensed institutional delta, absorption clusters, and liquidity bid/ask footprint viewer.",
    params: {},
    colors: { line: "#ffd700" },
    isPro: true,
  },

  // ───────────────────────────────────────────────────────────────────
  // COMMUNITY -> EDITORS' PICKS
  // ───────────────────────────────────────────────────────────────────
  {
    id: "comm_supertrend",
    name: "SuperTrend [KivancOzbilgic]",
    shortName: "SuperTrend",
    category: "overlay",
    group: "Trend",
    sidebarCategory: "Editors' picks",
    pill: "Indicators",
    author: "KivancOzbilgic",
    description: "The most widely used community trend filter based on true ATR distance.",
    params: { period: 10, multiplier: 3 },
    colors: { line: "#26a69a" },
  },
  {
    id: "comm_hull",
    name: "Hull Suite [InSilico]",
    shortName: "Hull Suite",
    category: "overlay",
    group: "Moving Averages",
    sidebarCategory: "Editors' picks",
    pill: "Indicators",
    author: "InSilico",
    description: "Smooth Hull Moving Average color-band suite for lag-free directional bias.",
    params: { period: 16 },
    colors: { line: "#00e676" },
  },
  {
    id: "comm_chandelier",
    name: "Chandelier Exit [Everget]",
    shortName: "Chandelier",
    category: "overlay",
    group: "Volatility",
    sidebarCategory: "Editors' picks",
    pill: "Indicators",
    author: "Everget",
    description: "Dynamic trailing stop line based on highest high minus an ATR multiple.",
    params: { period: 22, mult: 3 },
    colors: { line: "#ef5350" },
  },
  {
    id: "comm_wavetrend",
    name: "WaveTrend Oscillator [LazyBear]",
    shortName: "WaveTrend",
    category: "oscillator",
    group: "Oscillators",
    sidebarCategory: "Editors' picks",
    pill: "Indicators",
    author: "LazyBear",
    description: "Famous community momentum oscillator designed to catch local cycle tops and bottoms.",
    params: { channelLength: 10, avgLength: 21 },
    colors: { line: "#26c6da" },
  },

  // ───────────────────────────────────────────────────────────────────
  // COMMUNITY -> TOP
  // ───────────────────────────────────────────────────────────────────
  {
    id: "comm_smc",
    name: "Smart Money Concepts [LuxAlgo]",
    shortName: "SMC",
    category: "overlay",
    group: "Market Structure",
    sidebarCategory: "Top",
    pill: "Indicators",
    author: "LuxAlgo",
    description: "Detects Break of Structure (BOS), Change of Character (CHoCH), and Order Blocks.",
    params: {},
    colors: { line: "#ffd54f" },
    isPro: true,
  },
  {
    id: "comm_support_res",
    name: "Support and Resistance Dynamic Levels",
    shortName: "S/R Levels",
    category: "overlay",
    group: "Technicals",
    sidebarCategory: "Top",
    pill: "Indicators",
    author: "TradingView",
    description: "Automatically computes historical pivot clusters as horizontal support/resistance zones.",
    params: { period: 15 },
    colors: { line: "#90caf9" },
  },
  {
    id: "comm_orderblocks",
    name: "Liquidity & Order Blocks Detector",
    shortName: "Order Blocks",
    category: "overlay",
    group: "Technicals",
    sidebarCategory: "Top",
    pill: "Indicators",
    author: "AlgoAlpha",
    description: "Identifies institutional order blocks preceding major impulsive price movements.",
    params: {},
    colors: { line: "#ab47bc" },
    isPro: true,
  },

  // ───────────────────────────────────────────────────────────────────
  // COMMUNITY -> TRENDING
  // ───────────────────────────────────────────────────────────────────
  {
    id: "comm_fvg",
    name: "Fair Value Gap (FVG) Matrix",
    shortName: "FVG",
    category: "overlay",
    group: "Market Structure",
    sidebarCategory: "Trending",
    pill: "Indicators",
    author: "Nephew_Sam",
    description: "Highlights 3-candle price imbalances and fair value gaps as unmitigated magnets.",
    params: {},
    colors: { line: "#ff7043" },
    isPro: true,
  },
  {
    id: "comm_trendlines",
    name: "Trendlines with Breaks [LuxAlgo]",
    shortName: "Trendlines",
    category: "overlay",
    group: "Trend",
    sidebarCategory: "Trending",
    pill: "Indicators",
    author: "LuxAlgo",
    description: "Calculates algorithmic trendlines and emits breakout signals with slope filtration.",
    params: { length: 14 },
    colors: { line: "#29b6f6" },
    isPro: true,
  },
  {
    id: "comm_vwmacd",
    name: "Volume Weighted MACD",
    shortName: "VW-MACD",
    category: "oscillator",
    group: "Volume",
    sidebarCategory: "Trending",
    pill: "Indicators",
    author: "Buffy",
    description: "Weights moving averages by volume traded to enhance MACD signal quality.",
    params: { fast: 12, slow: 26, signal: 9 },
    colors: { line: "#26a69a" },
  },
];
