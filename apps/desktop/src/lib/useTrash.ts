import { useState } from "react";
import i18n from "../i18n";
import { commands } from "./commands";
import type { SelectedItem, TrashReport } from "./types";
import { errorMessage, useAppStore } from "../store/app";

export interface TrashFlow {
  open: boolean;
  items: SelectedItem[];
  report: TrashReport | null;
  busy: boolean;
  error: string | null;
  request: (ids: number[]) => Promise<void>;
  confirm: (acknowledgeHighRisk: boolean) => Promise<void>;
  close: () => void;
  dismissResult: () => void;
}

/// Shared confirmation and execution flow for every screen that can move
/// items to the Trash. The backend re-validates every id, so a stale dialog can
/// never delete something the user has not seen.
export function useTrash(
  sessionId: string | null,
  onComplete?: (report: TrashReport) => void,
): TrashFlow {
  const [ids, setIds] = useState<number[] | null>(null);
  const [items, setItems] = useState<SelectedItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TrashReport | null>(null);
  const addToast = useAppStore((state) => state.addToast);
  const refreshOverview = useAppStore((state) => state.refreshOverview);

  const request = async (nextIds: number[]) => {
    if (!sessionId || nextIds.length === 0) return;
    setIds(nextIds);
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const selected = await commands.selectedItems(sessionId, nextIds);
      setItems(selected);
    } catch (failure) {
      // Never show a confirmation the user cannot actually inspect (SAFE-02).
      setItems([]);
      setIds(null);
      addToast("error", errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (busy) return;
    setIds(null);
    setItems([]);
    setError(null);
  };

  const confirm = async (acknowledgeHighRisk: boolean) => {
    if (!sessionId || !ids) return;
    setBusy(true);
    setError(null);
    try {
      const report = await commands.trashItems(
        sessionId,
        ids,
        true,
        acknowledgeHighRisk,
      );
      if (report.movedCount > 0) {
        addToast(
          "success",
          String(i18n.t("toast.trashDone", { count: report.movedCount })),
        );
      }
      if (report.failedCount > 0) {
        addToast(
          "error",
          String(i18n.t("trash.failedSummary", { count: report.failedCount })),
        );
      }
      if (report.skippedCount > 0) {
        addToast(
          "info",
          String(
            i18n.t("trash.skippedSummary", { count: report.skippedCount }),
          ),
        );
      }
      useAppStore.setState((state) =>
        state.session
          ? { session: { ...state.session, stale: "filesMoved" } }
          : {},
      );
      await refreshOverview();
      onComplete?.(report);
      setIds(null);
      setItems([]);
      setReport(report);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  return {
    open: ids !== null,
    items,
    report,
    busy,
    error,
    request,
    confirm,
    close,
    dismissResult: () => setReport(null),
  };
}
