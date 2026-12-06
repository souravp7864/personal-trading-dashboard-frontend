import type { Interval } from "./market";
import type { ActiveIndicator, ChartType } from "./chart";

export interface GridCellSpec {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
}

export interface LayoutPreset {
  id: string;
  count: number;
  cols: number;
  rows: number;
  cells: GridCellSpec[];
}

export interface LayoutSyncOptions {
  symbol: boolean;
  interval: boolean;
  crosshair: boolean;
  time: boolean;
  indicators: boolean;
  chartType: boolean;
}

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  interval: Interval;
  chartType: ChartType;
  activeIndicators: ActiveIndicator[];
}

export const DEFAULT_LAYOUT_SYNC: LayoutSyncOptions = {
  symbol: false,
  interval: false,
  crosshair: false,
  time: false,
  indicators: false,
  chartType: false,
};

function uniformGrid(id: string, cols: number, rows: number): LayoutPreset {
  const cells: GridCellSpec[] = [];
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      cells.push({ colStart: c, colSpan: 1, rowStart: r, rowSpan: 1 });
    }
  }
  return { id, count: cols * rows, cols, rows, cells };
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  // 1
  uniformGrid("1", 1, 1),

  // 2
  uniformGrid("2v", 2, 1),
  uniformGrid("2h", 1, 2),

  // 3
  uniformGrid("3v", 3, 1),
  uniformGrid("3h", 1, 3),
  {
    id: "3_1L_2R",
    count: 3,
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 2 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: "3_2L_1R",
    count: 3,
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 2 },
    ],
  },
  {
    id: "3_1T_2B",
    count: 3,
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: "3_2T_1B",
    count: 3,
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 4
  uniformGrid("4_2x2", 2, 2),
  uniformGrid("4h", 1, 4),
  uniformGrid("4v", 4, 1),
  {
    id: "4_1L_3R",
    count: 4,
    cols: 2,
    rows: 3,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 3 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
    ],
  },
  {
    id: "4_3L_1R",
    count: 4,
    cols: 2,
    rows: 3,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 3 },
    ],
  },
  {
    id: "4_1T_3B",
    count: 4,
    cols: 3,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: "4_3T_1B",
    count: 4,
    cols: 3,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 5
  {
    id: "5_2T_3B",
    count: 5,
    cols: 6,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 5, colSpan: 2, rowStart: 2, rowSpan: 1 },
    ],
  },
  uniformGrid("5v", 5, 1),
  uniformGrid("5h", 1, 5),
  {
    id: "5_1L_4R",
    count: 5,
    cols: 2,
    rows: 4,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 4 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 4, rowSpan: 1 },
    ],
  },
  {
    id: "5_1T_4B",
    count: 5,
    cols: 4,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 6
  uniformGrid("6_3x2", 3, 2),
  uniformGrid("6v", 6, 1),
  uniformGrid("6h", 1, 6),
  uniformGrid("6_2x3", 2, 3),

  // 7
  {
    id: "7_3T_4B",
    count: 7,
    cols: 12,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },
  uniformGrid("7v", 7, 1),

  // 8
  uniformGrid("8_4x2", 4, 2),
  uniformGrid("8_2x4", 2, 4),
  uniformGrid("8v", 8, 1),
  uniformGrid("8h", 1, 8),

  // 9
  uniformGrid("9_3x3", 3, 3),
  uniformGrid("9v", 9, 1),
  uniformGrid("9h", 1, 9),

  // 10
  uniformGrid("10_5x2", 5, 2),
  uniformGrid("10_2x5", 2, 5),

  // 12
  uniformGrid("12_4x3", 4, 3),
  uniformGrid("12_3x4", 3, 4),

  // 14
  uniformGrid("14_7x2", 7, 2),

  // 16
  uniformGrid("16_4x4", 4, 4),
];

export function getLayoutPreset(id: string): LayoutPreset {
  return LAYOUT_PRESETS.find((p) => p.id === id) || LAYOUT_PRESETS[0];
}
