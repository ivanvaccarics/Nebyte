import { useTranslation } from "react-i18next";

import type { Overview, Volume } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import type { CategoryBarEntry } from "./CategoryBar";

interface OverviewHeroProps {
  overview: Overview;
  volume: Volume | null;
  entries: CategoryBarEntry[];
  onSelectCategory: (key: string) => void;
}

function splitSize(text: string): { value: string; unit: string } {
  const index = text.lastIndexOf(" ");
  if (index < 0) return { value: text, unit: "" };
  return { value: text.slice(0, index), unit: text.slice(index + 1) };
}

export function OverviewHero({
  overview,
  volume,
  entries,
  onSelectCategory,
}: OverviewHeroProps) {
  const { t } = useTranslation();
  const format = useFormat();

  const total = volume?.totalBytes ?? overview.scannedAllocated;
  const used = volume?.usedBytes ?? overview.scannedAllocated;
  const percent = total > 0 ? (used / total) * 100 : 0;
  const size = splitSize(format.bytes(overview.scannedAllocated));

  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.min(100, Math.max(0, percent)) / 100) * circumference;

  const stats = [
    { label: t("overview.statsFiles"), value: format.count(overview.files) },
    {
      label: t("overview.statsDirectories"),
      value: format.count(overview.directories),
    },
    {
      label: t("overview.statsElapsed"),
      value: format.duration(overview.elapsedMs),
    },
  ];

  return (
    <article className="card relative overflow-hidden p-7">
      <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="font-label text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
            {[
              volume?.name ?? overview.rootName,
              volume ? t(`volume.${volume.kind}`) : t("topbar.folderScope"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-headline text-[62px] font-bold leading-none tracking-[-0.03em] text-on-surface tabular-nums">
              {size.value}
            </span>
            <span className="font-headline text-[18px] font-semibold text-on-surface-variant">
              {size.unit}
            </span>
          </div>
          <p className="mt-3 font-body text-[13px] text-on-surface-variant">
            {t("overview.capacityLine", {
              total: format.bytes(total),
              percent: format.percent(percent, 1),
            })}
            {" · "}
            <span className="font-semibold text-primary">
              {t("overview.available", {
                size: format.bytes(volume?.availableBytes ?? 0),
              })}
            </span>
          </p>

          <dl className="mt-7 grid grid-cols-3 gap-6">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1">
                <dt className="font-label text-[9.5px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant/80">
                  {stat.label}
                </dt>
                <dd className="font-headline text-[17px] font-semibold text-on-surface tabular-nums">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>

          {entries.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-outline-variant pt-4">
              {entries.slice(0, 3).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onSelectCategory(entry.key)}
                  className="group flex items-center gap-2 text-left cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ background: `var(${entry.colorVar})` }}
                  />
                  <span className="font-body text-[10.5px] text-on-surface-variant group-hover:text-on-surface">
                    {entry.label}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-on-surface tabular-nums">
                    {format.bytes(entry.bytes)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="relative mx-auto shrink-0 lg:mx-0">
          <svg
            viewBox="0 0 220 220"
            className="h-[200px] w-[200px] -rotate-90"
            role="img"
            aria-label={t("overview.usedOf", {
              used: format.bytes(used),
              total: format.bytes(total),
              percent: format.percent(percent, 1),
            })}
          >
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke="rgb(var(--surface-container))"
              strokeWidth="16"
            />
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke="rgb(var(--primary))"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
            />
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-headline text-[30px] font-bold tracking-tight text-on-surface tabular-nums">
              {format.percent(percent, 0)}
            </span>
            <span className="font-body text-[10.5px] text-on-surface-variant">
              {t("overview.used", { size: format.bytes(used) })}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
