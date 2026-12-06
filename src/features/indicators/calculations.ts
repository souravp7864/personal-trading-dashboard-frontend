import type { Candle } from "../../types/market";
import type { Time } from "lightweight-charts";

// ── Heikin Ashi Transformation ───────────────────────────────────────
export function computeHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const haCandles: Candle[] = [];

  for (let i = 0; i < candles.length; i++) {
    const curr = candles[i];
    const haClose = (curr.open + curr.high + curr.low + curr.close) / 4;
    const haOpen =
      i === 0
        ? (curr.open + curr.close) / 2
        : (haCandles[i - 1].open + haCandles[i - 1].close) / 2;
    const haHigh = Math.max(curr.high, haOpen, haClose);
    const haLow = Math.min(curr.low, haOpen, haClose);

    haCandles.push({
      time: curr.time,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
      volume: curr.volume,
    });
  }

  return haCandles;
}

// ── SMA: Simple Moving Average ───────────────────────────────────────
export function computeSMA(
  candles: Candle[],
  period: number,
  source: "close" | "open" | "high" | "low" = "close"
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length < period) return result;

  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i][source];
    if (i >= period) {
      sum -= candles[i - period][source];
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time as Time,
        value: Number((sum / period).toFixed(6)),
      });
    }
  }
  return result;
}

// ── EMA: Exponential Moving Average ──────────────────────────────────
export function computeEMA(
  candles: Candle[],
  period: number,
  source: "close" | "open" | "high" | "low" = "close"
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length < period) return result;

  const multiplier = 2 / (period + 1);

  // Initial SMA as first EMA value
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i][source];
  }
  let prevEMA = sum / period;
  result.push({ time: candles[period - 1].time as Time, value: Number(prevEMA.toFixed(6)) });

  for (let i = period; i < candles.length; i++) {
    const val = candles[i][source];
    const currentEMA = (val - prevEMA) * multiplier + prevEMA;
    result.push({ time: candles[i].time as Time, value: Number(currentEMA.toFixed(6)) });
    prevEMA = currentEMA;
  }
  return result;
}

// ── WMA: Weighted Moving Average ─────────────────────────────────────
export function computeWMA(
  candles: Candle[],
  period: number,
  source: "close" | "open" | "high" | "low" = "close"
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length < period) return result;

  const denominator = (period * (period + 1)) / 2;

  for (let i = period - 1; i < candles.length; i++) {
    let weightedSum = 0;
    for (let j = 0; j < period; j++) {
      const weight = j + 1;
      weightedSum += candles[i - period + 1 + j][source] * weight;
    }
    result.push({
      time: candles[i].time as Time,
      value: Number((weightedSum / denominator).toFixed(6)),
    });
  }
  return result;
}

// ── VWAP: Volume Weighted Average Price ──────────────────────────────
export function computeVWAP(
  candles: Candle[]
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length === 0) return result;

  let cumulativeTypicalVol = 0;
  let cumulativeVol = 0;
  let currentDay = -1;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const date = new Date(c.time * 1000).getUTCDate();

    // Reset daily if session changes
    if (date !== currentDay) {
      cumulativeTypicalVol = 0;
      cumulativeVol = 0;
      currentDay = date;
    }

    const typicalPrice = (c.high + c.low + c.close) / 3;
    cumulativeTypicalVol += typicalPrice * c.volume;
    cumulativeVol += c.volume;

    const vwap = cumulativeVol > 0 ? cumulativeTypicalVol / cumulativeVol : typicalPrice;
    result.push({ time: c.time as Time, value: Number(vwap.toFixed(6)) });
  }
  return result;
}

// ── Bollinger Bands ──────────────────────────────────────────────────
export interface BollingerBandsResult {
  upper: { time: Time; value: number }[];
  middle: { time: Time; value: number }[];
  lower: { time: Time; value: number }[];
}

export function computeBollingerBands(
  candles: Candle[],
  period: number = 20,
  stdDevMultiplier: number = 2
): BollingerBandsResult {
  const upper: { time: Time; value: number }[] = [];
  const middle: { time: Time; value: number }[] = [];
  const lower: { time: Time; value: number }[] = [];

  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += candles[i - j].close;
    }
    const sma = sum / period;

    let varianceSum = 0;
    for (let j = 0; j < period; j++) {
      varianceSum += Math.pow(candles[i - j].close - sma, 2);
    }
    const stdDev = Math.sqrt(varianceSum / period);

    const time = candles[i].time as Time;
    const upVal = sma + stdDevMultiplier * stdDev;
    const lowVal = sma - stdDevMultiplier * stdDev;

    middle.push({ time, value: Number(sma.toFixed(6)) });
    upper.push({ time, value: Number(upVal.toFixed(6)) });
    lower.push({ time, value: Number(lowVal.toFixed(6)) });
  }

  return { upper, middle, lower };
}

// ── RSI: Relative Strength Index ─────────────────────────────────────
export function computeRSI(
  candles: Candle[],
  period: number = 14
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length <= period) return result;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change >= 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  let rsi = 100 - 100 / (1 + rs);
  result.push({ time: candles[period].time as Time, value: Number(rsi.toFixed(2)) });

  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    rsi = 100 - 100 / (1 + rs);
    result.push({ time: candles[i].time as Time, value: Number(rsi.toFixed(2)) });
  }

  return result;
}

// ── MACD: Moving Average Convergence Divergence ──────────────────────
export interface MACDResult {
  macdLine: { time: Time; value: number }[];
  signalLine: { time: Time; value: number }[];
  histogram: { time: Time; value: number; color?: string }[];
}

export function computeMACD(
  candles: Candle[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MACDResult {
  const fastEMA = computeEMA(candles, fastPeriod);
  const slowEMA = computeEMA(candles, slowPeriod);

  // Align EMAs by time
  const fastMap = new Map(fastEMA.map((e) => [e.time, e.value]));
  const rawMACD: { time: Time; value: number }[] = [];

  for (const s of slowEMA) {
    const fVal = fastMap.get(s.time);
    if (fVal !== undefined) {
      rawMACD.push({ time: s.time, value: fVal - s.value });
    }
  }

  // Signal line is EMA of rawMACD
  const signalMultiplier = 2 / (signalPeriod + 1);
  const macdLine: { time: Time; value: number }[] = [];
  const signalLine: { time: Time; value: number }[] = [];
  const histogram: { time: Time; value: number; color?: string }[] = [];

  if (rawMACD.length < signalPeriod) {
    return { macdLine, signalLine, histogram };
  }

  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) {
    sum += rawMACD[i].value;
  }
  let prevSignal = sum / signalPeriod;

  for (let i = 0; i < rawMACD.length; i++) {
    const m = rawMACD[i];
    macdLine.push({ time: m.time, value: Number(m.value.toFixed(6)) });

    if (i >= signalPeriod - 1) {
      if (i > signalPeriod - 1) {
        prevSignal = (m.value - prevSignal) * signalMultiplier + prevSignal;
      }
      const sigVal = Number(prevSignal.toFixed(6));
      signalLine.push({ time: m.time, value: sigVal });
      const histVal = Number((m.value - sigVal).toFixed(6));
      histogram.push({
        time: m.time,
        value: histVal,
        color: histVal >= 0 ? "rgba(38, 166, 154, 0.7)" : "rgba(239, 83, 80, 0.7)",
      });
    }
  }

  return { macdLine, signalLine, histogram };
}

// ── Stochastic RSI ───────────────────────────────────────────────────
export interface StochRSIResult {
  k: { time: Time; value: number }[];
  d: { time: Time; value: number }[];
}

export function computeStochRSI(
  candles: Candle[],
  rsiPeriod: number = 14,
  stochPeriod: number = 14,
  kPeriod: number = 3,
  dPeriod: number = 3
): StochRSIResult {
  const rsi = computeRSI(candles, rsiPeriod);
  const rawStoch: { time: Time; value: number }[] = [];

  if (rsi.length < stochPeriod) return { k: [], d: [] };

  for (let i = stochPeriod - 1; i < rsi.length; i++) {
    let minRSI = Infinity;
    let maxRSI = -Infinity;
    for (let j = 0; j < stochPeriod; j++) {
      const val = rsi[i - j].value;
      if (val < minRSI) minRSI = val;
      if (val > maxRSI) maxRSI = val;
    }
    const curr = rsi[i].value;
    const stochVal = maxRSI === minRSI ? 50 : ((curr - minRSI) / (maxRSI - minRSI)) * 100;
    rawStoch.push({ time: rsi[i].time, value: stochVal });
  }

  // Smooth K with SMA(kPeriod)
  const kLine: { time: Time; value: number }[] = [];
  for (let i = kPeriod - 1; i < rawStoch.length; i++) {
    let sum = 0;
    for (let j = 0; j < kPeriod; j++) sum += rawStoch[i - j].value;
    kLine.push({ time: rawStoch[i].time, value: Number((sum / kPeriod).toFixed(2)) });
  }

  // Smooth D with SMA(dPeriod) of K
  const dLine: { time: Time; value: number }[] = [];
  for (let i = dPeriod - 1; i < kLine.length; i++) {
    let sum = 0;
    for (let j = 0; j < dPeriod; j++) sum += kLine[i - j].value;
    dLine.push({ time: kLine[i].time, value: Number((sum / dPeriod).toFixed(2)) });
  }

  return { k: kLine, d: dLine };
}

// ── ATR: Average True Range ──────────────────────────────────────────
export function computeATR(
  candles: Candle[],
  period: number = 14
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length <= period) return result;

  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevC = candles[i - 1].close;
    const trueRange = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevC),
      Math.abs(c.low - prevC)
    );
    tr.push(trueRange);
  }

  let atrSum = 0;
  for (let i = 0; i < period; i++) atrSum += tr[i];
  let prevATR = atrSum / period;
  result.push({ time: candles[period - 1].time as Time, value: Number(prevATR.toFixed(6)) });

  for (let i = period; i < candles.length; i++) {
    prevATR = (prevATR * (period - 1) + tr[i]) / period;
    result.push({ time: candles[i].time as Time, value: Number(prevATR.toFixed(6)) });
  }

  return result;
}

// ── Ichimoku Cloud ───────────────────────────────────────────────────
export interface IchimokuResult {
  tenkan: { time: Time; value: number }[];
  kijun: { time: Time; value: number }[];
  senkouA: { time: Time; value: number }[];
  senkouB: { time: Time; value: number }[];
  chikou: { time: Time; value: number }[];
}

export function computeIchimoku(
  candles: Candle[],
  conversionPeriod = 9,
  basePeriod = 26,
  spanBPeriod = 52
): IchimokuResult {
  const tenkan: { time: Time; value: number }[] = [];
  const kijun: { time: Time; value: number }[] = [];
  const senkouA: { time: Time; value: number }[] = [];
  const senkouB: { time: Time; value: number }[] = [];
  const chikou: { time: Time; value: number }[] = [];

  const getHL = (start: number, end: number) => {
    let h = -Infinity;
    let l = Infinity;
    for (let i = start; i <= end; i++) {
      if (candles[i].high > h) h = candles[i].high;
      if (candles[i].low < l) l = candles[i].low;
    }
    return (h + l) / 2;
  };

  for (let i = 0; i < candles.length; i++) {
    const time = candles[i].time as Time;

    if (i >= conversionPeriod - 1) {
      tenkan.push({ time, value: Number(getHL(i - conversionPeriod + 1, i).toFixed(6)) });
    }

    if (i >= basePeriod - 1) {
      const kijunVal = getHL(i - basePeriod + 1, i);
      kijun.push({ time, value: Number(kijunVal.toFixed(6)) });

      if (tenkan.length > 0) {
        const tenkanVal = tenkan[tenkan.length - 1].value;
        senkouA.push({ time, value: Number(((tenkanVal + kijunVal) / 2).toFixed(6)) });
      }
    }

    if (i >= spanBPeriod - 1) {
      senkouB.push({ time, value: Number(getHL(i - spanBPeriod + 1, i).toFixed(6)) });
    }

    chikou.push({ time, value: Number(candles[i].close.toFixed(6)) });
  }

  return { tenkan, kijun, senkouA, senkouB, chikou };
}

// ── SuperTrend ───────────────────────────────────────────────────────
export interface SuperTrendPoint {
  time: Time;
  value: number;
  color: string;
}

export function computeSuperTrend(
  candles: Candle[],
  period: number = 10,
  multiplier: number = 3
): SuperTrendPoint[] {
  const atrData = computeATR(candles, period);
  if (atrData.length === 0) return [];

  const atrMap = new Map(atrData.map((a) => [a.time, a.value]));
  const result: SuperTrendPoint[] = [];

  let isUpTrend = true;
  let prevUpper = 0;
  let prevLower = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const atr = atrMap.get(c.time as Time);
    if (atr === undefined) continue;

    const hl2 = (c.high + c.low) / 2;
    let basicUpper = hl2 + multiplier * atr;
    let basicLower = hl2 - multiplier * atr;

    if (prevLower > 0 && basicLower < prevLower && candles[i - 1]?.close > prevLower) {
      basicLower = prevLower;
    }
    if (prevUpper > 0 && basicUpper > prevUpper && candles[i - 1]?.close < prevUpper) {
      basicUpper = prevUpper;
    }

    if (c.close > (prevUpper || basicUpper)) {
      isUpTrend = true;
    } else if (c.close < (prevLower || basicLower)) {
      isUpTrend = false;
    }

    const value = isUpTrend ? basicLower : basicUpper;
    const color = isUpTrend ? "#26a69a" : "#ef5350";

    result.push({
      time: c.time as Time,
      value: Number(value.toFixed(6)),
      color,
    });

    prevUpper = basicUpper;
    prevLower = basicLower;
  }

  return result;
}

// ── Hull Moving Average (HMA) ────────────────────────────────────────
export function computeHMA(
  candles: Candle[],
  period: number = 16
): { time: Time; value: number }[] {
  if (candles.length < period) return [];

  const halfPeriod = Math.floor(period / 2);
  const sqrtPeriod = Math.floor(Math.sqrt(period));

  const wmaHalf = computeWMA(candles, halfPeriod);
  const wmaFull = computeWMA(candles, period);

  const halfMap = new Map(wmaHalf.map((w) => [w.time, w.value]));
  const diffCandles: Candle[] = [];

  for (const f of wmaFull) {
    const hVal = halfMap.get(f.time);
    if (hVal !== undefined) {
      const diff = 2 * hVal - f.value;
      diffCandles.push({
        time: f.time as number,
        open: diff,
        high: diff,
        low: diff,
        close: diff,
        volume: 0,
      });
    }
  }

  return computeWMA(diffCandles, sqrtPeriod);
}

// ── Volume Moving Average (Volume MA) ────────────────────────────────
export function computeVolumeMA(
  candles: Candle[],
  period: number = 20
): { time: Time; value: number }[] {
  const result: { time: Time; value: number }[] = [];
  if (candles.length < period) return result;

  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].volume;
    if (i >= period) {
      sum -= candles[i - period].volume;
    }
    if (i >= period - 1) {
      result.push({
        time: candles[i].time as Time,
        value: Number((sum / period).toFixed(2)),
      });
    }
  }
  return result;
}
