import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";
import { Icon } from "./Icon";

interface TopBarProps {
  onScan: () => void;
  onCancel: () => void;
}

function titleFor(view: string): string {
  switch (view) {
    case "map":
      return "map.title";
    case "largest":
      return "largest.title";
    case "cleanup":
      return "cleanup.title";
    case "settings":
      return "settings.title";
    default:
      return "overview.title";
  }
}

export function TopBar({ onScan, onCancel }: TopBarProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const view = useAppStore((state) => state.view);
  const appInfo = useAppStore((state) => state.appInfo);
  const volumes = useAppStore((state) => state.volumes);
  const session = useAppStore((state) => state.session);
  const overview = useAppStore((state) => state.overview);
  const scanning = useAppStore((state) => state.scanning);
  const progress = useAppStore((state) => state.progress);

  // Relative timestamps need a gentle refresh; the scan event updates live.
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = window.setInterval(
      () => setTick((value) => value + 1),
      30_000,
    );
    return () => window.clearInterval(interval);
  }, []);

  const isSettings = view === "settings";
  const contextLabel = isSettings
    ? t("app.name")
    : view === "disks"
      ? `${appInfo?.computerName ?? t("app.name")} · ${t("topbar.volumes", { count: volumes.length })}`
      : session
        ? `${session.rootName} · ${
            overview
              ? format.bytes(overview.scannedAllocated)
              : format.bytes(session.progress.allocatedBytes)
          }`
        : t("app.name");

  const lastScan = session?.finishedMs
    ? t("topbar.lastScan", { time: format.relative(session.finishedMs) })
    : t("topbar.neverScanned");

  const percent = progress?.estimatePercent ?? null;

  return (
    <header className="relative bg-surface-lowest border-b border-outline-variant px-page-margin py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-lg">
      <div className="flex items-center gap-gutter-md min-w-0">
        <h1 className="font-headline text-headline-md text-on-surface truncate">
          {t(titleFor(view))}
        </h1>
        <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-surface-low border border-outline-variant font-mono text-mono-sm text-on-surface-variant max-w-[22rem] truncate">
          <Icon
            name={
              isSettings
                ? "tune"
                : view === "disks"
                  ? "laptop_mac"
                  : "hard_drive"
            }
            className="text-body-sm text-primary shrink-0"
          />
          <span className="truncate">{contextLabel}</span>
        </span>
      </div>

      <div className="flex items-center gap-gutter-md min-w-0">
        {scanning && progress ? (
          <div className="flex items-center gap-gutter-md min-w-0">
            <div className="hidden md:flex flex-col items-end gap-0.5 min-w-0">
              <p className="font-body text-body-sm text-on-surface-variant">
                {t("scan.provisionalLabel")}
                {percent !== null
                  ? ` · ${t("scan.estimate", { percent: format.percent(percent, 0) })}`
                  : ""}
              </p>
              <p className="font-mono text-mono-sm text-on-surface tabular-nums truncate max-w-[26rem]">
                {t("scan.liveStats", {
                  files: format.count(progress.files),
                  size: format.bytes(progress.allocatedBytes),
                })}
              </p>
            </div>
            <button type="button" className="btn-secondary" onClick={onCancel}>
              <Icon name="stop_circle" className="text-title-md" />
              {t("topbar.cancelScan")}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-gutter-md">
            <span className="hidden lg:inline font-body text-body-sm text-on-surface-variant">
              {lastScan}
            </span>
            <button
              type="button"
              className="btn-primary"
              data-testid="scan-button"
              onClick={onScan}
              disabled={volumes.length === 0}
            >
              <Icon name="radar" className="text-title-md" />
              <span className="font-label text-label-lg">
                {t("topbar.scanDisk")}
              </span>
            </button>
          </div>
        )}
      </div>

      {scanning && progress ? (
        <div
          className="absolute left-0 bottom-0 h-0.5 bg-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, Math.max(0, percent ?? 0))}%` }}
          aria-hidden="true"
        />
      ) : null}
    </header>
  );
}
