import { useState, useRef, useEffect } from "react";
import { splitTradingPair, type Interval, type MarketMode, type Ticker24h } from "../types/market";
import type { ChartType } from "../types/chart";
import type { LayoutSyncOptions } from "../types/layout";
import type { AuthUser } from "../services/authApi";
import TimeframeSelector from "./TimeframeSelector";
import ChartTypeSelector from "./ChartTypeSelector";
import LayoutSelector from "./LayoutSelector";

interface TopToolbarProps {
  marketMode: MarketMode;
  onMarketModeChange: (mode: MarketMode) => void;
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  ticker: Ticker24h | null;
  showWatchlist: boolean;
  activeIndicatorsCount: number;
  layoutId: string;
  syncOptions: LayoutSyncOptions;
  currentUser: AuthUser;
  onOpenProfile: () => void;
  onOpenUsers?: () => void;
  onLogout: () => void;
  onSelectLayout: (layoutId: string) => void;
  onToggleSync: (key: keyof LayoutSyncOptions) => void;
  onIntervalChange: (interval: Interval) => void;
  onChartTypeChange: (type: ChartType) => void;
  onOpenIndicators: () => void;
  onOpenSettings: () => void;
  onOpenPineEditor: () => void;
  onOpenTelegram?: () => void;
  onSearchOpen: () => void;
  onToggleWatchlist: () => void;
}

export default function TopToolbar({
  marketMode,
  onMarketModeChange,
  symbol,
  interval,
  chartType,
  ticker,
  showWatchlist,
  activeIndicatorsCount,
  layoutId,
  syncOptions,
  currentUser,
  onOpenProfile,
  onOpenUsers,
  onLogout,
  onSelectLayout,
  onToggleSync,
  onIntervalChange,
  onChartTypeChange,
  onOpenIndicators,
  onOpenSettings,
  onOpenPineEditor,
  onOpenTelegram,
  onSearchOpen,
  onToggleWatchlist,
}: TopToolbarProps) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [userMenuOpen]);

  const pairParts = splitTradingPair(symbol);
  const displaySymbol = pairParts.quote ? `${pairParts.base} / ${pairParts.quote}` : pairParts.base;
  const price = ticker?.lastPrice;
  const change = ticker?.priceChange;
  const changePct = ticker?.priceChangePercent;
  const isPositive = (change ?? 0) >= 0;

  return (
    <div className="top-toolbar">
      {/* Logo */}
      <div className="toolbar-logo">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 3v18h18" />
          <path d="M7 16l4-8 4 4 4-8" />
        </svg>
        CryptoChart
      </div>

      {/* Market Selector (Crypto vs Indian Stocks) */}
      <div className="market-mode-switch" title="Switch market">
        <button
          type="button"
          className={`market-mode-btn ${marketMode === "crypto" ? "active" : ""}`}
          onClick={() => onMarketModeChange("crypto")}
        >
          Crypto
        </button>
        <button
          type="button"
          className={`market-mode-btn ${marketMode === "indian" ? "active" : ""}`}
          onClick={() => onMarketModeChange("indian")}
        >
          Indian Stocks
        </button>
      </div>

      <div className="toolbar-divider" />

      {/* Search button */}
      <button className="symbol-search-trigger" onClick={onSearchOpen} title="Search symbol">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        Search
      </button>

      <div className="toolbar-divider" />

      {/* Active symbol + price */}
      <div className="toolbar-symbol-info">
        <span className="toolbar-symbol-name" onClick={onSearchOpen}>
          {displaySymbol}
        </span>
        {price != null && (
          <>
            <span
              className="toolbar-price"
              style={{ color: isPositive ? "var(--green)" : "var(--red)" }}
            >
              {formatPrice(price)}
            </span>
            {change != null && changePct != null && (
              <span className={`toolbar-change ${isPositive ? "positive" : "negative"}`}>
                {isPositive ? "+" : ""}
                {formatPrice(change)} ({isPositive ? "+" : ""}
                {changePct.toFixed(2)}%)
              </span>
            )}
            {ticker?.dataStatus && (
              <span
                className={`market-status-pill ${
                  ticker.dataStatus === "REGULAR" ? "open" : ""
                }`}
                title={
                  ticker.lastUpdated
                    ? `Last market update: ${new Date(ticker.lastUpdated).toLocaleString()}`
                    : "Market status"
                }
              >
                {ticker.dataStatus === "REGULAR"
                  ? "Market Open"
                  : ticker.dataStatus === "DELAYED"
                    ? "Delayed"
                    : "Market Closed"}
              </span>
            )}
          </>
        )}
      </div>

      <div className="toolbar-divider" />

      {/* Timeframe buttons */}
      <TimeframeSelector selected={interval} onChange={onIntervalChange} />

      <div className="toolbar-divider" />

      {/* Chart Type Selector Dropdown */}
      <ChartTypeSelector currentType={chartType} onChange={onChartTypeChange} />

      <div className="toolbar-divider" />

      {/* Indicators Trigger Button */}
      <button
        className="toolbar-btn toolbar-indicators-btn"
        onClick={onOpenIndicators}
        title="Indicators, metrics, and strategies"
      >
        <span className="fx-icon">ƒx</span>
        <span>Indicators</span>
        {activeIndicatorsCount > 0 && (
          <span className="active-badge">{activeIndicatorsCount}</span>
        )}
      </button>

      {/* Pine Editor Trigger Button */}
      <button
        className="toolbar-btn toolbar-pine-trigger-btn"
        onClick={onOpenPineEditor}
        title="Pine Editor"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#2962ff"
          strokeWidth="2.5"
          style={{ marginRight: "3px" }}
        >
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
        <span>Pine Editor</span>
      </button>

      {/* Telegram Alerts Trigger Button */}
      <button
        className="toolbar-btn toolbar-telegram-btn"
        onClick={onOpenTelegram}
        title="Telegram Crypto Signal Notifications"
        style={{ display: "flex", alignItems: "center", gap: "4px" }}
      >
        <span style={{ fontSize: "14px" }}>✈️</span>
        <span>Telegram</span>
      </button>

      {/* Spacer */}
      <div style={{ flex: 1, minWidth: "4px" }} />

      {/* Right-Pinned Controls: Layout, Settings, Watchlist Sidebar, User Account */}
      <div className="top-toolbar-right">
        <LayoutSelector
          layoutId={layoutId}
          syncOptions={syncOptions}
          onSelectLayout={onSelectLayout}
          onToggleSync={onToggleSync}
        />

        {/* Chart Settings Button */}
        <button
          className="toolbar-btn toolbar-settings-btn"
          onClick={onOpenSettings}
          title="Chart settings"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>

        {/* Toggle watchlist sidebar */}
        <button
          className={`toolbar-toggle-watchlist ${showWatchlist ? "active" : ""}`}
          onClick={onToggleWatchlist}
          title="Toggle Watchlist Sidebar"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="18" rx="1" />
            <rect x="14" y="3" width="7" height="18" rx="1" />
          </svg>
        </button>

        {/* Compact User Account Dropdown (Users for Super Admin + Logout) */}
        <div className="toolbar-user-menu-wrap" ref={userMenuRef}>
          <button
            type="button"
            className={`toolbar-user-pill ${userMenuOpen ? "active" : ""}`}
            onClick={() => setUserMenuOpen((v) => !v)}
            title={`Account: ${currentUser.displayName || currentUser.username} (${currentUser.role})`}
          >
            <span className="toolbar-user-name">
              {currentUser.displayName || currentUser.username}
            </span>
            <span
              className={`toolbar-role-tag ${
                currentUser.role === "SUPER_ADMIN" ? "super" : "admin"
              }`}
            >
              {currentUser.role === "SUPER_ADMIN" ? "SA" : "AD"}
            </span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {userMenuOpen && (
            <div className="toolbar-user-dropdown">
              <div className="toolbar-user-dropdown-header">
                <div className="toolbar-user-dropdown-name">
                  {currentUser.displayName || currentUser.username}
                </div>
                <div className="toolbar-user-dropdown-role">
                  @{currentUser.username} • {currentUser.role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN"}
                </div>
              </div>
              <button
                type="button"
                className="toolbar-user-dropdown-item"
                onClick={() => {
                  setUserMenuOpen(false);
                  onOpenProfile();
                }}
              >
                Profile
              </button>
              {currentUser.role === "SUPER_ADMIN" && onOpenUsers && (
                <button
                  type="button"
                  className="toolbar-user-dropdown-item"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onOpenUsers();
                  }}
                >
                  Manage Users
                </button>
              )}
              <button
                type="button"
                className="toolbar-user-dropdown-item danger"
                onClick={() => {
                  setUserMenuOpen(false);
                  onLogout();
                }}
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatPrice(price: number): string {
  const abs = Math.abs(price);
  if (abs >= 1000) return price.toFixed(2);
  if (abs >= 1) return price.toFixed(4);
  if (abs >= 0.01) return price.toFixed(6);
  return price.toFixed(8);
}
