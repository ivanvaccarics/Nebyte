import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { pickFolder } from "../lib/ipc";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";
import { Icon } from "./Icon";

interface TopBarProps {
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

export function TopBar({ onCancel }: TopBarProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const view = useAppStore((state) => state.view);
  const appInfo = useAppStore((state) => state.appInfo);
  const volumes = useAppStore((state) => state.volumes);
  const session = useAppStore((state) => state.session);
  const overview = useAppStore((state) => state.overview);
  const scanning = useAppStore((state) => state.scanning);
  const progress = useAppStore((state) => state.progress);
  const selectedVolumeId = useAppStore((state) => state.selectedVolumeId);
  const scan = useAppStore((state) => state.scan);
  const navigate = useAppStore((state) => state.navigate);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Relative timestamps need a gentle refresh; the scan event updates live.
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = window.setInterval(
      () => setTick((value) => value + 1),
      30_000,
    );
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const isSettings = view === "settings";
  const folderSession = session?.scope === "folder";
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

  const scanDisk = () => {
    setMenuOpen(false);
    const target =
      volumes.find((volume) => volume.id === selectedVolumeId) ??
      volumes.find((volume) => volume.isBoot) ??
      volumes[0];
    if (target) void scan(target.id);
    else navigate("disks");
  };

  const scanFolder = async () => {
    setMenuOpen(false);
    const path = await pickFolder(t("topbar.scanFolder"));
    if (path) await scan(undefined, path);
  };

  const rescanFolder = () => {
    setMenuOpen(false);
    if (session?.scope === "folder") void scan(undefined, session.root);
  };

  const primaryAction = folderSession ? rescanFolder : scanDisk;

  const menuItems = [
    ...(folderSession
      ? [
          {
            key: "rescan",
            icon: "refresh",
            label: t("topbar.rescanFolder"),
            onSelect: rescanFolder,
          },
        ]
      : []),
    {
      key: "disk",
      icon: "hard_drive",
      label: t("topbar.scanDisk"),
      onSelect: scanDisk,
    },
    {
      key: "folder",
      icon: "folder_open",
      label: t("topbar.scanFolder"),
      onSelect: () => void scanFolder(),
    },
  ];

  return (
    <header className="relative bg-surface-lowest border-b border-outline-variant px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="font-headline text-[24px] font-bold tracking-tight text-on-surface truncate">
          {t(titleFor(view))}
        </h1>
        <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-low border border-outline-variant font-mono text-[11px] text-on-surface-variant max-w-[22rem] truncate">
          <Icon
            name={
              isSettings
                ? "tune"
                : view === "disks"
                  ? "laptop_mac"
                  : folderSession
                    ? "folder"
                    : "hard_drive"
            }
            className="text-[13px] text-primary shrink-0"
          />
          <span className="truncate">{contextLabel}</span>
        </span>
      </div>

      <div className="flex items-center gap-3 min-w-0">
        {scanning && progress ? (
          <div className="flex items-center gap-2 min-w-0">
            <div className="hidden md:flex flex-col items-end gap-0.5 min-w-0">
              <p className="font-body text-[11px] text-on-surface-variant">
                {t("scan.provisionalLabel")}
              </p>
              <p className="font-mono text-[11px] text-on-surface-variant tabular-nums truncate max-w-[24rem]">
                {t("scan.liveStats", {
                  files: format.count(progress.files),
                  size: format.bytes(progress.allocatedBytes),
                })}
              </p>
            </div>
            {percent !== null ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-primary font-mono text-[11px] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                {format.percent(percent, 0)}
              </span>
            ) : null}
            <button type="button" className="btn-secondary" onClick={onCancel}>
              <Icon name="stop_circle" className="text-[17px]" />
              {t("topbar.cancelScan")}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="hidden lg:inline font-body text-[11px] text-on-surface-variant/80">
              {lastScan}
            </span>
            <div ref={menuRef} className="relative inline-flex">
              <button
                type="button"
                className="btn-primary !rounded-r-none"
                data-testid="scan-button"
                onClick={primaryAction}
              >
                <Icon
                  name={folderSession ? "refresh" : "radar"}
                  className="text-[17px]"
                />
                <span>
                  {folderSession
                    ? t("topbar.rescanFolder")
                    : t("topbar.scanDisk")}
                </span>
              </button>
              <button
                type="button"
                aria-label={t("topbar.scanOptions")}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="btn-primary !rounded-l-none !px-2 border-l border-on-primary/25"
              >
                <Icon name="expand_more" className="text-[16px]" />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  aria-label={t("topbar.scanOptions")}
                  className="absolute right-0 top-full z-40 mt-2 w-60 rounded-xl border border-outline-variant bg-surface-lowest p-1 shadow-xl"
                >
                  {menuItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      onClick={item.onSelect}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-low"
                    >
                      <Icon
                        name={item.icon}
                        className="text-[16px] text-on-surface-variant"
                      />
                      <span className="font-body text-[12px] text-on-surface">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {scanning && progress ? (
        <div
          className="absolute left-0 bottom-0 h-[2px] bg-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, Math.max(0, percent ?? 0))}%` }}
          aria-hidden="true"
        />
      ) : null}
    </header>
  );
}
