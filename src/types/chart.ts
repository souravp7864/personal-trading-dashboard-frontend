export type ChartType =
  | "candles"
  | "bars"
  | "hollow"
  | "line"
  | "area"
  | "baseline"
  | "heikin_ashi"
  | "columns";

export type IndicatorCategory = "overlay" | "oscillator" | "volume";

export interface IndicatorDefinition {
  id: string;
  name: string;
  shortName: string;
  category: IndicatorCategory;
  description: string;
  group: string;
  sidebarCategory?: "My scripts" | "Purchased" | "Technicals" | "Fundamentals" | "Editors' picks" | "Top" | "Trending";
  pill?: "Indicators" | "Strategies" | "Profiles" | "Patterns" | "Options";
  author?: string;
  params: Record<string, number | string | boolean>;
  colors: Record<string, string>;
  isPro?: boolean;
  pineScript?: string;
}

export interface PineCustomPlot {
  id?: string;
  title: string;
  color: string;
  lineWidth: number;
  data: { time: number; value: number; color?: string }[];
  visible?: boolean;
  lineStyle?: "solid" | "dashed" | "dotted";
  plotType?: "line" | "histogram" | "step";
  autoscale?: boolean;
}

export interface IndicatorVisibilityRules {
  ticks: boolean;
  seconds: { enabled: boolean; min: number; max: number };
  minutes: { enabled: boolean; min: number; max: number };
  hours: { enabled: boolean; min: number; max: number };
  days: { enabled: boolean; min: number; max: number };
  weeks: { enabled: boolean; min: number; max: number };
  months: { enabled: boolean; min: number; max: number };
  ranges: boolean;
}

export interface PineCustomHLine {
  price: number;
  color: string;
  title?: string;
}

export interface PineCustomLabel {
  id: string;
  price: number;
  text: string;
  color: string;
}

export interface PineCustomMarker {
  time: number;
  position: "aboveBar" | "belowBar" | "inBar";
  color: string;
  shape: "arrowUp" | "arrowDown" | "circle" | "square";
  text?: string;
  size?: number;
}

export interface PineCustomFill {
  plot1Id: string;
  plot2Id: string;
  color: string;
  colorSeries?: string[];
  title?: string;
}

export interface PineCustomBarColor {
  time: number;
  color: string;
}

export interface PineCustomBgColor {
  time: number;
  color: string;
}

export interface PineAlertCondition {
  id: string;
  title: string;
  message: string;
  enabled: boolean;
  triggerTimes: number[];
  triggeredOnLatest: boolean;
}

export interface PineInputDefinition {
  id: string;
  name: string;
  type: "int" | "float" | "bool" | "color" | "string" | "timeframe";
  defval: number | boolean | string;
  minval?: number;
  maxval?: number;
  step?: number;
  group?: string;
  inline?: string;
  options?: (string | number)[];
}

export interface PineDiagnosticCondition {
  name: string;
  value: boolean;
  details?: string;
}

export interface PineDiagnosticInfo {
  version: number;
  timeframe: string;
  is1H: boolean;
  confirmed: boolean;
  ema100Val?: number;
  ema200Val?: number;
  volSmaVal?: number;
  currentClose: number;
  currentOpen: number;
  currentHigh: number;
  currentLow: number;
  currentVolume: number;
  prevHigh: number;
  prevLow: number;
  prevVolume: number;
  greenCandle: boolean;
  redCandle: boolean;
  breakoutHigh: boolean;
  breakoutLow: boolean;
  bullishTrend: boolean;
  bearishTrend: boolean;
  volCondition: boolean;
  buyCondition: boolean;
  sellCondition: boolean;
  totalBuySignals: number;
  totalSellSignals: number;
  conditions: PineDiagnosticCondition[];
}

export interface MarkerStyleConfig {
  visible: boolean;
  location: string;
  shape: string;
}

export interface ActiveIndicator {
  instanceId: string;
  defId: string;
  name: string;
  shortName: string;
  category: IndicatorCategory;
  visible: boolean;
  params: Record<string, number | string | boolean>;
  colors: Record<string, string>;
  customPlots?: PineCustomPlot[];
  customHLines?: PineCustomHLine[];
  customLabels?: PineCustomLabel[];
  customMarkers?: PineCustomMarker[];
  customFills?: PineCustomFill[];
  customBarColors?: PineCustomBarColor[];
  customBgColors?: PineCustomBgColor[];
  customAlerts?: PineAlertCondition[];
  inputDefs?: PineInputDefinition[];
  inputOverrides?: Record<string, number | boolean | string>;
  markerStyles?: Record<string, MarkerStyleConfig>;
  showPaneLabels?: boolean;
  labelsOnPriceScale?: boolean;
  valuesInStatusLine?: boolean;
  inputsInStatusLine?: boolean;
  precision?: string;
  visibilityRules?: IndicatorVisibilityRules;
  diagnostics?: PineDiagnosticInfo;
  pineScript?: string;
}

export interface IndicatorPlotPoint {
  time: number;
  value?: number;
  // Multi-line points (e.g. Bollinger, MACD, Ichimoku)
  upper?: number;
  middle?: number;
  lower?: number;
  macd?: number;
  signal?: number;
  hist?: number;
  k?: number;
  d?: number;
  tenkan?: number;
  kijun?: number;
  senkouA?: number;
  senkouB?: number;
  chikou?: number;
}
