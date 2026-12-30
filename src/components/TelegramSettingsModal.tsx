import { useState, useEffect, useCallback } from "react";
import {
  fetchTelegramConfig,
  updateTelegramConfig,
  testTelegramConnection,
  sendTestTelegramMessage,
  detectTelegramChats,
  fetchNotificationHistory,
  retryNotification,
  clearNotificationHistory,
  type SanitizedTelegramConfig,
  type NotificationHistoryItem,
  type DetectedChat,
} from "../services/telegramApi";

interface TelegramSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export default function TelegramSettingsModal({ open, onClose }: TelegramSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"settings" | "history">("settings");

  // Config State
  const [config, setConfig] = useState<SanitizedTelegramConfig>({
    botName: "",
    hasToken: false,
    tokenPreview: "",
    chatId: "",
    enabled: true,
    buyEnabled: true,
    sellEnabled: true,
  });

  const [inputBotName, setInputBotName] = useState("");
  const [inputToken, setInputToken] = useState("");
  const [inputChatId, setInputChatId] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [buyEnabled, setBuyEnabled] = useState(true);
  const [sellEnabled, setSellEnabled] = useState(true);
  const [showToken, setShowToken] = useState(false);

  // Status & Feedback
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [detectingChats, setDetectingChats] = useState(false);
  const [detectedChats, setDetectedChats] = useState<DetectedChat[]>([]);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // History State
  const [history, setHistory] = useState<NotificationHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Load config on open
  useEffect(() => {
    if (!open) return;

    let ignore = false;

    fetchTelegramConfig()
      .then((data) => {
        if (!ignore) {
          setConfig(data);
          setInputBotName(data.botName || "");
          setInputChatId(data.chatId || "");
          setEnabled(data.enabled);
          setBuyEnabled(data.buyEnabled);
          setSellEnabled(data.sellEnabled);
        }
      })
      .catch(() => {
        if (!ignore) {
          setStatusMessage({
            type: "error",
            text: "Could not connect to backend Telegram service. Ensure backend is running.",
          });
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    fetchNotificationHistory()
      .then((items) => {
        if (!ignore) setHistory(items);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, [open]);

  const loadHistory = useCallback(async () => {
    try {
      setHistoryLoading(true);
      const items = await fetchNotificationHistory();
      setHistory(items);
    } catch {
      /* silent */
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Handle Save
  const handleSave = async () => {
    try {
      setSaving(true);
      setStatusMessage(null);

      const updates: {
        botName?: string;
        botToken?: string;
        chatId: string;
        enabled: boolean;
        buyEnabled: boolean;
        sellEnabled: boolean;
      } = {
        botName: inputBotName.trim(),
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
      setStatusMessage({
        type: "success",
        text: "Telegram settings saved securely on backend.",
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save settings",
      });
    } finally {
      setSaving(false);
    }
  };

  // Test Connection
  const handleTestConnection = async () => {
    try {
      setTestingConn(true);
      setStatusMessage(null);
      const token = inputToken.trim() || undefined;
      const res = await testTelegramConnection(token);

      if (res.ok && res.bot) {
        if (!inputBotName.trim() && res.bot.username) {
          setInputBotName(`@${res.bot.username}`);
        }
        setStatusMessage({
          type: "success",
          text: `Connection verified! Bot: @${res.bot.username} (${res.bot.firstName})`,
        });
      } else {
        setStatusMessage({
          type: "error",
          text: res.error || "Connection failed. Please check the bot token.",
        });
      }
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to test connection",
      });
    } finally {
      setTestingConn(false);
    }
  };

  // Send Test Message
  const handleSendTestMessage = async () => {
    try {
      setSendingTest(true);
      setStatusMessage(null);
      const token = inputToken.trim() || undefined;
      const chatId = inputChatId.trim() || undefined;

      const res = await sendTestTelegramMessage({ botToken: token, chatId });
      if (res.success) {
        setStatusMessage({
          type: "success",
          text: res.message || `Test message sent successfully! Message ID: ${res.messageId}`,
        });
        loadHistory();
      } else {
        setStatusMessage({
          type: "error",
          text: res.error || "Failed to send test message",
        });
      }
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to send test message",
      });
    } finally {
      setSendingTest(false);
    }
  };

  // Auto-detect chat IDs
  const handleDetectChats = async () => {
    try {
      setDetectingChats(true);
      const token = inputToken.trim() || undefined;
      const chats = await detectTelegramChats(token);
      setDetectedChats(chats);
      if (chats.length === 0) {
        setStatusMessage({
          type: "info",
          text: "No recent messages detected. Send '/start' to your bot on Telegram first, then click Detect again.",
        });
      } else {
        if (!inputChatId.trim() && chats.length === 1) {
          setInputChatId(String(chats[0].id));
        }
        setStatusMessage({
          type: "success",
          text: `Found ${chats.length} chat(s)! Click below to apply your Chat ID.`,
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Could not auto-detect chats.",
      });
    } finally {
      setDetectingChats(false);
    }
  };

  // Retry failed notification
  const handleRetry = async (id: string) => {
    try {
      setRetryingId(id);
      const res = await retryNotification(id);
      if (res.success) {
        setStatusMessage({
          type: "success",
          text: "Notification retried and delivered successfully!",
        });
        loadHistory();
      } else {
        setStatusMessage({
          type: "error",
          text: res.message || "Retry delivery failed",
        });
      }
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Retry failed",
      });
    } finally {
      setRetryingId(null);
    }
  };

  // Clear History
  const handleClearHistory = async () => {
    if (!window.confirm("Clear all notification history records?")) return;
    try {
      await clearNotificationHistory();
      setHistory([]);
      setStatusMessage({
        type: "info",
        text: "Notification history cleared.",
      });
    } catch {
      /* silent */
    }
  };

  if (!open) return null;

  const trimmedChat = inputChatId.trim().toLowerCase();
  const trimmedBot = inputBotName.trim().toLowerCase();
  const isBotSelfChat =
    (trimmedBot.startsWith("@") && trimmedChat === trimmedBot) ||
    (trimmedChat.startsWith("@") && trimmedChat.endsWith("_bot"));

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div
        className="settings-modal telegram-modal"
        style={{ maxWidth: "780px", width: "95%" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="settings-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "18px" }}>✈️</span>
            <span className="settings-title">Telegram Signal Notifications</span>
            <span
              className={`pine-status-pill ${
                config.hasToken && config.chatId && config.enabled ? "success" : "warn"
              }`}
              style={{ fontSize: "11px" }}
            >
              {config.hasToken && config.chatId && config.enabled
                ? "Active"
                : !config.enabled
                ? "Disabled"
                : "Config Needed"}
            </span>
          </div>

          <button className="settings-close-btn" onClick={onClose} title="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: "flex", borderBottom: "1px solid #2a2e39", background: "#171b26" }}>
          <button
            type="button"
            className={`tg-tab-btn ${activeTab === "settings" ? "active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            ⚙️ Bot Settings & Toggles
          </button>
          <button
            type="button"
            className={`tg-tab-btn ${activeTab === "history" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("history");
              loadHistory();
            }}
          >
            📋 Notification History ({history.length})
          </button>
        </div>

        {/* Status Alert Banner */}
        {statusMessage && (
          <div
            className={`tg-banner ${statusMessage.type}`}
            style={{
              padding: "10px 16px",
              fontSize: "12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "14px" }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="settings-body" style={{ minHeight: "440px", maxHeight: "560px", overflowY: "auto" }}>
          {activeTab === "settings" ? (
            <div className="settings-panel-content" style={{ padding: "18px 24px" }}>
              {/* Bot Username self-message notice */}
              {isBotSelfChat && (
                <div
                  style={{
                    background: "rgba(255, 152, 0, 0.12)",
                    border: "1px solid rgba(255, 152, 0, 0.3)",
                    color: "#ffb74d",
                    padding: "10px 14px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    marginBottom: "16px",
                    lineHeight: "1.5",
                  }}
                >
                  <strong>💡 Tip for Chat ID:</strong> <code>@officialproduct_bot</code> is your bot&apos;s own
                  username. In Telegram, bots cannot send messages to themselves. Enter your{" "}
                  <strong>personal user Chat ID</strong> (get it from <code>@userinfobot</code> or click &quot;Detect
                  Chat ID&quot; below), a group chat ID (e.g. <code>-100...</code>), or a public channel username (e.g.{" "}
                  <code>@my_channel</code>) where the bot is added as admin.
                </div>
              )}

              {/* Bot Token Section */}
              <div className="settings-section-label">PERSONAL TELEGRAM BOT CONNECTION</div>

              <div className="settings-row settings-row-labeled" style={{ alignItems: "flex-start", marginBottom: "12px" }}>
                <div style={{ flex: "0 0 160px" }}>
                  <span className="settings-row-label">Bot Name</span>
                  <div style={{ fontSize: "10px", color: "#787b86", marginTop: "2px" }}>Label or @bot username</div>
                </div>

                <div style={{ flex: 1 }}>
                  <input
                    type="text"
                    className="settings-input"
                    placeholder="e.g. My Signal Bot or @my_signal_bot"
                    value={inputBotName}
                    onChange={(e) => setInputBotName(e.target.value)}
                    style={{ width: "100%", fontSize: "12px" }}
                  />
                </div>
              </div>

              <div className="settings-row settings-row-labeled" style={{ alignItems: "flex-start" }}>
                <div style={{ flex: "0 0 160px" }}>
                  <span className="settings-row-label">Bot Token</span>
                  <div style={{ fontSize: "10px", color: "#787b86", marginTop: "2px" }}>From @BotFather</div>
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type={showToken ? "text" : "password"}
                      className="settings-input"
                      placeholder={
                        config.hasToken ? `Current token: ${config.tokenPreview}` : "Enter Bot Token from @BotFather"
                      }
                      value={inputToken}
                      onChange={(e) => setInputToken(e.target.value)}
                      style={{ flex: 1, fontFamily: "monospace", fontSize: "12px" }}
                    />
                    <button
                      type="button"
                      className="pine-btn pine-btn-ghost"
                      onClick={() => setShowToken((v) => !v)}
                      title={showToken ? "Hide token" : "Show token"}
                      style={{ padding: "0 10px" }}
                    >
                      {showToken ? "🙈" : "👁️"}
                    </button>
                  </div>
                  <div style={{ fontSize: "11px", color: "#787b86", marginTop: "4px" }}>
                    🔒 Stored securely on backend. Never exposed in browser storage or client JavaScript.
                  </div>
                </div>
              </div>

              {/* Chat ID Section */}
              <div className="settings-row settings-row-labeled" style={{ alignItems: "flex-start", marginTop: "12px" }}>
                <div style={{ flex: "0 0 160px" }}>
                  <span className="settings-row-label">Chat ID / Channel</span>
                  <div style={{ fontSize: "10px", color: "#787b86", marginTop: "2px" }}>Where alerts are sent</div>
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="text"
                      className="settings-input"
                      placeholder="e.g. 123456789 or @channelname or -1001234567890"
                      value={inputChatId}
                      onChange={(e) => setInputChatId(e.target.value)}
                      style={{ flex: 1, fontFamily: "monospace", fontSize: "12px" }}
                    />
                    <button
                      type="button"
                      className="pine-btn pine-btn-ghost"
                      onClick={handleDetectChats}
                      disabled={detectingChats}
                      title="Auto-detect chat ID from recent bot messages"
                      style={{ whiteSpace: "nowrap", fontSize: "11px" }}
                    >
                      {detectingChats ? "Detecting..." : "🔍 Detect Chat ID"}
                    </button>
                  </div>

                  {/* Discovered chats list */}
                  {detectedChats.length > 0 && (
                    <div
                      style={{
                        marginTop: "8px",
                        background: "#1e222d",
                        border: "1px solid #2a2e39",
                        borderRadius: "4px",
                        padding: "8px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "6px",
                        }}
                      >
                        <span style={{ fontSize: "11px", color: "#787b86" }}>
                          Detected subscribers ({detectedChats.length}) — click to add/remove:
                        </span>
                        <button
                          type="button"
                          className="pine-btn pine-btn-primary"
                          style={{ padding: "2px 8px", fontSize: "10.5px" }}
                          onClick={() => {
                            const existing = inputChatId
                              .split(/[\s,;]+/)
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const merged = Array.from(
                              new Set([...existing, ...detectedChats.map((d) => String(d.id))])
                            );
                            setInputChatId(merged.join(", "));
                            setDetectedChats([]);
                          }}
                        >
                          Add All ({detectedChats.length})
                        </button>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                        {detectedChats.map((c) => {
                          const cid = String(c.id);
                          const currentList = inputChatId
                            .split(/[\s,;]+/)
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const isAdded = currentList.includes(cid);
                          return (
                            <button
                              key={cid}
                              type="button"
                              className="pine-dropdown-item"
                              style={{
                                padding: "4px 8px",
                                borderRadius: "4px",
                                display: "flex",
                                justifyContent: "space-between",
                                fontSize: "11px",
                                border: isAdded ? "1px solid #2962ff" : "1px solid transparent",
                              }}
                              onClick={() => {
                                const next = isAdded
                                  ? currentList.filter((id) => id !== cid)
                                  : [...currentList, cid];
                                setInputChatId(next.join(", "));
                              }}
                            >
                              <span>
                                {isAdded ? "✓ " : "+ "}
                                {c.title || c.firstName || "Chat"} {c.username ? `(@${c.username})` : ""}
                              </span>
                              <span style={{ fontFamily: "monospace", color: "#2962ff" }}>{c.id}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: "11px", color: "#787b86", marginTop: "4px" }}>
                    Supports multiple subscribers separated by commas: <code>123456789, 987654321, @mychannel, -100...</code>
                  </div>
                </div>
              </div>

              {/* Toggles */}
              <div className="settings-section-gap" style={{ margin: "20px 0 12px" }} />
              <div className="settings-section-label">NOTIFICATION TRIGGERS</div>

              <div className="settings-row" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <input
                  type="checkbox"
                  id="tg-enabled"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  style={{ accentColor: "#2962ff", cursor: "pointer", width: "16px", height: "16px" }}
                />
                <label htmlFor="tg-enabled" style={{ cursor: "pointer", fontSize: "13px", color: "#d1d4dc" }}>
                  <strong>Enable Telegram Signal Notifications</strong> (Master Toggle)
                </label>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                  marginTop: "10px",
                  background: "#171b26",
                  padding: "12px",
                  borderRadius: "6px",
                  border: "1px solid #2a2e39",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <input
                    type="checkbox"
                    id="tg-buy"
                    checked={buyEnabled}
                    onChange={(e) => setBuyEnabled(e.target.checked)}
                    disabled={!enabled}
                    style={{ accentColor: "#26a69a", cursor: "pointer", width: "16px", height: "16px" }}
                  />
                  <label htmlFor="tg-buy" style={{ cursor: "pointer", fontSize: "12px", color: "#d1d4dc" }}>
                    Send <strong style={{ color: "#26a69a" }}>BUY Signals 🟢</strong>
                  </label>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <input
                    type="checkbox"
                    id="tg-sell"
                    checked={sellEnabled}
                    onChange={(e) => setSellEnabled(e.target.checked)}
                    disabled={!enabled}
                    style={{ accentColor: "#ef5350", cursor: "pointer", width: "16px", height: "16px" }}
                  />
                  <label htmlFor="tg-sell" style={{ cursor: "pointer", fontSize: "12px", color: "#d1d4dc" }}>
                    Send <strong style={{ color: "#ef5350" }}>SELL Signals 🔴</strong>
                  </label>
                </div>
              </div>

              {/* Message Format Preview */}
              <div className="settings-section-gap" style={{ margin: "20px 0 12px" }} />
              <div className="settings-section-label">MESSAGE FORMAT PREVIEW</div>

              <div
                style={{
                  background: "#0c0e14",
                  border: "1px solid #2a2e39",
                  borderRadius: "6px",
                  padding: "12px",
                  fontSize: "11px",
                  fontFamily: "monospace",
                  color: "#d1d4dc",
                  whiteSpace: "pre-wrap",
                  lineHeight: "1.4",
                }}
              >
                {`🚀 CRYPTO BUY SIGNAL

Crypto: Bitcoin
Trading Pair: BTC/USDT
Signal: BUY 🟢
Signal Price: 91,250.50 USDT
Timeframe: 1H
Signal Time: 2026-11-28 19:30:00 IST

Indicator: EMA Cloud + 1H BUY SELL Signal`}
              </div>

              {/* Actions Toolbar */}
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginTop: "24px",
                  paddingTop: "16px",
                  borderTop: "1px solid #2a2e39",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  className="pine-btn pine-btn-ghost"
                  onClick={handleTestConnection}
                  disabled={testingConn || loading}
                >
                  {testingConn ? "Testing..." : "🔌 Test Bot Connection"}
                </button>
                <button
                  type="button"
                  className="pine-btn pine-btn-ghost"
                  onClick={handleSendTestMessage}
                  disabled={sendingTest || loading}
                >
                  {sendingTest ? "Sending..." : "📤 Send Test Message"}
                </button>
                <button
                  type="button"
                  className="pine-btn pine-btn-primary"
                  onClick={handleSave}
                  disabled={saving || loading}
                >
                  {saving ? "Saving..." : "💾 Save Settings"}
                </button>
              </div>
            </div>
          ) : (
            /* Notification History Tab */
            <div style={{ padding: "16px 20px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "12px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#787b86" }}>
                  Showing latest {history.length} notification event(s)
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    className="pine-btn pine-btn-ghost"
                    onClick={loadHistory}
                    disabled={historyLoading}
                    style={{ fontSize: "11px", padding: "4px 8px" }}
                  >
                    {historyLoading ? "Refreshing..." : "🔄 Refresh"}
                  </button>
                  {history.length > 0 && (
                    <button
                      type="button"
                      className="pine-btn pine-btn-ghost"
                      onClick={handleClearHistory}
                      style={{ fontSize: "11px", padding: "4px 8px", color: "#ef5350" }}
                    >
                      🗑️ Clear History
                    </button>
                  )}
                </div>
              </div>

              {history.length === 0 ? (
                <div
                  style={{
                    padding: "48px 20px",
                    textAlign: "center",
                    color: "#787b86",
                    fontSize: "12px",
                    background: "#171b26",
                    borderRadius: "6px",
                    border: "1px solid #2a2e39",
                  }}
                >
                  <div style={{ fontSize: "28px", marginBottom: "8px" }}>📭</div>
                  <div>No Telegram notifications recorded yet.</div>
                  <div style={{ fontSize: "11px", marginTop: "4px", color: "#5d606b" }}>
                    Notifications will automatically record here when BUY or SELL signals fire on confirmed candles.
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table className="pine-diag-table" style={{ width: "100%", fontSize: "11px" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid #2a2e39", color: "#787b86", textAlign: "left" }}>
                        <th style={{ padding: "6px 8px" }}>Status</th>
                        <th style={{ padding: "6px 8px" }}>Crypto & Pair</th>
                        <th style={{ padding: "6px 8px" }}>Signal</th>
                        <th style={{ padding: "6px 8px" }}>Signal Price</th>
                        <th style={{ padding: "6px 8px" }}>TF</th>
                        <th style={{ padding: "6px 8px" }}>Signal Time (IST)</th>
                        <th style={{ padding: "6px 8px" }}>Details / Error</th>
                        <th style={{ padding: "6px 8px", textAlign: "right" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                          {/* Status Badge */}
                          <td style={{ padding: "6px 8px" }}>
                            <span
                              className={`pine-diag-bool ${
                                item.deliveryStatus === "success"
                                  ? "true"
                                  : item.deliveryStatus === "failed"
                                  ? "false"
                                  : ""
                              }`}
                              style={{
                                background:
                                  item.deliveryStatus === "success"
                                    ? "rgba(38, 166, 154, 0.15)"
                                    : item.deliveryStatus === "failed"
                                    ? "rgba(239, 83, 80, 0.15)"
                                    : "rgba(255, 152, 0, 0.15)",
                                color:
                                  item.deliveryStatus === "success"
                                    ? "#26a69a"
                                    : item.deliveryStatus === "failed"
                                    ? "#ef5350"
                                    : "#ff9800",
                                border: `1px solid ${
                                  item.deliveryStatus === "success"
                                    ? "rgba(38, 166, 154, 0.3)"
                                    : item.deliveryStatus === "failed"
                                    ? "rgba(239, 83, 80, 0.3)"
                                    : "rgba(255, 152, 0, 0.3)"
                                }`,
                              }}
                            >
                              {item.deliveryStatus.toUpperCase()}
                            </span>
                          </td>

                          {/* Crypto & Pair */}
                          <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>
                            <strong>{item.crypto}</strong>{" "}
                            <span style={{ color: "#787b86", fontSize: "10px" }}>({item.tradingPair})</span>
                          </td>

                          {/* Signal Type */}
                          <td style={{ padding: "6px 8px" }}>
                            <span style={{ color: item.signalType === "BUY" ? "#26a69a" : "#ef5350", fontWeight: 700 }}>
                              {item.signalType === "BUY" ? "BUY 🟢" : "SELL 🔴"}
                            </span>
                          </td>

                          {/* Signal Price */}
                          <td style={{ padding: "6px 8px", fontFamily: "monospace" }}>
                            {Number(item.signalPrice).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 4,
                            })}{" "}
                            USDT
                          </td>

                          {/* Timeframe */}
                          <td style={{ padding: "6px 8px", color: "#ffb74d" }}>{item.timeframe}</td>

                          {/* Signal Time */}
                          <td style={{ padding: "6px 8px", whiteSpace: "nowrap", color: "#9ca3af" }}>
                            {item.signalTime}
                          </td>

                          {/* Error or Msg ID */}
                          <td style={{ padding: "6px 8px", fontSize: "10px", color: "#787b86", maxWidth: "200px" }}>
                            {item.deliveryStatus === "success" && (
                              <span style={{ color: "#26a69a" }}>Delivered (msg #{item.telegramMessageId})</span>
                            )}
                            {item.deliveryStatus === "failed" && (
                              <span style={{ color: "#ef5350" }} title={item.errorMessage}>
                                {item.errorMessage?.slice(0, 45)}...
                              </span>
                            )}
                            {item.deliveryStatus === "duplicate" && <span>Duplicate prevented</span>}
                            {item.deliveryStatus === "disabled" && <span>Disabled in settings</span>}
                          </td>

                          {/* Retry Action */}
                          <td style={{ padding: "6px 8px", textAlign: "right" }}>
                            {item.deliveryStatus === "failed" && (
                              <button
                                type="button"
                                className="pine-btn pine-btn-ghost"
                                onClick={() => handleRetry(item.id)}
                                disabled={retryingId === item.id}
                                style={{ fontSize: "10px", padding: "2px 6px" }}
                              >
                                {retryingId === item.id ? "Retrying..." : "🔄 Retry"}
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
          )}
        </div>
      </div>
    </div>
  );
}
