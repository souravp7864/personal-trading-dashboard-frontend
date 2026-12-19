import { API_BASE } from "./apiConfig";
import { authFetch } from "./authApi";

export type LiquidityMarketType = "futures" | "spot";

export interface LiquidityLevel {
  price: number;
  bidQty: number;
  askQty: number;
  totalQty: number;
  intensity: number;
}

export interface LiquiditySnapshot {
  timestamp: number;
  priceStep: number;
  totalBidQty: number;
  totalAskQty: number;
  maxLevelQty: number;
  source: "coinglass_v4" | "binance_depth";
  levels: LiquidityLevel[];
}

export interface LiquidityWall {
  price: number;
  side: "bid" | "ask";
  quantity: number;
  intensity: number;
  timestamp: number;
  zoneType: "support" | "resistance";
}

export interface LiquidityMovement {
  price: number;
  side: "bid" | "ask";
  previousQty: number;
  currentQty: number;
  deltaQty: number;
  changeType: "added" | "increased" | "decreased" | "removed";
  timestamp: number;
}

export type LiquidityPalette =
  | "aurora"
  | "lava"
  | "afterglow"
  | "ink"
  | "cool"
  | "deep_sea"
  | "grayscale"
  | "viridis"
  | "ocean"
  | "spectrum";

export interface LiquidityHeatmapSettings {
  enabled: boolean;
  exchange: string;
  exchangeMode: "single" | "aggregated";
  symbol: string;
  marketType: LiquidityMarketType;
  timeframe: string;
  unit: "coin" | "usd";
  palette: LiquidityPalette;
  sensitivity: "high" | "medium" | "low" | "custom";
  intensity: number;
  minThreshold: number;
  ceiling: number;
  screenRangeOnly: boolean;
  showMode: "heatmap" | "profile" | "both";
  style: "classic" | "smooth";
  displayMode: "values" | "cell_values" | "magnifier";
  magnifierSize: "small" | "medium" | "large" | "xl";
  priceStep: number;
  lookbackHours: number;
  showBids: boolean;
  showAsks: boolean;
  showWalls: boolean;
  opacity: number;
  alertThreshold: number;
}

export const DEFAULT_LIQUIDITY_SETTINGS: LiquidityHeatmapSettings = {
  enabled: true,
  exchange: "Binance",
  exchangeMode: "single",
  symbol: "",
  marketType: "futures",
  timeframe: "1h",
  unit: "coin",
  palette: "aurora",
  sensitivity: "medium",
  intensity: 1.2,
  minThreshold: 0,
  ceiling: 0,
  screenRangeOnly: false,
  showMode: "both",
  style: "classic",
  displayMode: "magnifier",
  magnifierSize: "medium",
  priceStep: 0,
  lookbackHours: 24,
  showBids: true,
  showAsks: true,
  showWalls: true,
  opacity: 0.78,
  alertThreshold: 0,
};

export interface LiquidityHeatmapResponse {
  exchange: string;
  symbol: string;
  marketType: LiquidityMarketType;
  timeframe: string;
  priceStep: number;
  source: "coinglass_v4" | "binance_depth";
  providerStatus: {
    coinglassConfigured: boolean;
    activeSource: "coinglass_v4" | "binance_depth";
    note: string;
  };
  currentPrice: number | null;
  updatedAt: string;
  snapshots: LiquiditySnapshot[];
  walls: LiquidityWall[];
  movements: LiquidityMovement[];
  maxCellQty: number;
}

export async function fetchLiquidityHeatmap(params: {
  exchange?: string;
  symbol: string;
  marketType?: LiquidityMarketType;
  interval: string;
  lookbackHours?: number;
  priceStep?: number;
  minThreshold?: number;
}): Promise<LiquidityHeatmapResponse> {
  const qs = new URLSearchParams({
    exchange: params.exchange || "Binance",
    symbol: params.symbol,
    marketType: params.marketType || "futures",
    interval: params.interval,
    lookbackHours: String(params.lookbackHours ?? 24),
    priceStep: String(params.priceStep ?? 0),
    minThreshold: String(params.minThreshold ?? 0),
  });
  const res = await authFetch(`${API_BASE}/api/indicators/liquidity-heatmap?${qs.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load liquidity heatmap");
  return data;
}

export async function fetchLiquiditySettings(): Promise<LiquidityHeatmapSettings> {
  const res = await authFetch(`${API_BASE}/api/indicators/liquidity-heatmap/settings`);
  if (!res.ok) return { ...DEFAULT_LIQUIDITY_SETTINGS };
  return res.json();
}

export async function saveLiquiditySettings(
  patch: Partial<LiquidityHeatmapSettings>
): Promise<LiquidityHeatmapSettings> {
  const res = await authFetch(`${API_BASE}/api/indicators/liquidity-heatmap/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to save liquidity heatmap settings");
  return data;
}
