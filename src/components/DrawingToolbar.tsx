import type { DrawingType } from "../types/drawing";

interface DrawingToolbarProps {
  activeTool: DrawingType;
  drawingsCount: number;
  hasSelectedDrawing?: boolean;
  onSelectTool: (tool: DrawingType) => void;
  onDeleteSelected?: () => void;
  onClearDrawings: () => void;
}

export default function DrawingToolbar({
  activeTool,
  drawingsCount,
  hasSelectedDrawing = false,
  onDeleteSelected,
  onClearDrawings,
  onSelectTool,
}: DrawingToolbarProps) {
  const tools: { id: DrawingType; name: string; icon: React.ReactNode }[] = [
    {
      id: "cursor",
      name: "Crosshair / Cursor",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
        </svg>
      ),
    },
    {
      id: "trendline",
      name: "Trendline",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="5" cy="19" r="2" fill="currentColor" />
          <circle cx="19" cy="5" r="2" fill="currentColor" />
          <line x1="5" y1="19" x2="19" y2="5" />
        </svg>
      ),
    },
    {
      id: "horizontal",
      name: "Horizontal Line",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="2" y1="12" x2="22" y2="12" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      ),
    },
    {
      id: "vertical",
      name: "Vertical Line",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="12" y1="2" x2="12" y2="22" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      ),
    },
    {
      id: "rectangle",
      name: "Rectangle / Zone",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="6" width="16" height="12" rx="1" fill="currentColor" fillOpacity="0.15" />
        </svg>
      ),
    },
    {
      id: "measure",
      name: "Measure (Price & Date Range)",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0z" />
          <path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2" />
        </svg>
      ),
    },
  ];

  return (
    <div className="drawing-toolbar">
      {tools.map((t) => {
        const isActive = activeTool === t.id;
        return (
          <button
            key={t.id}
            type="button"
            className={`drawing-tool-btn ${isActive ? "active" : ""}`}
            onClick={() => onSelectTool(t.id)}
            title={t.name}
          >
            {t.icon}
          </button>
        );
      })}

      <div className="drawing-toolbar-divider" />

      {/* Delete selected drawing or clear all drawings */}
      <button
        type="button"
        className={`drawing-tool-btn trash-btn ${hasSelectedDrawing ? "active" : ""}`}
        onClick={() => {
          if (hasSelectedDrawing && onDeleteSelected) {
            onDeleteSelected();
          } else {
            onClearDrawings();
          }
        }}
        disabled={drawingsCount === 0}
        title={
          hasSelectedDrawing
            ? "Delete selected drawing"
            : drawingsCount > 0
              ? `Clear all drawings (${drawingsCount})`
              : "No drawings to clear"
        }
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
    </div>
  );
}
