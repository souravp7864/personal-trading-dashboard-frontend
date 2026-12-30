import type {
  ActiveIndicator,
  MarkerStyleConfig,
  PineAlertCondition,
  PineCustomMarker,
} from "../../types/chart";
import type { Candle } from "../../types/market";
import { executePineScript, type PineHtfKey } from "../pine/pineEngine";
import { BUILTIN_INDICATORS } from "./indicatorRegistry";

/**
 * Preserve user alert enabled/disabled toggles when Pine Script alerts are recalculated.
 */
export function mergeAlertEnabledState(
  newAlerts: PineAlertCondition[],
  previousAlerts?: PineAlertCondition[]
): PineAlertCondition[] {
  if (!previousAlerts || previousAlerts.length === 0) return newAlerts;
  return newAlerts.map((nextAlert) => {
    const prev = previousAlerts.find(
      (a) => a.id === nextAlert.id || a.title === nextAlert.title
    );
    return prev ? { ...nextAlert, enabled: prev.enabled } : nextAlert;
  });
}

export function applyMarkerStyles(
  markers: PineCustomMarker[],
  markerStyles?: Record<string, MarkerStyleConfig>
): PineCustomMarker[] {
  if (!markerStyles) return markers;
  const buyMeta = markerStyles["BUY Signal"];
  const sellMeta = markerStyles["SELL Signal"];

  const toPosition = (loc?: string, fallback: PineCustomMarker["position"] = "belowBar") => {
    if (loc === "Below bar" || loc === "Bottom") return "belowBar" as const;
    if (loc === "Above bar" || loc === "Top") return "aboveBar" as const;
    return fallback;
  };

  return markers.flatMap((m) => {
    const upperText = (m.text || "").toUpperCase();
    const isBuy = upperText.includes("BUY") || (!upperText.includes("SELL") && m.shape === "arrowUp");
    const isSell = upperText.includes("SELL") || (!upperText.includes("BUY") && m.shape === "arrowDown");

    if (isBuy && buyMeta) {
      if (!buyMeta.visible) return [];
      return [{ ...m, position: toPosition(buyMeta.location, m.position) }];
    }
    if (isSell && sellMeta) {
      if (!sellMeta.visible) return [];
      return [{ ...m, position: toPosition(sellMeta.location, m.position) }];
    }
    return [m];
  });
}

/**
 * Ensure built-in Pine indicators carry their pineScript source if loaded from older storage.
 */
export function hydrateIndicatorScript(indicator: ActiveIndicator): ActiveIndicator {
  const def = BUILTIN_INDICATORS.find((b) => b.id === indicator.defId);
  if (def?.pineScript) {
    if (
      !indicator.pineScript ||
      (indicator.defId === "ema_cloud_signals_v6" &&
        indicator.pineScript.includes("barcolor(bullTrend ? color.green : color.red)"))
    ) {
      return { ...indicator, pineScript: def.pineScript, customBarColors: [] };
    }
  }
  if (
    indicator.pineScript &&
    indicator.pineScript.includes("EMA Cloud + 1H BUY SELL Signal") &&
    indicator.pineScript.includes("barcolor(bullTrend ? color.green : color.red)")
  ) {
    return {
      ...indicator,
      pineScript: indicator.pineScript.replace(
        /\r?\n?barcolor\(bullTrend \? color\.green : color\.red\)\r?\n?/,
        "\n"
      ),
      customBarColors: [],
    };
  }
  return indicator;
}

/**
 * Strip heavy per-candle runtime arrays while preserving all user settings,
 * plot style metadata, input overrides, alert preferences, and Pine Script source.
 */
export function stripComputedIndicatorData(
  indicators: ActiveIndicator[]
): ActiveIndicator[] {
  return indicators.map((ind) => {
    const hydrated = hydrateIndicatorScript(ind);
    if (!hydrated.pineScript) return hydrated;
    return {
      ...hydrated,
      customPlots: hydrated.customPlots?.map((p) => ({ ...p, data: [] })),
      customFills: hydrated.customFills?.map((f) => ({
        ...f,
        colorSeries: undefined,
      })),
      customMarkers: [],
      customBarColors: [],
      customBgColors: [],
    };
  });
}

/**
 * Recalculate a single indicator's plot points, markers, fills, and alerts
 * using new OHLCV candle data and timeframe, while preserving all user-configured
 * settings (instanceId, colors, line widths, visibility, input overrides, alert toggles).
 */
export function recalculateIndicatorForCandles(
  rawIndicator: ActiveIndicator,
  candles: Candle[],
  interval: string,
  htfCandles?: Partial<Record<PineHtfKey, Candle[]>>
): ActiveIndicator {
  const indicator = hydrateIndicatorScript(rawIndicator);
  if (!candles || candles.length === 0) return indicator;

  // For Pine Script indicators (both custom and templated)
  if (indicator.pineScript) {
    try {
      const res = executePineScript(indicator.pineScript, candles, {
        timeframe: interval,
        inputOverrides: indicator.inputOverrides,
        htfCandles,
      });

      if (res.success) {
        // Build map of existing plot customizations (color, linewidth, style, visibility)
        const existingPlotMeta = new Map<
          string,
          {
            color?: string;
            lineWidth?: number;
            lineStyle?: "solid" | "dashed" | "dotted";
            plotType?: "line" | "histogram" | "step";
            visible?: boolean;
          }
        >();

        if (indicator.customPlots) {
          indicator.customPlots.forEach((p) => {
            const key = p.id || p.title;
            existingPlotMeta.set(key, {
              color: p.color,
              lineWidth: p.lineWidth,
              lineStyle: p.lineStyle,
              plotType: p.plotType,
              visible: p.visible,
            });
          });
        }

        const updatedPlots = res.plots.map((p) => {
          const key = p.id || p.title;
          const meta = existingPlotMeta.get(key);
          return {
            ...p,
            color: meta?.color || p.color,
            lineWidth: meta?.lineWidth || p.lineWidth,
            lineStyle: meta?.lineStyle || p.lineStyle || "solid",
            plotType: meta?.plotType || p.plotType || "line",
            visible: meta?.visible !== undefined ? meta.visible : p.visible ?? true,
          };
        });

        return {
          ...indicator,
          name: res.title || indicator.name,
          category: res.overlay ? "overlay" : "oscillator",
          customPlots: updatedPlots,
          customMarkers: applyMarkerStyles(res.markers, indicator.markerStyles),
          customFills: res.fills.map((f) => ({
            ...f,
            color: f.color,
          })),
          customBarColors: res.barColors,
          customBgColors: res.bgColors,
          customHLines: res.hlines,
          customLabels: res.labels,
          customAlerts: mergeAlertEnabledState(res.alerts, indicator.customAlerts),
          diagnostics: res.diagnostics,
          inputDefs: res.inputs,
        };
      }

      // If script compiled cleanly but produced 0 outputs on this symbol/timeframe,
      // clear stale data from the previous symbol rather than keeping ghost plots/markers.
      if (res.error?.includes("produced no visual plots")) {
        return {
          ...indicator,
          name: res.title || indicator.name,
          category: res.overlay ? "overlay" : "oscillator",
          customPlots: indicator.customPlots?.map((p) => ({ ...p, data: [] })) ?? [],
          customMarkers: [],
          customFills: [],
          customBarColors: [],
          customBgColors: [],
          customHLines: [],
          customLabels: [],
          customAlerts: mergeAlertEnabledState(res.alerts, indicator.customAlerts),
          diagnostics: res.diagnostics,
          inputDefs: res.inputs,
        };
      }
    } catch (err) {
      console.warn("Failed to recalculate indicator:", indicator.name, err);
    }
  }

  return indicator;
}

/**
 * Recalculate an array of active indicators for newly loaded market candles.
 */
export function recalculateAllIndicators(
  indicators: ActiveIndicator[],
  candles: Candle[],
  interval: string,
  htfCandles?: Partial<Record<PineHtfKey, Candle[]>>
): ActiveIndicator[] {
  if (!candles || candles.length === 0) return indicators;

  return indicators.map((rawInd) => {
    const ind = hydrateIndicatorScript(rawInd);
    return ind.pineScript
      ? recalculateIndicatorForCandles(ind, candles, interval, htfCandles)
      : ind;
  });
}
