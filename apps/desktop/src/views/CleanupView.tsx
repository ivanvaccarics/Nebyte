import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Banner } from "../components/Banner";
import { Icon } from "../components/Icon";
import { StateView } from "../components/StateView";
import { TrashDialog } from "../components/TrashDialog";
import { commands } from "../lib/commands";
import { cleanupRuleKey } from "../lib/cleanup";
import type { CleanupGroup, CleanupReview, ItemRow } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useTrash } from "../lib/useTrash";
import { useAppStore } from "../store/app";

const RISK_STYLE: Record<string, string> = {
  low: "bg-success/15 text-success border-success/30",
  medium: "bg-warning/15 text-warning border-warning/30",
  high: "bg-danger-container text-on-danger-container border-danger/30",
};

export function CleanupView() {
  const { t } = useTranslation();
  const format = useFormat();
  const session = useAppStore((state) => state.session);
  const overview = useAppStore((state) => state.overview);
  const navigate = useAppStore((state) => state.navigate);
  const rescan = useAppStore((state) => state.rescan);
  const [review, setReview] = useState<CleanupReview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.hasResult) return;
    setLoading(true);
    setError(null);
    try {
      const result = await commands.cleanupReview(session.id);
      setReview(result);
      setSelected(new Set());
      setExpanded(
        Object.fromEntries(
          result.groups.slice(0, 2).map((group) => [group.rule.id, true]),
        ),
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setLoading(false);
    }
  }, [session?.hasResult, session?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const flow = useTrash(session?.id ?? null, () => {
    setSelected(new Set());
    void load();
  });

  const allCandidates = useMemo(() => {
    const map = new Map<number, ItemRow>();
    review?.groups.forEach((group) =>
      group.candidates.forEach((row) => map.set(row.id, row)),
    );
    return map;
  }, [review]);

  const selectedItems = Array.from(selected)
    .map((id) => allCandidates.get(id))
    .filter((row): row is ItemRow => Boolean(row));
  const selectedBytes = selectedItems.reduce(
    (sum, row) => sum + row.allocated,
    0,
  );

  const toggleGroup = (group: CleanupGroup) => {
    setSelected((current) => {
      const next = new Set(current);
      const allSelected = group.candidates.every((row) => next.has(row.id));
      group.candidates.forEach((row) => {
        if (allSelected) next.delete(row.id);
        else next.add(row.id);
      });
      return next;
    });
  };

  if (!session) {
    return (
      <main className="flex-1 overflow-y-auto p-page-margin">
        <div className="max-w-3xl mx-auto card">
          <StateView
            icon="delete_sweep"
            title={t("state.noScanTitle")}
            description={t("state.noScanDesc")}
            actionLabel={t("nav.disks")}
            onAction={() => navigate("disks")}
          />
        </div>
      </main>
    );
  }

  const safeBytes = review?.safeBytes ?? overview?.cleanup.safeBytes ?? 0;
  const potentialBytes =
    review?.potentialBytes ?? overview?.cleanup.potentialBytes ?? 0;

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto p-page-margin flex flex-col gap-gutter-lg">
        <header className="flex flex-wrap items-start justify-between gap-gutter-md">
          <p className="font-label text-[10px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant/70">
            {t("cleanup.subtitle")}
          </p>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => navigate("disks")}
            >
              <Icon name="arrow_back" className="text-title-md" />
              {t("cleanup.backToOverview")}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void rescan();
              }}
            >
              <Icon name="radar" className="text-title-md" />
              {t("common.rescan")}
            </button>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="chip !cursor-default border-success/40 bg-success/10 text-success">
            {t("cleanup.safeTotal", { size: format.bytes(safeBytes) })}
          </span>
          <span className="chip !cursor-default">
            {t("cleanup.potentialTotal", {
              size: format.bytes(potentialBytes),
            })}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant">
            {t("cleanup.safeOnly")}
          </span>
        </div>

        <p className="font-body text-body-md text-on-surface-variant max-w-3xl">
          {t("cleanup.intro")}
        </p>

        {overview?.stale ? (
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
              reason: t(`stale.${overview.stale}`, {
                defaultValue: overview.stale,
              }),
            })}
          </Banner>
        ) : null}

        {error ? (
          <Banner
            tone="error"
            icon="error"
            title={t("state.errorTitle")}
            actionLabel={t("common.retry")}
            onAction={() => void load()}
          >
            {error}
          </Banner>
        ) : null}

        {!session.hasResult || loading ? (
          <div className="card card-pad flex items-center justify-center py-section">
            <Icon
              name="progress_activity"
              className="text-display-lg text-primary animate-spin"
            />
          </div>
        ) : !review || review.groups.length === 0 ? (
          <div className="card">
            <StateView
              icon="cleaning_services"
              title={t("cleanup.noneTitle")}
              description={t("cleanup.noneDesc")}
              actionLabel={t("cleanup.backToOverview")}
              onAction={() => navigate("disks")}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {review.groups.map((group) => {
              const ruleKey = cleanupRuleKey(group.rule.id);
              const groupSelected = group.candidates.filter((row) =>
                selected.has(row.id),
              ).length;
              const isExpanded = Boolean(expanded[group.rule.id]);
              return (
                <article
                  key={group.rule.id}
                  className="card p-6 flex flex-col gap-4"
                >
                  <header className="flex flex-wrap items-start justify-between gap-gutter-md">
                    <div className="flex items-start gap-gutter-md min-w-0">
                      <input
                        type="checkbox"
                        checked={
                          groupSelected === group.candidates.length &&
                          group.candidates.length > 0
                        }
                        onChange={() => toggleGroup(group)}
                        aria-label={`${t("cleanup.selectGroup")} ${t(`cleanupRule.${ruleKey}.name`)}`}
                        className="mt-1 h-4 w-4 rounded-[5px] accent-primary"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <h3 className="font-headline text-[15px] font-semibold text-on-surface">
                            {t(`cleanupRule.${ruleKey}.name`)}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full border font-label text-[9px] font-bold uppercase tracking-[0.1em] ${
                              RISK_STYLE[group.rule.risk]
                            }`}
                          >
                            {t(`cleanup.${group.rule.risk}`)}
                          </span>
                        </div>
                        <p className="meta-text">
                          {t("cleanup.groupBytes", {
                            size: format.bytes(group.bytes),
                            count: group.items,
                          })}
                          {" · "}
                          {t("cleanup.recovery")}:{" "}
                          {t(`cleanup.${group.rule.recovery}`)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-mono text-[14px] font-semibold text-secondary tabular-nums">
                        {format.bytes(group.bytes)}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost !py-gutter-xs"
                        onClick={() =>
                          setExpanded((current) => ({
                            ...current,
                            [group.rule.id]: !isExpanded,
                          }))
                        }
                      >
                        <Icon
                          name={isExpanded ? "expand_less" : "expand_more"}
                          className="text-title-md"
                        />
                        {t("cleanup.items")}
                      </button>
                    </div>
                  </header>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    <div>
                      <p className="font-label text-label-sm text-on-surface-variant">
                        {t("cleanup.explanation")}
                      </p>
                      <p className="font-body text-body-sm text-on-surface">
                        {t(`cleanupRule.${ruleKey}.explanation`)}
                      </p>
                    </div>
                    <div>
                      <p className="font-label text-label-sm text-on-surface-variant">
                        {t("cleanup.consequences")}
                      </p>
                      <p className="font-body text-body-sm text-on-surface">
                        {t(`cleanupRule.${ruleKey}.consequence`)}
                      </p>
                    </div>
                  </div>

                  {group.rule.requiresProcessClosed ? (
                    <p className="flex items-start gap-gutter-xs font-body text-body-sm text-warning">
                      <Icon name="warning" className="text-body-md shrink-0" />
                      {t("cleanup.requiresClosed", {
                        app: group.rule.requiresProcessClosed,
                      })}
                    </p>
                  ) : null}

                  {isExpanded ? (
                    <div className="rounded-xl border border-outline-variant bg-surface-low/40 overflow-hidden">
                      <ul className="divide-y divide-outline-variant/60 max-h-64 overflow-auto">
                        {group.candidates.map((row) => (
                          <li
                            key={row.id}
                            className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-low"
                          >
                            <input
                              type="checkbox"
                              checked={selected.has(row.id)}
                              onChange={() =>
                                setSelected((current) => {
                                  const next = new Set(current);
                                  if (next.has(row.id)) next.delete(row.id);
                                  else next.add(row.id);
                                  return next;
                                })
                              }
                              aria-label={t("largest.selectRow", {
                                name: row.name,
                              })}
                              className="w-4 h-4 rounded-sm accent-primary shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-body text-body-sm text-on-surface truncate">
                                {row.name}
                              </p>
                              <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                                {format.shorten(row.path)}
                              </p>
                            </div>
                            <span className="font-mono text-mono-sm text-on-surface tabular-nums shrink-0">
                              {format.bytes(row.allocated)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {group.candidatesTruncated ? (
                        <p className="px-gutter-md py-gutter-xs font-body text-body-sm text-on-surface-variant border-t border-outline-variant">
                          {t("cleanup.candidatesTruncated", {
                            items: format.count(group.candidates.length),
                          })}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}

            <p className="font-body text-body-sm text-on-surface-variant">
              {t("cleanup.dockerGuidance")}
            </p>
          </div>
        )}

        <div className="sticky bottom-3 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-4 rounded-2xl border border-outline-variant bg-surface-lowest px-4 py-3 shadow-xl">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 font-mono text-[12px] font-bold text-primary tabular-nums">
            {selectedItems.length}
          </span>
          <div className="flex flex-col gap-0.5">
            <p className="font-label text-[11.5px] font-semibold text-on-surface">
              {selectedItems.length > 0
                ? t("cleanup.summary", {
                    count: selectedItems.length,
                    size: format.bytes(selectedBytes),
                  })
                : t("cleanup.selectedEmpty")}
            </p>
            <p className="font-body text-[10px] text-on-surface-variant">
              {t("cleanup.deleteNote")}
            </p>
          </div>
          <button
            type="button"
            className="btn-danger !h-9"
            disabled={selectedItems.length === 0}
            onClick={() =>
              void flow.request(selectedItems.map((row) => row.id))
            }
          >
            <Icon name="delete" className="text-[16px]" />
            {t("cleanup.moveToTrash")}
          </button>
        </div>
      </div>

      <TrashDialog flow={flow} />
    </main>
  );
}
