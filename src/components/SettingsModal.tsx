import { useState, useCallback, useEffect } from "react";
import {
  type ChartSettings,
  DEFAULT_SETTINGS,
  DEFAULT_SETTINGS_TEMPLATE_KEY,
  loadDefaultSettingsTemplate,
} from "../types/settings";
import type { ActiveIndicator } from "../types/chart";
import {
  fetchTelegramConfig,
  updateTelegramConfig,
  testTelegramConnection,
  sendTestTelegramMessage,
  fetchNotificationHistory,
  retryNotification,
  type SanitizedTelegramConfig,
  type NotificationHistoryItem,
} from "../services/telegramApi";

/* ── Sub-components ───────────────────────────────────────────────── */

function ColorPair({
  upColor,
  downColor,
  onUpChange,
  onDownChange,
}: {
  upColor: string;
  downColor: string;
  onUpChange: (c: string) => void;
  onDownChange: (c: string) => void;
}) {
  return (
    <div className="settings-color-pair">
      <label className="color-swatch-label">
        <input
          type="color"
          value={upColor}
          onChange={(e) => onUpChange(e.target.value)}
          className="color-swatch-input"
        />
        <span className="color-swatch" style={{ background: upColor }} />
      </label>
      <label className="color-swatch-label">
        <input
          type="color"
          value={downColor}
          onChange={(e) => onDownChange(e.target.value)}
          className="color-swatch-input"
        />
        <span className="color-swatch" style={{ background: downColor }} />
      </label>
    </div>
  );
}

function SettingsCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label className="settings-checkbox-row">
      <span
        className={`settings-checkbox ${checked ? "checked" : ""}`}
        onClick={() => onChange(!checked)}
      >
        {checked && (
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            stroke="#fff"
            strokeWidth="2.5"
          >
            <polyline points="2 6 5 9 10 3" />
          </svg>
        )}
      </span>
      {label && <span className="settings-checkbox-label">{label}</span>}
    </label>
  );
}

function ColorRow({
  label,
  color,
  onChange,
}: {
  label: string;
  color: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="settings-row">
      <span className="settings-row-label">{label}</span>
      <label className="color-swatch-label">
        <input
          type="color"
          value={color}
          onChange={(e) => onChange(e.target.value)}
          className="color-swatch-input"
        />
        <span className="color-swatch" style={{ background: color }} />
      </label>
    </div>
  );
}

const TIMEZONES = [
  { value: "UTC", label: "(UTC+0:00) UTC" },
  { value: "Europe/London", label: "(UTC+0:00) London" },
  { value: "Europe/Paris", label: "(UTC+1:00) Paris" },
  { value: "Europe/Moscow", label: "(UTC+3:00) Moscow" },
  { value: "Asia/Dubai", label: "(UTC+4:00) Dubai" },
  { value: "Asia/Kolkata", label: "(UTC+5:30) Kolkata" },
  { value: "Asia/Bangkok", label: "(UTC+7:00) Bangkok" },
  { value: "Asia/Shanghai", label: "(UTC+8:00) Shanghai" },
  { value: "Asia/Tokyo", label: "(UTC+9:00) Tokyo" },
  { value: "Australia/Sydney", label: "(UTC+11:00) Sydney" },
  { value: "America/New_York", label: "(UTC-5:00) New York" },
  { value: "America/Chicago", label: "(UTC-6:00) Chicago" },
  { value: "America/Denver", label: "(UTC-7:00) Denver" },
  { value: "America/Los_Angeles", label: "(UTC-8:00) Los Angeles" },
  { value: "America/Sao_Paulo", label: "(UTC-3:00) São Paulo" },
];

const PRECISION_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "0", label: "0 — 1" },
  { value: "1", label: "1 — 1.0" },
  { value: "2", label: "2 — 1.00" },
  { value: "3", label: "3 — 1.000" },
  { value: "4", label: "4 — 1.0000" },
  { value: "5", label: "5 — 1.00000" },
  { value: "6", label: "6 — 1.000000" },
  { value: "7", label: "7 — 1.0000000" },
  { value: "8", label: "8 — 1.00000000" },
];

/* ── Section panels ──────────────────────────────────────────────── */

function SymbolPanel({
  s,
  update,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
}) {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">CANDLES</div>

      <div className="settings-row">
        <SettingsCheckbox
          checked={s.colorBarsOnPrevClose}
          onChange={(v) => update("colorBarsOnPrevClose", v)}
          label="Color bars based on previous close"
        />
      </div>

      {/* Body */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.bodyEnabled}
          onChange={(v) => update("bodyEnabled", v)}
        />
        <span className="settings-row-label">Body</span>
        <ColorPair
          upColor={s.bodyUpColor}
          downColor={s.bodyDownColor}
          onUpChange={(c) => update("bodyUpColor", c)}
          onDownChange={(c) => update("bodyDownColor", c)}
        />
      </div>

      {/* Borders */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.bordersEnabled}
          onChange={(v) => update("bordersEnabled", v)}
        />
        <span className="settings-row-label">Borders</span>
        <ColorPair
          upColor={s.bordersUpColor}
          downColor={s.bordersDownColor}
          onUpChange={(c) => update("bordersUpColor", c)}
          onDownChange={(c) => update("bordersDownColor", c)}
        />
      </div>

      {/* Wick */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.wickEnabled}
          onChange={(v) => update("wickEnabled", v)}
        />
        <span className="settings-row-label">Wick</span>
        <ColorPair
          upColor={s.wickUpColor}
          downColor={s.wickDownColor}
          onUpChange={(c) => update("wickUpColor", c)}
          onDownChange={(c) => update("wickDownColor", c)}
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">DATA MODIFICATION</div>

      <div className="settings-row">
        <SettingsCheckbox
          checked={s.adjustForDividends}
          onChange={(v) => update("adjustForDividends", v)}
          label="Adjust data for dividends"
        />
        <span
          className="settings-help-icon"
          title="Adjusts historical data to account for dividend distributions"
        >
          ?
        </span>
      </div>

      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Precision</span>
        <select
          className="settings-select"
          value={s.precision}
          onChange={(e) =>
            update("precision", e.target.value as ChartSettings["precision"])
          }
        >
          {PRECISION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Timezone</span>
        <select
          className="settings-select"
          value={s.timezone}
          onChange={(e) => update("timezone", e.target.value)}
        >
          {TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function StatusLinePanel({
  s,
  update,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
}) {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">STATUS LINE</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showStatusLine}
          onChange={(v) => update("showStatusLine", v)}
          label="Show status line"
        />
      </div>
      <div className="settings-section-gap" />
      <div className="settings-section-label">DISPLAYED VALUES</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showOHLC}
          onChange={(v) => update("showOHLC", v)}
          label="OHLC values"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showVolume}
          onChange={(v) => update("showVolume", v)}
          label="Volume"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showChangePercent}
          onChange={(v) => update("showChangePercent", v)}
          label="Change %"
        />
      </div>
    </div>
  );
}

function ScalesPanel({
  s,
  update,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
}) {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">PRICE SCALE</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.rightPriceScale}
          onChange={(v) => update("rightPriceScale", v)}
          label="Right price scale"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.leftPriceScale}
          onChange={(v) => update("leftPriceScale", v)}
          label="Left price scale"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.logScale}
          onChange={(v) => update("logScale", v)}
          label="Logarithmic scale"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.percentageScale}
          onChange={(v) => update("percentageScale", v)}
          label="Percentage scale"
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">SCALE MARGINS</div>
      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Top margin (%)</span>
        <input
          type="number"
          min={0}
          max={50}
          className="settings-number-input"
          value={s.scaleMarginTop}
          onChange={(e) => update("scaleMarginTop", Number(e.target.value))}
        />
      </div>
      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Bottom margin (%)</span>
        <input
          type="number"
          min={0}
          max={50}
          className="settings-number-input"
          value={s.scaleMarginBottom}
          onChange={(e) => update("scaleMarginBottom", Number(e.target.value))}
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">LINES</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showBidAsk}
          onChange={(v) => update("showBidAsk", v)}
          label="Bid/Ask lines"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showHighLow}
          onChange={(v) => update("showHighLow", v)}
          label="High/Low labels"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showPrevClose}
          onChange={(v) => update("showPrevClose", v)}
          label="Previous close line"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showCountdownToBarClose}
          onChange={(v) => update("showCountdownToBarClose", v)}
          label="Countdown to bar close"
        />
      </div>
    </div>
  );
}

function CanvasPanel({
  s,
  update,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
}) {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">APPEARANCE</div>
      <ColorRow
        label="Background"
        color={s.backgroundColor}
        onChange={(c) => update("backgroundColor", c)}
      />
      <ColorRow
        label="Grid lines"
        color={s.gridLinesColor}
        onChange={(c) => update("gridLinesColor", c)}
      />
      <ColorRow
        label="Crosshair"
        color={s.crosshairColor}
        onChange={(c) => update("crosshairColor", c)}
      />
      <ColorRow
        label="Text"
        color={s.textColor}
        onChange={(c) => update("textColor", c)}
      />

      <div className="settings-section-gap" />
      <div className="settings-section-label">DISPLAY</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showGridLines}
          onChange={(v) => update("showGridLines", v)}
          label="Show grid lines"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showCrosshair}
          onChange={(v) => update("showCrosshair", v)}
          label="Show crosshair"
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">WATERMARK</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showWatermark}
          onChange={(v) => update("showWatermark", v)}
          label="Show watermark"
        />
      </div>
      {s.showWatermark && (
        <div className="settings-row settings-row-labeled">
          <span className="settings-row-label">Watermark text</span>
          <input
            type="text"
            className="settings-text-input"
            value={s.watermarkText}
            onChange={(e) => update("watermarkText", e.target.value)}
          />
        </div>
      )}
    </div>
  );
}

function TradingPanel() {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">TRADING</div>
      <p className="settings-info-text">
        Trading panel settings — connect a broker to configure order placement,
        position display, and P&amp;L tracking on the chart.
      </p>
    </div>
  );
}

function AlertsPanel({
  s,
  update,
  indicators = [],
  onToggleAlert,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
  indicators?: ActiveIndicator[];
  onToggleAlert?: (instanceId: string, alertId: string, enabled: boolean) => void;
}) {
  const alertIndicators = indicators.filter(
    (ind) => ind.customAlerts && ind.customAlerts.length > 0
  );

  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">NOTIFICATIONS</div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.alertPopupEnabled}
          onChange={(v) => update("alertPopupEnabled", v)}
          label="Show popup notification"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.alertSoundEnabled}
          onChange={(v) => update("alertSoundEnabled", v)}
          label="Play sound"
        />
      </div>
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.alertEmailEnabled}
          onChange={(v) => update("alertEmailEnabled", v)}
          label="Send email notification"
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">PINE SCRIPT ALERTS</div>
      {alertIndicators.length === 0 ? (
        <div className="settings-info-text">
          No Pine Script alert conditions registered. Use <code>alertcondition()</code> in the Pine Editor to configure automated BUY and SELL alerts.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {alertIndicators.map((ind) => (
            <div key={ind.instanceId} style={{ marginBottom: "12px" }}>
              <div
                style={{
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "#131722",
                  marginBottom: "8px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>📜</span>
                <span>{ind.name}</span>
              </div>
              {ind.customAlerts?.map((alert) => (
                <div key={alert.id} className="settings-alert-card">
                  <div className="settings-alert-card-header">
                    <SettingsCheckbox
                      checked={alert.enabled}
                      onChange={(checked) =>
                        onToggleAlert?.(ind.instanceId, alert.id, checked)
                      }
                      label={alert.title}
                    />
                    <span
                      className={`settings-alert-badge ${
                        alert.triggeredOnLatest ? "active" : ""
                      }`}
                    >
                      {alert.triggeredOnLatest
                        ? "Active on latest bar"
                        : `${alert.triggerTimes.length} trigger(s)`}
                    </span>
                  </div>
                  {alert.message && (
                    <div
                      className="settings-alert-message"
                      title="Alert message template"
                    >
                      {alert.message}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EventsPanel({
  s,
  update,
}: {
  s: ChartSettings;
  update: (k: keyof ChartSettings, v: ChartSettings[keyof ChartSettings]) => void;
}) {
  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">EVENTS</div>

      {/* Ideas */}
      <div className="settings-row settings-row-events">
        <SettingsCheckbox
          checked={s.showIdeas}
          onChange={(v) => update("showIdeas", v)}
          label="Ideas"
        />
        <div className="settings-events-right">
          <select
            className="settings-select"
            value={s.ideasFilter}
            onChange={(e) =>
              update("ideasFilter", e.target.value as ChartSettings["ideasFilter"])
            }
          >
            <option value="all">All ideas</option>
            <option value="followed">Ideas by followed users</option>
            <option value="my">My ideas</option>
          </select>
          <span
            className="settings-help-icon"
            title="Display ideas and trading community analysis on the chart"
          >
            ?
          </span>
        </div>
      </div>

      {/* Session breaks */}
      <div className="settings-row settings-row-events">
        <SettingsCheckbox
          checked={s.sessionBreaksEnabled}
          onChange={(v) => update("sessionBreaksEnabled", v)}
          label="Session breaks"
        />
        <div className="settings-line-config">
          <label className="color-swatch-label">
            <input
              type="color"
              value={s.sessionBreaksColor}
              onChange={(e) => update("sessionBreaksColor", e.target.value)}
              className="color-swatch-input"
            />
            <span
              className="color-swatch"
              style={{ background: s.sessionBreaksColor }}
            />
          </label>
          <select
            className="settings-line-style-select"
            value={s.sessionBreaksLineStyle}
            onChange={(e) =>
              update(
                "sessionBreaksLineStyle",
                e.target.value as "dashed" | "dotted" | "solid"
              )
            }
          >
            <option value="dashed">----</option>
            <option value="dotted">····</option>
            <option value="solid">————</option>
          </select>
        </div>
      </div>

      {/* Economic events */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showEconomicEvents}
          onChange={(v) => update("showEconomicEvents", v)}
          label="Economic events"
        />
      </div>

      {s.showEconomicEvents && (
        <>
          <div className="settings-row-indented">
            <SettingsCheckbox
              checked={s.economicOnlyFuture}
              onChange={(v) => update("economicOnlyFuture", v)}
              label="Only future events"
            />
          </div>

          <div className="settings-row-indented settings-row-events">
            <SettingsCheckbox
              checked={s.economicEventBreaks}
              onChange={(v) => update("economicEventBreaks", v)}
              label="Events breaks"
            />
            <div className="settings-line-config">
              <label className="color-swatch-label">
                <input
                  type="color"
                  value={s.economicEventBreaksColor}
                  onChange={(e) => update("economicEventBreaksColor", e.target.value)}
                  className="color-swatch-input"
                />
                <span
                  className="color-swatch"
                  style={{ background: s.economicEventBreaksColor }}
                />
              </label>
              <select
                className="settings-line-style-select"
                value={s.economicEventBreaksLineStyle}
                onChange={(e) =>
                  update(
                    "economicEventBreaksLineStyle",
                    e.target.value as "dashed" | "dotted" | "solid"
                  )
                }
              >
                <option value="dashed">----</option>
                <option value="dotted">····</option>
                <option value="solid">————</option>
              </select>
            </div>
          </div>
        </>
      )}

      {/* Latest news */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.showLatestNews}
          onChange={(v) => update("showLatestNews", v)}
          label="Latest news"
        />
      </div>

      {/* News notification */}
      <div className="settings-row">
        <SettingsCheckbox
          checked={s.newsNotification}
          onChange={(v) => update("newsNotification", v)}
          label="News notification"
        />
      </div>
    </div>
  );
}

function TelegramPanel() {
  const [config, setConfig] = useState<SanitizedTelegramConfig>({
    hasToken: false,
    tokenPreview: "",
    chatId: "",
    enabled: true,
    buyEnabled: true,
    sellEnabled: true,
  });

  const [inputToken, setInputToken] = useState("");
  const [inputChatId, setInputChatId] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [buyEnabled, setBuyEnabled] = useState(true);
  const [sellEnabled, setSellEnabled] = useState(true);
  const [showToken, setShowToken] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [history, setHistory] = useState<NotificationHistoryItem[]>([]);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchTelegramConfig()
      .then((cfg) => {
        if (!ignore) {
          setConfig(cfg);
          setInputChatId(cfg.chatId || "");
          setEnabled(cfg.enabled);
          setBuyEnabled(cfg.buyEnabled);
          setSellEnabled(cfg.sellEnabled);
        }
      })
      .catch(() => {});

    fetchNotificationHistory()
      .then((hist) => {
        if (!ignore) setHistory(hist);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      setStatusMsg(null);
      const updates: {
        botToken?: string;
        chatId: string;
        enabled: boolean;
        buyEnabled: boolean;
        sellEnabled: boolean;
      } = {
        chatId: inputChatId.trim(),
        enabled,
        buyEnabled,
        sellEnabled,
      };
      if (inputToken.trim()) {
        updates.botToken = inputToken.trim();
      }
      const res = await updateTelegramConfig(updates);
      setConfig(res.config);
      setInputToken("");
      setStatusMsg({ type: "success", text: "Telegram configuration saved securely." });
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Failed to save" });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      setTestingConn(true);
      setStatusMsg(null);
      const res = await testTelegramConnection(inputToken.trim() || undefined);
      if (res.ok && res.bot) {
        setStatusMsg({ type: "success", text: `Connected! Bot: @${res.bot.username}` });
      } else {
        setStatusMsg({ type: "error", text: res.error || "Connection failed" });
      }
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Test failed" });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSendTest = async () => {
    try {
      setSendingTest(true);
      setStatusMsg(null);
      const res = await sendTestTelegramMessage({
        botToken: inputToken.trim() || undefined,
        chatId: inputChatId.trim() || undefined,
      });
      if (res.success) {
        setStatusMsg({ type: "success", text: `Test message sent! Message ID: ${res.messageId}` });
        const hist = await fetchNotificationHistory();
        setHistory(hist);
      } else {
        setStatusMsg({ type: "error", text: res.error || "Failed to send test message" });
      }
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Send failed" });
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetry = async (id: string) => {
    try {
      setRetryingId(id);
      const res = await retryNotification(id);
      if (res.success) {
        setStatusMsg({ type: "success", text: "Retry delivered successfully!" });
        const hist = await fetchNotificationHistory();
        setHistory(hist);
      } else {
        setStatusMsg({ type: "error", text: res.message || "Retry failed" });
      }
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Retry failed" });
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="settings-panel-content">
      <div className="settings-section-label">TELEGRAM NOTIFICATIONS</div>

      {statusMsg && (
        <div
          className={`tg-banner ${statusMsg.type}`}
          style={{ padding: "8px 12px", borderRadius: "4px", fontSize: "11px", marginBottom: "12px" }}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Bot Token */}
      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Bot Token</span>
        <div style={{ display: "flex", gap: "6px", width: "240px" }}>
          <input
            type={showToken ? "text" : "password"}
            className="settings-input"
            placeholder={config.hasToken ? config.tokenPreview : "Token from @BotFather"}
            value={inputToken}
            onChange={(e) => setInputToken(e.target.value)}
            style={{ flex: 1, fontFamily: "monospace", fontSize: "11px" }}
          />
          <button
            type="button"
            className="pine-btn pine-btn-ghost"
            onClick={() => setShowToken((v) => !v)}
            style={{ padding: "0 6px", fontSize: "11px" }}
          >
            {showToken ? "🙈" : "👁️"}
          </button>
        </div>
      </div>

      {/* Chat ID */}
      <div className="settings-row settings-row-labeled">
        <span className="settings-row-label">Chat ID / Channel</span>
        <input
          type="text"
          className="settings-input"
          placeholder="e.g. 123456789 or @channel"
          value={inputChatId}
          onChange={(e) => setInputChatId(e.target.value)}
          style={{ width: "240px", fontFamily: "monospace", fontSize: "11px" }}
        />
      </div>

      <div className="settings-section-gap" />
      <div className="settings-section-label">SIGNAL TOGGLES</div>

      <div className="settings-row">
        <SettingsCheckbox
          checked={enabled}
          onChange={setEnabled}
          label="Enable Telegram notifications (Master)"
        />
      </div>

      <div className="settings-row">
        <SettingsCheckbox
          checked={buyEnabled}
          onChange={setBuyEnabled}
          label="Send BUY Signals 🟢"
        />
      </div>

      <div className="settings-row">
        <SettingsCheckbox
          checked={sellEnabled}
          onChange={setSellEnabled}
          label="Send SELL Signals 🔴"
        />
      </div>

      {/* Action Buttons */}
      <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
        <button
          type="button"
          className="pine-btn pine-btn-ghost"
          onClick={handleTestConnection}
          disabled={testingConn}
          style={{ fontSize: "11px" }}
        >
          {testingConn ? "Testing..." : "Test Bot"}
        </button>
        <button
          type="button"
          className="pine-btn pine-btn-ghost"
          onClick={handleSendTest}
          disabled={sendingTest}
          style={{ fontSize: "11px" }}
        >
          {sendingTest ? "Sending..." : "Send Test"}
        </button>
        <button
          type="button"
          className="pine-btn pine-btn-primary"
          onClick={handleSave}
          disabled={saving}
          style={{ fontSize: "11px" }}
        >
          {saving ? "Saving..." : "Save Config"}
        </button>
      </div>

      {/* Recent History */}
      <div className="settings-section-gap" style={{ margin: "20px 0 10px" }} />
      <div className="settings-section-label">RECENT NOTIFICATION HISTORY ({history.length})</div>

      {history.length === 0 ? (
        <div style={{ fontSize: "11px", color: "#787b86", fontStyle: "italic" }}>
          No notifications recorded yet. Signals will appear here when BUY or SELL triggers fire.
        </div>
      ) : (
        <div style={{ maxHeight: "180px", overflowY: "auto", border: "1px solid #2a2e39", borderRadius: "4px" }}>
          <table className="pine-diag-table" style={{ width: "100%", fontSize: "10px" }}>
            <thead>
              <tr style={{ color: "#787b86", borderBottom: "1px solid #2a2e39" }}>
                <th style={{ padding: "4px 6px" }}>Status</th>
                <th style={{ padding: "4px 6px" }}>Pair</th>
                <th style={{ padding: "4px 6px" }}>Signal</th>
                <th style={{ padding: "4px 6px" }}>Price</th>
                <th style={{ padding: "4px 6px" }}>Time (IST)</th>
                <th style={{ padding: "4px 6px" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 8).map((h) => (
                <tr key={h.id}>
                  <td style={{ padding: "4px 6px" }}>
                    <span
                      style={{
                        color: h.deliveryStatus === "success" ? "#26a69a" : "#ef5350",
                        fontWeight: 700,
                      }}
                    >
                      {h.deliveryStatus.toUpperCase()}
                    </span>
                  </td>
                  <td style={{ padding: "4px 6px" }}>{h.tradingPair}</td>
                  <td style={{ padding: "4px 6px", color: h.signalType === "BUY" ? "#26a69a" : "#ef5350" }}>
                    {h.signalType}
                  </td>
                  <td style={{ padding: "4px 6px", fontFamily: "monospace" }}>{h.signalPrice}</td>
                  <td style={{ padding: "4px 6px" }}>{h.signalTime.split(" ")[1]}</td>
                  <td style={{ padding: "4px 6px" }}>
                    {h.deliveryStatus === "failed" && (
                      <button
                        type="button"
                        className="pine-btn pine-btn-ghost"
                        onClick={() => handleRetry(h.id)}
                        disabled={retryingId === h.id}
                        style={{ fontSize: "9px", padding: "1px 4px" }}
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Sidebar nav items ───────────────────────────────────────────── */

type SidebarSection =
  | "symbol"
  | "status_line"
  | "scales"
  | "canvas"
  | "trading"
  | "alerts"
  | "telegram"
  | "events";

const SIDEBAR_ITEMS: {
  id: SidebarSection;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "symbol",
    label: "Symbol",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
      </svg>
    ),
  },
  {
    id: "status_line",
    label: "Status line",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="18" x2="15" y2="18" />
      </svg>
    ),
  },
  {
    id: "scales",
    label: "Scales and lines",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M3 3v18h18" />
        <path d="M3 12h2M3 6h2M3 18h2" />
      </svg>
    ),
  },
  {
    id: "canvas",
    label: "Canvas",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
  },
  {
    id: "trading",
    label: "Trading",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
        <polyline points="16 7 22 7 22 13" />
      </svg>
    ),
  },
  {
    id: "alerts",
    label: "Alerts",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
  },
  {
    id: "telegram",
    label: "Telegram",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M22 2L11 13" />
        <path d="M22 2l-7 20-4-9-9-4 20-7z" />
      </svg>
    ),
  },
  {
    id: "events",
    label: "Events",
    icon: (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
];

/* ── Modal Dialog ─────────────────────────────────────────────────── */

function SettingsDialogContent({
  settings,
  indicators = [],
  onToggleIndicatorAlert,
  onClose,
  onApply,
}: {
  settings: ChartSettings;
  indicators?: ActiveIndicator[];
  onToggleIndicatorAlert?: (instanceId: string, alertId: string, enabled: boolean) => void;
  onClose: () => void;
  onApply: (settings: ChartSettings) => void;
}) {
  const [activeSection, setActiveSection] = useState<SidebarSection>("symbol");
  const [draft, setDraft] = useState<ChartSettings>(settings);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  const update = useCallback(
    (
      key: keyof ChartSettings,
      value: ChartSettings[keyof ChartSettings]
    ) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const handleOk = () => {
    onApply(draft);
    onClose();
  };

  const handleCancel = () => {
    onClose();
  };

  const handleSetAsDefaultTemplate = () => {
    try {
      localStorage.setItem(DEFAULT_SETTINGS_TEMPLATE_KEY, JSON.stringify(draft));
      onApply(draft);
      setTemplateNotice("Default template saved");
      window.setTimeout(() => setTemplateNotice(null), 2000);
    } catch {
      /* ignore storage errors */
    }
    setTemplateMenuOpen(false);
  };

  const handleApplyDefaultTemplate = () => {
    setDraft(loadDefaultSettingsTemplate());
    setTemplateMenuOpen(false);
  };

  const handleResetFactoryDefaults = () => {
    setDraft(DEFAULT_SETTINGS);
    setTemplateMenuOpen(false);
  };

  const renderPanel = () => {
    switch (activeSection) {
      case "symbol":
        return <SymbolPanel s={draft} update={update} />;
      case "status_line":
        return <StatusLinePanel s={draft} update={update} />;
      case "scales":
        return <ScalesPanel s={draft} update={update} />;
      case "canvas":
        return <CanvasPanel s={draft} update={update} />;
      case "trading":
        return <TradingPanel />;
      case "alerts":
        return (
          <AlertsPanel
            s={draft}
            update={update}
            indicators={indicators}
            onToggleAlert={onToggleIndicatorAlert}
          />
        );
      case "telegram":
        return <TelegramPanel />;
      case "events":
        return <EventsPanel s={draft} update={update} />;
      default:
        return null;
    }
  };

  return (
    <div className="settings-overlay" onClick={handleCancel}>
      <div
        className="settings-modal"
        onClick={(e) => {
          e.stopPropagation();
          setTemplateMenuOpen(false);
        }}
      >
        {/* Header */}
        <div className="settings-header">
          <span className="settings-title">Settings</span>
          <button
            className="settings-close-btn"
            onClick={handleCancel}
            title="Close"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="settings-body">
          {/* Sidebar */}
          <nav className="settings-sidebar">
            {SIDEBAR_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item ${
                  activeSection === item.id ? "active" : ""
                }`}
                onClick={() => setActiveSection(item.id)}
              >
                <span className="settings-nav-icon">{item.icon}</span>
                <span className="settings-nav-label">{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Panel */}
          <div className="settings-panel">{renderPanel()}</div>
        </div>

        {/* Footer */}
        <div className="settings-footer">
          <div className="settings-template-wrapper" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="settings-template-btn"
              onClick={() => setTemplateMenuOpen((v) => !v)}
              title="Chart settings template options"
            >
              Template
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {templateNotice && (
              <span className="settings-template-notice">{templateNotice}</span>
            )}

            {templateMenuOpen && (
              <div className="settings-template-menu">
                <button
                  type="button"
                  className="settings-template-menu-item"
                  onClick={handleSetAsDefaultTemplate}
                >
                  Set as default template
                </button>
                <button
                  type="button"
                  className="settings-template-menu-item"
                  onClick={handleApplyDefaultTemplate}
                >
                  Apply default template
                </button>
                <div className="settings-template-divider" />
                <button
                  type="button"
                  className="settings-template-menu-item"
                  onClick={handleResetFactoryDefaults}
                >
                  Reset to factory defaults
                </button>
              </div>
            )}
          </div>
          <div className="settings-footer-actions">
            <button className="settings-cancel-btn" onClick={handleCancel}>
              Cancel
            </button>
            <button className="settings-ok-btn" onClick={handleOk}>
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  open: boolean;
  settings: ChartSettings;
  indicators?: ActiveIndicator[];
  onToggleIndicatorAlert?: (instanceId: string, alertId: string, enabled: boolean) => void;
  onClose: () => void;
  onApply: (settings: ChartSettings) => void;
}

export default function SettingsModal({
  open,
  settings,
  indicators = [],
  onToggleIndicatorAlert,
  onClose,
  onApply,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <SettingsDialogContent
      settings={settings}
      indicators={indicators}
      onToggleIndicatorAlert={onToggleIndicatorAlert}
      onClose={onClose}
      onApply={onApply}
    />
  );
}
