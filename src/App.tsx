import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type { Interval, MarketMode, Ticker24h } from "./types/market";
import type { ChartType, ActiveIndicator, IndicatorDefinition } from "./types/chart";
import type { ChartDrawing, DrawingType } from "./types/drawing";
import {
  DEFAULT_LAYOUT_SYNC,
  getLayoutPreset,
  type ChartPaneConfig,
  type LayoutSyncOptions,
} from "./types/layout";
import { fetchTicker24h } from "./services/marketApi";
import TopToolbar from "./components/TopToolbar";
import SymbolSearch from "./components/SymbolSearch";
import MainChart from "./components/MainChart";
import Watchlist from "./components/Watchlist";
import IndicatorModal from "./components/IndicatorModal";
import DrawingToolbar from "./components/DrawingToolbar";
import SettingsModal from "./components/SettingsModal";
import PineEditor from "./components/PineEditor";
import IndicatorSettingsModal from "./components/IndicatorSettingsModal";
import TelegramSettingsModal from "./components/TelegramSettingsModal";
import LoginPage from "./components/LoginPage";
import UserManagementModal from "./components/UserManagementModal";
import ProfileModal from "./components/ProfileModal";
import {
  fetchCurrentUser,
  clearAuthToken,
  type AuthUser,
} from "./services/authApi";
import {
  fetchPineScripts,
  deletePineScript,
  type SavedPineScript,
} from "./services/pineScriptsApi";
import { fetchWorkspace, saveWorkspace } from "./services/workspaceApi";
import {
  DEFAULT_LIQUIDITY_SETTINGS,
  fetchLiquiditySettings,
  saveLiquiditySettings,
  type LiquidityHeatmapResponse,
  type LiquidityHeatmapSettings,
} from "./services/liquidityHeatmapApi";
import LiquidityHeatmapSettingsModal from "./components/LiquidityHeatmapSettingsModal";
import { useSignalNotificationMonitor } from "./features/telegram/useSignalNotificationMonitor";
import {
  type ChartSettings,
  DEFAULT_SETTINGS,
  loadDefaultSettingsTemplate,
} from "./types/settings";
import type { Candle } from "./types/market";
import {
  recalculateAllIndicators,
  hydrateIndicatorScript,
  stripComputedIndicatorData,
} from "./features/indicators/indicatorPersistence";
import { executePineScript } from "./features/pine/pineEngine";

const WATCHLIST_KEY = "cryptoChart_watchlist";
const CHART_TYPE_KEY = "cryptoChart_chartType";
const INDICATORS_KEY = "cryptoChart_indicators";
const SETTINGS_KEY = "cryptoChart_settings";
const LAYOUT_ID_KEY = "cryptoChart_layoutId";
const LAYOUT_SYNC_KEY = "cryptoChart_layoutSync";
const PANES_KEY = "cryptoChart_panes";

const DEFAULT_WATCHLIST = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"];
const DEFAULT_INDIAN_WATCHLIST = [
  "^NSEI",
  "^NSEBANK",
  "NIFTY1!",
  "BANKNIFTY1!",
  "RELIANCE.NS",
  "TCS.NS",
  "INFY.NS",
  "HDFCBANK.NS",
  "SBIN.NS",
  "ICICIBANK.NS",
];

const DEFAULT_INDICATORS: ActiveIndicator[] = [
  {
    instanceId: "default_sma_20",
    defId: "sma",
    name: "Simple Moving Average",
    shortName: "SMA",
    category: "overlay",
    visible: true,
    params: { period: 20 },
    colors: { line: "#2962ff" },
  },
];

const DEFAULT_INDIAN_INDICATORS: ActiveIndicator[] = [
  ...DEFAULT_INDICATORS,
  {
    instanceId: "default_indian_volume",
    defId: "volume",
    name: "Volume",
    shortName: "Vol",
    category: "volume",
    visible: true,
    params: { showMA: true, maPeriod: 20 },
    colors: {
      up: "rgba(38, 166, 154, 0.45)",
      down: "rgba(239, 83, 80, 0.45)",
      ma: "#2962ff",
    },
  },
];

function loadStored<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((u) => {
        if (active) {
          setAuthUser(u);
          setAuthChecking(false);
        }
      })
      .catch(() => {
        if (active) {
          setAuthUser(null);
          setAuthChecking(false);
        }
      });

    const handleUnauthorized = () => {
      setAuthUser(null);
      setUsersModalOpen(false);
    };
    window.addEventListener("cryptoChart_unauthorized", handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener("cryptoChart_unauthorized", handleUnauthorized);
    };
  }, []);

  const handleLogout = useCallback(() => {
    clearAuthToken();
    setAuthUser(null);
    setUsersModalOpen(false);
  }, []);

  if (authChecking) {
    return (
      <div className="login-page-backdrop">
        <div className="login-checking">Verifying session...</div>
      </div>
    );
  }

  if (!authUser) {
    return <LoginPage onLoginSuccess={(user) => setAuthUser(user)} />;
  }

  return (
    <AuthenticatedDashboard
      key={authUser.id}
      currentUser={authUser}
      usersModalOpen={usersModalOpen}
      profileModalOpen={profileModalOpen}
      onOpenProfile={() => setProfileModalOpen(true)}
      onCloseProfile={() => setProfileModalOpen(false)}
      onUserUpdated={(updated) => setAuthUser(updated)}
      onOpenUsers={() => setUsersModalOpen(true)}
      onCloseUsers={() => setUsersModalOpen(false)}
      onLogout={handleLogout}
    />
  );
}

function AuthenticatedDashboard({
  currentUser,
  usersModalOpen,
  profileModalOpen,
  onOpenProfile,
  onCloseProfile,
  onUserUpdated,
  onOpenUsers,
  onCloseUsers,
  onLogout,
}: {
  currentUser: AuthUser;
  usersModalOpen: boolean;
  profileModalOpen: boolean;
  onOpenProfile: () => void;
  onCloseProfile: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onOpenUsers: () => void;
  onCloseUsers: () => void;
  onLogout: () => void;
}) {
  const uid = currentUser.id;
  const watchlistKey = `${WATCHLIST_KEY}_${uid}`;
  const chartTypeKey = `${CHART_TYPE_KEY}_${uid}`;
  const indicatorsKey = `${INDICATORS_KEY}_${uid}`;
  const settingsKey = `${SETTINGS_KEY}_${uid}`;
  const layoutIdKey = `${LAYOUT_ID_KEY}_${uid}`;
  const indianLayoutIdKey = `${LAYOUT_ID_KEY}_indian_${uid}`;
  const layoutSyncKey = `${LAYOUT_SYNC_KEY}_${uid}`;
  const indianLayoutSyncKey = `${LAYOUT_SYNC_KEY}_indian_${uid}`;
  const panesKey = `${PANES_KEY}_${uid}`;
  const indianPanesKey = `cryptoChart_indianPanes_${uid}`;
  const drawingsKey = useCallback(
    (sym: string) => `cryptoChart_drawings_${uid}_${sym}`,
    [uid]
  );

  const [marketMode, setMarketMode] = useState<MarketMode>(() =>
    loadStored<MarketMode>(`cryptoChart_marketMode_${uid}`, "crypto")
  );

  const [cryptoLayoutId, setCryptoLayoutId] = useState<string>(() =>
    loadStored<string>(layoutIdKey, "1")
  );
  const [indianLayoutId, setIndianLayoutId] = useState<string>(() =>
    loadStored<string>(indianLayoutIdKey, "1")
  );
  const layoutId = marketMode === "indian" ? indianLayoutId : cryptoLayoutId;
  const setLayoutId = useCallback(
    (next: string) => {
      if (marketMode === "indian") {
        setIndianLayoutId(next);
      } else {
        setCryptoLayoutId(next);
      }
    },
    [marketMode]
  );

  const [cryptoSyncOptions, setCryptoSyncOptions] = useState<LayoutSyncOptions>(() => {
    const stored = loadStored<Partial<LayoutSyncOptions>>(layoutSyncKey, {});
    if (stored.indicators === undefined && stored.chartType === undefined) {
      return { ...DEFAULT_LAYOUT_SYNC, ...stored, crosshair: false };
    }
    return { ...DEFAULT_LAYOUT_SYNC, ...stored };
  });
  const [indianSyncOptions, setIndianSyncOptions] = useState<LayoutSyncOptions>(() => {
    const stored = loadStored<Partial<LayoutSyncOptions>>(indianLayoutSyncKey, {});
    return { ...DEFAULT_LAYOUT_SYNC, ...stored };
  });
  const syncOptions = marketMode === "indian" ? indianSyncOptions : cryptoSyncOptions;
  const setSyncOptions = useCallback(
    (updater: LayoutSyncOptions | ((prev: LayoutSyncOptions) => LayoutSyncOptions)) => {
      if (marketMode === "indian") {
        setIndianSyncOptions(updater);
      } else {
        setCryptoSyncOptions(updater);
      }
    },
    [marketMode]
  );

  const [cryptoPanes, setCryptoPanes] = useState<ChartPaneConfig[]>(() => {
    const preset = getLayoutPreset(loadStored<string>(layoutIdKey, "1"));
    const savedPanes = loadStored<ChartPaneConfig[] | null>(panesKey, null);
    if (savedPanes && savedPanes.length > 0) {
      const hydrated = savedPanes.map((p) => ({
        ...p,
        activeIndicators: (p.activeIndicators || []).map(hydrateIndicatorScript),
      }));
      if (hydrated.length >= preset.count) return hydrated.slice(0, preset.count);
      const extra: ChartPaneConfig[] = [];
      for (let i = hydrated.length; i < preset.count; i++) {
        extra.push({
          id: `pane_${i}_${Date.now()}`,
          symbol: DEFAULT_WATCHLIST[i % DEFAULT_WATCHLIST.length],
          interval: hydrated[0].interval,
          chartType: hydrated[0].chartType,
          activeIndicators: stripComputedIndicatorData(hydrated[0].activeIndicators),
        });
      }
      return [...hydrated, ...extra];
    }
    return [
      {
        id: "pane_0",
        symbol: "BTCUSDT",
        interval: "1h",
        chartType: loadStored<ChartType>(chartTypeKey, "candles"),
        activeIndicators: loadStored<ActiveIndicator[]>(
          indicatorsKey,
          DEFAULT_INDICATORS
        ).map(hydrateIndicatorScript),
      },
    ];
  });

  const [indianPanes, setIndianPanes] = useState<ChartPaneConfig[]>(() => {
    const preset = getLayoutPreset(loadStored<string>(indianLayoutIdKey, "1"));
    const savedPanes = loadStored<ChartPaneConfig[] | null>(indianPanesKey, null);
    if (savedPanes && savedPanes.length > 0) {
      const hydrated = savedPanes.map((p) => ({
        ...p,
        activeIndicators: (p.activeIndicators || []).map(hydrateIndicatorScript),
      }));
      if (hydrated.length >= preset.count) return hydrated.slice(0, preset.count);
      const extra: ChartPaneConfig[] = [];
      for (let i = hydrated.length; i < preset.count; i++) {
        extra.push({
          id: `pane_${i}_${Date.now()}`,
          symbol: DEFAULT_INDIAN_WATCHLIST[i % DEFAULT_INDIAN_WATCHLIST.length],
          interval: hydrated[0].interval,
          chartType: hydrated[0].chartType,
          activeIndicators: stripComputedIndicatorData(hydrated[0].activeIndicators),
        });
      }
      return [...hydrated, ...extra];
    }
    return [
      {
        id: "pane_0",
        symbol: "^NSEI",
        interval: "5m",
        chartType: loadStored<ChartType>(chartTypeKey, "candles"),
        activeIndicators: DEFAULT_INDIAN_INDICATORS.map(hydrateIndicatorScript),
      },
    ];
  });

  const panes = marketMode === "indian" ? indianPanes : cryptoPanes;
  const setPanes = useCallback(
    (updater: ChartPaneConfig[] | ((prev: ChartPaneConfig[]) => ChartPaneConfig[])) => {
      if (marketMode === "indian") {
        setIndianPanes(updater);
      } else {
        setCryptoPanes(updater);
      }
    },
    [marketMode]
  );

  const [activePaneId, setActivePaneId] = useState<string>("pane_0");

  const activePane = useMemo(
    () => panes.find((p) => p.id === activePaneId) ?? panes[0],
    [panes, activePaneId]
  );

  const symbol = activePane.symbol;
  const interval = activePane.interval;
  const chartType = activePane.chartType;
  const activeIndicators = activePane.activeIndicators;

  const activePreset = useMemo(() => getLayoutPreset(layoutId), [layoutId]);

  const [syncedCrosshairTime, setSyncedCrosshairTime] = useState<{
    sourcePaneId: string;
    time: number | null;
  } | null>(null);
  const [syncedTimeRange, setSyncedTimeRange] = useState<{
    sourcePaneId: string;
    range: { from: number; to: number };
  } | null>(null);

  const [activeDrawingTool, setActiveDrawingTool] = useState<DrawingType>("cursor");
  const [activeIconGlyph, setActiveIconGlyph] = useState<string>("★");
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [stayInDrawingMode, setStayInDrawingMode] = useState(false);
  const [lockAllDrawings, setLockAllDrawings] = useState(false);
  const [hideAllDrawings, setHideAllDrawings] = useState(false);
  const [liquiditySettings, setLiquiditySettings] = useState<LiquidityHeatmapSettings>(
    DEFAULT_LIQUIDITY_SETTINGS
  );
  const [liquidityData, setLiquidityData] = useState<LiquidityHeatmapResponse | null>(null);
  const [liquidityModalOpen, setLiquidityModalOpen] = useState(false);

  useEffect(() => {
    fetchLiquiditySettings()
      .then((s) => setLiquiditySettings({ ...DEFAULT_LIQUIDITY_SETTINGS, ...s }))
      .catch(() => {
        /* use defaults */
      });
  }, []);

  const handleUpdateLiquiditySettings = useCallback(
    (patch: Partial<LiquidityHeatmapSettings>) => {
      setLiquiditySettings((prev) => {
        const next = { ...prev, ...patch };
        saveLiquiditySettings(next).catch(() => {
          /* ignore network error */
        });
        return next;
      });
    },
    []
  );
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, ChartDrawing[]>>(
    () => ({
      [panes[0]?.symbol || "BTCUSDT"]: loadStored<ChartDrawing[]>(
        `cryptoChart_drawings_${uid}_${panes[0]?.symbol || "BTCUSDT"}`,
        []
      ),
    })
  );
  const drawings = useMemo(
    () =>
      drawingsBySymbol[symbol] ??
      loadStored<ChartDrawing[]>(drawingsKey(symbol), []),
    [drawingsBySymbol, symbol, drawingsKey]
  );

  const [searchOpen, setSearchOpen] = useState(false);
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<ActiveIndicator | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [pineEditorOpen, setPineEditorOpen] = useState(false);
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [candles, setCandles] = useState<Candle[]>([]);

  const [watchlist, setWatchlist] = useState<string[]>(() =>
    loadStored<string[]>(watchlistKey, DEFAULT_WATCHLIST)
  );
  const [indianWatchlist, setIndianWatchlist] = useState<string[]>(() =>
    loadStored<string[]>(`cryptoChart_indianWatchlist_${uid}`, DEFAULT_INDIAN_WATCHLIST)
  );
  const activeWatchlist = marketMode === "indian" ? indianWatchlist : watchlist;
  const setActiveWatchlist = useCallback(
    (updater: string[] | ((prev: string[]) => string[])) => {
      if (marketMode === "indian") {
        setIndianWatchlist(updater);
      } else {
        setWatchlist(updater);
      }
    },
    [marketMode]
  );
  const [settings, setSettings] = useState<ChartSettings>(() => {
    const fallback = loadDefaultSettingsTemplate();
    return {
      ...DEFAULT_SETTINGS,
      ...loadStored<Partial<ChartSettings>>(settingsKey, fallback),
    };
  });

  const cryptoMonitorConfig = useMemo(
    () => ({
      watchlist,
      indicators: cryptoPanes[0]?.activeIndicators ?? [],
      interval: cryptoPanes[0]?.interval ?? "1h",
    }),
    [watchlist, cryptoPanes]
  );

  const indianMonitorConfig = useMemo(
    () => ({
      watchlist: indianWatchlist,
      indicators: indianPanes[0]?.activeIndicators ?? [],
      interval: indianPanes[0]?.interval ?? "5m",
    }),
    [indianWatchlist, indianPanes]
  );

  // ── Real-Time Telegram & Browser Push Signal Monitor (Crypto + Indian separate, same gateway) ──
  useSignalNotificationMonitor({
    symbol,
    interval,
    candles,
    activeIndicators,
    watchlist,
    cryptoConfig: cryptoMonitorConfig,
    indianConfig: indianMonitorConfig,
    browserNotificationsEnabled: settings.alertPopupEnabled,
  });
  const [ticker, setTicker] = useState<Ticker24h | null>(null);
  const [savedScripts, setSavedScripts] = useState<SavedPineScript[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() =>
    loadStored<string[]>(`cryptoChart_favoriteIndicators_${uid}`, [])
  );
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const skipNextDbSaveRef = useRef(false);
  const [showWatchlist, setShowWatchlist] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 768 : true
  );

  // Hydrate workspace (settings, indicators, watchlist, layout, drawings, favorites) from database
  useEffect(() => {
    let cancelled = false;
    fetchWorkspace()
      .then((ws) => {
        if (cancelled) return;
        const hasRemote =
          Boolean(ws.marketMode) ||
          Boolean(ws.watchlist) ||
          Boolean(ws.indianWatchlist) ||
          Boolean(ws.panes && ws.panes.length > 0) ||
          Boolean(ws.indianPanes && ws.indianPanes.length > 0) ||
          Boolean(ws.settings) ||
          Boolean(ws.layoutId) ||
          Boolean(ws.indianLayoutId) ||
          Boolean(ws.drawingsBySymbol) ||
          Boolean(ws.favorites);

        if (hasRemote) {
          skipNextDbSaveRef.current = true;
          if (ws.marketMode) setMarketMode(ws.marketMode);
          if (Array.isArray(ws.watchlist)) setWatchlist(ws.watchlist);
          if (Array.isArray(ws.indianWatchlist)) {
            const cleanIndian = ws.indianWatchlist.filter((s) => {
              const u = s.toUpperCase();
              return (
                u.endsWith(".NS") ||
                u.endsWith(".BO") ||
                u.startsWith("^NSE") ||
                u.startsWith("^BSE") ||
                u.startsWith("^CNX") ||
                u.endsWith("1!") ||
                u.endsWith("2!")
              );
            });
            setIndianWatchlist(cleanIndian.length > 0 ? cleanIndian : DEFAULT_INDIAN_WATCHLIST);
          }
          if (ws.layoutId) setCryptoLayoutId(ws.layoutId);
          if (ws.indianLayoutId) setIndianLayoutId(ws.indianLayoutId);
          if (ws.syncOptions) {
            setCryptoSyncOptions({ ...DEFAULT_LAYOUT_SYNC, ...ws.syncOptions });
          }
          if (ws.indianSyncOptions) {
            setIndianSyncOptions({ ...DEFAULT_LAYOUT_SYNC, ...ws.indianSyncOptions });
          }
          if (ws.panes && ws.panes.length > 0) {
            const cryptoPreset = getLayoutPreset(ws.layoutId || "1");
            const targetCrypList =
              Array.isArray(ws.watchlist) && ws.watchlist.length > 0
                ? ws.watchlist
                : DEFAULT_WATCHLIST;
            setCryptoPanes(
              ws.panes.slice(0, Math.max(1, cryptoPreset.count)).map((p) => ({
                ...p,
                symbol:
                  p.symbol.endsWith(".NS") ||
                  p.symbol.endsWith(".BO") ||
                  p.symbol.startsWith("^NSE") ||
                  p.symbol.startsWith("^BSE")
                    ? targetCrypList[0] || "BTCUSDT"
                    : p.symbol,
                activeIndicators: (p.activeIndicators || []).map(hydrateIndicatorScript),
              }))
            );
          }
          if (ws.indianPanes && ws.indianPanes.length > 0) {
            const fallbackIndianLayoutId =
              ws.indianLayoutId ||
              (ws.layoutId && getLayoutPreset(ws.layoutId).count === ws.indianPanes.length
                ? ws.layoutId
                : "1");
            if (!ws.indianLayoutId && fallbackIndianLayoutId !== "1") {
              setIndianLayoutId(fallbackIndianLayoutId);
            }
            const indianPreset = getLayoutPreset(fallbackIndianLayoutId);
            const targetIndianList =
              Array.isArray(ws.indianWatchlist) && ws.indianWatchlist.length > 0
                ? ws.indianWatchlist
                : DEFAULT_INDIAN_WATCHLIST;
            setIndianPanes(
              ws.indianPanes.slice(0, Math.max(1, indianPreset.count)).map((p, idx) => {
                const isIndianSym =
                  p.symbol.endsWith(".NS") ||
                  p.symbol.endsWith(".BO") ||
                  p.symbol.startsWith("^NSE") ||
                  p.symbol.startsWith("^BSE");
                return {
                  ...p,
                  symbol: isIndianSym
                    ? p.symbol
                    : targetIndianList[idx % targetIndianList.length] || "^NSEI",
                  activeIndicators: (p.activeIndicators || []).map(hydrateIndicatorScript),
                };
              })
            );
          }
          if (ws.settings) {
            setSettings((prev) => ({ ...prev, ...ws.settings }));
          }
          if (ws.drawingsBySymbol) {
            setDrawingsBySymbol(ws.drawingsBySymbol);
          }
          if (ws.favorites) {
            setFavorites(ws.favorites);
          }
        }
        setWorkspaceReady(true);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  // Debounced sync of workspace & settings to PostgreSQL so every device gets the same setup
  useEffect(() => {
    if (!workspaceReady) return;
    if (skipNextDbSaveRef.current) {
      skipNextDbSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const compactCryptoPanes = cryptoPanes.map((p) => ({
        ...p,
        activeIndicators: stripComputedIndicatorData(p.activeIndicators),
      }));
      const compactIndianPanes = indianPanes.map((p) => ({
        ...p,
        activeIndicators: stripComputedIndicatorData(p.activeIndicators),
      }));
      saveWorkspace({
        marketMode,
        watchlist,
        indianWatchlist,
        layoutId: cryptoLayoutId,
        indianLayoutId,
        syncOptions: cryptoSyncOptions,
        indianSyncOptions,
        panes: compactCryptoPanes,
        indianPanes: compactIndianPanes,
        settings,
        drawingsBySymbol,
        favorites,
      }).catch(() => {
        /* keep local cache if offline */
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    workspaceReady,
    marketMode,
    watchlist,
    indianWatchlist,
    cryptoLayoutId,
    indianLayoutId,
    cryptoSyncOptions,
    indianSyncOptions,
    cryptoPanes,
    indianPanes,
    settings,
    drawingsBySymbol,
    favorites,
  ]);

  const handleToggleFavorite = useCallback(
    (defId: string) => {
      setFavorites((prev) => {
        const next = prev.includes(defId)
          ? prev.filter((id) => id !== defId)
          : [...prev, defId];
        localStorage.setItem(`cryptoChart_favoriteIndicators_${uid}`, JSON.stringify(next));
        return next;
      });
    },
    [uid]
  );

  useEffect(() => {
    let cancelled = false;
    fetchPineScripts()
      .then((list) => {
        if (!cancelled) setSavedScripts(list);
      })
      .catch(() => {
        if (!cancelled) setSavedScripts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser.id]);

  const handleScriptSaved = useCallback((saved: SavedPineScript) => {
    setSavedScripts((prev) => {
      const rest = prev.filter((s) => s.id !== saved.id);
      return [saved, ...rest];
    });
  }, []);

  const handleDeleteSavedScript = useCallback(async (id: string) => {
    try {
      await deletePineScript(id);
      setSavedScripts((prev) => prev.filter((s) => s.id !== id));
    } catch {
      /* ignore */
    }
  }, []);

  // ── Persist states (scoped per user) ─────────────────────────────
  useEffect(() => {
    localStorage.setItem(`cryptoChart_marketMode_${uid}`, JSON.stringify(marketMode));
  }, [marketMode, uid]);

  useEffect(() => {
    localStorage.setItem(watchlistKey, JSON.stringify(watchlist));
  }, [watchlist, watchlistKey]);

  useEffect(() => {
    localStorage.setItem(
      `cryptoChart_indianWatchlist_${uid}`,
      JSON.stringify(indianWatchlist)
    );
  }, [indianWatchlist, uid]);

  useEffect(() => {
    localStorage.setItem(layoutIdKey, JSON.stringify(cryptoLayoutId));
  }, [cryptoLayoutId, layoutIdKey]);

  useEffect(() => {
    localStorage.setItem(indianLayoutIdKey, JSON.stringify(indianLayoutId));
  }, [indianLayoutId, indianLayoutIdKey]);

  useEffect(() => {
    localStorage.setItem(layoutSyncKey, JSON.stringify(cryptoSyncOptions));
  }, [cryptoSyncOptions, layoutSyncKey]);

  useEffect(() => {
    localStorage.setItem(indianLayoutSyncKey, JSON.stringify(indianSyncOptions));
  }, [indianSyncOptions, indianLayoutSyncKey]);

  useEffect(() => {
    try {
      const compactCryptoPanes = cryptoPanes.map((p) => ({
        ...p,
        activeIndicators: stripComputedIndicatorData(p.activeIndicators),
      }));
      const compactIndianPanes = indianPanes.map((p) => ({
        ...p,
        activeIndicators: stripComputedIndicatorData(p.activeIndicators),
      }));
      localStorage.setItem(panesKey, JSON.stringify(compactCryptoPanes));
      localStorage.setItem(indianPanesKey, JSON.stringify(compactIndianPanes));
      localStorage.setItem(chartTypeKey, JSON.stringify(activePane.chartType));
      localStorage.setItem(
        indicatorsKey,
        JSON.stringify(stripComputedIndicatorData(activePane.activeIndicators))
      );
    } catch {
      /* ignore storage quota errors */
    }
  }, [cryptoPanes, indianPanes, activePane, panesKey, indianPanesKey, chartTypeKey, indicatorsKey]);

  useEffect(() => {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  }, [settings, settingsKey]);

  useEffect(() => {
    localStorage.setItem(drawingsKey(symbol), JSON.stringify(drawings));
  }, [drawings, symbol, drawingsKey]);

  // ── Fetch 24-hour ticker for active symbol ───────────────────────
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await fetchTicker24h(symbol);
        if (!cancelled) setTicker(data);
      } catch {
        /* silent */
      }
    }

    load();
    const id = window.setInterval(load, 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [symbol]);

  const setActiveIndicators = useCallback(
    (updater: (prev: ActiveIndicator[]) => ActiveIndicator[], targetPaneId?: string) => {
      const pid = targetPaneId ?? activePane.id;
      setPanes((prevPanes) =>
        prevPanes.map((p) => {
          if (!syncOptions.indicators && p.id !== pid) return p;
          const nextIndicators = updater(p.activeIndicators);
          if (p.id === pid) {
            return { ...p, activeIndicators: nextIndicators };
          }
          // When synced, recalculate Pine indicators against each pane's own interval/candles if needed
          const paneCandles = candlesByPaneRef.current.get(p.id);
          if (paneCandles && paneCandles.length > 0) {
            return {
              ...p,
              activeIndicators: recalculateAllIndicators(
                nextIndicators,
                paneCandles,
                p.interval
              ),
            };
          }
          return {
            ...p,
            activeIndicators: stripComputedIndicatorData(nextIndicators),
          };
        })
      );
    },
    [activePane.id, syncOptions.indicators, setPanes]
  );

  const handleSelectLayout = useCallback(
    (nextLayoutId: string) => {
      const preset = getLayoutPreset(nextLayoutId);
      setLayoutId(nextLayoutId);
      setPanes((prev) => {
        if (prev.length >= preset.count) {
          const sliced = prev.slice(0, preset.count);
          if (!sliced.some((p) => p.id === activePane.id)) {
            setActivePaneId(sliced[0].id);
          }
          return sliced;
        }
        const next = [...prev];
        const fallbackList =
          marketMode === "indian" ? DEFAULT_INDIAN_WATCHLIST : DEFAULT_WATCHLIST;
        const sourceList = activeWatchlist.length > 0 ? activeWatchlist : fallbackList;
        for (let i = prev.length; i < preset.count; i++) {
          const sym = syncOptions.symbol
            ? activePane.symbol
            : sourceList[i % sourceList.length] || fallbackList[i % fallbackList.length];
          next.push({
            id: `pane_${i}_${Date.now()}`,
            symbol: sym,
            interval: activePane.interval,
            chartType: activePane.chartType,
            activeIndicators: stripComputedIndicatorData(activePane.activeIndicators).map(
              (ind) => ({
                ...ind,
                instanceId: syncOptions.indicators
                  ? ind.instanceId
                  : `${ind.defId}_${Date.now()}_${i}`,
              })
            ),
          });
        }
        return next;
      });
    },
    [
      activePane,
      syncOptions.symbol,
      syncOptions.indicators,
      marketMode,
      activeWatchlist,
      setLayoutId,
      setPanes,
    ]
  );

  const handleToggleSync = useCallback(
    (key: keyof LayoutSyncOptions) => {
      setSyncOptions((prev) => {
        const nextVal = !prev[key];
        const next = { ...prev, [key]: nextVal };
        if (key === "symbol" && nextVal) {
          setPanes((cur) =>
            cur.map((p) =>
              p.symbol === activePane.symbol
                ? p
                : {
                    ...p,
                    symbol: activePane.symbol,
                    activeIndicators: stripComputedIndicatorData(p.activeIndicators),
                  }
            )
          );
        }
        if (key === "interval" && nextVal) {
          setPanes((cur) =>
            cur.map((p) =>
              p.interval === activePane.interval ? p : { ...p, interval: activePane.interval }
            )
          );
        }
        if (key === "indicators" && nextVal) {
          const baseIndicators = stripComputedIndicatorData(activePane.activeIndicators);
          setPanes((cur) =>
            cur.map((p) => {
              if (p.id === activePane.id) return p;
              const paneCandles = candlesByPaneRef.current.get(p.id);
              const cloned = baseIndicators.map((ind) => ({ ...ind }));
              return {
                ...p,
                activeIndicators:
                  paneCandles && paneCandles.length > 0
                    ? recalculateAllIndicators(cloned, paneCandles, p.interval)
                    : cloned,
              };
            })
          );
        }
        if (key === "chartType" && nextVal) {
          setPanes((cur) =>
            cur.map((p) =>
              p.chartType === activePane.chartType ? p : { ...p, chartType: activePane.chartType }
            )
          );
        }
        if (key === "crosshair" && !nextVal) {
          setSyncedCrosshairTime(null);
        }
        if (key === "time" && !nextVal) {
          setSyncedTimeRange(null);
        }
        return next;
      });
    },
    [activePane.id, activePane.symbol, activePane.interval, activePane.activeIndicators, activePane.chartType, setPanes, setSyncOptions]
  );

  const handleSyncCrosshair = useCallback(
    (sourcePaneId: string, time: number | null) => {
      if (!syncOptions.crosshair) return;
      setSyncedCrosshairTime({ sourcePaneId, time });
    },
    [syncOptions.crosshair]
  );

  const handleSyncTimeRange = useCallback(
    (sourcePaneId: string, range: { from: number; to: number } | null) => {
      if (!syncOptions.time || !range) return;
      setSyncedTimeRange({ sourcePaneId, range });
    },
    [syncOptions.time]
  );

  // Load and persist drawings per symbol while keeping active indicators intact
  const handleSymbolChange = useCallback(
    (sym: string) => {
      if (sym === symbol && !syncOptions.symbol) return;
      setTicker(null);
      if (typeof window !== "undefined" && window.innerWidth <= 768) {
        setShowWatchlist(false);
      }
      setActiveWatchlist((prev) => (prev.includes(sym) ? prev : [...prev, sym]));
      setDrawingsBySymbol((prev) =>
        prev[sym]
          ? prev
          : {
              ...prev,
              [sym]: loadStored<ChartDrawing[]>(drawingsKey(sym), []),
            }
      );
      setPanes((prevPanes) =>
        prevPanes.map((p) => {
          const shouldUpdate = syncOptions.symbol || p.id === activePane.id;
          if (!shouldUpdate || p.symbol === sym) return p;
          const hasPine = p.activeIndicators.some(
            (ind) => hydrateIndicatorScript(ind).pineScript
          );
          return {
            ...p,
            symbol: sym,
            activeIndicators: hasPine
              ? stripComputedIndicatorData(p.activeIndicators)
              : p.activeIndicators,
          };
        })
      );
    },
    [symbol, syncOptions.symbol, activePane.id, drawingsKey, setActiveWatchlist, setPanes]
  );

  const handleMarketModeChange = useCallback(
    (nextMode: MarketMode) => {
      if (nextMode === marketMode) return;
      setMarketMode(nextMode);
    },
    [marketMode]
  );

  const handleRemoveFromWatchlist = useCallback(
    (sym: string) => {
      setActiveWatchlist((prev) => prev.filter((s) => s !== sym));
    },
    [setActiveWatchlist]
  );

  const candlesByPaneRef = useRef<Map<string, Candle[]>>(new Map());

  const handleCandlesUpdateForPane = useCallback(
    (paneId: string, paneInterval: Interval, newCandles: Candle[]) => {
      candlesByPaneRef.current.set(paneId, newCandles);
      if (paneId === activePane.id) {
        setCandles(newCandles);
      }
      setPanes((prevPanes) =>
        prevPanes.map((p) => {
          if (p.id !== paneId) return p;
          const hasPine = p.activeIndicators.some(
            (ind) => hydrateIndicatorScript(ind).pineScript
          );
          if (!hasPine) return p;
          return {
            ...p,
            activeIndicators: recalculateAllIndicators(
              p.activeIndicators,
              newCandles,
              paneInterval
            ),
          };
        })
      );
    },
    [activePane.id, setPanes]
  );

  const handleIntervalChange = useCallback(
    (newInterval: Interval) => {
      setPanes((prevPanes) =>
        prevPanes.map((p) => {
          const shouldUpdate = syncOptions.interval || p.id === activePane.id;
          if (!shouldUpdate) return p;
          if (p.id === activePane.id && candles.length > 0) {
            const hasPine = p.activeIndicators.some(
              (ind) => hydrateIndicatorScript(ind).pineScript
            );
            return {
              ...p,
              interval: newInterval,
              activeIndicators: hasPine
                ? recalculateAllIndicators(p.activeIndicators, candles, newInterval)
                : p.activeIndicators,
            };
          }
          return { ...p, interval: newInterval };
        })
      );
    },
    [syncOptions.interval, activePane.id, candles, setPanes]
  );

  const handleChartTypeChange = useCallback(
    (nextType: ChartType) => {
      setPanes((prevPanes) =>
        prevPanes.map((p) =>
          p.id === activePane.id || syncOptions.chartType
            ? { ...p, chartType: nextType }
            : p
        )
      );
    },
    [activePane.id, syncOptions.chartType, setPanes]
  );

  const handleAddIndicator = useCallback((def: IndicatorDefinition) => {
    let pineData: Partial<ActiveIndicator> = {};
    if (def.pineScript && candles.length > 0) {
      try {
        const res = executePineScript(def.pineScript, candles, {
          timeframe: interval,
        });
        if (res.success) {
          pineData = {
            customPlots: res.plots,
            customHLines: res.hlines,
            customMarkers: res.markers,
            customFills: res.fills,
            customBarColors: res.barColors,
            customBgColors: res.bgColors,
            customAlerts: res.alerts,
            inputDefs: res.inputs,
            diagnostics: res.diagnostics,
          };
        }
      } catch {
        /* fallback to def */
      }
    }

    const newInstance: ActiveIndicator = {
      instanceId: `${def.id}_${Date.now()}`,
      defId: def.id,
      name: def.name,
      shortName: def.shortName,
      category: def.category,
      visible: true,
      params: { ...def.params },
      colors: { ...def.colors },
      pineScript: def.pineScript,
      ...pineData,
    };
    setActiveIndicators((prev) => [...prev, newInstance]);
  }, [candles, interval, setActiveIndicators]);

  const handleAddCustomPineIndicator = useCallback((customInd: ActiveIndicator) => {
    setActiveIndicators((prev) => [...prev, customInd]);
  }, [setActiveIndicators]);

  const handleUpdateIndicator = useCallback((updated: ActiveIndicator) => {
    setActiveIndicators((prev) =>
      prev.map((ind) => (ind.instanceId === updated.instanceId ? updated : ind))
    );
  }, [setActiveIndicators]);

  const handleOpenInPineEditor = useCallback(
    (code: string, name: string, id?: string) => {
      localStorage.setItem(`cryptoChart_pineScript_code_${currentUser.id}`, code);
      localStorage.setItem(`cryptoChart_pineScript_name_${currentUser.id}`, name);
      window.dispatchEvent(
        new CustomEvent("cryptoChart_load_pine_script", {
          detail: { id, code, name },
        })
      );
      setPineEditorOpen(true);
    },
    [currentUser.id]
  );

  const handleRemoveIndicator = useCallback((instanceId: string) => {
    setActiveIndicators((prev) => prev.filter((i) => i.instanceId !== instanceId));
  }, [setActiveIndicators]);

  const handleToggleIndicatorAlert = useCallback(
    (instanceId: string, alertId: string, enabled: boolean) => {
      setActiveIndicators((prev) =>
        prev.map((ind) => {
          if (ind.instanceId !== instanceId) return ind;
          return {
            ...ind,
            customAlerts: ind.customAlerts?.map((a) =>
              a.id === alertId ? { ...a, enabled } : a
            ),
          };
        })
      );
    },
    [setActiveIndicators]
  );

  // Drawing handlers
  const handleAddDrawing = useCallback(
    (newDrawing: ChartDrawing, targetSymbol?: string) => {
      const sym = targetSymbol ?? symbol;
      setDrawingsBySymbol((prev) => {
        const existing =
          prev[sym] ?? loadStored<ChartDrawing[]>(drawingsKey(sym), []);
        return { ...prev, [sym]: [...existing, newDrawing] };
      });
    },
    [symbol, drawingsKey]
  );

  const handleUpdateDrawing = useCallback(
    (updated: ChartDrawing, targetSymbol?: string) => {
      const sym = targetSymbol ?? symbol;
      setDrawingsBySymbol((prev) => {
        const existing =
          prev[sym] ?? loadStored<ChartDrawing[]>(drawingsKey(sym), []);
        return {
          ...prev,
          [sym]: existing.map((d) => (d.id === updated.id ? updated : d)),
        };
      });
    },
    [symbol, drawingsKey]
  );

  const handleDeleteDrawing = useCallback(
    (drawingId: string, targetSymbol?: string) => {
      const sym = targetSymbol ?? symbol;
      setDrawingsBySymbol((prev) => {
        const existing =
          prev[sym] ?? loadStored<ChartDrawing[]>(drawingsKey(sym), []);
        return { ...prev, [sym]: existing.filter((d) => d.id !== drawingId) };
      });
      setSelectedDrawingId((prev) => (prev === drawingId ? null : prev));
    },
    [symbol, drawingsKey]
  );

  const handleClearDrawings = useCallback(() => {
    setDrawingsBySymbol((prev) => ({ ...prev, [symbol]: [] }));
    setSelectedDrawingId(null);
    setActiveDrawingTool("cursor");
  }, [symbol]);

  const handleFinishDrawingTool = useCallback(() => {
    if (!stayInDrawingMode) {
      setActiveDrawingTool("cursor");
    }
  }, [stayInDrawingMode]);

  // ── Layout ───────────────────────────────────────────────────────
  return (
    <div className={`app-layout ${showWatchlist ? "" : "watchlist-collapsed"}`}>
      <TopToolbar
        marketMode={marketMode}
        onMarketModeChange={handleMarketModeChange}
        symbol={symbol}
        interval={interval}
        chartType={chartType}
        ticker={ticker}
        showWatchlist={showWatchlist}
        activeIndicatorsCount={activeIndicators.length}
        layoutId={layoutId}
        syncOptions={syncOptions}
        currentUser={currentUser}
        onOpenProfile={onOpenProfile}
        onOpenUsers={currentUser.role === "SUPER_ADMIN" ? onOpenUsers : undefined}
        onLogout={onLogout}
        onSelectLayout={handleSelectLayout}
        onToggleSync={handleToggleSync}
        onIntervalChange={handleIntervalChange}
        onChartTypeChange={handleChartTypeChange}
        onOpenIndicators={() => setIndicatorModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenPineEditor={() => setPineEditorOpen((v) => !v)}
        onOpenTelegram={() => setTelegramModalOpen(true)}
        onSearchOpen={() => setSearchOpen(true)}
        onToggleWatchlist={() => setShowWatchlist((v) => !v)}
      />

      {/* Left Drawing Toolbar */}
      <DrawingToolbar
        activeTool={activeDrawingTool}
        activeIconGlyph={activeIconGlyph}
        drawingsCount={drawings.length}
        hasSelectedDrawing={selectedDrawingId !== null}
        magnetEnabled={magnetEnabled}
        stayInDrawingMode={stayInDrawingMode}
        lockAllDrawings={lockAllDrawings}
        hideAllDrawings={hideAllDrawings}
        onSelectTool={(tool, glyph) => {
          setActiveDrawingTool(tool);
          if (glyph) setActiveIconGlyph(glyph);
        }}
        onToggleMagnet={() => setMagnetEnabled((v) => !v)}
        onToggleStayInMode={() => setStayInDrawingMode((v) => !v)}
        onToggleLockAll={() => {
          setLockAllDrawings((v) => !v);
          setSelectedDrawingId(null);
        }}
        onToggleHideAll={() => {
          setHideAllDrawings((v) => !v);
          setSelectedDrawingId(null);
        }}
        onDeleteSelected={() => {
          if (selectedDrawingId) {
            handleDeleteDrawing(selectedDrawingId);
          }
        }}
        onClearDrawings={handleClearDrawings}
      />

      {/* Main Chart Grid (Single or Multi-Chart Layout) */}
      <div className="chart-and-bottom-wrapper">
        <div
          className={`multi-chart-grid ${Math.min(panes.length, activePreset.count) > 1 ? "is-multi" : ""}`}
          style={{
            gridTemplateColumns: `repeat(${activePreset.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${activePreset.rows}, minmax(0, 1fr))`,
          }}
        >
          {panes.slice(0, activePreset.count).map((pane, idx) => {
            const cell = activePreset.cells[idx] ?? {
              colStart: 1,
              colSpan: 1,
              rowStart: 1,
              rowSpan: 1,
            };
            const paneDrawings =
              drawingsBySymbol[pane.symbol] ??
              loadStored<ChartDrawing[]>(drawingsKey(pane.symbol), []);

            return (
              <div
                key={pane.id}
                className="multi-chart-cell-wrapper"
                style={{
                  gridColumn: `${cell.colStart} / span ${cell.colSpan}`,
                  gridRow: `${cell.rowStart} / span ${cell.rowSpan}`,
                }}
              >
                <MainChart
                  paneId={pane.id}
                  isActivePane={pane.id === activePane.id}
                  isMultiPane={Math.min(panes.length, activePreset.count) > 1}
                  onSelectPane={() => setActivePaneId(pane.id)}
                  onSyncCrosshair={syncOptions.crosshair ? handleSyncCrosshair : undefined}
                  syncedCrosshairTime={syncOptions.crosshair ? syncedCrosshairTime : null}
                  onSyncTimeRange={syncOptions.time ? handleSyncTimeRange : undefined}
                  syncedTimeRange={syncOptions.time ? syncedTimeRange : null}
                  symbol={pane.symbol}
                  interval={pane.interval}
                  chartType={pane.chartType}
                  settings={settings}
                  activeIndicators={pane.activeIndicators}
                  activeTool={pane.id === activePane.id ? activeDrawingTool : "cursor"}
                  activeIconGlyph={activeIconGlyph}
                  magnetEnabled={magnetEnabled}
                  lockAllDrawings={lockAllDrawings}
                  hideAllDrawings={hideAllDrawings}
                  drawings={paneDrawings}
                  onCandlesUpdate={(c) =>
                    handleCandlesUpdateForPane(pane.id, pane.interval, c)
                  }
                  liquiditySettings={liquiditySettings}
                  onLiquidityDataUpdate={setLiquidityData}
                  onAddDrawing={(d) => handleAddDrawing(d, pane.symbol)}
                  selectedDrawingId={pane.id === activePane.id ? selectedDrawingId : null}
                  onSelectDrawing={setSelectedDrawingId}
                  onUpdateDrawing={(d) => handleUpdateDrawing(d, pane.symbol)}
                  onDeleteDrawing={(id) => handleDeleteDrawing(id, pane.symbol)}
                  onFinishDrawingTool={handleFinishDrawingTool}
                  onToggleIndicatorVisibility={(instId) =>
                    setActiveIndicators(
                      (prev) =>
                        prev.map((i) =>
                          i.instanceId === instId ? { ...i, visible: !i.visible } : i
                        ),
                      pane.id
                    )
                  }
                  onRemoveIndicator={(instId) =>
                    setActiveIndicators(
                      (prev) => prev.filter((i) => i.instanceId !== instId),
                      pane.id
                    )
                  }
                  onEditIndicator={(ind) => {
                    setActivePaneId(pane.id);
                    if (ind.defId === "liquidity_heatmap") {
                      setLiquidityModalOpen(true);
                    } else {
                      setEditingIndicator(ind);
                    }
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Bottom Dock Bar like TradingView */}
        <div className="bottom-dock-bar">
          <button
            type="button"
            className={`bottom-dock-tab ${pineEditorOpen ? "active" : ""}`}
            onClick={() => setPineEditorOpen((prev) => !prev)}
            title="Toggle Pine Editor"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            <span>Pine Editor</span>
          </button>
          <div className="bottom-dock-tab disabled" title="Strategy Tester (Coming Soon)">
            Strategy Tester
          </div>
          <div className="bottom-dock-tab disabled" title="Trading Panel (Coming Soon)">
            Trading Panel
          </div>
        </div>

        {/* Pine Editor Panel */}
        <PineEditor
          key={currentUser.id}
          open={pineEditorOpen}
          userId={currentUser.id}
          userRole={currentUser.role}
          savedScripts={savedScripts}
          candles={candles}
          interval={interval}
          onClose={() => setPineEditorOpen(false)}
          onAddIndicator={handleAddCustomPineIndicator}
          onScriptSaved={handleScriptSaved}
        />
      </div>

      {/* Right Watchlist Panel */}
      {showWatchlist && (
        <>
          <div
            className="watchlist-mobile-backdrop"
            onClick={() => setShowWatchlist(false)}
          />
          <Watchlist
            marketMode={marketMode}
            activeSymbol={symbol}
            watchlist={activeWatchlist}
            onSelectSymbol={handleSymbolChange}
            onRemoveSymbol={handleRemoveFromWatchlist}
            onAddSymbol={() => setSearchOpen(true)}
          />
        </>
      )}

      <SymbolSearch
        open={searchOpen}
        marketMode={marketMode}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSymbolChange}
      />

      <IndicatorModal
        open={indicatorModalOpen}
        currentUser={currentUser}
        savedScripts={savedScripts}
        activeIndicators={activeIndicators}
        favorites={favorites}
        onToggleFavorite={handleToggleFavorite}
        onClose={() => setIndicatorModalOpen(false)}
        onAddIndicator={handleAddIndicator}
        onRemoveIndicator={handleRemoveIndicator}
        onDeleteSavedScript={handleDeleteSavedScript}
        onEditSavedScript={(script) => {
          setIndicatorModalOpen(false);
          handleOpenInPineEditor(script.code, script.name, script.id);
        }}
        onEditIndicator={(ind) => {
          setIndicatorModalOpen(false);
          if (ind.defId === "liquidity_heatmap") {
            setLiquidityModalOpen(true);
          } else {
            setEditingIndicator(ind);
          }
        }}
      />

      <LiquidityHeatmapSettingsModal
        open={liquidityModalOpen}
        settings={liquiditySettings}
        latestData={liquidityData}
        onChange={handleUpdateLiquiditySettings}
        onClose={() => setLiquidityModalOpen(false)}
      />

      <IndicatorSettingsModal
        open={editingIndicator !== null}
        indicator={editingIndicator}
        candles={candles}
        interval={interval}
        onClose={() => setEditingIndicator(null)}
        onSave={handleUpdateIndicator}
        onOpenInPineEditor={handleOpenInPineEditor}
      />

      <SettingsModal
        open={settingsModalOpen}
        settings={settings}
        indicators={activeIndicators}
        onToggleIndicatorAlert={handleToggleIndicatorAlert}
        onClose={() => setSettingsModalOpen(false)}
        onApply={setSettings}
      />

      <TelegramSettingsModal
        open={telegramModalOpen}
        onClose={() => setTelegramModalOpen(false)}
      />

      <ProfileModal
        open={profileModalOpen}
        currentUser={currentUser}
        onClose={onCloseProfile}
        onUserUpdated={onUserUpdated}
      />

      {currentUser.role === "SUPER_ADMIN" && (
        <UserManagementModal
          open={usersModalOpen}
          currentUser={currentUser}
          onClose={onCloseUsers}
        />
      )}
    </div>
  );
}
