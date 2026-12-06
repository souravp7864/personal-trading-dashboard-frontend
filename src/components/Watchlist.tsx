import { useState, useEffect } from "react";
import { splitTradingPair, type Ticker24h } from "../types/market";
import { fetchTicker24h } from "../services/marketApi";

interface WatchlistProps {
  activeSymbol: string;
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
  onAddSymbol: () => void;
}

export default function Watchlist({
  activeSymbol,
  watchlist,
  onSelectSymbol,
  onRemoveSymbol,
  onAddSymbol,
}: WatchlistProps) {
  const [tickers, setTickers] = useState<Record<string, Ticker24h>>({});
  const [filter, setFilter] = useState("");

  // Fetch ticker data for every watchlist symbol, refresh every 10 s
  useEffect(() => {
    if (watchlist.length === 0) return;

    let cancelled = false;

    async function refresh() {
      const results: Record<string, Ticker24h> = {};
      await Promise.allSettled(
        watchlist.map(async (sym) => {
          try {
            const t = await fetchTicker24h(sym);
            results[sym] = t;
          } catch {
            /* skip failed tickers */
          }
        }),
      );
      if (!cancelled) setTickers(results);
    }

    refresh();
    const id = window.setInterval(refresh, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [watchlist]);

  const filtered = filter
    ? watchlist.filter((s) => s.toLowerCase().includes(filter.toLowerCase()))
    : watchlist;

  return (
    <div className="watchlist-panel">
      {/* Header */}
      <div className="watchlist-header">
        <span>Watchlist</span>
        <button
          className="watchlist-add-btn"
          onClick={onAddSymbol}
          title="Add symbol"
        >
          +
        </button>
      </div>

      {/* Quick filter */}
      <div className="watchlist-search">
        <input
          placeholder="Filter…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {/* Symbol rows */}
      <div className="watchlist-items">
        {filtered.map((sym) => {
          const t = tickers[sym];
          const isPositive = (t?.priceChange ?? 0) >= 0;
          const pairParts = splitTradingPair(sym);

          return (
            <div
              key={sym}
              className={`watchlist-item ${sym === activeSymbol ? "active" : ""}`}
              onClick={() => onSelectSymbol(sym)}
            >
              <div>
                <div className="watchlist-item-symbol">
                  {pairParts.base}
                </div>
                {pairParts.quote && (
                  <div style={{ color: "var(--text-secondary)", fontSize: "11px" }}>
                    / {pairParts.quote}
                  </div>
                )}
              </div>

              <div className="watchlist-item-price">
                {t ? (
                  <>
                    <div>{formatPrice(t.lastPrice)}</div>
                    <div
                      className="watchlist-item-change"
                      style={{
                        color: isPositive ? "var(--green)" : "var(--red)",
                      }}
                    >
                      {isPositive ? "+" : ""}
                      {t.priceChangePercent.toFixed(2)}%
                    </div>
                  </>
                ) : (
                  <div style={{ color: "var(--text-muted)" }}>—</div>
                )}
              </div>

              <button
                className="watchlist-item-remove"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveSymbol(sym);
                }}
                title="Remove from watchlist"
              >
                ×
              </button>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="watchlist-empty">
            {watchlist.length === 0
              ? "Watchlist is empty.\nClick + to add symbols."
              : "No matching symbols."}
          </div>
        )}
      </div>
    </div>
  );
}

function formatPrice(p: number): string {
  if (p >= 1000) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(6);
  return p.toFixed(8);
}
