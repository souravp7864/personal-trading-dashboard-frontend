import { useState, useRef, useEffect } from "react";
import type { ChartType } from "../types/chart";

interface ChartTypeSelectorProps {
  currentType: ChartType;
  onChange: (type: ChartType) => void;
}

interface ChartTypeOption {
  id: ChartType | string;
  name: string;
  isSupported: boolean;
  tag?: string;
  icon: React.ReactNode;
}

const CHART_TYPES: ChartTypeOption[] = [
  {
    id: "candles",
    name: "Candles",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="7" y="6" width="10" height="12" rx="1" fill="currentColor" fillOpacity="0.2" />
        <path d="M12 2v4M12 18v4" />
      </svg>
    ),
  },
  {
    id: "bars",
    name: "Bars",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3v18M7 7h5M12 15h5" />
      </svg>
    ),
  },
  {
    id: "hollow",
    name: "Hollow candles",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="7" y="6" width="10" height="12" rx="1" stroke="currentColor" fill="none" />
        <path d="M12 2v4M12 18v4" />
      </svg>
    ),
  },
  {
    id: "heikin_ashi",
    name: "Heikin Ashi",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="7" y="5" width="10" height="14" rx="1" fill="currentColor" fillOpacity="0.4" />
        <path d="M12 2v3M12 19v3" />
      </svg>
    ),
  },
  {
    id: "line",
    name: "Line",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 17l6-6 4 4 8-10" />
      </svg>
    ),
  },
  {
    id: "area",
    name: "Area",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 17l6-6 4 4 8-10v15H3z" fill="currentColor" fillOpacity="0.2" />
        <path d="M3 17l6-6 4 4 8-10" />
      </svg>
    ),
  },
  {
    id: "baseline",
    name: "Baseline",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 12h18" strokeDasharray="2 2" />
        <path d="M4 16l4-8 5 8 5-6 2 4" />
      </svg>
    ),
  },
  {
    id: "columns",
    name: "Columns",
    isSupported: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="4" y="10" width="4" height="11" fill="currentColor" fillOpacity="0.5" />
        <rect x="10" y="5" width="4" height="16" fill="currentColor" fillOpacity="0.5" />
        <rect x="16" y="13" width="4" height="8" fill="currentColor" fillOpacity="0.5" />
      </svg>
    ),
  },
  {
    id: "volume_candles",
    name: "Volume candles",
    isSupported: false,
    tag: "PRO",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="5" y="7" width="14" height="10" rx="1" />
        <path d="M12 3v4M12 17v4" />
      </svg>
    ),
  },
  {
    id: "vol_footprint",
    name: "Volume footprint",
    isSupported: false,
    tag: "PRO",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    ),
  },
  {
    id: "session_vol",
    name: "Session volume profile",
    isSupported: false,
    tag: "PRO",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 5h8M3 9h14M3 13h10M3 17h6" />
      </svg>
    ),
  },
];

export default function ChartTypeSelector({
  currentType,
  onChange,
}: ChartTypeSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeOption =
    CHART_TYPES.find((t) => t.id === currentType) || CHART_TYPES[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  return (
    <div className="chart-type-selector-wrapper" ref={containerRef}>
      <button
        type="button"
        className="chart-type-trigger-btn"
        onClick={() => setOpen((prev) => !prev)}
        title={`Chart Type: ${activeOption.name}`}
      >
        {activeOption.icon}
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="dropdown-chevron"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          className="chart-type-dropdown-menu"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="dropdown-section-title">Chart Styles</div>
          {CHART_TYPES.map((t) => {
            const isSelected = t.id === currentType;
            return (
              <button
                key={t.id}
                type="button"
                className={`chart-type-item ${isSelected ? "selected" : ""} ${
                  !t.isSupported ? "unsupported" : ""
                }`}
                disabled={!t.isSupported}
                onClick={() => {
                  if (t.isSupported) {
                    onChange(t.id as ChartType);
                    setOpen(false);
                  }
                }}
              >
                <div className="item-icon-title">
                  <span className="type-icon">{t.icon}</span>
                  <span className="type-name">{t.name}</span>
                </div>
                {t.tag && <span className="type-tag">{t.tag}</span>}
                {isSelected && (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="3"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
