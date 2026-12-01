import type { Category, Settings } from "./types";

export function resolveUnits(
  settings: Settings,
  platform: string,
): "decimal" | "binary" {
  if (settings.units === "decimal" || settings.units === "binary") {
    return settings.units;
  }
  // Default units per platform: decimal on macOS and Linux, binary on Windows.
  return platform === "windows" ? "binary" : "decimal";
}

const DECIMAL_UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];
const BINARY_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];

export function formatBytes(
  bytes: number,
  units: "decimal" | "binary",
  locale: string,
  options?: { maxFractionDigits?: number; compact?: boolean },
): string {
  const base = units === "binary" ? 1024 : 1000;
  const labels = units === "binary" ? BINARY_UNITS : DECIMAL_UNITS;
  const value = Math.max(0, bytes);
  let scaled = value;
  let index = 0;
  while (scaled >= base && index < labels.length - 1) {
    scaled /= base;
    index += 1;
  }
  const maxFractionDigits =
    options?.maxFractionDigits ?? (index === 0 ? 0 : scaled < 10 ? 2 : 1);
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: 0,
  }).format(scaled);
  return `${formatted} ${labels[index]}`;
}

export function formatPercent(
  value: number,
  locale: string,
  fractionDigits = 1,
): string {
  if (!Number.isFinite(value)) return "—";
  return (
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: 0,
    }).format(value) + "%"
  );
}

export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatDate(seconds: number | null, locale: string): string {
  if (!seconds) return "—";
  const date = new Date(seconds * 1000);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(seconds: number | null, locale: string): string {
  if (!seconds) return "—";
  const date = new Date(seconds * 1000);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDuration(ms: number, locale: string): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) {
    return new Intl.NumberFormat(locale).format(seconds) + "s";
  }
  return `${new Intl.NumberFormat(locale).format(minutes)}m ${new Intl.NumberFormat(
    locale,
  ).format(seconds)}s`;
}

export function formatRelativeTime(ms: number, locale: string): string {
  const diff = Math.max(0, Date.now() - ms);
  const minutes = Math.floor(diff / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (minutes < 1) return relative.format(0, "minute");
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (hours < 24) return relative.format(-hours, "hour");
  return relative.format(-days, "day");
}

export function shortenPath(path: string, home: string): string {
  if (!home || home === "/") return path;
  if (path === home) return "~";
  if (path.startsWith(home + "/")) return "~" + path.slice(home.length);
  return path;
}

/// Splits a path into clickable breadcrumb segments. Returns the segment label
/// and the absolute path at that level.
export function pathSegments(path: string): { label: string; path: string }[] {
  const segments: { label: string; path: string }[] = [];
  const isAbsolute = path.startsWith("/");
  const parts = path.split("/").filter(Boolean);
  let current = isAbsolute ? "" : "";
  for (const part of parts) {
    current += "/" + part;
    segments.push({ label: part, path: current || "/" });
  }
  return segments;
}

export const CATEGORY_TOKEN: Record<Category, string> = {
  video: "chart-media",
  apps: "chart-apps",
  development: "chart-dev",
  system: "chart-system",
  archives: "chart-archives",
  documents: "chart-documents",
  caches: "chart-caches",
  other: "chart-other",
};

export function categoryVar(category: Category): string {
  return `--${CATEGORY_TOKEN[category]}`;
}

/// Reads a CSS custom property from the document root so canvas colors follow
/// the active light/dark theme (DS-01).
export function cssColor(variable: string, fallback = "#0D7377"): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(variable)
    .trim();
  return value || fallback;
}

export function categoryColor(category: Category): string {
  return cssColor(categoryVar(category));
}

/// Picks black or white text based on the background luminance, so labels keep
/// WCAG contrast on every chart token (DS-07).
export function readableInk(hex: string): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return "#ffffff";
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  const linear = (channel: number) =>
    channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  const luminance =
    0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  // Pick whichever ink has the higher WCAG contrast, not a fixed threshold.
  const whiteContrast = 1.05 / (luminance + 0.05);
  const darkContrast = (luminance + 0.05) / 0.05;
  return whiteContrast >= darkContrast ? "#FFFFFF" : "#0B1616";
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return hex;
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function percentOf(value: number, total: number): number {
  if (!total) return 0;
  return (value / total) * 100;
}

export function isMac(platform: string): boolean {
  return platform === "macos";
}
