import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import type { ChartDrawing, DrawingPoint, DrawingType } from "../types/drawing";
import type { Candle } from "../types/market";
import type {
  PineCustomPlot,
  PineCustomFill,
  PineCustomBgColor,
} from "../types/chart";
import { getDateKeyInTimezone } from "../utils/timezone";

interface DrawingCanvasProps {
  chart: IChartApi | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mainSeries: ISeriesApi<any> | null;
  candles: Candle[];
  activeTool: DrawingType;
  drawings: ChartDrawing[];
  interval?: string;
  timezone?: string;
  sessionBreaks?: {
    enabled: boolean;
    color: string;
    lineStyle: "dashed" | "dotted" | "solid";
  };
  customPlots?: PineCustomPlot[];
  customFills?: PineCustomFill[];
  customBgColors?: PineCustomBgColor[];
  onAddDrawing: (drawing: ChartDrawing) => void;
  onFinishTool: () => void;
}

const DrawingCanvas = memo(function DrawingCanvas({
  chart,
  mainSeries,
  candles,
  activeTool,
  drawings,
  interval,
  timezone,
  sessionBreaks,
  customPlots,
  customFills,
  customBgColors,
  onAddDrawing,
  onFinishTool,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const [startPoint, setStartPoint] = useState<DrawingPoint | null>(null);
  const [currentMouse, setCurrentMouse] = useState<DrawingPoint | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Precompute session break timestamps when candles/interval/timezone change (not per pan frame)
  const sessionBreakTimes = useMemo(() => {
    if (
      !sessionBreaks?.enabled ||
      !interval ||
      ["1d", "3d", "1w", "1M"].includes(interval) ||
      candles.length < 2
    ) {
      return [];
    }
    const times: number[] = [];
    let prevKey = getDateKeyInTimezone(candles[0].time, timezone);
    for (let i = 1; i < candles.length; i++) {
      const currKey = getDateKeyInTimezone(candles[i].time, timezone);
      if (currKey !== prevKey) {
        times.push(candles[i].time);
        prevKey = currKey;
      }
    }
    return times;
  }, [candles, interval, timezone, sessionBreaks?.enabled]);

  // Precompute aligned fill value pairs when plots/fills change (not per pan frame)
  const preparedFills = useMemo(() => {
    if (!customFills || customFills.length === 0 || !customPlots || customPlots.length === 0) {
      return [];
    }
    const candleIndexByTime = new Map<number, number>();
    for (let i = 0; i < candles.length; i++) {
      candleIndexByTime.set(candles[i].time, i);
    }
    return customFills
      .map((fill) => {
        const p1 = customPlots.find((p) => p.id === fill.plot1Id) || customPlots[0];
        const p2 = customPlots.find((p) => p.id === fill.plot2Id) || customPlots[1];
        if (!p1 || !p2 || p1.data.length === 0 || p2.data.length === 0) return null;

        const map2 = new Map<number, number>();
        for (let i = 0; i < p2.data.length; i++) {
          map2.set(p2.data[i].time, p2.data[i].value);
        }

        const pairs: { time: number; v1: number; v2: number; dataIndex: number }[] = [];
        let fallbackIndex = 0;
        for (let i = 0; i < p1.data.length; i++) {
          const d1 = p1.data[i];
          const v2 = map2.get(d1.time);
          if (v2 !== undefined) {
            const candleIdx = candleIndexByTime.get(d1.time) ?? fallbackIndex;
            pairs.push({ time: d1.time, v1: d1.value, v2, dataIndex: candleIdx });
            fallbackIndex++;
          }
        }
        return { fill, pairs };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null && item.pairs.length > 1);
  }, [customFills, customPlots, candles]);

  // Helper to convert mouse event (x, y) into { time, price }
  const getCoordinatesFromEvent = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>): DrawingPoint | null => {
      const canvas = canvasRef.current;
      if (!canvas || !chart || !mainSeries || candles.length === 0) return null;

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const timeVal = chart.timeScale().coordinateToTime(x) as number | null;
      const priceVal = mainSeries.coordinateToPrice(y);

      if (priceVal === null) return null;

      let finalTime = timeVal;
      if (finalTime === null) {
        // Fallback: estimate closest candle time by x coordinate
        const total = candles.length;
        const ratio = Math.max(0, Math.min(1, x / canvas.width));
        const index = Math.floor(ratio * total);
        finalTime = candles[index]?.time ?? candles[candles.length - 1].time;
      }

      return {
        time: finalTime,
        price: Number(priceVal.toFixed(6)),
      };
    },
    [chart, mainSeries, candles]
  );

  // ── Redraw Canvas ────────────────────────────────────────────────────
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !chart || !mainSeries) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const timeScale = chart.timeScale();

    // 0a. Draw Pine Script bgcolor() vertical background highlights
    if (customBgColors && customBgColors.length > 0) {
      customBgColors.forEach((bg) => {
        const x = timeScale.timeToCoordinate(bg.time as unknown as Time);
        if (x !== null && x >= -20 && x <= canvas.width + 20) {
          ctx.fillStyle = bg.color;
          ctx.fillRect(x - 5, 0, 10, canvas.height);
        }
      });
    }

    // 0b. Draw Pine Script fill() cloud bands between two plots (e.g. EMA Cloud)
    if (preparedFills.length > 0) {
      for (let fIdx = 0; fIdx < preparedFills.length; fIdx++) {
        const { fill, pairs } = preparedFills[fIdx];
        const validPoints: { x: number; y1: number; y2: number; dataIndex: number }[] = [];
        for (let i = 0; i < pairs.length; i++) {
          const pt = pairs[i];
          const x = timeScale.timeToCoordinate(pt.time as unknown as Time);
          const y1 = mainSeries.priceToCoordinate(pt.v1);
          const y2 = mainSeries.priceToCoordinate(pt.v2);
          if (x !== null && y1 !== null && y2 !== null) {
            validPoints.push({ x, y1, y2, dataIndex: pt.dataIndex });
          }
        }

        if (fill.colorSeries && fill.colorSeries.length > 0) {
          if (validPoints.length > 1) {
            let segStart = 0;
            let currentColor = fill.colorSeries[validPoints[0].dataIndex] || fill.color;

            const drawSegment = (from: number, to: number, color: string) => {
              if (to <= from) return;
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.moveTo(validPoints[from].x, validPoints[from].y1);
              for (let i = from + 1; i <= to; i++) {
                ctx.lineTo(validPoints[i].x, validPoints[i].y1);
              }
              for (let i = to; i >= from; i--) {
                ctx.lineTo(validPoints[i].x, validPoints[i].y2);
              }
              ctx.closePath();
              ctx.fill();
            };

            for (let i = 1; i < validPoints.length; i++) {
              const nextColor = fill.colorSeries[validPoints[i].dataIndex] || fill.color;
              if (nextColor !== currentColor || i === validPoints.length - 1) {
                drawSegment(segStart, i === validPoints.length - 1 ? i : i - 1, currentColor);
                segStart = i === validPoints.length - 1 ? i : i - 1;
                currentColor = nextColor;
              }
            }
          }
        } else if (validPoints.length > 1) {
          ctx.fillStyle = fill.color;
          ctx.beginPath();
          ctx.moveTo(validPoints[0].x, validPoints[0].y1);
          for (let i = 1; i < validPoints.length; i++) {
            ctx.lineTo(validPoints[i].x, validPoints[i].y1);
          }
          for (let i = validPoints.length - 1; i >= 0; i--) {
            ctx.lineTo(validPoints[i].x, validPoints[i].y2);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 0c. Draw Session breaks (TradingView style vertical day-boundary dividers on intraday charts)
    if (sessionBreaks?.enabled && sessionBreakTimes.length > 0) {
      ctx.strokeStyle = sessionBreaks.color;
      ctx.lineWidth = 1;
      const dash =
        sessionBreaks.lineStyle === "dotted"
          ? [2, 2]
          : sessionBreaks.lineStyle === "solid"
          ? []
          : [4, 4];

      ctx.setLineDash(dash);
      for (let i = 0; i < sessionBreakTimes.length; i++) {
        const x = timeScale.timeToCoordinate(sessionBreakTimes[i] as unknown as Time);
        if (x !== null && x >= 0 && x <= canvas.width) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // 0d. Draw MTF / Level Line labels (PDH, PDL, PWH, PWL, PMH, PML) directly on the chart
    if (customPlots && customPlots.length > 0) {
      const rightScaleW = Math.max(50, chart.priceScale("right").width());
      ctx.font = "600 11px sans-serif";
      ctx.textBaseline = "middle";
      const drawnYs: number[] = [];

      for (const plot of customPlots) {
        if (!plot.id?.startsWith("line_") || plot.visible === false || !plot.title || !plot.data?.length) {
          continue;
        }
        const lastPt = plot.data[plot.data.length - 1];
        if (!lastPt || !Number.isFinite(lastPt.value)) continue;
        const x = timeScale.timeToCoordinate(lastPt.time as unknown as Time);
        const rawY = mainSeries.priceToCoordinate(lastPt.value);
        if (x === null || rawY === null || rawY < 8 || rawY > canvas.height - 8) continue;

        let labelY: number = rawY;
        for (const prevY of drawnYs) {
          if (Math.abs(labelY - prevY) < 13) {
            labelY = prevY + 13;
          }
        }
        drawnYs.push(labelY);

        const textW = ctx.measureText(plot.title).width;
        const maxLabelX = canvas.width - rightScaleW - textW - 6;
        const labelX = Math.max(4, Math.min(x + 8, maxLabelX));

        ctx.fillStyle = plot.color || "#2962ff";
        ctx.fillText(plot.title, labelX, labelY);
      }
      ctx.textBaseline = "alphabetic";
    }

    // 1. Draw committed drawings
    drawings.forEach((d) => {
      const x1 = timeScale.timeToCoordinate(d.p1.time as unknown as Time);
      const y1 = mainSeries.priceToCoordinate(d.p1.price);

      ctx.strokeStyle = d.color;
      ctx.lineWidth = d.lineWidth;
      ctx.fillStyle = d.color;

      if (d.type === "horizontal" && y1 !== null) {
        // Full width horizontal ray
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.moveTo(0, y1);
        ctx.lineTo(canvas.width, y1);
        ctx.stroke();
        ctx.setLineDash([]);

        // Price badge on the right
        ctx.fillStyle = d.color;
        ctx.fillRect(canvas.width - 74, y1 - 10, 70, 20);
        ctx.fillStyle = "#ffffff";
        ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(formatPrice(d.p1.price), canvas.width - 70, y1 + 4);
      } else if (d.type === "vertical" && x1 !== null) {
        // Full height vertical line
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (d.type === "trendline" && d.p2 && x1 !== null && y1 !== null) {
        const x2 = timeScale.timeToCoordinate(d.p2.time as unknown as Time);
        const y2 = mainSeries.priceToCoordinate(d.p2.price);

        if (x2 !== null && y2 !== null) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Endpoint handles
          ctx.beginPath();
          ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
          ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.type === "rectangle" && d.p2 && x1 !== null && y1 !== null) {
        const x2 = timeScale.timeToCoordinate(d.p2.time as unknown as Time);
        const y2 = mainSeries.priceToCoordinate(d.p2.price);

        if (x2 !== null && y2 !== null) {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);

          ctx.fillStyle = "rgba(41, 98, 255, 0.15)";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      } else if (d.type === "measure" && d.p2 && x1 !== null && y1 !== null) {
        const x2 = timeScale.timeToCoordinate(d.p2.time as unknown as Time);
        const y2 = mainSeries.priceToCoordinate(d.p2.price);

        if (x2 !== null && y2 !== null) {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);

          ctx.fillStyle = "rgba(38, 166, 154, 0.18)";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          const diffPrice = d.p2.price - d.p1.price;
          const diffPct = (diffPrice / d.p1.price) * 100;
          const badgeText = `${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(2)}% (${diffPrice >= 0 ? "+" : ""}${formatPrice(diffPrice)})`;

          ctx.fillStyle = "rgba(19, 23, 34, 0.85)";
          ctx.fillRect(rx + 6, ry + 6, 150, 22);
          ctx.fillStyle = diffPct >= 0 ? "#26a69a" : "#ef5350";
          ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(badgeText, rx + 12, ry + 21);
        }
      }
    });

    // 2. Draw active in-progress preview
    if (isDrawing && startPoint && currentMouse) {
      const x1 = timeScale.timeToCoordinate(startPoint.time as unknown as Time);
      const y1 = mainSeries.priceToCoordinate(startPoint.price);
      const x2 = timeScale.timeToCoordinate(currentMouse.time as unknown as Time);
      const y2 = mainSeries.priceToCoordinate(currentMouse.price);

      ctx.strokeStyle = "#2962ff";
      ctx.lineWidth = 2;
      ctx.fillStyle = "#2962ff";

      if (activeTool === "trendline" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
        ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (activeTool === "rectangle" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);

        ctx.fillStyle = "rgba(41, 98, 255, 0.2)";
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (activeTool === "measure" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);

        ctx.fillStyle = "rgba(38, 166, 154, 0.25)";
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);

        const diffPrice = currentMouse.price - startPoint.price;
        const diffPct = (diffPrice / startPoint.price) * 100;
        const badgeText = `${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(2)}% (${diffPrice >= 0 ? "+" : ""}${formatPrice(diffPrice)})`;

        ctx.fillStyle = "rgba(19, 23, 34, 0.85)";
        ctx.fillRect(rx + 6, ry + 6, 150, 22);
        ctx.fillStyle = diffPct >= 0 ? "#26a69a" : "#ef5350";
        ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(badgeText, rx + 12, ry + 21);
      }
    }
  }, [
    drawings,
    isDrawing,
    startPoint,
    currentMouse,
    activeTool,
    chart,
    mainSeries,
    sessionBreaks,
    sessionBreakTimes,
    preparedFills,
    customPlots,
    customBgColors,
  ]);

  const scheduleRedraw = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      redraw();
    });
  }, [redraw]);

  // ── Sync with chart panning / scrolling / resizing ───────────────────
  useEffect(() => {
    if (!chart) return;

    const timeScale = chart.timeScale();
    const sub = () => scheduleRedraw();

    timeScale.subscribeVisibleLogicalRangeChange(sub);
    scheduleRedraw();

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      try {
        timeScale.unsubscribeVisibleLogicalRangeChange(sub);
      } catch {
        /* ignore */
      }
    };
  }, [chart, scheduleRedraw]);

  // ── Resize Observer for Canvas buffer size ───────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          canvas.width = width;
          canvas.height = height;
          scheduleRedraw();
        }
      }
    });

    ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, [scheduleRedraw]);

  // ── Mouse Event Handlers for Interactive Drawing ─────────────────────
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === "cursor") return;

    const pt = getCoordinatesFromEvent(e);
    if (!pt) return;

    if (activeTool === "horizontal") {
      onAddDrawing({
        id: `h_${Date.now()}`,
        type: "horizontal",
        p1: pt,
        color: "#2962ff",
        lineWidth: 1.5,
      });
      onFinishTool();
    } else if (activeTool === "vertical") {
      onAddDrawing({
        id: `v_${Date.now()}`,
        type: "vertical",
        p1: pt,
        color: "#ab47bc",
        lineWidth: 1.5,
      });
      onFinishTool();
    } else {
      // 2-point tools (trendline, rectangle, measure)
      setStartPoint(pt);
      setCurrentMouse(pt);
      setIsDrawing(true);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCoordinatesFromEvent(e);
    if (pt) {
      setCurrentMouse(pt);
      redraw();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPoint) return;

    const endPoint = getCoordinatesFromEvent(e) || currentMouse;
    if (endPoint) {
      onAddDrawing({
        id: `${activeTool}_${Date.now()}`,
        type: activeTool,
        p1: startPoint,
        p2: endPoint,
        color: activeTool === "measure" ? "#26a69a" : "#2962ff",
        lineWidth: 2,
      });
    }

    setIsDrawing(false);
    setStartPoint(null);
    setCurrentMouse(null);
    onFinishTool();
  };

  return (
    <canvas
      ref={canvasRef}
      className={`drawing-overlay-canvas ${activeTool !== "cursor" ? "drawing-active" : ""}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    />
  );
});

export default DrawingCanvas;

function formatPrice(p: number): string {
  if (p >= 1000) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(6);
  return p.toFixed(8);
}
