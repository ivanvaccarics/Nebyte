import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { SelectedItem } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { Banner } from "./Banner";
import { Icon } from "./Icon";

interface ConfirmDialogProps {
  open: boolean;
  items: SelectedItem[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (acknowledgeHighRisk: boolean) => void;
}

const HIGH_RISK_WARNINGS = new Set([
  "warning.highRisk",
  "warning.dockerDisk",
  "warning.vmDisk",
  "warning.diskImage",
  "warning.installerImage",
  "warning.package",
]);

export function ConfirmDialog({
  open,
  items,
  busy,
  error,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [acknowledged, setAcknowledged] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setAcknowledged(false);
    setShowAll(false);
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 30);
    const previousFocus = document.activeElement as HTMLElement | null;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href]",
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
      previousFocus?.focus();
    };
  }, [busy, onClose, open]);

  if (!open) return null;

  const totalSize = items.reduce((sum, item) => sum + item.row.allocated, 0);
  const protectedCount = items.filter((item) => item.protection).length;
  const warningKeys = Array.from(
    new Set(items.flatMap((item) => item.warningKeys)),
  ).filter((key) => key !== "warning.protected");
  const highRisk = items.some(
    (item) =>
      item.risk === "high" ||
      item.warningKeys.some((key) => HIGH_RISK_WARNINGS.has(key)),
  );
  const visible = showAll ? items : items.slice(0, 40);

  return (
    <div
      className="fixed inset-0 z-40 bg-black/45 flex items-center justify-center p-gutter-lg"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-3xl max-h-[88vh] bg-surface-lowest border border-outline-variant rounded-xl shadow-2xl flex flex-col"
      >
        <header className="flex items-start justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-outline-variant">
          <div className="flex items-start gap-gutter-md">
            <span className="w-10 h-10 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
              <Icon name="delete" className="text-title-lg" />
            </span>
            <div>
              <h2
                id="confirm-title"
                className="font-headline text-title-lg text-on-surface"
              >
                {t("dialog.confirmTitle")}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {t("dialog.confirmIntro")}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t("common.close")}
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="close" className="text-title-md" />
          </button>
        </header>

        <div className="flex-1 overflow-auto px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-lg text-on-surface">
              {t("dialog.selectedItems")}
            </p>
            <p className="font-mono text-mono-md text-on-surface-variant tabular-nums">
              {t("dialog.totalSize", {
                count: items.length,
                size: format.bytes(totalSize),
              })}
            </p>
          </div>

          <div className="rounded-md border border-outline-variant overflow-hidden">
            <ul className="divide-y divide-outline-variant/70 max-h-72 overflow-auto">
              {visible.map((item) => (
                <li
                  key={item.id}
                  className="px-gutter-md py-gutter-sm flex items-start justify-between gap-gutter-md"
                >
                  <div className="min-w-0">
                    <p className="font-body text-body-md text-on-surface truncate">
                      {item.row.name}
                    </p>
                    <p
                      className="font-mono text-mono-sm text-on-surface-variant break-all"
                      title={item.row.path}
                    >
                      {item.row.path}
                    </p>
                    {item.protection ? (
                      <p className="font-body text-body-sm text-danger">
                        {t(item.protection.reasonKey)}
                      </p>
                    ) : null}
                    {item.warningKeys
                      .filter((key) => key !== item.protection?.reasonKey)
                      .map((key) => (
                        <p
                          key={key}
                          className="font-body text-body-sm text-warning"
                        >
                          {t(key)}
                        </p>
                      ))}
                  </div>
                  <span className="font-mono text-mono-md text-on-surface tabular-nums shrink-0">
                    {format.bytes(item.row.allocated)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {items.length > 40 ? (
            <button
              type="button"
              className="btn-ghost self-start !px-gutter-sm"
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll
                ? t("dialog.showLess")
                : t("dialog.showAll", { count: items.length })}
            </button>
          ) : null}

          {warningKeys.length > 0 ? (
            <div className="rounded-md border border-warning/40 bg-warning/10 px-gutter-md py-gutter-sm">
              <p className="font-label text-label-md text-on-surface">
                {t("dialog.warnings")}
              </p>
              <ul className="mt-gutter-xs flex flex-col gap-0.5">
                {warningKeys.map((key) => (
                  <li
                    key={key}
                    className="font-body text-body-sm text-on-surface-variant"
                  >
                    {t(key)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {protectedCount > 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant">
              {t("dialog.protectedTitle")} · {format.count(protectedCount)}
            </p>
          ) : null}

          <p className="font-body text-body-sm text-on-surface-variant">
            {t("dialog.trashNote")}
          </p>

          {highRisk ? (
            <label className="flex items-start gap-gutter-sm rounded-md border border-danger/40 bg-danger-container/40 px-gutter-md py-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
                className="mt-0.5"
              />
              <span className="font-body text-body-sm text-on-danger-container">
                {t("dialog.acknowledge")}
              </span>
            </label>
          ) : null}

          {error ? <Banner tone="error">{t(error)}</Banner> : null}
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm px-gutter-xl py-gutter-md border-t border-outline-variant">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            {t("common.cancel")}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="btn-danger"
            disabled={busy || (highRisk && !acknowledged)}
            onClick={() => onConfirm(acknowledged)}
          >
            <Icon
              name={busy ? "progress_activity" : "delete"}
              className={busy ? "animate-spin" : ""}
            />
            {highRisk ? t("dialog.confirmTrashHigh") : t("dialog.confirmTrash")}
          </button>
        </footer>
      </div>
    </div>
  );
}
