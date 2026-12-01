import { useTranslation } from "react-i18next";

import { CATEGORY_TOKEN } from "../lib/format";
import type { Overview, Volume } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { Icon } from "./Icon";
import { UsageBar, type UsageSegment } from "./UsageBar";

interface VolumeCardProps {
  volume: Volume;
  overview: Overview | null;
  active: boolean;
  scanning: boolean;
  onClick: () => void;
}

export function VolumeCard({
  volume,
  overview,
  active,
  scanning,
  onClick,
}: VolumeCardProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const percentUsed = volume.totalBytes
    ? (volume.usedBytes / volume.totalBytes) * 100
    : 0;
  const icon =
    volume.kind === "network"
      ? "cloud"
      : volume.kind === "external"
        ? "usb"
        : "hard_drive";

  let segments: UsageSegment[] = [];
  if (overview && overview.categories.length > 0) {
    segments = overview.categories
      .filter((entry) => entry.allocated > 0)
      .sort((a, b) => b.allocated - a.allocated)
      .map((entry) => ({
        key: entry.category,
        label: t(`category.${entry.category}`),
        bytes: entry.allocated,
        color: `var(--${CATEGORY_TOKEN[entry.category]})`,
      }));
    const unscanned = Math.max(0, volume.usedBytes - overview.scannedAllocated);
    if (unscanned > 0) {
      segments.push({
        key: "unscanned",
        label: t("category.unscanned"),
        bytes: unscanned,
        color: "var(--chart-unscanned)",
      });
    }
  } else {
    segments = [
      {
        key: "used",
        label: t("overview.used", { size: format.bytes(volume.usedBytes) }),
        bytes: volume.usedBytes,
        color: "var(--chart-code-alt)",
      },
    ];
  }

  return (
    <article
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-label={`${volume.name}${active ? ` · ${t("overview.active")}` : ""}`}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      className={`relative h-full rounded-xl border px-4 py-3 flex flex-col gap-2 cursor-pointer transition-colors duration-state-change focus-visible:outline-none ${
        active
          ? "border-primary bg-primary/[0.045]"
          : "border-outline-variant bg-surface-lowest hover:bg-surface-low"
      }`}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-primary"
        />
      ) : null}
      <header className="flex items-center gap-2 min-w-0">
        <Icon
          name={icon}
          className={`text-[18px] shrink-0 ${
            active ? "text-primary" : "text-on-surface-variant"
          }`}
        />
        <h2 className="font-body text-[13px] font-semibold text-on-surface truncate">
          {volume.name}
        </h2>
        {scanning ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            {t("topbar.scanning")}
          </span>
        ) : null}
        {active ? (
          <span className="ml-auto px-2 py-0.5 rounded-full bg-primary text-on-primary text-[9px] font-bold uppercase tracking-[0.08em] shrink-0">
            {t("overview.active")}
          </span>
        ) : (
          <span className="ml-auto font-mono text-[10px] text-on-surface-variant tabular-nums shrink-0">
            {format.percent(percentUsed, 0)}
          </span>
        )}
      </header>

      <div className="flex items-baseline justify-between gap-2 font-mono text-[10.5px] text-on-surface-variant tabular-nums">
        <span className="text-on-surface">
          {format.bytes(volume.usedBytes)}
        </span>
        <span className="truncate">
          {t("overview.capacityLine", {
            total: format.bytes(volume.totalBytes),
            percent: format.percent(percentUsed, 1),
          })}
        </span>
      </div>

      <UsageBar
        segments={segments}
        capacity={volume.totalBytes}
        ariaLabel={t("overview.usedOf", {
          used: format.bytes(volume.usedBytes),
          total: format.bytes(volume.totalBytes),
          percent: format.percent(percentUsed, 1),
        })}
      />

      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="text-primary truncate">
          {t("overview.available", {
            size: format.bytes(volume.availableBytes),
          })}
        </span>
        <span className="text-on-surface-variant truncate">
          {overview
            ? t("overview.reclaimable", {
                size: format.bytes(overview.cleanup.safeBytes),
              })
            : t("overview.notScanned")}
        </span>
      </div>
    </article>
  );
}
