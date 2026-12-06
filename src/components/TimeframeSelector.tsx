import { INTERVALS, type Interval } from "../types/market";

interface TimeframeSelectorProps {
  selected: Interval;
  onChange: (interval: Interval) => void;
}

export default function TimeframeSelector({
  selected,
  onChange,
}: TimeframeSelectorProps) {
  return (
    <div className="timeframe-selector">
      {INTERVALS.map((tf) => (
        <button
          key={tf}
          className={`tf-btn ${selected === tf ? "active" : ""}`}
          onClick={() => onChange(tf)}
        >
          {tf}
        </button>
      ))}
    </div>
  );
}
