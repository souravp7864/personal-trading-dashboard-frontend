import { useState, useEffect, useMemo } from "react";
import { splitTradingPair, type MarketMode, type Ticker24h } from "../types/market";
import { fetchTicker24h } from "../services/marketApi";

interface WatchlistProps {
  marketMode: MarketMode;
  activeSymbol: string;
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
  onAddSymbol: () => void;
}

type SymbolCategory =
  | "INDICES"
  | "FUTURES"
  | "NSE_STOCKS"
  | "BSE_STOCKS"
  | "GLOBAL_INDICES"
  | "COMMODITIES"
  | "FOREX"
  | "CRYPTO";

const GLOBAL_INDEX_SYMBOLS = new Set(["NASDAQ", "US100", "DJI", "US30", "DXY"]);

const INDIAN_INDEX_SYMBOLS = new Set([
  "^NSEI",
  "^NSEBANK",
  "^BSESN",
  "^CNXIT",
  "^CRSLDX",
  "NIFTY_FIN_SERVICE.NS",
  "NIFTY_MIDCAP_100.NS",
]);
const COMMODITY_SYMBOLS = new Set(["GOLD", "XAUUSD", "SILVER", "XAGUSD", "XAUTUSD"]);
const FIAT_CODES = new Set([
  "USD", "EUR", "GBP", "JPY", "INR", "AUD", "CAD", "CHF", "NZD", "CNH", "SGD", "HKD",
]);

function getSymbolCategory(sym: string): SymbolCategory {
  const upper = sym.toUpperCase();
  if (INDIAN_INDEX_SYMBOLS.has(upper)) return "INDICES";
  if (GLOBAL_INDEX_SYMBOLS.has(upper)) return "GLOBAL_INDICES";
  if (upper.endsWith("1!") || upper.endsWith("2!")) return "FUTURES";
  if (upper.endsWith(".NS")) return "NSE_STOCKS";
  if (upper.endsWith(".BO")) return "BSE_STOCKS";
  if (COMMODITY_SYMBOLS.has(upper)) return "COMMODITIES";
  if (upper.length === 6 && FIAT_CODES.has(upper.slice(0, 3)) && FIAT_CODES.has(upper.slice(3, 6))) {
    return "FOREX";
  }
  return "CRYPTO";
}

function getBadgeColor(sym: string, category: SymbolCategory): string {
  if (category === "INDICES") return "#ff9800";
  if (category === "GLOBAL_INDICES") return "#2962ff";
  if (category === "FUTURES") return "#e91e63";
  if (category === "NSE_STOCKS") return "#00897b";
  if (category === "BSE_STOCKS") return "#8e24aa";
  if (sym.includes("GOLD") || sym.includes("XAU")) return "#f5b400";
  if (sym.includes("SILVER") || sym.includes("XAG")) return "#9aa0a6";
  if (category === "FOREX") return "#2962ff";
  if (sym.startsWith("BTC")) return "#f7931a";
  if (sym.startsWith("ETH")) return "#627eea";
  if (sym.startsWith("SOL")) return "#14f195";
  return "#26a69a";
}

export default function Watchlist({
  marketMode,
  activeSymbol,
  watchlist,
  onSelectSymbol,
  onRemoveSymbol,
  onAddSymbol,
}: WatchlistProps) {
  const [tickers, setTickers] = useState<Record<string, Ticker24h>>({});
  const [filter, setFilter] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Fetch ticker data for every watchlist symbol + activeSymbol, refresh every 10 s
  useEffect(() => {
    const symbolsToFetch = Array.from(
      new Set(activeSymbol ? [...watchlist, activeSymbol] : watchlist)
    );
    if (symbolsToFetch.length === 0) {
      return;
    }

    let cancelled = false;

    async function refresh() {
      const results: Record<string, Ticker24h> = {};
      await Promise.allSettled(
        symbolsToFetch.map(async (sym) => {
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
  }, [watchlist, activeSymbol]);

  const filtered = useMemo(
    () =>
      filter
        ? watchlist.filter((s) => s.toLowerCase().includes(filter.toLowerCase()))
        : watchlist,
    [watchlist, filter],
  );

  const grouped = useMemo(() => {
    const groups: { key: SymbolCategory; label: string; symbols: string[] }[] =
      marketMode === "indian"
        ? [
            { key: "INDICES", label: "INDIAN INDICES", symbols: [] },
            { key: "FUTURES", label: "NSE FUTURES (PROXY)", symbols: [] },
            { key: "NSE_STOCKS", label: "NSE STOCKS", symbols: [] },
            { key: "BSE_STOCKS", label: "BSE STOCKS", symbols: [] },
          ]
        : [
            { key: "GLOBAL_INDICES", label: "GLOBAL INDICES", symbols: [] },
            { key: "COMMODITIES", label: "COMMODITIES", symbols: [] },
            { key: "FOREX", label: "FOREX", symbols: [] },
            { key: "CRYPTO", label: "CRYPTO", symbols: [] },
          ];
    for (const sym of filtered) {
      const cat = getSymbolCategory(sym);
      const target = groups.find((g) => g.key === cat);
      target?.symbols.push(sym);
    }
    return groups.filter((g) => g.symbols.length > 0);
  }, [filtered, marketMode]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeTicker = tickers[activeSymbol];
  const activeCategory = getSymbolCategory(activeSymbol);
  const activePair = splitTradingPair(activeSymbol);
  const activePositive = (activeTicker?.priceChange ?? 0) >= 0;

  return (
    <div className="watchlist-panel">
      {/* Header */}
      <div className="watchlist-header">
        <span className="watchlist-title">
          {marketMode === "indian" ? "Indian Market" : "Crypto Watchlist"}
        </span>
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
          placeholder="Filter symbol…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {/* Column Headers */}
      <div className="watchlist-columns">
        <span>Symbol</span>
        <span className="col-right">Last</span>
        <span className="col-right">Chg</span>
        <span className="col-right">Chg%</span>
      </div>

      {/* Grouped Symbol Rows */}
      <div className="watchlist-items">
        {grouped.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.key]);
          return (
            <div key={group.key} className="watchlist-group">
              <button
                type="button"
                className="watchlist-group-header"
                onClick={() => toggleGroup(group.key)}
              >
                <span className="watchlist-group-chevron">
                  {isCollapsed ? "▸" : "▾"}
                </span>
                <span>{group.label}</span>
              </button>

              {!isCollapsed &&
                group.symbols.map((sym) => {
                  const t = tickers[sym];
                  const isPositive = (t?.priceChange ?? 0) >= 0;
                  const badgeColor = getBadgeColor(sym, group.key);
                  const pairParts = splitTradingPair(sym);
                  const shortLabel =
                    group.key === "INDICES" ||
                    group.key === "GLOBAL_INDICES" ||
                    group.key === "FUTURES"
                      ? pairParts.base
                      : group.key === "NSE_STOCKS" || group.key === "BSE_STOCKS"
                        ? pairParts.base
                        : group.key === "CRYPTO" && pairParts.quote === "USDT"
                          ? pairParts.base
                          : sym;

                  return (
                    <div
                      key={sym}
                      className={`watchlist-item ${sym === activeSymbol ? "active" : ""}`}
                      onClick={() => onSelectSymbol(sym)}
                    >
                      <div className="watchlist-item-left">
                        <span
                          className="watchlist-symbol-dot"
                          style={{ background: badgeColor }}
                        >
                          {sym.slice(0, 1)}
                        </span>
                        <span className="watchlist-item-symbol" title={sym}>
                          {shortLabel}
                        </span>
                      </div>

                      <span className="watchlist-col-num">
                        {t ? formatPrice(t.lastPrice) : "—"}
                      </span>

                      <span
                        className="watchlist-col-num"
                        style={{
                          color: t
                            ? isPositive
                              ? "var(--green)"
                              : "var(--red)"
                            : "var(--text-muted)",
                        }}
                      >
                        {t ? `${isPositive ? "+" : ""}${formatChange(t.priceChange, t.lastPrice)}` : "—"}
                      </span>

                      <div className="watchlist-item-pct-cell">
                        <span
                          className="watchlist-col-num"
                          style={{
                            color: t
                              ? isPositive
                                ? "var(--green)"
                                : "var(--red)"
                              : "var(--text-muted)",
                          }}
                        >
                          {t
                            ? `${isPositive ? "+" : ""}${t.priceChangePercent.toFixed(2)}%`
                            : "—"}
                        </span>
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
                    </div>
                  );
                })}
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

      {/* Bottom Active Symbol Details Card */}
      <div className="watchlist-details-card">
        <div className="watchlist-details-top">
          <span
            className="watchlist-symbol-dot large"
            style={{ background: getBadgeColor(activeSymbol, activeCategory) }}
          >
            {activeSymbol.slice(0, 1)}
          </span>
          <div className="watchlist-details-title-wrap">
            <div className="watchlist-details-symbol">{activeSymbol}</div>
            <div className="watchlist-details-sub">
              {activePair.quote ? `${activePair.base} / ${activePair.quote}` : activePair.base} •{" "}
              {activeCategory === "INDICES" || activeCategory === "GLOBAL_INDICES"
                ? "Index"
                : activeCategory === "FUTURES"
                  ? "Futures (Underlying)"
                  : activeCategory === "NSE_STOCKS"
                    ? "NSE Equity"
                    : activeCategory === "BSE_STOCKS"
                      ? "BSE Equity"
                      : activeCategory === "COMMODITIES"
                        ? "Commodity"
                        : activeCategory === "FOREX"
                          ? "Forex"
                          : "Crypto"}
            </div>
          </div>
        </div>

        {activeTicker ? (
          <>
            <div className="watchlist-details-price-row">
              <span className="watchlist-details-price">
                {formatPrice(activeTicker.lastPrice)}
              </span>
              <span className="watchlist-details-quote">
                {activeTicker.currency || activePair.quote || "USD"}
              </span>
              {activeTicker.dataStatus && (
                <span
                  className={`market-status-pill ${
                    activeTicker.dataStatus === "REGULAR" ? "open" : ""
                  }`}
                >
                  {activeTicker.dataStatus === "REGULAR"
                    ? "Open"
                    : activeTicker.dataStatus === "DELAYED"
                      ? "Delayed"
                      : "Closed"}
                </span>
              )}
            </div>
            <div
              className="watchlist-details-change"
              style={{ color: activePositive ? "var(--green)" : "var(--red)" }}
            >
              {activePositive ? "+" : ""}
              {formatChange(activeTicker.priceChange, activeTicker.lastPrice)}{" "}
              ({activePositive ? "+" : ""}
              {activeTicker.priceChangePercent.toFixed(2)}%)
            </div>
            <div className="watchlist-details-stats">
              <div>
                <div className="stat-label">24h High / Low</div>
                <div className="stat-val">
                  {formatPrice(activeTicker.highPrice)} / {formatPrice(activeTicker.lowPrice)}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="stat-label">Volume</div>
                <div className="stat-val">{formatVolume(activeTicker.volume)}</div>
              </div>
            </div>
          </>
        ) : (
          <div className="watchlist-details-loading">Loading quote…</div>
        )}
      </div>
    </div>
  );
}

function formatPrice(p: number): string {
  if (p >= 1000) return p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(5);
  return p.toFixed(7);
}

function formatChange(chg: number, price: number): string {
  if (Math.abs(price) >= 1000) return chg.toFixed(2);
  if (Math.abs(price) >= 1) return chg.toFixed(4);
  return chg.toFixed(5);
}

function formatVolume(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "0.00";
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(2)}K`;
  return v.toFixed(2);
}
