export type DrawingType =
  | "cursor"
  | "trendline"
  | "ray"
  | "info_line"
  | "extended_line"
  | "horizontal"
  | "horizontal_ray"
  | "vertical"
  | "crossline"
  | "parallel_channel"
  | "fib_retracement"
  | "fib_extension"
  | "xabcd"
  | "abcd"
  | "triangle"
  | "long_position"
  | "short_position"
  | "long_call"
  | "long_put"
  | "brush"
  | "highlighter"
  | "rectangle"
  | "circle"
  | "arrow"
  | "text"
  | "callout"
  | "price_label"
  | "icon_stamp"
  | "measure";

export interface DrawingPoint {
  time: number; // Unix timestamp in seconds
  price: number;
}

export interface ChartDrawing {
  id: string;
  type: DrawingType;
  p1: DrawingPoint;
  p2?: DrawingPoint; // For 2-point tools
  points?: DrawingPoint[]; // For brush, highlighter, xabcd, abcd, triangle
  color: string;
  lineWidth: number;
  lineStyle?: "solid" | "dashed" | "dotted";
  text?: string;
  iconGlyph?: string;
}
