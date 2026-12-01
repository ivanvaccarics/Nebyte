import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { commands } from "../lib/commands";
import { cleanupRuleNameKey } from "../lib/cleanup";
import { CATEGORY_TOKEN } from "../lib/format";
import { pickFolder } from "../lib/ipc";
import type { Category, CategoryOverview, SessionSnapshot } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";
import { Banner } from "../components/Banner";
import { CategoryStrip } from "../components/CategoryStrip";
import {
  CategoryTreemap,
  type CategoryTreemapEntry,
} from "../components/CategoryTreemap";
import { Icon } from "../components/Icon";
import { StateView } from "../components/StateView";
import { VolumeCard } from "../components/VolumeCard";

function latestSessionForVolume(
  sessions: SessionSnapshot[],
  volumeId: string | undefined,
): SessionSnapshot | undefined {
  if (!volumeId) return undefined;
  return sessions
    .filter((session) => session.volume?.id === volumeId)
    .sort((a, b) => b.startedMs - a.startedMs)[0];
}

export function OverviewView() {
  const { t } = useTranslation();
  const format = useFormat();
  const appInfo = useAppStore((state) => state.appInfo);
  const volumes = useAppStore((state) => state.volumes);
  const sessions = useAppStore((state) => state.sessions);
  const overviews = useAppStore((state) => state.overviews);
  const overview = useAppStore((state) => state.overview);
  const session = useAppStore((state) => state.session);
  const selectedVolumeId = useAppStore((state) => state.selectedVolumeId);
  const scanning = useAppStore((state) => state.scanning);
  const progress = useAppStore((state) => state.progress);
  const selectVolume = useAppStore((state) => state.selectVolume);
  const scan = useAppStore((state) => state.scan);
  const rescan = useAppStore((state) => state.rescan);
  const navigate = useAppStore((state) => state.navigate);
  const setLargest = useAppStore((state) => state.setLargest);
  const addToast = useAppStore((state) => state.addToast);
  const [permissionDismissed, setPermissionDismissed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const selectedVolume =
    volumes.find((volume) => volume.id === selectedVolumeId) ??
    session?.volume ??
    volumes[0];
  const latest = latestSessionForVolume(sessions, selectedVolume?.id);
  const isActiveForVolume = latest && session?.id === latest.id;
  const currentOverview = latest
    ? (overviews[latest.id] ?? (isActiveForVolume ? overview : null))
    : null;
  const scanningThisVolume = sessions.some(
    (entry) =>
      entry.volume?.id === selectedVolume?.id && entry.status === "running",
  );
  const firstRun = sessions.length === 0 && !scanning;

  useEffect(() => {
    if (sessions.length > 0) setPermissionDismissed(false);
  }, [sessions.length]);

  const openPrivacy = () => {
    commands.openPrivacySettings().catch(() => {
      addToast("error", t("errors.generic"));
    });
  };

  const chooseFolder = async () => {
    const path = await pickFolder(t("overview.chooseFolder"));
    if (path) await scan(undefined, path);
  };

  const scanBoot = () => {
    const boot = volumes.find((volume) => volume.isBoot) ?? volumes[0];
    if (boot) void scan(boot.id);
  };

  const openCategory = (category: Category) => {
    setLargest({
      largestRoot: 0,
      largestCategory: category,
      largestMinSize: 0,
      largestText: "",
      largestMode: "files",
    });
    navigate("largest");
  };

  const categoryEntries = buildCategoryEntries(currentOverview, (key) =>
    String(t(key)),
  );
  const staleReason = currentOverview?.stale;

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto p-page-margin flex flex-col gap-gutter-xl">
        {firstRun ? (
          <section className="relative overflow-hidden rounded-xl border border-outline-variant bg-primary text-on-primary p-gutter-xl lg:p-section">
            <div className="relative flex flex-col gap-gutter-lg max-w-3xl">
              <span className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full border border-on-primary/30 font-label text-label-md">
                <Icon name="shield_lock" className="text-body-md" />
                {t("onboarding.badge")}
              </span>
              <h2 className="font-display text-display-lg leading-tight">
                {t("onboarding.title")}
              </h2>
              <p className="font-body text-body-lg text-on-primary/90">
                {t("onboarding.description")}
              </p>
              <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm">
                <button
                  type="button"
                  className="inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-surface-lowest text-primary font-label text-label-lg hover:bg-surface-container transition-colors duration-state-change"
                  onClick={scanBoot}
                >
                  <Icon name="radar" className="text-title-md" />
                  {t("onboarding.start")}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md border border-on-primary/40 text-on-primary font-label text-label-lg hover:bg-on-primary/10 transition-colors duration-state-change"
                  onClick={chooseFolder}
                >
                  <Icon name="folder_open" className="text-title-md" />
                  {t("onboarding.choose")}
                </button>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg pt-gutter-lg">
                {[
                  {
                    icon: "radar",
                    title: "onboarding.step1",
                    desc: "onboarding.step1Desc",
                  },
                  {
                    icon: "donut_large",
                    title: "onboarding.step2",
                    desc: "onboarding.step2Desc",
                  },
                  {
                    icon: "delete_sweep",
                    title: "onboarding.step3",
                    desc: "onboarding.step3Desc",
                  },
                ].map((step) => (
                  <li key={step.icon} className="flex flex-col gap-gutter-xs">
                    <Icon
                      name={step.icon}
                      className="text-title-lg text-on-primary/80"
                    />
                    <p className="font-label text-label-lg">{t(step.title)}</p>
                    <p className="font-body text-body-sm text-on-primary/80">
                      {t(step.desc)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-gutter-md pt-gutter-sm">
                {[
                  "onboarding.offline",
                  "onboarding.noTelemetry",
                  "onboarding.trashOnly",
                  "onboarding.protect",
                ].map((key) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-on-primary/80"
                  >
                    <Icon name="check_circle" className="text-body-md" />
                    {t(key)}
                  </span>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {volumes.length === 0 ? (
          <div className="card">
            <StateView
              icon="hard_drive"
              title={t("overview.noVolumes")}
              description={t("overview.noVolumesDesc")}
              actionLabel={t("common.retry")}
              onAction={() => {
                void useAppStore.getState().refreshVolumes();
              }}
            />
          </div>
        ) : (
          <section
            aria-label={t("overview.volumes")}
            className="grid gap-gutter-lg grid-cols-[repeat(auto-fit,minmax(280px,1fr))]"
          >
            {volumes.map((volume) => {
              const volumeSession = latestSessionForVolume(sessions, volume.id);
              const volumeOverview = volumeSession
                ? (overviews[volumeSession.id] ?? null)
                : null;
              return (
                <VolumeCard
                  key={volume.id}
                  volume={volume}
                  overview={volumeOverview}
                  active={volume.id === selectedVolume?.id}
                  scanning={volumeSession?.status === "running"}
                  onClick={() => {
                    void selectVolume(volume.id);
                  }}
                />
              );
            })}
          </section>
        )}

        {(!appInfo?.fullDiskAccess || currentOverview?.permissionDenied) &&
        !permissionDismissed &&
        !firstRun ? (
          <Banner
            tone="warning"
            icon="lock"
            title={
              (currentOverview?.permissionDenied ?? 0) > 0
                ? t("overview.permissionsTitle")
                : t("state.permissionTitle")
            }
            actionLabel={t("overview.openSettings")}
            onAction={openPrivacy}
            onDismiss={() => setPermissionDismissed(true)}
          >
            {(currentOverview?.permissionDenied ?? 0) > 0
              ? t("overview.permissionsDesc", {
                  entries: format.count(currentOverview?.permissionDenied ?? 0),
                })
              : t("state.permissionDesc")}
          </Banner>
        ) : null}

        {scanningThisVolume && progress ? (
          <ScanningPanel
            name={selectedVolume?.name ?? session?.rootName ?? ""}
            onCancel={() => {
              void useAppStore.getState().cancelScan();
            }}
          />
        ) : null}

        {!scanningThisVolume && latest && currentOverview ? (
          <>
            {latest.status === "cancelled" ? (
              <Banner
                tone="info"
                icon="stop_circle"
                title={t("overview.cancelledTitle")}
                actionLabel={t("overview.staleRescan")}
                onAction={() => {
                  void rescan();
                }}
              >
                {t("overview.cancelledDesc")}
              </Banner>
            ) : null}
            {latest.status === "failed" ? (
              <Banner
                tone="error"
                icon="error"
                title={t("overview.errorTitle")}
              >
                {t("overview.errorDesc")}
              </Banner>
            ) : null}
            {staleReason ? (
              <Banner
                tone="warning"
                icon="update"
                title={t("state.staleTitle")}
                actionLabel={t("overview.staleRescan")}
                onAction={() => {
                  void rescan();
                }}
              >
                {t("overview.staleBanner", {
                  reason: t(`stale.${staleReason}`, {
                    defaultValue: staleReason,
                  }),
                })}
              </Banner>
            ) : null}
            {currentOverview.limitReached ? (
              <Banner
                tone="warning"
                icon="warning"
                title={t("state.limitTitle")}
              >
                {t("state.limitDesc")}
              </Banner>
            ) : null}
            {!currentOverview.volumeConnected && currentOverview.volume ? (
              <Banner
                tone="error"
                icon="link_off"
                title={t("overview.disconnectedTitle")}
                actionLabel={t("common.rescan")}
                onAction={() => {
                  void rescan();
                }}
              >
                {t("overview.disconnectedDesc")}
              </Banner>
            ) : null}

            {latest.status === "failed" ? (
              <div className="card">
                <StateView
                  icon="error"
                  title={t("overview.errorTitle")}
                  description={t("overview.errorDesc")}
                  actionLabel={t("common.rescan")}
                  onAction={() => {
                    void rescan();
                  }}
                  secondaryLabel={t("overview.chooseFolder")}
                  onSecondary={chooseFolder}
                />
              </div>
            ) : currentOverview.files === 0 &&
              currentOverview.scannedAllocated === 0 ? (
              <div className="card">
                <StateView
                  icon="folder_off"
                  title={t("overview.emptyTitle")}
                  description={t("overview.emptyDesc")}
                  actionLabel={t("overview.chooseFolder")}
                  onAction={chooseFolder}
                  secondaryLabel={t("common.rescan")}
                  onSecondary={() => {
                    void rescan();
                  }}
                />
              </div>
            ) : (
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
                <article className="xl:col-span-7 card card-pad flex flex-col gap-gutter-lg">
                  <header className="flex flex-wrap items-start justify-between gap-gutter-md">
                    <div className="min-w-0">
                      <h2 className="section-title">
                        {t("overview.treemapTitle")}
                      </h2>
                      <p className="meta-text">
                        {currentOverview.scope === "volume"
                          ? t("overview.treemapSubtitle", {
                              name:
                                currentOverview.volume?.name ??
                                currentOverview.rootName,
                              used: format.bytes(
                                currentOverview.scannedAllocated,
                              ),
                              total: format.bytes(
                                currentOverview.volume?.totalBytes ?? 0,
                              ),
                              files: format.count(currentOverview.files),
                            })
                          : t("overview.treemapOfFolder", {
                              name: currentOverview.rootName,
                              used: format.bytes(
                                currentOverview.scannedAllocated,
                              ),
                            })}
                      </p>
                    </div>
                    {currentOverview.cleanup.safeBytes > 0 ? (
                      <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container font-label text-label-md">
                        {t("overview.reclaimable", {
                          size: format.bytes(currentOverview.cleanup.safeBytes),
                        })}
                      </span>
                    ) : null}
                  </header>

                  <CategoryTreemap
                    entries={categoryEntries}
                    ariaLabel={t("overview.treemapTitle")}
                    onSelect={(entry) => {
                      if (entry.key !== "unscanned")
                        openCategory(entry.key as Category);
                    }}
                  />

                  {currentOverview.gapBytes < 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {t("overview.scannedExceeds")}
                    </p>
                  ) : null}

                  <div className="pt-gutter-sm border-t border-outline-variant">
                    <CategoryStrip
                      categories={currentOverview.categories}
                      onSelect={(category) => openCategory(category)}
                    />
                  </div>

                  <footer className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-sm pt-gutter-sm border-t border-outline-variant">
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {t("common.files", { count: currentOverview.files })}
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {t("common.folders", {
                        count: currentOverview.directories,
                      })}
                    </span>
                    {currentOverview.hardLinkSaved > 0 ? (
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {t("overview.statsHardLinks")}:{" "}
                        {format.bytes(currentOverview.hardLinkSaved)}
                      </span>
                    ) : null}
                    {currentOverview.errorCount > 0 ? (
                      <button
                        type="button"
                        className="font-body text-body-sm text-warning hover:underline"
                        onClick={() => setShowErrors((value) => !value)}
                      >
                        {t("overview.errorDetails", {
                          entries: format.count(currentOverview.errorCount),
                        })}
                      </button>
                    ) : null}
                    {currentOverview.gapBytes > 0 ? (
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {t("category.unscanned")}:{" "}
                        {format.bytes(currentOverview.gapBytes)}
                      </span>
                    ) : null}
                  </footer>

                  {showErrors && currentOverview.errorSamples.length > 0 ? (
                    <div className="rounded-md border border-outline-variant bg-surface-low p-gutter-md max-h-48 overflow-auto">
                      <ul className="flex flex-col gap-0.5">
                        {currentOverview.errorSamples.map((error) => (
                          <li
                            key={`${error.path}-${error.kind}`}
                            className="font-mono text-mono-sm text-on-surface-variant truncate"
                          >
                            {error.path} · {t(`scanError.${error.kind}`)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </article>

                <div className="xl:col-span-5 flex flex-col gap-gutter-lg">
                  <article className="card card-pad flex flex-col gap-gutter-md">
                    <header className="flex items-start justify-between gap-gutter-md">
                      <div>
                        <h2 className="section-title">
                          {t("overview.cleanupTitle")}
                        </h2>
                        <p className="meta-text">{t("overview.cleanupDesc")}</p>
                      </div>
                      <span className="font-mono text-title-md text-secondary tabular-nums shrink-0">
                        {format.bytes(currentOverview.cleanup.safeBytes)}
                      </span>
                    </header>

                    {currentOverview.cleanup.rules.length > 0 ? (
                      <ul className="flex flex-col gap-gutter-sm">
                        {currentOverview.cleanup.rules
                          .filter((rule) => rule.risk === "low")
                          .slice(0, 4)
                          .map((rule) => (
                            <li
                              key={rule.ruleId}
                              className="flex items-center justify-between gap-gutter-sm"
                            >
                              <span className="font-body text-body-sm text-on-surface truncate">
                                {t(cleanupRuleNameKey(rule.ruleId))}
                              </span>
                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                                {format.bytes(rule.bytes)}
                              </span>
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <div className="flex flex-col gap-gutter-xs">
                        <p className="font-label text-label-lg text-on-surface">
                          {t("overview.cleanupNone")}
                        </p>
                        <p className="meta-text">
                          {t("overview.cleanupNoneDesc")}
                        </p>
                      </div>
                    )}

                    <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {t("overview.noPersonal")}
                      </span>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={currentOverview.cleanup.potentialBytes === 0}
                        onClick={() => navigate("cleanup")}
                      >
                        {t("overview.reviewAndFree")}
                        <Icon name="arrow_forward" className="text-title-md" />
                      </button>
                    </footer>
                  </article>

                  <ScanDetails
                    overview={currentOverview}
                    name={selectedVolume?.name ?? currentOverview.rootName}
                    onShowErrors={() => setShowErrors(true)}
                  />
                </div>
              </section>
            )}
          </>
        ) : null}

        {!scanningThisVolume && !latest && !firstRun ? (
          <div className="card">
            <StateView
              icon="radar"
              title={t("state.notScannedTitle")}
              description={t("state.notScannedDesc")}
              actionLabel={t("overview.scanNow")}
              onAction={() => {
                if (selectedVolume) void scan(selectedVolume.id);
              }}
              secondaryLabel={t("overview.chooseFolder")}
              onSecondary={chooseFolder}
            />
          </div>
        ) : null}
      </div>
    </main>
  );
}

function buildCategoryEntries(
  overview: ReturnType<typeof useAppStore.getState>["overview"],
  t: (key: string) => string,
): CategoryTreemapEntry[] {
  if (!overview) return [];
  const entries: CategoryTreemapEntry[] = overview.categories
    .filter((entry) => entry.allocated > 0)
    .sort((a, b) => b.allocated - a.allocated)
    .map((entry) => ({
      key: entry.category,
      label: t(`category.${entry.category}`),
      bytes: entry.allocated,
      percent: entry.shareOfUsed,
      colorVar: `--${CATEGORY_TOKEN[entry.category]}`,
    }));
  if (overview.scope === "volume" && overview.gapBytes > 0) {
    const used = overview.volume?.usedBytes ?? overview.scannedAllocated;
    entries.push({
      key: "unscanned",
      label: t("category.unscanned"),
      bytes: overview.gapBytes,
      percent: used > 0 ? (overview.gapBytes / used) * 100 : 0,
      colorVar: "--chart-unscanned",
    });
  }
  return entries;
}

function ScanningPanel({
  name,
  onCancel,
}: {
  name: string;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const progress = useAppStore((state) => state.progress);
  if (!progress) return null;
  const categories: CategoryOverview[] = progress.categories.map((entry) => ({
    category: entry.category,
    allocated: entry.allocated,
    logical: 0,
    files: entry.files,
    shareOfUsed:
      progress.allocatedBytes > 0
        ? (entry.allocated / progress.allocatedBytes) * 100
        : 0,
    shareOfCapacity: 0,
  }));
  const percent = progress.estimatePercent;

  return (
    <article className="card card-pad flex flex-col gap-gutter-lg">
      <header className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex items-start gap-gutter-md">
          <Icon
            name="progress_activity"
            className="text-display-lg text-primary animate-spin"
          />
          <div>
            <h2 className="section-title">
              {t("overview.scanningTitle", { name })}
            </h2>
            <p className="meta-text">{t("overview.scanningDesc")}</p>
          </div>
        </div>
        <div className="flex items-center gap-gutter-md">
          <span className="font-mono text-title-lg text-on-surface tabular-nums">
            {percent !== null
              ? t("scan.estimate", { percent: format.percent(percent, 0) })
              : "—"}
          </span>
          <button type="button" className="btn-secondary" onClick={onCancel}>
            <Icon name="stop_circle" className="text-title-md" />
            {t("topbar.cancelScan")}
          </button>
        </div>
      </header>

      <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
        <div
          className="h-full bg-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, percent ?? 0)}%` }}
        />
      </div>

      <dl className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md">
        {[
          {
            label: t("overview.statsFiles"),
            value: format.count(progress.files),
          },
          {
            label: t("map.totalSize"),
            value: format.bytes(progress.allocatedBytes),
          },
          {
            label: t("overview.statsDirectories"),
            value: format.count(progress.directories),
          },
          {
            label: t("overview.statsErrors"),
            value: format.count(progress.errors),
          },
        ].map((stat) => (
          <div key={stat.label} className="flex flex-col gap-0.5">
            <dt className="font-body text-body-sm text-on-surface-variant">
              {stat.label}
            </dt>
            <dd className="font-mono text-title-md text-on-surface tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="font-mono text-mono-sm text-on-surface-variant truncate">
        {progress.currentPath}
      </p>

      <div className="pt-gutter-sm border-t border-outline-variant">
        <p className="font-label text-label-sm text-on-surface-variant mb-gutter-sm">
          {t("scan.provisionalLabel")}
        </p>
        <CategoryStrip categories={categories} />
      </div>
    </article>
  );
}

function ScanDetails({
  overview,
  name,
  onShowErrors,
}: {
  overview: NonNullable<ReturnType<typeof useAppStore.getState>["overview"]>;
  name: string;
  onShowErrors: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const rows = [
    {
      label: t("overview.statsScanned"),
      value: format.bytes(overview.scannedAllocated),
    },
    {
      label: t("overview.statsLogical"),
      value: format.bytes(overview.scannedLogical),
    },
    { label: t("overview.statsFiles"), value: format.count(overview.files) },
    {
      label: t("overview.statsDirectories"),
      value: format.count(overview.directories),
    },
    {
      label: t("overview.statsPackages"),
      value: format.count(overview.packages),
    },
    {
      label: t("overview.statsElapsed"),
      value: format.duration(overview.elapsedMs),
    },
    {
      label: t("overview.statsStarted"),
      value: format.dateTime(overview.startedMs / 1000),
    },
    {
      label: t("overview.statsErrors"),
      value: format.count(overview.errorCount),
    },
  ];
  return (
    <article className="card card-pad flex flex-col gap-gutter-md">
      <header className="flex items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="section-title">{t("overview.scanDetails")}</h2>
          <p className="meta-text">{name}</p>
        </div>
        <Icon name="info" className="text-title-lg text-primary" />
      </header>
      <dl className="grid grid-cols-2 gap-x-gutter-md gap-y-gutter-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-0.5">
            <dt className="font-body text-body-sm text-on-surface-variant">
              {row.label}
            </dt>
            <dd className="font-mono text-mono-md text-on-surface tabular-nums">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {overview.scope === "folder" ? (
        <p className="font-body text-body-sm text-on-surface-variant">
          {t("overview.scanScopeFolder")}
        </p>
      ) : null}
      {overview.skippedOtherVolumes > 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant">
          {t("overview.skippedVolumes", {
            entries: format.count(overview.skippedOtherVolumes),
          })}
        </p>
      ) : null}
      {overview.errorCount > 0 ? (
        <button
          type="button"
          className="btn-secondary self-start"
          onClick={onShowErrors}
        >
          <Icon name="report" className="text-title-md" />
          {t("overview.errorDetails", {
            entries: format.count(overview.errorCount),
          })}
        </button>
      ) : null}
    </article>
  );
}
