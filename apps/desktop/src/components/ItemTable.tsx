import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { CATEGORY_TOKEN } from "../lib/format";
import type { ItemRow } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { Icon } from "./Icon";

export type SortKey = "size" | "name" | "category" | "modified";
export type SortDir = "asc" | "desc";

interface ItemTableProps {
  items: ItemRow[];
  selected: Set<number>;
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  onToggle: (id: number) => void;
  onToggleAllVisible: () => void;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  revealLabel: string;
  onReveal: (row: ItemRow) => void;
  onContextMenu: (row: ItemRow, event: React.MouseEvent) => void;
  onMenu: (row: ItemRow, position: { x: number; y: number }) => void;
  emptyState: React.ReactNode;
  ariaLabel: string;
}

const GRID =
  "grid grid-cols-[44px_minmax(0,1fr)_150px_136px_124px_88px] items-center gap-gutter-sm px-gutter-md";

export function ItemTable({
  items,
  selected,
  allVisibleSelected,
  someVisibleSelected,
  onToggle,
  onToggleAllVisible,
  sortKey,
  sortDir,
  onSort,
  revealLabel,
  onReveal,
  onContextMenu,
  onMenu,
  emptyState,
  ariaLabel,
}: ItemTableProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        someVisibleSelected && !allVisibleSelected;
    }
  }, [allVisibleSelected, someVisibleSelected]);

  const columns = useMemo<ColumnDef<ItemRow>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allVisibleSelected}
            onChange={onToggleAllVisible}
            aria-label={t("largest.selectAll")}
            className="w-4 h-4 rounded-sm border-outline accent-primary"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selected.has(row.original.id)}
            onChange={() => onToggle(row.original.id)}
            onClick={(event) => event.stopPropagation()}
            aria-label={t("largest.selectRow", { name: row.original.name })}
            className="w-4 h-4 rounded-sm border-outline accent-primary"
          />
        ),
      },
      {
        id: "name",
        accessorKey: "name",
        header: () => (
          <SortHeader
            label={t("largest.namePath")}
            active={sortKey === "name"}
            dir={sortDir}
            onClick={() => onSort("name")}
          />
        ),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-body text-body-md font-medium text-on-surface truncate">
              {row.original.name}
            </p>
            <p className="font-mono text-mono-sm text-on-surface-variant truncate">
              {format.shorten(row.original.path)}
            </p>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {row.original.kind === "package" ? (
                <span className="font-label text-label-sm text-primary">
                  {t("map.package")}
                </span>
              ) : null}
              {row.original.hardLink ? (
                <span
                  className="font-label text-label-sm text-on-surface-variant"
                  title={t("warning.hardLink")}
                >
                  {t("tag.hardLink")}
                </span>
              ) : null}
              {row.original.sparse ? (
                <span
                  className="font-label text-label-sm text-on-surface-variant"
                  title={t("warning.sparse")}
                >
                  {t("tag.sparse")}
                </span>
              ) : null}
              {row.original.cloudPlaceholder ? (
                <span
                  className="font-label text-label-sm text-on-surface-variant"
                  title={t("warning.cloudPlaceholder")}
                >
                  {t("tag.cloudPlaceholder")}
                </span>
              ) : null}
            </div>
          </div>
        ),
      },
      {
        id: "category",
        accessorKey: "category",
        header: () => (
          <SortHeader
            label={t("largest.category")}
            active={sortKey === "category"}
            dir={sortDir}
            onClick={() => onSort("category")}
          />
        ),
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-on-surface-variant">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: `var(--${CATEGORY_TOKEN[row.original.category]})`,
              }}
            />
            <span className="truncate">
              {t(`category.${row.original.category}`)}
            </span>
          </span>
        ),
      },
      {
        id: "modified",
        accessorKey: "modified",
        header: () => (
          <SortHeader
            label={t("largest.modified")}
            active={sortKey === "modified"}
            dir={sortDir}
            onClick={() => onSort("modified")}
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-mono-sm text-on-surface-variant">
            {format.date(row.original.modified)}
          </span>
        ),
      },
      {
        id: "size",
        accessorKey: "allocated",
        header: () => (
          <div className="text-right">
            <SortHeader
              label={t("largest.size")}
              active={sortKey === "size"}
              dir={sortDir}
              onClick={() => onSort("size")}
              align="right"
            />
          </div>
        ),
        cell: ({ row }) => (
          <div className="text-right">
            <p className="font-mono text-mono-md text-on-surface tabular-nums">
              {format.bytes(row.original.allocated)}
            </p>
            {row.original.allocated < row.original.logical * 0.9 ? (
              <p
                className="font-mono text-[10px] text-on-surface-variant tabular-nums"
                title={t("warning.sparse")}
              >
                {format.bytes(row.original.logical)}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: "actions",
        header: () => (
          <span className="font-label text-label-md text-on-surface-variant text-right block">
            {t("largest.actions")}
          </span>
        ),
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-0.5">
            <button
              type="button"
              className="icon-button !w-8 !h-8"
              aria-label={revealLabel}
              title={revealLabel}
              onClick={(event) => {
                event.stopPropagation();
                onReveal(row.original);
              }}
            >
              <Icon name="folder_open" className="text-body-lg" />
            </button>
            <button
              type="button"
              className="icon-button !w-8 !h-8"
              aria-label={t("largest.contextMenu")}
              onClick={(event) => {
                event.stopPropagation();
                const bounds = event.currentTarget.getBoundingClientRect();
                onMenu(row.original, { x: bounds.right, y: bounds.bottom });
              }}
            >
              <Icon name="more_vert" className="text-body-lg" />
            </button>
          </div>
        ),
      },
    ],
    [
      allVisibleSelected,
      format,
      onMenu,
      onReveal,
      revealLabel,
      onSort,
      onToggle,
      onToggleAllVisible,
      selected,
      sortDir,
      sortKey,
      t,
    ],
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(row.id),
    manualSorting: true,
  });

  const rows = table.getRowModel().rows;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 68,
    overscan: 10,
  });

  if (items.length === 0) {
    return <div className="card">{emptyState}</div>;
  }

  const headerGroup = table.getHeaderGroups()[0];

  return (
    <div
      className="card overflow-hidden flex flex-col"
      role="table"
      aria-label={ariaLabel}
      aria-rowcount={rows.length}
    >
      <div className="overflow-x-auto">
        <div className="min-w-[820px]">
          <div
            role="row"
            className={`${GRID} bg-surface-low border-b border-outline-variant sticky top-0 z-10`}
          >
            {headerGroup.headers.map((header) => (
              <div key={header.id} role="columnheader" className="py-gutter-sm">
                {header.isPlaceholder
                  ? null
                  : flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
              </div>
            ))}
          </div>
          <div
            ref={scrollRef}
            className="overflow-auto"
            style={{ maxHeight: "clamp(240px, calc(100vh - 34rem), 900px)" }}
          >
            <div
              style={{
                height: virtualizer.getTotalSize(),
                position: "relative",
                width: "100%",
              }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index];
                const item = row.original;
                const isSelected = selected.has(item.id);
                return (
                  <div
                    key={row.id}
                    role="row"
                    aria-selected={isSelected}
                    className={`${GRID} border-b border-outline-variant/60 cursor-pointer transition-colors duration-state-change ${
                      isSelected
                        ? "bg-surface-variant/50"
                        : "hover:bg-surface-low"
                    }`}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: virtualRow.size,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    onClick={() => onToggle(item.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onContextMenu(item, event);
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <div key={cell.id} role="cell" className="min-w-0">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SortHeader({
  label,
  active,
  dir,
  onClick,
  align = "left",
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: "left" | "right";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`inline-flex items-center gap-1 font-label text-label-md transition-colors duration-state-change hover:text-on-surface ${
        active ? "text-primary" : "text-on-surface-variant"
      } ${align === "right" ? "flex-row-reverse" : ""}`}
    >
      <span>{label}</span>
      {active ? (
        <Icon
          name={dir === "asc" ? "arrow_upward" : "arrow_downward"}
          className="text-body-sm"
        />
      ) : null}
    </button>
  );
}
