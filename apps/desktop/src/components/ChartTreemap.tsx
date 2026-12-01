import {
  hierarchy,
  treemap,
  treemapSquarify,
  type HierarchyRectangularNode,
} from "d3-hierarchy";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { branchColor } from "../lib/colors";
import { hexWithAlpha, readableInk } from "../lib/format";
import type { ChartNode } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";

interface ChartTreemapProps {
  root: ChartNode;
  ariaLabel: string;
  onZoom: (id: number) => void;
  onSynthetic: () => void;
  onContextMenu?: (node: ChartNode, event: React.MouseEvent) => void;
}

interface RectInfo {
  node: ChartNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export function ChartTreemap({
  root,
  ariaLabel,
  onZoom,
  onSynthetic,
  onContextMenu,
}: ChartTreemapProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const theme = useAppStore((state) => state.theme);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rectsRef = useRef<RectInfo[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<{
    node: ChartNode;
    x: number;
    y: number;
  } | null>(null);
  const [cursor, setCursor] = useState<"default" | "pointer">("default");

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect();
      setSize({
        width: Math.floor(rect.width),
        height: Math.floor(rect.height),
      });
    });
    observer.observe(element);
    const rect = element.getBoundingClientRect();
    setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    return () => observer.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, size.width, size.height);

    const rootNode = hierarchy<ChartNode>(root, (node) => node.children).sum(
      (node) => (node.children.length > 0 ? 0 : node.allocated),
    );
    const layout: HierarchyRectangularNode<ChartNode> = treemap<ChartNode>()
      .size([size.width, size.height])
      .tile(treemapSquarify)
      .paddingInner(3)
      .paddingOuter(2)
      .paddingTop((node) => (node.depth === 1 ? 18 : 0))
      .round(true)(rootNode);

    const rects: RectInfo[] = [];

    const collect = (node: HierarchyRectangularNode<ChartNode>) => {
      if (node.depth >= 1 && node.depth <= 2) {
        rects.push({
          node: node.data,
          depth: node.depth,
          x: node.x0,
          y: node.y0,
          width: node.x1 - node.x0,
          height: node.y1 - node.y0,
          color: branchColor(node.data.branch, theme),
        });
      }
      node.children?.forEach((child) =>
        collect(child as HierarchyRectangularNode<ChartNode>),
      );
    };
    collect(layout);

    const gap = 2.5;
    for (const rect of rects) {
      if (rect.width <= 1.5 || rect.height <= 1.5) continue;
      const isLeaf = rect.node.children.length === 0;
      const x = rect.x + gap / 2;
      const y = rect.y + gap / 2;
      const width = Math.max(1, rect.width - gap);
      const height = Math.max(1, rect.height - gap);
      const radius = Math.min(rect.depth === 1 ? 7 : 4, width / 2, height / 2);
      const alpha =
        rect.depth === 1 ? (isLeaf ? 0.9 : 0.2) : isLeaf ? 0.9 : 0.5;
      context.fillStyle = hexWithAlpha(rect.color, alpha);
      context.beginPath();
      if (typeof context.roundRect === "function") {
        context.roundRect(x, y, width, height, radius);
      } else {
        context.rect(x, y, width, height);
      }
      context.fill();

      if (
        hover &&
        hover.node.path === rect.node.path &&
        hover.node.allocated === rect.node.allocated
      ) {
        context.strokeStyle = hexWithAlpha(rect.color, 1);
        context.lineWidth = 2.5;
        context.stroke();
      }
    }

    // Labels are painted after the fills so a parent header is never covered
    // by its children, and they are skipped when the tile is too small.
    for (const rect of rects) {
      const isLeaf = rect.node.children.length === 0;
      const isBranch = rect.depth === 1 && !isLeaf;
      if (rect.width <= 46 || rect.height <= 16) continue;
      const ink = isBranch
        ? theme === "dark"
          ? lighten(rect.color, 0.45)
          : rect.color
        : readableInk(rect.color);
      context.fillStyle = ink;
      context.textAlign = "left";
      context.textBaseline = "top";
      context.font =
        rect.depth === 1
          ? '600 11.5px "Instrument Sans", sans-serif'
          : '500 10px "Instrument Sans", sans-serif';
      const raw = rect.node.synthetic
        ? t("map.otherItems", { count: rect.node.omittedItems })
        : rect.node.name;
      const maxWidth = rect.width - 20;
      const perChar = rect.depth === 1 ? 6.4 : 5.6;
      const maxChars = Math.max(4, Math.floor(maxWidth / perChar));
      if (maxChars < 6) continue;
      const label =
        raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}…` : raw;
      context.fillText(label, rect.x + 10, rect.y + 8);

      if (rect.depth === 1) {
        const bytes = format.bytes(rect.node.allocated);
        context.textAlign = "right";
        context.font = '400 10px "Source Code Pro", monospace';
        if (context.measureText(bytes).width < maxWidth - 20) {
          context.fillText(bytes, rect.x + rect.width - 10, rect.y + 8);
        }
        context.textAlign = "left";
      } else if (rect.height > 46 && rect.width > 90) {
        context.font = '400 10px "Source Code Pro", monospace';
        context.fillText(
          format.bytes(rect.node.allocated),
          rect.x + 10,
          rect.y + 24,
          maxWidth,
        );
      }
    }
    rectsRef.current = rects;
  }, [format, hover, root, size, t, theme]);

  useEffect(() => {
    draw();
  }, [draw]);

  const hitTest = (clientX: number, clientY: number): RectInfo | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const bounds = canvas.getBoundingClientRect();
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;
    let found: RectInfo | null = null;
    for (const rect of rectsRef.current) {
      if (
        x < rect.x ||
        x > rect.x + rect.width ||
        y < rect.y ||
        y > rect.y + rect.height
      ) {
        continue;
      }
      if (!found || rect.depth > found.depth) found = rect;
    }
    return found;
  };

  const handleMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = hitTest(event.clientX, event.clientY);
    if (!rect) {
      setHover(null);
      setCursor("default");
      return;
    }
    const bounds = containerRef.current?.getBoundingClientRect();
    setHover({
      node: rect.node,
      x: event.clientX - (bounds?.left ?? 0),
      y: event.clientY - (bounds?.top ?? 0),
    });
    setCursor("pointer");
  };

  const share =
    root.allocated > 0 && hover
      ? (hover.node.allocated / root.allocated) * 100
      : 0;

  return (
    <div ref={containerRef} className="relative w-full h-full min-h-[22rem]">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="block rounded-md"
        onMouseMove={handleMove}
        onMouseLeave={() => {
          setHover(null);
          setCursor("default");
        }}
        onClick={(event) => {
          const rect = hitTest(event.clientX, event.clientY);
          if (!rect) return;
          if (rect.node.synthetic) onSynthetic();
          else onZoom(rect.node.id);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          const rect = hitTest(event.clientX, event.clientY);
          if (!rect) return;
          onContextMenu?.(rect.node, event);
        }}
        style={{ cursor }}
      />
      {hover ? (
        <div
          className="absolute z-20 pointer-events-none bg-inverse text-on-inverse rounded-md px-gutter-md py-gutter-sm shadow-lg max-w-xs"
          style={{
            left: Math.min(
              Math.max(12, hover.x + 14),
              Math.max(12, size.width - 250),
            ),
            top: Math.min(
              Math.max(12, hover.y + 14),
              Math.max(12, size.height - 90),
            ),
          }}
        >
          <p className="font-mono text-mono-sm opacity-85 truncate">
            {hover.node.path}
          </p>
          <div className="flex items-baseline justify-between gap-gutter-md mt-0.5">
            <span className="font-label text-label-md truncate">
              {hover.node.name}
            </span>
            <span className="font-mono text-mono-md tabular-nums shrink-0">
              {format.bytes(hover.node.allocated)}
            </span>
          </div>
          <p className="font-body text-body-sm opacity-80">
            {t("map.shareOfRoot", { percent: format.percent(share, 1) })}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Blend a hex colour towards white, for labels over dark tinted containers. */
function lighten(hex: string, amount: number): string {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return `#${channels
    .map((channel) =>
      Math.round(channel + (255 - channel) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
