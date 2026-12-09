import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { IChartApi, ISeriesApi, Logical, Time } from "lightweight-charts";
import type { ChartDrawing, DrawingPoint, DrawingType } from "../types/drawing";
import type { Candle } from "../types/market";
import type {
  PineCustomPlot,
  PineCustomFill,
  PineCustomBgColor,
  PineCustomMarker,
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
  signalMarkers?: PineCustomMarker[];
  selectedDrawingId?: string | null;
  onSelectDrawing?: (id: string | null) => void;
  onUpdateDrawing?: (drawing: ChartDrawing) => void;
  onDeleteDrawing?: (id: string) => void;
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
  signalMarkers,
  selectedDrawingId,
  onSelectDrawing,
  onUpdateDrawing,
  onDeleteDrawing,
  onAddDrawing,
  onFinishTool,
}: DrawingCanvasProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const [startPoint, setStartPoint] = useState<DrawingPoint | null>(null);
  const [currentMouse, setCurrentMouse] = useState<DrawingPoint | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [openMenu, setOpenMenu] = useState<"color" | "text" | "width" | "style" | null>(null);

  const candleMap = useMemo(() => {
    const map = new Map<number, Candle>();
    for (const c of candles) {
      map.set(c.time, c);
    }
    return map;
  }, [candles]);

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
        const lastCandle = candles[candles.length - 1];
        const prevCandle = candles[candles.length - 2];
        const barStep =
          lastCandle && prevCandle ? Math.max(1, lastCandle.time - prevCandle.time) : 3600;
        const logical = chart.timeScale().coordinateToLogical(x);
        if (logical !== null && lastCandle) {
          const offsetBars = (logical as number) - (candles.length - 1);
          finalTime = Math.round(lastCandle.time + offsetBars * barStep);
        } else {
          finalTime = lastCandle.time;
        }
      }

      return {
        time: finalTime,
        price: Number(priceVal.toFixed(6)),
      };
    },
    [chart, mainSeries, candles]
  );

  const timeToX = useCallback(
    (time: number): number | null => {
      if (!chart) return null;
      const timeScale = chart.timeScale();
      const direct = timeScale.timeToCoordinate(time as unknown as Time);
      if (direct !== null) return direct;
      const lastCandle = candles[candles.length - 1];
      const prevCandle = candles[candles.length - 2];
      const barStep =
        lastCandle && prevCandle ? Math.max(1, lastCandle.time - prevCandle.time) : 3600;
      if (lastCandle && time > lastCandle.time) {
        const offsetBars = (time - lastCandle.time) / barStep;
        return timeScale.logicalToCoordinate(
          (candles.length - 1 + offsetBars) as unknown as Logical
        );
      }
      return null;
    },
    [chart, candles]
  );

  // ── Redraw Canvas ────────────────────────────────────────────────────
  const redraw = useCallback(() => {
    const bgCanvas = bgCanvasRef.current;
    const canvas = canvasRef.current;
    if (!canvas || !chart || !mainSeries) return;

    const ctx = canvas.getContext("2d");
    const bgCtx = bgCanvas?.getContext("2d") ?? null;
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (bgCanvas && bgCtx) {
      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    }

    const timeScale = chart.timeScale();
    const toX = timeToX;

    // 0a. Draw Pine Script bgcolor() vertical background highlights (Back layer)
    if (bgCanvas && bgCtx && customBgColors && customBgColors.length > 0) {
      customBgColors.forEach((bg) => {
        const x = timeScale.timeToCoordinate(bg.time as unknown as Time);
        if (x !== null && x >= -20 && x <= bgCanvas.width + 20) {
          bgCtx.fillStyle = bg.color;
          bgCtx.fillRect(x - 5, 0, 10, bgCanvas.height);
        }
      });
    }

    // 0b. Draw Pine Script fill() cloud bands between two plots (Back layer, behind candles)
    if (bgCtx && preparedFills.length > 0) {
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
              bgCtx.fillStyle = color;
              bgCtx.beginPath();
              bgCtx.moveTo(validPoints[from].x, validPoints[from].y1);
              for (let i = from + 1; i <= to; i++) {
                bgCtx.lineTo(validPoints[i].x, validPoints[i].y1);
              }
              for (let i = to; i >= from; i--) {
                bgCtx.lineTo(validPoints[i].x, validPoints[i].y2);
              }
              bgCtx.closePath();
              bgCtx.fill();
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
          bgCtx.fillStyle = fill.color;
          bgCtx.beginPath();
          bgCtx.moveTo(validPoints[0].x, validPoints[0].y1);
          for (let i = 1; i < validPoints.length; i++) {
            bgCtx.lineTo(validPoints[i].x, validPoints[i].y1);
          }
          for (let i = validPoints.length - 1; i >= 0; i--) {
            bgCtx.lineTo(validPoints[i].x, validPoints[i].y2);
          }
          bgCtx.closePath();
          bgCtx.fill();
        }
      }
    }

    // 0c. Draw Session breaks (Back layer, behind candles)
    if (bgCanvas && bgCtx && sessionBreaks?.enabled && sessionBreakTimes.length > 0) {
      bgCtx.strokeStyle = sessionBreaks.color;
      bgCtx.lineWidth = 1;
      const dash =
        sessionBreaks.lineStyle === "dotted"
          ? [2, 2]
          : sessionBreaks.lineStyle === "solid"
          ? []
          : [4, 4];

      bgCtx.setLineDash(dash);
      for (let i = 0; i < sessionBreakTimes.length; i++) {
        const x = timeScale.timeToCoordinate(sessionBreakTimes[i] as unknown as Time);
        if (x !== null && x >= 0 && x <= bgCanvas.width) {
          bgCtx.beginPath();
          bgCtx.moveTo(x, 0);
          bgCtx.lineTo(x, bgCanvas.height);
          bgCtx.stroke();
        }
      }
      bgCtx.setLineDash([]);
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

    // 0e. Draw TradingView-style BUY / SELL speech-bubble badges
    if (signalMarkers && signalMarkers.length > 0) {
      const rightScaleW = Math.max(50, chart.priceScale("right").width());
      ctx.font = "700 11px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      for (const m of signalMarkers) {
        const candle = candleMap.get(m.time);
        if (!candle) continue;
        const x = timeScale.timeToCoordinate(m.time as unknown as Time);
        if (x === null || x < -30 || x > canvas.width - rightScaleW + 20) continue;

        const isAbove = m.position === "aboveBar";
        const anchorPrice = isAbove ? candle.high : candle.low;
        const rawY = mainSeries.priceToCoordinate(anchorPrice);
        if (rawY === null) continue;

        const labelText = (m.text || (isAbove ? "SELL" : "BUY")).trim();
        const isSell = labelText.toUpperCase().includes("SELL") || isAbove;
        const bgColor = isSell ? "#f23645" : "#089981";
        const textW = ctx.measureText(labelText).width;
        const boxW = Math.max(36, textW + 14);
        const boxH = 20;
        const arrowH = 5;
        const arrowW = 5;
        const gap = 6;
        const r = 4;

        const tipY = isAbove ? rawY - gap : rawY + gap;
        const boxTop = isAbove ? tipY - arrowH - boxH : tipY + arrowH;
        const boxLeft = x - boxW / 2;

        ctx.fillStyle = bgColor;
        ctx.beginPath();
        ctx.moveTo(boxLeft + r, boxTop);
        ctx.lineTo(boxLeft + boxW - r, boxTop);
        ctx.quadraticCurveTo(boxLeft + boxW, boxTop, boxLeft + boxW, boxTop + r);
        ctx.lineTo(boxLeft + boxW, boxTop + boxH - r);
        ctx.quadraticCurveTo(
          boxLeft + boxW,
          boxTop + boxH,
          boxLeft + boxW - r,
          boxTop + boxH
        );
        if (isAbove) {
          ctx.lineTo(x + arrowW, boxTop + boxH);
          ctx.lineTo(x, tipY);
          ctx.lineTo(x - arrowW, boxTop + boxH);
        }
        ctx.lineTo(boxLeft + r, boxTop + boxH);
        ctx.quadraticCurveTo(boxLeft, boxTop + boxH, boxLeft, boxTop + boxH - r);
        ctx.lineTo(boxLeft, boxTop + r);
        ctx.quadraticCurveTo(boxLeft, boxTop, boxLeft + r, boxTop);
        if (!isAbove) {
          ctx.moveTo(x - arrowW, boxTop);
          ctx.lineTo(x, tipY);
          ctx.lineTo(x + arrowW, boxTop);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.fillText(labelText, x, boxTop + boxH / 2 + 0.5);
      }

      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // 1. Draw committed drawings
    drawings.forEach((d) => {
      const isSelected = d.id === selectedDrawingId;
      const x1 = toX(d.p1.time);
      const y1 = mainSeries.priceToCoordinate(d.p1.price);

      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? Math.max(2, d.lineWidth) : d.lineWidth;
      ctx.fillStyle = d.color;
      const lineDash =
        d.lineStyle === "dashed"
          ? [6, 4]
          : d.lineStyle === "dotted"
            ? [2, 3]
            : [];

      if (d.type === "horizontal" && y1 !== null) {
        // Full width horizontal line (solid by default, or dashed/dotted)
        ctx.beginPath();
        ctx.setLineDash(lineDash);
        ctx.moveTo(0, y1);
        ctx.lineTo(canvas.width, y1);
        ctx.stroke();
        ctx.setLineDash([]);

        if (d.text) {
          ctx.fillStyle = d.color;
          ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(d.text, 14, y1 - 6);
        }

        if (isSelected) {
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(canvas.width * 0.5, y1, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Price badge on the right
        ctx.fillStyle = d.color;
        ctx.fillRect(canvas.width - 74, y1 - 10, 70, 20);
        ctx.fillStyle = "#ffffff";
        ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(formatPrice(d.p1.price), canvas.width - 70, y1 + 4);
      } else if (d.type === "vertical" && x1 !== null) {
        // Full height vertical line
        ctx.beginPath();
        ctx.setLineDash(lineDash.length > 0 ? lineDash : [4, 4]);
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (d.type === "trendline" && d.p2 && x1 !== null && y1 !== null) {
        const x2 = toX(d.p2.time);
        const y2 = mainSeries.priceToCoordinate(d.p2.price);

        if (x2 !== null && y2 !== null) {
          ctx.beginPath();
          ctx.setLineDash(lineDash);
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Endpoint handles
          ctx.beginPath();
          ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
          ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.type === "rectangle" && d.p2 && x1 !== null && y1 !== null) {
        const x2 = toX(d.p2.time);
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
        const x2 = toX(d.p2.time);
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
      const x1 = toX(startPoint.time);
      const y1 = mainSeries.priceToCoordinate(startPoint.price);
      const x2 = toX(currentMouse.time);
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
    signalMarkers,
    candleMap,
    selectedDrawingId,
    timeToX,
  ]);

  const scheduleRedraw = useCallback(() => {
    redraw();
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      redraw();
    });
  }, [redraw]);

  // ── Sync with chart panning / scrolling / price-axis drag / resizing ───
  useEffect(() => {
    if (!chart) return;

    const timeScale = chart.timeScale();
    const sub = () => scheduleRedraw();
    const parentEl = canvasRef.current?.parentElement;
    let isPointerDownOnChart = false;

    const handleParentPointerDown = () => {
      isPointerDownOnChart = true;
    };
    const handleWindowPointerMove = () => {
      if (isPointerDownOnChart) {
        scheduleRedraw();
      }
    };
    const handleWindowPointerUp = () => {
      if (isPointerDownOnChart) {
        isPointerDownOnChart = false;
        scheduleRedraw();
      }
    };

    timeScale.subscribeVisibleLogicalRangeChange(sub);
    parentEl?.addEventListener("chartPriceScaleChange", sub);
    parentEl?.addEventListener("wheel", sub, { passive: true });
    parentEl?.addEventListener("dblclick", sub);
    parentEl?.addEventListener("pointerdown", handleParentPointerDown);
    window.addEventListener("pointermove", handleWindowPointerMove);
    window.addEventListener("pointerup", handleWindowPointerUp);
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
      parentEl?.removeEventListener("chartPriceScaleChange", sub);
      parentEl?.removeEventListener("wheel", sub);
      parentEl?.removeEventListener("dblclick", sub);
      parentEl?.removeEventListener("pointerdown", handleParentPointerDown);
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
    };
  }, [chart, scheduleRedraw]);

  // ── Hit-testing & Keyboard Delete for Individual Drawing Selection ───
  useEffect(() => {
    if (!chart || !mainSeries || !onSelectDrawing) return;
    const parentEl = canvasRef.current?.parentElement;
    if (!parentEl) return;

    let downX = 0;
    let downY = 0;

    const handleDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handleUp = (e: PointerEvent) => {
      if (activeTool !== "cursor" || e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest(".drawing-floating-bar, .crosshair-plus-anchor")) {
        return;
      }
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
        let hitId: string | null = null;
      for (let i = drawings.length - 1; i >= 0; i--) {
        const d = drawings[i];
        const x1 = timeToX(d.p1.time);
        const y1 = mainSeries.priceToCoordinate(d.p1.price);
        if (d.type === "horizontal" && y1 !== null && Math.abs(py - y1) <= 8) {
          hitId = d.id;
          break;
        }
        if (d.type === "vertical" && x1 !== null && Math.abs(px - x1) <= 8) {
          hitId = d.id;
          break;
        }
        if (d.p2 && x1 !== null && y1 !== null) {
          const x2 = timeToX(d.p2.time);
          const y2 = mainSeries.priceToCoordinate(d.p2.price);
          if (x2 === null || y2 === null) continue;
          if (d.type === "trendline") {
            const dx = x2 - x1;
            const dy = y2 - y1;
            const lenSq = dx * dx + dy * dy;
            const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
            const dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
            if (dist <= 8) {
              hitId = d.id;
              break;
            }
          } else {
            const rx = Math.min(x1, x2);
            const ry = Math.min(y1, y2);
            const rw = Math.abs(x2 - x1);
            const rh = Math.abs(y2 - y1);
            if (px >= rx - 6 && px <= rx + rw + 6 && py >= ry - 6 && py <= ry + rh + 6) {
              hitId = d.id;
              break;
            }
          }
        }
      }
      onSelectDrawing(hitId);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedDrawingId && onDeleteDrawing) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        onDeleteDrawing(selectedDrawingId);
      }
    };

    parentEl.addEventListener("pointerdown", handleDown);
    parentEl.addEventListener("pointerup", handleUp);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      parentEl.removeEventListener("pointerdown", handleDown);
      parentEl.removeEventListener("pointerup", handleUp);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [chart, mainSeries, activeTool, drawings, selectedDrawingId, onSelectDrawing, onDeleteDrawing, timeToX]);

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
          if (bgCanvasRef.current) {
            bgCanvasRef.current.width = width;
            bgCanvasRef.current.height = height;
          }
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

  const selectedDrawing = selectedDrawingId
    ? drawings.find((d) => d.id === selectedDrawingId) ?? null
    : null;

  const paletteColors = [
    "#2962ff", "#ef5350", "#26a69a", "#ff9800", "#ab47bc",
    "#ffffff", "#787b86", "#131722", "#fdd835", "#00bcd4",
  ];

  return (
    <>
      <canvas ref={bgCanvasRef} className="drawing-bg-canvas" />
      <canvas
        ref={canvasRef}
        className={`drawing-overlay-canvas ${activeTool !== "cursor" ? "drawing-active" : ""}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      />
      {selectedDrawing && onDeleteDrawing && (
        <div
          className="drawing-floating-bar"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Color */}
          <div className="drawing-fb-item">
            <button
              type="button"
              className={`drawing-fb-btn ${openMenu === "color" ? "active" : ""}`}
              title="Line color"
              onClick={() => setOpenMenu((m) => (m === "color" ? null : "color"))}
            >
              <span className="drawing-fb-color-icon">
                ✎
                <span
                  className="drawing-fb-color-bar"
                  style={{ background: selectedDrawing.color }}
                />
              </span>
            </button>
            {openMenu === "color" && onUpdateDrawing && (
              <div className="drawing-fb-popover drawing-fb-colors">
                {paletteColors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`drawing-fb-swatch ${selectedDrawing.color === c ? "selected" : ""}`}
                    style={{ background: c }}
                    onClick={() => {
                      onUpdateDrawing({ ...selectedDrawing, color: c });
                      setOpenMenu(null);
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={selectedDrawing.color}
                  title="Custom color"
                  onChange={(e) =>
                    onUpdateDrawing({ ...selectedDrawing, color: e.target.value })
                  }
                  style={{ width: 24, height: 24, border: "none", padding: 0, cursor: "pointer" }}
                />
              </div>
            )}
          </div>

          {/* Text */}
          <div className="drawing-fb-item">
            <button
              type="button"
              className={`drawing-fb-btn ${openMenu === "text" ? "active" : ""}`}
              title="Line text"
              onClick={() => setOpenMenu((m) => (m === "text" ? null : "text"))}
            >
              <span style={{ fontWeight: 700, fontSize: 13 }}>T</span>
            </button>
            {openMenu === "text" && onUpdateDrawing && (
              <div className="drawing-fb-popover drawing-fb-text-pop">
                <input
                  type="text"
                  placeholder="Add label text…"
                  value={selectedDrawing.text || ""}
                  autoFocus
                  onChange={(e) =>
                    onUpdateDrawing({ ...selectedDrawing, text: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") setOpenMenu(null);
                  }}
                />
                {selectedDrawing.text && (
                  <button
                    type="button"
                    onClick={() => onUpdateDrawing({ ...selectedDrawing, text: "" })}
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Width (1px-4px) */}
          <div className="drawing-fb-item">
            <button
              type="button"
              className={`drawing-fb-btn ${openMenu === "width" ? "active" : ""}`}
              title="Line thickness"
              onClick={() => setOpenMenu((m) => (m === "width" ? null : "width"))}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>
                {selectedDrawing.lineWidth}px
              </span>
            </button>
            {openMenu === "width" && onUpdateDrawing && (
              <div className="drawing-fb-popover drawing-fb-list">
                {[1, 2, 3, 4].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`drawing-fb-opt ${selectedDrawing.lineWidth === w ? "selected" : ""}`}
                    onClick={() => {
                      onUpdateDrawing({ ...selectedDrawing, lineWidth: w });
                      setOpenMenu(null);
                    }}
                  >
                    <span>—</span>
                    <span>{w}px</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Style (Solid / Dashed / Dotted) */}
          <div className="drawing-fb-item">
            <button
              type="button"
              className={`drawing-fb-btn ${openMenu === "style" ? "active" : ""}`}
              title="Line style"
              onClick={() => setOpenMenu((m) => (m === "style" ? null : "style"))}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>
                {(selectedDrawing.lineStyle || "solid") === "solid"
                  ? "—"
                  : selectedDrawing.lineStyle === "dashed"
                    ? "---"
                    : "···"}
              </span>
            </button>
            {openMenu === "style" && onUpdateDrawing && (
              <div className="drawing-fb-popover drawing-fb-list">
                {(
                  [
                    { id: "solid", label: "Line", icon: "—" },
                    { id: "dashed", label: "Dashed line", icon: "---" },
                    { id: "dotted", label: "Dotted line", icon: "····" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`drawing-fb-opt ${
                      (selectedDrawing.lineStyle || "solid") === st.id ? "selected" : ""
                    }`}
                    onClick={() => {
                      onUpdateDrawing({ ...selectedDrawing, lineStyle: st.id });
                      setOpenMenu(null);
                    }}
                  >
                    <span>{st.icon}</span>
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="drawing-fb-sep" />

          {/* Delete */}
          <button
            type="button"
            className="drawing-fb-btn danger"
            title="Delete drawing"
            onClick={() => {
              setOpenMenu(null);
              onDeleteDrawing(selectedDrawing.id);
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>

          <button
            type="button"
            className="drawing-fb-btn"
            title="Deselect"
            onClick={() => {
              setOpenMenu(null);
              onSelectDrawing?.(null);
            }}
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
});

export default DrawingCanvas;

function formatPrice(p: number): string {
  if (p >= 1000) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(6);
  return p.toFixed(8);
}
