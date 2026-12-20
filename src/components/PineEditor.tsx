import { useState, useRef, useEffect, useCallback } from "react";
import type { Candle } from "../types/market";
import type { ActiveIndicator } from "../types/chart";
import { executePineScript, type PineCompilationResult } from "../features/pine/pineEngine";
import { PINE_TEMPLATES } from "../features/pine/pineTemplates";
import { savePineScript, type SavedPineScript } from "../services/pineScriptsApi";
import type { UserRole } from "../services/authApi";
import PineDiagnosticPanel from "./PineDiagnosticPanel";

interface PineEditorProps {
  open: boolean;
  userId: string;
  userRole: UserRole;
  savedScripts: SavedPineScript[];
  candles: Candle[];
  interval?: string;
  onClose: () => void;
  onAddIndicator: (indicator: ActiveIndicator) => void;
  onScriptSaved: (script: SavedPineScript) => void;
}

const STORAGE_KEY_CODE = "cryptoChart_pineScript_code";
const STORAGE_KEY_NAME = "cryptoChart_pineScript_name";
const BLANK_PINE_CODE = `//@version=6
indicator("My Script", overlay=true)

plot(close, "Close", color=color.blue, linewidth=2)
`;

export default function PineEditor({
  open,
  userId,
  userRole,
  savedScripts,
  candles,
  interval,
  onClose,
  onAddIndicator,
  onScriptSaved,
}: PineEditorProps) {
  const codeStorageKey = `${STORAGE_KEY_CODE}_${userId}`;
  const nameStorageKey = `${STORAGE_KEY_NAME}_${userId}`;

  const [currentScriptId, setCurrentScriptId] = useState<string | null>(null);
  const [scriptName, setScriptName] = useState<string>(() => {
    return localStorage.getItem(nameStorageKey) || "My Script";
  });

  const [code, setCode] = useState<string>(() => {
    const saved = localStorage.getItem(codeStorageKey);
    if (
      saved &&
      saved.includes("EMA Cloud + 1H BUY SELL Signal") &&
      saved.includes("barcolor(bullTrend ? color.green : color.red)")
    ) {
      return saved.replace(
        /\r?\n?barcolor\(bullTrend \? color\.green : color\.red\)\r?\n?/,
        "\n"
      );
    }
    return saved || BLANK_PINE_CODE;
  });

  const [isMaximized, setIsMaximized] = useState(false);
  const [showConsole, setShowConsole] = useState(true);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [templatesDropdownOpen, setTemplatesDropdownOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [lastResult, setLastResult] = useState<PineCompilationResult | null>(null);
  const [savedNotification, setSavedNotification] = useState(false);
  const [savingScript, setSavingScript] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const templatesRef = useRef<HTMLDivElement>(null);

  // Save code to localStorage on change (scoped per user)
  useEffect(() => {
    localStorage.setItem(codeStorageKey, code);
  }, [code, codeStorageKey]);

  useEffect(() => {
    localStorage.setItem(nameStorageKey, scriptName);
  }, [scriptName, nameStorageKey]);

  // Sync script when opened or externally requested
  useEffect(() => {
    function handleLoadScript(e: Event) {
      const custom = e as CustomEvent<{ id?: string; code: string; name: string }>;
      setCurrentScriptId(custom.detail?.id ?? null);
      if (custom.detail?.code) {
        setCode(custom.detail.code);
      }
      if (custom.detail?.name) {
        setScriptName(custom.detail.name);
      }
    }
    window.addEventListener("cryptoChart_load_pine_script", handleLoadScript);
    return () => {
      window.removeEventListener("cryptoChart_load_pine_script", handleLoadScript);
    };
  }, []);

  // Click outside to close templates dropdown
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        templatesRef.current &&
        !templatesRef.current.contains(e.target as Node)
      ) {
        setTemplatesDropdownOpen(false);
      }
    }
    if (templatesDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [templatesDropdownOpen]);

  // Handle Tab key in code editor for 4-space indent
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      const newCode = code.substring(0, start) + "    " + code.substring(end);
      setCode(newCode);

      setTimeout(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
        updateCursor(ta);
      }, 0);
    }
  };

  const updateCursor = (ta: HTMLTextAreaElement) => {
    const textBefore = ta.value.substring(0, ta.selectionStart);
    const lines = textBefore.split("\n");
    setCursorPos({
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    });
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCode(e.target.value);
    updateCursor(e.target);
  };

  // Compile and Add to Chart
  const handleAddToChart = useCallback(() => {
    setShowConsole(true);
    const res = executePineScript(code, candles, {
      timeframe: interval ?? "1h",
    });
    setLastResult(res);

    if (
      res.success &&
      (res.plots.length > 0 ||
        res.markers.length > 0 ||
        res.fills.length > 0 ||
        res.hlines.length > 0 ||
        res.barColors.length > 0 ||
        res.alerts.length > 0)
    ) {
      const instanceId = `pine_${Date.now()}`;
      const displayName = scriptName.trim() || res.title || "My Script";
      const newIndicator: ActiveIndicator = {
        instanceId,
        defId: "pine_custom",
        name: displayName,
        shortName: displayName,
        category: res.overlay ? "overlay" : "oscillator",
        visible: true,
        params: {},
        colors: {
          line: res.plots[0]?.color || "#2962ff",
        },
        customPlots: res.plots,
        customHLines: res.hlines,
        customLabels: res.labels,
        customMarkers: res.markers,
        customFills: res.fills,
        customBarColors: res.barColors,
        customBgColors: res.bgColors,
        customAlerts: res.alerts,
        inputDefs: res.inputs,
        diagnostics: res.diagnostics,
        pineScript: code,
      };

      onAddIndicator(newIndicator);
    }
  }, [code, candles, interval, scriptName, onAddIndicator]);

  const handleSave = async () => {
    localStorage.setItem(codeStorageKey, code);
    localStorage.setItem(nameStorageKey, scriptName);
    setSavingScript(true);
    try {
      const saved = await savePineScript({
        id: currentScriptId || undefined,
        name: scriptName.trim() || "My Script",
        code,
      });
      setCurrentScriptId(saved.id);
      onScriptSaved(saved);
      setSavedNotification(true);
      setTimeout(() => setSavedNotification(false), 2000);
    } catch {
      /* ignore or keep local draft */
    } finally {
      setSavingScript(false);
    }
  };

  const handleSelectSavedScript = (script: SavedPineScript) => {
    setCurrentScriptId(script.id);
    setCode(script.code);
    setScriptName(script.name);
    setTemplatesDropdownOpen(false);
  };

  const handleSelectTemplate = (templateCode: string, name: string) => {
    setCurrentScriptId(null);
    setCode(templateCode);
    setScriptName(name);
    setTemplatesDropdownOpen(false);
  };

  const handleCreateNew = () => {
    setCurrentScriptId(null);
    setScriptName("Untitled Script");
    setCode(BLANK_PINE_CODE);
    setLastResult(null);
    setTemplatesDropdownOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  if (!open) return null;

  const lineCount = code.split("\n").length;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1);

  return (
    <div className={`pine-editor-panel ${isMaximized ? "maximized" : ""}`}>
      {/* Top Header Toolbar */}
      <div className="pine-toolbar">
        <div className="pine-toolbar-left">
          <div className="pine-brand">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#2962ff"
              strokeWidth="2"
            >
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            <span className="pine-title">Pine Editor</span>
          </div>

          <div className="pine-divider" />

          {/* Script Name Input */}
          <input
            type="text"
            className="pine-name-input"
            value={scriptName}
            onChange={(e) => setScriptName(e.target.value)}
            title="Rename script"
          />

          {/* Create New Script Button */}
          <button
            type="button"
            className="pine-btn pine-btn-ghost"
            onClick={handleCreateNew}
            title="Create new blank Pine Script"
          >
            + New
          </button>

          {/* Templates / Open Menu */}
          <div className="pine-dropdown-wrapper" ref={templatesRef}>
            <button
              type="button"
              className="pine-btn pine-btn-ghost"
              onClick={() => setTemplatesDropdownOpen((prev) => !prev)}
            >
              <span>Open</span>
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {templatesDropdownOpen && (
              <div className="pine-dropdown-menu">
                {savedScripts.length > 0 && (
                  <>
                    <div className="pine-dropdown-header">My Saved Scripts</div>
                    {savedScripts.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="pine-dropdown-item"
                        onClick={() => handleSelectSavedScript(s)}
                      >
                        <div className="pine-tmpl-name">{s.name}</div>
                        <div className="pine-tmpl-desc">
                          by {s.userId === userId ? "You" : s.creatorUsername}
                        </div>
                      </button>
                    ))}
                  </>
                )}
                <div className="pine-dropdown-header">
                  {userRole === "SUPER_ADMIN" ? "Pine Script™ v5 / v6 Templates" : "New Script"}
                </div>
                {(userRole === "SUPER_ADMIN"
                  ? PINE_TEMPLATES
                  : PINE_TEMPLATES.filter((t) => t.id === "blank")
                ).map((tmpl) => (
                  <button
                    key={tmpl.id}
                    type="button"
                    className="pine-dropdown-item"
                    onClick={() => handleSelectTemplate(tmpl.code, tmpl.name)}
                  >
                    <div className="pine-tmpl-name">{tmpl.name}</div>
                    <div className="pine-tmpl-desc">{tmpl.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="pine-btn pine-btn-ghost"
            onClick={handleSave}
            disabled={savingScript}
            title="Save script to your My scripts"
          >
            {savingScript ? "Saving..." : savedNotification ? "Saved ✓" : "Save"}
          </button>
        </div>

        <div className="pine-toolbar-right">
          {/* Add to Chart Button */}
          <button
            type="button"
            className="pine-btn pine-btn-primary"
            onClick={handleAddToChart}
            title="Compile script and add to chart"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Add to chart</span>
          </button>

          <div className="pine-divider" />

          {/* Toggle Console */}
          <button
            type="button"
            className={`pine-btn pine-btn-icon ${showConsole ? "active" : ""}`}
            onClick={() => setShowConsole((v) => !v)}
            title="Toggle Console"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <polyline points="4 17 10 11 4 5" />
              <line x1="12" y1="19" x2="20" y2="19" />
            </svg>
          </button>

          {/* Maximize / Restore */}
          <button
            type="button"
            className="pine-btn pine-btn-icon"
            onClick={() => setIsMaximized((v) => !v)}
            title={isMaximized ? "Restore size" : "Maximize editor"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              {isMaximized ? (
                <>
                  <polyline points="4 14 10 14 10 20" />
                  <polyline points="20 10 14 10 14 4" />
                  <line x1="14" y1="10" x2="21" y2="3" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </>
              ) : (
                <>
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </>
              )}
            </svg>
          </button>

          {/* Close */}
          <button
            type="button"
            className="pine-btn pine-btn-icon"
            onClick={onClose}
            title="Close Pine Editor"
          >
            <svg
              width="15"
              height="15"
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
      </div>

      {/* Code Editor Body */}
      <div className="pine-body">
        {/* Line Numbers */}
        <div className="pine-line-numbers">
          {lineNumbers.map((num) => (
            <div key={num} className="pine-line-num">
              {num}
            </div>
          ))}
        </div>

        {/* Text Area */}
        <textarea
          ref={textareaRef}
          className="pine-code-area"
          value={code}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onSelect={(e) => updateCursor(e.currentTarget)}
          onClick={(e) => updateCursor(e.currentTarget)}
          onKeyUp={(e) => updateCursor(e.currentTarget)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
        />
      </div>

      {/* Bottom Console Drawer */}
      {showConsole && (
        <div className="pine-console">
          <div className="pine-console-header">
            <span className="pine-console-title">Console</span>
            {lastResult && (
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                {lastResult.alerts && lastResult.alerts.length > 0 && (
                  <span className="pine-status-pill" style={{ background: "rgba(255, 152, 0, 0.15)", color: "#ff9800", borderColor: "rgba(255, 152, 0, 0.3)" }}>
                    🔔 {lastResult.alerts.length} Alert{lastResult.alerts.length > 1 ? "s" : ""}
                  </span>
                )}
                {lastResult.diagnostics && (
                  <button
                    type="button"
                    className={`pine-btn pine-btn-ghost ${showDiagnostics ? "active" : ""}`}
                    style={{ fontSize: "11px", padding: "2px 8px" }}
                    onClick={() => setShowDiagnostics((v) => !v)}
                    title="Toggle diagnostic panel"
                  >
                    🔬 Diagnostics
                  </button>
                )}
                <span
                  className={`pine-status-pill ${
                    lastResult.success ? "success" : "error"
                  }`}
                >
                  {lastResult.success ? "Compiled" : "Compilation Error"}
                </span>
              </div>
            )}
          </div>

          {/* Diagnostic panel */}
          {showDiagnostics && lastResult?.diagnostics && (
            <PineDiagnosticPanel diagnostics={lastResult.diagnostics} />
          )}

          <div className="pine-console-body">
            {lastResult?.logs.map((log, idx) => (
              <div
                key={idx}
                className={`pine-log-line ${
                  log.includes("Error") ? "error" : log.includes("Warning") ? "warn" : ""
                }`}
              >
                {log}
              </div>
            ))}
            {!lastResult && (
              <div className="pine-log-muted">
                Ready. Click &quot;Add to chart&quot; to compile and test script.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Status Bar */}
      <div className="pine-statusbar">
        <div className="pine-statusbar-left">
          <span>Pine Script™ v{lastResult?.scriptVersion ?? (code.match(/\/\/@version=(\d+)/)?.[1] ?? "5")}</span>
        </div>
        <div className="pine-statusbar-right">
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>UTF-8</span>
        </div>
      </div>
    </div>
  );
}
