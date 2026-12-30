import type { Candle } from "../../types/market";
import type {
  ExpressionNode,
  StatementNode,
  CallArgument,
  FunctionDeclarationNode,
} from "./pineAst";
import { computeATR } from "../indicators/calculations";

export interface PineCustomPlot {
  id: string;
  title: string;
  color: string;
  lineWidth: number;
  data: { time: number; value: number; color?: string }[];
  visible?: boolean;
  lineStyle?: "solid" | "dashed" | "dotted";
  plotType?: "line" | "histogram" | "step";
  autoscale?: boolean;
}

export interface PineShapeMarker {
  time: number;
  position: "aboveBar" | "belowBar" | "inBar";
  color: string;
  shape: "arrowUp" | "arrowDown" | "circle" | "square";
  text?: string;
  size?: number;
}

export interface PineFill {
  plot1Id: string;
  plot2Id: string;
  color: string;
  colorSeries?: string[];
  title?: string;
}

export interface PineBarColor {
  time: number;
  color: string;
}

export interface PineBgColor {
  time: number;
  color: string;
}

export interface PineHLine {
  price: number;
  color: string;
  title?: string;
}

export interface PineAlertCondition {
  id: string;
  title: string;
  message: string;
  enabled: boolean;
  triggerTimes: number[];
  triggeredOnLatest: boolean;
}

export interface PineInputDef {
  id: string;
  name: string;
  type: "int" | "float" | "bool" | "color" | "string" | "timeframe";
  defval: number | boolean | string;
  minval?: number;
  maxval?: number;
  step?: number;
  group?: string;
  inline?: string;
  options?: (string | number)[];
}

export interface PineDiagnosticCondition {
  name: string;
  value: boolean;
  details?: string;
}

export interface PineDiagnosticInfo {
  version: number;
  timeframe: string;
  is1H: boolean;
  confirmed: boolean;
  ema100Val?: number;
  ema200Val?: number;
  volSmaVal?: number;
  currentClose: number;
  currentOpen: number;
  currentHigh: number;
  currentLow: number;
  currentVolume: number;
  prevHigh: number;
  prevLow: number;
  prevVolume: number;
  greenCandle: boolean;
  redCandle: boolean;
  breakoutHigh: boolean;
  breakoutLow: boolean;
  bullishTrend: boolean;
  bearishTrend: boolean;
  volCondition: boolean;
  buyCondition: boolean;
  sellCondition: boolean;
  totalBuySignals: number;
  totalSellSignals: number;
  conditions: PineDiagnosticCondition[];
}

export type PineHtfKey = "D" | "W" | "M";

export interface PineRuntimeOptions {
  timeframe?: string;
  version?: number;
  inputOverrides?: Record<string, number | boolean | string>;
  htfCandles?: Partial<Record<PineHtfKey, Candle[]>>;
}

export interface PineExecutionOutput {
  title: string;
  overlay: boolean;
  plots: PineCustomPlot[];
  markers: PineShapeMarker[];
  fills: PineFill[];
  barColors: PineBarColor[];
  bgColors: PineBgColor[];
  hlines: PineHLine[];
  labels: PineLabelRecord[];
  alertConditions: PineAlertCondition[];
  inputs: PineInputDef[];
  diagnostics: PineDiagnosticInfo;
  logs: string[];
}

type PineValue =
  | number[]
  | boolean[]
  | string[]
  | number
  | boolean
  | string
  | { type: "plotRef"; id: string }
  | { type: "lineRef"; id: string }
  | { type: "labelRef"; id: string }
  | null
  | undefined;

interface PineLineRecord {
  id: string;
  price: number;
  color: string;
  lineStyle: "solid" | "dashed" | "dotted";
  lineWidth: number;
  startBar: number;
  ySeries?: number[];
}

export interface PineLabelRecord {
  id: string;
  price: number;
  text: string;
  color: string;
}

export function getTimeframeSeconds(timeframe?: string): number {
  const raw = (timeframe || "60").trim();
  if (raw === "1M" || raw === "M") return 30 * 86400;

  const tf = raw.toLowerCase();
  if (tf === "1" || tf === "1m") return 60;
  if (tf === "3" || tf === "3m") return 180;
  if (tf === "5" || tf === "5m") return 300;
  if (tf === "15" || tf === "15m") return 900;
  if (tf === "30" || tf === "30m") return 1800;
  if (tf === "60" || tf === "1h" || tf === "h") return 3600;
  if (tf === "120" || tf === "2h") return 7200;
  if (tf === "240" || tf === "4h") return 14400;
  if (tf === "360" || tf === "6h") return 21600;
  if (tf === "720" || tf === "12h") return 43200;
  if (tf === "d" || tf === "1d" || tf === "day") return 86400;
  if (tf === "3d") return 3 * 86400;
  if (tf === "w" || tf === "1w") return 7 * 86400;
  return 3600;
}

export class PineRuntime {
  private candles: Candle[];
  private N: number;
  private options?: PineRuntimeOptions;
  private scope: Map<string, PineValue> = new Map();
  private logs: string[] = [];
  private lineObjects: Map<string, PineLineRecord> = new Map();
  private labelObjects: Map<string, PineLabelRecord> = new Map();
  private userFunctions: Map<string, FunctionDeclarationNode> = new Map();
  private nextObjId = 1;

  // Output containers
  public scriptTitle = "Custom Script";
  public overlay = true;
  public plots: PineCustomPlot[] = [];
  public markers: PineShapeMarker[] = [];
  public fills: PineFill[] = [];
  public barColors: PineBarColor[] = [];
  public bgColors: PineBgColor[] = [];
  public hlines: PineHLine[] = [];
  public alertConditions: PineAlertCondition[] = [];
  public inputs: PineInputDef[] = [];

  public version = 5;
  public timeframeMultiplier = 60;
  public isTimeframeMinutes = true;
  public timeframePeriod = "60";

  constructor(candles: Candle[], options?: PineRuntimeOptions) {
    this.candles = candles;
    this.N = candles.length;
    this.options = options;
    this.version = options?.version ?? 5;
    this.initScope();
  }

  private initScope() {
    const N = this.N;
    const open = new Array(N);
    const high = new Array(N);
    const low = new Array(N);
    const close = new Array(N);
    const volume = new Array(N);
    const timeArr = new Array(N);
    const hl2 = new Array(N);
    const hlc3 = new Array(N);
    const ohlc4 = new Array(N);
    const barIndex = new Array(N);

    for (let i = 0; i < N; i++) {
      const c = this.candles[i];
      open[i] = c.open;
      high[i] = c.high;
      low[i] = c.low;
      close[i] = c.close;
      volume[i] = c.volume;
      timeArr[i] = c.time;
      hl2[i] = (c.high + c.low) / 2;
      hlc3[i] = (c.high + c.low + c.close) / 3;
      ohlc4[i] = (c.open + c.high + c.low + c.close) / 4;
      barIndex[i] = i;
    }

    this.scope.set("open", open);
    this.scope.set("high", high);
    this.scope.set("low", low);
    this.scope.set("close", close);
    this.scope.set("volume", volume);
    this.scope.set("time", timeArr);
    this.scope.set("hl2", hl2);
    this.scope.set("hlc3", hlc3);
    this.scope.set("ohlc4", ohlc4);
    this.scope.set("bar_index", barIndex);

    // Timeframe handling
    const rawTf = (this.options?.timeframe || "60").trim();
    const tf = rawTf.toLowerCase();
    let multiplier = 60;
    let isMinutes = true;
    let period = "60";

    if (rawTf === "1M" || rawTf === "M") { multiplier = 1; isMinutes = false; period = "M"; }
    else if (tf === "1" || tf === "1m") { multiplier = 1; isMinutes = true; period = "1"; }
    else if (tf === "3" || tf === "3m") { multiplier = 3; isMinutes = true; period = "3"; }
    else if (tf === "5" || tf === "5m") { multiplier = 5; isMinutes = true; period = "5"; }
    else if (tf === "15" || tf === "15m") { multiplier = 15; isMinutes = true; period = "15"; }
    else if (tf === "30" || tf === "30m") { multiplier = 30; isMinutes = true; period = "30"; }
    else if (tf === "60" || tf === "1h" || tf === "h") { multiplier = 60; isMinutes = true; period = "60"; }
    else if (tf === "120" || tf === "2h") { multiplier = 120; isMinutes = true; period = "120"; }
    else if (tf === "240" || tf === "4h") { multiplier = 240; isMinutes = true; period = "240"; }
    else if (tf === "360" || tf === "6h") { multiplier = 360; isMinutes = true; period = "360"; }
    else if (tf === "720" || tf === "12h") { multiplier = 720; isMinutes = true; period = "720"; }
    else if (tf === "d" || tf === "1d" || tf === "day") { multiplier = 1; isMinutes = false; period = "D"; }
    else if (tf === "3d") { multiplier = 3; isMinutes = false; period = "3D"; }
    else if (tf === "w" || tf === "1w") { multiplier = 1; isMinutes = false; period = "W"; }

    const intervalSeconds = getTimeframeSeconds(rawTf);

    // Bar states: historical bars are confirmed; the latest bar is confirmed only once its close time has passed.
    const isconfirmed = new Array(N).fill(true);
    const isfirst = new Array(N).fill(false);
    const islast = new Array(N).fill(false);
    if (N > 0) {
      isfirst[0] = true;
      islast[N - 1] = true;
      const nowSeconds = Math.floor(Date.now() / 1000);
      const lastCandleCloseTime = this.candles[N - 1].time + intervalSeconds;
      isconfirmed[N - 1] = nowSeconds >= lastCandleCloseTime;
    }
    this.scope.set("barstate.isconfirmed", isconfirmed);
    this.scope.set("barstate.isfirst", isfirst);
    this.scope.set("barstate.islast", islast);
    this.scope.set("barstate.ishistory", new Array(N).fill(true));
    this.scope.set("barstate.isrealtime", islast);
    this.scope.set("bar_index", Array.from({ length: N }, (_, i) => i));

    this.timeframeMultiplier = multiplier;
    this.isTimeframeMinutes = isMinutes;
    this.timeframePeriod = period;

    this.scope.set("timeframe.isminutes", isMinutes);
    this.scope.set("timeframe.multiplier", multiplier);
    this.scope.set("timeframe.period", period);
    this.scope.set("timeframe.isintraday", isMinutes);
    this.scope.set("timeframe.isdaily", !isMinutes);

    // Standard colors
    this.scope.set("color.blue", "#2962ff");
    this.scope.set("color.red", "#ef5350");
    this.scope.set("color.green", "#26a69a");
    this.scope.set("color.yellow", "#ffeb3b");
    this.scope.set("color.orange", "#ff9800");
    this.scope.set("color.purple", "#ab47bc");
    this.scope.set("color.white", "#ffffff");
    this.scope.set("color.black", "#131722");
    this.scope.set("color.gray", "#787b86");
    this.scope.set("color.teal", "#00897b");
    this.scope.set("color.aqua", "#00bcd4");
    this.scope.set("color.lime", "#00e676");
    this.scope.set("color.navy", "#1a237e");
    this.scope.set("color.maroon", "#880e4f");
    this.scope.set("color.fuchsia", "#e040fb");

    // Standard shapes and locations
    this.scope.set("shape.labelup", "labelup");
    this.scope.set("shape.labeldown", "labeldown");
    this.scope.set("shape.triangleup", "triangleup");
    this.scope.set("shape.triangledown", "triangledown");
    this.scope.set("shape.arrowup", "arrowup");
    this.scope.set("shape.arrowdown", "arrowdown");
    this.scope.set("shape.circle", "circle");
    this.scope.set("shape.cross", "cross");
    this.scope.set("shape.square", "square");

    this.scope.set("location.abovebar", "abovebar");
    this.scope.set("location.belowbar", "belowbar");
    this.scope.set("location.top", "top");
    this.scope.set("location.bottom", "bottom");

    this.scope.set("size.tiny", "tiny");
    this.scope.set("size.small", "small");
    this.scope.set("size.normal", "normal");
    this.scope.set("size.large", "large");
    this.scope.set("size.huge", "huge");

    this.scope.set("line.style_solid", "solid");
    this.scope.set("line.style_dashed", "dashed");
    this.scope.set("line.style_dotted", "dotted");
    this.scope.set("label.style_label_left", "label_left");
    this.scope.set("label.style_label_right", "label_right");
    this.scope.set("label.style_none", "none");

    this.scope.set("syminfo.ticker", "BTCUSDT");
    this.scope.set("syminfo.tickerid", "BINANCE:BTCUSDT");
    this.scope.set("barmerge.lookahead_on", "lookahead_on");
    this.scope.set("barmerge.lookahead_off", "lookahead_off");
    this.scope.set("plot.style_line", "line");
    this.scope.set("plot.style_stepline", "step");
    this.scope.set("plot.style_histogram", "histogram");
  }

  private executeBlock(statements: StatementNode[]): PineValue {
    let lastVal: PineValue = undefined;
    for (const stmt of statements) {
      if (stmt.type === "FunctionDeclaration") {
        this.userFunctions.set(stmt.name, stmt);
      } else if (stmt.type === "AssignmentStatement") {
        const val = this.evalExpression(stmt.value);
        this.scope.set(stmt.target, val);
        lastVal = val;
      } else if (stmt.type === "TupleAssignmentStatement") {
        const val = this.evalExpression(stmt.value);
        if (Array.isArray(val) && stmt.targets.length > 0 && Array.isArray(val[0])) {
          stmt.targets.forEach((t, idx) => {
            this.scope.set(t, (val as unknown as PineValue[])[idx]);
          });
        } else {
          stmt.targets.forEach((t) => this.scope.set(t, val));
        }
        lastVal = val;
      } else if (stmt.type === "IfStatement") {
        const testVal = this.evalExpression(stmt.test);
        const cond = Array.isArray(testVal)
          ? Boolean(testVal[testVal.length - 1])
          : Boolean(testVal);
        if (cond) {
          lastVal = this.executeBlock(stmt.consequent);
        } else if (stmt.alternate) {
          lastVal = this.executeBlock(stmt.alternate);
        }
      } else if (stmt.type === "ExpressionStatement") {
        lastVal = this.evalExpression(stmt.expression);
      }
    }
    return lastVal;
  }

  public execute(statements: StatementNode[]): PineExecutionOutput {
    this.executeBlock(statements);

    // Emit any active line/label drawing objects as chart plots
    if (this.lineObjects.size > 0 && this.N > 0) {
      const labelsList = Array.from(this.labelObjects.values());
      this.lineObjects.forEach((ln) => {
        if (!isFinite(ln.price)) return;
        const matchedLabel = labelsList.find(
          (lb) => Math.abs(lb.price - ln.price) < 1e-8
        );
        let start = Math.max(0, Math.min(ln.startBar, this.N - 1));
        // If bar_index resolved to the last bar, span back to where this level's current value started
        if (start >= this.N - 1 && ln.ySeries && ln.ySeries.length === this.N) {
          let i = this.N - 1;
          while (i > 0 && Math.abs(ln.ySeries[i - 1] - ln.price) < 1e-8) {
            i--;
          }
          start = i;
        }
        const data: { time: number; value: number }[] = [];
        for (let i = start; i < this.N; i++) {
          data.push({ time: this.candles[i].time, value: ln.price });
        }
        this.plots.push({
          id: ln.id,
          title: matchedLabel?.text || "Level",
          color: ln.color,
          lineWidth: ln.lineWidth,
          lineStyle: ln.lineStyle,
          autoscale: false,
          data,
        });
      });
    }

    // Diagnostics extraction for debugging and inspection
    const curIdx = this.N - 1;
    const prevIdx = this.N - 2;
    const curClose = curIdx >= 0 ? this.candles[curIdx].close : 0;
    const curOpen = curIdx >= 0 ? this.candles[curIdx].open : 0;
    const curHigh = curIdx >= 0 ? this.candles[curIdx].high : 0;
    const curLow = curIdx >= 0 ? this.candles[curIdx].low : 0;
    const curVol = curIdx >= 0 ? this.candles[curIdx].volume : 0;

    const prevHigh = prevIdx >= 0 ? this.candles[prevIdx].high : curHigh;
    const prevLow = prevIdx >= 0 ? this.candles[prevIdx].low : curLow;
    const prevVol = prevIdx >= 0 ? this.candles[prevIdx].volume : curVol;

    let ema100Val: number | undefined;
    let ema200Val: number | undefined;
    let volSmaVal: number | undefined;

    const ema100ValScope =
      this.scope.get("ema100") ??
      this.scope.get("fastMA") ??
      this.scope.get("ema9");
    if (Array.isArray(ema100ValScope) && curIdx >= 0) {
      ema100Val =
        typeof ema100ValScope[curIdx] === "number"
          ? ema100ValScope[curIdx]
          : undefined;
    }

    const ema200ValScope =
      this.scope.get("ema200") ??
      this.scope.get("slowMA") ??
      this.scope.get("ema20");
    if (Array.isArray(ema200ValScope) && curIdx >= 0) {
      ema200Val =
        typeof ema200ValScope[curIdx] === "number"
          ? ema200ValScope[curIdx]
          : undefined;
    }

    const volSmaScope = this.scope.get("volSma");
    if (Array.isArray(volSmaScope) && curIdx >= 0) {
      volSmaVal =
        typeof volSmaScope[curIdx] === "number"
          ? volSmaScope[curIdx]
          : undefined;
    }

    const is1H = Boolean(
      this.scope.get("is1H") ??
        (this.timeframeMultiplier === 60 && this.isTimeframeMinutes)
    );
    const confirmed = true; // Historical candle evaluation
    const greenCandle = curClose > curOpen;
    const redCandle = curClose < curOpen;
    const breakoutHigh = curIdx >= 1 && curClose > prevHigh;
    const breakoutLow = curIdx >= 1 && curClose < prevLow;

    const bullishTrend =
      ema100Val !== undefined && ema200Val !== undefined
        ? ema100Val > ema200Val && curClose > ema100Val
        : false;
    const bearishTrend =
      ema100Val !== undefined && ema200Val !== undefined
        ? ema100Val < ema200Val && curClose < ema100Val
        : false;
    const volCondition =
      curIdx >= 1 &&
      curVol > prevVol &&
      (volSmaVal !== undefined ? curVol > volSmaVal : true);

    const buyCondScope =
      this.scope.get("buyCondition") ?? this.scope.get("buySignal");
    const sellCondScope =
      this.scope.get("sellCondition") ?? this.scope.get("sellSignal");

    let buyCondition = false;
    let sellCondition = false;
    let totalBuySignals = 0;
    let totalSellSignals = 0;

    if (Array.isArray(buyCondScope)) {
      buyCondition = Boolean(buyCondScope[curIdx]);
      totalBuySignals = buyCondScope.filter(Boolean).length;
    } else if (typeof buyCondScope === "boolean") {
      buyCondition = buyCondScope;
      if (buyCondScope) totalBuySignals = 1;
    }

    if (Array.isArray(sellCondScope)) {
      sellCondition = Boolean(sellCondScope[curIdx]);
      totalSellSignals = sellCondScope.filter(Boolean).length;
    } else if (typeof sellCondScope === "boolean") {
      sellCondition = sellCondScope;
      if (sellCondScope) totalSellSignals = 1;
    }

    const conditions: PineDiagnosticCondition[] = [
      {
        name: "1-Hour Timeframe",
        value: is1H,
        details: `timeframe=${this.timeframePeriod} (${this.timeframeMultiplier}m)`,
      },
      {
        name: "Confirmed Candle",
        value: confirmed,
        details: "barstate.isconfirmed",
      },
      {
        name: "Green Candle",
        value: greenCandle,
        details: `Close (${curClose.toFixed(2)}) > Open (${curOpen.toFixed(2)})`,
      },
      {
        name: "Red Candle",
        value: redCandle,
        details: `Close (${curClose.toFixed(2)}) < Open (${curOpen.toFixed(2)})`,
      },
      {
        name: "Breakout High",
        value: breakoutHigh,
        details: `Close (${curClose.toFixed(2)}) > Prev High (${prevHigh.toFixed(2)})`,
      },
      {
        name: "Breakout Low",
        value: breakoutLow,
        details: `Close (${curClose.toFixed(2)}) < Prev Low (${prevLow.toFixed(2)})`,
      },
      {
        name: "Bullish Trend",
        value: bullishTrend,
        details:
          ema100Val && ema200Val
            ? `EMA100 (${ema100Val.toFixed(2)}) > EMA200 (${ema200Val.toFixed(2)})`
            : undefined,
      },
      {
        name: "Bearish Trend",
        value: bearishTrend,
        details:
          ema100Val && ema200Val
            ? `EMA100 (${ema100Val.toFixed(2)}) < EMA200 (${ema200Val.toFixed(2)})`
            : undefined,
      },
      {
        name: "Volume Condition",
        value: volCondition,
        details: `Vol (${curVol}) > PrevVol (${prevVol})${
          volSmaVal ? ` & VolSMA13 (${volSmaVal.toFixed(0)})` : ""
        }`,
      },
      {
        name: "BUY Condition",
        value: buyCondition,
        details: buyCondition ? "BUY signal fired" : "Conditions not met",
      },
      {
        name: "SELL Condition",
        value: sellCondition,
        details: sellCondition ? "SELL signal fired" : "Conditions not met",
      },
    ];

    const diagnostics: PineDiagnosticInfo = {
      version: this.version,
      timeframe: this.timeframePeriod,
      is1H,
      confirmed,
      ema100Val,
      ema200Val,
      volSmaVal,
      currentClose: curClose,
      currentOpen: curOpen,
      currentHigh: curHigh,
      currentLow: curLow,
      currentVolume: curVol,
      prevHigh,
      prevLow,
      prevVolume: prevVol,
      greenCandle,
      redCandle,
      breakoutHigh,
      breakoutLow,
      bullishTrend,
      bearishTrend,
      volCondition,
      buyCondition,
      sellCondition,
      totalBuySignals,
      totalSellSignals,
      conditions,
    };

    return {
      title: this.scriptTitle,
      overlay: this.overlay,
      plots: this.plots,
      markers: this.markers,
      fills: this.fills,
      barColors: this.barColors,
      bgColors: this.bgColors,
      hlines: this.hlines,
      labels: Array.from(this.labelObjects.values()).filter(
        (lb) => Number.isFinite(lb.price) && lb.text.trim().length > 0
      ),
      alertConditions: this.alertConditions,
      inputs: this.inputs,
      diagnostics,
      logs: this.logs,
    };
  }

  // ── Expression Evaluator ──────────────────────────────────────────

  private evalExpression(node: ExpressionNode): PineValue {
    switch (node.type) {
      case "NumberLiteral":
        return node.value;
      case "StringLiteral":
        return node.value;
      case "BooleanLiteral":
        return node.value;
      case "ArrayLiteral":
        return node.elements.map((el) => String(this.evalExpression(el) ?? ""));

      case "Identifier": {
        if (this.scope.has(node.name)) {
          return this.scope.get(node.name);
        }
        this.logs.push(`Notice: Variable '${node.name}' not found in scope.`);
        return undefined;
      }

      case "MemberAccess": {
        const fullName = `${node.object}.${node.property}`;
        if (this.scope.has(fullName)) {
          return this.scope.get(fullName);
        }
        return fullName;
      }

      case "UnaryExpression": {
        const arg = this.evalExpression(node.argument);
        return this.evalUnary(node.op, arg);
      }

      case "BinaryExpression": {
        const left = this.evalExpression(node.left);
        const right = this.evalExpression(node.right);
        return this.evalBinary(node.op, left, right);
      }

      case "ConditionalExpression": {
        const test = this.evalExpression(node.test);
        const cons = this.evalExpression(node.consequent);
        const alt = this.evalExpression(node.alternate);
        return this.evalConditional(test, cons, alt);
      }

      case "HistoryIndex": {
        const target = this.evalExpression(node.target);
        const offsetVal = this.evalExpression(node.offset);
        const offset = typeof offsetVal === "number" ? Math.floor(offsetVal) : 1;
        return this.evalHistoryIndex(target, offset);
      }

      case "CallExpression":
        return this.evalCall(node.callee, node.args);
    }
  }

  // ── Function Calls & Built-in Handlers ─────────────────────────────

  private evalCall(callee: string, rawArgs: CallArgument[]): PineValue {
    // 1. indicator() / strategy()
    if (callee === "indicator" || callee === "strategy") {
      const named = this.evalArgs(rawArgs);
      const titleArg = named.get("title") ?? named.get("0");
      if (typeof titleArg === "string") this.scriptTitle = titleArg;

      const overlayArg = named.get("overlay");
      if (typeof overlayArg === "boolean") {
        this.overlay = overlayArg;
      } else if (typeof overlayArg === "string") {
        this.overlay = overlayArg.toLowerCase() === "true";
      }
      return undefined;
    }

    // 2. input(), input.int(), input.float(), input.bool(), input.color(), input.string()
    if (callee === "input" || callee.startsWith("input.")) {
      const named = this.evalArgs(rawArgs);
      const def = named.get("defval") ?? named.get("0");
      const titleVal = named.get("title") ?? named.get("1");
      const title =
        typeof titleVal === "string"
          ? titleVal
          : `Input ${this.inputs.length + 1}`;

      let type: "int" | "float" | "bool" | "color" | "string" | "timeframe" = "int";
      if (callee === "input.bool" || typeof def === "boolean") type = "bool";
      else if (callee === "input.color") type = "color";
      else if (callee === "input.timeframe") type = "timeframe";
      else if (callee === "input.string" || typeof def === "string")
        type = "string";
      else if (callee === "input.float") type = "float";
      else if (callee === "input.int" || typeof def === "number") type = "int";

      const minVal = named.get("minval");
      const maxVal = named.get("maxval");
      const stepVal = named.get("step");
      const groupVal = named.get("group");
      const inlineVal = named.get("inline");
      const optionsVal = named.get("options");

      let resolvedDef = def;
      if (type === "color") {
        resolvedDef = this.resolveColorString(def, "#26a69a");
      }

      const inputDef: PineInputDef = {
        id: `input_${this.inputs.length + 1}`,
        name: title,
        type,
        defval:
          resolvedDef !== undefined
            ? (resolvedDef as number | boolean | string)
            : type === "bool"
            ? true
            : type === "color"
            ? "#26a69a"
            : 14,
        minval: typeof minVal === "number" ? minVal : undefined,
        maxval: typeof maxVal === "number" ? maxVal : undefined,
        step: typeof stepVal === "number" ? stepVal : undefined,
        group: typeof groupVal === "string" ? groupVal : undefined,
        inline: typeof inlineVal === "string" ? inlineVal : undefined,
        options: Array.isArray(optionsVal) ? (optionsVal as (string | number)[]) : undefined,
      };

      this.inputs.push(inputDef);

      const overrides = this.options?.inputOverrides;
      if (overrides) {
        if (overrides[inputDef.id] !== undefined) return overrides[inputDef.id];
        if (title && overrides[title] !== undefined) return overrides[title];
      }

      return inputDef.defval;
    }

    // 3. plot(series, title, color, linewidth, style)
    if (callee === "plot") {
      const named = this.evalArgs(rawArgs);
      const seriesVal = named.get("series") ?? named.get("0");
      const titleVal = named.get("title") ?? named.get("1") ?? `Plot ${this.plots.length + 1}`;
      const colorVal = named.get("color") ?? named.get("2") ?? "#2962ff";
      const lwVal = named.get("linewidth") ?? named.get("3") ?? 2;

      const plotId = `p${this.plots.length + 1}`;
      const seriesArr = this.toNumericSeries(seriesVal);

      const isColorSeries = Array.isArray(colorVal);
      const parsedColor = this.resolveColorString(colorVal, "#2962ff");
      const lineWidth = typeof lwVal === "number" ? Math.max(1, Math.min(lwVal, 4)) : 2;
      const plotPoints: { time: number; value: number; color?: string }[] = [];

      for (let i = 0; i < this.N; i++) {
        const v = seriesArr[i];
        if (!isNaN(v) && v !== null && v !== undefined) {
          const pointColor = isColorSeries
            ? this.resolveColorString((colorVal as string[])[i], parsedColor)
            : undefined;
          plotPoints.push({
            time: this.candles[i].time,
            value: Number(v.toFixed(6)),
            ...(pointColor ? { color: pointColor } : {}),
          });
        }
      }

      this.plots.push({
        id: plotId,
        title: String(titleVal),
        color: parsedColor,
        lineWidth,
        data: plotPoints,
      });

      return { type: "plotRef", id: plotId };
    }

    // 4. plotshape(condition, title, style, location, color, size, text, textcolor)
    if (callee === "plotshape") {
      const named = this.evalArgs(rawArgs);
      const condVal = named.get("series") ?? named.get("condition") ?? named.get("0");
      const textVal = named.get("text");
      const colorVal = named.get("color") ?? "#26a69a";
      const locVal = named.get("location") ?? "belowbar";
      const styleVal = named.get("style") ?? "triangleup";

      const condArr = this.toBooleanSeries(condVal);
      const pos: "aboveBar" | "belowBar" | "inBar" =
        String(locVal).includes("above") ? "aboveBar" : "belowBar";

      const styleStr = String(styleVal).toLowerCase();
      const shape: "arrowUp" | "arrowDown" | "circle" | "square" =
        styleStr.includes("down") ? "arrowDown" : "arrowUp";

      const parsedColor = this.resolveColorString(colorVal, pos === "belowBar" ? "#26a69a" : "#ef5350");

      for (let i = 0; i < this.N; i++) {
        if (condArr[i]) {
          this.markers.push({
            time: this.candles[i].time,
            position: pos,
            color: parsedColor,
            shape,
            text: typeof textVal === "string" ? textVal : undefined,
          });
        }
      }
      return undefined;
    }

    // 5. fill(plot1, plot2, color, title)
    if (callee === "fill") {
      const named = this.evalArgs(rawArgs);
      const p1 = named.get("plot1") ?? named.get("0");
      const p2 = named.get("plot2") ?? named.get("1");
      const colorVal = named.get("color") ?? named.get("2") ?? "rgba(41, 98, 255, 0.2)";
      const titleVal = named.get("title");

      const id1 = typeof p1 === "object" && p1 && "id" in p1 ? (p1 as { id: string }).id : "p1";
      const id2 = typeof p2 === "object" && p2 && "id" in p2 ? (p2 as { id: string }).id : "p2";

      if (Array.isArray(colorVal)) {
        const colorSeries = (colorVal as string[]).map((c) =>
          this.resolveColorString(c, "rgba(41, 98, 255, 0.2)")
        );
        const latestColor = colorSeries[colorSeries.length - 1] || "rgba(41, 98, 255, 0.2)";
        this.fills.push({
          plot1Id: id1,
          plot2Id: id2,
          color: latestColor,
          colorSeries,
          title: typeof titleVal === "string" ? titleVal : undefined,
        });
      } else {
        const parsedColor = this.resolveColorString(colorVal, "rgba(41, 98, 255, 0.2)");
        this.fills.push({
          plot1Id: id1,
          plot2Id: id2,
          color: parsedColor,
          title: typeof titleVal === "string" ? titleVal : undefined,
        });
      }
      return undefined;
    }

    // 6. barcolor(color, title)
    if (callee === "barcolor") {
      const named = this.evalArgs(rawArgs);
      const colorVal = named.get("color") ?? named.get("0");
      if (colorVal) {
        if (Array.isArray(colorVal)) {
          for (let i = 0; i < this.N; i++) {
            const c = colorVal[i];
            if (typeof c === "string" && c && c !== "na") {
              this.barColors.push({ time: this.candles[i].time, color: c });
            }
          }
        } else if (typeof colorVal === "string") {
          for (let i = 0; i < this.N; i++) {
            this.barColors.push({ time: this.candles[i].time, color: colorVal });
          }
        }
      }
      return undefined;
    }

    // 7. bgcolor(color, title)
    if (callee === "bgcolor") {
      const named = this.evalArgs(rawArgs);
      const colorVal = named.get("color") ?? named.get("0");
      if (colorVal) {
        if (Array.isArray(colorVal)) {
          for (let i = 0; i < this.N; i++) {
            const c = colorVal[i];
            if (typeof c === "string" && c && c !== "na") {
              this.bgColors.push({ time: this.candles[i].time, color: c });
            }
          }
        } else if (typeof colorVal === "string") {
          for (let i = 0; i < this.N; i++) {
            this.bgColors.push({ time: this.candles[i].time, color: colorVal });
          }
        }
      }
      return undefined;
    }

    // 8. hline(price, title, color, linestyle)
    if (callee === "hline") {
      const named = this.evalArgs(rawArgs);
      const priceVal = named.get("price") ?? named.get("0");
      const titleVal = named.get("title") ?? named.get("1");
      const colorVal = named.get("color") ?? named.get("2") ?? "#787b86";

      const price = typeof priceVal === "number" ? priceVal : parseFloat(String(priceVal));
      if (!isNaN(price)) {
        this.hlines.push({
          price,
          title: typeof titleVal === "string" ? titleVal : undefined,
          color: this.resolveColorString(colorVal, "#787b86"),
        });
      }
      return undefined;
    }

    // alertcondition(condition, title, message)
    if (callee === "alertcondition") {
      const named = this.evalArgs(rawArgs);
      const condVal = named.get("condition") ?? named.get("0");
      const titleVal =
        named.get("title") ??
        named.get("1") ??
        `Alert ${this.alertConditions.length + 1}`;
      const messageVal =
        named.get("message") ?? named.get("2") ?? "Alert condition triggered";

      const condArr = this.toBooleanSeries(condVal);
      const triggerTimes: number[] = [];
      for (let i = 0; i < this.N; i++) {
        if (condArr[i]) {
          triggerTimes.push(this.candles[i].time);
        }
      }
      const triggeredOnLatest =
        condArr.length > 0 && Boolean(condArr[condArr.length - 1]);

      const titleStr = String(titleVal);
      let messageStr = String(messageVal);
      const latestClose =
        this.candles.length > 0 ? this.candles[this.candles.length - 1].close : 0;
      messageStr = messageStr
        .replace(/\{\{ticker\}\}/gi, "BTCUSDT")
        .replace(/\{\{close\}\}/gi, latestClose.toFixed(2));

      this.alertConditions.push({
        id: `alert_${this.alertConditions.length + 1}`,
        title: titleStr,
        message: messageStr,
        enabled: true,
        triggerTimes,
        triggeredOnLatest,
      });

      this.logs.push(
        `Registered alertcondition: "${titleStr}" (${triggerTimes.length} trigger event(s) across series${
          triggeredOnLatest ? ", ACTIVE on latest candle" : ""
        })`
      );
      return undefined;
    }

    // 9. color.new(color, transp)
    if (callee === "color.new") {
      const named = this.evalArgs(rawArgs);
      const c = named.get("0") ?? named.get("color") ?? "#2962ff";
      const t = named.get("1") ?? named.get("transp") ?? 0;
      const transp = typeof t === "number" ? Math.max(0, Math.min(100, t)) : 0;
      if (Array.isArray(c)) {
        return (c as string[]).map((item) => {
          const base = this.resolveColorString(item, "#2962ff");
          return this.applyColorTransparency(base, transp);
        });
      }
      const baseColor = typeof c === "string" ? this.resolveColorString(c, "#2962ff") : "#2962ff";
      return this.applyColorTransparency(baseColor, transp);
    }

    // 10. Technical Analysis: ta.sma(source, length)
    if (callee === "ta.sma") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 20);
      return this.computeSMA(src, len);
    }

    // 11. ta.ema(source, length)
    if (callee === "ta.ema") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 20);
      return this.computeEMA(src, len);
    }

    // 12. ta.wma(source, length)
    if (callee === "ta.wma") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 20);
      return this.computeWMA(src, len);
    }

    // 13. ta.rsi(source, length)
    if (callee === "ta.rsi") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 14);
      return this.computeRSI(src, len);
    }

    // 14. ta.atr(length)
    if (callee === "ta.atr") {
      const named = this.evalArgs(rawArgs);
      const len = this.toInteger(named.get("length") ?? named.get("0"), 14);
      const candlesResult = computeATR(this.candles, len);
      return this.mapComputedToSeries(candlesResult);
    }

    // 15. ta.crossover(s1, s2)
    if (callee === "ta.crossover") {
      const named = this.evalArgs(rawArgs);
      const s1 = this.toNumericSeries(named.get("source1") ?? named.get("0"));
      const s2 = this.toNumericSeries(named.get("source2") ?? named.get("1"));
      return this.computeCrossover(s1, s2);
    }

    // 16. ta.crossunder(s1, s2)
    if (callee === "ta.crossunder") {
      const named = this.evalArgs(rawArgs);
      const s1 = this.toNumericSeries(named.get("source1") ?? named.get("0"));
      const s2 = this.toNumericSeries(named.get("source2") ?? named.get("1"));
      return this.computeCrossunder(s1, s2);
    }

    // 17. ta.change(source, length)
    if (callee === "ta.change") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 1);
      const res = new Array(this.N).fill(NaN);
      for (let i = len; i < this.N; i++) {
        res[i] = src[i] - src[i - len];
      }
      return res;
    }

    // 18. ta.highest(source, length)
    if (callee === "ta.highest") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 14);
      return this.computeHighest(src, len);
    }

    // 19. ta.lowest(source, length)
    if (callee === "ta.lowest") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("source") ?? named.get("0"));
      const len = this.toInteger(named.get("length") ?? named.get("1"), 14);
      return this.computeLowest(src, len);
    }

    // 20. request.security(symbol, timeframe, expression)
    if (callee === "request.security") {
      return this.evalRequestSecurity(rawArgs);
    }

    // 20b. timeframe.change(timeframe)
    if (callee === "timeframe.change") {
      const named = this.evalArgs(rawArgs);
      const tfRaw = named.get("0") ?? named.get("timeframe") ?? "D";
      const tf = String(tfRaw).toLowerCase();
      return this.computeTimeframeChange(tf);
    }

    // 20c. line.* and label.* drawing helpers + style helper
    if (callee === "getStyle") {
      const named = this.evalArgs(rawArgs);
      const s = String(named.get("0") ?? "Solid").toLowerCase();
      if (s.includes("dash")) return "dashed";
      if (s.includes("dot")) return "dotted";
      return "solid";
    }

    if (callee === "line.new") {
      const named = this.evalArgs(rawArgs);
      const x1 = this.extractLastNumber(named.get("x1") ?? named.get("0"), 0);
      const y1Val = named.get("y1") ?? named.get("1");
      const y2Val = named.get("y2") ?? named.get("3");
      const y1 = this.extractLastNumber(y1Val, NaN);
      const y2 = this.extractLastNumber(y2Val, y1);
      const ySeries = Array.isArray(y2Val)
        ? (y2Val as number[])
        : Array.isArray(y1Val)
        ? (y1Val as number[])
        : undefined;
      const col = this.resolveColorString(named.get("color") ?? "#2962ff", "#2962ff");
      const styleRaw = String(named.get("style") ?? "solid").toLowerCase();
      const lineStyle: "solid" | "dashed" | "dotted" = styleRaw.includes("dash")
        ? "dashed"
        : styleRaw.includes("dot")
        ? "dotted"
        : "solid";
      const width = this.toInteger(named.get("width") ?? 1, 1);
      const id = `line_${this.nextObjId++}`;
      const price = isFinite(y2) ? y2 : y1;
      this.lineObjects.set(id, {
        id,
        price,
        color: col,
        lineStyle,
        lineWidth: Math.max(1, Math.min(width, 4)),
        startBar: Math.max(0, Math.floor(x1)),
        ySeries,
      });
      return { type: "lineRef", id };
    }

    if (callee === "line.set_xy1" || callee === "line.set_xy2") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      const x = this.extractLastNumber(named.get("x") ?? named.get("1"), NaN);
      const yVal = named.get("y") ?? named.get("2");
      const y = this.extractLastNumber(yVal, NaN);
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "lineRef") {
        const rec = this.lineObjects.get(ref.id);
        if (rec) {
          if (isFinite(y)) rec.price = y;
          if (Array.isArray(yVal)) rec.ySeries = yVal as number[];
          if (callee === "line.set_xy1" && isFinite(x)) rec.startBar = Math.max(0, Math.floor(x));
        }
      }
      return undefined;
    }

    if (callee === "line.delete") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "lineRef") {
        this.lineObjects.delete(ref.id);
      }
      return undefined;
    }

    if (callee === "label.new") {
      const named = this.evalArgs(rawArgs);
      const y = this.extractLastNumber(named.get("y") ?? named.get("1"), NaN);
      const text = String(named.get("text") ?? named.get("2") ?? "");
      const col = this.resolveColorString(
        named.get("textcolor") ?? named.get("color") ?? "#2962ff",
        "#2962ff"
      );
      const id = `label_${this.nextObjId++}`;
      this.labelObjects.set(id, { id, price: y, text, color: col });
      return { type: "labelRef", id };
    }

    if (callee === "label.set_xy") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      const y = this.extractLastNumber(named.get("y") ?? named.get("2"), NaN);
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "labelRef") {
        const rec = this.labelObjects.get(ref.id);
        if (rec && isFinite(y)) rec.price = y;
      }
      return undefined;
    }

    if (callee === "label.set_text") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      const text = String(named.get("text") ?? named.get("1") ?? "");
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "labelRef") {
        const rec = this.labelObjects.get(ref.id);
        if (rec) rec.text = text;
      }
      return undefined;
    }

    if (callee === "label.set_textcolor" || callee === "label.set_color") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      const rawColor = named.get("color") ?? named.get("1");
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "labelRef") {
        const rec = this.labelObjects.get(ref.id);
        if (rec && callee === "label.set_textcolor") {
          rec.color = this.resolveColorString(rawColor, rec.color);
        }
      }
      return undefined;
    }

    if (callee === "label.delete") {
      const named = this.evalArgs(rawArgs);
      const ref = named.get("id") ?? named.get("0");
      if (ref && typeof ref === "object" && "type" in ref && ref.type === "labelRef") {
        this.labelObjects.delete(ref.id);
      }
      return undefined;
    }

    // 21. Utility functions: na(x), nz(x, replacement)
    if (callee === "na") {
      const named = this.evalArgs(rawArgs);
      const val = named.get("0");
      if (val && typeof val === "object" && !Array.isArray(val)) {
        return false;
      }
      if (Array.isArray(val)) {
        return (val as number[]).map((v) => isNaN(v) || v === null || v === undefined);
      }
      return isNaN(val as number) || val === null || val === undefined;
    }

    if (callee === "nz") {
      const named = this.evalArgs(rawArgs);
      const val = named.get("0");
      const repl = typeof named.get("1") === "number" ? (named.get("1") as number) : 0;
      if (Array.isArray(val)) {
        return (val as number[]).map((v) => (isNaN(v) || v === null || v === undefined ? repl : v));
      }
      return isNaN(val as number) || val === null || val === undefined ? repl : val;
    }

    // Math functions
    if (callee === "math.abs") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.abs(v));
    }
    if (callee === "math.max") {
      const named = this.evalArgs(rawArgs);
      const a = named.get("0");
      const b = named.get("1");
      if (Array.isArray(a) || Array.isArray(b)) {
        const arrA = this.toNumericSeries(a);
        const arrB = this.toNumericSeries(b);
        return arrA.map((v, i) => Math.max(v, arrB[i]));
      }
      return Math.max(Number(a), Number(b));
    }
    if (callee === "math.min") {
      const named = this.evalArgs(rawArgs);
      const a = named.get("0");
      const b = named.get("1");
      if (Array.isArray(a) || Array.isArray(b)) {
        const arrA = this.toNumericSeries(a);
        const arrB = this.toNumericSeries(b);
        return arrA.map((v, i) => Math.min(v, arrB[i]));
      }
      return Math.min(Number(a), Number(b));
    }
    if (callee === "math.round") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      const decimals = this.toInteger(named.get("1"), 0);
      const factor = Math.pow(10, decimals);
      return src.map((v) => Math.round(v * factor) / factor);
    }
    if (callee === "math.floor") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.floor(v));
    }
    if (callee === "math.ceil") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.ceil(v));
    }
    if (callee === "math.pow") {
      const named = this.evalArgs(rawArgs);
      const base = this.toNumericSeries(named.get("0"));
      const exp = this.toNumericSeries(named.get("1"));
      return base.map((v, i) => Math.pow(v, exp[i]));
    }
    if (callee === "math.sqrt") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.sqrt(v));
    }
    if (callee === "math.log") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.log(v));
    }
    if (callee === "math.sign") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0"));
      return src.map((v) => Math.sign(v));
    }
    if (callee === "math.pi") {
      return Math.PI;
    }

    // ta.valuewhen / ta.barssince stubs
    if (callee === "ta.valuewhen") {
      const named = this.evalArgs(rawArgs);
      const cond = this.toBooleanSeries(named.get("0") ?? named.get("condition"));
      const src = this.toNumericSeries(named.get("1") ?? named.get("source"));
      const occurrence = this.toInteger(named.get("2") ?? named.get("occurrence"), 0);
      const result = new Array(this.N).fill(NaN);
      for (let i = 0; i < this.N; i++) {
        let count = 0;
        for (let j = i - 1; j >= 0; j--) {
          if (cond[j]) {
            if (count === occurrence) { result[i] = src[j]; break; }
            count++;
          }
        }
      }
      return result;
    }
    if (callee === "ta.barssince") {
      const named = this.evalArgs(rawArgs);
      const cond = this.toBooleanSeries(named.get("0") ?? named.get("condition"));
      const result = new Array(this.N).fill(NaN);
      for (let i = 0; i < this.N; i++) {
        for (let j = i - 1; j >= 0; j--) {
          if (cond[j]) { result[i] = i - j; break; }
        }
      }
      return result;
    }
    if (callee === "ta.stoch") {
      const named = this.evalArgs(rawArgs);
      const src = this.toNumericSeries(named.get("0") ?? named.get("source"));
      const h = this.toNumericSeries(named.get("1") ?? named.get("high"));
      const l = this.toNumericSeries(named.get("2") ?? named.get("low"));
      const len = this.toInteger(named.get("3") ?? named.get("length"), 14);
      return this.computeHighest(h, len).map((highest, i) => {
        const lowest = this.computeLowest(l, len)[i];
        const range = highest - lowest;
        return range !== 0 ? ((src[i] - lowest) / range) * 100 : 0;
      });
    }

    // String functions
    if (callee === "str.tostring") {
      const named = this.evalArgs(rawArgs);
      const val = named.get("0");
      const fmt = named.get("1");
      if (Array.isArray(val)) {
        return (val as (number | boolean | string)[]).map((v) =>
          typeof v === "number" && fmt ? v.toFixed(2) : String(v ?? "")
        );
      }
      return typeof val === "number" && fmt ? (val as number).toFixed(2) : String(val ?? "");
    }
    if (callee === "str.format") {
      const named = this.evalArgs(rawArgs);
      const template = String(named.get("0") ?? "");
      return template.replace(/\{(\d+)\}/g, (_, idx) => {
        const argVal = named.get(String(Number(idx) + 1));
        return argVal !== undefined ? String(argVal) : "";
      });
    }
    if (callee === "str.length") {
      const named = this.evalArgs(rawArgs);
      return String(named.get("0") ?? "").length;
    }
    if (callee === "str.contains") {
      const named = this.evalArgs(rawArgs);
      return String(named.get("0") ?? "").includes(String(named.get("1") ?? ""));
    }

    // color.rgb() / color.from_gradient()
    if (callee === "color.rgb") {
      const named = this.evalArgs(rawArgs);
      const r = Math.round(Number(named.get("0") ?? 0));
      const g = Math.round(Number(named.get("1") ?? 0));
      const b = Math.round(Number(named.get("2") ?? 0));
      const alpha = 1 - (Number(named.get("3") ?? 0)) / 100;
      return `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
    }

    // array.* stubs (return 0/empty to avoid crashing)
    if (callee.startsWith("array.")) {
      return undefined;
    }

    const userFn = this.userFunctions.get(callee);
    if (userFn) {
      const named = this.evalArgs(rawArgs);
      const savedScope = new Map(this.scope);
      userFn.params.forEach((paramName, idx) => {
        const val = named.get(paramName) ?? named.get(String(idx));
        this.scope.set(paramName, val);
      });
      let fnResult: PineValue = undefined;
      try {
        fnResult = this.executeBlock(userFn.body);
      } finally {
        this.scope = savedScope;
      }
      return fnResult;
    }

    this.logs.push(`Unknown function call: ${callee}()`);
    return undefined;
  }

  // ── request.security() Multi-Timeframe Implementation ──────────────

  private evalRequestSecurity(rawArgs: CallArgument[]): PineValue {
    // Syntax: request.security(symbol, timeframe, expression)
    // Evaluate the expression by resamplng candles into target timeframe
    let tf = "60";
    if (rawArgs.length >= 2) {
      const tfVal = this.evalExpression(rawArgs[1].value);
      if (typeof tfVal === "string" || typeof tfVal === "number") {
        tf = String(tfVal).toLowerCase();
      }
    }

    // Expression to evaluate (e.g. close, ta.ema(close, 50))
    const exprNode = rawArgs.length >= 3 ? rawArgs[2].value : rawArgs[0].value;

    // Prefer real fetched D/W/M candles when supplied so PDH/PDL, PWH/PWL, PMH/PML
    // stay 100% identical across all intraday timeframes (1m, 5m, 15m, 1h, 4h, etc.).
    const htfKey: PineHtfKey | null =
      tf === "d" || tf === "1d"
        ? "D"
        : tf === "w" || tf === "1w"
          ? "W"
          : tf === "m" || tf === "mo" || tf === "1mo"
            ? "M"
            : null;
    const providedHtf = htfKey ? this.options?.htfCandles?.[htfKey] : undefined;
    const resampled =
      providedHtf && providedHtf.length >= 2
        ? providedHtf
        : this.resampleCandles(tf);
    if (resampled.length < 2 && (tf === "w" || tf === "1w" || tf === "m" || tf === "mo" || tf === "1mo")) {
      this.logs.push(
        `Notice: Not enough loaded candle history for previous "${tf.toUpperCase()}" high/low — scroll left to load older candles.`
      );
    }
    const subRuntime = new PineRuntime(resampled, { timeframe: tf, version: this.version });

    // Inherit user-defined scalar inputs/variables (e.g. fastLength, slowLength)
    // without overwriting subRuntime's own OHLCV / barstate / timeframe bindings.
    const reservedPrefixes = ["barstate.", "timeframe.", "syminfo.", "color.", "shape.", "location.", "plot.", "line.", "label.", "barmerge.", "size."];
    const reservedNames = new Set(["open", "high", "low", "close", "volume", "hl2", "hlc3", "ohlc4", "hlcc4", "time", "bar_index", "na"]);
    for (const [k, v] of this.scope.entries()) {
      if (reservedNames.has(k) || reservedPrefixes.some((p) => k.startsWith(p))) continue;
      if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") {
        subRuntime.scope.set(k, v);
      }
    }

    if (exprNode.type === "ArrayLiteral") {
      return exprNode.elements.map((el) => {
        const subVal = subRuntime.evalExpression(el);
        return this.broadcastToCandles(resampled, subVal);
      }) as unknown as PineValue;
    }

    const subVal = subRuntime.evalExpression(exprNode);

    // Broadcast resampled result back to original candle timeframe
    return this.broadcastToCandles(resampled, subVal);
  }

  private extractLastNumber(val: PineValue, fallback: number): number {
    if (typeof val === "number") return val;
    if (Array.isArray(val)) {
      for (let i = val.length - 1; i >= 0; i--) {
        const v = val[i];
        if (typeof v === "number" && !isNaN(v)) return v;
      }
    }
    return fallback;
  }

  private getTimeBucket(timeSec: number, tf: string): number {
    if (tf === "w" || tf === "1w") {
      const d = new Date(timeSec * 1000);
      const diff = (d.getUTCDay() + 6) % 7;
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff) / 1000;
    }
    if (tf === "m" || tf === "mo" || tf === "1mo") {
      const d = new Date(timeSec * 1000);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
    }
    if (tf === "3m" || tf === "3mo") {
      const d = new Date(timeSec * 1000);
      const qMonth = Math.floor(d.getUTCMonth() / 3) * 3;
      return Date.UTC(d.getUTCFullYear(), qMonth, 1) / 1000;
    }
    if (tf === "6m" || tf === "6mo") {
      const d = new Date(timeSec * 1000);
      const hMonth = Math.floor(d.getUTCMonth() / 6) * 6;
      return Date.UTC(d.getUTCFullYear(), hMonth, 1) / 1000;
    }
    if (tf === "12m" || tf === "1y") {
      const d = new Date(timeSec * 1000);
      return Date.UTC(d.getUTCFullYear(), 0, 1) / 1000;
    }
    let intervalSeconds = 3600;
    if (tf === "1" || tf === "1m") intervalSeconds = 60;
    else if (tf === "5" || tf === "5m") intervalSeconds = 300;
    else if (tf === "15" || tf === "15m") intervalSeconds = 900;
    else if (tf === "30" || tf === "30m") intervalSeconds = 1800;
    else if (tf === "45" || tf === "45m") intervalSeconds = 2700;
    else if (tf === "60" || tf === "1h" || tf === "h") intervalSeconds = 3600;
    else if (tf === "120" || tf === "2h") intervalSeconds = 7200;
    else if (tf === "180" || tf === "3h") intervalSeconds = 10800;
    else if (tf === "240" || tf === "4h") intervalSeconds = 14400;
    else if (tf === "d" || tf === "1d") intervalSeconds = 86400;
    return Math.floor(timeSec / intervalSeconds) * intervalSeconds;
  }

  private computeTimeframeChange(tf: string): boolean[] {
    const out = new Array<boolean>(this.N).fill(false);
    if (this.N === 0) return out;
    let prevBucket = this.getTimeBucket(this.candles[0].time, tf);
    for (let i = 1; i < this.N; i++) {
      const b = this.getTimeBucket(this.candles[i].time, tf);
      if (b !== prevBucket) {
        out[i] = true;
        prevBucket = b;
      }
    }
    return out;
  }

  private resampleCandles(tf: string): Candle[] {
    const buckets = new Map<number, Candle[]>();
    for (const c of this.candles) {
      const bucketTime = this.getTimeBucket(c.time, tf);
      if (!buckets.has(bucketTime)) buckets.set(bucketTime, []);
      buckets.get(bucketTime)!.push(c);
    }

    const resampled: Candle[] = [];
    for (const [time, group] of buckets.entries()) {
      let high = -Infinity;
      let low = Infinity;
      let vol = 0;
      for (const c of group) {
        if (c.high > high) high = c.high;
        if (c.low < low) low = c.low;
        vol += c.volume;
      }
      resampled.push({
        time,
        open: group[0].open,
        high,
        low,
        close: group[group.length - 1].close,
        volume: vol,
      });
    }

    resampled.sort((a, b) => a.time - b.time);
    return resampled;
  }

  private broadcastToCandles(resampled: Candle[], resampledVal: PineValue): PineValue {
    if (!Array.isArray(resampledVal)) return resampledVal;
    if (resampled.length === 0 || this.N === 0) return [];

    // Boolean series (e.g. crossover/crossunder signals): emit `true` only once per
    // higher-timeframe bar (on the closing chart candle of that HTF bar) instead of
    // repeating the signal on every lower-timeframe candle inside the bucket.
    const isBoolSeries = resampledVal.some((v) => typeof v === "boolean");
    if (isBoolSeries) {
      const result = new Array<boolean>(this.N).fill(false);
      let resIndex = 0;
      for (let i = 0; i < this.N; i++) {
        const ct = this.candles[i].time;
        while (resIndex + 1 < resampled.length && resampled[resIndex + 1].time <= ct) {
          resIndex++;
        }
        const nextCt = i + 1 < this.N ? this.candles[i + 1].time : Infinity;
        const isLastInBucket =
          resIndex + 1 >= resampled.length || nextCt >= resampled[resIndex + 1].time;
        if (isLastInBucket && resampled[resIndex].time <= ct && Boolean(resampledVal[resIndex])) {
          result[i] = true;
        }
      }
      return result;
    }

    // Numeric / string series: step interpolation
    const result: (number | boolean | string)[] = new Array(this.N);
    let lastKnown: number | boolean | string = NaN;

    let resIndex = 0;
    for (let i = 0; i < this.N; i++) {
      const ct = this.candles[i].time;
      while (resIndex + 1 < resampled.length && resampled[resIndex + 1].time <= ct) {
        resIndex++;
        lastKnown = (resampledVal as (number | boolean | string)[])[resIndex];
      }
      if (resIndex < resampled.length && resampled[resIndex].time <= ct) {
        lastKnown = (resampledVal as (number | boolean | string)[])[resIndex];
      }
      result[i] = lastKnown;
    }

    return result as number[] | boolean[] | string[];
  }

  // ── Operators ─────────────────────────────────────────────────────

  private evalUnary(op: string, arg: PineValue): PineValue {
    if (Array.isArray(arg)) {
      if (op === "not" || op === "!") {
        return (arg as boolean[]).map((v) => !v);
      }
      if (op === "-") {
        return (arg as number[]).map((v) => -v);
      }
      return arg;
    }

    if (op === "not" || op === "!") return !arg;
    if (op === "-") return -(arg as number);
    return arg;
  }

  private evalBinary(op: string, left: PineValue, right: PineValue): PineValue {
    const N = this.N;
    const isLeftArr = Array.isArray(left);
    const isRightArr = Array.isArray(right);

    // If both are scalars
    if (!isLeftArr && !isRightArr) {
      return this.calcScalarBinary(op, left, right);
    }

    // Vector operations
    const result = new Array(N);
    const leftArr = isLeftArr ? (left as (number | boolean)[]) : null;
    const rightArr = isRightArr ? (right as (number | boolean)[]) : null;

    for (let i = 0; i < N; i++) {
      const l = isLeftArr ? leftArr![i] : left;
      const r = isRightArr ? rightArr![i] : right;
      result[i] = this.calcScalarBinary(op, l, r);
    }

    return result;
  }

  private calcScalarBinary(op: string, l: unknown, r: unknown): number | boolean | string {
    if (op === "and") return Boolean(l && r);
    if (op === "or") return Boolean(l || r);

    const lNum = Number(l);
    const rNum = Number(r);

    if (op === ">") return !isNaN(lNum) && !isNaN(rNum) ? lNum > rNum : false;
    if (op === "<") return !isNaN(lNum) && !isNaN(rNum) ? lNum < rNum : false;
    if (op === ">=") return !isNaN(lNum) && !isNaN(rNum) ? lNum >= rNum : false;
    if (op === "<=") return !isNaN(lNum) && !isNaN(rNum) ? lNum <= rNum : false;
    if (op === "==") return l === r;
    if (op === "!=") return l !== r;

    if (op === "+") {
      if (typeof l === "string" || typeof r === "string") return String(l) + String(r);
      return lNum + rNum;
    }
    if (op === "-") return lNum - rNum;
    if (op === "*") return lNum * rNum;
    if (op === "/") return rNum !== 0 ? lNum / rNum : NaN;
    if (op === "%") return lNum % rNum;

    return NaN;
  }

  private evalConditional(test: PineValue, cons: PineValue, alt: PineValue): PineValue {
    const N = this.N;
    const isTestArr = Array.isArray(test);
    const isConsArr = Array.isArray(cons);
    const isAltArr = Array.isArray(alt);

    if (!isTestArr) {
      return test ? cons : alt;
    }

    // Element-wise conditional
    const result = new Array(N);
    for (let i = 0; i < N; i++) {
      const cond = (test as boolean[])[i];
      const c = isConsArr ? (cons as unknown[])[i] : cons;
      const a = isAltArr ? (alt as unknown[])[i] : alt;
      result[i] = cond ? c : a;
    }
    return result;
  }

  private evalHistoryIndex(target: PineValue, offset: number): PineValue {
    const N = this.N;
    if (!Array.isArray(target) || offset <= 0) {
      return target;
    }

    const result = new Array(N);
    const isBoolean = typeof target[0] === "boolean";
    const defaultVal = isBoolean ? false : NaN;

    for (let i = 0; i < N; i++) {
      const prevIdx = i - offset;
      result[i] = prevIdx >= 0 ? target[prevIdx] : defaultVal;
    }
    return result;
  }

  // ── Technical Analysis Math Helpers ───────────────────────────────

  private computeSMA(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    if (len <= 0) return result;

    let sum = 0;
    for (let i = 0; i < N; i++) {
      sum += src[i] || 0;
      if (i >= len) {
        sum -= src[i - len] || 0;
      }
      if (i >= len - 1) {
        result[i] = sum / len;
      }
    }
    return result;
  }

  private computeEMA(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    if (len <= 0) return result;

    const alpha = 2 / (len + 1);
    let ema = 0;
    let initialCount = 0;
    let initialSum = 0;

    for (let i = 0; i < N; i++) {
      const val = src[i];
      if (isNaN(val)) continue;

      if (initialCount < len) {
        initialSum += val;
        initialCount++;
        if (initialCount === len) {
          ema = initialSum / len;
          result[i] = ema;
        }
      } else {
        ema = alpha * val + (1 - alpha) * ema;
        result[i] = ema;
      }
    }
    return result;
  }

  private computeWMA(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    if (len <= 0) return result;

    const weightSum = (len * (len + 1)) / 2;
    for (let i = len - 1; i < N; i++) {
      let sum = 0;
      for (let j = 0; j < len; j++) {
        sum += (src[i - (len - 1 - j)] || 0) * (j + 1);
      }
      result[i] = sum / weightSum;
    }
    return result;
  }

  private computeRSI(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    if (len <= 0 || N < len + 1) return result;

    let avgGain = 0;
    let avgLoss = 0;

    for (let i = 1; i <= len; i++) {
      const diff = src[i] - src[i - 1];
      if (diff > 0) avgGain += diff;
      else avgLoss -= diff;
    }
    avgGain /= len;
    avgLoss /= len;

    result[len] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

    for (let i = len + 1; i < N; i++) {
      const diff = src[i] - src[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;

      avgGain = (avgGain * (len - 1) + gain) / len;
      avgLoss = (avgLoss * (len - 1) + loss) / len;

      result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return result;
  }

  private computeCrossover(s1: number[], s2: number[]): boolean[] {
    const N = this.N;
    const result = new Array(N).fill(false);
    for (let i = 1; i < N; i++) {
      const curr1 = s1[i];
      const curr2 = s2[i];
      const prev1 = s1[i - 1];
      const prev2 = s2[i - 1];

      if (!isNaN(curr1) && !isNaN(curr2) && !isNaN(prev1) && !isNaN(prev2)) {
        if (curr1 > curr2 && prev1 <= prev2) {
          result[i] = true;
        }
      }
    }
    return result;
  }

  private computeCrossunder(s1: number[], s2: number[]): boolean[] {
    const N = this.N;
    const result = new Array(N).fill(false);
    for (let i = 1; i < N; i++) {
      const curr1 = s1[i];
      const curr2 = s2[i];
      const prev1 = s1[i - 1];
      const prev2 = s2[i - 1];

      if (!isNaN(curr1) && !isNaN(curr2) && !isNaN(prev1) && !isNaN(prev2)) {
        if (curr1 < curr2 && prev1 >= prev2) {
          result[i] = true;
        }
      }
    }
    return result;
  }

  private computeHighest(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    for (let i = len - 1; i < N; i++) {
      let max = -Infinity;
      for (let j = 0; j < len; j++) {
        const v = src[i - j];
        if (v > max) max = v;
      }
      result[i] = max;
    }
    return result;
  }

  private computeLowest(src: number[], len: number): number[] {
    const N = src.length;
    const result = new Array(N).fill(NaN);
    for (let i = len - 1; i < N; i++) {
      let min = Infinity;
      for (let j = 0; j < len; j++) {
        const v = src[i - j];
        if (v < min) min = v;
      }
      result[i] = min;
    }
    return result;
  }

  // ── Helpers ────────────────────────────────────────────────────────

  private evalArgs(args: CallArgument[]): Map<string, PineValue> {
    const map = new Map<string, PineValue>();
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      const val = this.evalExpression(arg.value);
      if (arg.name) {
        map.set(arg.name, val);
      }
      map.set(String(i), val);
    }
    return map;
  }

  private toNumericSeries(val: PineValue): number[] {
    if (Array.isArray(val)) {
      return (val as unknown[]).map((v) => Number(v));
    }
    if (typeof val === "number") {
      return new Array(this.N).fill(val);
    }
    return new Array(this.N).fill(NaN);
  }

  private toBooleanSeries(val: PineValue): boolean[] {
    if (Array.isArray(val)) {
      return (val as unknown[]).map((v) => Boolean(v));
    }
    if (typeof val === "boolean") {
      return new Array(this.N).fill(val);
    }
    return new Array(this.N).fill(false);
  }

  private toInteger(val: PineValue, fallback: number): number {
    if (typeof val === "number") return Math.floor(val);
    if (typeof val === "string") {
      const parsed = parseInt(val, 10);
      return !isNaN(parsed) ? parsed : fallback;
    }
    return fallback;
  }

  private resolveColorString(colorVal: PineValue, fallback: string): string {
    if (typeof colorVal === "string") {
      if (this.scope.has(colorVal) && typeof this.scope.get(colorVal) === "string") {
        return this.scope.get(colorVal) as string;
      }
      if (colorVal.startsWith("#") || colorVal.startsWith("rgb")) return colorVal;
    }
    if (Array.isArray(colorVal) && colorVal.length > 0) {
      // Use latest valid color in series so default series color matches current trend
      for (let i = colorVal.length - 1; i >= 0; i--) {
        const c = (colorVal as string[])[i];
        if (c && c !== "na") return c;
      }
    }
    return fallback;
  }

  private applyColorTransparency(hexColor: string, transp: number): string {
    const alpha = (100 - transp) / 100;
    if (hexColor.startsWith("#")) {
      const hex = hexColor.replace("#", "");
      let r = 0, g = 0, b = 0;
      if (hex.length === 3) {
        r = parseInt(hex[0] + hex[0], 16);
        g = parseInt(hex[1] + hex[1], 16);
        b = parseInt(hex[2] + hex[2], 16);
      } else if (hex.length >= 6) {
        r = parseInt(hex.substring(0, 2), 16);
        g = parseInt(hex.substring(2, 4), 16);
        b = parseInt(hex.substring(4, 6), 16);
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
    }
    return hexColor;
  }

  private mapComputedToSeries(computed: { time: unknown; value: number }[]): number[] {
    const map = new Map<number, number>();
    computed.forEach((p) => map.set(Number(p.time), p.value));
    return this.candles.map((c) => map.get(c.time) ?? NaN);
  }
}
