import { API_BASE } from "./apiConfig";
import { authFetch } from "./authApi";
import type { ChartPaneConfig, LayoutSyncOptions } from "../types/layout";
import type { ChartSettings } from "../types/settings";
import type { ChartDrawing } from "../types/drawing";

import type { MarketMode } from "../types/market";

export interface UserWorkspace {
  marketMode?: MarketMode;
  watchlist?: string[];
  indianWatchlist?: string[];
  layoutId?: string;
  indianLayoutId?: string;
  syncOptions?: LayoutSyncOptions;
  indianSyncOptions?: LayoutSyncOptions;
  panes?: ChartPaneConfig[];
  indianPanes?: ChartPaneConfig[];
  settings?: ChartSettings;
  drawingsBySymbol?: Record<string, ChartDrawing[]>;
  favorites?: string[];
  updatedAt?: string;
}

export async function fetchWorkspace(): Promise<UserWorkspace> {
  const res = await authFetch(`${API_BASE}/api/workspace`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load workspace.");
  return data.workspace || {};
}

export async function saveWorkspace(patch: Partial<UserWorkspace>): Promise<UserWorkspace> {
  const res = await authFetch(`${API_BASE}/api/workspace`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to save workspace.");
  return data.workspace || {};
}
