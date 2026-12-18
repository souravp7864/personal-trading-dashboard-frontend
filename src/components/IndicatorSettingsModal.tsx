import { useState, useRef } from "react";
import type { ActiveIndicator, IndicatorVisibilityRules } from "../types/chart";
import type { Candle } from "../types/market";
import { executePineScript } from "../features/pine/pineEngine";
import { BUILTIN_INDICATORS } from "../features/indicators/indicatorRegistry";
import {
  applyMarkerStyles,
  mergeAlertEnabledState,
} from "../features/indicators/indicatorPersistence";

interface IndicatorSettingsModalProps {
  indicator: ActiveIndicator | null;
  candles: Candle[];
  interval?: string;
  open: boolean;
  onClose: () => void;
  onSave: (updated: ActiveIndicator) => void;
  onOpenInPineEditor?: (code: string, name: string) => void;
}

const DEFAULT_VISIBILITY: IndicatorVisibilityRules = {
  ticks: true,
  seconds: { enabled: true, min: 1, max: 59 },
  minutes: { enabled: true, min: 1, max: 59 },
  hours: { enabled: true, min: 1, max: 24 },
  days: { enabled: true, min: 1, max: 366 },
  weeks: { enabled: true, min: 1, max: 52 },
  months: { enabled: true, min: 1, max: 12 },
  ranges: true,
};

export default function IndicatorSettingsModal({
  indicator,
  candles,
  interval,
  open,
  onClose,
  onSave,
  onOpenInPineEditor,
}: IndicatorSettingsModalProps) {
  if (!open || !indicator) return null;

  return (
    <IndicatorSettingsDialog
      key={indicator.instanceId}
      indicator={indicator}
      candles={candles}
      interval={interval}
      onClose={onClose}
      onSave={onSave}
      onOpenInPineEditor={onOpenInPineEditor}
    />
  );
}

interface IndicatorSettingsDialogProps {
  indicator: ActiveIndicator;
  candles: Candle[];
  interval?: string;
  onClose: () => void;
  onSave: (updated: ActiveIndicator) => void;
  onOpenInPineEditor?: (code: string, name: string) => void;
}

function IndicatorSettingsDialog({
  indicator,
  candles,
  interval,
  onClose,
  onSave,
  onOpenInPineEditor,
}: IndicatorSettingsDialogProps) {
  const [activeTab, setActiveTab] = useState<"inputs" | "style" | "visibility">("inputs");
  const [pinned, setPinned] = useState(false);
  const [defaultsMenuOpen, setDefaultsMenuOpen] = useState(false);
  const [activeColorPicker, setActiveColorPicker] = useState<string | null>(null);
  const [openStylePopover, setOpenStylePopover] = useState<string | null>(null);

  // Draft States
  const [params, setParams] = useState<Record<string, number | string | boolean>>(() => ({
    ...indicator.params,
  }));
  const [colors, setColors] = useState<Record<string, string>>(() => ({
    ...indicator.colors,
  }));
  const [inputOverrides, setInputOverrides] = useState<Record<string, number | boolean | string>>(() => {
    const overrides: Record<string, number | boolean | string> = {
      ...(indicator.inputOverrides || {}),
    };
    if (indicator.inputDefs) {
      indicator.inputDefs.forEach((def) => {
        if (overrides[def.id] === undefined) {
          overrides[def.id] =
            def.name && overrides[def.name] !== undefined
              ? overrides[def.name]
              : def.defval;
        }
      });
    }
    return overrides;
  });

  // Custom plots visibility, color & linewidth
  const [plotsMeta, setPlotsMeta] = useState<
    Record<
      string,
      {
        title: string;
        visible: boolean;
        color: string;
        lineWidth: number;
        lineStyle: "solid" | "dashed" | "dotted";
        plotType: "line" | "histogram" | "step";
      }
    >
  >(() => {
    const meta: Record<
      string,
      {
        title: string;
        visible: boolean;
        color: string;
        lineWidth: number;
        lineStyle: "solid" | "dashed" | "dotted";
        plotType: "line" | "histogram" | "step";
      }
    > = {};

    if (indicator.customPlots && indicator.customPlots.length > 0) {
      indicator.customPlots.forEach((p) => {
        if (p.id?.startsWith("line_")) return;
        const key = p.id || p.title;
        meta[key] = {
          title: p.title || p.id || "Plot",
          visible: p.visible ?? true,
          color: p.color,
          lineWidth: p.lineWidth || 2,
          lineStyle: p.lineStyle || "solid",
          plotType: p.plotType || "line",
        };
      });
    } else {
      // Built-in plots from colors
      Object.entries(indicator.colors).forEach(([k, c]) => {
        meta[k] = {
          title: k,
          visible: true,
          color: c,
          lineWidth: 2,
          lineStyle: "solid",
          plotType: "line",
        };
      });
    }

    return meta;
  });

  // Markers meta (e.g. BUY Signal, SELL Signal)
  const hasSignalMarkers =
    Boolean(indicator.customMarkers && indicator.customMarkers.length > 0) ||
    Boolean(indicator.pineScript && indicator.pineScript.includes("plotshape"));

  const [markersMeta, setMarkersMeta] = useState<
    Record<
      string,
      {
        visible: boolean;
        location: string;
        shape: string;
      }
    >
  >(() => {
    if (indicator.markerStyles) {
      return {
        "BUY Signal": indicator.markerStyles["BUY Signal"] ?? {
          visible: true,
          location: "Below bar",
          shape: "triangleUp",
        },
        "SELL Signal": indicator.markerStyles["SELL Signal"] ?? {
          visible: true,
          location: "Above bar",
          shape: "triangleDown",
        },
      };
    }
    return {
      "BUY Signal": { visible: true, location: "Below bar", shape: "triangleUp" },
      "SELL Signal": { visible: true, location: "Above bar", shape: "triangleDown" },
    };
  });

  const [showPaneLabels, setShowPaneLabels] = useState<boolean>(
    () => indicator.showPaneLabels !== false
  );
  const [labelsOnPriceScale, setLabelsOnPriceScale] = useState<boolean>(
    () => indicator.labelsOnPriceScale !== false
  );
  const [valuesInStatusLine, setValuesInStatusLine] = useState<boolean>(
    () => indicator.valuesInStatusLine !== false
  );
  const [inputsInStatusLine, setInputsInStatusLine] = useState<boolean>(
    () => indicator.inputsInStatusLine !== false
  );

  // Precision output value
  const [precision, setPrecision] = useState<string>(() => indicator.precision || "Default");

  // Visibility Rules
  const [visibilityRules, setVisibilityRules] = useState<IndicatorVisibilityRules>(() => {
    return indicator.visibilityRules || DEFAULT_VISIBILITY;
  });

  const hiddenColorInputRef = useRef<HTMLInputElement>(null);

  const isPineCustom = indicator.defId === "pine_custom" || Boolean(indicator.pineScript);
  const def = BUILTIN_INDICATORS.find((b) => b.id === indicator.defId);

  // Grouping inputs like TradingView
  const groupedInputs = (() => {
    const groups: Record<
      string,
      {
        key: string;
        title: string;
        type: "int" | "float" | "bool" | "color" | "string" | "timeframe";
        value: number | boolean | string;
        minval?: number;
        maxval?: number;
        step?: number;
        inline?: string;
        options?: (string | number)[];
      }[]
    > = {};

    if (indicator.inputDefs && indicator.inputDefs.length > 0) {
      indicator.inputDefs.forEach((d) => {
        let grp = d.group?.trim().toUpperCase();
        if (!grp) {
          const upper = d.name.toUpperCase();
          if (upper.includes("100") || upper.includes("EMA 100")) {
            grp = "EMA 100 SETTINGS";
          } else if (upper.includes("200") || upper.includes("EMA 200")) {
            grp = "EMA 200 SETTINGS";
          } else if (upper.includes("VOLUME") || upper.includes("VOL")) {
            grp = "VOLUME SETTINGS";
          } else {
            grp = "INPUTS";
          }
        }

        if (!groups[grp]) groups[grp] = [];
        const currentVal =
          inputOverrides[d.id] !== undefined
            ? inputOverrides[d.id]
            : d.name && inputOverrides[d.name] !== undefined
            ? inputOverrides[d.name]
            : d.defval;

        groups[grp].push({
          key: d.id,
          title: d.name,
          type: d.type,
          value: currentVal,
          minval: d.minval,
          maxval: d.maxval,
          step: d.step,
          inline: d.inline,
          options: d.options,
        });
      });
    } else {
      // Built-in indicator parameters
      const grp = `${indicator.shortName.toUpperCase()} SETTINGS`;
      groups[grp] = [];

      Object.entries(params).forEach(([k, v]) => {
        const isNum = typeof v === "number";
        const isBool = typeof v === "boolean";
        groups[grp].push({
          key: k,
          title: k.charAt(0).toUpperCase() + k.slice(1),
          type: isBool ? "bool" : isNum ? "int" : "string",
          value: v,
        });
      });

      // Also display color parameters if present
      Object.entries(colors).forEach(([k, c]) => {
        groups[grp].push({
          key: `color_${k}`,
          title: `${k.charAt(0).toUpperCase() + k.slice(1)} Color`,
          type: "color",
          value: c,
        });
      });
    }

    return groups;
  })();

  // Handlers
  const handleInputChange = (key: string, val: number | boolean | string) => {
    if (indicator.inputDefs) {
      setInputOverrides((prev) => ({ ...prev, [key]: val }));
    } else {
      if (key.startsWith("color_")) {
        const actualKey = key.replace("color_", "");
        setColors((prev) => ({ ...prev, [actualKey]: String(val) }));
      } else {
        setParams((prev) => {
          let parsedVal: number | string | boolean;
          if (typeof val === "boolean") {
            parsedVal = val;
          } else if (typeof val === "number") {
            parsedVal = val;
          } else {
            const num = Number(val);
            parsedVal = isNaN(num) ? val : num;
          }
          return {
            ...prev,
            [key]: parsedVal,
          };
        });
      }
    }
  };

  const handleOpenColorPicker = (key: string) => {
    setActiveColorPicker(key);
    if (hiddenColorInputRef.current) {
      hiddenColorInputRef.current.value =
        plotsMeta[key]?.color || colors[key] || "#2962ff";
      hiddenColorInputRef.current.click();
    }
  };

  const handleColorPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newColor = e.target.value;
    if (!activeColorPicker) return;

    if (plotsMeta[activeColorPicker]) {
      setPlotsMeta((prev) => ({
        ...prev,
        [activeColorPicker]: {
          ...prev[activeColorPicker],
          color: newColor,
        },
      }));
    }

    if (colors[activeColorPicker]) {
      setColors((prev) => ({ ...prev, [activeColorPicker]: newColor }));
    }

    if (inputOverrides[activeColorPicker] !== undefined) {
      setInputOverrides((prev) => ({ ...prev, [activeColorPicker]: newColor }));
    }
  };

  const handleSelectLineWidth = (key: string, width: number) => {
    setPlotsMeta((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return {
        ...prev,
        [key]: { ...cur, lineWidth: width },
      };
    });
    setOpenStylePopover(null);
  };

  const handleTogglePlotStyle = (key: string) => {
    setPlotsMeta((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      const nextStyle =
        cur.lineStyle === "solid"
          ? "dashed"
          : cur.lineStyle === "dashed"
          ? "dotted"
          : "solid";
      return {
        ...prev,
        [key]: { ...cur, lineStyle: nextStyle },
      };
    });
  };

  const handleTogglePlotType = (key: string) => {
    setPlotsMeta((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      const nextType =
        cur.plotType === "line"
          ? "histogram"
          : cur.plotType === "histogram"
          ? "step"
          : "line";
      return {
        ...prev,
        [key]: { ...cur, plotType: nextType },
      };
    });
  };

  // Reset to Defaults
  const handleResetDefaults = () => {
    if (def) {
      setParams({ ...def.params });
      setColors({ ...def.colors });
    }
    if (indicator.inputDefs) {
      const defaults: Record<string, number | boolean | string> = {};
      indicator.inputDefs.forEach((d) => {
        defaults[d.id] = d.defval;
      });
      setInputOverrides(defaults);
    }
    setPrecision("Default");
    setVisibilityRules(DEFAULT_VISIBILITY);
    setDefaultsMenuOpen(false);
  };

  // Save changes
  const handleSave = () => {
    let updated: ActiveIndicator = {
      ...indicator,
      params,
      colors,
      precision,
      visibilityRules,
      markerStyles: hasSignalMarkers ? markersMeta : indicator.markerStyles,
      showPaneLabels,
      labelsOnPriceScale,
      valuesInStatusLine,
      inputsInStatusLine,
    };

    // If Pine Script, recalculate plots with input overrides
    if (isPineCustom && indicator.pineScript && candles.length > 0) {
      try {
        const res = executePineScript(indicator.pineScript, candles, {
          timeframe: interval ?? "1h",
          inputOverrides,
        });

        if (res.success) {
          const updatedPlots = res.plots.map((p) => {
            const key = p.id || p.title;
            const meta = plotsMeta[key];
            return {
              ...p,
              color: meta ? meta.color : p.color,
              lineWidth: meta ? meta.lineWidth : p.lineWidth,
              lineStyle: meta ? meta.lineStyle : p.lineStyle || "solid",
              plotType: meta ? meta.plotType : p.plotType || "line",
              visible: meta?.visible ?? true,
            };
          });

          updated = {
            ...updated,
            name: res.title || indicator.name,
            customPlots: updatedPlots,
            customMarkers: hasSignalMarkers
              ? applyMarkerStyles(res.markers, markersMeta)
              : res.markers,
            customFills: res.fills.map((f) => ({
              ...f,
              color: f.color,
            })),
            customBarColors: res.barColors,
            customBgColors: res.bgColors,
            customHLines: res.hlines,
            customAlerts: mergeAlertEnabledState(res.alerts, indicator.customAlerts),
            inputDefs: res.inputs,
            inputOverrides,
            diagnostics: res.diagnostics,
          };
        }
      } catch {
        /* fallback to draft state */
      }
    } else if (updated.customPlots) {
      // Update existing custom plots with new style metadata
      updated.customPlots = updated.customPlots.map((p) => {
        const key = p.id || p.title;
        const meta = plotsMeta[key];
        return {
          ...p,
          color: meta?.color || p.color,
          lineWidth: meta?.lineWidth || p.lineWidth,
          lineStyle: meta?.lineStyle || "solid",
          plotType: meta?.plotType || "line",
          visible: meta?.visible ?? true,
        };
      });
      if (hasSignalMarkers && updated.customMarkers) {
        updated.customMarkers = applyMarkerStyles(updated.customMarkers, markersMeta);
      }
    }

    onSave(updated);
    onClose();
  };

  return (
    <div
      className="tv-settings-backdrop"
      onClick={() => {
        if (!pinned) onClose();
      }}
    >
      <div
        className="tv-settings-modal"
        onClick={(e) => {
          e.stopPropagation();
          setDefaultsMenuOpen(false);
        }}
      >
        {/* Hidden HTML color picker */}
        <input
          ref={hiddenColorInputRef}
          type="color"
          style={{ position: "absolute", opacity: 0, pointerEvents: "none", width: 0, height: 0 }}
          onChange={handleColorPicked}
        />

        {/* ── Modal Header ────────────────────────────────────────── */}
        <div className="tv-modal-header">
          <div className="tv-modal-title" title={indicator.name}>
            {indicator.name}
          </div>
          <div className="tv-header-actions">
            <button
              type="button"
              className={`tv-icon-btn ${pinned ? "pinned" : ""}`}
              title={pinned ? "Unpin dialog" : "Pin dialog"}
              onClick={() => setPinned((p) => !p)}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="17" x2="12" y2="22" />
                <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17z" />
              </svg>
            </button>
            <button
              type="button"
              className="tv-icon-btn"
              title="Close"
              onClick={onClose}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* ── Modal Tabs ──────────────────────────────────────────── */}
        <div className="tv-modal-tabs">
          <button
            type="button"
            className={`tv-tab-btn ${activeTab === "inputs" ? "active" : ""}`}
            onClick={() => setActiveTab("inputs")}
          >
            Inputs
          </button>
          <button
            type="button"
            className={`tv-tab-btn ${activeTab === "style" ? "active" : ""}`}
            onClick={() => setActiveTab("style")}
          >
            Style
          </button>
          <button
            type="button"
            className={`tv-tab-btn ${activeTab === "visibility" ? "active" : ""}`}
            onClick={() => setActiveTab("visibility")}
          >
            Visibility
          </button>
        </div>

        {/* ── Modal Body Content ──────────────────────────────────── */}
        <div className="tv-modal-body">
          {/* ── TAB 1: INPUTS ── */}
          {activeTab === "inputs" && (
            <div>
              {Object.entries(groupedInputs).map(([grpName, items]) => {
                type GroupItem = (typeof items)[number];
                const renderControl = (item: GroupItem, isInline = false) => {
                  if (item.type === "bool") {
                    const checked = Boolean(item.value);
                    return (
                      <div
                        key={item.key}
                        className={`tv-checkbox-row ${isInline ? "is-inline" : ""}`}
                        onClick={() => handleInputChange(item.key, !checked)}
                      >
                        <div className={`tv-custom-checkbox ${checked ? "checked" : ""}`}>
                          {checked && (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </div>
                        {item.title && <span className="tv-checkbox-text">{item.title}</span>}
                      </div>
                    );
                  }

                  if (item.type === "color") {
                    const colorHex = String(item.value || "#ff9800");
                    return (
                      <div key={item.key} className={`tv-input-row ${isInline ? "is-inline" : ""}`}>
                        {!isInline && item.title && (
                          <span className="tv-input-label">{item.title}</span>
                        )}
                        <button
                          type="button"
                          className="tv-color-box-btn"
                          style={{ backgroundColor: colorHex }}
                          onClick={() => handleOpenColorPicker(item.key)}
                        />
                      </div>
                    );
                  }

                  if (item.type === "timeframe") {
                    return (
                      <div key={item.key} className={`tv-input-row ${isInline ? "is-inline" : ""}`}>
                        {!isInline && item.title && (
                          <span className="tv-input-label">{item.title}</span>
                        )}
                        <select
                          className="tv-select-box"
                          value={String(item.value || "D")}
                          onChange={(e) => handleInputChange(item.key, e.target.value)}
                        >
                          <option value="1">1 minute</option>
                          <option value="5">5 minutes</option>
                          <option value="15">15 minutes</option>
                          <option value="30">30 minutes</option>
                          <option value="45">45 minutes</option>
                          <option value="60">1 hour</option>
                          <option value="120">2 hours</option>
                          <option value="180">3 hours</option>
                          <option value="240">4 hours</option>
                          <option value="D">1 day</option>
                          <option value="W">1 week</option>
                          <option value="M">1 month</option>
                          <option value="3M">3 months</option>
                          <option value="6M">6 months</option>
                          <option value="12M">12 months</option>
                        </select>
                      </div>
                    );
                  }

                  if (item.options && item.options.length > 0) {
                    return (
                      <div key={item.key} className={`tv-input-row ${isInline ? "is-inline" : ""}`}>
                        {!isInline && item.title && (
                          <span className="tv-input-label">{item.title}</span>
                        )}
                        <select
                          className="tv-select-box"
                          value={item.value !== undefined ? String(item.value) : String(item.options[0])}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const val =
                              item.type === "int"
                                ? parseInt(raw, 10) || 0
                                : item.type === "float"
                                ? parseFloat(raw) || 0
                                : raw;
                            handleInputChange(item.key, val);
                          }}
                        >
                          {item.options.map((opt) => (
                            <option key={String(opt)} value={String(opt)}>
                              {String(opt)}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }

                  return (
                    <div key={item.key} className={`tv-input-row ${isInline ? "is-inline" : ""}`}>
                      {!isInline && item.title && (
                        <span className="tv-input-label">{item.title}</span>
                      )}
                      <input
                        type={item.type === "int" || item.type === "float" ? "number" : "text"}
                        className="tv-input-box"
                        value={item.value !== undefined ? String(item.value) : ""}
                        min={item.minval}
                        max={item.maxval}
                        step={item.step || 1}
                        onChange={(e) => {
                          const val =
                            item.type === "int"
                              ? parseInt(e.target.value, 10) || 0
                              : item.type === "float"
                              ? parseFloat(e.target.value) || 0
                              : e.target.value;
                          handleInputChange(item.key, val);
                        }}
                      />
                    </div>
                  );
                };

                const rows: GroupItem[][] = [];
                const inlineRowIndex = new Map<string, number>();
                items.forEach((item) => {
                  if (item.inline) {
                    const existingIdx = inlineRowIndex.get(item.inline);
                    if (existingIdx !== undefined) {
                      rows[existingIdx].push(item);
                      return;
                    }
                    inlineRowIndex.set(item.inline, rows.length);
                  }
                  rows.push([item]);
                });

                return (
                  <div key={grpName} style={{ marginBottom: "16px" }}>
                    <div className="tv-section-header">{grpName}</div>

                    {rows.map((rowItems, rIdx) => {
                      if (rowItems.length === 1) {
                        return renderControl(rowItems[0], false);
                      }
                      const lead = rowItems[0];
                      const rest = rowItems.slice(1);
                      return (
                        <div key={`inline_${grpName}_${rIdx}`} className="tv-inline-input-row">
                          <div className="tv-inline-lead">{renderControl(lead, true)}</div>
                          <div className="tv-inline-controls">
                            {rest.map((item) => renderControl(item, true))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── TAB 2: STYLE ── */}
          {activeTab === "style" && (
            <div>
              {/* Plot Rows */}
              {Object.entries(plotsMeta).map(([plotKey, meta]) => (
                <div key={plotKey} className="tv-style-row">
                  <div
                    className="tv-style-left"
                    onClick={() => {
                      setPlotsMeta((prev) => ({
                        ...prev,
                        [plotKey]: { ...meta, visible: !meta.visible },
                      }));
                    }}
                  >
                    <div className={`tv-custom-checkbox ${meta.visible ? "checked" : ""}`}>
                      {meta.visible && (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </div>
                    <span className="tv-checkbox-text">{meta.title}</span>
                  </div>

                  <div className="tv-style-right">
                    {/* Line preview button with color and thickness popover */}
                    <div className="tv-line-preview-wrap">
                      <button
                        type="button"
                        className={`tv-line-preview-btn ${openStylePopover === plotKey ? "open" : ""}`}
                        title="Line color and thickness"
                        onClick={() =>
                          setOpenStylePopover((prev) => (prev === plotKey ? null : plotKey))
                        }
                      >
                        <svg width="48" height="16" viewBox="0 0 48 16">
                          <line
                            x1="0"
                            y1="8"
                            x2="48"
                            y2="8"
                            stroke={meta.color}
                            strokeWidth={meta.lineWidth * 1.4}
                            strokeDasharray={
                              meta.lineStyle === "dashed"
                                ? "6,3"
                                : meta.lineStyle === "dotted"
                                ? "2,2"
                                : undefined
                            }
                          />
                        </svg>
                      </button>

                      {openStylePopover === plotKey && (
                        <div className="tv-thickness-popover">
                          {[1, 2, 3, 4].map((w) => {
                            const isSelected = meta.lineWidth === w;
                            return (
                              <button
                                key={w}
                                type="button"
                                className={`tv-thickness-option ${isSelected ? "selected" : ""}`}
                                title={`Thickness ${w}px`}
                                onClick={() => handleSelectLineWidth(plotKey, w)}
                              >
                                <svg width="56" height="14" viewBox="0 0 56 14">
                                  <line
                                    x1="2"
                                    y1="7"
                                    x2="54"
                                    y2="7"
                                    stroke={isSelected ? "#ffffff" : "#131722"}
                                    strokeWidth={w * 1.35}
                                    strokeLinecap="round"
                                  />
                                </svg>
                              </button>
                            );
                          })}
                          <div className="tv-thickness-divider" />
                          <button
                            type="button"
                            className="tv-thickness-color-btn"
                            onClick={() => {
                              setOpenStylePopover(null);
                              handleOpenColorPicker(plotKey);
                            }}
                          >
                            <span
                              className="tv-thickness-color-swatch"
                              style={{ background: meta.color }}
                            />
                            <span>Color</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Line Style Toggle */}
                    <button
                      type="button"
                      className="tv-line-style-btn"
                      title={`Line style: ${meta.lineStyle} (click to toggle)`}
                      onClick={() => handleTogglePlotStyle(plotKey)}
                    >
                      {meta.lineStyle === "solid" ? "—" : meta.lineStyle === "dashed" ? "--" : "··"}
                    </button>

                    {/* Plot Type Toggle */}
                    <button
                      type="button"
                      className="tv-plot-type-btn"
                      title={`Plot type: ${meta.plotType} (click to toggle)`}
                      onClick={() => handleTogglePlotType(plotKey)}
                    >
                      {meta.plotType === "line" ? "∿" : meta.plotType === "histogram" ? "∏" : "⎍"}
                    </button>
                  </div>
                </div>
              ))}

              {/* BUY & SELL Signal Markers */}
              {hasSignalMarkers &&
                Object.entries(markersMeta).map(([markerKey, meta]) => (
                  <div key={markerKey} className="tv-style-row">
                    <div
                      className="tv-style-left"
                      onClick={() => {
                        setMarkersMeta((prev) => ({
                          ...prev,
                          [markerKey]: { ...meta, visible: !meta.visible },
                        }));
                      }}
                    >
                      <div className={`tv-custom-checkbox ${meta.visible ? "checked" : ""}`}>
                        {meta.visible && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </div>
                      <span className="tv-checkbox-text">{markerKey}</span>
                    </div>

                    <div className="tv-style-right">
                      {/* Shape icon */}
                      <div
                        style={{
                          width: "36px",
                          height: "32px",
                          border: "1px solid #e0e3eb",
                          borderRadius: "6px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "14px",
                        }}
                      >
                        {markerKey.includes("BUY") ? "⌂" : "⍽"}
                      </div>

                      {/* Location dropdown */}
                      <select
                        className="tv-select-box"
                        value={meta.location}
                        onChange={(e) => {
                          const newLoc = e.target.value;
                          setMarkersMeta((prev) => ({
                            ...prev,
                            [markerKey]: { ...meta, location: newLoc },
                          }));
                        }}
                      >
                        <option value="Below bar">Below bar</option>
                        <option value="Above bar">Above bar</option>
                        <option value="Top">Top</option>
                        <option value="Bottom">Bottom</option>
                      </select>
                    </div>
                  </div>
                ))}

              {/* Graphic Objects */}
              <div className="tv-section-header" style={{ marginTop: "20px" }}>
                GRAPHIC OBJECTS
              </div>
              <div className="tv-style-row">
                <div
                  className="tv-style-left"
                  onClick={() => setShowPaneLabels((v) => !v)}
                >
                  <div className={`tv-custom-checkbox ${showPaneLabels ? "checked" : ""}`}>
                    {showPaneLabels && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Pane labels</span>
                </div>
              </div>

              {/* Output Values */}
              <div className="tv-section-header" style={{ marginTop: "24px" }}>
                OUTPUT VALUES
              </div>
              <div className="tv-input-row">
                <span className="tv-input-label">Precision</span>
                <select
                  className="tv-select-box"
                  value={precision}
                  onChange={(e) => setPrecision(e.target.value)}
                  style={{ width: "120px" }}
                >
                  <option value="Default">Default</option>
                  <option value="0">0</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                  <option value="6">6</option>
                  <option value="7">7</option>
                  <option value="8">8</option>
                </select>
              </div>

              <div className="tv-style-row">
                <div
                  className="tv-style-left"
                  onClick={() => setLabelsOnPriceScale((v) => !v)}
                >
                  <div className={`tv-custom-checkbox ${labelsOnPriceScale ? "checked" : ""}`}>
                    {labelsOnPriceScale && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Labels on price scale</span>
                </div>
              </div>

              <div className="tv-style-row">
                <div
                  className="tv-style-left"
                  onClick={() => setValuesInStatusLine((v) => !v)}
                >
                  <div className={`tv-custom-checkbox ${valuesInStatusLine ? "checked" : ""}`}>
                    {valuesInStatusLine && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Values in status line</span>
                </div>
              </div>

              {/* Input Values */}
              <div className="tv-section-header" style={{ marginTop: "20px" }}>
                INPUT VALUES
              </div>
              <div className="tv-style-row">
                <div
                  className="tv-style-left"
                  onClick={() => setInputsInStatusLine((v) => !v)}
                >
                  <div className={`tv-custom-checkbox ${inputsInStatusLine ? "checked" : ""}`}>
                    {inputsInStatusLine && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Inputs in status line</span>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: VISIBILITY ── */}
          {activeTab === "visibility" && (
            <div>
              {/* Ticks */}
              <div
                className="tv-checkbox-row"
                onClick={() =>
                  setVisibilityRules((prev) => ({ ...prev, ticks: !prev.ticks }))
                }
              >
                <div className={`tv-custom-checkbox ${visibilityRules.ticks ? "checked" : ""}`}>
                  {visibilityRules.ticks && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </div>
                <span className="tv-checkbox-text">Ticks</span>
              </div>

              {/* Seconds */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      seconds: { ...prev.seconds, enabled: !prev.seconds.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.seconds.enabled ? "checked" : ""}`}>
                    {visibilityRules.seconds.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Seconds</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.seconds.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, seconds: { ...p.seconds, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.seconds.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 59;
                      setVisibilityRules((p) => ({ ...p, seconds: { ...p.seconds, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Minutes */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      minutes: { ...prev.minutes, enabled: !prev.minutes.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.minutes.enabled ? "checked" : ""}`}>
                    {visibilityRules.minutes.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Minutes</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.minutes.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, minutes: { ...p.minutes, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.minutes.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 59;
                      setVisibilityRules((p) => ({ ...p, minutes: { ...p.minutes, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Hours */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      hours: { ...prev.hours, enabled: !prev.hours.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.hours.enabled ? "checked" : ""}`}>
                    {visibilityRules.hours.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Hours</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.hours.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, hours: { ...p.hours, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.hours.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 24;
                      setVisibilityRules((p) => ({ ...p, hours: { ...p.hours, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Days */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      days: { ...prev.days, enabled: !prev.days.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.days.enabled ? "checked" : ""}`}>
                    {visibilityRules.days.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Days</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.days.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, days: { ...p.days, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.days.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 366;
                      setVisibilityRules((p) => ({ ...p, days: { ...p.days, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Weeks */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      weeks: { ...prev.weeks, enabled: !prev.weeks.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.weeks.enabled ? "checked" : ""}`}>
                    {visibilityRules.weeks.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Weeks</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.weeks.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, weeks: { ...p.weeks, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.weeks.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 52;
                      setVisibilityRules((p) => ({ ...p, weeks: { ...p.weeks, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Months */}
              <div className="tv-vis-row">
                <div
                  className="tv-vis-left"
                  onClick={() =>
                    setVisibilityRules((prev) => ({
                      ...prev,
                      months: { ...prev.months, enabled: !prev.months.enabled },
                    }))
                  }
                >
                  <div className={`tv-custom-checkbox ${visibilityRules.months.enabled ? "checked" : ""}`}>
                    {visibilityRules.months.enabled && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span className="tv-checkbox-text">Months</span>
                </div>
                <div className="tv-vis-right">
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.months.min}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 1;
                      setVisibilityRules((p) => ({ ...p, months: { ...p.months, min: v } }));
                    }}
                  />
                  <div className="tv-vis-slider-track">
                    <div className="tv-vis-circle-thumb" />
                    <div className="tv-vis-circle-thumb" />
                  </div>
                  <input
                    type="number"
                    className="tv-vis-num-input"
                    value={visibilityRules.months.max}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10) || 12;
                      setVisibilityRules((p) => ({ ...p, months: { ...p.months, max: v } }));
                    }}
                  />
                </div>
              </div>

              {/* Ranges */}
              <div
                className="tv-checkbox-row"
                onClick={() =>
                  setVisibilityRules((prev) => ({ ...prev, ranges: !prev.ranges }))
                }
              >
                <div className={`tv-custom-checkbox ${visibilityRules.ranges ? "checked" : ""}`}>
                  {visibilityRules.ranges && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </div>
                <span className="tv-checkbox-text">Ranges</span>
              </div>
            </div>
          )}
        </div>

        {/* ── Modal Footer ────────────────────────────────────────── */}
        <div className="tv-modal-footer">
          <div className="tv-defaults-wrapper">
            <button
              type="button"
              className="tv-btn-defaults"
              onClick={(e) => {
                e.stopPropagation();
                setDefaultsMenuOpen((v) => !v);
              }}
            >
              <span>Defaults</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {defaultsMenuOpen && (
              <div className="tv-defaults-menu" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="tv-defaults-menu-item"
                  onClick={handleResetDefaults}
                >
                  Reset settings
                </button>
                <button
                  type="button"
                  className="tv-defaults-menu-item"
                  onClick={() => {
                    setDefaultsMenuOpen(false);
                  }}
                >
                  Save as default
                </button>
                {indicator.pineScript && onOpenInPineEditor && (
                  <button
                    type="button"
                    className="tv-defaults-menu-item"
                    style={{ borderTop: "1px solid #e0e3eb", color: "#2962ff" }}
                    onClick={() => {
                      setDefaultsMenuOpen(false);
                      onClose();
                      onOpenInPineEditor(indicator.pineScript || "", indicator.name);
                    }}
                  >
                    Edit in Pine Editor
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="tv-footer-right">
            <button
              type="button"
              className="tv-btn-cancel"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="tv-btn-ok"
              onClick={handleSave}
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
