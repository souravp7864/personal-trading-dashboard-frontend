import { useState, useRef, useEffect, useMemo } from "react";
import {
  LAYOUT_PRESETS,
  getLayoutPreset,
  type LayoutPreset,
  type LayoutSyncOptions,
} from "../types/layout";

interface LayoutSelectorProps {
  layoutId: string;
  syncOptions: LayoutSyncOptions;
  onSelectLayout: (layoutId: string) => void;
  onToggleSync: (key: keyof LayoutSyncOptions) => void;
}

function LayoutIcon({ preset, size = 24 }: { preset: LayoutPreset; size?: number }) {
  const pad = 1.5;
  const inner = size - pad * 2;
  const colW = inner / preset.cols;
  const rowH = inner / preset.rows;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none">
      {preset.cells.map((cell, idx) => {
        const x = pad + (cell.colStart - 1) * colW + 0.5;
        const y = pad + (cell.rowStart - 1) * rowH + 0.5;
        const w = Math.max(2, cell.colSpan * colW - 1);
        const h = Math.max(2, cell.rowSpan * rowH - 1);
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={1.5}
            stroke="currentColor"
            strokeWidth={1.3}
          />
        );
      })}
    </svg>
  );
}

const SYNC_ITEMS: { key: keyof LayoutSyncOptions; label: string; hint: string }[] = [
  { key: "symbol", label: "Symbol", hint: "Sync symbol across all charts" },
  { key: "interval", label: "Interval", hint: "Sync timeframe across all charts" },
  { key: "indicators", label: "Indicators", hint: "Sync indicators across all charts" },
  { key: "chartType", label: "Chart Type", hint: "Sync chart style across all charts" },
  { key: "crosshair", label: "Crosshair", hint: "Sync crosshair position across all charts" },
  { key: "time", label: "Time", hint: "Sync visible time range across all charts" },
];

export default function LayoutSelector({
  layoutId,
  syncOptions,
  onSelectLayout,
  onToggleSync,
}: LayoutSelectorProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const activePreset = useMemo(() => getLayoutPreset(layoutId), [layoutId]);

  const grouped = useMemo(() => {
    const map = new Map<number, LayoutPreset[]>();
    LAYOUT_PRESETS.forEach((p) => {
      const list = map.get(p.count) ?? [];
      list.push(p);
      map.set(p.count, list);
    });
    return Array.from(map.entries());
  }, []);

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

  return (
    <div className="layout-selector-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`toolbar-btn layout-selector-btn ${open ? "active" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title="Select chart layout"
      >
        <LayoutIcon preset={activePreset} size={18} />
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="layout-dropdown" onClick={(e) => e.stopPropagation()}>
          <div className="layout-presets-scroll">
            {grouped.map(([count, presets]) => (
              <div key={count} className="layout-group-row">
                <span className="layout-group-count">{count}</span>
                <div className="layout-group-icons">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`layout-preset-item ${preset.id === layoutId ? "active" : ""}`}
                      onClick={() => {
                        onSelectLayout(preset.id);
                        setOpen(false);
                      }}
                      title={`${preset.count} chart${preset.count > 1 ? "s" : ""} (${preset.cols}×${preset.rows})`}
                    >
                      <LayoutIcon preset={preset} size={24} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="layout-sync-section">
            <div className="layout-sync-header">SYNC IN LAYOUT</div>
            {SYNC_ITEMS.map((item) => {
              const checked = syncOptions[item.key];
              return (
                <div key={item.key} className="layout-sync-row" title={item.hint}>
                  <span className="layout-sync-label">{item.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    className={`layout-sync-switch ${checked ? "on" : ""}`}
                    onClick={() => onToggleSync(item.key)}
                  >
                    <span className="layout-sync-thumb" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
