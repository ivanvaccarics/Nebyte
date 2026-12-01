import { useTranslation } from "react-i18next";

import type { TrashFlow } from "../lib/useTrash";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";
import { Icon } from "./Icon";

/// Post-operation report. It shows moved bytes separately from space freed and
/// lists every skipped or failed item with its reason (SAFE-05, SAFE-06).
export function TrashResultDialog({ flow }: { flow: TrashFlow }) {
  const { t } = useTranslation();
  const format = useFormat();
  const rescan = useAppStore((state) => state.rescan);
  const report = flow.report;
  if (!report) return null;

  const failed = report.failedCount > 0;
  const skipped = report.skippedCount > 0;
  const title = failed
    ? t("trash.failedTitle")
    : skipped
      ? t("trash.skippedTitle")
      : t("trash.movedTitle");

  return (
    <div
      className="fixed inset-0 z-40 bg-black/45 flex items-center justify-center p-gutter-lg"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trash-result-title"
        className="w-full max-w-2xl max-h-[86vh] bg-surface-lowest border border-outline-variant rounded-xl shadow-2xl flex flex-col"
      >
        <header className="flex items-start justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-outline-variant">
          <div className="flex items-start gap-gutter-md">
            <span
              className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                failed
                  ? "bg-danger-container text-on-danger-container"
                  : skipped
                    ? "bg-warning/15 text-warning"
                    : "bg-success/15 text-success"
              }`}
            >
              <Icon name={failed || skipped ? "warning" : "check_circle"} />
            </span>
            <div>
              <h2
                id="trash-result-title"
                className="font-headline text-title-lg text-on-surface"
              >
                {title}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {t("trash.movedSummary", {
                  count: report.movedCount,
                  size: format.bytes(report.movedBytes),
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t("common.close")}
            onClick={flow.dismissResult}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="flex-1 overflow-auto px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-xs">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              {t("trash.freedSummary", {
                size: format.bytes(report.freedBytes),
              })}
            </span>
            {skipped ? (
              <span className="font-body text-body-sm text-warning">
                {t("trash.skippedSummary", { count: report.skippedCount })}
              </span>
            ) : null}
            {failed ? (
              <span className="font-body text-body-sm text-danger">
                {t("trash.failedSummary", { count: report.failedCount })}
              </span>
            ) : null}
          </div>

          <ul className="divide-y divide-outline-variant/60 rounded-md border border-outline-variant max-h-72 overflow-auto">
            {report.results.map((result) => {
              const status = result.moved
                ? t("log.result.moved")
                : result.reasonKey
                  ? t("log.result.skipped")
                  : t("log.result.failed");
              return (
                <li
                  key={`${result.id}-${result.path}`}
                  className="px-gutter-md py-gutter-sm"
                >
                  <div className="flex items-start justify-between gap-gutter-md">
                    <p className="font-mono text-mono-sm text-on-surface break-all">
                      {result.path}
                    </p>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                      {format.bytes(result.size)}
                    </span>
                  </div>
                  <p
                    className={`font-body text-body-sm ${
                      result.moved ? "text-on-surface-variant" : "text-warning"
                    }`}
                  >
                    {status}
                    {result.reasonKey ? ` · ${t(result.reasonKey)}` : ""}
                    {result.error ? ` · ${result.error}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>

          <p className="font-body text-body-sm text-on-surface-variant">
            {t("trash.spaceNote")}
          </p>
          {report.requiresRescan ? (
            <p className="font-body text-body-sm text-warning">
              {t("trash.requiresRescan")}
            </p>
          ) : null}
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm px-gutter-xl py-gutter-md border-t border-outline-variant">
          {report.requiresRescan ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                flow.dismissResult();
                void rescan();
              }}
            >
              <Icon name="radar" className="text-title-md" />
              {t("trash.rescanNow")}
            </button>
          ) : null}
          <button
            type="button"
            className="btn-secondary"
            onClick={flow.dismissResult}
          >
            {t("common.close")}
          </button>
        </footer>
      </div>
    </div>
  );
}
