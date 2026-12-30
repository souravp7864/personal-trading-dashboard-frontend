import type { Candle } from "../../types/market";
import { tokenizePineScript } from "./pineLexer";
import { PineParser } from "./pineParser";
import {
  PineRuntime,
  type PineCustomPlot,
  type PineShapeMarker,
  type PineFill,
  type PineBarColor,
  type PineBgColor,
  type PineHLine,
  type PineLabelRecord,
  type PineAlertCondition,
  type PineInputDef,
  type PineDiagnosticInfo,
  type PineHtfKey,
} from "./pineRuntime";

export type {
  PineCustomPlot,
  PineShapeMarker,
  PineFill,
  PineBarColor,
  PineBgColor,
  PineHLine,
  PineLabelRecord,
  PineAlertCondition,
  PineInputDef,
  PineDiagnosticInfo,
  PineHtfKey,
};

export interface PineCompilationResult {
  success: boolean;
  title: string;
  overlay: boolean;
  plots: PineCustomPlot[];
  markers: PineShapeMarker[];
  fills: PineFill[];
  barColors: PineBarColor[];
  bgColors: PineBgColor[];
  hlines: PineHLine[];
  labels: PineLabelRecord[];
  alerts: PineAlertCondition[];
  inputs: PineInputDef[];
  diagnostics?: PineDiagnosticInfo;
  logs: string[];
  error?: string;
  errorLine?: number;
  scriptVersion?: number;
}

/**
 * Execute Pine Script v5/v6 against an array of candles using AST parser and runtime engine.
 * @param code    - Pine Script source code
 * @param candles - OHLCV candle array
 * @param opts    - Optional: timeframe string (e.g. "60"), inputOverrides
 */
export function executePineScript(
  code: string,
  candles: Candle[],
  opts?: {
    timeframe?: string;
    inputOverrides?: Record<string, number | boolean | string>;
    htfCandles?: Partial<Record<PineHtfKey, Candle[]>>;
  }
): PineCompilationResult {
  const logs: string[] = [];

  // Detect script version from //@version=N comment
  const versionMatch = code.match(/\/\/@version=(\d+)/);
  const scriptVersion = versionMatch ? parseInt(versionMatch[1], 10) : 5;
  logs.push(`Pine Script™ v${scriptVersion} Compiler initialized.`);

  if (!candles || candles.length === 0) {
    return {
      success: false,
      title: "Script",
      overlay: true,
      plots: [],
      markers: [],
      fills: [],
      barColors: [],
      bgColors: [],
      hlines: [],
      labels: [],
      alerts: [],
      inputs: [],
      logs: ["Error: No market candle data available to execute script."],
      error: "No market candle data available.",
      scriptVersion,
    };
  }

  try {
    // 1. Lexical Analysis
    const tokens = tokenizePineScript(code);

    // 2. Syntactic Analysis (AST Parsing)
    const parser = new PineParser(tokens);
    const ast = parser.parse();

    // 3. Execution on Candle Series
    const runtime = new PineRuntime(candles, {
      timeframe: opts?.timeframe ?? "60",
      version: scriptVersion,
      inputOverrides: opts?.inputOverrides,
      htfCandles: opts?.htfCandles,
    });
    const output = runtime.execute(ast.body);

    logs.push(...output.logs);

    if (
      output.plots.length === 0 &&
      output.markers.length === 0 &&
      output.fills.length === 0 &&
      output.hlines.length === 0 &&
      output.barColors.length === 0 &&
      output.bgColors.length === 0 &&
      output.alertConditions.length === 0
    ) {
      return {
        success: false,
        title: output.title,
        overlay: output.overlay,
        plots: [],
        markers: [],
        fills: [],
        barColors: [],
        bgColors: [],
        hlines: [],
        labels: [],
        alerts: output.alertConditions,
        inputs: output.inputs,
        diagnostics: output.diagnostics,
        scriptVersion,
        logs,
        error:
          "Script compiled without syntax errors, but produced no visual plots, markers, fills, or alert conditions.",
      };
    }

    const summaryParts: string[] = [];
    if (output.plots.length > 0) summaryParts.push(`${output.plots.length} plot(s)`);
    if (output.markers.length > 0) summaryParts.push(`${output.markers.length} signal marker(s)`);
    if (output.fills.length > 0) summaryParts.push(`${output.fills.length} fill cloud(s)`);
    if (output.hlines.length > 0) summaryParts.push(`${output.hlines.length} hline(s)`);
    if (output.labels.length > 0) summaryParts.push(`${output.labels.length} label(s)`);
    if (output.alertConditions.length > 0) summaryParts.push(`${output.alertConditions.length} alert condition(s)`);
    if (output.inputs.length > 0) summaryParts.push(`${output.inputs.length} input(s)`);

    logs.push(
      `Compilation successful: ${summaryParts.join(", ") || "script evaluated successfully"}.`
    );

    return {
      success: true,
      title: output.title,
      overlay: output.overlay,
      plots: output.plots,
      markers: output.markers,
      fills: output.fills,
      barColors: output.barColors,
      bgColors: output.bgColors,
      hlines: output.hlines,
      labels: output.labels,
      alerts: output.alertConditions,
      inputs: output.inputs,
      diagnostics: output.diagnostics,
      scriptVersion,
      logs,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    logs.push(`Compiler error: ${errorMsg}`);
    return {
      success: false,
      title: "Custom Script",
      overlay: true,
      plots: [],
      markers: [],
      fills: [],
      barColors: [],
      bgColors: [],
      hlines: [],
      labels: [],
      alerts: [],
      inputs: [],
      scriptVersion,
      logs,
      error: errorMsg,
    };
  }
}
