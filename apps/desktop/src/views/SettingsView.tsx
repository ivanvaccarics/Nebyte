import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Banner } from "../components/Banner";
import { Icon } from "../components/Icon";
import { commands } from "../lib/commands";
import { pickFolder } from "../lib/ipc";
import type { OperationLogEntry } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";

const DEFAULT_SETTINGS = {
  language: "system" as const,
  theme: "system" as const,
  units: "auto" as const,
  exclusions: [],
  redactPaths: false,
};

export function SettingsView() {
  const { t } = useTranslation();
  const format = useFormat();
  const appInfo = useAppStore((state) => state.appInfo);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const addToast = useAppStore((state) => state.addToast);
  const [log, setLog] = useState<OperationLogEntry[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const loadLog = useCallback(async () => {
    try {
      setLog(await commands.operationLog(200));
    } catch {
      setLog([]);
    }
  }, []);

  useEffect(() => {
    void loadLog();
  }, [loadLog]);

  const addExclusion = async () => {
    const path = await pickFolder(t("settings.addFolder"));
    if (!path) return;
    if (settings.exclusions.includes(path)) return;
    await updateSettings({ exclusions: [...settings.exclusions, path] });
    addToast("success", t("settings.exclusionAdded"));
  };

  const removeExclusion = async (path: string) => {
    await updateSettings({
      exclusions: settings.exclusions.filter((entry) => entry !== path),
    });
    addToast("success", t("settings.exclusionRemoved"));
  };

  const openPrivacy = () => {
    commands
      .openPrivacySettings()
      .catch(() => addToast("error", t("errors.generic")));
  };

  const clearLog = async () => {
    try {
      await commands.clearOperationLog();
      setLog([]);
      addToast("success", t("toast.logCleared"));
    } catch {
      addToast("error", t("errors.generic"));
    }
  };

  const clearLocalData = async () => {
    try {
      await commands.clearLocalData();
      await updateSettings(DEFAULT_SETTINGS);
      setLog([]);
      setConfirmClear(false);
      addToast("success", t("toast.dataCleared"));
    } catch {
      addToast("error", t("errors.generic"));
    }
  };

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto p-page-margin flex flex-col gap-gutter-lg">
        <p className="meta-text">{t("settings.subtitle")}</p>

        <section className="card card-pad flex flex-col gap-gutter-lg">
          <header className="flex items-center gap-gutter-sm">
            <Icon name="palette" className="text-title-lg text-primary" />
            <h3 className="section-title">{t("settings.appearance")}</h3>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("settings.language")}
              </span>
              <select
                className="field"
                value={settings.language}
                onChange={(event) =>
                  void updateSettings({
                    language: event.target.value as typeof settings.language,
                  })
                }
              >
                <option value="system">{t("settings.system")}</option>
                <option value="it">{t("settings.italian")}</option>
                <option value="en">{t("settings.english")}</option>
              </select>
              <span className="font-body text-body-sm text-on-surface-variant">
                {t("settings.languageHint")}
              </span>
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg text-on-surface">
                {t("settings.theme")}
              </span>
              <div className="inline-flex items-center p-gutter-xs rounded-md bg-surface-container border border-outline-variant gap-gutter-xs">
                {(["system", "light", "dark"] as const).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    aria-pressed={settings.theme === theme}
                    onClick={() => void updateSettings({ theme })}
                    className={`flex-1 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change ${
                      settings.theme === theme
                        ? "bg-surface-lowest text-primary shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {t(`settings.${theme}`)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-gutter-xs md:col-span-2">
              <span className="font-label text-label-lg text-on-surface">
                {t("settings.units")}
              </span>
              <select
                className="field md:max-w-sm"
                value={settings.units}
                onChange={(event) =>
                  void updateSettings({
                    units: event.target.value as typeof settings.units,
                  })
                }
              >
                <option value="auto">{t("settings.auto")}</option>
                <option value="decimal">{t("settings.decimal")}</option>
                <option value="binary">{t("settings.binary")}</option>
              </select>
              <span className="font-body text-body-sm text-on-surface-variant">
                {t("settings.unitsHint")}
              </span>
            </label>
          </div>
        </section>

        <section className="card card-pad flex flex-col gap-gutter-lg">
          <header className="flex items-center gap-gutter-sm">
            <Icon name="shield_lock" className="text-title-lg text-primary" />
            <h3 className="section-title">{t("settings.privacy")}</h3>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <p className="font-label text-label-lg text-on-surface">
                  {t("settings.exclusions")}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {t("settings.exclusionsHint")}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => void addExclusion()}
              >
                <Icon name="create_new_folder" className="text-title-md" />
                {t("settings.addFolder")}
              </button>
            </div>

            {settings.exclusions.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                {t("settings.emptyExclusions")}
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-xs">
                {settings.exclusions.map((path) => (
                  <li
                    key={path}
                    className="flex items-center justify-between gap-gutter-sm rounded-md bg-surface-low border border-outline-variant px-gutter-md py-gutter-sm"
                  >
                    <span className="font-mono text-mono-sm text-on-surface truncate">
                      {format.shorten(path)}
                    </span>
                    <button
                      type="button"
                      className="icon-button !w-8 !h-8"
                      aria-label={`${t("common.remove")} ${path}`}
                      onClick={() => void removeExclusion(path)}
                    >
                      <Icon name="delete" className="text-body-lg" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="flex items-start gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={settings.redactPaths}
              onChange={(event) =>
                void updateSettings({ redactPaths: event.target.checked })
              }
              className="mt-0.5 w-4 h-4 rounded-sm accent-primary"
            />
            <span>
              <span className="font-label text-label-lg text-on-surface block">
                {t("settings.redactPaths")}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {t("settings.redactPathsHint")}
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-gutter-md rounded-md border border-outline-variant bg-surface-low px-gutter-md py-gutter-sm">
            <div>
              <p className="font-label text-label-md text-on-surface">
                {t("settings.fullDiskAccess")}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {appInfo?.fullDiskAccess
                  ? t("settings.granted")
                  : t("settings.notGranted")}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={openPrivacy}
            >
              <Icon name="lock_open" className="text-title-md" />
              {t("settings.openPrivacy")}
            </button>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {t("settings.scanPermissionsHint")}
          </p>
        </section>

        <section className="card card-pad flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <Icon name="history" className="text-title-lg text-primary" />
              <div>
                <h3 className="section-title">{t("settings.operationLog")}</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {t("settings.operationLogHint")}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void clearLog()}
              disabled={log.length === 0}
            >
              {t("settings.clearLog")}
            </button>
          </header>

          {log.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              {t("settings.noLog")}
            </p>
          ) : (
            <div className="overflow-auto max-h-72 rounded-md border border-outline-variant">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-low sticky top-0">
                  <tr>
                    {[
                      t("settings.logTime"),
                      t("settings.logAction"),
                      t("settings.logPath"),
                      t("settings.logSize"),
                      t("settings.logResult"),
                    ].map((label) => (
                      <th
                        key={label}
                        scope="col"
                        className="px-gutter-md py-gutter-sm font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {log.map((entry, index) => (
                    <tr key={`${entry.timestampMs}-${index}`}>
                      <td className="px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface-variant whitespace-nowrap">
                        {format.dateTime(entry.timestampMs / 1000)}
                      </td>
                      <td className="px-gutter-md py-gutter-xs font-body text-body-sm text-on-surface">
                        {t(`log.action.${entry.action}`, {
                          defaultValue: entry.action,
                        })}
                      </td>
                      <td className="px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface-variant max-w-[18rem] truncate">
                        {entry.path ? format.shorten(entry.path) : "—"}
                      </td>
                      <td className="px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface tabular-nums whitespace-nowrap">
                        {entry.size !== undefined
                          ? format.bytes(entry.size)
                          : "—"}
                      </td>
                      <td className="px-gutter-md py-gutter-xs font-body text-body-sm">
                        <span
                          className={
                            entry.result === "failed"
                              ? "text-danger"
                              : entry.result === "skipped"
                                ? "text-warning"
                                : "text-on-surface-variant"
                          }
                        >
                          {t(`log.result.${entry.result}`, {
                            defaultValue: entry.result,
                          })}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card card-pad flex flex-col gap-gutter-md">
          <header className="flex items-center gap-gutter-sm">
            <Icon name="folder_delete" className="text-title-lg text-danger" />
            <h3 className="section-title">{t("settings.dangerZone")}</h3>
          </header>
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <p className="font-label text-label-md text-on-surface">
                {t("settings.clearData")}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {t("settings.clearDataHint")}
              </p>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmClear(false)}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => void clearLocalData()}
                >
                  {t("common.confirm")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmClear(true)}
              >
                {t("settings.clearData")}
              </button>
            )}
          </div>
          {confirmClear ? (
            <Banner tone="warning" icon="warning">
              {t("settings.clearDataConfirm")}
            </Banner>
          ) : null}
        </section>

        <section className="card card-pad flex flex-col gap-gutter-md">
          <header className="flex items-center gap-gutter-sm">
            <Icon name="info" className="text-title-lg text-primary" />
            <h3 className="section-title">{t("settings.about")}</h3>
          </header>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <dt className="font-body text-body-sm text-on-surface-variant">
                {t("app.name")}
              </dt>
              <dd className="font-mono text-mono-md text-on-surface">
                {t("settings.version", {
                  version: appInfo?.appVersion ?? "0.1.0",
                })}
              </dd>
            </div>
            <div>
              <dt className="font-body text-body-sm text-on-surface-variant">
                {t("settings.scanPermissions")}
              </dt>
              <dd className="font-mono text-mono-md text-on-surface">
                {appInfo?.computerName} · {appInfo?.platform}
              </dd>
            </div>
          </dl>
          <div>
            <p className="font-label text-label-md text-on-surface">
              {t("settings.licenses")}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t("settings.licensesHint")}
            </p>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {t("onboarding.offline")} · {t("onboarding.noTelemetry")} ·{" "}
            {t("onboarding.trashOnly")}
          </p>
        </section>
      </div>
    </main>
  );
}
