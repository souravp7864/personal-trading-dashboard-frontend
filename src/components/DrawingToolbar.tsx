import { useCallback, useEffect, useRef, useState } from "react";
import type { DrawingType } from "../types/drawing";

interface ToolSubItem {
  id: DrawingType;
  name: string;
  section: string;
  shortcut?: string;
  iconGlyph?: string;
  icon: React.ReactNode;
}

interface ToolGroup {
  groupId: string;
  defaultTool: DrawingType;
  name: string;
  items: ToolSubItem[];
}

interface DrawingToolbarProps {
  activeTool: DrawingType;
  activeIconGlyph?: string;
  drawingsCount: number;
  hasSelectedDrawing?: boolean;
  magnetEnabled?: boolean;
  stayInDrawingMode?: boolean;
  lockAllDrawings?: boolean;
  hideAllDrawings?: boolean;
  onSelectTool: (tool: DrawingType, iconGlyph?: string) => void;
  onToggleMagnet?: () => void;
  onToggleStayInMode?: () => void;
  onToggleLockAll?: () => void;
  onToggleHideAll?: () => void;
  onDeleteSelected?: () => void;
  onClearDrawings: () => void;
}

const Ico = {
  cursor: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="12" y1="2" x2="12" y2="9" />
      <line x1="12" y1="15" x2="12" y2="22" />
      <line x1="2" y1="12" x2="9" y2="12" />
      <line x1="15" y1="12" x2="22" y2="12" />
    </svg>
  ),
  trendline: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="5" cy="19" r="2.2" />
      <circle cx="19" cy="5" r="2.2" />
      <line x1="6.6" y1="17.4" x2="17.4" y2="6.6" />
    </svg>
  ),
  ray: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="5" cy="19" r="2.2" />
      <circle cx="13" cy="11" r="2.2" />
      <line x1="6.6" y1="17.4" x2="21" y2="3" />
    </svg>
  ),
  infoLine: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="5" cy="17" r="2" />
      <circle cx="17" cy="5" r="2" />
      <line x1="6.5" y1="15.5" x2="15.5" y2="6.5" />
      <rect x="12" y="13" width="9" height="6" rx="1.5" />
    </svg>
  ),
  extended: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="2" y1="22" x2="22" y2="2" />
      <circle cx="8" cy="16" r="2" fill="var(--bg-secondary)" />
      <circle cx="16" cy="8" r="2" fill="var(--bg-secondary)" />
    </svg>
  ),
  horizontal: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="2" y1="12" x2="22" y2="12" />
      <circle cx="12" cy="12" r="2.2" fill="var(--bg-secondary)" />
    </svg>
  ),
  horizontalRay: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="5" cy="12" r="2.2" />
      <line x1="7.2" y1="12" x2="22" y2="12" />
    </svg>
  ),
  vertical: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="12" y1="2" x2="12" y2="22" />
      <circle cx="12" cy="12" r="2.2" fill="var(--bg-secondary)" />
    </svg>
  ),
  crossline: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="12" y1="2" x2="12" y2="22" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <circle cx="12" cy="12" r="2.2" fill="var(--bg-secondary)" />
    </svg>
  ),
  channel: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="4" y1="15" x2="16" y2="4" />
      <line x1="8" y1="20" x2="20" y2="9" />
      <circle cx="10" cy="9.5" r="1.5" fill="currentColor" />
      <circle cx="14" cy="14.5" r="1.5" fill="currentColor" />
    </svg>
  ),
  fib: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <circle cx="17" cy="10" r="2" fill="var(--bg-secondary)" />
      <circle cx="6" cy="18" r="2" fill="var(--bg-secondary)" />
    </svg>
  ),
  xabcd: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <polyline points="4,18 9,7 13,13 18,6 20,16" />
      <line x1="4" y1="18" x2="13" y2="13" strokeDasharray="2 2" />
      <line x1="9" y1="7" x2="18" y2="6" strokeDasharray="2 2" />
      <circle cx="4" cy="18" r="1.8" fill="var(--bg-secondary)" />
      <circle cx="9" cy="7" r="1.8" fill="var(--bg-secondary)" />
      <circle cx="13" cy="13" r="1.8" fill="var(--bg-secondary)" />
      <circle cx="18" cy="6" r="1.8" fill="var(--bg-secondary)" />
      <circle cx="20" cy="16" r="1.8" fill="var(--bg-secondary)" />
    </svg>
  ),
  triangle: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <polygon points="12,5 20,18 4,18" fill="currentColor" fillOpacity="0.12" />
    </svg>
  ),
  longPos: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" strokeDasharray="3 2" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <path d="M10 9v5h4" />
    </svg>
  ),
  shortPos: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" strokeDasharray="3 2" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <path d="M14 9h-4v3h4v3h-4" />
    </svg>
  ),
  longCall: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="2.5 2.5" />
      <polyline points="3,17 11,17 20,6" />
    </svg>
  ),
  longPut: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="2.5 2.5" />
      <polyline points="4,6 13,17 21,17" />
    </svg>
  ),
  brush: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" />
      <path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />
    </svg>
  ),
  rectangle: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="4" y="6" width="16" height="12" rx="1" fill="currentColor" fillOpacity="0.14" />
    </svg>
  ),
  circle: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.14" />
    </svg>
  ),
  arrow: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <line x1="5" y1="19" x2="19" y2="5" />
      <polyline points="11,5 19,5 19,13" />
    </svg>
  ),
  text: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 6h14M12 6v13M9 19h6" />
    </svg>
  ),
  callout: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 5h16v10H9l-4 4v-4H4z" />
    </svg>
  ),
  iconStamp: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="10" r="1" fill="currentColor" />
      <circle cx="15" cy="10" r="1" fill="currentColor" />
      <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" />
    </svg>
  ),
  measure: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0z" />
      <path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2" />
    </svg>
  ),
};

const TOOL_GROUPS: ToolGroup[] = [
  {
    groupId: "cursor",
    defaultTool: "cursor",
    name: "Crosshair / Cursor",
    items: [
      { id: "cursor", name: "Crosshair", section: "CURSORS", icon: Ico.cursor },
    ],
  },
  {
    groupId: "trendline",
    defaultTool: "trendline",
    name: "Trendline Tools",
    items: [
      { id: "trendline", name: "Trendline", section: "LINES", shortcut: "Alt + T", icon: Ico.trendline },
      { id: "ray", name: "Ray", section: "LINES", icon: Ico.ray },
      { id: "info_line", name: "Info Line", section: "LINES", icon: Ico.infoLine },
      { id: "extended_line", name: "Extended Line", section: "LINES", icon: Ico.extended },
      { id: "horizontal", name: "Horizontal Line", section: "LINES", shortcut: "Alt + H", icon: Ico.horizontal },
      { id: "horizontal_ray", name: "Horizontal Ray", section: "LINES", shortcut: "Alt + J", icon: Ico.horizontalRay },
      { id: "vertical", name: "Vertical Line", section: "LINES", shortcut: "Alt + V", icon: Ico.vertical },
      { id: "crossline", name: "Crossline", section: "LINES", shortcut: "Alt + C", icon: Ico.crossline },
      { id: "parallel_channel", name: "Parallel Channel", section: "CHANNELS", icon: Ico.channel },
    ],
  },
  {
    groupId: "fib",
    defaultTool: "fib_retracement",
    name: "Fib Retracement",
    items: [
      { id: "fib_retracement", name: "Fib Retracement", section: "FIBONACCI", icon: Ico.fib },
      { id: "fib_extension", name: "Trend-Based Fib Extension", section: "FIBONACCI", icon: Ico.fib },
    ],
  },
  {
    groupId: "pattern",
    defaultTool: "xabcd",
    name: "XABCD Pattern",
    items: [
      { id: "xabcd", name: "XABCD Pattern", section: "PATTERNS", icon: Ico.xabcd },
      { id: "abcd", name: "ABCD Pattern", section: "PATTERNS", icon: Ico.xabcd },
      { id: "triangle", name: "Triangle Pattern", section: "PATTERNS", icon: Ico.triangle },
    ],
  },
  {
    groupId: "position",
    defaultTool: "long_position",
    name: "Long / Short Position",
    items: [
      { id: "long_position", name: "Long Position", section: "PROJECTION", icon: Ico.longPos },
      { id: "short_position", name: "Short Position", section: "PROJECTION", icon: Ico.shortPos },
    ],
  },
  {
    groupId: "options",
    defaultTool: "long_call",
    name: "Trade Options",
    items: [
      { id: "long_call", name: "Long Call", section: "TRADE OPTIONS", icon: Ico.longCall },
      { id: "long_put", name: "Long Put", section: "TRADE OPTIONS", icon: Ico.longPut },
    ],
  },
  {
    groupId: "brush",
    defaultTool: "brush",
    name: "Brush & Geometric Shapes",
    items: [
      { id: "brush", name: "Brush", section: "BRUSH", icon: Ico.brush },
      { id: "highlighter", name: "Highlighter", section: "BRUSH", icon: Ico.brush },
      { id: "rectangle", name: "Rectangle", section: "SHAPES", icon: Ico.rectangle },
      { id: "circle", name: "Circle", section: "SHAPES", icon: Ico.circle },
      { id: "arrow", name: "Arrow", section: "SHAPES", icon: Ico.arrow },
    ],
  },
  {
    groupId: "text",
    defaultTool: "text",
    name: "Annotation / Text",
    items: [
      { id: "text", name: "Text", section: "TEXT", icon: Ico.text },
      { id: "callout", name: "Callout", section: "TEXT", icon: Ico.callout },
      { id: "price_label", name: "Price Label", section: "TEXT", icon: Ico.infoLine },
    ],
  },
  {
    groupId: "icon",
    defaultTool: "icon_stamp",
    name: "Icons & Stickers",
    items: [
      { id: "icon_stamp", name: "Star ★", section: "ICONS", iconGlyph: "★", icon: <span className="tool-glyph">★</span> },
      { id: "icon_stamp", name: "Bullish ▲", section: "ICONS", iconGlyph: "▲", icon: <span className="tool-glyph" style={{ color: "#26a69a" }}>▲</span> },
      { id: "icon_stamp", name: "Bearish ▼", section: "ICONS", iconGlyph: "▼", icon: <span className="tool-glyph" style={{ color: "#ef5350" }}>▼</span> },
      { id: "icon_stamp", name: "Target 🎯", section: "ICONS", iconGlyph: "🎯", icon: <span className="tool-glyph">🎯</span> },
      { id: "icon_stamp", name: "Breakout ⚡", section: "ICONS", iconGlyph: "⚡", icon: <span className="tool-glyph">⚡</span> },
      { id: "icon_stamp", name: "Hot 🔥", section: "ICONS", iconGlyph: "🔥", icon: <span className="tool-glyph">🔥</span> },
      { id: "icon_stamp", name: "Check ✓", section: "ICONS", iconGlyph: "✓", icon: <span className="tool-glyph" style={{ color: "#26a69a" }}>✓</span> },
    ],
  },
  {
    groupId: "measure",
    defaultTool: "measure",
    name: "Measure (Price & Date Range)",
    items: [
      { id: "measure", name: "Measure", section: "MEASURE", icon: Ico.measure },
    ],
  },
];

export default function DrawingToolbar({
  activeTool,
  activeIconGlyph = "★",
  drawingsCount,
  hasSelectedDrawing = false,
  magnetEnabled = false,
  stayInDrawingMode = false,
  lockAllDrawings = false,
  hideAllDrawings = false,
  onSelectTool,
  onToggleMagnet,
  onToggleStayInMode,
  onToggleLockAll,
  onToggleHideAll,
  onDeleteSelected,
  onClearDrawings,
}: DrawingToolbarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [openFlyout, setOpenFlyout] = useState<{
    groupId: string;
    top: number;
    left: number;
  } | null>(null);

  const [lastToolByGroup, setLastToolByGroup] = useState<Record<string, DrawingType>>(() => {
    const init: Record<string, DrawingType> = {};
    for (const g of TOOL_GROUPS) init[g.groupId] = g.defaultTool;
    return init;
  });

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollUp(el.scrollTop > 4);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  useEffect(() => {
    if (!openFlyout) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest(".drawing-flyout-menu, .drawing-tool-group-wrap")) {
        setOpenFlyout(null);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [openFlyout]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ top: delta, behavior: "smooth" });
  };

  const openGroupFlyout = (groupId: string, anchorEl: HTMLElement) => {
    if (openFlyout?.groupId === groupId) {
      setOpenFlyout(null);
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    const maxTop = Math.max(12, window.innerHeight - 340);
    setOpenFlyout({
      groupId,
      top: Math.min(rect.top, maxTop),
      left: rect.right + 6,
    });
  };

  const flyoutGroup = openFlyout
    ? TOOL_GROUPS.find((g) => g.groupId === openFlyout.groupId) ?? null
    : null;

  return (
    <div ref={toolbarRef} className="drawing-toolbar">
      {canScrollUp && (
        <button
          type="button"
          className="drawing-scroll-btn top"
          onClick={() => scrollByAmount(-120)}
          title="Scroll tools up"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>
      )}

      <div
        ref={scrollRef}
        className="drawing-toolbar-scroll"
        onScroll={updateScrollState}
      >
        {TOOL_GROUPS.map((group) => {
          const hasSubmenu = group.items.length > 1;
          const rememberedId = lastToolByGroup[group.groupId] ?? group.defaultTool;
          const activeItem =
            group.items.find((it) => it.id === activeTool) ??
            group.items.find((it) => it.id === rememberedId) ??
            group.items[0];
          const isGroupActive = group.items.some((it) => it.id === activeTool);

          return (
            <div
              key={group.groupId}
              className={`drawing-tool-group-wrap ${hasSubmenu ? "has-submenu" : ""}`}
            >
              <button
                type="button"
                className={`drawing-tool-btn ${isGroupActive ? "active" : ""}`}
                onClick={() => {
                  onSelectTool(
                    activeItem.id,
                    activeItem.id === "icon_stamp" ? activeIconGlyph : activeItem.iconGlyph
                  );
                  setOpenFlyout(null);
                }}
                title={activeItem.name}
              >
                {activeItem.id === "icon_stamp" ? Ico.iconStamp : activeItem.icon}
              </button>

              {hasSubmenu && (
                <button
                  type="button"
                  className={`drawing-tool-arrow-btn ${openFlyout?.groupId === group.groupId ? "open" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openGroupFlyout(group.groupId, e.currentTarget.parentElement ?? e.currentTarget);
                  }}
                  title={`${group.name} options`}
                  aria-label={`More ${group.name}`}
                >
                  <svg width="8" height="10" viewBox="0 0 8 10" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <polyline points="2,2 6,5 2,8" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}

        <div className="drawing-toolbar-divider" />

        {/* Magnet Mode */}
        <button
          type="button"
          className={`drawing-tool-btn ${magnetEnabled ? "active" : ""}`}
          onClick={onToggleMagnet}
          title={magnetEnabled ? "Magnet Mode: ON (Snaps to OHLC)" : "Magnet Mode: OFF"}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M6 3v7a6 6 0 0 0 12 0V3" />
            <path d="M6 7h4M14 7h4" />
          </svg>
        </button>

        {/* Stay in Drawing Mode */}
        <button
          type="button"
          className={`drawing-tool-btn ${stayInDrawingMode ? "active" : ""}`}
          onClick={onToggleStayInMode}
          title={stayInDrawingMode ? "Stay in Drawing Mode: ON" : "Stay in Drawing Mode: OFF"}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>

        {/* Lock All Drawings */}
        <button
          type="button"
          className={`drawing-tool-btn ${lockAllDrawings ? "active" : ""}`}
          onClick={onToggleLockAll}
          title={lockAllDrawings ? "Unlock All Drawings" : "Lock All Drawings"}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            {lockAllDrawings ? (
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            ) : (
              <path d="M8 11V7a4 4 0 0 1 7.4-2" />
            )}
          </svg>
        </button>

        {/* Hide All Drawings */}
        <button
          type="button"
          className={`drawing-tool-btn ${hideAllDrawings ? "active" : ""}`}
          onClick={onToggleHideAll}
          title={hideAllDrawings ? "Show All Drawings" : "Hide All Drawings"}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {hideAllDrawings && <line x1="3" y1="21" x2="21" y2="3" />}
          </svg>
        </button>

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
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </svg>
        </button>
      </div>

      {canScrollDown && (
        <button
          type="button"
          className="drawing-scroll-btn bottom"
          onClick={() => scrollByAmount(120)}
          title="Scroll tools down"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      )}

      {/* Flyout Submenu */}
      {openFlyout && flyoutGroup && (
        <div
          className="drawing-flyout-menu"
          style={{
            top: openFlyout.top,
            left: openFlyout.left,
          }}
        >
          <div className="drawing-flyout-mobile-header">
            <span>{flyoutGroup.name}</span>
            <button
              type="button"
              className="drawing-flyout-close"
              onClick={() => setOpenFlyout(null)}
            >
              ✕
            </button>
          </div>
          {flyoutGroup.items.map((item, idx) => {
            const prevSection = idx > 0 ? flyoutGroup.items[idx - 1].section : null;
            const showSection = item.section !== prevSection;
            const isSelected =
              item.id === activeTool &&
              (item.id !== "icon_stamp" || item.iconGlyph === activeIconGlyph);
            return (
              <div key={`${item.id}_${item.name}`}>
                {showSection && (
                  <div className="drawing-flyout-section">{item.section}</div>
                )}
                <button
                  type="button"
                  className={`drawing-flyout-item ${isSelected ? "active" : ""}`}
                  onClick={() => {
                    setLastToolByGroup((prev) => ({
                      ...prev,
                      [flyoutGroup.groupId]: item.id,
                    }));
                    onSelectTool(item.id, item.iconGlyph);
                    setOpenFlyout(null);
                  }}
                >
                  <span className="drawing-flyout-icon">{item.icon}</span>
                  <span className="drawing-flyout-label">{item.name}</span>
                  {item.shortcut && (
                    <span className="drawing-flyout-shortcut">{item.shortcut}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
