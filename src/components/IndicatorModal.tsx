import { useState, useRef, useEffect, useMemo } from "react";
import { BUILTIN_INDICATORS } from "../features/indicators/indicatorRegistry";
import type { ActiveIndicator, IndicatorDefinition } from "../types/chart";

interface IndicatorModalProps {
  open: boolean;
  activeIndicators: ActiveIndicator[];
  onClose: () => void;
  onAddIndicator: (def: IndicatorDefinition) => void;
  onRemoveIndicator: (instanceId: string) => void;
  onEditIndicator?: (indicator: ActiveIndicator) => void;
}

export default function IndicatorModal({
  open,
  activeIndicators,
  onClose,
  onAddIndicator,
  onRemoveIndicator,
  onEditIndicator,
}: IndicatorModalProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Technicals");
  const [filterPill, setFilterPill] = useState("Indicators");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const isIndicatorActive = (defId: string) =>
    activeIndicators.some((a) => a.defId === defId);

  // Compute filtered indicators list based on search, sidebarCategory, and filterPill
  const filteredList = useMemo(() => {
    const query = search.trim().toLowerCase();

    // 1. If searching, search across all scripts
    if (query.length > 0) {
      return BUILTIN_INDICATORS.filter(
        (ind) =>
          ind.name.toLowerCase().includes(query) ||
          ind.shortName.toLowerCase().includes(query) ||
          ind.group.toLowerCase().includes(query) ||
          (ind.author && ind.author.toLowerCase().includes(query))
      );
    }

    // 2. Otherwise filter by selectedCategory
    return BUILTIN_INDICATORS.filter((ind) => {
      if (ind.sidebarCategory !== selectedCategory) {
        return false;
      }
      // For Technicals, also filter by selected pill
      if (selectedCategory === "Technicals") {
        return ind.pill === filterPill;
      }
      return true;
    });
  }, [search, selectedCategory, filterPill]);

  if (!open) return null;

  return (
    <div className="indicator-modal-backdrop" onClick={onClose}>
      <div
        className="indicator-modal-container"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="indicator-modal-header">
          <h2>Indicators, metrics, and strategies</h2>
          <button className="indicator-modal-close-btn" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        {/* Search */}
        <div className="indicator-search-wrapper">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              className="clear-search-btn"
              onClick={() => setSearch("")}
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Body (Sidebar + Content) */}
        <div className="indicator-modal-body">
          {/* Left Category Sidebar */}
          <div className="indicator-modal-sidebar">
            <div className="sidebar-group-title">Personal</div>
            <button
              className={`sidebar-nav-item ${selectedCategory === "My scripts" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("My scripts");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              My scripts
            </button>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Purchased" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Purchased");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="M7 15h0M2 10h20" />
              </svg>
              Purchased
            </button>

            <div className="sidebar-group-title">Built-in</div>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Technicals" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Technicals");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3v18h18" />
                <path d="M18 9l-5 5-4-4-3 3" />
              </svg>
              Technicals
            </button>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Fundamentals" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Fundamentals");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="12" width="4" height="8" rx="1" />
                <rect x="10" y="8" width="4" height="12" rx="1" />
                <rect x="17" y="4" width="4" height="16" rx="1" />
              </svg>
              Fundamentals
            </button>

            <div className="sidebar-group-title">Community</div>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Editors' picks" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Editors' picks");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
              Editors' picks
            </button>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Top" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Top");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 6l-9.5 9.5-5-5L1 18" />
              </svg>
              Top
            </button>
            <button
              className={`sidebar-nav-item ${selectedCategory === "Trending" ? "active" : ""}`}
              onClick={() => {
                setSelectedCategory("Trending");
                setSearch("");
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
              </svg>
              Trending
            </button>
          </div>

          {/* Right Main Content */}
          <div className="indicator-modal-main">
            {/* Filter Pills (shown when in Technicals or general view) */}
            <div className="filter-pills-row">
              {["Indicators", "Strategies", "Profiles", "Patterns", "Options"].map((pill) => (
                <button
                  key={pill}
                  className={`filter-pill-btn ${filterPill === pill && selectedCategory === "Technicals" ? "active" : ""}`}
                  onClick={() => {
                    setSelectedCategory("Technicals");
                    setFilterPill(pill);
                    setSearch("");
                  }}
                >
                  {pill}
                </button>
              ))}
            </div>

            {/* List Header */}
            <div className="indicator-list-header">
              <span>Script Name</span>
              <span>Category</span>
            </div>

            {/* Indicators List */}
            <div className="indicator-list-items">
              {filteredList.map((ind) => {
                const active = isIndicatorActive(ind.id);
                return (
                  <div
                    key={ind.id}
                    className={`indicator-row-item ${active ? "active" : ""} ${ind.isPro ? "pro-item" : ""}`}
                    onClick={() => {
                      if (ind.isPro) return;
                      if (active) {
                        const existing = activeIndicators.find((a) => a.defId === ind.id);
                        if (existing) onRemoveIndicator(existing.instanceId);
                      } else {
                        onAddIndicator(ind);
                      }
                    }}
                  >
                    <div className="indicator-name-col">
                      <span className="star-icon">☆</span>
                      <div className="ind-name-block">
                        <div className="ind-name-line">
                          <span className="ind-name">{ind.name}</span>
                          <span className="ind-short">({ind.shortName})</span>
                          {ind.author && (
                            <span className="ind-author">by {ind.author}</span>
                          )}
                          {ind.isPro && <span className="pro-pill">PRO</span>}
                        </div>
                        <div className="ind-description">{ind.description}</div>
                      </div>
                    </div>

                    <div className="indicator-cat-col">
                      <span className="cat-badge">{ind.group}</span>
                      {active ? (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span className="applied-check" title="Applied to chart">
                            ✓ Added
                          </span>
                          {onEditIndicator && (
                            <button
                              type="button"
                              className="ind-modal-edit-btn"
                              title="Edit indicator settings"
                              onClick={(e) => {
                                e.stopPropagation();
                                const existing = activeIndicators.find((a) => a.defId === ind.id);
                                if (existing) onEditIndicator(existing);
                              }}
                              style={{
                                background: "rgba(41, 98, 255, 0.15)",
                                border: "1px solid rgba(41, 98, 255, 0.4)",
                                color: "#2962ff",
                                borderRadius: "4px",
                                cursor: "pointer",
                                padding: "2px 6px",
                                display: "flex",
                                alignItems: "center",
                                gap: "3px",
                                fontSize: "11px",
                              }}
                            >
                              ⚙️ Edit
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="apply-hint">Click to apply</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredList.length === 0 && (
                <div className="no-indicators-found">
                  <div style={{ fontSize: "24px", marginBottom: "8px" }}>📂</div>
                  <strong>No scripts found in {selectedCategory}</strong>
                  <p style={{ marginTop: "6px", color: "var(--text-muted)", fontSize: "12px" }}>
                    {selectedCategory === "Purchased"
                      ? "You have not purchased any premium scripts yet."
                      : selectedCategory === "My scripts"
                      ? "You have no custom scripts yet. Use the Custom Indicator Editor tab to author indicators."
                      : "No indicators match your filter criteria."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
