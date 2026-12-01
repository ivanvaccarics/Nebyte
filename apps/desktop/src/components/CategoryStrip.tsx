import { useTranslation } from "react-i18next";

import type { CategoryOverview } from "../lib/types";
import { CATEGORY_TOKEN } from "../lib/format";
import { useFormat } from "../lib/useFormat";

interface CategoryStripProps {
  categories: CategoryOverview[];
  onSelect?: (category: CategoryOverview["category"]) => void;
}

/// Every bar is drawn on the same scale: its category's share of used space
/// (OVR-04), so the bars are directly comparable.
export function CategoryStrip({ categories, onSelect }: CategoryStripProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const visible = [...categories]
    .filter((category) => category.allocated > 0)
    .sort((a, b) => b.allocated - a.allocated);

  if (visible.length === 0) return null;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-gutter-md">
      {visible.map((entry) => {
        const content = (
          <>
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant truncate">
                {t(`category.${entry.category}`)}
              </span>
              <span className="font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                {format.percent(entry.shareOfUsed, 1)}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${Math.min(100, Math.max(0, entry.shareOfUsed))}%`,
                  backgroundColor: `var(--${CATEGORY_TOKEN[entry.category]})`,
                }}
              />
            </div>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {format.bytes(entry.allocated)}
            </span>
          </>
        );
        if (!onSelect) {
          return (
            <div key={entry.category} className="flex flex-col gap-gutter-xs">
              {content}
            </div>
          );
        }
        return (
          <button
            key={entry.category}
            type="button"
            onClick={() => onSelect(entry.category)}
            className="flex flex-col gap-gutter-xs text-left rounded-sm p-0.5 hover:bg-surface-low transition-colors duration-state-change"
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
