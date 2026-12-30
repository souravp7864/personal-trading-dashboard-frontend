import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import {
  createChart,
  createSeriesMarkers,
  ColorType,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  LineType,
  AreaSeries,
  BaselineSeries,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import { fetchKlines } from "../services/marketApi";
import { createMarketSocket } from "../services/marketWebSocket";
import type { Candle, Interval } from "../types/market";
import type { ChartType, ActiveIndicator } from "../types/chart";
import type { ChartDrawing, DrawingType } from "../types/drawing";
import {
  computeHeikinAshi,
  computeSMA,
  computeEMA,
  computeWMA,
  computeVWAP,
  computeBollingerBands,
  computeRSI,
  computeMACD,
  computeStochRSI,
  computeATR,
  computeIchimoku,
  computeSuperTrend,
  computeHMA,
  computeVolumeMA,
} from "../features/indicators/calculations";
import ActiveIndicatorsLegend from "./ActiveIndicatorsLegend";
import DrawingCanvas from "./DrawingCanvas";
import LiquidityHeatmapOverlay from "./LiquidityHeatmapOverlay";
import type {
  LiquidityHeatmapResponse,
  LiquidityHeatmapSettings,
} from "../services/liquidityHeatmapApi";
import type { ChartSettings } from "../types/settings";
import {
  executePineScript,
  type PineCompilationResult,
  type PineHtfKey,
} from "../features/pine/pineEngine";
import { getTimeframeSeconds } from "../features/pine/pineRuntime";
import {
  createChartTimeFormatter,
  createChartTickMarkFormatter,
} from "../utils/timezone";

interface MainChartProps {
  paneId?: string;
  isActivePane?: boolean;
  isMultiPane?: boolean;
  onSelectPane?: () => void;
  onSyncCrosshair?: (sourcePaneId: string, time: number | null) => void;
  syncedCrosshairTime?: { sourcePaneId: string; time: number | null } | null;
  onSyncTimeRange?: (
    sourcePaneId: string,
    range: { from: number; to: number } | null
  ) => void;
  syncedTimeRange?: {
    sourcePaneId: string;
    range: { from: number; to: number };
  } | null;
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  settings?: ChartSettings;
  activeIndicators: ActiveIndicator[];
  activeTool: DrawingType;
  activeIconGlyph?: string;
  magnetEnabled?: boolean;
  lockAllDrawings?: boolean;
  hideAllDrawings?: boolean;
  drawings: ChartDrawing[];
  onAddDrawing: (drawing: ChartDrawing) => void;
  selectedDrawingId?: string | null;
  onSelectDrawing?: (id: string | null) => void;
  onUpdateDrawing?: (drawing: ChartDrawing) => void;
  onDeleteDrawing?: (id: string) => void;
  onFinishDrawingTool: () => void;
  onToggleIndicatorVisibility: (instanceId: string) => void;
  onRemoveIndicator: (instanceId: string) => void;
  onEditIndicator?: (indicator: ActiveIndicator) => void;
  onCandlesUpdate?: (candles: Candle[]) => void;
  liquiditySettings?: LiquidityHeatmapSettings;
  onLiquidityDataUpdate?: (data: LiquidityHeatmapResponse) => void;
}

interface OHLCValues {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  volumeMA?: number;
}

export default function MainChart({
  paneId = "pane_0",
  isActivePane = true,
  isMultiPane = false,
  onSelectPane,
  onSyncCrosshair,
  syncedCrosshairTime,
  onSyncTimeRange,
  syncedTimeRange,
  symbol,
  interval,
  chartType,
  settings,
  activeIndicators,
  activeTool,
  activeIconGlyph,
  magnetEnabled,
  lockAllDrawings,
  hideAllDrawings,
  drawings,
  onAddDrawing,
  selectedDrawingId,
  onSelectDrawing,
  onUpdateDrawing,
  onDeleteDrawing,
  onFinishDrawingTool,
  onToggleIndicatorVisibility,
  onRemoveIndicator,
  onEditIndicator,
  onCandlesUpdate,
  liquiditySettings,
  onLiquidityDataUpdate,
}: MainChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const oscContainerRef = useRef<HTMLDivElement>(null);

  const chartRef = useRef<IChartApi | null>(null);
  const oscChartRef = useRef<IChartApi | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const volumeMASeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const indicatorSeriesMap = useRef<Map<string, ISeriesApi<any>[]>>(new Map());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const oscSeriesMap = useRef<Map<string, ISeriesApi<any>[]>>(new Map());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markersPluginRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markersSeriesRef = useRef<ISeriesApi<any> | null>(null);

  const allCandlesRef = useRef<Candle[]>([]);
  const chartTypeRef = useRef<ChartType>(chartType);
  const activeToolRef = useRef<DrawingType>(activeTool);
  const settingsRef = useRef<ChartSettings | undefined>(settings);
  const onCandlesUpdateRef = useRef(onCandlesUpdate);
  const onSyncCrosshairRef = useRef(onSyncCrosshair);
  const onSyncTimeRangeRef = useRef(onSyncTimeRange);
  const paneIdRef = useRef(paneId);
  const isApplyingSyncCrosshairRef = useRef(false);
  const isApplyingSyncTimeRef = useRef(false);
  const isVolMAShownRef = useRef(false);
  const volMAPeriodRef = useRef(20);
  const volUpColorRef = useRef("rgba(38, 166, 154, 0.45)");
  const volDownColorRef = useRef("rgba(239, 83, 80, 0.45)");
  const lastOhlcRef = useRef<OHLCValues | null>(null);
  const pendingOhlcRef = useRef<OHLCValues | null>(null);
  const ohlcRafRef = useRef<number | null>(null);

  const scheduleOhlcUpdate = (next: OHLCValues) => {
    pendingOhlcRef.current = next;
    if (ohlcRafRef.current !== null) return;
    ohlcRafRef.current = window.requestAnimationFrame(() => {
      ohlcRafRef.current = null;
      if (pendingOhlcRef.current) {
        setOhlc(pendingOhlcRef.current);
      }
    });
  };

  const loadingMoreRef = useRef(false);

  const [chartInstance, setChartInstance] = useState<IChartApi | null>(null);
  const htfCandlesCacheRef = useRef<Map<string, Partial<Record<PineHtfKey, Candle[]>>>>(new Map());
  const [htfVersion, setHtfVersion] = useState(0);
  const [livePineLabels, setLivePineLabels] = useState<
    { id: string; price: number; text: string; color: string }[]
  >([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [mainSeriesInstance, setMainSeriesInstance] = useState<ISeriesApi<any> | null>(null);
  const [candlesList, setCandlesList] = useState<Candle[]>([]);

  const [ohlc, setOhlc] = useState<OHLCValues | null>(null);
  const [crosshairPlus, setCrosshairPlus] = useState<{
    y: number;
    price: number;
    time: number;
  } | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const plusMenuOpenRef = useRef(false);
  const isHoveringPlusRef = useRef(false);
  useEffect(() => {
    plusMenuOpenRef.current = plusMenuOpen;
  }, [plusMenuOpen]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveScaleInfo, setLiveScaleInfo] = useState<{
    y: number;
    scaleWidth: number;
    price: number;
    isUp: boolean;
  } | null>(null);
  const [countdownText, setCountdownText] = useState<string>("");

  const syncLiveScaleOverlay = useCallback(() => {
    const chart = chartRef.current;
    const series = mainSeriesRef.current;
    const containerEl = containerRef.current;
    const candles = allCandlesRef.current;
    if (!chart || !series || !containerEl || candles.length === 0) {
      setLiveScaleInfo(null);
      return;
    }
    const last = candles[candles.length - 1];
    const y = series.priceToCoordinate(last.close);
    const containerH = containerEl.clientHeight;
    if (y === null || !Number.isFinite(y) || y < 0 || y > containerH) {
      setLiveScaleInfo(null);
      return;
    }
    const scaleWidth = Math.max(54, Math.round(chart.priceScale("right").width()));
    setLiveScaleInfo({
      y,
      scaleWidth,
      price: last.close,
      isUp: last.close >= last.open,
    });
  }, []);

  const syncLiveScaleOverlayRef = useRef<() => void>(syncLiveScaleOverlay);
  useEffect(() => {
    syncLiveScaleOverlayRef.current = syncLiveScaleOverlay;
  }, [syncLiveScaleOverlay]);

  useEffect(() => {
    chartTypeRef.current = chartType;
  }, [chartType]);

  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    onCandlesUpdateRef.current = onCandlesUpdate;
  }, [onCandlesUpdate]);

  useEffect(() => {
    onSyncCrosshairRef.current = onSyncCrosshair;
  }, [onSyncCrosshair]);

  useEffect(() => {
    onSyncTimeRangeRef.current = onSyncTimeRange;
  }, [onSyncTimeRange]);

  useEffect(() => {
    paneIdRef.current = paneId;
  }, [paneId]);

  // Filter active indicators
  const overlayIndicators = useMemo(
    () => activeIndicators.filter((i) => i.category === "overlay" && i.visible),
    [activeIndicators]
  );
  const oscillatorIndicators = useMemo(
    () => activeIndicators.filter((i) => i.category === "oscillator" && i.visible),
    [activeIndicators]
  );
  const hasOscillators = oscillatorIndicators.length > 0;

  // Check if Volume indicator is active
  const volumeIndicator = useMemo(
    () => activeIndicators.find((i) => i.defId === "volume" && i.visible),
    [activeIndicators]
  );
  const isVolumeActive = !!volumeIndicator;
  const isVolMAShown = isVolumeActive && (
    volumeIndicator?.params?.showMA === true ||
    volumeIndicator?.params?.showMA === "true" ||
    volumeIndicator?.params?.showMA === 1 ||
    (volumeIndicator?.params?.showMA !== false && volumeIndicator?.params?.showMA !== "false" && volumeIndicator?.params?.showMA !== 0 && volumeIndicator?.params?.showMA !== undefined)
  );
  const volMAPeriod = Number(volumeIndicator?.params?.maPeriod) || 20;
  const volMAColor = volumeIndicator?.colors?.ma || "#2962ff";
  const volUpColor = volumeIndicator?.colors?.up || "rgba(38, 166, 154, 0.45)";
  const volDownColor = volumeIndicator?.colors?.down || "rgba(239, 83, 80, 0.45)";

  useEffect(() => {
    isVolMAShownRef.current = isVolMAShown;
    volMAPeriodRef.current = volMAPeriod;
    volUpColorRef.current = volUpColor;
    volDownColorRef.current = volDownColor;
  }, [isVolMAShown, volMAPeriod, volUpColor, volDownColor]);

  const allCustomPlots = useMemo(() => {
    return activeIndicators.flatMap((ind) =>
      ind.visible && ind.customPlots
        ? ind.customPlots.filter((p) => p.visible !== false)
        : []
    );
  }, [activeIndicators]);

  const allCustomFills = useMemo(() => {
    return activeIndicators.flatMap((ind) =>
      ind.visible && ind.customFills ? ind.customFills : []
    );
  }, [activeIndicators]);

  const allCustomBgColors = useMemo(() => {
    return activeIndicators.flatMap((ind) =>
      ind.visible && ind.customBarColors
        ? []
        : ind.visible && ind.customBgColors
        ? ind.customBgColors
        : []
    );
  }, [activeIndicators]);

  const hasRequestSecurity = useMemo(
    () =>
      activeIndicators.some(
        (ind) => ind.visible && Boolean(ind.pineScript?.includes("request.security"))
      ),
    [activeIndicators]
  );

  useEffect(() => {
    if (!hasRequestSecurity || !symbol) return;
    if (htfCandlesCacheRef.current.has(symbol)) return;
    let cancelled = false;
    Promise.allSettled([
      fetchKlines(symbol, "1d", 40),
      fetchKlines(symbol, "1w", 24),
      fetchKlines(symbol, "1M", 12),
    ]).then(([dRes, wRes, mRes]) => {
      if (cancelled) return;
      const entry: Partial<Record<PineHtfKey, Candle[]>> = {};
      if (dRes.status === "fulfilled" && dRes.value.length >= 2) entry.D = dRes.value;
      if (wRes.status === "fulfilled" && wRes.value.length >= 2) entry.W = wRes.value;
      if (mRes.status === "fulfilled" && mRes.value.length >= 2) entry.M = mRes.value;
      if (entry.D || entry.W || entry.M) {
        htfCandlesCacheRef.current.set(symbol, entry);
        setHtfVersion((v) => v + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasRequestSecurity, symbol]);

  const allCustomLabels = useMemo(() => {
    if (livePineLabels.length > 0) return livePineLabels;
    return activeIndicators.flatMap((ind) =>
      ind.visible && ind.customLabels ? ind.customLabels : []
    );
  }, [activeIndicators, livePineLabels]);

  const allSignalMarkers = useMemo(() => {
    return activeIndicators.flatMap((ind) =>
      ind.visible && ind.customMarkers
        ? ind.customMarkers.filter((m) => {
            const upper = (m.text || "").toUpperCase();
            return upper.includes("BUY") || upper.includes("SELL");
          })
        : []
    );
  }, [activeIndicators]);

  const customBarColorMap = useMemo(() => {
    const map = new Map<number, string>();
    activeIndicators.forEach((ind) => {
      if (ind.visible && ind.customBarColors) {
        ind.customBarColors.forEach((bc) => map.set(bc.time, bc.color));
      }
    });
    return map;
  }, [activeIndicators]);

  const customBarColorMapRef = useRef(customBarColorMap);
  useEffect(() => {
    customBarColorMapRef.current = customBarColorMap;
  }, [customBarColorMap]);

  const [dismissedSymbolInterval, setDismissedSymbolInterval] = useState<string | null>(null);
  const isAlertDismissed = dismissedSymbolInterval === `${symbol}_${interval}`;

  const latestTriggeredAlerts = useMemo(() => {
    const list: { indName: string; title: string; message: string; id: string }[] = [];
    activeIndicators.forEach((ind) => {
      if (ind.visible && ind.customAlerts) {
        ind.customAlerts.forEach((a) => {
          if (a.enabled && a.triggeredOnLatest) {
            list.push({
              indName: ind.name,
              title: a.title,
              message: a.message,
              id: `${ind.instanceId}_${a.id}`,
            });
          }
        });
      }
    });
    return list;
  }, [activeIndicators]);

  // ── 1. Create Main Chart Instance (Runs ONCE on mount) ────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const curSettings = settingsRef.current;
    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height: container.clientHeight || 500,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: curSettings?.textColor ?? "#787b86",
      },
      grid: {
        vertLines: {
          visible: curSettings?.showGridLines ?? true,
          color: curSettings?.gridLinesColor ?? "#1e222d",
        },
        horzLines: {
          visible: curSettings?.showGridLines ?? true,
          color: curSettings?.gridLinesColor ?? "#1e222d",
        },
      },
      crosshair: { mode: curSettings?.showCrosshair === false ? 2 : 0 },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: {
          time: true,
          price: true,
        },
        axisDoubleClickReset: {
          time: true,
          price: true,
        },
      },
      localization: {
        timeFormatter: createChartTimeFormatter(curSettings?.timezone),
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: "#2a2e39",
        tickMarkFormatter: createChartTickMarkFormatter(curSettings?.timezone),
      },
      rightPriceScale: {
        borderColor: "#2a2e39",
        visible: curSettings?.rightPriceScale ?? true,
        scaleMargins: {
          top: (curSettings?.scaleMarginTop ?? 10) / 100,
          bottom: (curSettings?.scaleMarginBottom ?? 8) / 100,
        },
        mode: curSettings?.logScale ? 1 : curSettings?.percentageScale ? 2 : 0,
      },
      leftPriceScale: {
        visible: curSettings?.leftPriceScale ?? false,
      },
    });

    chartRef.current = chart;

    // Create main price series (keep above overlay indicator lines)
    const mainSeries = createMainSeries(chart, chartTypeRef.current, curSettings);
    mainSeries.setSeriesOrder(1000);
    mainSeriesRef.current = mainSeries;

    setChartInstance(chart);
    setMainSeriesInstance(mainSeries);

    // Create volume series (bottom 18% of chart) — hidden by default, shown when Volume indicator is active
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      visible: false,
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volumeSeriesRef.current = volumeSeries;

    // Create Volume MA overlay on volume scale — hidden by default, shown when Volume indicator is active & showMA is true
    const volumeMASeries = chart.addSeries(LineSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      color: "#2962ff",
      lineWidth: 1,
      title: "Vol MA",
      visible: false,
    });
    volumeMASeriesRef.current = volumeMASeries;

    // OHLC crosshair subscriber (throttled to animation frames)
    chart.subscribeCrosshairMove((param) => {
      if (!plusMenuOpenRef.current && !isHoveringPlusRef.current) {
        if (param.point && param.point.y >= 8 && param.point.x >= 0 && mainSeriesRef.current) {
          const hoveredPrice = mainSeriesRef.current.coordinateToPrice(param.point.y);
          if (hoveredPrice !== null && Number.isFinite(hoveredPrice)) {
            const fallbackTime =
              allCandlesRef.current[allCandlesRef.current.length - 1]?.time ??
              Math.floor(Date.now() / 1000);
            setCrosshairPlus({
              y: param.point.y,
              price: hoveredPrice,
              time: param.time ? Number(param.time) : fallbackTime,
            });
          } else {
            setCrosshairPlus(null);
          }
        } else {
          setCrosshairPlus(null);
        }
      }

      if (!isApplyingSyncCrosshairRef.current) {
        onSyncCrosshairRef.current?.(
          paneIdRef.current,
          param.time ? Number(param.time) : null
        );
      }
      if (!param.time || !param.seriesData?.size) {
        if (lastOhlcRef.current) {
          scheduleOhlcUpdate(lastOhlcRef.current);
        }
        return;
      }
      const activeSeries = mainSeriesRef.current;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cd = activeSeries ? (param.seriesData.get(activeSeries) as any) : undefined;
      const vd = param.seriesData.get(volumeSeries) as { value: number } | undefined;
      const vma = volumeMASeriesRef.current
        ? (param.seriesData.get(volumeMASeriesRef.current) as { value: number } | undefined)
        : undefined;

      if (cd) {
        const open = cd.open ?? cd.value ?? 0;
        const high = cd.high ?? cd.value ?? 0;
        const low = cd.low ?? cd.value ?? 0;
        const close = cd.close ?? cd.value ?? 0;
        scheduleOhlcUpdate({
          open,
          high,
          low,
          close,
          volume: vd?.value ?? 0,
          volumeMA: vma?.value,
        });
      }
    });

    // Time range sync listener
    const timeSyncHandler = (range: { from: Time; to: Time } | null) => {
      if (isApplyingSyncTimeRef.current || !range) return;
      if (allCandlesRef.current.length === 0) return;
      const from = Number(range.from);
      const to = Number(range.to);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return;
      onSyncTimeRangeRef.current?.(paneIdRef.current, { from, to });
      syncLiveScaleOverlayRef.current();
    };
    chart.timeScale().subscribeVisibleTimeRangeChange(timeSyncHandler);
    const logicalSyncHandler = () => {
      syncLiveScaleOverlayRef.current();
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(logicalSyncHandler);

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
          syncLiveScaleOverlayRef.current();
        }
      }
    });
    ro.observe(container);

    // Vertical mouse drag panning (like TradingView) alongside horizontal pan
    let vertDragStartY: number | null = null;
    let vertDragStartRange: { from: number; to: number } | null = null;
    let vertDragChartHeight = 1;

    const handleVertPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || activeToolRef.current !== "cursor") return;
      const rect = container.getBoundingClientRect();
      // Ignore right price axis and bottom time axis so native axis scaling/double-click stays intact
      if (e.clientX > rect.right - 70 || e.clientY > rect.bottom - 30) return;

      const rightScale = chart.priceScale("right");
      const visibleRange = rightScale.getVisibleRange();
      if (!visibleRange || !Number.isFinite(visibleRange.from) || !Number.isFinite(visibleRange.to)) {
        return;
      }
      vertDragStartY = e.clientY;
      vertDragStartRange = { from: visibleRange.from, to: visibleRange.to };
      vertDragChartHeight = Math.max(rect.height - 30, 1);
    };

    const handleVertPointerMove = (e: PointerEvent) => {
      if (vertDragStartY === null || !vertDragStartRange) return;
      const deltaY = e.clientY - vertDragStartY;
      if (Math.abs(deltaY) < 2) return;

      const span = vertDragStartRange.to - vertDragStartRange.from;
      const deltaPrice = (deltaY / vertDragChartHeight) * span;
      const rightScale = chart.priceScale("right");
      rightScale.setAutoScale(false);
      rightScale.setVisibleRange({
        from: vertDragStartRange.from + deltaPrice,
        to: vertDragStartRange.to + deltaPrice,
      });
      container.dispatchEvent(new Event("chartPriceScaleChange"));
    };

    const handleVertPointerUp = () => {
      vertDragStartY = null;
      vertDragStartRange = null;
    };

    const handlePriceAxisWheel = (e: WheelEvent) => {
      const rect = container.getBoundingClientRect();
      // Only intercept wheel events over the right price scale (excluding bottom time axis)
      if (e.clientX <= rect.right - 70 || e.clientY > rect.bottom - 30) return;

      e.preventDefault();
      e.stopPropagation();

      const rightScale = chart.priceScale("right");
      const visibleRange = rightScale.getVisibleRange();
      if (!visibleRange || !Number.isFinite(visibleRange.from) || !Number.isFinite(visibleRange.to)) {
        return;
      }

      const center = (visibleRange.from + visibleRange.to) / 2;
      const halfSpan = (visibleRange.to - visibleRange.from) / 2;
      if (halfSpan <= 0) return;

      // Scroll up (deltaY < 0) -> smaller price span (taller/longer candles)
      // Scroll down (deltaY > 0) -> larger price span (shorter/compressed candles)
      const factor = Math.min(1.35, Math.max(0.75, Math.pow(1.0015, e.deltaY)));
      const nextHalfSpan = halfSpan * factor;
      rightScale.setAutoScale(false);
      rightScale.setVisibleRange({
        from: center - nextHalfSpan,
        to: center + nextHalfSpan,
      });
      container.dispatchEvent(new Event("chartPriceScaleChange"));
    };

    container.addEventListener("pointerdown", handleVertPointerDown);
    container.addEventListener("wheel", handlePriceAxisWheel, { passive: false, capture: true });
    window.addEventListener("pointermove", handleVertPointerMove);
    window.addEventListener("pointerup", handleVertPointerUp);
    window.addEventListener("pointercancel", handleVertPointerUp);

    const indMap = indicatorSeriesMap.current;

    return () => {
      container.removeEventListener("pointerdown", handleVertPointerDown);
      container.removeEventListener("wheel", handlePriceAxisWheel, { capture: true });
      window.removeEventListener("pointermove", handleVertPointerMove);
      window.removeEventListener("pointerup", handleVertPointerUp);
      window.removeEventListener("pointercancel", handleVertPointerUp);
      if (ohlcRafRef.current !== null) {
        window.cancelAnimationFrame(ohlcRafRef.current);
        ohlcRafRef.current = null;
      }
      try {
        chart.timeScale().unsubscribeVisibleTimeRangeChange(timeSyncHandler);
        chart.timeScale().unsubscribeVisibleLogicalRangeChange(logicalSyncHandler);
      } catch {
        /* ignore */
      }
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      volumeMASeriesRef.current = null;
      markersPluginRef.current = null;
      markersSeriesRef.current = null;
      setChartInstance(null);
      setMainSeriesInstance(null);
      indMap.clear();
    };
  }, []);

  // ── 1b. Toggle Volume & Volume MA Series Visibility based on Volume indicator ──
  useEffect(() => {
    const volumeSeries = volumeSeriesRef.current;
    const volumeMASeries = volumeMASeriesRef.current;
    if (!volumeSeries) return;
    volumeSeries.applyOptions({ visible: isVolumeActive });
    if (volumeMASeries) {
      volumeMASeries.applyOptions({
        visible: isVolMAShown,
        color: volMAColor,
      });
      if (isVolMAShown) {
        if (allCandlesRef.current.length > 0) {
          const vmaData = computeVolumeMA(allCandlesRef.current, volMAPeriod);
          volumeMASeries.setData(vmaData);
        }
      } else {
        volumeMASeries.setData([]);
      }
    }
    const chart = chartRef.current;
    if (chart) {
      chart.priceScale("volume").applyOptions({
        visible: isVolumeActive,
      });
    }
  }, [isVolumeActive, isVolMAShown, volMAPeriod, volMAColor]);

  // ── 2. Data Fetching & Live WebSocket (Runs on symbol or interval changes) ──
  useEffect(() => {
    const chart = chartRef.current;
    const mainSeries = mainSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !mainSeries || !volumeSeries) return;

    let cancelled = false;
    let socket: { close: () => void } | null = null;

    async function loadData() {
      setLoading(true);
      setError(null);

      try {
        const candles = await fetchKlines(symbol, interval, 500);
        if (cancelled) return;

        const currentChart = chartRef.current;
        const currentMainSeries = mainSeriesRef.current;
        const currentVolumeSeries = volumeSeriesRef.current;
        const currentVolumeMASeries = volumeMASeriesRef.current;
        if (!currentChart || !currentMainSeries || !currentVolumeSeries) return;

        allCandlesRef.current = candles;
        const curVolMAPeriod = volMAPeriodRef.current;
        const curIsVolMAShown = isVolMAShownRef.current;
        renderData(
          candles,
          chartTypeRef.current,
          currentMainSeries,
          currentVolumeSeries,
          curIsVolMAShown ? currentVolumeMASeries : null,
          customBarColorMapRef.current,
          curVolMAPeriod,
          volUpColorRef.current,
          volDownColorRef.current
        );
        isApplyingSyncTimeRef.current = true;
        currentChart.priceScale("right").setAutoScale(true);
        currentChart.timeScale().fitContent();
        window.requestAnimationFrame(() => {
          isApplyingSyncTimeRef.current = false;
        });

        if (candles.length > 0) {
          const last = candles[candles.length - 1];
          const volMAData = computeVolumeMA(candles, curVolMAPeriod);
          const lastVolMA = volMAData.length > 0 ? volMAData[volMAData.length - 1].value : undefined;
          const initialOhlc: OHLCValues = {
            open: last.open,
            high: last.high,
            low: last.low,
            close: last.close,
            volume: last.volume,
            volumeMA: lastVolMA,
          };
          lastOhlcRef.current = initialOhlc;
          setOhlc(initialOhlc);
        }
        setLoading(false);
        setCandlesList(candles);
        onCandlesUpdateRef.current?.(candles);

        // Connect live websocket
        socket = createMarketSocket(symbol, interval, (candle) => {
          if (cancelled) return;
          const all = allCandlesRef.current;
          if (all.length > 0 && candle.time < all[all.length - 1].time) {
            return;
          }
          const isNewBar = all.length > 0 && all[all.length - 1].time !== candle.time;
          if (all.length > 0 && all[all.length - 1].time === candle.time) {
            all[all.length - 1] = candle;
          } else {
            all.push(candle);
          }

          if (isNewBar) {
            setCandlesList([...all]);
            onCandlesUpdateRef.current?.([...all]);
          }

          const liveMain = mainSeriesRef.current;
          const liveVol = volumeSeriesRef.current;
          const liveVolMAPeriod = volMAPeriodRef.current;
          const liveVolMA = isVolMAShownRef.current ? volumeMASeriesRef.current : null;
          const currentVolMA =
            liveMain && liveVol
              ? updateLiveCandle(
                  liveMain,
                  liveVol,
                  liveVolMA,
                  candle,
                  chartTypeRef.current,
                  all,
                  liveVolMAPeriod,
                  volUpColorRef.current,
                  volDownColorRef.current
                )
              : undefined;

          const nextOhlc: OHLCValues = {
            open: candle.open,
            high: candle.high,
            low: candle.low,
            close: candle.close,
            volume: candle.volume,
            volumeMA: currentVolMA,
          };
          lastOhlcRef.current = nextOhlc;
          scheduleOhlcUpdate(nextOhlc);
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load chart data");
          setLoading(false);
        }
      }
    }

    loadData();

    // Scroll-back listener
    const timeScale = chart.timeScale();
    const handleRangeChange = (range: { from: number; to: number } | null) => {
      if (!range || loadingMoreRef.current || cancelled) return;
      if (range.from < 10 && allCandlesRef.current.length > 0) {
        loadingMoreRef.current = true;
        const oldest = allCandlesRef.current[0];
        const endTime = oldest.time * 1000 - 1;

        fetchKlines(symbol, interval, 300, endTime)
          .then((older) => {
            if (cancelled || older.length === 0) {
              loadingMoreRef.current = false;
              return;
            }
            const existing = new Set(allCandlesRef.current.map((c) => c.time));
            const fresh = older.filter((c) => !existing.has(c.time));
            if (fresh.length > 0) {
              allCandlesRef.current = [...fresh, ...allCandlesRef.current];
              if (mainSeriesRef.current) {
                renderData(
                  allCandlesRef.current,
                  chartTypeRef.current,
                  mainSeriesRef.current,
                  volumeSeries,
                  isVolMAShownRef.current ? volumeMASeriesRef.current : null,
                  customBarColorMapRef.current,
                  volMAPeriodRef.current
                );
              }
              setCandlesList([...allCandlesRef.current]);
              onCandlesUpdateRef.current?.([...allCandlesRef.current]);
            }
            window.setTimeout(() => {
              loadingMoreRef.current = false;
            }, 1000);
          })
          .catch(() => {
            loadingMoreRef.current = false;
          });
      }
    };
    timeScale.subscribeVisibleLogicalRangeChange(handleRangeChange);

    return () => {
      cancelled = true;
      socket?.close();
      timeScale.unsubscribeVisibleLogicalRangeChange(handleRangeChange);
    };
  }, [symbol, interval, chartInstance]);

  // ── 2. Seamless Chart Type Switching (Zero network calls, instant) ───
  useEffect(() => {
    const chart = chartRef.current;
    const candles = allCandlesRef.current;
    const volumeSeries = volumeSeriesRef.current;

    if (!chart || candles.length === 0 || !volumeSeries) return;

    // Detach markers plugin before removing old main series
    if (markersPluginRef.current) {
      try {
        markersPluginRef.current.detach();
      } catch {
        /* ignore */
      }
      markersPluginRef.current = null;
      markersSeriesRef.current = null;
    }

    // Remove old main series if exists
    if (mainSeriesRef.current) {
      try {
        chart.removeSeries(mainSeriesRef.current);
      } catch {
        /* ignore */
      }
    }

    // Create new main series for chartType (keep above overlay indicator lines)
    const newMainSeries = createMainSeries(chart, chartType, settingsRef.current);
    newMainSeries.setSeriesOrder(1000);
    mainSeriesRef.current = newMainSeries;
    setMainSeriesInstance(newMainSeries);

    // Render candles immediately
    renderData(
      candles,
      chartType,
      newMainSeries,
      volumeSeries,
      isVolMAShownRef.current ? volumeMASeriesRef.current : null,
      customBarColorMapRef.current,
      volMAPeriodRef.current,
      volUpColorRef.current,
      volDownColorRef.current
    );
  }, [chartType]);

  // ── Re-render candles when custom Pine bar colors or Volume colors change ──
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const candles = allCandlesRef.current;
    if (mainSeries && volumeSeries && candles.length > 0) {
      renderData(
        candles,
        chartTypeRef.current,
        mainSeries,
        volumeSeries,
        isVolMAShownRef.current ? volumeMASeriesRef.current : null,
        customBarColorMap,
        volMAPeriod,
        volUpColor,
        volDownColor
      );
    }
  }, [customBarColorMap, volMAPeriod, volUpColor, volDownColor]);

  // ── 3. Render Overlay Indicators on Main Chart ───────────────────────
  useEffect(() => {
    const chart = chartRef.current;
    const candles = allCandlesRef.current;
    if (!chart) return;

    // Clear previous overlay series
    indicatorSeriesMap.current.forEach((seriesList) => {
      seriesList.forEach((s) => chart.removeSeries(s));
    });
    indicatorSeriesMap.current.clear();

    if (candles.length === 0) {
      if (markersPluginRef.current) {
        try {
          markersPluginRef.current.setMarkers([]);
        } catch {
          /* ignore */
        }
      }
      return;
    }

    const pineResults = new Map<string, PineCompilationResult>();

    // Add each active overlay indicator
    overlayIndicators.forEach((ind) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const createdSeries: ISeriesApi<any>[] = [];

      if (ind.defId === "liquidity_heatmap") {
        // Rendered by dedicated LiquidityHeatmapOverlay canvas — skip LineSeries fallback
        return;
      }
      if (ind.defId === "sma") {
        const period = Number(ind.params.period) || 20;
        const data = computeSMA(candles, period);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#2962ff",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(data);
        createdSeries.push(s);
      } else if (ind.defId === "ema") {
        const period = Number(ind.params.period) || 20;
        const data = computeEMA(candles, period);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#ff9800",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(data);
        createdSeries.push(s);
      } else if (ind.defId === "wma") {
        const period = Number(ind.params.period) || 20;
        const data = computeWMA(candles, period);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#ab47bc",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(data);
        createdSeries.push(s);
      } else if (ind.defId === "vwap") {
        const data = computeVWAP(candles);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#ffeb3b",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(data);
        createdSeries.push(s);
      } else if (ind.defId === "bollinger") {
        const period = Number(ind.params.period) || 20;
        const stdDev = Number(ind.params.stdDev) || 2;
        const bb = computeBollingerBands(candles, period, stdDev);

        const upperSeries = chart.addSeries(LineSeries, {
          color: ind.colors.upper || "#26a69a",
          lineWidth: 1,
          lineStyle: 2,
          priceLineVisible: false,
        });
        upperSeries.setData(bb.upper);

        const midSeries = chart.addSeries(LineSeries, {
          color: ind.colors.middle || "#ff9800",
          lineWidth: 1,
          priceLineVisible: false,
        });
        midSeries.setData(bb.middle);

        const lowerSeries = chart.addSeries(LineSeries, {
          color: ind.colors.lower || "#ef5350",
          lineWidth: 1,
          lineStyle: 2,
          priceLineVisible: false,
        });
        lowerSeries.setData(bb.lower);

        createdSeries.push(upperSeries, midSeries, lowerSeries);
      } else if (ind.defId === "ichimoku") {
        const ich = computeIchimoku(candles);
        const tenkanS = chart.addSeries(LineSeries, {
          color: ind.colors.tenkan || "#2962ff",
          lineWidth: 1,
          priceLineVisible: false,
        });
        tenkanS.setData(ich.tenkan);

        const kijunS = chart.addSeries(LineSeries, {
          color: ind.colors.kijun || "#e91e63",
          lineWidth: 1,
          priceLineVisible: false,
        });
        kijunS.setData(ich.kijun);

        const senkouAS = chart.addSeries(LineSeries, {
          color: ind.colors.senkouA || "#4caf50",
          lineWidth: 1,
          lineStyle: 2,
          priceLineVisible: false,
        });
        senkouAS.setData(ich.senkouA);

        const senkouBS = chart.addSeries(LineSeries, {
          color: ind.colors.senkouB || "#f44336",
          lineWidth: 1,
          lineStyle: 2,
          priceLineVisible: false,
        });
        senkouBS.setData(ich.senkouB);

        createdSeries.push(tenkanS, kijunS, senkouAS, senkouBS);
      } else if (
        ind.defId === "comm_supertrend" ||
        ind.defId === "strat_supertrend" ||
        ind.defId === "my_script_supertrend"
      ) {
        const period = Number(ind.params.period) || 10;
        const mult = Number(ind.params.multiplier || ind.params.mult) || 3;
        const stData = computeSuperTrend(candles, period, mult);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#26a69a",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(stData.map((d) => ({ time: d.time, value: d.value })));
        createdSeries.push(s);
      } else if (ind.defId === "comm_hull" || ind.defId === "alma") {
        const period = Number(ind.params.period || ind.params.windowSize) || 16;
        const hmaData = computeHMA(candles, period);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || "#00e676",
          lineWidth: 2,
          priceLineVisible: false,
        });
        s.setData(hmaData);
        createdSeries.push(s);
      } else if (ind.defId === "strat_sma_cross") {
        const fastData = computeSMA(candles, 9);
        const slowData = computeSMA(candles, 21);
        const fastS = chart.addSeries(LineSeries, {
          color: ind.colors.fast || "#26a69a",
          lineWidth: 2,
          priceLineVisible: false,
        });
        fastS.setData(fastData);

        const slowS = chart.addSeries(LineSeries, {
          color: ind.colors.slow || "#ef5350",
          lineWidth: 2,
          priceLineVisible: false,
        });
        slowS.setData(slowData);
        createdSeries.push(fastS, slowS);
      } else if (ind.defId === "my_script_cloud") {
        const fastData = computeEMA(candles, 20);
        const slowData = computeEMA(candles, 50);
        const fastS = chart.addSeries(LineSeries, {
          color: "#2962ff",
          lineWidth: 2,
          priceLineVisible: false,
        });
        fastS.setData(fastData);

        const slowS = chart.addSeries(LineSeries, {
          color: "#ff9800",
          lineWidth: 2,
          priceLineVisible: false,
        });
        slowS.setData(slowData);
        createdSeries.push(fastS, slowS);
      } else if (ind.defId === "strat_bb_breakout") {
        const bb = computeBollingerBands(candles, 20, 2);
        const upS = chart.addSeries(LineSeries, { color: "#26a69a", lineWidth: 1, priceLineVisible: false });
        upS.setData(bb.upper);
        const midS = chart.addSeries(LineSeries, { color: "#ff9800", lineWidth: 1, priceLineVisible: false });
        midS.setData(bb.middle);
        const lowS = chart.addSeries(LineSeries, { color: "#ef5350", lineWidth: 1, priceLineVisible: false });
        lowS.setData(bb.lower);
        createdSeries.push(upS, midS, lowS);
      } else if (ind.pineScript) {
        try {
          const htfCandles = htfCandlesCacheRef.current.get(symbol);
          const res = executePineScript(ind.pineScript, candles, {
            timeframe: interval,
            inputOverrides: ind.inputOverrides,
            htfCandles,
          });
          pineResults.set(ind.instanceId, res);

          if (res.success && res.plots.length > 0) {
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
            ind.customPlots?.forEach((p) => {
              existingPlotMeta.set(p.id || p.title, {
                color: p.color,
                lineWidth: p.lineWidth,
                lineStyle: p.lineStyle,
                plotType: p.plotType,
                visible: p.visible,
              });
            });

            res.plots.forEach((plot) => {
              const meta = existingPlotMeta.get(plot.id || plot.title);
              if (meta?.visible === false) return;

              const color = meta?.color || plot.color;
              const lineWidth = (Math.max(1, Math.min(meta?.lineWidth || plot.lineWidth, 4)) as 1 | 2 | 3 | 4);
              const resolvedStyle = meta?.lineStyle || plot.lineStyle;
              const lineStyleNum = resolvedStyle === "dashed" ? 2 : resolvedStyle === "dotted" ? 1 : 0;
              const disableAutoscale = plot.autoscale === false || plot.id?.startsWith("line_");
              const isLevelLine = Boolean(plot.id?.startsWith("line_"));

              const s = chart.addSeries(LineSeries, {
                color,
                lineWidth,
                lineStyle: lineStyleNum,
                ...(plot.plotType === "step" ? { lineType: LineType.WithSteps } : {}),
                priceLineVisible: false,
                ...(isLevelLine || ind.showPaneLabels === false || ind.labelsOnPriceScale === false
                  ? { lastValueVisible: false }
                  : {}),
                ...(disableAutoscale
                  ? {
                      autoscaleInfoProvider: () => null,
                    }
                  : {}),
              });
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              s.setData(plot.data as any);
              createdSeries.push(s);
            });
          }
        } catch {
          /* fallback */
        }
      } else if (
        ind.defId === "pine_custom" &&
        ind.customPlots &&
        ind.customPlots.length > 0
      ) {
        ind.customPlots.filter((p) => p.visible !== false).forEach((plot) => {
          const disableAutoscale = plot.autoscale === false || plot.id?.startsWith("line_");
          const isLevelLine = Boolean(plot.id?.startsWith("line_"));
          const s = chart.addSeries(LineSeries, {
            color: plot.color,
            lineWidth: (Math.max(1, Math.min(plot.lineWidth, 4)) as 1 | 2 | 3 | 4),
            lineStyle: plot.lineStyle === "dashed" ? 2 : plot.lineStyle === "dotted" ? 1 : 0,
            priceLineVisible: false,
            ...(isLevelLine || ind.showPaneLabels === false || ind.labelsOnPriceScale === false
              ? { lastValueVisible: false }
              : {}),
            ...(disableAutoscale
              ? {
                  autoscaleInfoProvider: () => null,
                }
              : {}),
          });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          s.setData(plot.data as any);
          createdSeries.push(s);
        });
      } else {
        // Fallback for any other overlay indicator
        const data = computeSMA(candles, 20);
        const s = chart.addSeries(LineSeries, {
          color: ind.colors.line || Object.values(ind.colors)[0] || "#2962ff",
          lineWidth: 2,
          title: ind.shortName,
        });
        s.setData(data);
        createdSeries.push(s);
      }

      if (createdSeries.length > 0) {
        createdSeries.forEach((s) => s.setSeriesOrder(0));
        indicatorSeriesMap.current.set(ind.instanceId, createdSeries);
      }
    });
    if (mainSeriesRef.current) {
      mainSeriesRef.current.setSeriesOrder(1000);
    }

    // Synchronize Pine Script signal markers (BUY / SELL plotshape)
    const mainSeries = mainSeriesRef.current;
    if (mainSeries) {
      const allMarkers: {
        time: Time;
        position: "aboveBar" | "belowBar" | "inBar";
        color: string;
        shape: "arrowUp" | "arrowDown" | "circle" | "square";
        text?: string;
      }[] = [];

      overlayIndicators.forEach((ind) => {
        if (!ind.visible) return;

        if (ind.pineScript) {
          try {
            const htfCandles = htfCandlesCacheRef.current.get(symbol);
            const res =
              pineResults.get(ind.instanceId) ??
              executePineScript(ind.pineScript, candles, {
                timeframe: interval,
                inputOverrides: ind.inputOverrides,
                htfCandles,
              });
            if (res.success && res.markers) {
              res.markers.forEach((m) => {
                const upper = (m.text || "").toUpperCase();
                if (upper.includes("BUY") || upper.includes("SELL")) return;
                allMarkers.push({
                  time: m.time as unknown as Time,
                  position: m.position,
                  color: m.color,
                  shape: m.shape,
                  text: m.text,
                });
              });
            }
          } catch {
            /* ignore */
          }
        } else if (ind.customMarkers) {
          ind.customMarkers.forEach((m) => {
            const upper = (m.text || "").toUpperCase();
            if (upper.includes("BUY") || upper.includes("SELL")) return;
            allMarkers.push({
              time: m.time as unknown as Time,
              position: m.position,
              color: m.color,
              shape: m.shape,
              text: m.text,
            });
          });
        }
      });

      allMarkers.sort((a, b) => Number(a.time) - Number(b.time));

      try {
        if (markersPluginRef.current && markersSeriesRef.current !== mainSeries) {
          markersPluginRef.current.detach();
          markersPluginRef.current = null;
          markersSeriesRef.current = null;
        }
        if (markersPluginRef.current) {
          markersPluginRef.current.setMarkers(allMarkers);
        } else if (allMarkers.length > 0) {
          markersPluginRef.current = createSeriesMarkers(mainSeries, allMarkers);
          markersSeriesRef.current = mainSeries;
        }
      } catch {
        /* ignore */
      }
    }

    const collectedLabels = Array.from(pineResults.values()).flatMap((r) =>
      r.success && r.labels ? r.labels : []
    );
    setLivePineLabels(collectedLabels);
  }, [overlayIndicators, candlesList, symbol, interval, chartInstance, mainSeriesInstance, htfVersion]);

  // ── 4. Render Oscillator Sub-Chart (RSI, MACD, Stoch RSI, ATR) ───────
  useEffect(() => {
    const oscContainer = oscContainerRef.current;
    const candles = allCandlesRef.current;
    if (!oscContainer || !hasOscillators || candles.length === 0) {
      if (oscChartRef.current) {
        oscChartRef.current.remove();
        oscChartRef.current = null;
        oscSeriesMap.current.clear();
      }
      return;
    }

    if (!oscChartRef.current) {
      const curSettings = settingsRef.current;
      const oscChart = createChart(oscContainer, {
        width: oscContainer.clientWidth,
        height: oscContainer.clientHeight,
        layout: {
          background: { color: curSettings?.backgroundColor ?? "#131722" },
          textColor: curSettings?.textColor ?? "#787b86",
        },
        grid: {
          vertLines: { color: curSettings?.gridLinesColor ?? "#1e222d" },
          horzLines: { color: curSettings?.gridLinesColor ?? "#1e222d" },
        },
        localization: {
          timeFormatter: createChartTimeFormatter(curSettings?.timezone),
        },
        timeScale: {
          timeVisible: true,
          secondsVisible: false,
          borderColor: "#2a2e39",
          tickMarkFormatter: createChartTickMarkFormatter(curSettings?.timezone),
        },
        rightPriceScale: { borderColor: "#2a2e39" },
      });
      oscChartRef.current = oscChart;

      // Sync visible time range with main chart
      if (chartRef.current) {
        const mainTS = chartRef.current.timeScale();
        const oscTS = oscChart.timeScale();
        mainTS.subscribeVisibleLogicalRangeChange((range) => {
          if (range) oscTS.setVisibleLogicalRange(range);
        });
      }
    }

    const oscChart = oscChartRef.current;
    if (!oscChart) return;

    // Clear previous oscillator series
    oscSeriesMap.current.forEach((sList) => {
      sList.forEach((s) => oscChart.removeSeries(s));
    });
    oscSeriesMap.current.clear();

    oscillatorIndicators.forEach((ind) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sList: ISeriesApi<any>[] = [];

      if (ind.defId === "rsi") {
        const period = Number(ind.params.period) || 14;
        const rsiData = computeRSI(candles, period);
        const s = oscChart.addSeries(LineSeries, {
          color: ind.colors.line || "#b388ff",
          lineWidth: 2,
          title: `RSI ${period}`,
        });
        s.setData(rsiData);
        sList.push(s);
      } else if (ind.defId === "macd") {
        const macdRes = computeMACD(candles);
        const macdLine = oscChart.addSeries(LineSeries, {
          color: ind.colors.macd || "#2962ff",
          lineWidth: 2,
        });
        macdLine.setData(macdRes.macdLine);

        const sigLine = oscChart.addSeries(LineSeries, {
          color: ind.colors.signal || "#ff9800",
          lineWidth: 2,
        });
        sigLine.setData(macdRes.signalLine);

        const histSeries = oscChart.addSeries(HistogramSeries, {
          priceFormat: { type: "volume" },
        });
        histSeries.setData(macdRes.histogram);

        sList.push(macdLine, sigLine, histSeries);
      } else if (ind.defId === "stoch_rsi") {
        const stochRes = computeStochRSI(candles);
        const kSeries = oscChart.addSeries(LineSeries, {
          color: ind.colors.k || "#2962ff",
          lineWidth: 2,
          title: "%K",
        });
        kSeries.setData(stochRes.k);

        const dSeries = oscChart.addSeries(LineSeries, {
          color: ind.colors.d || "#ff9800",
          lineWidth: 2,
          title: "%D",
        });
        dSeries.setData(stochRes.d);
        sList.push(kSeries, dSeries);
      } else if (ind.defId === "atr") {
        const period = Number(ind.params.period) || 14;
        const atrData = computeATR(candles, period);
        const s = oscChart.addSeries(LineSeries, {
          color: ind.colors.line || "#00bcd4",
          lineWidth: 2,
          title: `ATR ${period}`,
        });
        s.setData(atrData);
        sList.push(s);
      } else if (
        ind.defId === "strat_rsi_rev" ||
        ind.defId === "my_script_rsi"
      ) {
        const rsiData = computeRSI(candles, 14);
        const s = oscChart.addSeries(LineSeries, {
          color: ind.colors.line || "#b388ff",
          lineWidth: 2,
          title: "RSI (14)",
        });
        s.setData(rsiData);
        sList.push(s);
      } else if (
        ind.defId === "strat_macd_mom" ||
        ind.defId === "comm_vwmacd"
      ) {
        const macdRes = computeMACD(candles);
        const m = oscChart.addSeries(LineSeries, {
          color: "#2962ff",
          lineWidth: 2,
        });
        m.setData(macdRes.macdLine);
        const sig = oscChart.addSeries(LineSeries, {
          color: "#ff9800",
          lineWidth: 2,
        });
        sig.setData(macdRes.signalLine);
        sList.push(m, sig);
      } else if (ind.pineScript) {
        try {
          const res = executePineScript(ind.pineScript, candles, {
            timeframe: interval,
            inputOverrides: ind.inputOverrides,
          });
          if (res.success && res.plots.length > 0) {
            const existingPlotMeta = new Map<
              string,
              {
                color?: string;
                lineWidth?: number;
                lineStyle?: "solid" | "dashed" | "dotted";
                visible?: boolean;
              }
            >();
            ind.customPlots?.forEach((p) => {
              existingPlotMeta.set(p.id || p.title, {
                color: p.color,
                lineWidth: p.lineWidth,
                lineStyle: p.lineStyle,
                visible: p.visible,
              });
            });

            res.plots.forEach((plot) => {
              const meta = existingPlotMeta.get(plot.id || plot.title);
              if (meta?.visible === false) return;
              const lineStyleNum =
                meta?.lineStyle === "dashed" ? 2 : meta?.lineStyle === "dotted" ? 1 : 0;
              const s = oscChart.addSeries(LineSeries, {
                color: meta?.color || plot.color,
                lineWidth: (Math.max(1, Math.min(meta?.lineWidth || plot.lineWidth, 4)) as 1 | 2 | 3 | 4),
                lineStyle: lineStyleNum,
                title: plot.title,
              });
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              s.setData(plot.data as any);
              sList.push(s);
            });
          }
        } catch {
          /* fallback */
        }
      } else if (
        ind.defId === "pine_custom" &&
        ind.customPlots &&
        ind.customPlots.length > 0
      ) {
        ind.customPlots.filter((p) => p.visible !== false).forEach((plot) => {
          const s = oscChart.addSeries(LineSeries, {
            color: plot.color,
            lineWidth: (Math.max(1, Math.min(plot.lineWidth, 4)) as 1 | 2 | 3 | 4),
            title: plot.title,
          });
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          s.setData(plot.data as any);
          sList.push(s);
        });
      } else {
        // Fallback for any other oscillator
        const rsiData = computeRSI(candles, 14);
        const s = oscChart.addSeries(LineSeries, {
          color: ind.colors.line || Object.values(ind.colors)[0] || "#b388ff",
          lineWidth: 2,
          title: ind.shortName,
        });
        s.setData(rsiData);
        sList.push(s);
      }

      if (sList.length > 0) {
        oscSeriesMap.current.set(ind.instanceId, sList);
      }
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        oscChart.applyOptions({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(oscContainer);

    return () => ro.disconnect();
  }, [oscillatorIndicators, hasOscillators, candlesList, symbol, interval]);

  // ── 5. Dynamically Apply Chart Settings Changes ──────────────────────
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !settings) return;

    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: settings.textColor,
      },
      grid: {
        vertLines: {
          visible: settings.showGridLines,
          color: settings.gridLinesColor,
        },
        horzLines: {
          visible: settings.showGridLines,
          color: settings.gridLinesColor,
        },
      },
      crosshair: {
        mode: settings.showCrosshair ? 0 : 2,
      },
      localization: {
        timeFormatter: createChartTimeFormatter(settings.timezone),
      },
      timeScale: {
        tickMarkFormatter: createChartTickMarkFormatter(settings.timezone),
      },
      rightPriceScale: {
        visible: settings.rightPriceScale,
        scaleMargins: {
          top: (settings.scaleMarginTop ?? 10) / 100,
          bottom: (settings.scaleMarginBottom ?? 8) / 100,
        },
        mode: settings.logScale ? 1 : settings.percentageScale ? 2 : 0,
      },
      leftPriceScale: {
        visible: settings.leftPriceScale,
      },
    });

    if (oscChartRef.current) {
      oscChartRef.current.applyOptions({
        layout: {
          background: { color: settings.backgroundColor },
          textColor: settings.textColor,
        },
        grid: {
          vertLines: {
            visible: settings.showGridLines,
            color: settings.gridLinesColor,
          },
          horzLines: {
            visible: settings.showGridLines,
            color: settings.gridLinesColor,
          },
        },
        localization: {
          timeFormatter: createChartTimeFormatter(settings.timezone),
        },
        timeScale: {
          tickMarkFormatter: createChartTickMarkFormatter(settings.timezone),
        },
      });
    }

    if (
      mainSeriesRef.current &&
      (chartTypeRef.current === "candles" ||
        chartTypeRef.current === "heikin_ashi" ||
        chartTypeRef.current === "hollow")
    ) {
      const upColor = settings.bodyEnabled ? settings.bodyUpColor : "transparent";
      const downColor = settings.bodyEnabled ? settings.bodyDownColor : "transparent";
      mainSeriesRef.current.applyOptions({
        upColor,
        downColor,
        borderVisible: settings.bordersEnabled,
        borderColor: settings.bordersUpColor,
        borderUpColor: settings.bordersUpColor,
        borderDownColor: settings.bordersDownColor,
        wickVisible: settings.wickEnabled,
        wickColor: settings.wickUpColor,
        wickUpColor: settings.wickUpColor,
        wickDownColor: settings.wickDownColor,
      });
    }
  }, [settings]);

  const sessionBreaksConfig = useMemo(
    () => ({
      enabled: settings?.sessionBreaksEnabled ?? true,
      color: settings?.sessionBreaksColor ?? "#2962ff",
      lineStyle: settings?.sessionBreaksLineStyle ?? "dashed",
    }),
    [
      settings?.sessionBreaksEnabled,
      settings?.sessionBreaksColor,
      settings?.sessionBreaksLineStyle,
    ]
  );

  // ── 6. Apply Incoming Crosshair & Time Range Sync ───────────────────
  useEffect(() => {
    const chart = chartRef.current;
    const mainSeries = mainSeriesRef.current;
    if (!chart || !mainSeries) return;
    if (!syncedCrosshairTime) {
      isApplyingSyncCrosshairRef.current = true;
      try {
        chart.clearCrosshairPosition();
      } catch {
        /* ignore */
      } finally {
        isApplyingSyncCrosshairRef.current = false;
      }
      return;
    }
    if (syncedCrosshairTime.sourcePaneId === paneId) return;

    isApplyingSyncCrosshairRef.current = true;
    try {
      if (syncedCrosshairTime.time === null) {
        chart.clearCrosshairPosition();
      } else {
        const candles = allCandlesRef.current;
        const match = candles.find((c) => c.time === syncedCrosshairTime.time);
        const price = match ? match.close : candles[candles.length - 1]?.close ?? 0;
        chart.setCrosshairPosition(
          price,
          syncedCrosshairTime.time as unknown as Time,
          mainSeries
        );
      }
    } catch {
      /* ignore */
    } finally {
      isApplyingSyncCrosshairRef.current = false;
    }
  }, [syncedCrosshairTime, paneId]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !syncedTimeRange) return;
    if (syncedTimeRange.sourcePaneId === paneId) return;
    if (allCandlesRef.current.length === 0) return;
    if (syncedTimeRange.range.from >= syncedTimeRange.range.to) return;

    isApplyingSyncTimeRef.current = true;
    try {
      chart.timeScale().setVisibleRange({
        from: syncedTimeRange.range.from as unknown as Time,
        to: syncedTimeRange.range.to as unknown as Time,
      });
    } catch {
      /* ignore */
    } finally {
      window.requestAnimationFrame(() => {
        isApplyingSyncTimeRef.current = false;
      });
    }
  }, [syncedTimeRange, paneId]);

  // ── 6b. Live Price Scale & Bar-Close Countdown Timer ────────────────
  useEffect(() => {
    const showCountdown = settings?.showCountdownToBarClose ?? true;
    const showRightScale = settings?.rightPriceScale ?? true;
    if (!showRightScale || !showCountdown || candlesList.length === 0) {
      return;
    }

    const updateTimer = () => {
      const candles = allCandlesRef.current;
      if (candles.length === 0) return;
      const last = candles[candles.length - 1];
      const intervalSec = getTimeframeSeconds(interval);
      const closeTimeSec = last.time + intervalSec;
      const remaining = Math.max(0, closeTimeSec - Math.floor(Date.now() / 1000));
      setCountdownText(formatCountdown(remaining));
      syncLiveScaleOverlayRef.current();
    };

    const initId = window.setTimeout(updateTimer, 0);
    const id = window.setInterval(updateTimer, 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [interval, candlesList, settings?.showCountdownToBarClose, settings?.rightPriceScale]);

  return (
    <div
      className={`chart-area ${isMultiPane ? "multi-pane-cell" : ""} ${
        isMultiPane && isActivePane ? "active-pane" : ""
      }`}
      onMouseDown={onSelectPane}
    >
      {isMultiPane && (
        <div className="pane-header-badge">
          <span className="pane-symbol">{symbol}</span>
          <span className="pane-interval">{interval}</span>
        </div>
      )}
      {/* Real-time Pine Script Alert Notification Toast */}
      {(settings?.alertPopupEnabled ?? true) &&
        latestTriggeredAlerts.length > 0 &&
        !isAlertDismissed && (
          <div className="chart-alert-toast">
            <div className="chart-alert-toast-header">
              <span className="chart-alert-toast-title">
                🔔 Pine Script Alert Triggered
              </span>
              <button
                className="chart-alert-toast-close"
                onClick={() => setDismissedSymbolInterval(`${symbol}_${interval}`)}
                title="Dismiss alert"
              >
                ✕
              </button>
            </div>
            <div className="chart-alert-toast-content">
              {latestTriggeredAlerts.map((item) => (
                <div key={item.id} className="chart-alert-toast-item">
                  <span className="chart-alert-toast-tag">
                    {item.title} ({item.indName})
                  </span>
                  <span className="chart-alert-toast-msg">{item.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Active Indicators on-chart Legend */}
      <ActiveIndicatorsLegend
        indicators={activeIndicators}
        onToggleVisibility={onToggleIndicatorVisibility}
        onRemove={onRemoveIndicator}
        onEdit={onEditIndicator}
      />

      {/* OHLC Bar Legend */}
      {ohlc && !loading && (settings?.showStatusLine ?? true) && (
        <div className="chart-ohlc-legend">
          {(settings?.showOHLC ?? true) && (
            <>
              <span>
                <span className="label">O</span>
                <span
                  style={{
                    color: ohlc.close >= ohlc.open ? "var(--green)" : "var(--red)",
                  }}
                >
                  {formatPrice(ohlc.open)}
                </span>
              </span>
              <span>
                <span className="label">H</span>
                <span
                  style={{
                    color: ohlc.close >= ohlc.open ? "var(--green)" : "var(--red)",
                  }}
                >
                  {formatPrice(ohlc.high)}
                </span>
              </span>
              <span>
                <span className="label">L</span>
                <span
                  style={{
                    color: ohlc.close >= ohlc.open ? "var(--green)" : "var(--red)",
                  }}
                >
                  {formatPrice(ohlc.low)}
                </span>
              </span>
              <span>
                <span className="label">C</span>
                <span
                  style={{
                    color: ohlc.close >= ohlc.open ? "var(--green)" : "var(--red)",
                  }}
                >
                  {formatPrice(ohlc.close)}
                </span>
              </span>
            </>
          )}
          {isVolumeActive && (settings?.showVolume ?? true) && (
            <>
              <span>
                <span className="label">Vol</span>
                <span>{formatVolume(ohlc.volume)}</span>
              </span>
              {isVolMAShown && ohlc.volumeMA !== undefined && (
                <span>
                  <span className="label">Vol MA</span>
                  <span style={{ color: volMAColor }}>{formatVolume(ohlc.volumeMA)}</span>
                </span>
              )}
            </>
          )}
        </div>
      )}

      {/* Main Chart Container with Overlay Drawing Canvas */}
      <div
        className="chart-canvas-wrapper"
        style={{
          flex: hasOscillators ? "0 0 72%" : "1 1 100%",
          height: hasOscillators ? "72%" : "100%",
          backgroundColor: settings?.backgroundColor ?? "#131722",
        }}
      >
        {settings?.showWatermark && (
          <div className="chart-watermark">{settings.watermarkText || symbol}</div>
        )}
        <div ref={containerRef} className="chart-container" />
        {(settings?.rightPriceScale ?? true) &&
          (settings?.showCountdownToBarClose ?? true) &&
          liveScaleInfo && (
            <div
              className={`live-price-countdown-badge ${liveScaleInfo.isUp ? "up" : "down"}`}
              style={{
                top: `${Math.max(2, liveScaleInfo.y - 11)}px`,
                width: `${liveScaleInfo.scaleWidth}px`,
                backgroundColor: liveScaleInfo.isUp ? "#26a69a" : "#ef5350",
              }}
            >
              <span className="live-price-badge-val">
                {formatPrice(liveScaleInfo.price)}
              </span>
              {countdownText && (
                <span className="live-price-badge-timer">{countdownText}</span>
              )}
            </div>
          )}
        {chartInstance && mainSeriesInstance && crosshairPlus && (
          <div
            className="crosshair-plus-anchor"
            style={{
              top: Math.max(4, crosshairPlus.y - 11),
              right: Math.max(54, chartInstance.priceScale("right").width() + 2),
            }}
            onMouseEnter={() => {
              isHoveringPlusRef.current = true;
            }}
            onMouseLeave={() => {
              isHoveringPlusRef.current = false;
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`crosshair-plus-btn ${plusMenuOpen ? "active" : ""}`}
              title={`Draw horizontal line at ${formatPrice(crosshairPlus.price)}`}
              onClick={(e) => {
                e.stopPropagation();
                setPlusMenuOpen((v) => !v);
              }}
            >
              +
            </button>
            {plusMenuOpen && (
              <div
                className="crosshair-plus-menu"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="crosshair-plus-menu-item"
                  onClick={() => {
                    onAddDrawing({
                      id: `hline_${Date.now()}`,
                      type: "horizontal",
                      p1: {
                        time: crosshairPlus.time,
                        price: Number(crosshairPlus.price.toFixed(6)),
                      },
                      color: "#2962ff",
                      lineWidth: 2,
                    });
                    setPlusMenuOpen(false);
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <circle cx="12" cy="12" r="2" fill="currentColor" />
                  </svg>
                  <span>Draw horizontal line at {formatPrice(crosshairPlus.price)}</span>
                  <span className="crosshair-plus-shortcut">Alt + H</span>
                </button>
              </div>
            )}
          </div>
        )}
        {chartInstance && mainSeriesInstance && (
          <>
            {liquiditySettings &&
              activeIndicators.some(
                (i) => i.defId === "liquidity_heatmap" && i.visible
              ) && (
                <LiquidityHeatmapOverlay
                  chart={chartInstance}
                  mainSeries={mainSeriesInstance}
                  symbol={symbol}
                  interval={interval}
                  settings={liquiditySettings}
                  onDataUpdate={onLiquidityDataUpdate}
                />
              )}
            <DrawingCanvas
            chart={chartInstance}
            mainSeries={mainSeriesInstance}
            candles={candlesList}
            activeTool={activeTool}
            activeIconGlyph={activeIconGlyph}
            magnetEnabled={magnetEnabled}
            lockAllDrawings={lockAllDrawings}
            hideAllDrawings={hideAllDrawings}
            drawings={drawings}
            interval={interval}
            timezone={settings?.timezone}
            sessionBreaks={sessionBreaksConfig}
            customPlots={allCustomPlots}
            customLabels={allCustomLabels}
            customFills={allCustomFills}
            customBgColors={allCustomBgColors}
            signalMarkers={allSignalMarkers}
            selectedDrawingId={selectedDrawingId}
            onSelectDrawing={onSelectDrawing}
            onUpdateDrawing={onUpdateDrawing}
            onDeleteDrawing={onDeleteDrawing}
            onAddDrawing={onAddDrawing}
            onFinishTool={onFinishDrawingTool}
          />
          </>
        )}
      </div>

      {/* Synchronized Oscillator Sub-Chart Pane */}
      {hasOscillators && (
        <div className="oscillator-pane-wrapper" style={{ height: "28%" }}>
          <div className="oscillator-pane-header">
            <span>Sub-panel Indicators</span>
          </div>
          <div ref={oscContainerRef} className="oscillator-container" />
        </div>
      )}

      {loading && <div className="chart-status">Loading market data…</div>}
      {error && <div className="chart-status error">⚠ {error}</div>}
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createMainSeries(chart: IChartApi, type: ChartType, settings?: ChartSettings): ISeriesApi<any> {
  const upColor = settings?.bodyEnabled ? (settings?.bodyUpColor ?? "#26a69a") : "transparent";
  const downColor = settings?.bodyEnabled ? (settings?.bodyDownColor ?? "#ef5350") : "transparent";
  const borderUpColor = settings?.bordersUpColor ?? "#26a69a";
  const borderDownColor = settings?.bordersDownColor ?? "#ef5350";
  const borderVisible = settings?.bordersEnabled ?? true;
  const wickUpColor = settings?.wickUpColor ?? "#26a69a";
  const wickDownColor = settings?.wickDownColor ?? "#ef5350";
  const wickVisible = settings?.wickEnabled ?? true;

  const priceFormat =
    settings?.precision && settings.precision !== "default"
      ? {
          type: "price" as const,
          precision: Number(settings.precision),
          minMove: 1 / Math.pow(10, Number(settings.precision)),
        }
      : undefined;

  switch (type) {
    case "bars":
      return chart.addSeries(BarSeries, {
        upColor: settings?.bodyUpColor ?? "#26a69a",
        downColor: settings?.bodyDownColor ?? "#ef5350",
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "hollow":
      return chart.addSeries(CandlestickSeries, {
        upColor: "#131722",
        downColor,
        borderVisible,
        borderColor: borderUpColor,
        borderUpColor,
        borderDownColor,
        wickVisible,
        wickColor: wickUpColor,
        wickUpColor,
        wickDownColor,
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "line":
      return chart.addSeries(LineSeries, {
        color: "#2962ff",
        lineWidth: 2,
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "area":
      return chart.addSeries(AreaSeries, {
        topColor: "rgba(41, 98, 255, 0.4)",
        bottomColor: "rgba(41, 98, 255, 0.0)",
        lineColor: "#2962ff",
        lineWidth: 2,
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "baseline":
      return chart.addSeries(BaselineSeries, {
        baseValue: { type: "price", price: 0 },
        topLineColor: borderUpColor,
        bottomLineColor: borderDownColor,
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "columns":
      return chart.addSeries(HistogramSeries, {
        color: "#2962ff",
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "heikin_ashi":
      return chart.addSeries(CandlestickSeries, {
        upColor,
        downColor,
        borderVisible,
        borderColor: borderUpColor,
        borderUpColor,
        borderDownColor,
        wickVisible,
        wickColor: wickUpColor,
        wickUpColor,
        wickDownColor,
        ...(priceFormat ? { priceFormat } : {}),
      });
    case "candles":
    default:
      return chart.addSeries(CandlestickSeries, {
        upColor,
        downColor,
        borderVisible,
        borderColor: borderUpColor,
        borderUpColor,
        borderDownColor,
        wickVisible,
        wickColor: wickUpColor,
        wickUpColor,
        wickDownColor,
        ...(priceFormat ? { priceFormat } : {}),
      });
  }
}

function renderData(
  candles: Candle[],
  chartType: ChartType,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mainSeries: ISeriesApi<any>,
  volumeSeries: ISeriesApi<"Histogram">,
  volumeMASeries?: ISeriesApi<"Line"> | null,
  customBarColors?: Map<number, string>,
  volMAPeriod: number = 20,
  volUpColor: string = "rgba(38, 166, 154, 0.45)",
  volDownColor: string = "rgba(239, 83, 80, 0.45)"
) {
  const isHA = chartType === "heikin_ashi";
  const displayCandles = isHA ? computeHeikinAshi(candles) : candles;

  if (
    chartType === "candles" ||
    chartType === "hollow" ||
    chartType === "heikin_ashi" ||
    chartType === "bars"
  ) {
    mainSeries.setData(
      displayCandles.map((c) => {
        const customColor = customBarColors?.get(c.time);
        return {
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          ...(customColor
            ? {
                color: customColor,
                borderColor: customColor,
                wickColor: customColor,
              }
            : {}),
        };
      })
    );
  } else if (chartType === "line" || chartType === "area") {
    mainSeries.setData(
      displayCandles.map((c) => ({
        time: c.time as Time,
        value: c.close,
      }))
    );
  } else if (chartType === "baseline") {
    const avg =
      displayCandles.reduce((acc, c) => acc + c.close, 0) /
      (displayCandles.length || 1);
    mainSeries.applyOptions({ baseValue: { type: "price", price: avg } });
    mainSeries.setData(
      displayCandles.map((c) => ({
        time: c.time as Time,
        value: c.close,
      }))
    );
  } else if (chartType === "columns") {
    mainSeries.setData(
      displayCandles.map((c) => ({
        time: c.time as Time,
        value: c.close,
        color: c.close >= c.open ? "#26a69a" : "#ef5350",
      }))
    );
  }

  // Volume
  volumeSeries.setData(
    candles.map((c) => ({
      time: c.time as Time,
      value: c.volume,
      color: c.close >= c.open ? volUpColor : volDownColor,
    }))
  );

  // Volume Moving Average
  if (volumeMASeries) {
    const volMA = computeVolumeMA(candles, volMAPeriod);
    volumeMASeries.setData(volMA);
  }
}

function updateLiveCandle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mainSeries: ISeriesApi<any>,
  volumeSeries: ISeriesApi<"Histogram">,
  volumeMASeries: ISeriesApi<"Line"> | null,
  candle: Candle,
  chartType: ChartType,
  allCandles: Candle[],
  volMAPeriod: number = 20,
  volUpColor: string = "rgba(38, 166, 154, 0.45)",
  volDownColor: string = "rgba(239, 83, 80, 0.45)"
): number | undefined {
  const isHA = chartType === "heikin_ashi";
  let targetCandle = candle;

  if (isHA) {
    const haCandles = computeHeikinAshi(allCandles.slice(-Math.min(allCandles.length, 50)));
    targetCandle = haCandles[haCandles.length - 1] || candle;
  }

  if (
    chartType === "candles" ||
    chartType === "hollow" ||
    chartType === "heikin_ashi" ||
    chartType === "bars"
  ) {
    mainSeries.update({
      time: targetCandle.time as Time,
      open: targetCandle.open,
      high: targetCandle.high,
      low: targetCandle.low,
      close: targetCandle.close,
    });
  } else {
    mainSeries.update({
      time: targetCandle.time as Time,
      value: targetCandle.close,
    });
  }

  volumeSeries.update({
    time: candle.time as Time,
    value: candle.volume,
    color: candle.close >= candle.open ? volUpColor : volDownColor,
  });

  if (allCandles.length >= volMAPeriod && volMAPeriod > 0) {
    let sum = 0;
    for (let i = allCandles.length - volMAPeriod; i < allCandles.length; i++) {
      sum += allCandles[i].volume;
    }
    const maVal = sum / volMAPeriod;
    if (volumeMASeries) {
      volumeMASeries.update({ time: candle.time as Time, value: maVal });
    }
    return maVal;
  }
  return undefined;
}

function formatCountdown(remainingSeconds: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  if (remainingSeconds >= 86400) {
    const days = Math.floor(remainingSeconds / 86400);
    const hours = Math.floor((remainingSeconds % 86400) / 3600);
    const mins = Math.floor((remainingSeconds % 3600) / 60);
    const secs = remainingSeconds % 60;
    return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  if (remainingSeconds >= 3600) {
    const hours = Math.floor(remainingSeconds / 3600);
    const mins = Math.floor((remainingSeconds % 3600) / 60);
    const secs = remainingSeconds % 60;
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  return `${pad(mins)}:${pad(secs)}`;
}

function formatPrice(price: number): string {
  if (price >= 1000) return price.toFixed(2);
  if (price >= 1) return price.toFixed(4);
  if (price >= 0.01) return price.toFixed(6);
  return price.toFixed(8);
}

function formatVolume(vol: number): string {
  if (vol >= 1_000_000_000) return (vol / 1_000_000_000).toFixed(2) + "B";
  if (vol >= 1_000_000) return (vol / 1_000_000).toFixed(2) + "M";
  if (vol >= 1_000) return (vol / 1_000).toFixed(2) + "K";
  return vol.toFixed(2);
}
