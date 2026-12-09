import { useState, useEffect, useRef } from "react";
import type { IndianExchangeFilter, MarketMode, SymbolInfo } from "../types/market";
import { fetchSymbols } from "../services/marketApi";
import { fetchIndianSymbols, type IndianSymbolResult } from "../services/indianMarketApi";

interface SymbolSearchProps {
  open: boolean;
  marketMode: MarketMode;
  onClose: () => void;
  onSelect: (symbol: string) => void;
}

export default function SymbolSearch({
  open,
  marketMode,
  onClose,
  onSelect,
}: SymbolSearchProps) {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [indianSymbols, setIndianSymbols] = useState<IndianSymbolResult[]>([]);
  const [exchangeFilter, setExchangeFilter] = useState<IndianExchangeFilter>("ALL");
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Load crypto symbol list once
  useEffect(() => {
    fetchSymbols()
      .then(setSymbols)
      .catch((err) => console.error("Failed to load symbols:", err));
  }, []);

  // Load Indian symbols dynamically when Indian Stocks mode is active
  useEffect(() => {
    if (!open || marketMode !== "indian") return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchIndianSymbols(search, exchangeFilter)
        .then((list) => {
          if (!cancelled) setIndianSymbols(list);
        })
        .catch((err) => console.error("Failed to load Indian symbols:", err));
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, marketMode, search, exchangeFilter]);

  // Focus and reset when opened
  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => {
        setSearch("");
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!open) return null;

  const rawQuery = search.trim().toUpperCase();
  const normalizedQuery = rawQuery.replace(/[^A-Z0-9]/g, "");

  const filteredCrypto = symbols
    .filter(
      (s) =>
        s.symbol.includes(normalizedQuery) ||
        s.baseAsset.includes(normalizedQuery) ||
        s.quoteAsset.includes(normalizedQuery) ||
        `${s.baseAsset}/${s.quoteAsset}`.includes(rawQuery)
    )
    .sort((a, b) => {
      if (!normalizedQuery) return 0;
      const aExact = a.symbol === normalizedQuery || a.baseAsset === normalizedQuery ? 0 : 1;
      const bExact = b.symbol === normalizedQuery || b.baseAsset === normalizedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = a.symbol.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = b.symbol.startsWith(normalizedQuery) ? 0 : 1;
      return aStarts - bStarts;
    })
    .slice(0, 80);

  function handleSelect(sym: string) {
    onSelect(sym);
    onClose();
  }

  return (
    <div className="symbol-search-overlay" onClick={onClose}>
      <div
        className="symbol-search-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {marketMode === "indian" && (
          <div className="symbol-exchange-tabs">
            {(["ALL", "NSE", "BSE", "FUTURES"] as IndianExchangeFilter[]).map((ex) => (
              <button
                key={ex}
                type="button"
                className={`symbol-exchange-tab ${exchangeFilter === ex ? "active" : ""}`}
                onClick={() => setExchangeFilter(ex)}
              >
                {ex === "ALL" ? "All" : ex === "FUTURES" ? "Futures" : ex}
              </button>
            ))}
          </div>
        )}

        <input
          ref={inputRef}
          className="symbol-search-input"
          placeholder={
            marketMode === "indian"
              ? "Search Indian stock or index (e.g. RELIANCE, TCS, INFY, NIFTY)"
              : "Search pair (e.g. BTCUSDT, ETHBTC, EURUSDT)"
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "Enter") {
              if (marketMode === "indian" && indianSymbols.length > 0) {
                handleSelect(indianSymbols[0].symbol);
              } else if (marketMode === "crypto" && filteredCrypto.length > 0) {
                handleSelect(filteredCrypto[0].symbol);
              }
            }
          }}
        />
        <div className="symbol-search-results">
          {marketMode === "indian" ? (
            <>
              {indianSymbols.map((s) => (
                <button
                  key={s.symbol}
                  className="symbol-result-item"
                  onClick={() => handleSelect(s.symbol)}
                >
                  <span>
                    <span className="symbol-result-base">{s.baseAsset}</span>
                    {" — "}
                    <span className="symbol-result-quote">{s.name}</span>
                  </span>
                  <span className="symbol-result-quote">
                    {s.exchange} • {s.symbol}
                  </span>
                </button>
              ))}
              {indianSymbols.length === 0 && (
                <div className="symbol-search-empty">
                  No matching Indian stock or index found
                </div>
              )}
            </>
          ) : (
            <>
              {filteredCrypto.map((s) => (
                <button
                  key={s.symbol}
                  className="symbol-result-item"
                  onClick={() => handleSelect(s.symbol)}
                >
                  <span>
                    <span className="symbol-result-base">{s.baseAsset}</span>
                    {" / "}
                    <span className="symbol-result-quote">{s.quoteAsset}</span>
                  </span>
                  <span className="symbol-result-quote">{s.symbol}</span>
                </button>
              ))}
              {filteredCrypto.length === 0 && (
                <div className="symbol-search-empty">
                  {symbols.length === 0
                    ? "Loading symbols…"
                    : "No matching trading pair found"}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
