import { useFormat } from "../lib/useFormat";

export interface UsageSegment {
  key: string;
  label: string;
  bytes: number;
  color: string;
}

interface UsageBarProps {
  segments: UsageSegment[];
  capacity: number;
  height?: string;
  ariaLabel: string;
}

/// Widths are always relative to capacity, so categories plus the unscanned
/// remainder never add up to more than the volume (OVR-02).
export function UsageBar({
  segments,
  capacity,
  height = "h-2.5",
  ariaLabel,
}: UsageBarProps) {
  const format = useFormat();
  const total = segments.reduce((sum, segment) => sum + segment.bytes, 0);
  const overflow = total > capacity * 1.0001;
  return (
    <div
      className={`w-full ${height} rounded-full bg-surface-container overflow-hidden flex gap-0.5`}
      role="img"
      aria-label={ariaLabel}
    >
      {segments.map((segment) => {
        const width =
          capacity > 0 ? Math.min(100, (segment.bytes / capacity) * 100) : 0;
        if (width <= 0) return null;
        return (
          <span
            key={segment.key}
            className="h-full"
            style={{ width: `${width}%`, backgroundColor: segment.color }}
            title={`${segment.label}: ${format.bytes(segment.bytes)}`}
          />
        );
      })}
      {overflow ? <span className="sr-only">{ariaLabel}</span> : null}
    </div>
  );
}
