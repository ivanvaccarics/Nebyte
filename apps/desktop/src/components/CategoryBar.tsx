interface CategoryBarEntry {
  key: string;
  label: string;
  bytes: number;
  percent: number;
  colorVar: string;
}

interface CategoryBarProps {
  entries: CategoryBarEntry[];
  ariaLabel: string;
  onSelect: (entry: CategoryBarEntry) => void;
  formatBytes: (bytes: number) => string;
}

export type { CategoryBarEntry };

export function CategoryBar({
  entries,
  ariaLabel,
  onSelect,
  formatBytes,
}: CategoryBarProps) {
  const visible = entries.filter((entry) => entry.bytes > 0);
  const total = visible.reduce((sum, entry) => sum + entry.bytes, 0);

  return (
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label={ariaLabel}
        className="flex h-4 w-full overflow-hidden rounded-full bg-surface-container"
      >
        {visible.map((entry) => (
          <button
            key={entry.key}
            type="button"
            title={entry.label}
            aria-label={`${entry.label} · ${formatBytes(entry.bytes)}`}
            onClick={() => onSelect(entry)}
            className="h-full cursor-pointer transition-opacity hover:opacity-80"
            style={{
              width: `${total > 0 ? (entry.bytes / total) * 100 : 0}%`,
              background: `var(${entry.colorVar})`,
            }}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => onSelect(entry)}
            className="group flex items-center gap-2 text-left cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: `var(${entry.colorVar})` }}
            />
            <span className="truncate font-body text-[12px] text-on-surface group-hover:underline">
              {entry.label}
            </span>
            <span className="ml-auto font-mono text-[11px] text-on-surface-variant tabular-nums">
              {formatBytes(entry.bytes)}
            </span>
            <span className="w-10 text-right font-mono text-[10px] text-on-surface-variant/70 tabular-nums">
              {entry.percent.toFixed(1)}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
