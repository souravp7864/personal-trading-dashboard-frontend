export interface PineTemplate {
  id: string;
  name: string;
  description: string;
  code: string;
}

export const PINE_TEMPLATES: PineTemplate[] = [
  {
    id: "ema_cloud_signals_v6",
    name: "EMA Cloud + 1H BUY SELL Signal v6",
    description: "Pine Script v6: EMA 100/200 cloud, volume-filtered 1H BUY/SELL signals with alerts",
    code: `//@version=6
indicator("EMA Cloud + 1H BUY SELL Signal v6", overlay=true)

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
  {
    id: "ema_cloud_signals",
    name: "EMA Cloud + 1H BUY SELL Signal",
    description: "Multi-EMA ribbon, trend cloud, volume filter and crossover buy/sell signals",
    code: `//@version=5
indicator("EMA Cloud + 1H BUY SELL Signal", overlay=true)

// Inputs
fastLength = input.int(9, "Fast EMA Length")
slowLength = input.int(20, "Slow EMA Length")
midLength  = input.int(50, "Trend EMA Length")
baseLength = input.int(200, "Baseline EMA Length")

// Calculations
ema9   = ta.ema(close, fastLength)
ema20  = ta.ema(close, slowLength)
ema50  = ta.ema(close, midLength)
ema200 = ta.ema(close, baseLength)

// Conditions
bullish = ema9 > ema20 and close > ema50
trendColor = bullish ? color.green : color.red
volumeCondition = volume > ta.sma(volume, 20)

// Signals
buySignal = ta.crossover(ema9, ema20) and close > ema200 and volumeCondition
sellSignal = ta.crossunder(ema9, ema20) and close < ema200 and volumeCondition

// Plots
p1 = plot(ema9, title="EMA 9", color=color.green, linewidth=1)
p2 = plot(ema20, title="EMA 20", color=color.red, linewidth=1)
fill(p1, p2, color=color.new(bullish ? color.green : color.red, 80), title="EMA Cloud")

plot(ema50, title="EMA 50", color=color.blue, linewidth=2)
plot(ema200, title="EMA 200", color=color.purple, linewidth=2)

// Signal Shapes
plotshape(buySignal, title="BUY Signal", style=shape.triangleup, location=location.belowbar, color=color.green, size=size.small, text="BUY")
plotshape(sellSignal, title="SELL Signal", style=shape.triangledown, location=location.abovebar, color=color.red, size=size.small, text="SELL")

// Alert Conditions
alertcondition(buySignal, title="BUY Alert", message="BUY Signal triggered on {{ticker}} at {{close}}")
alertcondition(sellSignal, title="SELL Alert", message="SELL Signal triggered on {{ticker}} at {{close}}")

// Bar & Background Coloring
barcolor(trendColor)
bgcolor(bullish ? color.new(color.green, 95) : color.new(color.red, 95))
`,
  },
  {
    id: "blank",
    name: "Blank Indicator",
    description: "Start fresh with a clean indicator template",
    code: `//@version=5
indicator("My Script", overlay=true)

// Calculate a 14-period Simple Moving Average
len = input.int(14, "Length")
src = close
out = ta.sma(src, len)

// Plot the line on the chart
plot(out, title="SMA", color=color.blue, linewidth=2)
`,
  },
  {
    id: "dual_ma",
    name: "Dual Moving Average (SMA 9 & 21)",
    description: "Classic trend-following crossover system",
    code: `//@version=5
indicator("Dual Moving Average Cross", overlay=true)

fastLen = input.int(9, "Fast Length")
slowLen = input.int(21, "Slow Length")

fastMA = ta.sma(close, fastLen)
slowMA = ta.sma(close, slowLen)

plot(fastMA, title="Fast SMA 9", color=color.green, linewidth=2)
plot(slowMA, title="Slow SMA 21", color=color.red, linewidth=2)
`,
  },
  {
    id: "rsi_levels",
    name: "RSI with Overbought / Oversold",
    description: "Relative Strength Index in separate oscillator pane",
    code: `//@version=5
indicator("Custom RSI", overlay=false)

len = input.int(14, "RSI Length")
r = ta.rsi(close, len)

plot(r, title="RSI", color=color.purple, linewidth=2)
hline(70, title="Overbought", color=color.red)
hline(50, title="Middle", color=color.gray)
hline(30, title="Oversold", color=color.green)
`,
  },
  {
    id: "price_channel",
    name: "Price Channel (Donchian / High-Low)",
    description: "Upper highest high and lower lowest low channels",
    code: `//@version=5
indicator("Price Channel", overlay=true)

len = input.int(20, "Channel Period")

upper = ta.highest(high, len)
lower = ta.lowest(low, len)
middle = ta.sma(close, len)

plot(upper, title="Upper Channel", color=color.teal, linewidth=2)
plot(middle, title="Basis SMA", color=color.orange, linewidth=1)
plot(lower, title="Lower Channel", color=color.teal, linewidth=2)
`,
  },
  {
    id: "ema_ribbon",
    name: "Triple EMA Trend Ribbon",
    description: "Fast, medium and slow Exponential Moving Averages",
    code: `//@version=5
indicator("Triple EMA Ribbon", overlay=true)

ema20 = ta.ema(close, 20)
ema50 = ta.ema(close, 50)
ema200 = ta.ema(close, 200)

plot(ema20, title="EMA 20", color=color.green, linewidth=2)
plot(ema50, title="EMA 50", color=color.orange, linewidth=2)
plot(ema200, title="EMA 200", color=color.red, linewidth=2)
`,
  },
];
