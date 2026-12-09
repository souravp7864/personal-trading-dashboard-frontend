import type { Candle, SymbolInfo, Ticker24h } from "../types/market";
import { API_BASE } from "./apiConfig";
import { authFetch } from "./authApi";

/** Fetch the list of active USDT trading pairs. */
export async function fetchSymbols(): Promise<SymbolInfo[]> {
  const res = await authFetch(`${API_BASE}/api/symbols`);
  if (!res.ok) throw new Error("Failed to load symbols");
  return res.json();
}

/**
 * Fetch historical OHLCV candles.
 * Pass `endTime` (in milliseconds) to load candles before that point (scroll-back).
 */
export async function fetchKlines(
  symbol: string,
  interval: string,
  limit = 300,
  endTime?: number,
): Promise<Candle[]> {
  let url = `${API_BASE}/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`;
  if (endTime !== undefined) url += `&endTime=${endTime}`;
  const res = await authFetch(url);
  if (!res.ok) throw new Error("Failed to load candles");
  return res.json();
}

/** Fetch the 24-hour rolling ticker for a single symbol. */
export async function fetchTicker24h(symbol: string): Promise<Ticker24h> {
  const res = await authFetch(`${API_BASE}/api/ticker24h?symbol=${encodeURIComponent(symbol)}`);
  if (!res.ok) throw new Error("Failed to load ticker");
  return res.json();
}
