import { arc } from "d3-shape";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { branchColor } from "../lib/colors";
import { hexWithAlpha, readableInk } from "../lib/format";
import type { ChartNode } from "../lib/types";
import { useFormat } from "../lib/useFormat";
import { useAppStore } from "../store/app";
import { Icon } from "./Icon";

interface SunburstProps {
  root: ChartNode;
  ariaLabel: string;
  canGoUp: boolean;
  onUp: () => void;
  onZoom: (id: number) => void;
  onSynthetic: () => void;
  onContextMenu?: (node: ChartNode, event: React.MouseEvent) => void;
}

interface Segment {
  node: ChartNode;
  ring: number;
  start: number;
  end: number;
  inner: number;
  outer: number;
  fill: string;
  color: string;
}

interface HoverState {
  node: ChartNode;
  x: number;
  y: number;
}

const MAX_RINGS = 6;

export function Sunburst({
  root,
  ariaLabel,
  canGoUp,
  onUp,
  onZoom,
  onSynthetic,
  onContextMenu,
}: SunburstProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const theme = useAppStore((state) => state.theme);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const segmentsRef = useRef<Segment[]>([]);
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [cursor, setCursor] = useState<"default" | "pointer">("default");

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect();
      setSize(Math.floor(Math.min(rect.width, rect.height)));
    });
    observer.observe(element);
    const rect = element.getBoundingClientRect();
    setSize(Math.floor(Math.min(rect.width, rect.height)));
    return () => observer.disconnect();
  }, []);

  const depthOf = useCallback((node: ChartNode): number => {
    if (node.children.length === 0) return 0;
    return 1 + Math.max(...node.children.map(depthOf));
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, size, size);

    const outer = size * 0.47;
    const inner = size * 0.24;
    const rings = Math.max(1, Math.min(MAX_RINGS, depthOf(root)));
    const ringWidth = (outer - inner) / rings;
    const segments: Segment[] = [];

    const walk = (
      node: ChartNode,
      depth: number,
      start: number,
      span: number,
    ) => {
      if (depth >= rings || node.children.length === 0) return;
      let cursorAngle = start;
      for (const child of node.children) {
        const childSpan =
          (child.allocated / Math.max(1, node.allocated)) * span;
        if (childSpan <= 0) continue;
        const ring = depth;
        const color = branchColor(child.branch, theme);
        segments.push({
          node: child,
          ring,
          start: cursorAngle,
          end: cursorAngle + childSpan,
          inner: inner + ring * ringWidth,
          outer: inner + (ring + 1) * ringWidth,
          fill: hexWithAlpha(color, Math.max(0.5, 0.96 - ring * 0.09)),
          color,
        });
        walk(child, depth + 1, cursorAngle, childSpan);
        cursorAngle += childSpan;
      }
    };

    if (root.children.length === 0) {
      const color = branchColor(root.branch, theme);
      segments.push({
        node: root,
        ring: 0,
        start: 0,
        end: Math.PI * 2,
        inner,
        outer,
        fill: hexWithAlpha(color, 0.9),
        color,
      });
    } else {
      walk(root, 0, 0, Math.PI * 2);
    }

    const background = `rgb(${getComputedStyle(document.documentElement)
      .getPropertyValue("--surface-lowest")
      .trim()})`;
    const arcGenerator = arc<{
      inner: number;
      outer: number;
      start: number;
      end: number;
    }>()
      .innerRadius((datum) => datum.inner)
      .outerRadius((datum) => datum.outer)
      .startAngle((datum) => datum.start)
      .endAngle((datum) => datum.end)
      .padAngle(0.0015)
      .padRadius(inner);

    // d3.arc generates coordinates around the origin, so the canvas is
    // translated to its centre before painting the rings.
    context.save();
    context.translate(size / 2, size / 2);
    for (const segment of segments) {
      const path = new Path2D(
        arcGenerator({
          inner: segment.inner,
          outer: segment.outer,
          start: segment.start,
          end: segment.end,
        }) ?? "",
      );
      context.fillStyle = segment.fill;
      context.fill(path);
      context.strokeStyle = background || "#ffffff";
      context.lineWidth = 1.25;
      context.stroke(path);
      if (
        hover?.node.id === segment.node.id &&
        hover.node.allocated === segment.node.allocated &&
        hover.node.path === segment.node.path
      ) {
        context.strokeStyle = segment.color;
        context.lineWidth = 3;
        context.stroke(path);
      }
    }
    context.restore();

    // Labels for the widest top-level slices; the side list remains the
    // complete, accessible equivalent.
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (const segment of segments) {
      const span = segment.end - segment.start;
      if (span < 0.5 || segment.ring !== 0) continue;
      if (segment.outer - segment.inner < 16) continue;
      const mid = (segment.start + segment.end) / 2;
      const radius = (segment.inner + segment.outer) / 2;
      const x = size / 2 + Math.sin(mid) * radius;
      const y = size / 2 - Math.cos(mid) * radius;
      const label = segment.node.synthetic
        ? `+${segment.node.omittedItems}`
        : segment.node.name.length > 14
          ? `${segment.node.name.slice(0, 13)}…`
          : segment.node.name;
      context.font = '500 11px "Instrument Sans", sans-serif';
      context.fillStyle = readableInk(segmentColor(segment, theme));
      context.save();
      context.translate(x, y);
      // Keep text on the arc instead of letting it spill into the hole.
      const rotation =
        mid > Math.PI / 2 && mid < (3 * Math.PI) / 2 ? mid + Math.PI : mid;
      context.rotate(rotation);
      context.fillText(label, 0, 0);
      context.restore();
    }
    segmentsRef.current = segments;
  }, [depthOf, hover, root, size, theme]);

  useEffect(() => {
    draw();
  }, [draw]);

  const hitTest = (clientX: number, clientY: number): Segment | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const dx = x - size / 2;
    const dy = y - size / 2;
    const radius = Math.hypot(dx, dy);
    let angle = Math.atan2(dy, dx) + Math.PI / 2;
    if (angle < 0) angle += Math.PI * 2;
    let found: Segment | null = null;
    for (const segment of segmentsRef.current) {
      if (radius < segment.inner || radius > segment.outer) continue;
      if (angle >= segment.start && angle <= segment.end) {
        if (!found || segment.ring > found.ring) found = segment;
      }
    }
    return found;
  };

  const handleMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const segment = hitTest(event.clientX, event.clientY);
    if (!segment) {
      setHover(null);
      setCursor("default");
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    setHover({
      node: segment.node,
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    });
    setCursor("pointer");
  };

  const hovered = hover?.node ?? root;
  const share =
    root.allocated > 0 ? (hovered.allocated / root.allocated) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-square max-w-[34rem] mx-auto flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="block"
        onMouseMove={handleMove}
        onMouseLeave={() => {
          setHover(null);
          setCursor("default");
        }}
        onClick={(event) => {
          const segment = hitTest(event.clientX, event.clientY);
          if (!segment) return;
          if (segment.node.synthetic) onSynthetic();
          else onZoom(segment.node.id);
        }}
        onContextMenu={(event) => {
          const segment = hitTest(event.clientX, event.clientY);
          if (!segment) return;
          event.preventDefault();
          onContextMenu?.(segment.node, event);
        }}
        style={{ cursor }}
      />

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <button
          type="button"
          onClick={onUp}
          disabled={!canGoUp}
          className="pointer-events-auto w-[26%] aspect-square rounded-full flex flex-col items-center justify-center text-center px-gutter-sm bg-transparent hover:bg-surface-low/60 disabled:hover:bg-transparent transition-colors duration-state-change"
          aria-label={t("map.upOneLevel")}
          title={canGoUp ? t("map.centreHint") : undefined}
        >
          <span className="font-label text-label-sm text-on-surface-variant max-w-full truncate">
            {hover ? hovered.name : t("map.currentRoot")}
          </span>
          <span className="font-headline text-headline-md text-on-surface tabular-nums">
            {format.bytes(hovered.allocated)}
          </span>
          <span className="font-body text-body-sm text-primary">
            {hover
              ? t("map.shareOfRoot", { percent: format.percent(share, 1) })
              : t("map.hoverHint")}
          </span>
        </button>
      </div>

      {hover ? (
        <div
          className="absolute z-20 pointer-events-none bg-inverse text-on-inverse rounded-md px-gutter-md py-gutter-sm shadow-lg max-w-xs"
          style={{
            left: Math.min(
              Math.max(12, hover.x + 14),
              Math.max(12, size - 250),
            ),
            top: Math.min(Math.max(12, hover.y - 48), Math.max(12, size - 90)),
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
          {hover.node.synthetic ? (
            <p className="font-body text-body-sm opacity-80">
              {t("map.otherItems", { count: hover.node.omittedItems })}
            </p>
          ) : null}
        </div>
      ) : null}

      {size === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Icon
            name="donut_large"
            className="text-display-lg text-outline-variant"
          />
        </div>
      ) : null}
    </div>
  );
}

function segmentColor(segment: Segment, theme: "light" | "dark"): string {
  return branchColor(segment.node.branch, theme);
}
