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
      className={`h-full bg-surface-lowest border rounded-lg p-gutter-xl shadow-sm flex flex-col justify-between gap-gutter-md cursor-pointer transition-colors duration-state-change focus-visible:outline-none ${
        active
          ? "border-primary ring-1 ring-primary"
          : "border-outline-variant hover:border-primary"
      }`}
    >
      <header className="flex items-start justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span
            className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
              active
                ? "bg-surface-variant text-primary"
                : "bg-surface-low text-on-surface-variant"
            }`}
          >
            <Icon name={icon} className="text-title-md" />
          </span>
          <div className="min-w-0">
            <h2 className="font-headline text-title-md text-on-surface truncate">
              {volume.name}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant truncate">
              {volume.fileSystem.toUpperCase()} · {t(`volume.${volume.kind}`)}
              {volume.isReadOnly ? ` · ${t("volume.readOnly")}` : ""}
            </p>
          </div>
        </div>
        {active ? (
          <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary text-on-primary font-label text-label-sm shrink-0">
            {t("overview.active")}
          </span>
        ) : (
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
            {format.percent(percentUsed, 0)}
          </span>
        )}
      </header>

      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-baseline justify-between gap-gutter-md">
          <span className="font-mono text-title-lg text-on-surface tabular-nums">
            {format.bytes(volume.usedBytes)}
          </span>
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums text-right">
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
        <div className="flex items-center justify-between gap-gutter-sm">
          <p className="font-body text-body-sm text-primary">
            {t("overview.available", {
              size: format.bytes(volume.availableBytes),
            })}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            {scanning
              ? t("topbar.scanning")
              : overview
                ? t("overview.reclaimable", {
                    size: format.bytes(overview.cleanup.safeBytes),
                  })
                : t("overview.notScanned")}
          </p>
        </div>
      </div>
    </article>
  );
}
