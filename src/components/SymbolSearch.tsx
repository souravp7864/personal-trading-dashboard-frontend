import { useState, useEffect, useRef } from "react";
import type { SymbolInfo } from "../types/market";
import { fetchSymbols } from "../services/marketApi";

interface SymbolSearchProps {
  open: boolean;
  onClose: () => void;
  onSelect: (symbol: string) => void;
}

export default function SymbolSearch({ open, onClose, onSelect }: SymbolSearchProps) {
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Load the full symbol list once
  useEffect(() => {
    fetchSymbols()
      .then(setSymbols)
      .catch((err) => console.error("Failed to load symbols:", err));
  }, []);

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
  const filtered = symbols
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

  function handleSelect(sym: SymbolInfo) {
    onSelect(sym.symbol);
    onClose();
  }

  return (
    <div className="symbol-search-overlay" onClick={onClose}>
      <div
        className="symbol-search-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          className="symbol-search-input"
          placeholder="Search pair (e.g. BTCUSDT, ETHBTC, EURUSDT)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "Enter" && filtered.length > 0) {
              handleSelect(filtered[0]);
            }
          }}
        />
        <div className="symbol-search-results">
          {filtered.map((s) => (
            <button
              key={s.symbol}
              className="symbol-result-item"
              onClick={() => handleSelect(s)}
            >
              <span>
                <span className="symbol-result-base">{s.baseAsset}</span>
                {" / "}
                <span className="symbol-result-quote">{s.quoteAsset}</span>
              </span>
              <span className="symbol-result-quote">{s.symbol}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="symbol-search-empty">
              {symbols.length === 0
                ? "Loading symbols…"
                : "No matching trading pair found"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
