import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import type {
  LiquidityHeatmapResponse,
  LiquidityHeatmapSettings,
  LiquiditySnapshot,
} from "../services/liquidityHeatmapApi";
import { fetchLiquidityHeatmap } from "../services/liquidityHeatmapApi";

interface LiquidityHeatmapOverlayProps {
  chart: IChartApi | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mainSeries: ISeriesApi<any> | null;
  symbol: string;
  interval: string;
  settings: LiquidityHeatmapSettings;
  onDataUpdate?: (data: LiquidityHeatmapResponse) => void;
}

type RgbStop = [number, [number, number, number]];

const PALETTES: Record<LiquidityHeatmapSettings["palette"], RgbStop[]> = {
  aurora: [
    [0.0, [28, 12, 54]],
    [0.2, [30, 64, 175]],
    [0.42, [6, 182, 212]],
    [0.64, [34, 197, 94]],
    [0.84, [250, 204, 21]],
    [1.0, [249, 115, 22]],
  ],
  lava: [
    [0.0, [32, 6, 10]],
    [0.25, [127, 29, 29]],
    [0.55, [220, 38, 38]],
    [0.8, [249, 115, 22]],
    [1.0, [254, 240, 138]],
  ],
  afterglow: [
    [0.0, [22, 16, 48]],
    [0.3, [126, 34, 130]],
    [0.62, [234, 88, 12]],
    [0.86, [251, 191, 36]],
    [1.0, [254, 249, 195]],
  ],
  ink: [
    [0.0, [17, 24, 39]],
    [0.35, [55, 65, 81]],
    [0.7, [156, 163, 175]],
    [1.0, [243, 244, 246]],
  ],
  cool: [
    [0.0, [12, 24, 60]],
    [0.33, [37, 99, 235]],
    [0.68, [6, 182, 212]],
    [1.0, [207, 250, 254]],
  ],
  deep_sea: [
    [0.0, [6, 28, 36]],
    [0.35, [15, 118, 110]],
    [0.7, [45, 212, 191]],
    [1.0, [204, 251, 241]],
  ],
  grayscale: [
    [0.0, [24, 24, 27]],
    [0.35, [82, 82, 91]],
    [0.7, [161, 161, 170]],
    [1.0, [250, 250, 250]],
  ],
  viridis: [
    [0.0, [68, 1, 84]],
    [0.25, [59, 82, 139]],
    [0.5, [33, 145, 140]],
    [0.75, [94, 201, 98]],
    [1.0, [253, 231, 37]],
  ],
  ocean: [
    [0.0, [8, 22, 68]],
    [0.3, [2, 132, 199]],
    [0.65, [34, 211, 238]],
    [1.0, [134, 239, 172]],
  ],
  spectrum: [
    [0.0, [76, 29, 149]],
    [0.2, [37, 99, 235]],
    [0.4, [20, 184, 166]],
    [0.6, [34, 197, 94]],
    [0.8, [250, 204, 21]],
    [1.0, [239, 68, 68]],
  ],
};

function samplePaletteRgba(
  palette: LiquidityHeatmapSettings["palette"],
  rawIntensity: number,
  opacity: number
): string {
  const stops = PALETTES[palette] || PALETTES.aurora;
  const t = Math.max(0, Math.min(1, rawIntensity));
  let lo = stops[0];
  let hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i][0] && t <= stops[i + 1][0]) {
      lo = stops[i];
      hi = stops[i + 1];
      break;
    }
  }
  const span = Math.max(1e-6, hi[0] - lo[0]);
  const f = (t - lo[0]) / span;
  const r = Math.round(lo[1][0] + (hi[1][0] - lo[1][0]) * f);
  const g = Math.round(lo[1][1] + (hi[1][1] - lo[1][1]) * f);
  const b = Math.round(lo[1][2] + (hi[1][2] - lo[1][2]) * f);
  const alpha = Math.max(0.08, Math.min(0.95, opacity * (0.28 + 0.72 * t)));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

const NON_CRYPTO_SYMBOLS = new Set([
  "GOLD",
  "XAUUSD",
  "SILVER",
  "XAGUSD",
  "NASDAQ",
  "US100",
  "DOWJONES",
  "DJI",
  "DXY",
  "USDINR",
  "USDJPY",
  "EURUSD",
  "GBPUSD",
  "AUDUSD",
  "USDCAD",
  "USDCHF",
]);

function isCryptoSymbol(sym: string): boolean {
  const s = sym.toUpperCase().trim();
  if (NON_CRYPTO_SYMBOLS.has(s)) return false;
  return !(
    s.endsWith(".NS") ||
    s.endsWith(".BO") ||
    s.startsWith("^NSE") ||
    s.startsWith("^BSE") ||
    s.startsWith("^CNX")
  );
}

function getBaseAsset(sym: string): string {
  const s = sym.toUpperCase().trim();
  return s.replace(/(USDT|USDC|BUSD|FDUSD|USD)$/, "") || s;
}

function formatQty(val: number, unit: "coin" | "usd"): string {
  if (!Number.isFinite(val) || val <= 0) return "—";
  if (unit === "usd") {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
    if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
    return `$${val.toFixed(0)}`;
  }
  if (val >= 1_000) return `${(val / 1_000).toFixed(2)}K`;
  if (val >= 100) return val.toFixed(0);
  if (val >= 10) return val.toFixed(1);
  if (val >= 1) return val.toFixed(2);
  return val.toFixed(3);
}

function formatTimeShort(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatDateTime(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const yyyy = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mo}-${dd} ${formatTimeShort(tsSec)}`;
}

function formatBeforeLatest(targetTs: number, latestTs: number): string {
  const diffSec = Math.max(0, latestTs - targetTs);
  if (diffSec < 60) return "Latest snapshot";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  return `${hrs}h ${mins}m before latest`;
}

function getMagnifierDims(size: LiquidityHeatmapSettings["magnifierSize"]): {
  halfCols: number;
  halfRows: number;
} {
  if (size === "small") return { halfCols: 1, halfRows: 2 };
  if (size === "large") return { halfCols: 3, halfRows: 4 };
  if (size === "xl") return { halfCols: 3, halfRows: 5 };
  return { halfCols: 2, halfRows: 3 }; // medium: 5 cols x 7 rows
}

interface MatrixCell {
  value: number;
  bid: number;
  ask: number;
  intensity: number;
  isCenter: boolean;
}

interface MatrixRow {
  price: number;
  isCenterRow: boolean;
  isAskSide: boolean;
  cells: MatrixCell[];
}

interface HoverMatrix {
  x: number;
  y: number;
  timestamp: number;
  latestTimestamp: number;
  priceStep: number;
  centerPrice: number;
  centerValue: number;
  currentPrice: number;
  halfRows: number;
  colTimes: number[];
  centerColIdx: number;
  rows: MatrixRow[];
  totalSell: number;
  totalBuy: number;
  source: "coinglass_v4" | "binance_depth";
}

const LiquidityHeatmapOverlay = memo(function LiquidityHeatmapOverlay({
  chart,
  mainSeries,
  symbol,
  interval,
  settings,
  onDataUpdate,
}: LiquidityHeatmapOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dataRef = useRef<LiquidityHeatmapResponse | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastHoverKeyRef = useRef<string>("");
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [hoverMatrix, setHoverMatrix] = useState<HoverMatrix | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const activeSymbol = ((settings.symbol || "").trim() || symbol).toUpperCase();
  const baseAsset = getBaseAsset(activeSymbol);
  const canRender = settings.enabled && isCryptoSymbol(activeSymbol);

  const getScaledValue = useCallback(
    (qty: number, price: number): number => (settings.unit === "usd" ? qty * price : qty),
    [settings.unit]
  );

  const getEffectiveRightScaleWidth = useCallback((): number => {
    try {
      const w = chart?.priceScale("right").width();
      if (typeof w === "number" && w > 20) return w;
    } catch {
      /* fallback */
    }
    return 68;
  }, [chart]);

  const computeCeiling = useCallback(
    (snaps: LiquiditySnapshot[], height: number): number => {
      if (settings.ceiling > 0) return settings.ceiling;
      if (!mainSeries) return 1;
      let maxVal = 0;
      const allVals: number[] = [];
      for (const snap of snaps) {
        for (const lvl of snap.levels) {
          if (settings.screenRangeOnly) {
            const y = mainSeries.priceToCoordinate(lvl.price);
            if (y === null || y < 0 || y > height) continue;
          }
          const v = getScaledValue(lvl.totalQty, lvl.price);
          if (v > 0) {
            allVals.push(v);
            if (v > maxVal) maxVal = v;
          }
        }
      }
      if (allVals.length === 0) return maxVal || 1;
      allVals.sort((a, b) => a - b);
      const p95 = allVals[Math.min(allVals.length - 1, Math.floor(allVals.length * 0.95))];
      return Math.max(p95 || maxVal, 1e-9);
    },
    [settings.ceiling, settings.screenRangeOnly, mainSeries, getScaledValue]
  );

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const data = dataRef.current;
    if (!canvas || !chart || !mainSeries) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!canRender || !data || data.snapshots.length === 0) return;

    const timeScale = chart.timeScale();
    const width = canvas.width;
    const height = canvas.height;
    const rightScaleW = getEffectiveRightScaleWidth();
    const plotRight = Math.max(80, width - rightScaleW);
    const snaps = data.snapshots;
    const currentPrice = data.currentPrice ?? 0;
    const ceilingVal = computeCeiling(snaps, height);
    const thresholdVal = settings.minThreshold;
    const showHeatmap = settings.showMode === "heatmap" || settings.showMode === "both";
    const showProfile = settings.showMode === "profile" || settings.showMode === "both";
    const isSmooth = settings.style === "smooth";

    // Estimate column width in pixels
    let colWidth = 44;
    if (snaps.length >= 2) {
      const xA = timeScale.timeToCoordinate(snaps[0].timestamp as unknown as Time);
      const xB = timeScale.timeToCoordinate(snaps[1].timestamp as unknown as Time);
      if (xA !== null && xB !== null && Math.abs(xB - xA) > 2) {
        colWidth = Math.min(180, Math.max(6, Math.abs(xB - xA)));
      }
    }

    // 1. Draw historical heatmap bands
    if (showHeatmap) {
      for (let i = 0; i < snaps.length; i++) {
        const snap = snaps[i];
        const rawX = timeScale.timeToCoordinate(snap.timestamp as unknown as Time);
        const colX =
          rawX !== null
            ? rawX
            : i === snaps.length - 1
              ? Math.max(0, plotRight - colWidth - 6)
              : null;
        if (colX === null) continue;
        if (colX + colWidth < 0 || colX > plotRight) continue;

        const drawW = Math.min(colWidth, plotRight - colX);
        if (drawW <= 0) continue;

        const step = snap.priceStep || data.priceStep || 10;
        for (const lvl of snap.levels) {
          const val = getScaledValue(lvl.totalQty, lvl.price);
          if (val < thresholdVal) continue;
          const isBidDominant = lvl.bidQty >= lvl.askQty;
          if (!settings.showBids && isBidDominant) continue;
          if (!settings.showAsks && !isBidDominant) continue;
          if (currentPrice > 0 && !settings.showBids && lvl.price < currentPrice) continue;
          if (currentPrice > 0 && !settings.showAsks && lvl.price > currentPrice) continue;

          const yBottom = mainSeries.priceToCoordinate(lvl.price);
          const yTop = mainSeries.priceToCoordinate(lvl.price + step);
          if (yBottom === null || yTop === null) continue;
          const y = Math.min(yTop, yBottom);
          const bandH = Math.max(1.5, Math.abs(yBottom - yTop));
          if (y + bandH < 0 || y > height) continue;

          const norm = Math.min(1, (val / ceilingVal) * settings.intensity);
          ctx.fillStyle = samplePaletteRgba(settings.palette, norm, settings.opacity);
          if (isSmooth) {
            ctx.fillRect(colX, y - 0.5, drawW + 0.5, bandH + 1);
          } else {
            ctx.fillRect(colX, y, drawW, bandH);
          }

          if (settings.displayMode === "cell_values" && drawW >= 34 && bandH >= 12) {
            ctx.fillStyle = norm >= 0.72 ? "#111827" : "rgba(255, 255, 255, 0.9)";
            ctx.font = "600 9.5px -apple-system, BlinkMacSystemFont, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
              formatQty(val, settings.unit),
              colX + drawW / 2,
              y + bandH / 2
            );
          }
        }
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // 2. Draw right-side live resting order-book depth profile (CoinGlass stepped gradient style)
    const latest = snaps[snaps.length - 1];
    if (showProfile && latest && latest.levels.length > 0) {
      const maxBarWidth = Math.min(130, plotRight * 0.22);
      const step = latest.priceStep || data.priceStep || 10;
      const askGrad = ctx.createLinearGradient(plotRight - maxBarWidth, 0, plotRight, 0);
      askGrad.addColorStop(0, "rgba(249, 115, 22, 0.08)");
      askGrad.addColorStop(1, "rgba(249, 115, 22, 0.42)");
      const bidGrad = ctx.createLinearGradient(plotRight - maxBarWidth, 0, plotRight, 0);
      bidGrad.addColorStop(0, "rgba(34, 197, 94, 0.08)");
      bidGrad.addColorStop(1, "rgba(34, 197, 94, 0.42)");

      for (const lvl of latest.levels) {
        const val = getScaledValue(lvl.totalQty, lvl.price);
        if (val < thresholdVal) continue;
        const yBottom = mainSeries.priceToCoordinate(lvl.price);
        const yTop = mainSeries.priceToCoordinate(lvl.price + step);
        if (yBottom === null || yTop === null) continue;
        const y = Math.min(yTop, yBottom);
        const bandH = Math.max(1.5, Math.abs(yBottom - yTop));
        if (y + bandH < 0 || y > height) continue;

        const norm = Math.min(1, (val / ceilingVal) * settings.intensity);
        const bw = Math.max(3, norm * maxBarWidth);
        const isAsk = lvl.askQty > lvl.bidQty || (currentPrice > 0 && lvl.price >= currentPrice);
        if (isAsk && !settings.showAsks) continue;
        if (!isAsk && !settings.showBids) continue;

        const barX = plotRight - bw;
        ctx.fillStyle = isAsk ? askGrad : bidGrad;
        ctx.fillRect(barX, y, bw, bandH);

        // Crisp glowing tip edge like CoinGlass profile
        const lineH = Math.min(2, bandH);
        ctx.fillStyle = isAsk ? "#ff6d2b" : "#22c55e";
        ctx.fillRect(barX, y + (bandH - lineH) * 0.5, bw, lineH);
        ctx.fillRect(barX - 1, y + Math.max(0, (bandH - 3) * 0.5), 3, Math.min(3, Math.max(2, bandH)));
      }
    }

    // 3. Draw significant liquidity walls (S/R zone dashed lines)
    if (settings.showWalls && data.walls.length > 0) {
      for (const wall of data.walls) {
        if (wall.side === "bid" && !settings.showBids) continue;
        if (wall.side === "ask" && !settings.showAsks) continue;
        const y = mainSeries.priceToCoordinate(wall.price);
        if (y === null || y < 8 || y > height - 8) continue;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle =
          wall.side === "bid" ? "rgba(34, 197, 94, 0.5)" : "rgba(249, 115, 22, 0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotRight, y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [
    chart,
    mainSeries,
    canRender,
    settings,
    getEffectiveRightScaleWidth,
    computeCeiling,
    getScaledValue,
  ]);

  const scheduleRedraw = useCallback(() => {
    redraw();
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      redraw();
    });
  }, [redraw]);

  // Fetch & poll backend order-book heatmap
  useEffect(() => {
    if (!canRender) {
      dataRef.current = null;
      scheduleRedraw();
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchLiquidityHeatmap({
          exchange: settings.exchange,
          symbol: activeSymbol,
          marketType: settings.marketType,
          interval: settings.timeframe || interval,
          lookbackHours: settings.lookbackHours,
          priceStep: settings.priceStep,
          minThreshold: 0,
        });
        if (cancelled) return;
        dataRef.current = res;
        setStatusError(null);
        onDataUpdate?.(res);
        scheduleRedraw();
      } catch (err) {
        if (cancelled) return;
        setStatusError(err instanceof Error ? err.message : "Heatmap unavailable");
      }
    };

    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    canRender,
    settings.exchange,
    activeSymbol,
    settings.marketType,
    settings.timeframe,
    settings.lookbackHours,
    settings.priceStep,
    interval,
    onDataUpdate,
    scheduleRedraw,
  ]);

  // Sync with chart pan, zoom, resize, and cursor Matrix Magnifier table
  useEffect(() => {
    if (!chart || !mainSeries) return;
    const canvas = canvasRef.current;
    const parentEl = canvas?.parentElement;
    if (!canvas || !parentEl) return;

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
    ro.observe(parentEl);
    // Size immediately on mount before first ResizeObserver callback
    const initRect = parentEl.getBoundingClientRect();
    if (initRect.width > 0 && initRect.height > 0) {
      canvas.width = initRect.width;
      canvas.height = initRect.height;
      scheduleRedraw();
    }

    const timeScale = chart.timeScale();
    const onRange = () => scheduleRedraw();
    timeScale.subscribeVisibleLogicalRangeChange(onRange);

    const onPointerMove = (e: PointerEvent) => {
      const data = dataRef.current;
      if (!canRender || !data || data.snapshots.length === 0) {
        setHoverMatrix(null);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const rightScaleW = getEffectiveRightScaleWidth();
      if (px < 0 || py < 0 || px > rect.width - rightScaleW || py > rect.height) {
        lastHoverKeyRef.current = "";
        setHoverMatrix(null);
        return;
      }
      const cursorPrice = mainSeries.coordinateToPrice(py);
      if (cursorPrice === null) {
        lastHoverKeyRef.current = "";
        setHoverMatrix(null);
        return;
      }

      const snaps = data.snapshots;
      const latestSnap = snaps[snaps.length - 1];
      const hoverTime = timeScale.coordinateToTime(px) as number | null;
      let centerIdx = snaps.length - 1;
      if (hoverTime !== null && snaps.length > 1) {
        let bestDiff = Infinity;
        for (let i = 0; i < snaps.length; i++) {
          const diff = Math.abs(snaps[i].timestamp - hoverTime);
          if (diff < bestDiff) {
            bestDiff = diff;
            centerIdx = i;
          }
        }
      }

      const { halfCols, halfRows } = getMagnifierDims(settings.magnifierSize);
      const startCol = Math.max(0, centerIdx - halfCols);
      const endCol = Math.min(snaps.length - 1, centerIdx + halfCols);
      const colSnaps = snaps.slice(startCol, endCol + 1);
      const centerColIdx = centerIdx - startCol;
      const centerSnap = snaps[centerIdx];
      const step = centerSnap.priceStep || data.priceStep || 10;
      const snappedPrice = Number((Math.floor(cursorPrice / step) * step).toFixed(6));

      const estWidth = Math.max(240, colSnaps.length * 56 + 90);
      const estHeight = Math.max(180, (halfRows * 2 + 1) * 24 + 68);
      const tx =
        px + 20 + estWidth > rect.width - rightScaleW
          ? Math.max(8, px - estWidth - 16)
          : px + 20;
      const ty =
        py + 16 + estHeight > rect.height
          ? Math.max(8, rect.height - estHeight - 10)
          : py + 16;

      // Move existing tooltip smoothly via GPU transform without React re-render
      if (tooltipRef.current) {
        tooltipRef.current.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
      }

      const hoverKey = `${centerIdx}:${snappedPrice}:${data.updatedAt}:${settings.unit}:${settings.minThreshold}:${settings.magnifierSize}`;
      if (lastHoverKeyRef.current === hoverKey) {
        return;
      }
      lastHoverKeyRef.current = hoverKey;

      const ceilingVal = computeCeiling(snaps, rect.height);
      const curMarketPrice = data.currentPrice ?? snappedPrice;

      // Build price lookup map per column snapshot
      const snapMaps = colSnaps.map((s) => {
        const m = new Map<number, { bid: number; ask: number; total: number }>();
        for (const lvl of s.levels) {
          m.set(Number(lvl.price.toFixed(6)), {
            bid: getScaledValue(lvl.bidQty, lvl.price),
            ask: getScaledValue(lvl.askQty, lvl.price),
            total: getScaledValue(lvl.totalQty, lvl.price),
          });
        }
        return m;
      });

      const rows: MatrixRow[] = [];
      let totalSell = 0;
      let totalBuy = 0;
      let centerValue = 0;

      for (let r = halfRows; r >= -halfRows; r--) {
        const rowPrice = Number((snappedPrice + r * step).toFixed(6));
        const isCenterRow = r === 0;
        const cells: MatrixCell[] = colSnaps.map((_, ci) => {
          const hit = snapMaps[ci].get(rowPrice);
          const val = hit && hit.total >= settings.minThreshold ? hit.total : 0;
          const bid = hit ? hit.bid : 0;
          const ask = hit ? hit.ask : 0;
          totalSell += ask;
          totalBuy += bid;
          if (isCenterRow && ci === centerColIdx) centerValue = val;
          const intensity = Math.min(1, (val / ceilingVal) * settings.intensity);
          return {
            value: val,
            bid,
            ask,
            intensity,
            isCenter: isCenterRow && ci === centerColIdx,
          };
        });
        rows.push({
          price: rowPrice,
          isCenterRow,
          isAskSide: rowPrice >= curMarketPrice,
          cells,
        });
      }

      setHoverMatrix({
        x: tx,
        y: ty,
        timestamp: centerSnap.timestamp,
        latestTimestamp: latestSnap.timestamp,
        priceStep: step,
        centerPrice: snappedPrice,
        centerValue,
        currentPrice: curMarketPrice,
        halfRows,
        colTimes: colSnaps.map((s) => s.timestamp),
        centerColIdx,
        rows,
        totalSell,
        totalBuy,
        source: centerSnap.source,
      });
    };

    const onPointerLeave = () => {
      lastHoverKeyRef.current = "";
      setHoverMatrix(null);
    };

    parentEl.addEventListener("pointermove", onPointerMove);
    parentEl.addEventListener("pointerleave", onPointerLeave);
    parentEl.addEventListener("wheel", onRange);
    parentEl.addEventListener("chartPriceScaleChange", onRange);

    return () => {
      ro.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      try {
        timeScale.unsubscribeVisibleLogicalRangeChange(onRange);
      } catch {
        /* ignore */
      }
      parentEl.removeEventListener("pointermove", onPointerMove);
      parentEl.removeEventListener("pointerleave", onPointerLeave);
      parentEl.removeEventListener("wheel", onRange);
      parentEl.removeEventListener("chartPriceScaleChange", onRange);
    };
  }, [
    chart,
    mainSeries,
    canRender,
    settings.intensity,
    settings.minThreshold,
    settings.magnifierSize,
    settings.unit,
    getEffectiveRightScaleWidth,
    computeCeiling,
    getScaledValue,
    scheduleRedraw,
  ]);

  useEffect(() => {
    scheduleRedraw();
  }, [settings, scheduleRedraw]);

  return (
    <>
      <canvas ref={canvasRef} className="liquidity-heatmap-canvas" />
      {settings.enabled && !isCryptoSymbol(activeSymbol) && (
        <div className="liq-heatmap-status-badge">
          Liquidity Heatmap works on Crypto pairs (e.g. BTCUSDT, ETHUSDT, SOLUSDT)
        </div>
      )}
      {canRender && statusError && (
        <div className="liq-heatmap-status-badge" title={statusError}>
          Heatmap: Offline
        </div>
      )}
      {canRender && hoverMatrix && settings.displayMode === "magnifier" && (
        <div
          ref={tooltipRef}
          className="liq-matrix-tooltip"
          style={{
            left: 0,
            top: 0,
            transform: `translate3d(${Math.round(hoverMatrix.x)}px, ${Math.round(hoverMatrix.y)}px, 0)`,
          }}
        >
          <div className="liq-mx-header">
            <div>
              <div className="liq-mx-date">{formatDateTime(hoverMatrix.timestamp)}</div>
              <div className="liq-mx-sub">
                {formatBeforeLatest(hoverMatrix.timestamp, hoverMatrix.latestTimestamp)}
              </div>
            </div>
            <div className="liq-mx-header-right">
              <div className="liq-mx-price">
                Qty {formatQty(hoverMatrix.centerValue, settings.unit)}
              </div>
              <div className="liq-mx-step">↕ {hoverMatrix.priceStep}</div>
            </div>
          </div>

          <table className="liq-mx-table">
            <thead>
              <tr>
                {hoverMatrix.colTimes.map((ts, i) => (
                  <th
                    key={`${ts}_${i}`}
                    className={i === hoverMatrix.centerColIdx ? "center-col" : ""}
                  >
                    {formatTimeShort(ts)}
                  </th>
                ))}
                <th className="price-col" />
              </tr>
            </thead>
            <tbody>
              {hoverMatrix.rows.map((row) => (
                <tr key={row.price}>
                  {row.cells.map((cell, ci) => (
                    <td
                      key={`${row.price}_${ci}`}
                      className={cell.isCenter ? "center-cell" : ""}
                      style={
                        cell.value > 0
                          ? {
                              background: samplePaletteRgba(
                                settings.palette,
                                cell.intensity,
                                0.72
                              ),
                            }
                          : undefined
                      }
                    >
                      {formatQty(cell.value, settings.unit)}
                    </td>
                  ))}
                  <td
                    className={`price-col ${
                      row.isCenterRow
                        ? "center-price"
                        : row.isAskSide
                          ? "ask-price"
                          : "bid-price"
                    }`}
                  >
                    {row.price.toLocaleString(undefined, {
                      minimumFractionDigits: row.price >= 100 ? 1 : 2,
                      maximumFractionDigits: row.price >= 100 ? 1 : 4,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="liq-mx-footer">
            <span>Σ ±{hoverMatrix.halfRows}</span>
            <span className="liq-mx-sums">
              <span className="sell">
                Sell {formatQty(hoverMatrix.totalSell, settings.unit)}
              </span>
              <span className="buy">
                Buy {formatQty(hoverMatrix.totalBuy, settings.unit)}{" "}
                {settings.unit === "coin" ? baseAsset : ""}
              </span>
            </span>
          </div>
        </div>
      )}
    </>
  );
});

export default LiquidityHeatmapOverlay;
