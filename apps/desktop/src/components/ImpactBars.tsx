import { useTranslation } from "react-i18next";

import { CATEGORY_TOKEN } from "../lib/format";
import type { ItemRow } from "../lib/types";
import { useFormat } from "../lib/useFormat";

interface ImpactBarsProps {
  items: ItemRow[];
  denominator: number;
  contextName: string;
  selected: Set<number>;
  onToggle: (id: number) => void;
  onContextMenu?: (row: ItemRow, event: React.MouseEvent) => void;
}

export function ImpactBars({
  items,
  denominator,
  contextName,
  selected,
  onToggle,
  onContextMenu,
}: ImpactBarsProps) {
  const { t } = useTranslation();
  const format = useFormat();
  if (items.length === 0) return null;

  const sum = items.reduce(
    (accumulator, item) => accumulator + item.allocated,
    0,
  );
  const share = denominator > 0 ? (sum / denominator) * 100 : 0;
  const max = Math.max(...items.map((item) => item.allocated), 1);

  return (
    <article className="card card-pad flex flex-col gap-gutter-md">
      <header className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <h2 className="section-title">
            {t("largest.impactTitle", { count: items.length })}
          </h2>
          <p className="meta-text">
            {t("largest.impactDesc", {
              percent: format.percent(share, 1),
              name: contextName,
            })}
          </p>
        </div>
        <span className="font-mono text-title-lg text-secondary tabular-nums">
          {format.bytes(sum)}
        </span>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-md items-end pt-gutter-sm">
        {items.map((item) => {
          const height = Math.max(4, (item.allocated / max) * 100);
          const isSelected = selected.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(item.id)}
              onContextMenu={(event) => {
                if (!onContextMenu) return;
                event.preventDefault();
                onContextMenu(item, event);
              }}
              aria-pressed={isSelected}
              title={`${item.name} · ${format.bytes(item.allocated)}`}
              className={`flex flex-col gap-gutter-xs text-left rounded-sm p-1 transition-colors duration-state-change ${
                isSelected ? "bg-surface-variant" : "hover:bg-surface-low"
              }`}
            >
              <span className="font-mono text-mono-sm text-on-surface tabular-nums truncate">
                {format.bytes(item.allocated)}
              </span>
              <div className="w-full h-24 rounded-md bg-surface-low flex items-end overflow-hidden">
                <div
                  className="w-full rounded-t-sm"
                  style={{
                    height: `${height}%`,
                    backgroundColor: `var(--${CATEGORY_TOKEN[item.category]})`,
                  }}
                />
              </div>
              <span className="font-body text-body-sm text-on-surface truncate w-full">
                {item.name}
              </span>
              <span className="font-mono text-[10px] text-on-surface-variant truncate w-full">
                {format.shorten(item.path)}
              </span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
