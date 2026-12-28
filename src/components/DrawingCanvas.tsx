import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { IChartApi, ISeriesApi, Logical, Time } from "lightweight-charts";
import type { ChartDrawing, DrawingPoint, DrawingType } from "../types/drawing";
import type { Candle } from "../types/market";
import type {
  PineCustomPlot,
  PineCustomLabel,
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
  activeIconGlyph?: string;
  magnetEnabled?: boolean;
  lockAllDrawings?: boolean;
  hideAllDrawings?: boolean;
  drawings: ChartDrawing[];
  interval?: string;
  timezone?: string;
  sessionBreaks?: {
    enabled: boolean;
    color: string;
    lineStyle: "dashed" | "dotted" | "solid";
  };
  customPlots?: PineCustomPlot[];
  customLabels?: PineCustomLabel[];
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
  activeIconGlyph = "★",
  magnetEnabled = false,
  lockAllDrawings = false,
  hideAllDrawings = false,
  drawings,
  interval,
  timezone,
  sessionBreaks,
  customPlots,
  customLabels,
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
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const liveDragDrawingRef = useRef<ChartDrawing | null>(null);
  const [startPoint, setStartPoint] = useState<DrawingPoint | null>(null);
  const [currentMouse, setCurrentMouse] = useState<DrawingPoint | null>(null);
  const [multiPoints, setMultiPoints] = useState<DrawingPoint[]>([]);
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

      let finalPrice = Number(priceVal);
      if (magnetEnabled) {
        const snapCandle = candleMap.get(finalTime);
        if (snapCandle) {
          const candidates = [snapCandle.open, snapCandle.high, snapCandle.low, snapCandle.close];
          let bestDist = Infinity;
          let bestPrice = finalPrice;
          for (const cPrice of candidates) {
            const cy = mainSeries.priceToCoordinate(cPrice);
            if (cy !== null) {
              const d = Math.abs(cy - y);
              if (d < bestDist && d <= 18) {
                bestDist = d;
                bestPrice = cPrice;
              }
            }
          }
          finalPrice = bestPrice;
        }
      }

      return {
        time: finalTime,
        price: Number(finalPrice.toFixed(6)),
      };
    },
    [chart, mainSeries, candles, magnetEnabled, candleMap]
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

    // 0d. Draw MTF / Level Line labels (PDH, PDL, PWH, PWL, PMH, PML, P, R1-R3, S1-S3) on the right side
    {
      const rightScaleW = Math.max(50, chart.priceScale("right").width());
      ctx.font = "700 11px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textBaseline = "middle";
      const drawnYs: number[] = [];

      const seenTexts = new Set<string>();
      const items: { text: string; price: number; color: string; x: number }[] = [];

      if (customLabels && customLabels.length > 0 && candles.length > 0) {
        const lastCandleTime = candles[candles.length - 1].time;
        const lastX = timeScale.timeToCoordinate(lastCandleTime as unknown as Time);
        if (lastX !== null) {
          for (const lb of customLabels) {
            const txt = (lb.text || "").trim();
            if (!txt || !Number.isFinite(lb.price) || seenTexts.has(txt)) continue;
            seenTexts.add(txt);
            items.push({ text: txt, price: lb.price, color: lb.color || "#2962ff", x: lastX });
          }
        }
      }

      if (customPlots && customPlots.length > 0) {
        for (const plot of customPlots) {
          if (!plot.id?.startsWith("line_") || plot.visible === false || !plot.title || !plot.data?.length) {
            continue;
          }
          const txt = plot.title.trim();
          if (seenTexts.has(txt)) continue;
          const lastPt = plot.data[plot.data.length - 1];
          if (!lastPt || !Number.isFinite(lastPt.value)) continue;
          const x = timeScale.timeToCoordinate(lastPt.time as unknown as Time);
          if (x === null) continue;
          seenTexts.add(txt);
          items.push({ text: txt, price: lastPt.value, color: plot.color || "#2962ff", x });
        }
      }

      const positioned = items
        .map((it) => ({ ...it, rawY: mainSeries.priceToCoordinate(it.price) as number | null }))
        .filter((it): it is typeof it & { rawY: number } => it.rawY !== null && it.rawY >= 8 && it.rawY <= canvas.height - 8)
        .sort((a, b) => a.rawY - b.rawY);

      for (const it of positioned) {
        let labelY = it.rawY;
        for (const prevY of drawnYs) {
          if (Math.abs(labelY - prevY) < 13) {
            labelY = prevY + 13;
          }
        }
        drawnYs.push(labelY);

        const textW = ctx.measureText(it.text).width;
        const maxLabelX = canvas.width - rightScaleW - textW - 6;
        const labelX = Math.max(4, Math.min(it.x + 10, maxLabelX));

        ctx.fillStyle = it.color;
        ctx.fillText(it.text, labelX, labelY);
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

    const renderDrawingItem = (d: ChartDrawing, isSelected: boolean) => {
      const x1 = toX(d.p1.time);
      const y1 = mainSeries.priceToCoordinate(d.p1.price);
      const x2 = d.p2 ? toX(d.p2.time) : null;
      const y2 = d.p2 ? mainSeries.priceToCoordinate(d.p2.price) : null;

      ctx.save();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = isSelected ? Math.max(2, d.lineWidth) : d.lineWidth;
      ctx.fillStyle = d.color;
      const lineDash =
        d.lineStyle === "dashed"
          ? [6, 4]
          : d.lineStyle === "dotted"
            ? [2, 3]
            : [];
      ctx.setLineDash(lineDash);

      if (d.type === "horizontal" && y1 !== null) {
        ctx.beginPath();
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
        ctx.fillStyle = d.color;
        ctx.fillRect(canvas.width - 74, y1 - 10, 70, 20);
        ctx.fillStyle = "#ffffff";
        ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(formatPrice(d.p1.price), canvas.width - 70, y1 + 4);
      } else if (d.type === "horizontal_ray" && x1 !== null && y1 !== null) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(canvas.width, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === "vertical" && x1 !== null) {
        ctx.beginPath();
        ctx.setLineDash(lineDash.length > 0 ? lineDash : [4, 4]);
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, canvas.height);
        ctx.stroke();
      } else if (d.type === "crossline" && x1 !== null && y1 !== null) {
        ctx.beginPath();
        ctx.moveTo(0, y1);
        ctx.lineTo(canvas.width, y1);
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, canvas.height);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (
        (d.type === "trendline" || d.type === "ray" || d.type === "extended_line" || d.type === "info_line") &&
        x1 !== null &&
        y1 !== null &&
        x2 !== null &&
        y2 !== null
      ) {
        let sx1: number = x1;
        let sy1: number = y1;
        let sx2: number = x2;
        let sy2: number = y2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        if ((d.type === "ray" || d.type === "extended_line") && (dx !== 0 || dy !== 0)) {
          const scale = Math.max(canvas.width, canvas.height) * 2 / Math.max(1, Math.hypot(dx, dy));
          sx2 = x1 + dx * scale;
          sy2 = y1 + dy * scale;
          if (d.type === "extended_line") {
            sx1 = x1 - dx * scale;
            sy1 = y1 - dy * scale;
          }
        }
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
        ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (d.type === "info_line" && d.p2) {
          const dp = d.p2.price - d.p1.price;
          const pct = d.p1.price !== 0 ? (dp / d.p1.price) * 100 : 0;
          const info = `${dp >= 0 ? "+" : ""}${formatPrice(dp)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)`;
          ctx.fillStyle = "rgba(19, 23, 34, 0.88)";
          ctx.fillRect((x1 + x2) / 2 - 4, (y1 + y2) / 2 - 22, 138, 20);
          ctx.fillStyle = "#ffffff";
          ctx.font = "600 11px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(info, (x1 + x2) / 2 + 2, (y1 + y2) / 2 - 8);
        }
      } else if (d.type === "arrow" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 11;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else if (d.type === "parallel_channel" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const offset = 36;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.moveTo(x1, y1 + offset);
        ctx.lineTo(x2, y2 + offset);
        ctx.stroke();
        ctx.fillStyle = "rgba(41, 98, 255, 0.12)";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2, y2 + offset);
        ctx.lineTo(x1, y1 + offset);
        ctx.closePath();
        ctx.fill();
      } else if (
        (d.type === "fib_retracement" || d.type === "fib_extension") &&
        d.p2 &&
        x1 !== null &&
        y1 !== null &&
        x2 !== null &&
        y2 !== null
      ) {
        const levels =
          d.type === "fib_extension"
            ? [0, 0.618, 1, 1.618, 2.618]
            : [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
        const leftX = Math.min(x1, x2);
        const rightX = Math.max(x1, x2);
        const width = Math.max(80, rightX - leftX);
        const diff = d.p2.price - d.p1.price;
        const levelColors = ["#787b86", "#ef5350", "#ff9800", "#4caf50", "#26a69a", "#2962ff", "#ab47bc"];
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "rgba(120, 123, 134, 0.7)";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        levels.forEach((lvl, li) => {
          const lvlPrice = d.p2!.price - diff * lvl;
          const ly = mainSeries.priceToCoordinate(lvlPrice);
          if (ly === null) return;
          const col = levelColors[li % levelColors.length];
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(leftX, ly);
          ctx.lineTo(leftX + width, ly);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.font = "600 10.5px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(`${lvl} (${formatPrice(lvlPrice)})`, leftX + 4, ly - 3);
        });
      } else if (
        (d.type === "long_position" || d.type === "short_position") &&
        d.p2 &&
        x1 !== null &&
        y1 !== null &&
        x2 !== null &&
        y2 !== null
      ) {
        const rx = Math.min(x1, x2);
        const rw = Math.max(60, Math.abs(x2 - x1));
        const isLong = d.type === "long_position";
        const targetY = isLong ? Math.min(y1, y2) : Math.max(y1, y2);
        const entryY = y1;
        const riskPx = Math.max(24, Math.abs(targetY - entryY) * 0.5);
        const stopY = isLong ? entryY + riskPx : entryY - riskPx;
        ctx.fillStyle = "rgba(38, 166, 154, 0.22)";
        ctx.fillRect(rx, Math.min(entryY, targetY), rw, Math.abs(targetY - entryY));
        ctx.fillStyle = "rgba(239, 83, 80, 0.22)";
        ctx.fillRect(rx, Math.min(entryY, stopY), rw, Math.abs(stopY - entryY));
        ctx.strokeStyle = "#787b86";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rx, entryY);
        ctx.lineTo(rx + rw, entryY);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(isLong ? "LONG (R:R 2.0)" : "SHORT (R:R 2.0)", rx + 6, entryY - 6);
      } else if (
        (d.type === "long_call" || d.type === "long_put") &&
        d.p2 &&
        x1 !== null &&
        y1 !== null &&
        x2 !== null &&
        y2 !== null
      ) {
        const isCall = d.type === "long_call";
        const rx = Math.min(x1, x2);
        const rw = Math.max(80, Math.abs(x2 - x1));
        const midX = rx + rw * 0.45;
        ctx.strokeStyle = isCall ? "#26a69a" : "#ef5350";
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (isCall) {
          ctx.moveTo(rx, y1 + 24);
          ctx.lineTo(midX, y1 + 24);
          ctx.lineTo(rx + rw, y2);
        } else {
          ctx.moveTo(rx, y2);
          ctx.lineTo(midX, y1 + 24);
          ctx.lineTo(rx + rw, y1 + 24);
        }
        ctx.stroke();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "#9ca3af";
        ctx.beginPath();
        ctx.moveTo(rx, y1);
        ctx.lineTo(rx + rw, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isCall ? "#26a69a" : "#ef5350";
        ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(
          `${isCall ? "Long Call" : "Long Put"} Strike: ${formatPrice(d.p1.price)}`,
          rx + 6,
          y1 - 6
        );
      } else if (d.type === "rectangle" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        ctx.fillStyle = "rgba(41, 98, 255, 0.15)";
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (d.type === "circle" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const cx = (x1 + x2) / 2;
        const cy = (y1 + y2) / 2;
        const rx = Math.max(4, Math.abs(x2 - x1) / 2);
        const ry = Math.max(4, Math.abs(y2 - y1) / 2);
        ctx.fillStyle = "rgba(41, 98, 255, 0.14)";
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (d.type === "measure" && d.p2 && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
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
      } else if (
        (d.type === "brush" || d.type === "highlighter") &&
        d.points &&
        d.points.length > 1
      ) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (d.type === "highlighter") {
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = Math.max(10, d.lineWidth * 4);
        }
        ctx.beginPath();
        let started = false;
        for (const pt of d.points) {
          const px = toX(pt.time);
          const py = mainSeries.priceToCoordinate(pt.price);
          if (px === null || py === null) continue;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      } else if (
        (d.type === "xabcd" || d.type === "abcd" || d.type === "triangle") &&
        d.points &&
        d.points.length >= 2
      ) {
        const labels = d.type === "xabcd" ? ["X", "A", "B", "C", "D"] : d.type === "abcd" ? ["A", "B", "C", "D"] : ["1", "2", "3"];
        const ptsPx = d.points
          .map((pt) => ({
            x: toX(pt.time),
            y: mainSeries.priceToCoordinate(pt.price) as number | null,
          }))
          .filter((p): p is { x: number; y: number } => p.x !== null && p.y !== null);
        if (ptsPx.length >= 2) {
          if (d.type === "triangle" && ptsPx.length >= 3) {
            ctx.fillStyle = "rgba(41, 98, 255, 0.14)";
            ctx.beginPath();
            ctx.moveTo(ptsPx[0].x, ptsPx[0].y);
            ptsPx.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
            ctx.closePath();
            ctx.fill();
          }
          ctx.beginPath();
          ctx.moveTo(ptsPx[0].x, ptsPx[0].y);
          ptsPx.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
          if (d.type === "triangle" && ptsPx.length >= 3) ctx.closePath();
          ctx.stroke();
          if (d.type !== "triangle" && ptsPx.length >= 3) {
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(ptsPx[0].x, ptsPx[0].y);
            ctx.lineTo(ptsPx[2].x, ptsPx[2].y);
            if (ptsPx.length >= 4) {
              ctx.moveTo(ptsPx[1].x, ptsPx[1].y);
              ctx.lineTo(ptsPx[3].x, ptsPx[3].y);
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ptsPx.forEach((p, idx) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.fillText(labels[idx] || "", p.x + 5, p.y - 5);
          });
        }
      } else if (d.type === "text" && x1 !== null && y1 !== null) {
        const label = d.text || "Text";
        ctx.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillStyle = d.color;
        ctx.fillText(label, x1, y1);
      } else if (d.type === "callout" && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        const label = d.text || "Note";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = d.color;
        ctx.fillRect(x2 - 4, y2 - 18, Math.max(58, label.length * 7.5 + 14), 22);
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(label, x2 + 3, y2 - 3);
      } else if (d.type === "price_label" && x1 !== null && y1 !== null) {
        const label = formatPrice(d.p1.price);
        ctx.fillStyle = d.color;
        ctx.fillRect(x1, y1 - 11, Math.max(58, label.length * 7 + 12), 22);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText(label, x1 + 6, y1 + 4);
      } else if (d.type === "icon_stamp" && x1 !== null && y1 !== null) {
        ctx.font = "20px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(d.iconGlyph || "★", x1, y1);
      }

      if (isSelected && d.type !== "horizontal") {
        const handlePts: { hx: number; hy: number }[] = [];
        if (d.points && d.points.length > 0) {
          const step = d.type === "brush" || d.type === "highlighter" ? Math.max(1, Math.floor(d.points.length / 4)) : 1;
          for (let k = 0; k < d.points.length; k += step) {
            const hx = toX(d.points[k].time);
            const hy = mainSeries.priceToCoordinate(d.points[k].price);
            if (hx !== null && hy !== null) handlePts.push({ hx, hy });
          }
        } else {
          if (x1 !== null && y1 !== null) handlePts.push({ hx: x1, hy: y1 });
          if (x2 !== null && y2 !== null) handlePts.push({ hx: x2, hy: y2 });
        }
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2;
        for (const hp of handlePts) {
          ctx.beginPath();
          ctx.arc(hp.hx, hp.hy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    // 1. Draw committed drawings (unless hidden)
    if (!hideAllDrawings) {
      drawings.forEach((d) => {
        const effective =
          liveDragDrawingRef.current && liveDragDrawingRef.current.id === d.id
            ? liveDragDrawingRef.current
            : d;
        renderDrawingItem(effective, d.id === selectedDrawingId);
      });
    }

    // 2. Draw active in-progress preview
    if (isDrawing && startPoint && currentMouse) {
      if (activeTool === "brush" || activeTool === "highlighter") {
        renderDrawingItem(
          {
            id: "preview",
            type: activeTool,
            p1: startPoint,
            points: [...multiPoints, currentMouse],
            color: activeTool === "highlighter" ? "#fdd835" : "#2962ff",
            lineWidth: 2,
          },
          false
        );
      } else if (activeTool === "xabcd" || activeTool === "abcd" || activeTool === "triangle") {
        renderDrawingItem(
          {
            id: "preview",
            type: activeTool,
            p1: startPoint,
            points: [...multiPoints, currentMouse],
            color: "#2962ff",
            lineWidth: 2,
          },
          false
        );
      } else {
        renderDrawingItem(
          {
            id: "preview",
            type: activeTool,
            p1: startPoint,
            p2: currentMouse,
            color: activeTool === "measure" ? "#26a69a" : "#2962ff",
            lineWidth: 2,
          },
          false
        );
      }
    }
  }, [
    drawings,
    hideAllDrawings,
    isDrawing,
    startPoint,
    currentMouse,
    multiPoints,
    activeTool,
    chart,
    mainSeries,
    sessionBreaks,
    sessionBreakTimes,
    preparedFills,
    customPlots,
    customLabels,
    candles,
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

  // ── Hit-testing, Direct Drag-to-Move, Handle Resize & Keyboard Delete ───
  useEffect(() => {
    if (!chart || !mainSeries || !onSelectDrawing) return;
    const parentEl = canvasRef.current?.parentElement;
    if (!parentEl) return;

    const getCoordsFromClient = (clientX: number, clientY: number): DrawingPoint | null => {
      const canvas = canvasRef.current;
      if (!canvas || candles.length === 0) return null;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const priceVal = mainSeries.coordinateToPrice(y);
      if (priceVal === null) return null;
      let finalTime = chart.timeScale().coordinateToTime(x) as number | null;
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
      return { time: finalTime, price: Number(Number(priceVal).toFixed(6)) };
    };

    const distToSegment = (
      px0: number,
      py0: number,
      ax: number,
      ay: number,
      bx: number,
      by: number,
      clampMode: "segment" | "ray" | "line" = "segment"
    ) => {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return Math.hypot(px0 - ax, py0 - ay);
      let t = ((px0 - ax) * dx + (py0 - ay) * dy) / lenSq;
      if (clampMode === "segment") t = Math.max(0, Math.min(1, t));
      else if (clampMode === "ray") t = Math.max(0, t);
      return Math.hypot(px0 - (ax + t * dx), py0 - (ay + t * dy));
    };

    type HitResult = {
      drawing: ChartDrawing;
      mode: "move" | "p1" | "p2" | "point";
      pointIndex?: number;
    };

    const hitTest = (px: number, py: number): HitResult | null => {
      // 1. Prefer anchor handles on currently selected drawing for precise resizing
      if (selectedDrawingId) {
        const sel = drawings.find((d) => d.id === selectedDrawingId);
        if (sel) {
          const x1 = timeToX(sel.p1.time);
          const y1 = mainSeries.priceToCoordinate(sel.p1.price);
          if (sel.points && sel.points.length > 0 && sel.type !== "brush" && sel.type !== "highlighter") {
            for (let k = 0; k < sel.points.length; k++) {
              const hx = timeToX(sel.points[k].time);
              const hy = mainSeries.priceToCoordinate(sel.points[k].price);
              if (hx !== null && hy !== null && Math.hypot(px - hx, py - hy) <= 12) {
                return { drawing: sel, mode: "point", pointIndex: k };
              }
            }
          } else if (sel.p2 && x1 !== null && y1 !== null) {
            const x2 = timeToX(sel.p2.time);
            const y2 = mainSeries.priceToCoordinate(sel.p2.price);
            if (x2 !== null && y2 !== null && Math.hypot(px - x2, py - y2) <= 12) {
              return { drawing: sel, mode: "p2" };
            }
            if (Math.hypot(px - x1, py - y1) <= 12) {
              return { drawing: sel, mode: "p1" };
            }
          }
        }
      }

      // 2. Body hit-test (topmost first)
      for (let i = drawings.length - 1; i >= 0; i--) {
        const d = drawings[i];
        const x1 = timeToX(d.p1.time);
        const y1 = mainSeries.priceToCoordinate(d.p1.price);
        if (d.type === "horizontal" && y1 !== null && Math.abs(py - y1) <= 10) {
          return { drawing: d, mode: "move" };
        }
        if (d.type === "horizontal_ray" && x1 !== null && y1 !== null && px >= x1 - 10 && Math.abs(py - y1) <= 10) {
          return { drawing: d, mode: "move" };
        }
        if (d.type === "vertical" && x1 !== null && Math.abs(px - x1) <= 10) {
          return { drawing: d, mode: "move" };
        }
        if (d.type === "crossline" && ((x1 !== null && Math.abs(px - x1) <= 10) || (y1 !== null && Math.abs(py - y1) <= 10))) {
          return { drawing: d, mode: "move" };
        }
        if (
          (d.type === "text" || d.type === "icon_stamp" || d.type === "price_label") &&
          x1 !== null &&
          y1 !== null &&
          px >= x1 - 24 &&
          px <= x1 + 100 &&
          py >= y1 - 24 &&
          py <= y1 + 24
        ) {
          return { drawing: d, mode: "move" };
        }
        if (d.points && d.points.length > 0) {
          const ptsPx = d.points
            .map((pt) => ({ x: timeToX(pt.time), y: mainSeries.priceToCoordinate(pt.price) as number | null }))
            .filter((p): p is { x: number; y: number } => p.x !== null && p.y !== null);
          let hitPoly = ptsPx.some((p) => Math.hypot(px - p.x, py - p.y) <= 14);
          if (!hitPoly && ptsPx.length >= 2) {
            for (let k = 0; k < ptsPx.length - 1; k++) {
              if (distToSegment(px, py, ptsPx[k].x, ptsPx[k].y, ptsPx[k + 1].x, ptsPx[k + 1].y) <= 12) {
                hitPoly = true;
                break;
              }
            }
            if (!hitPoly && d.type === "triangle" && ptsPx.length >= 3) {
              if (distToSegment(px, py, ptsPx[ptsPx.length - 1].x, ptsPx[ptsPx.length - 1].y, ptsPx[0].x, ptsPx[0].y) <= 12) {
                hitPoly = true;
              }
            }
          }
          if (hitPoly) return { drawing: d, mode: "move" };
        }
        if (d.p2 && x1 !== null && y1 !== null) {
          const x2 = timeToX(d.p2.time);
          const y2 = mainSeries.priceToCoordinate(d.p2.price);
          if (x2 === null || y2 === null) continue;
          if (d.type === "trendline" || d.type === "info_line" || d.type === "arrow") {
            if (distToSegment(px, py, x1, y1, x2, y2, "segment") <= 10) return { drawing: d, mode: "move" };
          } else if (d.type === "ray") {
            if (distToSegment(px, py, x1, y1, x2, y2, "ray") <= 10) return { drawing: d, mode: "move" };
          } else if (d.type === "extended_line") {
            if (distToSegment(px, py, x1, y1, x2, y2, "line") <= 10) return { drawing: d, mode: "move" };
          } else if (d.type === "parallel_channel") {
            if (
              distToSegment(px, py, x1, y1, x2, y2) <= 10 ||
              distToSegment(px, py, x1, y1 + 36, x2, y2 + 36) <= 10 ||
              (px >= Math.min(x1, x2) - 6 && px <= Math.max(x1, x2) + 6 && py >= Math.min(y1, y2) - 6 && py <= Math.max(y1, y2) + 42)
            ) {
              return { drawing: d, mode: "move" };
            }
          } else if (d.type === "callout") {
            if (
              distToSegment(px, py, x1, y1, x2, y2) <= 10 ||
              (px >= x2 - 8 && px <= x2 + 110 && py >= y2 - 22 && py <= y2 + 10)
            ) {
              return { drawing: d, mode: "move" };
            }
          } else if (d.type === "fib_retracement" || d.type === "fib_extension") {
            const leftX = Math.min(x1, x2);
            const rightX = leftX + Math.max(80, Math.abs(x2 - x1));
            const topY = Math.min(y1, y2) - 16;
            const botY = Math.max(y1, y2) + 16;
            if (px >= leftX - 8 && px <= rightX + 8 && py >= topY && py <= botY) {
              return { drawing: d, mode: "move" };
            }
          } else if (d.type === "long_position" || d.type === "short_position") {
            const rx = Math.min(x1, x2);
            const rw = Math.max(60, Math.abs(x2 - x1));
            const isLong = d.type === "long_position";
            const targetY = isLong ? Math.min(y1, y2) : Math.max(y1, y2);
            const riskPx = Math.max(24, Math.abs(targetY - y1) * 0.5);
            const stopY = isLong ? y1 + riskPx : y1 - riskPx;
            const minY = Math.min(y1, targetY, stopY) - 8;
            const maxY = Math.max(y1, targetY, stopY) + 8;
            if (px >= rx - 8 && px <= rx + rw + 8 && py >= minY && py <= maxY) {
              return { drawing: d, mode: "move" };
            }
          } else if (d.type === "long_call" || d.type === "long_put") {
            const rx = Math.min(x1, x2);
            const rw = Math.max(80, Math.abs(x2 - x1));
            const minY = Math.min(y1, y2) - 14;
            const maxY = Math.max(y1, y2) + 32;
            if (px >= rx - 8 && px <= rx + rw + 8 && py >= minY && py <= maxY) {
              return { drawing: d, mode: "move" };
            }
          } else {
            const rx = Math.min(x1, x2);
            const ry = Math.min(y1, y2);
            const rw = Math.abs(x2 - x1);
            const rh = Math.abs(y2 - y1);
            if (px >= rx - 8 && px <= rx + rw + 8 && py >= ry - 8 && py <= ry + rh + 8) {
              return { drawing: d, mode: "move" };
            }
          }
        }
      }
      return null;
    };

    let dragState: {
      orig: ChartDrawing;
      mode: "move" | "p1" | "p2" | "point";
      pointIndex?: number;
      startPt: DrawingPoint;
      startX: number;
      startY: number;
      moved: boolean;
    } | null = null;
    let downX = 0;
    let downY = 0;

    const restoreChartScroll = () => {
      try {
        chart.applyOptions({
          handleScroll: {
            mouseWheel: true,
            pressedMouseMove: true,
            horzTouchDrag: true,
            vertTouchDrag: true,
          },
        });
      } catch {
        /* ignore */
      }
    };

    const handleDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (activeTool !== "cursor" || e.button !== 0) return;
      if (lockAllDrawings || hideAllDrawings || !onUpdateDrawing) return;
      if ((e.target as HTMLElement | null)?.closest(".drawing-floating-bar, .crosshair-plus-anchor")) {
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const hit = hitTest(px, py);
      if (!hit) return;

      const startPt = getCoordsFromClient(e.clientX, e.clientY);
      if (!startPt) return;

      dragState = {
        orig: {
          ...hit.drawing,
          p1: { ...hit.drawing.p1 },
          p2: hit.drawing.p2 ? { ...hit.drawing.p2 } : undefined,
          points: hit.drawing.points ? hit.drawing.points.map((p) => ({ ...p })) : undefined,
        },
        mode: hit.mode,
        pointIndex: hit.pointIndex,
        startPt,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      liveDragDrawingRef.current = hit.drawing;
      onSelectDrawing(hit.drawing.id);

      // Prevent Lightweight Charts from panning while dragging the drawing
      e.stopPropagation();
      e.preventDefault();
      try {
        chart.applyOptions({
          handleScroll: {
            mouseWheel: true,
            pressedMouseMove: false,
            horzTouchDrag: false,
            vertTouchDrag: false,
          },
        });
      } catch {
        /* ignore */
      }
      parentEl.style.cursor = "grabbing";
    };

    const handleMove = (e: PointerEvent) => {
      if (!dragState) {
        if (activeTool === "cursor" && !lockAllDrawings && !hideAllDrawings) {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          if (px >= 0 && py >= 0 && px <= rect.width && py <= rect.height) {
            const hit = hitTest(px, py);
            parentEl.style.cursor = hit
              ? hit.mode === "move"
                ? "move"
                : "grab"
              : "";
          }
        }
        return;
      }

      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      if (dist > 2) dragState.moved = true;

      const currPt = getCoordsFromClient(e.clientX, e.clientY);
      if (!currPt) return;

      const dt = currPt.time - dragState.startPt.time;
      const dp = currPt.price - dragState.startPt.price;
      const orig = dragState.orig;

      let updated: ChartDrawing;
      if (dragState.mode === "p1") {
        updated = { ...orig, p1: currPt };
      } else if (dragState.mode === "p2") {
        updated = { ...orig, p2: currPt };
      } else if (dragState.mode === "point" && orig.points && dragState.pointIndex !== undefined) {
        const nextPts = orig.points.map((pt, idx) =>
          idx === dragState!.pointIndex ? currPt : pt
        );
        updated = {
          ...orig,
          p1: nextPts[0],
          points: nextPts,
        };
      } else {
        updated = {
          ...orig,
          p1: { time: Math.round(orig.p1.time + dt), price: Number((orig.p1.price + dp).toFixed(6)) },
          p2: orig.p2
            ? { time: Math.round(orig.p2.time + dt), price: Number((orig.p2.price + dp).toFixed(6)) }
            : undefined,
          points: orig.points
            ? orig.points.map((pt) => ({
                time: Math.round(pt.time + dt),
                price: Number((pt.price + dp).toFixed(6)),
              }))
            : undefined,
        };
      }

      liveDragDrawingRef.current = updated;
      scheduleRedraw();
    };

    const handleUp = (e: PointerEvent) => {
      if (dragState) {
        const finished = dragState;
        const finalDrawing = liveDragDrawingRef.current;
        dragState = null;
        liveDragDrawingRef.current = null;
        restoreChartScroll();
        parentEl.style.cursor = "";
        if (finished.moved && finalDrawing && onUpdateDrawing) {
          onUpdateDrawing(finalDrawing);
        }
        e.stopPropagation();
        return;
      }

      if (activeTool !== "cursor" || e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest(".drawing-floating-bar, .crosshair-plus-anchor")) {
        return;
      }
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (lockAllDrawings || hideAllDrawings) {
        onSelectDrawing(null);
        return;
      }
      const hit = hitTest(px, py);
      onSelectDrawing(hit ? hit.drawing.id : null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (lockAllDrawings) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selectedDrawingId && onDeleteDrawing) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        onDeleteDrawing(selectedDrawingId);
      }
    };

    parentEl.addEventListener("pointerdown", handleDown, true);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      parentEl.removeEventListener("pointerdown", handleDown, true);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("keydown", handleKeyDown);
      if (dragState) {
        dragState = null;
        liveDragDrawingRef.current = null;
        restoreChartScroll();
        parentEl.style.cursor = "";
      }
    };
  }, [
    chart,
    mainSeries,
    candles,
    activeTool,
    drawings,
    selectedDrawingId,
    lockAllDrawings,
    hideAllDrawings,
    onSelectDrawing,
    onUpdateDrawing,
    onDeleteDrawing,
    timeToX,
    scheduleRedraw,
  ]);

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

  // Cancel in-progress drawing when tool changes or Escape is pressed
  useEffect(() => {
    setIsDrawing(false);
    setStartPoint(null);
    setCurrentMouse(null);
    setMultiPoints([]);
    downPosRef.current = null;
  }, [activeTool]);

  useEffect(() => {
    if (!isDrawing) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setIsDrawing(false);
        setStartPoint(null);
        setCurrentMouse(null);
        setMultiPoints([]);
        downPosRef.current = null;
        onFinishTool();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDrawing, onFinishTool]);

  const finishTwoPointDrawing = useCallback(
    (p1: DrawingPoint, p2: DrawingPoint) => {
      onAddDrawing({
        id: `${activeTool}_${Date.now()}`,
        type: activeTool,
        p1,
        p2,
        color:
          activeTool === "measure" || activeTool === "long_position" || activeTool === "long_call"
            ? "#26a69a"
            : activeTool === "short_position" || activeTool === "long_put"
              ? "#ef5350"
              : "#2962ff",
        lineWidth: 2,
      });
      setIsDrawing(false);
      setStartPoint(null);
      setCurrentMouse(null);
      setMultiPoints([]);
      downPosRef.current = null;
      onFinishTool();
    },
    [activeTool, onAddDrawing, onFinishTool]
  );

  // ── Mouse Event Handlers for Interactive Drawing (TradingView-style) ───
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2 && isDrawing) {
      e.preventDefault();
      setIsDrawing(false);
      setStartPoint(null);
      setCurrentMouse(null);
      setMultiPoints([]);
      downPosRef.current = null;
      return;
    }
    if (activeTool === "cursor" || e.button !== 0) return;

    const pt = getCoordinatesFromEvent(e);
    if (!pt) return;

    // 1-click instant tools
    if (
      activeTool === "horizontal" ||
      activeTool === "horizontal_ray" ||
      activeTool === "vertical" ||
      activeTool === "crossline" ||
      activeTool === "price_label" ||
      activeTool === "text" ||
      activeTool === "icon_stamp"
    ) {
      const id = `${activeTool}_${Date.now()}`;
      onAddDrawing({
        id,
        type: activeTool,
        p1: pt,
        color: activeTool === "vertical" ? "#ab47bc" : "#2962ff",
        lineWidth: 1.5,
        text: activeTool === "text" ? "Text" : undefined,
        iconGlyph: activeTool === "icon_stamp" ? activeIconGlyph : undefined,
      });
      if (activeTool === "text" && onSelectDrawing) {
        onSelectDrawing(id);
      }
      onFinishTool();
      return;
    }

    // Freehand tools (brush, highlighter)
    if (activeTool === "brush" || activeTool === "highlighter") {
      downPosRef.current = { x: e.clientX, y: e.clientY };
      setStartPoint(pt);
      setCurrentMouse(pt);
      setMultiPoints([pt]);
      setIsDrawing(true);
      return;
    }

    // Multi-point pattern tools (xabcd: 5, abcd: 4, triangle: 3)
    if (activeTool === "xabcd" || activeTool === "abcd" || activeTool === "triangle") {
      const requiredCount = activeTool === "xabcd" ? 5 : activeTool === "abcd" ? 4 : 3;
      const nextPts = [...multiPoints, pt];
      if (!isDrawing) {
        setStartPoint(pt);
        setCurrentMouse(pt);
        setMultiPoints(nextPts);
        setIsDrawing(true);
      } else if (nextPts.length >= requiredCount) {
        onAddDrawing({
          id: `${activeTool}_${Date.now()}`,
          type: activeTool,
          p1: nextPts[0],
          points: nextPts,
          color: "#2962ff",
          lineWidth: 2,
        });
        setIsDrawing(false);
        setStartPoint(null);
        setCurrentMouse(null);
        setMultiPoints([]);
        onFinishTool();
      } else {
        setMultiPoints(nextPts);
        setCurrentMouse(pt);
      }
      return;
    }

    // 2-point TradingView tools
    if (!isDrawing) {
      downPosRef.current = { x: e.clientX, y: e.clientY };
      setStartPoint(pt);
      setCurrentMouse(pt);
      setIsDrawing(true);
    } else if (startPoint) {
      finishTwoPointDrawing(startPoint, pt);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCoordinatesFromEvent(e);
    if (pt) {
      if (activeTool === "brush" || activeTool === "highlighter") {
        setMultiPoints((prev) => [...prev, pt]);
      }
      setCurrentMouse(pt);
      redraw();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPoint) return;

    if (activeTool === "brush" || activeTool === "highlighter") {
      if (multiPoints.length > 1) {
        onAddDrawing({
          id: `${activeTool}_${Date.now()}`,
          type: activeTool,
          p1: startPoint,
          points: multiPoints,
          color: activeTool === "highlighter" ? "#fdd835" : "#2962ff",
          lineWidth: 2,
        });
      }
      setIsDrawing(false);
      setStartPoint(null);
      setCurrentMouse(null);
      setMultiPoints([]);
      downPosRef.current = null;
      onFinishTool();
      return;
    }

    if (activeTool === "xabcd" || activeTool === "abcd" || activeTool === "triangle") {
      return;
    }

    if (!downPosRef.current) return;
    const dist = Math.hypot(
      e.clientX - downPosRef.current.x,
      e.clientY - downPosRef.current.y
    );
    downPosRef.current = null;
    if (dist > 6) {
      const endPoint = getCoordinatesFromEvent(e) || currentMouse;
      if (endPoint) {
        finishTwoPointDrawing(startPoint, endPoint);
      }
    }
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
