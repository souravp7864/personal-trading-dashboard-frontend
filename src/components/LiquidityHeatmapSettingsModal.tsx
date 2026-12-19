import type {
  LiquidityHeatmapResponse,
  LiquidityHeatmapSettings,
} from "../services/liquidityHeatmapApi";

interface LiquidityHeatmapSettingsModalProps {
  open: boolean;
  settings: LiquidityHeatmapSettings;
  latestData: LiquidityHeatmapResponse | null;
  onChange: (patch: Partial<LiquidityHeatmapSettings>) => void;
  onClose: () => void;
}

const PALETTE_SWATCHES: Record<LiquidityHeatmapSettings["palette"], string[]> = {
  aurora: ["#3b1d7a", "#14b8a6", "#facc15"],
  lava: ["#7f1d1d", "#dc2626", "#fef08a"],
  afterglow: ["#312e81", "#c026d3", "#fbbf24"],
  ink: ["#1f2937", "#6b7280", "#f3f4f6"],
  cool: ["#1e3a8a", "#2563eb", "#67e8f9"],
  deep_sea: ["#0f766e", "#14b8a6", "#99f6e4"],
  grayscale: ["#27272a", "#71717a", "#fafafa"],
  viridis: ["#440154", "#21918c", "#fde725"],
  ocean: ["#1e3a8a", "#0284c7", "#86efac"],
  spectrum: ["#5b21b6", "#22c55e", "#ef4444"],
};

const PALETTE_LABELS: { id: LiquidityHeatmapSettings["palette"]; label: string }[] = [
  { id: "aurora", label: "Aurora" },
  { id: "lava", label: "Lava" },
  { id: "afterglow", label: "Afterglow" },
  { id: "ink", label: "Ink" },
  { id: "cool", label: "Cool" },
  { id: "deep_sea", label: "Deep Sea" },
  { id: "grayscale", label: "Grayscale" },
  { id: "viridis", label: "Viridis" },
  { id: "ocean", label: "Ocean" },
  { id: "spectrum", label: "Spectrum" },
];

function fmtVal(val: number, unit: "coin" | "usd"): string {
  if (!Number.isFinite(val) || val <= 0) return unit === "usd" ? "$0" : "0";
  if (unit === "usd") {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
    if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
    return `$${val.toFixed(0)}`;
  }
  if (val >= 1_000) return `${(val / 1_000).toFixed(2)}K`;
  return val.toFixed(2);
}

export default function LiquidityHeatmapSettingsModal({
  open,
  settings,
  latestData,
  onChange,
  onClose,
}: LiquidityHeatmapSettingsModalProps) {
  if (!open) return null;

  const dataMax = latestData?.maxCellQty ?? 0;
  const effectiveCeiling = settings.ceiling > 0 ? settings.ceiling : dataMax;
  const baseAsset = ((settings.symbol || latestData?.symbol || "BTCUSDT").replace(/(USDT|USDC|BUSD|FDUSD|USD)$/i, "")) || "COIN";
  const unitSuffix = settings.unit === "usd" ? "" : ` ${baseAsset}`;

  const applySensitivity = (preset: "high" | "medium" | "low") => {
    const intensity = preset === "high" ? 2.1 : preset === "low" ? 0.8 : 1.2;
    const ceiling =
      dataMax > 0
        ? Number((dataMax * (preset === "high" ? 0.45 : preset === "low" ? 1.0 : 0.7)).toFixed(2))
        : 0;
    onChange({ sensitivity: preset, intensity, ceiling });
  };

  return (
    <div className="cg-liq-overlay" onClick={onClose}>
      <div
        className="cg-liq-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cg-liq-header">
          <h3>Liquidity Heatmap</h3>
          <button type="button" className="cg-liq-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="cg-liq-body">
          {latestData?.providerStatus && (
            <div
              className={`cg-provider-pill ${
                latestData.providerStatus.activeSource === "coinglass_v4" ? "cg" : "bn"
              }`}
            >
              <strong>
                {latestData.providerStatus.activeSource === "coinglass_v4"
                  ? "CoinGlass V4"
                  : "Live Order Book"}
              </strong>
              <span>{latestData.providerStatus.note}</span>
            </div>
          )}

          {/* Exchanges */}
          <div className="cg-row">
            <span className="cg-label">Exchanges</span>
            <div className="cg-seg">
              <button
                type="button"
                className={settings.exchangeMode === "single" ? "active" : ""}
                onClick={() => onChange({ exchangeMode: "single" })}
              >
                Single
              </button>
              <button
                type="button"
                className={settings.exchangeMode === "aggregated" ? "active" : ""}
                onClick={() => onChange({ exchangeMode: "aggregated" })}
              >
                Aggregated
              </button>
            </div>
          </div>

          {/* Unit */}
          <div className="cg-row">
            <span className="cg-label">Unit</span>
            <div className="cg-seg">
              <button
                type="button"
                className={settings.unit === "usd" ? "active" : ""}
                onClick={() => onChange({ unit: "usd" })}
              >
                USD
              </button>
              <button
                type="button"
                className={settings.unit === "coin" ? "active" : ""}
                onClick={() => onChange({ unit: "coin" })}
              >
                COIN
              </button>
            </div>
          </div>

          {/* Appearance */}
          <div className="cg-row">
            <span className="cg-label">Appearance</span>
            <div className="cg-palette-select-wrap">
              <span className="cg-palette-dots">
                {PALETTE_SWATCHES[settings.palette].map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
                <select
                className="cg-select"
                value={settings.palette}
                onChange={(e) =>
                  onChange({
                    palette: e.target.value as LiquidityHeatmapSettings["palette"],
                  })
                }
              >
                {PALETTE_LABELS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="cg-divider" />

          {/* Sensitivity */}
          <div className="cg-section-head">
            <span>Sensitivity</span>
            <button
              type="button"
              className="cg-reset-btn"
              onClick={() =>
                onChange({
                  sensitivity: "medium",
                  intensity: 1.2,
                  minThreshold: 0,
                  ceiling: 0,
                })
              }
            >
              Reset
            </button>
          </div>

          <div className="cg-hist-bar">
            {Array.from({ length: 24 }).map((_, i) => {
              const h = Math.max(12, Math.round(95 * Math.pow(0.86, i)));
              return <span key={i} style={{ height: `${h}%` }} />;
            })}
          </div>
          {dataMax > 0 && (
            <div className="cg-range-pair">
              <input
                type="range"
                min={0}
                max={dataMax}
                step={Math.max(0.01, Number((dataMax / 200).toFixed(4)))}
                value={Math.min(settings.minThreshold, dataMax)}
                onChange={(e) =>
                  onChange({
                    minThreshold: Number(e.target.value),
                    sensitivity: "custom",
                  })
                }
                title="Threshold"
              />
              <input
                type="range"
                min={0}
                max={dataMax}
                step={Math.max(0.01, Number((dataMax / 200).toFixed(4)))}
                value={settings.ceiling > 0 ? Math.min(settings.ceiling, dataMax) : dataMax}
                onChange={(e) =>
                  onChange({
                    ceiling: Number(e.target.value),
                    sensitivity: "custom",
                  })
                }
                title="Ceiling"
              />
            </div>
          )}
          <div className="cg-hist-labels">
            <span>
              {fmtVal(settings.minThreshold, settings.unit)}
              {unitSuffix}
            </span>
            <span>
              {fmtVal(effectiveCeiling, settings.unit)}
              {unitSuffix}
            </span>
          </div>

          <div className="cg-seg full">
            <button
              type="button"
              className={settings.sensitivity === "high" ? "active" : ""}
              onClick={() => applySensitivity("high")}
            >
              High
            </button>
            <button
              type="button"
              className={settings.sensitivity === "medium" ? "active" : ""}
              onClick={() => applySensitivity("medium")}
            >
              Medium
            </button>
            <button
              type="button"
              className={settings.sensitivity === "low" ? "active" : ""}
              onClick={() => applySensitivity("low")}
            >
              Low
            </button>
          </div>

          <div className="cg-divider" />

          {/* Intensity */}
          <div className="cg-section-head">
            <span>Intensity</span>
          </div>
          <div className="cg-grid-2">
            <label className="cg-field">
              <span>Threshold</span>
              <input
                type="number"
                min="0"
                value={settings.minThreshold}
                onChange={(e) =>
                  onChange({
                    minThreshold: Math.max(0, Number(e.target.value) || 0),
                    sensitivity: "custom",
                  })
                }
              />
            </label>
            <label className="cg-field">
              <span>Ceiling (0 = Auto)</span>
              <input
                type="number"
                min="0"
                value={settings.ceiling}
                onChange={(e) =>
                  onChange({
                    ceiling: Math.max(0, Number(e.target.value) || 0),
                    sensitivity: "custom",
                  })
                }
              />
            </label>
            <div className="cg-field readonly">
              <span>Data minimum</span>
              <div className="cg-readout">
                0{unitSuffix}
              </div>
            </div>
            <div className="cg-field readonly">
              <span>Data maximum</span>
              <div className="cg-readout">
                {fmtVal(dataMax, settings.unit)}
                {unitSuffix}
              </div>
            </div>
          </div>

          {/* Screen range only */}
          <div className="cg-row toggle-row">
            <div>
              <div className="cg-label">Screen range only</div>
              <div className="cg-hint">
                Largest value follows current visible zoom &amp; scroll
              </div>
            </div>
            <input
              type="checkbox"
              className="cg-switch"
              checked={settings.screenRangeOnly}
              onChange={(e) => onChange({ screenRangeOnly: e.target.checked })}
            />
          </div>

          <div className="cg-divider" />

          {/* Show */}
          <div className="cg-section-head">
            <span>Show</span>
          </div>
          <div className="cg-seg full">
            <button
              type="button"
              className={settings.showMode === "heatmap" ? "active" : ""}
              onClick={() => onChange({ showMode: "heatmap" })}
            >
              Heatmap
            </button>
            <button
              type="button"
              className={settings.showMode === "profile" ? "active" : ""}
              onClick={() => onChange({ showMode: "profile" })}
            >
              Profile
            </button>
            <button
              type="button"
              className={settings.showMode === "both" ? "active" : ""}
              onClick={() => onChange({ showMode: "both" })}
            >
              Both
            </button>
          </div>

          {/* Style */}
          <div className="cg-section-head">
            <span>Style</span>
          </div>
          <div className="cg-seg full">
            <button
              type="button"
              className={settings.style === "classic" ? "active" : ""}
              onClick={() => onChange({ style: "classic" })}
            >
              Classic
            </button>
            <button
              type="button"
              className={settings.style === "smooth" ? "active" : ""}
              onClick={() => onChange({ style: "smooth" })}
            >
              Smooth
            </button>
          </div>

          {/* Display options */}
          <div className="cg-section-head">
            <span>Display options</span>
          </div>
          <div className="cg-seg full">
            <button
              type="button"
              className={settings.displayMode === "values" ? "active" : ""}
              onClick={() => onChange({ displayMode: "values" })}
            >
              Values
            </button>
            <button
              type="button"
              className={settings.displayMode === "cell_values" ? "active" : ""}
              onClick={() => onChange({ displayMode: "cell_values" })}
            >
              Cell values
            </button>
            <button
              type="button"
              className={settings.displayMode === "magnifier" ? "active" : ""}
              onClick={() => onChange({ displayMode: "magnifier" })}
            >
              Magnifier
            </button>
          </div>

          {/* Magnifier size */}
          <div className="cg-section-head">
            <span>Magnifier size</span>
          </div>
          <div className="cg-seg full">
            <button
              type="button"
              className={settings.magnifierSize === "small" ? "active" : ""}
              onClick={() => onChange({ magnifierSize: "small" })}
            >
              Small
            </button>
            <button
              type="button"
              className={settings.magnifierSize === "medium" ? "active" : ""}
              onClick={() => onChange({ magnifierSize: "medium" })}
            >
              Medium
            </button>
            <button
              type="button"
              className={settings.magnifierSize === "large" ? "active" : ""}
              onClick={() => onChange({ magnifierSize: "large" })}
            >
              Large
            </button>
            <button
              type="button"
              className={settings.magnifierSize === "xl" ? "active" : ""}
              onClick={() => onChange({ magnifierSize: "xl" })}
            >
              XL
            </button>
          </div>

          <div className="cg-divider" />

          {/* Data Source & Visibility */}
          <div className="cg-section-head">
            <span>Data Source &amp; Filters</span>
          </div>
          <div className="cg-grid-2">
            <label className="cg-field">
              <span>Trading Pair (blank = Chart)</span>
              <input
                type="text"
                value={settings.symbol}
                placeholder="Auto"
                onChange={(e) => onChange({ symbol: e.target.value.toUpperCase() })}
              />
            </label>
            <label className="cg-field">
              <span>Market Type</span>
              <select
                value={settings.marketType}
                onChange={(e) =>
                  onChange({
                    marketType: e.target.value === "spot" ? "spot" : "futures",
                  })
                }
              >
                <option value="futures">Futures</option>
                <option value="spot">Spot</option>
              </select>
            </label>
            <label className="cg-field">
              <span>Price Step (0 = Auto)</span>
              <input
                type="number"
                min="0"
                value={settings.priceStep}
                onChange={(e) => onChange({ priceStep: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="cg-field">
              <span>Lookback (Hours)</span>
              <input
                type="number"
                min="1"
                max="168"
                value={settings.lookbackHours}
                onChange={(e) =>
                  onChange({ lookbackHours: Math.min(168, Math.max(1, Number(e.target.value) || 24)) })
                }
              />
            </label>
          </div>

          <div className="cg-row">
            <span className="cg-label">Opacity ({Math.round(settings.opacity * 100)}%)</span>
            <input
              type="range"
              min="0.15"
              max="1"
              step="0.05"
              value={settings.opacity}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
            />
          </div>

          <div className="cg-checks">
            <label>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onChange({ enabled: e.target.checked })}
              />
              Enabled
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showBids}
                onChange={(e) => onChange({ showBids: e.target.checked })}
              />
              Bids
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showAsks}
                onChange={(e) => onChange({ showAsks: e.target.checked })}
              />
              Asks
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.showWalls}
                onChange={(e) => onChange({ showWalls: e.target.checked })}
              />
              Walls
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
