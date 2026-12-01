import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Banner } from "../components/Banner";
import { ChartTreemap } from "../components/ChartTreemap";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { Icon } from "../components/Icon";
import { StateView } from "../components/StateView";
import { Sunburst } from "../components/Sunburst";
import { TrashDialog } from "../components/TrashDialog";
import { branchColor } from "../lib/colors";
import { commands } from "../lib/commands";
import { copyText } from "../lib/ipc";
import type { ChartNode, ChartResponse } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useTrash } from "../lib/useTrash";
import { useAppStore } from "../store/app";

export function MapView() {
  const { t } = useTranslation();
  const format = useFormat();
  const session = useAppStore((state) => state.session);
  const overview = useAppStore((state) => state.overview);
  const theme = useAppStore((state) => state.theme);
  const mapMode = useAppStore((state) => state.mapMode);
  const setMapMode = useAppStore((state) => state.setMapMode);
  const mapTrail = useAppStore((state) => state.mapTrail);
  const openMapNode = useAppStore((state) => state.openMapNode);
  const mapUpTo = useAppStore((state) => state.mapUpTo);
  const navigate = useAppStore((state) => state.navigate);
  const setLargest = useAppStore((state) => state.setLargest);
  const addToast = useAppStore((state) => state.addToast);
  const appInfo = useAppStore((state) => state.appInfo);
  const rescan = useAppStore((state) => state.rescan);

  const [chart, setChart] = useState<ChartResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandPackages, setExpandPackages] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [context, setContext] = useState<{
    x: number;
    y: number;
    node: ChartNode;
  } | null>(null);

  const flow = useTrash(session?.id ?? null, () => {
    setSelected(new Set());
  });

  const trail =
    mapTrail.length > 0
      ? mapTrail
      : session
        ? [{ id: 0, label: session.rootName }]
        : [];
  const rootId = trail.length > 0 ? trail[trail.length - 1].id : 0;

  const load = useCallback(async () => {
    if (!session?.hasResult) {
      setChart(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await commands.chart({
        sessionId: session.id,
        root: rootId,
        depth: 6,
        budget: 4000,
        expandPackages,
      });
      setChart(response);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setChart(null);
    } finally {
      setLoading(false);
    }
  }, [expandPackages, rootId, session?.hasResult, session?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // A new folder means new ids: keep the selection scoped to what is visible.
  useEffect(() => {
    setSelected(new Set());
  }, [rootId]);

  const root = chart?.node;
  const children = useMemo(
    () =>
      root ? [...root.children].sort((a, b) => b.allocated - a.allocated) : [],
    [root],
  );

  const openAsList = () => {
    setLargest({
      largestRoot: rootId,
      largestRootLabel: root?.name ?? session?.rootName ?? "",
      largestMode: "files",
      largestCategory: null,
      largestMinSize: 0,
      largestText: "",
    });
    navigate("largest");
  };

  const findNode = (id: number): ChartNode | undefined => {
    const visit = (node: ChartNode): ChartNode | undefined => {
      if (node.id === id && !node.synthetic) return node;
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
      return undefined;
    };
    return root ? visit(root) : undefined;
  };

  const zoom = (id: number) => {
    if (id === root?.id) return;
    const node = findNode(id);
    if (!node) return;
    openMapNode(node.id, node.name);
  };

  const reveal = async (node: ChartNode) => {
    if (!session || node.synthetic) return;
    try {
      await commands.revealItem(session.id, node.id);
      addToast("success", t("toast.revealed"));
    } catch (failure) {
      addToast(
        "error",
        failure instanceof Error ? failure.message : String(failure),
      );
    }
  };

  const copyPath = async (node: ChartNode) => {
    if (!session || node.synthetic) return;
    try {
      const path = await commands.copyItemPath(session.id, node.id);
      await copyText(path);
      addToast("success", t("toast.copied"));
    } catch (failure) {
      addToast(
        "error",
        failure instanceof Error ? failure.message : String(failure),
      );
    }
  };

  const addToSelection = (node: ChartNode) => {
    if (node.synthetic) return;
    setSelected((current) => new Set(current).add(node.id));
  };

  const contextItems: ContextMenuItem[] = context
    ? context.node.synthetic
      ? [
          {
            id: "list",
            label: t("map.openAsList"),
            icon: "format_list_bulleted",
            onSelect: openAsList,
          },
        ]
      : [
          {
            id: "reveal",
            label: t(appInfo?.revealLabelKey ?? "map.revealFinder"),
            icon: "folder_open",
            onSelect: () => void reveal(context.node),
          },
          {
            id: "copy",
            label: t("map.copyPath"),
            icon: "content_copy",
            onSelect: () => void copyPath(context.node),
          },
          {
            id: "add",
            label: t("map.addToSelection"),
            icon: "checklist",
            onSelect: () => addToSelection(context.node),
          },
          {
            id: "trash",
            label: t("map.moveToTrash"),
            icon: "delete",
            danger: true,
            onSelect: () => void flow.request([context.node.id]),
          },
        ]
    : [];

  // Selected ids always come from the visible chart; their sizes are in the
  // tree below.
  const sizeOf = (id: number): number => {
    const visit = (node: ChartNode): number => {
      if (node.id === id && !node.synthetic) return node.allocated;
      for (const child of node.children) {
        const found = visit(child);
        if (found > 0) return found;
      }
      return 0;
    };
    return root ? visit(root) : 0;
  };
  const selectionBytes = Array.from(selected).reduce(
    (sum, id) => sum + sizeOf(id),
    0,
  );

  if (!session) {
    return (
      <main className="flex-1 overflow-y-auto p-page-margin">
        <div className="max-w-3xl mx-auto card">
          <StateView
            icon="donut_large"
            title={t("state.noScanTitle")}
            description={t("state.noScanDesc")}
            actionLabel={t("nav.disks")}
            onAction={() => navigate("disks")}
          />
        </div>
      </main>
    );
  }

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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label={t("map.path")}
            className="flex flex-wrap items-center gap-1.5"
          >
            {trail.map((crumb, index) => (
              <span
                key={`${crumb.id}-${index}`}
                className="flex items-center gap-1.5"
              >
                {index > 0 ? (
                  <span
                    aria-hidden="true"
                    className="text-[12px] text-on-surface-variant/40"
                  >
                    ›
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => mapUpTo(index)}
                  aria-current={index === trail.length - 1 ? "page" : undefined}
                  className={`px-3 py-1.5 rounded-full border text-[11px] transition-colors duration-state-change ${
                    index === trail.length - 1
                      ? "border-primary/30 bg-primary/[0.06] text-primary font-semibold"
                      : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {crumb.label}
                </button>
              </span>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 font-body text-[10.5px] text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={expandPackages}
                onChange={(event) => setExpandPackages(event.target.checked)}
                className="w-3.5 h-3.5 rounded-[4px] accent-primary"
              />
              {t("map.expandPackages")}
            </label>
            <div
              role="tablist"
              aria-label={t("map.chartMode")}
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-low border border-outline-variant"
            >
              {(["sunburst", "treemap"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={mapMode === mode}
                  onClick={() => setMapMode(mode)}
                  className={`px-3 py-1 rounded-lg font-label text-[10.5px] font-semibold transition-colors duration-state-change ${
                    mapMode === mode
                      ? "bg-surface-lowest text-primary shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t(mode === "sunburst" ? "map.sunburst" : "map.treemap")}
                </button>
              ))}
            </div>
          </div>
        </div>

        {root ? (
          <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">
                {t("map.rootSize", { size: format.bytes(root.allocated) })}
              </p>
              <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                {format.shorten(root.path)}
              </p>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {session.volume
                ? t("map.ofVolume", {
                    size: format.bytes(session.volume.usedBytes),
                    name: session.volume.name,
                  })
                : null}
            </p>
          </div>
        ) : null}

        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-outline-variant bg-surface-low px-gutter-md py-gutter-sm">
            <p className="font-label text-label-md text-on-surface">
              {t("largest.selectedCount", { count: selected.size })}
              {" · "}
              <span className="font-mono tabular-nums">
                {format.bytes(selectionBytes)}
              </span>
            </p>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                className="btn-ghost !py-gutter-xs"
                onClick={() => setSelected(new Set())}
              >
                {t("largest.clearSelection")}
              </button>
              <button
                type="button"
                className="btn-danger !py-gutter-xs"
                onClick={() => void flow.request(Array.from(selected))}
              >
                <Icon name="delete" className="text-title-md" />
                {t("largest.moveToTrash")}
              </button>
            </div>
          </div>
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

        {loading && !chart ? (
          <div className="card card-pad flex items-center justify-center min-h-[24rem]">
            <div className="flex flex-col items-center gap-gutter-sm text-on-surface-variant">
              <Icon
                name="progress_activity"
                className="text-display-lg animate-spin"
              />
              <p className="font-body text-body-sm">{t("common.loading")}</p>
            </div>
          </div>
        ) : !session.hasResult ? (
          <div className="card">
            <StateView
              icon="radar"
              title={t("largest.scanningTitle")}
              description={t("map.scanning")}
              actionLabel={t("nav.disks")}
              onAction={() => navigate("disks")}
            />
          </div>
        ) : root && root.children.length === 0 ? (
          <div className="card">
            <StateView
              icon="folder_off"
              title={t("map.noData")}
              description={t("overview.emptyDesc")}
              actionLabel={t("nav.disks")}
              onAction={() => navigate("disks")}
            />
          </div>
        ) : root ? (
          <section className="grid grid-cols-1 min-[1200px]:grid-cols-12 gap-gutter-lg items-start">
            <article
              role="tabpanel"
              aria-label={t(
                mapMode === "sunburst" ? "map.sunburst" : "map.treemap",
              )}
              className="min-[1200px]:col-span-8 card p-6 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="section-title">{root.name}</h2>
                  <p className="meta-text">
                    {t("map.legendBranch")} · {t("map.packagesCollapsed")}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => mapUpTo(trail.length - 2)}
                  disabled={trail.length <= 1}
                >
                  <Icon name="arrow_upward" className="text-[16px]" />
                  {t("map.upOneLevel")}
                </button>
              </div>

              {mapMode === "sunburst" ? (
                <Sunburst
                  root={root}
                  ariaLabel={t("map.chartAria", { count: countNodes(root) })}
                  canGoUp={trail.length > 1}
                  onUp={() => mapUpTo(trail.length - 2)}
                  onZoom={zoom}
                  onSynthetic={openAsList}
                  onContextMenu={(node, event) =>
                    setContext({ x: event.clientX, y: event.clientY, node })
                  }
                />
              ) : (
                <ChartTreemap
                  root={root}
                  ariaLabel={t("map.chartAria", { count: countNodes(root) })}
                  onZoom={zoom}
                  onSynthetic={openAsList}
                  onContextMenu={(node, event) =>
                    setContext({ x: event.clientX, y: event.clientY, node })
                  }
                />
              )}

              <footer className="flex flex-col gap-2 border-t border-outline-variant pt-3">
                <p className="font-label text-[9.5px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant/80">
                  {t("map.legendTitle")} · {t("map.legendBranch")}
                </p>
                <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                  {children.slice(0, 9).map((child) => (
                    <li
                      key={`${child.id}-${child.path}`}
                      className="flex items-center gap-1.5"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: branchColor(child.branch, theme),
                        }}
                      />
                      <span className="font-body text-[10.5px] text-on-surface">
                        {child.synthetic
                          ? t("map.otherItems", { count: child.omittedItems })
                          : child.name}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant tabular-nums">
                        {format.bytes(child.allocated)}
                      </span>
                    </li>
                  ))}
                </ul>
              </footer>
            </article>

            <aside className="min-[1200px]:col-span-4 card p-6 flex flex-col gap-4">
              <header>
                <h2 className="section-title">{t("map.childrenTitle")}</h2>
                <p className="meta-text">{t("map.childrenHint")}</p>
              </header>

              <ul className="flex flex-col gap-2 max-h-[30rem] overflow-y-auto pr-1">
                {children.map((child) => {
                  const share =
                    root.allocated > 0
                      ? (child.allocated / root.allocated) * 100
                      : 0;
                  const isSelected = selected.has(child.id) && !child.synthetic;
                  const color = branchColor(child.branch, theme);
                  return (
                    <li key={`${child.id}-${child.path}`}>
                      <button
                        type="button"
                        onClick={() => {
                          if (child.synthetic) openAsList();
                          else zoom(child.id);
                        }}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          setContext({
                            x: event.clientX,
                            y: event.clientY,
                            node: child,
                          });
                        }}
                        aria-label={`${child.synthetic ? t("map.otherItems", { count: child.omittedItems }) : child.name} · ${format.bytes(child.allocated)} · ${format.percent(share, 1)}`}
                        className={`relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-colors duration-state-change ${
                          isSelected
                            ? "border-primary/40 bg-primary/[0.06]"
                            : "border-outline-variant bg-surface-low/60 hover:border-primary/40 hover:bg-surface-low"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 h-full w-[3px]"
                          style={{ backgroundColor: color }}
                        />
                        <div className="flex items-start justify-between gap-3 pl-2">
                          <div className="min-w-0">
                            <p className="font-body text-[12.5px] font-semibold text-on-surface truncate">
                              {child.synthetic
                                ? t("map.otherItems", {
                                    count: child.omittedItems,
                                  })
                                : child.name}
                            </p>
                            <p className="font-mono text-[10px] text-on-surface-variant">
                              {t("common.files", {
                                count: child.fileCount,
                              })}{" "}
                              · {format.percent(share, 1)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-[11.5px] font-semibold text-on-surface tabular-nums">
                              {format.bytes(child.allocated)}
                            </p>
                            <div className="mt-1.5 ml-auto h-[3px] w-16 overflow-hidden rounded-full bg-surface-container">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, share)}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <footer className="pt-gutter-md border-t border-outline-variant flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  disabled={root.synthetic}
                  onClick={() => void reveal(root)}
                >
                  <Icon name="folder_open" className="text-title-md" />
                  {t(appInfo?.revealLabelKey ?? "map.revealFinder")}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void copyPath(root)}
                  title={t("map.copyPath")}
                >
                  <Icon name="content_copy" className="text-title-md" />
                </button>
              </footer>
            </aside>
          </section>
        ) : null}

        <p className="font-body text-body-sm text-on-surface-variant">
          {t("map.syntheticHint")}
        </p>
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

function countNodes(node: ChartNode): number {
  return 1 + node.children.reduce((sum, child) => sum + countNodes(child), 0);
}
