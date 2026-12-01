import { useCallback, useEffect, useState, type ReactNode } from "react";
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
      <div className="mx-auto flex max-w-5xl flex-col gap-gutter-lg p-page-margin">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <p className="max-w-xl font-body text-[12px] leading-relaxed text-on-surface-variant">
            {t("settings.subtitle")}
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-lowest px-3 py-1 font-mono text-[10.5px] text-on-surface-variant">
            <Icon name="verified_user" className="text-[13px] text-primary" />
            {t("onboarding.offline")} · {t("onboarding.noTelemetry")}
          </span>
        </header>

        <div className="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-12">
          <div className="flex flex-col gap-gutter-lg xl:col-span-7">
            <Section icon="palette" title={t("settings.appearance")}>
              <div className="flex flex-col divide-y divide-outline-variant/60">
                <Row
                  label={t("settings.language")}
                  hint={t("settings.languageHint")}
                >
                  <select
                    className="field !h-9 !w-44 !py-0"
                    value={settings.language}
                    onChange={(event) =>
                      void updateSettings({
                        language: event.target
                          .value as typeof settings.language,
                      })
                    }
                  >
                    <option value="system">{t("settings.system")}</option>
                    <option value="it">{t("settings.italian")}</option>
                    <option value="en">{t("settings.english")}</option>
                  </select>
                </Row>

                <Row label={t("settings.theme")}>
                  <Segmented
                    value={settings.theme}
                    ariaLabel={t("settings.theme")}
                    onChange={(theme) =>
                      void updateSettings({
                        theme: theme as typeof settings.theme,
                      })
                    }
                    options={[
                      { value: "system", label: t("settings.system") },
                      { value: "light", label: t("settings.light") },
                      { value: "dark", label: t("settings.dark") },
                    ]}
                  />
                </Row>

                <Row label={t("settings.units")} hint={t("settings.unitsHint")}>
                  <select
                    className="field !h-9 !w-44 !py-0"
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
                </Row>
              </div>
            </Section>

            <Section
              icon="shield_lock"
              title={t("settings.privacy")}
              hint={t("settings.scanPermissionsHint")}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-label text-[12px] font-semibold text-on-surface">
                      {t("settings.exclusions")}
                    </p>
                    <p className="font-body text-[10.5px] text-on-surface-variant">
                      {t("settings.exclusionsHint")}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary shrink-0"
                    onClick={() => void addExclusion()}
                  >
                    <Icon name="create_new_folder" className="text-[16px]" />
                    {t("settings.addFolder")}
                  </button>
                </div>

                {settings.exclusions.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-outline-variant px-4 py-3 font-body text-[11px] text-on-surface-variant">
                    {t("settings.emptyExclusions")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {settings.exclusions.map((path) => (
                      <li
                        key={path}
                        className="group flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-low/60 px-3 py-2"
                      >
                        <Icon
                          name="folder"
                          className="text-[15px] text-on-surface-variant"
                        />
                        <span className="truncate font-mono text-[10.5px] text-on-surface">
                          {format.shorten(path)}
                        </span>
                        <button
                          type="button"
                          className="icon-button !ml-auto !h-7 !w-7"
                          aria-label={`${t("common.remove")} ${path}`}
                          onClick={() => void removeExclusion(path)}
                        >
                          <Icon name="close" className="text-[14px]" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Toggle
                checked={settings.redactPaths}
                onChange={(checked) =>
                  void updateSettings({ redactPaths: checked })
                }
                label={t("settings.redactPaths")}
                hint={t("settings.redactPathsHint")}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-low/60 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      appInfo?.fullDiskAccess ? "bg-primary" : "bg-warning"
                    }`}
                  />
                  <div>
                    <p className="font-label text-[11.5px] font-semibold text-on-surface">
                      {t("settings.fullDiskAccess")}
                    </p>
                    <p className="font-body text-[10.5px] text-on-surface-variant">
                      {appInfo?.fullDiskAccess
                        ? t("settings.granted")
                        : t("settings.notGranted")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={openPrivacy}
                >
                  <Icon name="lock_open" className="text-[15px]" />
                  {t("settings.openPrivacy")}
                </button>
              </div>
            </Section>

            <Section
              icon="history"
              title={t("settings.operationLog")}
              hint={t("settings.operationLogHint")}
              action={
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void clearLog()}
                  disabled={log.length === 0}
                >
                  {t("settings.clearLog")}
                </button>
              }
            >
              {log.length === 0 ? (
                <p className="font-body text-[11px] text-on-surface-variant">
                  {t("settings.noLog")}
                </p>
              ) : (
                <div className="max-h-72 overflow-auto rounded-xl border border-outline-variant">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-surface-low">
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
                            className="whitespace-nowrap px-3 py-2 font-label text-[9px] font-bold uppercase tracking-[0.1em] text-on-surface-variant"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {log.map((entry, index) => (
                        <tr
                          key={`${entry.timestampMs}-${index}`}
                          className="transition-colors hover:bg-surface-low/60"
                        >
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-on-surface-variant">
                            {format.dateTime(entry.timestampMs / 1000)}
                          </td>
                          <td className="px-3 py-2 font-body text-[11px] text-on-surface">
                            {t(`log.action.${entry.action}`, {
                              defaultValue: entry.action,
                            })}
                          </td>
                          <td className="max-w-[16rem] truncate px-3 py-2 font-mono text-[10px] text-on-surface-variant">
                            {entry.path ? format.shorten(entry.path) : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-on-surface tabular-nums">
                            {entry.size !== undefined
                              ? format.bytes(entry.size)
                              : "—"}
                          </td>
                          <td className="px-3 py-2 font-body text-[11px]">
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
            </Section>
          </div>

          <div className="flex flex-col gap-gutter-lg xl:col-span-5">
            <Section icon="info" title={t("settings.about")}>
              <dl className="flex flex-col divide-y divide-outline-variant/60">
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <dt className="font-body text-[11px] text-on-surface-variant">
                    {t("app.name")}
                  </dt>
                  <dd className="font-mono text-[11px] text-on-surface">
                    {t("settings.version", {
                      version: appInfo?.appVersion ?? "0.1.0",
                    })}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <dt className="font-body text-[11px] text-on-surface-variant">
                    {t("settings.scanPermissions")}
                  </dt>
                  <dd className="max-w-[14rem] truncate font-mono text-[11px] text-on-surface">
                    {appInfo?.computerName} · {appInfo?.platform}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="font-label text-[11px] font-semibold text-on-surface">
                  {t("settings.licenses")}
                </p>
                <p className="font-body text-[10.5px] leading-relaxed text-on-surface-variant">
                  {t("settings.licensesHint")}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "onboarding.offline",
                  "onboarding.noTelemetry",
                  "onboarding.trashOnly",
                ].map((key) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-low px-2.5 py-1 font-body text-[9.5px] text-on-surface-variant"
                  >
                    <Icon name="check" className="text-[12px] text-primary" />
                    {t(key)}
                  </span>
                ))}
              </div>
            </Section>

            <Section
              icon="folder_delete"
              title={t("settings.dangerZone")}
              danger
            >
              <div className="flex flex-col gap-3">
                <div>
                  <p className="font-label text-[12px] font-semibold text-on-surface">
                    {t("settings.clearData")}
                  </p>
                  <p className="font-body text-[10.5px] leading-relaxed text-on-surface-variant">
                    {t("settings.clearDataHint")}
                  </p>
                </div>
                {confirmClear ? (
                  <div className="flex items-center gap-2">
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
                    className="btn-secondary self-start !border-danger/40 !text-danger hover:!bg-danger/5"
                    onClick={() => setConfirmClear(true)}
                  >
                    <Icon name="delete_forever" className="text-[16px]" />
                    {t("settings.clearData")}
                  </button>
                )}
                {confirmClear ? (
                  <Banner tone="warning" icon="warning">
                    {t("settings.clearDataConfirm")}
                  </Banner>
                ) : null}
              </div>
            </Section>
          </div>
        </div>
      </div>
    </main>
  );
}

function Section({
  icon,
  title,
  hint,
  action,
  danger = false,
  children,
}: {
  icon: string;
  title: string;
  hint?: string;
  action?: ReactNode;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="card flex flex-col gap-4 p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
              danger ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"
            }`}
          >
            <Icon name={icon} className="text-[18px]" />
          </span>
          <div>
            <h2 className="font-headline text-[15px] font-semibold text-on-surface">
              {title}
            </h2>
            {hint ? (
              <p className="max-w-sm font-body text-[10.5px] leading-relaxed text-on-surface-variant">
                {hint}
              </p>
            ) : null}
          </div>
        </div>
        {action}
      </header>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-label text-[12px] font-semibold text-on-surface">
          {label}
        </p>
        {hint ? (
          <p className="max-w-xs font-body text-[10.5px] leading-relaxed text-on-surface-variant">
            {hint}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Segmented({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-low p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`px-3 py-1 rounded-lg font-label text-[10.5px] font-semibold transition-colors duration-state-change ${
              active
                ? "bg-surface-lowest text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-4 rounded-xl border border-outline-variant bg-surface-low/60 px-4 py-3 text-left transition-colors hover:bg-surface-low"
    >
      <span className="min-w-0">
        <span className="block font-label text-[12px] font-semibold text-on-surface">
          {label}
        </span>
        <span className="block font-body text-[10.5px] leading-relaxed text-on-surface-variant">
          {hint}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-primary" : "bg-surface-high"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface-lowest shadow-sm transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}
