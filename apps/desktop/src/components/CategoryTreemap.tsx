import {
  hierarchy,
  treemap,
  treemapSquarify,
  type HierarchyRectangularNode,
} from "d3-hierarchy";
import { useEffect, useRef, useState } from "react";

import { cssColor, readableInk } from "../lib/format";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";

export interface CategoryTreemapEntry {
  key: string;
  label: string;
  bytes: number;
  percent: number;
  colorVar: string;
}

interface CategoryTreemapProps {
  entries: CategoryTreemapEntry[];
  height?: number;
  ariaLabel: string;
  onSelect?: (entry: CategoryTreemapEntry) => void;
}

interface Datum {
  entry?: CategoryTreemapEntry;
  value?: number;
  children?: Datum[];
}

interface Rect {
  key: string;
  entry: CategoryTreemapEntry;
  x: number;
  y: number;
  width: number;
  height: number;
  ink: string;
  background: string;
}

export function CategoryTreemap({
  entries,
  height = 224,
  ariaLabel,
  onSelect,
}: CategoryTreemapProps) {
  const format = useFormat();
  const theme = useAppStore((state) => state.theme);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((observed) => {
      const next = observed[0]?.contentRect.width ?? 0;
      setWidth(Math.round(next));
    });
    observer.observe(element);
    setWidth(Math.round(element.getBoundingClientRect().width));
    return () => observer.disconnect();
  }, []);

  const rects: Rect[] = [];
  if (width > 0 && entries.length > 0) {
    const data: Datum = {
      children: entries
        .filter((entry) => entry.bytes > 0)
        .map((entry) => ({ entry, value: entry.bytes })),
    };
    const root = hierarchy<Datum>(data, (node) => node.children).sum(
      (node) => node.value ?? 0,
    );
    const layout: HierarchyRectangularNode<Datum> = treemap<Datum>()
      .size([width, height])
      .tile(treemapSquarify)
      .paddingInner(4)
      .paddingOuter(0)
      .round(true)(root);
    for (const leaf of layout.leaves()) {
      if (!leaf.data.entry) continue;
      const background = cssColor(leaf.data.entry.colorVar);
      rects.push({
        key: leaf.data.entry.key,
        entry: leaf.data.entry,
        x: leaf.x0,
        y: leaf.y0,
        width: leaf.x1 - leaf.x0,
        height: leaf.y1 - leaf.y0,
        ink: readableInk(background),
        background,
      });
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-md overflow-hidden bg-surface-low"
      style={{ height }}
      role="group"
      aria-label={ariaLabel}
      data-theme={theme}
    >
      {rects.map((rect) => {
        const large = rect.width > 150 && rect.height > 64;
        const medium = rect.width > 96 && rect.height > 40;
        const label = rect.entry.label;
        const percent = format.percent(rect.entry.percent, 1);
        const content = (
          <>
            <span
              className={`font-label ${
                large ? "text-label-md" : "text-label-sm"
              } leading-tight line-clamp-2`}
            >
              {label}
            </span>
            {medium ? (
              <span className="font-mono text-mono-sm tabular-nums opacity-90">
                {percent}
              </span>
            ) : null}
            {large ? (
              <span className="font-mono text-title-md tabular-nums">
                {format.bytes(rect.entry.bytes)}
              </span>
            ) : null}
          </>
        );
        const shared = {
          style: {
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
            backgroundColor: rect.background,
            color: rect.ink,
          },
          className:
            "absolute rounded-md p-gutter-sm flex flex-col items-start justify-between gap-gutter-xs overflow-hidden text-left",
          title: `${label} · ${format.bytes(rect.entry.bytes)} · ${percent}`,
          "aria-label": `${label}, ${format.bytes(rect.entry.bytes)}, ${percent}`,
        };
        if (onSelect && rect.entry.key !== "unscanned") {
          return (
            <button
              key={rect.key}
              type="button"
              onClick={() => onSelect(rect.entry)}
              className={`${shared.className} cursor-pointer hover:opacity-95`}
              style={shared.style}
              title={shared.title}
              aria-label={shared["aria-label"]}
            >
              {content}
            </button>
          );
        }
        return (
          <div key={rect.key} {...shared}>
            {content}
          </div>
        );
      })}
      {rects.length === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-body text-body-sm text-on-surface-variant">
            {format.bytes(0)}
          </span>
        </div>
      ) : null}
      <span className="sr-only">
        {entries
          .map(
            (entry) =>
              `${entry.label}: ${format.bytes(entry.bytes)}, ${format.percent(entry.percent, 1)}`,
          )
          .join(". ")}
      </span>
    </div>
  );
}
