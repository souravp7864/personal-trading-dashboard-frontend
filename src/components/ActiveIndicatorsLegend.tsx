import { memo, useState } from "react";
import type { ActiveIndicator } from "../types/chart";

interface ActiveIndicatorsLegendProps {
  indicators: ActiveIndicator[];
  onToggleVisibility: (instanceId: string) => void;
  onRemove: (instanceId: string) => void;
  onEdit?: (indicator: ActiveIndicator) => void;
}

const ActiveIndicatorsLegend = memo(function ActiveIndicatorsLegend({
  indicators,
  onToggleVisibility,
  onRemove,
  onEdit,
}: ActiveIndicatorsLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (indicators.length === 0) return null;

  return (
    <div className="active-indicators-legend">
      {!collapsed && indicators.map((ind) => {
        const showInputs = ind.inputsInStatusLine !== false;
        const paramStr = showInputs ? Object.values(ind.params).join(", ") : "";
        const primaryColor =
          ind.colors.line ||
          ind.colors.middle ||
          ind.colors.macd ||
          ind.colors.k ||
          Object.values(ind.colors)[0] ||
          "#2962ff";

        return (
          <div
            key={ind.instanceId}
            className={`indicator-legend-row ${!ind.visible ? "hidden-indicator" : ""}`}
          >
            <span
              className="ind-legend-color-dot"
              style={{ backgroundColor: primaryColor }}
            />
            <span className="ind-legend-name">
              {ind.shortName}
              {paramStr ? ` (${paramStr})` : ""}
            </span>

            {ind.customAlerts && ind.customAlerts.length > 0 && (
              <span
                className="ind-legend-alert-icon"
                title={`${ind.customAlerts.filter((a) => a.enabled).length}/${ind.customAlerts.length} alert condition(s) active`}
                style={{
                  fontSize: "11px",
                  cursor: "default",
                  opacity: ind.customAlerts.some((a) => a.enabled) ? 1 : 0.4,
                  marginLeft: "4px",
                }}
              >
                🔔
              </span>
            )}

            <div className="ind-legend-actions">
              {onEdit && (
                <button
                  className="ind-action-btn edit-btn"
                  title="Settings / Edit indicator"
                  onClick={() => onEdit(ind)}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>
              )}

              <button
                className="ind-action-btn"
                title={ind.visible ? "Hide indicator" : "Show indicator"}
                onClick={() => onToggleVisibility(ind.instanceId)}
              >
                {ind.visible ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                )}
              </button>

              <button
                className="ind-action-btn remove-btn"
                title="Remove indicator"
                onClick={() => onRemove(ind.instanceId)}
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className={`ind-legend-collapse-btn ${collapsed ? "is-collapsed" : ""}`}
        onClick={() => setCollapsed((prev) => !prev)}
        title={collapsed ? `Show indicators (${indicators.length})` : "Hide indicator legend"}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {collapsed ? <path d="m6 9 6 6 6-6" /> : <path d="m18 15-6-6-6 6" />}
        </svg>
        {collapsed && <span className="ind-legend-collapse-count">{indicators.length}</span>}
      </button>
    </div>
  );
});

export default ActiveIndicatorsLegend;
