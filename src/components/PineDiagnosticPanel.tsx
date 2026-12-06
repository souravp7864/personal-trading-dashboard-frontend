import type { PineDiagnosticInfo } from "../features/pine/pineEngine";

interface PineDiagnosticPanelProps {
  diagnostics: PineDiagnosticInfo;
}

export default function PineDiagnosticPanel({ diagnostics }: PineDiagnosticPanelProps) {
  const {
    version,
    timeframe,
    ema100Val,
    ema200Val,
    volSmaVal,
    currentClose,
    currentOpen,
    currentHigh,
    currentLow,
    currentVolume,
    prevHigh,
    prevLow,
    prevVolume,
    totalBuySignals,
    totalSellSignals,
    conditions,
  } = diagnostics;

  const fmt = (n: number | undefined, d = 2) =>
    n !== undefined && !isNaN(n) ? n.toFixed(d) : "N/A";

  return (
    <div className="pine-diag-panel">
      {/* Header */}
      <div className="pine-diag-header">
        <span className="pine-diag-title">🔬 Diagnostic Panel</span>
        <span className="pine-diag-version">Pine Script™ v{version} · TF: {timeframe}m</span>
      </div>

      {/* Signals summary */}
      <div className="pine-diag-signals">
        <div className="pine-diag-signal buy">
          <span className="pine-diag-signal-icon">▲</span>
          <span className="pine-diag-signal-label">BUY Signals</span>
          <span className="pine-diag-signal-count">{totalBuySignals}</span>
        </div>
        <div className="pine-diag-signal sell">
          <span className="pine-diag-signal-icon">▼</span>
          <span className="pine-diag-signal-label">SELL Signals</span>
          <span className="pine-diag-signal-count">{totalSellSignals}</span>
        </div>
      </div>

      {/* Indicator values */}
      <div className="pine-diag-section">
        <div className="pine-diag-section-title">Indicator Values (Latest Bar)</div>
        <table className="pine-diag-table">
          <tbody>
            <tr>
              <td className="pine-diag-key">EMA 100</td>
              <td className="pine-diag-val">{fmt(ema100Val)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">EMA 200</td>
              <td className="pine-diag-val">{fmt(ema200Val)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Volume SMA 13</td>
              <td className="pine-diag-val">{fmt(volSmaVal, 0)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Close</td>
              <td className="pine-diag-val">{fmt(currentClose)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Open</td>
              <td className="pine-diag-val">{fmt(currentOpen)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">High</td>
              <td className="pine-diag-val">{fmt(currentHigh)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Low</td>
              <td className="pine-diag-val">{fmt(currentLow)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Volume</td>
              <td className="pine-diag-val">{fmt(currentVolume, 0)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Prev High</td>
              <td className="pine-diag-val">{fmt(prevHigh)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Prev Low</td>
              <td className="pine-diag-val">{fmt(prevLow)}</td>
            </tr>
            <tr>
              <td className="pine-diag-key">Prev Volume</td>
              <td className="pine-diag-val">{fmt(prevVolume, 0)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Conditions */}
      <div className="pine-diag-section">
        <div className="pine-diag-section-title">Conditions</div>
        <table className="pine-diag-table">
          <tbody>
            {conditions.map((cond, i) => (
              <tr key={i}>
                <td className="pine-diag-key">{cond.name}</td>
                <td className="pine-diag-badge">
                  <span className={`pine-diag-bool ${cond.value ? "true" : "false"}`}>
                    {cond.value ? "TRUE" : "FALSE"}
                  </span>
                </td>
                {cond.details && (
                  <td className="pine-diag-details">{cond.details}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
