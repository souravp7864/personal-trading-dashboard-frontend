import { useState, useRef, useEffect } from "react";
import { INTERVALS, type Interval } from "../types/market";

interface TimeframeSelectorProps {
  selected: Interval;
  onChange: (interval: Interval) => void;
}

const INTERVAL_GROUPS: { label: string; items: { value: Interval; text: string }[] }[] = [
  {
    label: "MINUTES",
    items: [
      { value: "1m", text: "1 minute" },
      { value: "3m", text: "3 minutes" },
      { value: "5m", text: "5 minutes" },
      { value: "15m", text: "15 minutes" },
      { value: "30m", text: "30 minutes" },
    ],
  },
  {
    label: "HOURS",
    items: [
      { value: "1h", text: "1 hour" },
      { value: "2h", text: "2 hours" },
      { value: "4h", text: "4 hours" },
      { value: "6h", text: "6 hours" },
      { value: "12h", text: "12 hours" },
    ],
  },
  {
    label: "DAYS & ABOVE",
    items: [
      { value: "1d", text: "1 day" },
      { value: "3d", text: "3 days" },
      { value: "1w", text: "1 week" },
      { value: "1M", text: "1 month" },
    ],
  },
];

export default function TimeframeSelector({
  selected,
  onChange,
}: TimeframeSelectorProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const activeLabel = INTERVALS.includes(selected) ? selected : "1h";

  return (
    <div className="tf-dropdown-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`tf-dropdown-trigger ${open ? "active" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title="Select timeframe"
      >
        <span>{activeLabel}</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="tf-dropdown-menu">
          {INTERVAL_GROUPS.map((grp) => (
            <div key={grp.label} className="tf-dropdown-group">
              <div className="tf-dropdown-group-label">{grp.label}</div>
              {grp.items.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={`tf-dropdown-item ${selected === item.value ? "active" : ""}`}
                  onClick={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                >
                  <span>{item.text}</span>
                  <span className="tf-dropdown-code">{item.value}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
