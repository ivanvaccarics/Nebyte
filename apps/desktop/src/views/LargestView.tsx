import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Banner } from "../components/Banner";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { FilterChip } from "../components/FilterChip";
import { Icon } from "../components/Icon";
import { ImpactBars } from "../components/ImpactBars";
import { ItemTable, type SortDir, type SortKey } from "../components/ItemTable";
import { StateView } from "../components/StateView";
import { TrashDialog } from "../components/TrashDialog";
import { CATEGORY_TOKEN } from "../lib/format";
import { commands } from "../lib/commands";
import { copyText } from "../lib/ipc";
import type { ItemPage, ItemRow } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useTrash } from "../lib/useTrash";
import { useAppStore } from "../store/app";

export function LargestView() {
  const { t } = useTranslation();
  const format = useFormat();
  const session = useAppStore((state) => state.session);
  const overview = useAppStore((state) => state.overview);
  const mode = useAppStore((state) => state.largestMode);
  const root = useAppStore((state) => state.largestRoot);
  const rootLabel = useAppStore((state) => state.largestRootLabel);
  const category = useAppStore((state) => state.largestCategory);
  const minSize = useAppStore((state) => state.largestMinSize);
  const text = useAppStore((state) => state.largestText);
  const limit = useAppStore((state) => state.largestLimit);
  const setLargest = useAppStore((state) => state.setLargest);
  const navigate = useAppStore((state) => state.navigate);
  const addToast = useAppStore((state) => state.addToast);
  const appInfo = useAppStore((state) => state.appInfo);
  const rescan = useAppStore((state) => state.rescan);

  const [page, setPage] = useState<ItemPage | null>(null);
  const [impact, setImpact] = useState<ItemRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("size");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selected, setSelected] = useState<Map<number, ItemRow>>(new Map());
  const [context, setContext] = useState<{
    x: number;
    y: number;
    row: ItemRow;
  } | null>(null);
  const [debouncedText, setDebouncedText] = useState(text);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedText(text), 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    setSelected(new Map());
  }, [session?.id, root, mode]);

  const loadPage = useCallback(async () => {
    if (!session?.hasResult) return;
    setLoading(true);
    setError(null);
    try {
      const categories = category ? [category] : [];
      const [pageResult, impactResult] = await Promise.all([
        commands.items({
          sessionId: session.id,
          mode,
          root,
          offset: 0,
          limit,
          sortKey,
          sortDir,
          categories,
          minSize: minSize || undefined,
          text: debouncedText || undefined,
        }),
        commands.items({
          sessionId: session.id,
          mode,
          root,
          offset: 0,
          limit: 6,
          sortKey: "size",
          sortDir: "desc",
          categories,
          minSize: minSize || undefined,
          text: debouncedText || undefined,
        }),
      ]);
      setPage(pageResult);
      setImpact(impactResult.items);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setPage(null);
    } finally {
      setLoading(false);
    }
  }, [
    category,
    debouncedText,
    limit,
    minSize,
    mode,
    root,
    session?.hasResult,
    session?.id,
    sortDir,
    sortKey,
  ]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const flow = useTrash(session?.id ?? null, () => {
    setSelected(new Map());
    void loadPage();
  });

  const resetFilters = () => {
    setLargest({
      largestCategory: null,
      largestMinSize: 0,
      largestText: "",
      largestRoot: 0,
      largestRootLabel: "",
      largestMode: "files",
    });
  };

  const filtersActive =
    category !== null || minSize > 0 || text.length > 0 || root !== 0;

  const allCount = useMemo(
    () => page?.facets.reduce((sum, facet) => sum + facet.count, 0) ?? 0,
    [page],
  );

  const toggle = (id: number) => {
    const row =
      page?.items.find((item) => item.id === id) ??
      impact.find((item) => item.id === id);
    if (!row) return;
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(id)) next.delete(id);
      else next.set(id, row);
      return next;
    });
  };

  const visibleSelected = page
    ? page.items.filter((item) => selected.has(item.id)).length
    : 0;
  const allVisibleSelected = Boolean(
    page && page.items.length > 0 && visibleSelected === page.items.length,
  );
  const someVisibleSelected = visibleSelected > 0 && !allVisibleSelected;

  const toggleAllVisible = () => {
    if (!page) return;
    setSelected((current) => {
      const next = new Map(current);
      if (allVisibleSelected) {
        page.items.forEach((item) => next.delete(item.id));
      } else {
        page.items.forEach((item) => next.set(item.id, item));
      }
      return next;
    });
  };

  const selectedItems = Array.from(selected.values());
  const selectedBytes = selectedItems.reduce(
    (sum, item) => sum + item.allocated,
    0,
  );

  const matchesFilters = (row: ItemRow): boolean => {
    if (mode === "files" && row.kind !== "file") return false;
    if (
      mode === "folders" &&
      row.kind !== "directory" &&
      row.kind !== "package"
    ) {
      return false;
    }
    if (category && row.category !== category) return false;
    if (minSize && row.allocated < minSize) return false;
    if (
      debouncedText &&
      !row.name.toLowerCase().includes(debouncedText.toLowerCase()) &&
      !row.path.toLowerCase().includes(debouncedText.toLowerCase())
    ) {
      return false;
    }
    return true;
  };

  const hidden = selectedItems.filter((row) => !matchesFilters(row));
  const hiddenBytes = hidden.reduce((sum, row) => sum + row.allocated, 0);

  const reveal = async (row: ItemRow) => {
    if (!session) return;
    try {
      await commands.revealItem(session.id, row.id);
      addToast("success", t("toast.revealed"));
    } catch (failure) {
      addToast(
        "error",
        failure instanceof Error ? failure.message : String(failure),
      );
    }
  };

  const copyPath = async (row: ItemRow) => {
    if (!session) return;
    try {
      const path = await commands.copyItemPath(session.id, row.id);
      await copyText(path);
      addToast("success", t("toast.copied"));
    } catch (failure) {
      addToast(
        "error",
        failure instanceof Error ? failure.message : String(failure),
      );
    }
  };

  const addSelection = (row: ItemRow) => {
    setSelected((current) => new Map(current).set(row.id, row));
  };

  const changeSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((direction) => (direction === "desc" ? "asc" : "desc"));
      return;
    }
    setSortKey(key);
    setSortDir(key === "name" ? "asc" : "desc");
  };

  const contextItems: ContextMenuItem[] = context
    ? [
        {
          id: "reveal",
          label: t(appInfo?.revealLabelKey ?? "largest.reveal"),
          icon: "folder_open",
          onSelect: () => void reveal(context.row),
        },
        {
          id: "copy",
          label: t("largest.copyPath"),
          icon: "content_copy",
          onSelect: () => void copyPath(context.row),
        },
        {
          id: "add",
          label: t("largest.addSelection"),
          icon: "checklist",
          onSelect: () => addSelection(context.row),
        },
        {
          id: "trash",
          label: t("largest.moveToTrash"),
          icon: "delete",
          danger: true,
          onSelect: () => void flow.request([context.row.id]),
        },
      ]
    : [];

  if (!session) {
    return (
      <main className="flex-1 overflow-y-auto p-page-margin">
        <div className="max-w-3xl mx-auto card">
          <StateView
            icon="bar_chart"
            title={t("state.noScanTitle")}
            description={t("state.noScanDesc")}
            actionLabel={t("nav.disks")}
            onAction={() => navigate("disks")}
          />
        </div>
      </main>
    );
  }

  const denominator =
    overview?.scope === "volume"
      ? (overview.volume?.usedBytes ?? overview.scannedAllocated)
      : (overview?.scannedAllocated ?? 0);
  const contextName =
    overview?.scope === "volume"
      ? (overview.volume?.name ?? session.rootName)
      : root !== 0
        ? rootLabel || session.rootName
        : session.rootName;

  return (
    <main className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto p-page-margin flex flex-col gap-gutter-lg">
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

        {!session.hasResult ? (
          <div className="card">
            <StateView
              icon="radar"
              title={t("largest.scanningTitle")}
              description={t("largest.scanningDesc")}
              actionLabel={t("nav.disks")}
              onAction={() => navigate("disks")}
            />
          </div>
        ) : session.status === "failed" ? (
          <div className="card">
            <StateView
              icon="error"
              title={t("overview.errorTitle")}
              description={t("overview.errorDesc")}
              actionLabel={t("nav.disks")}
              onAction={() => navigate("disks")}
            />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div
                role="tablist"
                aria-label={t("largest.title")}
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-low border border-outline-variant"
              >
                {(["files", "folders"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={mode === option}
                    onClick={() => setLargest({ largestMode: option })}
                    className={`px-3 py-1 rounded-lg font-label text-[10.5px] font-semibold transition-colors duration-state-change ${
                      mode === option
                        ? "bg-surface-lowest text-primary shadow-sm"
                        : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {t(
                      option === "files" ? "largest.files" : "largest.folders",
                    )}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                {root !== 0 ? (
                  <button
                    type="button"
                    className="chip hover:border-primary"
                    onClick={() =>
                      setLargest({ largestRoot: 0, largestRootLabel: "" })
                    }
                    title={t("map.upOneLevel")}
                  >
                    <Icon name="folder_open" className="text-body-md" />
                    <span className="truncate max-w-[14rem]">
                      {rootLabel || t("map.currentRoot")}
                    </span>
                    <Icon name="close" className="text-body-sm" />
                  </button>
                ) : null}
                <select
                  aria-label={t("largest.topN")}
                  value={limit}
                  onChange={(event) =>
                    setLargest({ largestLimit: Number(event.target.value) })
                  }
                  className="field !w-auto !py-gutter-xs font-label text-label-md"
                >
                  <option value={50}>{t("largest.top50")}</option>
                  <option value={100}>{t("largest.top100")}</option>
                  <option value={500}>{t("largest.top500")}</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <FilterChip
                  active={category === null}
                  onClick={() => setLargest({ largestCategory: null })}
                  count={allCount}
                >
                  {t("common.all")}
                </FilterChip>
                {(page?.facets ?? [])
                  .filter((facet) => facet.count > 0)
                  .map((facet) => (
                    <FilterChip
                      key={facet.category}
                      active={category === facet.category}
                      onClick={() =>
                        setLargest({
                          largestCategory:
                            category === facet.category ? null : facet.category,
                        })
                      }
                      dotColor={`var(--${CATEGORY_TOKEN[facet.category]})`}
                      count={facet.count}
                    >
                      {t(`category.${facet.category}`)}
                    </FilterChip>
                  ))}
                {[1_000_000_000, 10_000_000_000].map((value) => (
                  <FilterChip
                    key={value}
                    active={minSize === value}
                    onClick={() =>
                      setLargest({
                        largestMinSize: minSize === value ? 0 : value,
                      })
                    }
                  >
                    {t("largest.minSizeChip", { size: format.bytes(value) })}
                  </FilterChip>
                ))}
                {filtersActive ? (
                  <button
                    type="button"
                    className="btn-ghost !py-gutter-xs !px-gutter-sm"
                    onClick={resetFilters}
                  >
                    <Icon name="filter_alt_off" className="text-body-md" />
                    {t("largest.resetFilters")}
                  </button>
                ) : null}
              </div>

              <div className="relative w-64 max-w-full">
                <Icon
                  name="search"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-body-lg text-on-surface-variant pointer-events-none"
                />
                <input
                  type="search"
                  value={text}
                  onChange={(event) =>
                    setLargest({ largestText: event.target.value })
                  }
                  placeholder={t("largest.search")}
                  aria-label={t("largest.search")}
                  className="field !pl-9"
                />
              </div>
            </div>

            {error ? (
              <Banner
                tone="error"
                icon="error"
                title={t("state.errorTitle")}
                actionLabel={t("common.retry")}
                onAction={() => void loadPage()}
              >
                {error}
              </Banner>
            ) : null}

            {impact.length > 0 ? (
              <ImpactBars
                items={impact}
                denominator={denominator}
                contextName={contextName}
                selected={new Set(selected.keys())}
                onToggle={toggle}
                onContextMenu={(row, event) =>
                  setContext({ x: event.clientX, y: event.clientY, row })
                }
              />
            ) : null}

            {selectedItems.length > 0 ? (
              <div className="sticky bottom-3 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-4 rounded-2xl border border-primary/30 bg-surface-lowest px-4 py-2.5 shadow-xl">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary font-mono text-[11px] font-bold text-on-primary tabular-nums">
                  {selectedItems.length}
                </span>
                <div className="flex flex-col gap-0.5">
                  <p className="font-label text-[11.5px] font-semibold text-on-surface">
                    {t("largest.selectedCount", {
                      count: selectedItems.length,
                    })}
                    {" · "}
                    <span className="font-mono tabular-nums">
                      {format.bytes(selectedBytes)}
                    </span>
                  </p>
                  {hidden.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <p className="font-body text-[10px] text-warning">
                        {t("largest.hiddenSelected", {
                          count: hidden.length,
                          size: format.bytes(hiddenBytes),
                        })}
                      </p>
                      <button
                        type="button"
                        className="font-body text-[10px] text-primary hover:underline"
                        onClick={() =>
                          setSelected((current) => {
                            const next = new Map(current);
                            hidden.forEach((row) => next.delete(row.id));
                            return next;
                          })
                        }
                      >
                        {t("largest.clearHidden")}
                      </button>
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="btn-ghost !h-8 !px-2 text-[11px]"
                  onClick={() => setSelected(new Map())}
                >
                  {t("largest.clearSelection")}
                </button>
                <button
                  type="button"
                  className="btn-danger !h-8 !px-3 text-[11px]"
                  onClick={() =>
                    void flow.request(selectedItems.map((item) => item.id))
                  }
                >
                  <Icon name="delete" className="text-[15px]" />
                  {t("largest.moveToTrash")}
                </button>
              </div>
            ) : null}

            {loading && !page ? (
              <div className="card card-pad flex items-center justify-center py-section">
                <Icon
                  name="progress_activity"
                  className="text-display-lg text-primary animate-spin"
                />
              </div>
            ) : (
              <ItemTable
                items={page?.items ?? []}
                selected={new Set(selected.keys())}
                allVisibleSelected={allVisibleSelected}
                someVisibleSelected={someVisibleSelected}
                onToggle={toggle}
                onToggleAllVisible={toggleAllVisible}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={changeSort}
                revealLabel={t(appInfo?.revealLabelKey ?? "largest.reveal")}
                onReveal={(row) => void reveal(row)}
                onContextMenu={(row, event) =>
                  setContext({ x: event.clientX, y: event.clientY, row })
                }
                onMenu={(row, position) =>
                  setContext({ x: position.x, y: position.y, row })
                }
                ariaLabel={t("largest.title")}
                emptyState={
                  filtersActive || (page?.total ?? 0) > 0 ? (
                    <StateView
                      icon="filter_alt_off"
                      title={t("largest.noResults")}
                      description={t("largest.noResultsDesc")}
                      actionLabel={t("largest.resetFilters")}
                      onAction={resetFilters}
                    />
                  ) : (
                    <StateView
                      icon="bar_chart"
                      title={t("largest.emptyTitle")}
                      description={t("largest.emptyDesc")}
                      actionLabel={t("common.rescan")}
                      onAction={() => {
                        void rescan();
                      }}
                    />
                  )
                }
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-on-surface-variant">
                {mode === "files"
                  ? t("largest.filesHint")
                  : t("largest.foldersHint")}
              </p>
              {page ? (
                <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {t("largest.loaded", {
                    items: `${format.count(page.items.length)}/${format.count(page.total)}`,
                  })}
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>

      {context ? (
        <ContextMenu
          x={context.x}
          y={context.y}
          items={contextItems}
          ariaLabel={t("largest.contextMenu")}
          onClose={() => setContext(null)}
        />
      ) : null}
      <TrashDialog flow={flow} />
    </main>
  );
}
