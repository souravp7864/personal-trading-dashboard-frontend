export type DrawingType =
  | "cursor"
  | "trendline"
  | "horizontal"
  | "vertical"
  | "rectangle"
  | "measure";

export interface DrawingPoint {
  time: number; // Unix timestamp in seconds
  price: number;
}

export interface ChartDrawing {
  id: string;
  type: DrawingType;
  p1: DrawingPoint;
  p2?: DrawingPoint; // For trendline, rectangle, measure
  color: string;
  lineWidth: number;
  lineStyle?: "solid" | "dashed" | "dotted";
  text?: string;
}
