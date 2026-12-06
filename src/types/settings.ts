export interface ChartSettings {
  // Symbol / Candles
  colorBarsOnPrevClose: boolean;
  bodyEnabled: boolean;
  bodyUpColor: string;
  bodyDownColor: string;
  bordersEnabled: boolean;
  bordersUpColor: string;
  bordersDownColor: string;
  wickEnabled: boolean;
  wickUpColor: string;
  wickDownColor: string;
  adjustForDividends: boolean;
  precision: "default" | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
  timezone: string;

  // Status line
  showStatusLine: boolean;
  showOHLC: boolean;
  showVolume: boolean;
  showChangePercent: boolean;

  // Scales and lines
  showBidAsk: boolean;
  showHighLow: boolean;
  showPrevClose: boolean;
  showCountdownToBarClose: boolean;
  scaleMarginTop: number;
  scaleMarginBottom: number;
  rightPriceScale: boolean;
  leftPriceScale: boolean;
  logScale: boolean;
  percentageScale: boolean;

  // Canvas
  backgroundColor: string;
  gridLinesColor: string;
  crosshairColor: string;
  textColor: string;
  showGridLines: boolean;
  showCrosshair: boolean;
  showWatermark: boolean;
  watermarkText: string;

  // Alerts
  alertSoundEnabled: boolean;
  alertPopupEnabled: boolean;
  alertEmailEnabled: boolean;

  // Events
  showDividends: boolean;
  showEarnings: boolean;
  showSplits: boolean;
  showIdeas: boolean;
  ideasFilter: "all" | "followed" | "my";
  sessionBreaksEnabled: boolean;
  sessionBreaksColor: string;
  sessionBreaksLineStyle: "dashed" | "dotted" | "solid";
  showEconomicEvents: boolean;
  economicOnlyFuture: boolean;
  economicEventBreaks: boolean;
  economicEventBreaksColor: string;
  economicEventBreaksLineStyle: "dashed" | "dotted" | "solid";
  showLatestNews: boolean;
  newsNotification: boolean;
}

export const DEFAULT_SETTINGS_TEMPLATE_KEY = "cryptoChart_defaultSettingsTemplate";

export function loadDefaultSettingsTemplate(): ChartSettings {
  try {
    const saved = localStorage.getItem(DEFAULT_SETTINGS_TEMPLATE_KEY);
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

export const DEFAULT_SETTINGS: ChartSettings = {
  colorBarsOnPrevClose: false,
  bodyEnabled: true,
  bodyUpColor: "#26a69a",
  bodyDownColor: "#ef5350",
  bordersEnabled: true,
  bordersUpColor: "#26a69a",
  bordersDownColor: "#ef5350",
  wickEnabled: true,
  wickUpColor: "#26a69a",
  wickDownColor: "#ef5350",
  adjustForDividends: false,
  precision: "default",
  timezone: "Asia/Kolkata",
  showStatusLine: true,
  showOHLC: true,
  showVolume: true,
  showChangePercent: true,
  showBidAsk: false,
  showHighLow: true,
  showPrevClose: true,
  showCountdownToBarClose: true,
  scaleMarginTop: 10,
  scaleMarginBottom: 8,
  rightPriceScale: true,
  leftPriceScale: false,
  logScale: false,
  percentageScale: false,
  backgroundColor: "#131722",
  gridLinesColor: "#363a45",
  crosshairColor: "#758696",
  textColor: "#d1d4dc",
  showGridLines: true,
  showCrosshair: true,
  showWatermark: false,
  watermarkText: "CryptoChart",
  alertSoundEnabled: false,
  alertPopupEnabled: true,
  alertEmailEnabled: false,
  showDividends: true,
  showEarnings: true,
  showSplits: true,
  showIdeas: false,
  ideasFilter: "all",
  sessionBreaksEnabled: true,
  sessionBreaksColor: "#2962ff",
  sessionBreaksLineStyle: "dashed",
  showEconomicEvents: true,
  economicOnlyFuture: true,
  economicEventBreaks: false,
  economicEventBreaksColor: "#787b86",
  economicEventBreaksLineStyle: "dashed",
  showLatestNews: true,
  newsNotification: false,
};
