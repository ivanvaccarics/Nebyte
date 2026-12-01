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
    <article className="card p-6 flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-label text-[9.5px] font-bold uppercase tracking-[0.14em] text-on-surface-variant/70">
            {t("largest.impactTitle", { count: items.length })}
          </span>
          <h2 className="section-title mt-1">
            {t("largest.impactTitle", { count: items.length })}
          </h2>
          <p className="meta-text">
            {t("largest.impactDesc", {
              percent: format.percent(share, 1),
              name: contextName,
            })}
          </p>
        </div>
        <span className="font-mono text-[15px] font-semibold text-secondary tabular-nums">
          {format.bytes(sum)}
        </span>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        {items.map((item) => {
          const height = Math.max(6, (item.allocated / max) * 100);
          const isSelected = selected.has(item.id);
          const color = `var(--${CATEGORY_TOKEN[item.category]})`;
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
              className={`group flex min-w-0 flex-col gap-2 rounded-lg p-1.5 text-left transition-colors duration-state-change ${
                isSelected
                  ? "bg-primary/[0.06] ring-2 ring-primary/40"
                  : "hover:bg-surface-low"
              }`}
            >
              <span className="font-mono text-[10px] font-semibold text-on-surface-variant tabular-nums truncate">
                {format.bytes(item.allocated)}
              </span>
              <div className="flex h-[104px] w-full items-end">
                <div
                  className="relative w-full overflow-hidden rounded-t-lg"
                  style={{ height: `${height}%`, backgroundColor: color }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-3 bg-white/10"
                  />
                </div>
              </div>
              <span className="font-body text-[10.5px] font-semibold text-on-surface truncate w-full">
                {item.name}
              </span>
              <span className="font-mono text-[9.5px] text-on-surface-variant/80 truncate w-full">
                {format.shorten(item.path)}
              </span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
