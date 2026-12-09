import { API_BASE } from "./apiConfig";
import type { IndianExchangeFilter, SymbolInfo } from "../types/market";

export interface IndianSymbolResult extends SymbolInfo {
  name: string;
  exchange: "NSE" | "BSE" | "INDEX" | "FUTURES";
}

export async function fetchIndianSymbols(
  query = "",
  exchange: IndianExchangeFilter = "ALL"
): Promise<IndianSymbolResult[]> {
  const url = `${API_BASE}/api/indian-market/symbols?q=${encodeURIComponent(
    query
  )}&exchange=${encodeURIComponent(exchange)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load Indian stock symbols");
  return res.json();
}
